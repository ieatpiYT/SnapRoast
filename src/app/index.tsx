import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import { signOut } from 'firebase/auth';
import {
  addDoc,
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { auth, db } from '../../firebaseConfig';

type Roast = {
  score: number;
  headline: string;
  roasts: string[];
};

type FeedRoast = Roast & {
  id: string;
  userEmail: string;
  category: string;
  createdAt: Timestamp | null;
};

function isRoast(value: unknown): value is Roast {
  if (!value || typeof value !== 'object') return false;
  const roast = value as Record<string, unknown>;

  return (
    typeof roast.score === 'number' &&
    Number.isFinite(roast.score) &&
    roast.score >= 0 &&
    roast.score <= 100 &&
    typeof roast.headline === 'string' &&
    roast.headline.trim().length > 0 &&
    Array.isArray(roast.roasts) &&
    roast.roasts.length === 3 &&
    roast.roasts.every(
      (line) => typeof line === 'string' && line.trim().length > 0,
    )
  );
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Please try again.';
}

export default function HomeScreen() {
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [result, setResult] = useState<Roast | null>(null);
  const [loading, setLoading] = useState(false);
  const [feed, setFeed] = useState<FeedRoast[]>([]);

  useEffect(() => {
    const roastsQuery = query(
      collection(db, 'roasts'),
      orderBy('createdAt', 'desc'),
      limit(10),
    );

    return onSnapshot(
      roastsQuery,
      (snapshot) => {
        setFeed(
          snapshot.docs.map((roastDoc) => {
            const data = roastDoc.data();
            return {
              id: roastDoc.id,
              userEmail:
                typeof data.userEmail === 'string' ? data.userEmail : 'Unknown',
              category:
                typeof data.category === 'string' ? data.category : 'Photo Roast',
              score: typeof data.score === 'number' ? data.score : 0,
              headline:
                typeof data.headline === 'string' ? data.headline : 'Fresh verdict',
              roasts: Array.isArray(data.roasts) ? data.roasts : [],
              createdAt:
                data.createdAt instanceof Timestamp ? data.createdAt : null,
            };
          }),
        );
      },
      (error) => {
        Alert.alert('Feed unavailable', error.message);
      },
    );
  }, []);

  const analyzeImage = async (
    base64: string,
    mimeType: string | null,
    uri: string,
  ) => {
    const apiKey = process.env.EXPO_PUBLIC_GEMINI_API_KEY;
    if (!apiKey) {
      Alert.alert(
        'Gemini API key missing',
        'Add EXPO_PUBLIC_GEMINI_API_KEY to your environment and restart Expo.',
      );
      return;
    }

    setImageUri(uri);
    setResult(null);
    setLoading(true);

    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    text: 'Give this image a fun, friendly roast. Keep it playful, concise, and good-natured. Return exactly three short, punchy roast bullets. Respond only with JSON matching this shape: {"score": number from 0 to 100, "headline": string, "roasts": [string, string, string]}.',
                  },
                  {
                    inline_data: {
                      mime_type: mimeType ?? 'image/jpeg',
                      data: base64,
                    },
                  },
                ],
              },
            ],
            generationConfig: {
              responseMimeType: 'application/json',
              responseSchema: {
                type: 'OBJECT',
                properties: {
                  score: { type: 'NUMBER' },
                  headline: { type: 'STRING' },
                  roasts: {
                    type: 'ARRAY',
                    items: { type: 'STRING' },
                  },
                },
                required: ['score', 'headline', 'roasts'],
              },
            },
          }),
        },
      );

      const payload = (await response.json()) as {
        error?: { message?: string };
        candidates?: {
          content?: { parts?: { text?: string }[] };
        }[];
      };
      if (!response.ok) {
        throw new Error(
          payload.error?.message ?? 'Gemini could not analyze this image.',
        );
      }

      const generatedText = payload.candidates?.[0]?.content?.parts
        ?.map((part) => part.text ?? '')
        .join('')
        .trim();
      if (!generatedText) {
        throw new Error(
          'Gemini returned an empty response. Please try another image.',
        );
      }

      const jsonText = generatedText
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/, '')
        .trim();
      const parsed: unknown = JSON.parse(jsonText);
      if (!isRoast(parsed)) {
        throw new Error('Gemini returned a response in an unexpected format.');
      }

      const roast: Roast = {
        score: parsed.score,
        headline: parsed.headline.trim(),
        roasts: parsed.roasts.map((line) => line.trim()),
      };
      await addDoc(collection(db, 'roasts'), {
        userEmail: auth.currentUser?.email ?? 'Unknown',
        category: 'Photo Roast',
        score: roast.score,
        headline: roast.headline,
        roasts: roast.roasts,
        createdAt: serverTimestamp(),
      });

      setResult(roast);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (error) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Alert.alert('Roast failed', errorMessage(error));
    } finally {
      setLoading(false);
    }
  };

  const pickImage = async (source: 'camera' | 'gallery') => {
    try {
      const permission =
        source === 'camera'
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {
        Alert.alert(
          'Permission required',
          source === 'camera'
            ? 'Allow camera access in your device settings to take a photo.'
            : 'Allow photo library access in your device settings to choose an image.',
        );
        return;
      }

      const options: ImagePicker.ImagePickerOptions = {
        mediaTypes: ['images'],
        allowsEditing: true,
        quality: 0.6,
        base64: true,
      };
      const pickerResult =
        source === 'camera'
          ? await ImagePicker.launchCameraAsync(options)
          : await ImagePicker.launchImageLibraryAsync(options);

      if (pickerResult.canceled) return;

      const asset = pickerResult.assets[0];
      if (!asset.base64) {
        Alert.alert(
          'Image unavailable',
          'Could not read the selected image. Please try again.',
        );
        return;
      }

      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      await analyzeImage(asset.base64, asset.mimeType ?? null, asset.uri);
    } catch (error) {
      Alert.alert('Image access failed', errorMessage(error));
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch (error) {
      Alert.alert('Sign out failed', errorMessage(error));
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <View>
            <Text style={styles.eyebrow}>COASTAL FIELD NOTES</Text>
            <Text style={styles.logo}>SnapRoast</Text>
          </View>
          <TouchableOpacity
            activeOpacity={0.65}
            accessibilityRole="button"
            onPress={handleSignOut}
            style={styles.signOutButton}
          >
            <Text style={styles.signOutText}>Sign out</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.email}>{auth.currentUser?.email ?? 'Signed in'}</Text>

        <View style={styles.hero}>
          <View style={styles.heroCopy}>
            <Text style={styles.kicker}>A POSTCARD FROM THE HONEST ZONE</Text>
            <Text style={styles.heading}>Show us{"\n"}what you&apos;ve got.</Text>
            <Text style={styles.subtitle}>
              One photo, one candid verdict. All in good fun.
            </Text>
          </View>
          <View style={styles.sunIllustration}>
            <Text style={styles.sunIllustrationText}>☼</Text>
            <View style={styles.waveLine} />
            <View style={styles.waveLineShort} />
          </View>
        </View>

        <TouchableOpacity
          accessibilityRole="button"
          disabled={loading}
          activeOpacity={0.78}
          onPress={() => pickImage('camera')}
          style={[styles.primaryAction, loading && styles.disabled]}
        >
          <View style={styles.actionIconPrimary}>
            <Text style={styles.actionIconPrimaryText}>◎</Text>
          </View>
          <View style={styles.actionCopy}>
            <Text style={styles.primaryActionTitle}>Snap Photo</Text>
            <Text style={styles.primaryActionSubtitle}>Open your camera</Text>
          </View>
          <Text style={styles.actionArrow}>→</Text>
        </TouchableOpacity>

        <TouchableOpacity
          accessibilityRole="button"
          disabled={loading}
          activeOpacity={0.72}
          onPress={() => pickImage('gallery')}
          style={[styles.secondaryAction, loading && styles.disabled]}
        >
          <View style={styles.actionIconSecondary}>
            <Text style={styles.actionIconSecondaryText}>▧</Text>
          </View>
          <View style={styles.actionCopy}>
            <Text style={styles.secondaryActionTitle}>Upload from Gallery</Text>
            <Text style={styles.secondaryActionSubtitle}>Pick a photo you already love</Text>
          </View>
          <Text style={styles.secondaryActionArrow}>→</Text>
        </TouchableOpacity>

        {imageUri && (
          <View style={styles.photoCard}>
            <Image source={{ uri: imageUri }} style={styles.previewImage} />
            {loading && (
              <View style={styles.loadingOverlay}>
                <View style={styles.loadingPaper}>
                  <ActivityIndicator size="large" color="#1B6CA8" />
                  <Text style={styles.loadingText}>Analyzing the damage...</Text>
                  <Text style={styles.loadingSubtext}>The jury is out at sea.</Text>
                </View>
              </View>
            )}
          </View>
        )}

        {result && (
          <View style={styles.verdictCard}>
            <View style={styles.verdictTop}>
              <View>
                <Text style={styles.cardEyebrow}>THE OFFICIAL VERDICT</Text>
                <Text style={styles.verdictHeadline}>{result.headline}</Text>
              </View>
              <View style={styles.scoreSeal}>
                <Text style={styles.score}>{Math.round(result.score)}</Text>
                <Text style={styles.scoreSuffix}>OUT OF 100</Text>
              </View>
            </View>
            <View style={styles.verdictRule} />
            {result.roasts.map((line, index) => (
              <View key={`${index}-${line}`} style={styles.roastLine}>
                <Text style={styles.bullet}>✳</Text>
                <Text style={styles.roastText}>{line}</Text>
              </View>
            ))}
            <Text style={styles.cardFootnote}>DELIVERED WITH SUNSHINE & SASS</Text>
          </View>
        )}

        <View style={styles.feedHeader}>
          <View>
            <Text style={styles.kicker}>THE COMMUNITY LOG</Text>
            <Text style={styles.feedTitle}>Recent Verdicts</Text>
          </View>
          <View style={styles.liveBadge}>
            <View style={styles.liveDot} />
            <Text style={styles.liveText}>LIVE</Text>
          </View>
        </View>

        {feed.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyIcon}>〰</Text>
            <Text style={styles.emptyText}>
              The tide is quiet. Add the first verdict.
            </Text>
          </View>
        ) : (
          feed.map((roast) => (
            <View key={roast.id} style={styles.feedCard}>
              <View style={styles.feedScore}>
                <Text style={styles.feedScoreNumber}>{Math.round(roast.score)}</Text>
                <Text style={styles.feedScoreLabel}>/ 100</Text>
              </View>
              <View style={styles.feedDetails}>
                <Text numberOfLines={1} style={styles.feedHeadline}>
                  {roast.headline}
                </Text>
                <Text numberOfLines={1} style={styles.feedMeta}>
                  {roast.category}  ·  {roast.userEmail}
                </Text>
              </View>
              <Text style={styles.feedDate}>
                {roast.createdAt?.toDate().toLocaleDateString() ?? 'Just now'}
              </Text>
            </View>
          ))
        )}
        <Text style={styles.pageFootnote}>TAKE THE ROAST, KEEP THE PHOTO</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F6F1E7',
  },
  content: {
    paddingHorizontal: 22,
    paddingTop: 12,
    paddingBottom: 38,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  eyebrow: {
    color: '#1B6CA8',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1.7,
  },
  logo: {
    color: '#13293D',
    fontFamily: 'Georgia',
    fontSize: 27,
    fontWeight: '700',
    letterSpacing: -0.8,
    marginTop: 2,
  },
  signOutButton: {
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: '#13293D',
    backgroundColor: '#FFFDF9',
  },
  signOutText: {
    color: '#13293D',
    fontSize: 11,
    fontWeight: '800',
  },
  email: {
    color: '#6E7C80',
    fontSize: 11,
    marginTop: 4,
  },
  hero: {
    minHeight: 178,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 22,
  },
  heroCopy: {
    flex: 1,
    paddingRight: 7,
  },
  kicker: {
    color: '#E05A47',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1.35,
  },
  heading: {
    color: '#13293D',
    fontFamily: 'Georgia',
    fontSize: 31,
    lineHeight: 36,
    fontWeight: '700',
    letterSpacing: -0.8,
    marginTop: 8,
  },
  subtitle: {
    color: '#5D6A6F',
    fontSize: 12,
    lineHeight: 18,
    marginTop: 8,
    maxWidth: 225,
  },
  sunIllustration: {
    width: 96,
    height: 96,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 2,
    borderRadius: 48,
    backgroundColor: '#F2D78C',
    borderWidth: 2,
    borderColor: '#13293D',
    transform: [{ rotate: '4deg' }],
  },
  sunIllustrationText: {
    color: '#E05A47',
    fontSize: 47,
    lineHeight: 54,
    marginTop: -7,
  },
  waveLine: {
    width: 44,
    height: 5,
    borderTopWidth: 2,
    borderColor: '#1B6CA8',
    borderRadius: 10,
    marginTop: -1,
  },
  waveLineShort: {
    width: 27,
    height: 5,
    borderTopWidth: 2,
    borderColor: '#1B6CA8',
    borderRadius: 10,
    marginTop: 1,
  },
  primaryAction: {
    minHeight: 78,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderRadius: 6,
    backgroundColor: '#1B6CA8',
    borderWidth: 2,
    borderColor: '#13293D',
    shadowColor: '#13293D',
    shadowOffset: { width: 3, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 3,
  },
  actionIconPrimary: {
    width: 43,
    height: 43,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
    backgroundColor: '#FFFDF9',
    borderWidth: 1.5,
    borderColor: '#13293D',
  },
  actionIconPrimaryText: {
    color: '#1B6CA8',
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '700',
  },
  actionCopy: {
    flex: 1,
    paddingHorizontal: 13,
  },
  primaryActionTitle: {
    color: '#FFFDF9',
    fontSize: 17,
    fontWeight: '900',
  },
  primaryActionSubtitle: {
    color: '#E2EDF3',
    fontSize: 11,
    marginTop: 3,
  },
  actionArrow: {
    color: '#FFFDF9',
    fontSize: 24,
    fontWeight: '600',
  },
  secondaryAction: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    paddingHorizontal: 15,
    paddingVertical: 12,
    borderRadius: 6,
    backgroundColor: '#FFFDF9',
    borderWidth: 2,
    borderColor: '#13293D',
    shadowColor: '#13293D',
    shadowOffset: { width: 3, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 3,
  },
  actionIconSecondary: {
    width: 41,
    height: 41,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 5,
    backgroundColor: '#F6F1E7',
    borderWidth: 1.5,
    borderColor: '#13293D',
  },
  actionIconSecondaryText: {
    color: '#E05A47',
    fontSize: 26,
    lineHeight: 32,
  },
  secondaryActionTitle: {
    color: '#13293D',
    fontSize: 14,
    fontWeight: '900',
  },
  secondaryActionSubtitle: {
    color: '#667278',
    fontSize: 10,
    marginTop: 3,
  },
  secondaryActionArrow: {
    color: '#1B6CA8',
    fontSize: 22,
    fontWeight: '700',
  },
  disabled: {
    opacity: 0.6,
  },
  photoCard: {
    overflow: 'hidden',
    position: 'relative',
    marginTop: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#13293D',
    backgroundColor: '#FFFDF9',
    shadowColor: '#13293D',
    shadowOffset: { width: 3, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 3,
  },
  previewImage: {
    width: '100%',
    height: 225,
    resizeMode: 'cover',
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(19, 41, 61, 0.46)',
  },
  loadingPaper: {
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingVertical: 20,
    borderRadius: 5,
    backgroundColor: '#FFFDF9',
    borderWidth: 2,
    borderColor: '#13293D',
    shadowColor: '#13293D',
    shadowOffset: { width: 3, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 3,
  },
  loadingText: {
    color: '#13293D',
    fontFamily: 'Georgia',
    fontSize: 16,
    fontWeight: '700',
    marginTop: 11,
  },
  loadingSubtext: {
    color: '#657278',
    fontSize: 11,
    marginTop: 4,
  },
  verdictCard: {
    marginTop: 22,
    padding: 18,
    borderRadius: 6,
    backgroundColor: '#FFFDF9',
    borderWidth: 2,
    borderColor: '#13293D',
    shadowColor: '#13293D',
    shadowOffset: { width: 3, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 3,
  },
  verdictTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  cardEyebrow: {
    color: '#1B6CA8',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1.15,
  },
  verdictHeadline: {
    maxWidth: 200,
    color: '#13293D',
    fontFamily: 'Georgia',
    fontSize: 20,
    lineHeight: 25,
    fontWeight: '700',
    marginTop: 7,
  },
  scoreSeal: {
    width: 70,
    height: 70,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 35,
    backgroundColor: '#F2D78C',
    borderWidth: 2,
    borderColor: '#13293D',
    transform: [{ rotate: '5deg' }],
  },
  score: {
    color: '#E05A47',
    fontFamily: 'Georgia',
    fontSize: 28,
    lineHeight: 31,
    fontWeight: '700',
  },
  scoreSuffix: {
    color: '#13293D',
    fontSize: 7,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  verdictRule: {
    height: 1.5,
    backgroundColor: '#D5D2C9',
    marginTop: 16,
    marginBottom: 11,
  },
  roastLine: {
    flexDirection: 'row',
    gap: 9,
    marginTop: 8,
  },
  bullet: {
    color: '#E05A47',
    fontSize: 15,
    lineHeight: 20,
  },
  roastText: {
    flex: 1,
    color: '#344956',
    fontSize: 13,
    lineHeight: 20,
  },
  cardFootnote: {
    color: '#8B9696',
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 1.1,
    marginTop: 16,
  },
  feedHeader: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginTop: 32,
    marginBottom: 13,
  },
  feedTitle: {
    color: '#13293D',
    fontFamily: 'Georgia',
    fontSize: 23,
    fontWeight: '700',
    marginTop: 4,
  },
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 3,
    borderWidth: 1,
    borderColor: '#13293D',
    backgroundColor: '#FFFDF9',
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#E05A47',
  },
  liveText: {
    color: '#13293D',
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 1,
  },
  emptyCard: {
    alignItems: 'center',
    padding: 19,
    borderRadius: 5,
    backgroundColor: '#FFFDF9',
    borderWidth: 2,
    borderColor: '#13293D',
    borderStyle: 'dashed',
  },
  emptyIcon: {
    color: '#1B6CA8',
    fontSize: 25,
    marginBottom: 5,
  },
  emptyText: {
    color: '#647278',
    fontFamily: 'Georgia',
    fontSize: 13,
    fontStyle: 'italic',
    textAlign: 'center',
  },
  feedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 11,
    marginBottom: 10,
    borderRadius: 5,
    backgroundColor: '#FFFDF9',
    borderWidth: 1.5,
    borderColor: '#13293D',
    shadowColor: '#13293D',
    shadowOffset: { width: 2, height: 2 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 2,
  },
  feedScore: {
    width: 46,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 4,
    backgroundColor: '#F2D78C',
    borderWidth: 1,
    borderColor: '#13293D',
  },
  feedScoreNumber: {
    color: '#13293D',
    fontFamily: 'Georgia',
    fontSize: 18,
    fontWeight: '700',
  },
  feedScoreLabel: {
    color: '#53636A',
    fontSize: 7,
    fontWeight: '800',
  },
  feedDetails: {
    flex: 1,
    minWidth: 0,
  },
  feedHeadline: {
    color: '#13293D',
    fontFamily: 'Georgia',
    fontSize: 13,
    fontWeight: '700',
  },
  feedMeta: {
    color: '#718087',
    fontSize: 9,
    marginTop: 4,
  },
  feedDate: {
    color: '#718087',
    fontSize: 8,
  },
  pageFootnote: {
    color: '#87918D',
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 1.4,
    textAlign: 'center',
    marginTop: 23,
  },
});
