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

const ROAST_MODES = ['Desk Setup', 'Outfit Check', 'Study Notes'] as const;
type RoastMode = (typeof ROAST_MODES)[number];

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
  const [selectedMode, setSelectedMode] = useState<RoastMode>(ROAST_MODES[0]);
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [result, setResult] = useState<Roast | null>(null);
  const [resultMode, setResultMode] = useState<RoastMode>(ROAST_MODES[0]);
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
                typeof data.category === 'string' ? data.category : 'Roast',
              score: typeof data.score === 'number' ? data.score : 0,
              headline:
                typeof data.headline === 'string' ? data.headline : 'Fresh roast',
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
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-4-neon:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    text: `Roast this image in the "${selectedMode}" category. Keep it playful, concise, and good-natured. Return exactly three short, punchy roast bullets. Respond only with JSON matching this shape: {"score": number from 0 to 100, "headline": string, "roasts": [string, string, string]}.`,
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
        throw new Error(payload.error?.message ?? 'Gemini could not analyze this image.');
      }

      const generatedText = payload.candidates?.[0]?.content?.parts
        ?.map((part) => part.text ?? '')
        .join('')
        .trim();
      if (!generatedText) {
        throw new Error('Gemini returned an empty response. Please try another image.');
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
        category: selectedMode,
        score: roast.score,
        headline: roast.headline,
        roasts: roast.roasts,
        createdAt: serverTimestamp(),
      });

      setResult(roast);
      setResultMode(selectedMode);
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
        Alert.alert('Image unavailable', 'Could not read the selected image. Please try again.');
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
          <View style={styles.brand}>
            <Text style={styles.eyebrow}>AI CAMERA CRITIC</Text>
            <Text style={styles.logo}>SnapRoast</Text>
          </View>
          <TouchableOpacity
            accessibilityRole="button"
            onPress={handleSignOut}
            style={styles.signOutButton}
          >
            <Text style={styles.signOutText}>Sign Out</Text>
          </TouchableOpacity>
        </View>
        <Text style={styles.email}>{auth.currentUser?.email ?? 'Signed in'}</Text>

        <View style={styles.intro}>
          <Text style={styles.heading}>Ready for the truth?</Text>
          <Text style={styles.subtitle}>
            Pick a photo. We&apos;ll keep the roast spicy, not mean.
          </Text>
        </View>

        <Text style={styles.sectionLabel}>CHOOSE YOUR ROAST</Text>
        <View style={styles.modeRow}>
          {ROAST_MODES.map((mode) => (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityState={{
                selected: selectedMode === mode,
                disabled: loading,
              }}
              disabled={loading}
              key={mode}
              onPress={() => setSelectedMode(mode)}
              style={[
                styles.modePill,
                selectedMode === mode && styles.modePillSelected,
              ]}
            >
              <Text
                style={[
                  styles.modeText,
                  selectedMode === mode && styles.modeTextSelected,
                ]}
              >
                {mode}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.captureRow}>
          <TouchableOpacity
            accessibilityRole="button"
            disabled={loading}
            onPress={() => pickImage('camera')}
            style={[styles.captureButton, loading && styles.disabled]}
          >
            <Text style={styles.captureIcon}>◎</Text>
            <Text style={styles.captureTitle}>Take a photo</Text>
            <Text style={styles.captureHint}>Open camera</Text>
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            disabled={loading}
            onPress={() => pickImage('gallery')}
            style={[styles.captureButton, loading && styles.disabled]}
          >
            <Text style={styles.captureIcon}>▧</Text>
            <Text style={styles.captureTitle}>Choose photo</Text>
            <Text style={styles.captureHint}>From your gallery</Text>
          </TouchableOpacity>
        </View>

        {imageUri && (
          <View style={styles.previewCard}>
            <Image source={{ uri: imageUri }} style={styles.previewImage} />
            {loading && (
              <View style={styles.loadingOverlay}>
                <ActivityIndicator size="large" color="#FF5E3A" />
                <Text style={styles.loadingText}>Analyzing your {selectedMode.toLowerCase()}...</Text>
              </View>
            )}
          </View>
        )}

        {result && (
          <View style={styles.resultCard}>
            <View style={styles.resultTop}>
              <Text style={styles.sectionLabel}>{resultMode.toUpperCase()}</Text>
              <Text style={styles.score}>{Math.round(result.score)}<Text style={styles.scoreSuffix}>/100</Text></Text>
            </View>
            <Text style={styles.resultHeadline}>{result.headline}</Text>
            {result.roasts.map((line, index) => (
              <View key={`${index}-${line}`} style={styles.roastLine}>
                <Text style={styles.bullet}>•</Text>
                <Text style={styles.roastText}>{line}</Text>
              </View>
            ))}
          </View>
        )}

        <View style={styles.feedHeader}>
          <View>
            <Text style={styles.sectionLabel}>THE ROAST BOARD</Text>
            <Text style={styles.feedTitle}>Freshly roasted</Text>
          </View>
          <Text style={styles.liveBadge}>LIVE</Text>
        </View>

        {feed.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>No roasts yet. Be the first to serve one.</Text>
          </View>
        ) : (
          feed.map((roast) => (
            <View key={roast.id} style={styles.feedCard}>
              <View style={styles.feedScore}>
                <Text style={styles.feedScoreNumber}>{Math.round(roast.score)}</Text>
                <Text style={styles.feedScoreLabel}>SCORE</Text>
              </View>
              <View style={styles.feedDetails}>
                <Text numberOfLines={1} style={styles.feedHeadline}>{roast.headline}</Text>
                <Text numberOfLines={1} style={styles.feedMeta}>
                  {roast.category} · {roast.userEmail}
                </Text>
              </View>
              <Text style={styles.feedDate}>
                {roast.createdAt?.toDate().toLocaleDateString() ?? 'Now'}
              </Text>
            </View>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#0A0A0C',
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 36,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brand: {
    gap: 3,
  },
  eyebrow: {
    color: '#FF5E3A',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.7,
  },
  logo: {
    color: '#FFFFFF',
    fontSize: 25,
    fontWeight: '900',
  },
  signOutButton: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#303038',
    paddingHorizontal: 13,
    paddingVertical: 9,
  },
  signOutText: {
    color: '#D5D5DC',
    fontSize: 12,
    fontWeight: '700',
  },
  email: {
    color: '#777782',
    fontSize: 12,
    marginTop: 5,
  },
  intro: {
    marginTop: 28,
    marginBottom: 22,
  },
  heading: {
    color: '#FFFFFF',
    fontSize: 26,
    fontWeight: '900',
    letterSpacing: -0.5,
  },
  subtitle: {
    color: '#9A9AA6',
    fontSize: 14,
    lineHeight: 20,
    marginTop: 6,
  },
  sectionLabel: {
    color: '#888894',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.4,
  },
  modeRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
    marginBottom: 16,
  },
  modePill: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 40,
    paddingHorizontal: 5,
    borderRadius: 12,
    backgroundColor: '#141418',
    borderWidth: 1,
    borderColor: '#26262E',
  },
  modePillSelected: {
    backgroundColor: '#321E1A',
    borderColor: '#FF5E3A',
  },
  modeText: {
    color: '#A6A6B0',
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'center',
  },
  modeTextSelected: {
    color: '#FF8064',
  },
  captureRow: {
    flexDirection: 'row',
    gap: 12,
  },
  captureButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 118,
    padding: 14,
    borderRadius: 18,
    backgroundColor: '#141418',
    borderWidth: 1,
    borderColor: '#292930',
  },
  disabled: {
    opacity: 0.55,
  },
  captureIcon: {
    color: '#FF5E3A',
    fontSize: 25,
    marginBottom: 6,
  },
  captureTitle: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  captureHint: {
    color: '#858590',
    fontSize: 11,
    marginTop: 4,
  },
  previewCard: {
    overflow: 'hidden',
    position: 'relative',
    marginTop: 16,
    borderRadius: 18,
    backgroundColor: '#141418',
  },
  previewImage: {
    width: '100%',
    height: 230,
    resizeMode: 'cover',
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(10, 10, 12, 0.76)',
    gap: 12,
  },
  loadingText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  resultCard: {
    marginTop: 16,
    padding: 18,
    borderRadius: 18,
    backgroundColor: '#141418',
    borderWidth: 1,
    borderColor: '#303038',
  },
  resultTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  score: {
    color: '#FF5E3A',
    fontSize: 23,
    fontWeight: '900',
  },
  scoreSuffix: {
    color: '#858590',
    fontSize: 12,
    fontWeight: '700',
  },
  resultHeadline: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '900',
    marginTop: 12,
    marginBottom: 12,
  },
  roastLine: {
    flexDirection: 'row',
    gap: 9,
    marginTop: 8,
  },
  bullet: {
    color: '#FF5E3A',
    fontSize: 16,
    lineHeight: 21,
  },
  roastText: {
    flex: 1,
    color: '#C4C4CC',
    fontSize: 13,
    lineHeight: 20,
  },
  feedHeader: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginTop: 28,
    marginBottom: 12,
  },
  feedTitle: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '900',
    marginTop: 4,
  },
  liveBadge: {
    overflow: 'hidden',
    color: '#FF8064',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1.1,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: '#321E1A',
  },
  emptyCard: {
    padding: 18,
    borderRadius: 16,
    backgroundColor: '#141418',
    borderWidth: 1,
    borderColor: '#26262E',
  },
  emptyText: {
    color: '#898994',
    fontSize: 13,
    textAlign: 'center',
  },
  feedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 13,
    marginBottom: 9,
    borderRadius: 15,
    backgroundColor: '#141418',
    borderWidth: 1,
    borderColor: '#24242B',
  },
  feedScore: {
    width: 43,
    height: 43,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: '#321E1A',
  },
  feedScoreNumber: {
    color: '#FF8064',
    fontSize: 15,
    fontWeight: '900',
  },
  feedScoreLabel: {
    color: '#D09080',
    fontSize: 7,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  feedDetails: {
    flex: 1,
    minWidth: 0,
  },
  feedHeadline: {
    color: '#EDEDF1',
    fontSize: 13,
    fontWeight: '800',
  },
  feedMeta: {
    color: '#858590',
    fontSize: 10,
    marginTop: 4,
  },
  feedDate: {
    color: '#777782',
    fontSize: 9,
  },
});
