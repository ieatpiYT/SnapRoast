import * as Haptics from 'expo-haptics';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  signOut,
  signInWithEmailAndPassword,
} from 'firebase/auth';
import { useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { auth } from '../../firebaseConfig';

export default function LoginScreen() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSignUp, setIsSignUp] = useState(false);
  const [loading, setLoading] = useState(false);
  const [verificationLoading, setVerificationLoading] = useState(false);
  const [currentUser, setCurrentUser] = useState(auth.currentUser);

  useEffect(() => {
    return onAuthStateChanged(auth, setCurrentUser);
  }, []);

  const handleAuth = async () => {
    if (!email.trim() || !password.trim()) {
      Alert.alert('Missing Info', 'Enter both an email and password.');
      return;
    }

    setLoading(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    try {
      if (isSignUp) {
        const userCredential = await createUserWithEmailAndPassword(
          auth,
          email.trim(),
          password,
        );
        await sendEmailVerification(userCredential.user);
        Alert.alert(
          'Check your inbox',
          'We sent you a verification link. Verify your email before continuing.',
        );
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (error: any) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Alert.alert('Auth Failed', error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleVerificationCheck = async () => {
    setVerificationLoading(true);
    try {
      await auth.currentUser?.reload();
      const refreshedUser = auth.currentUser;
      if (refreshedUser?.emailVerified) {
        setCurrentUser(refreshedUser);
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        router.replace('/');
      } else {
        Alert.alert(
          'Still waiting',
          'We haven’t seen the verification yet. Open the link in your inbox, then try again.',
        );
      }
    } catch (error: any) {
      Alert.alert('Could not check verification', error.message);
    } finally {
      setVerificationLoading(false);
    }
  };

  const handleResendVerification = async () => {
    const user = auth.currentUser;
    if (!user) {
      Alert.alert('No account signed in', 'Sign in again to request a new link.');
      return;
    }

    setVerificationLoading(true);
    try {
      await sendEmailVerification(user);
      Alert.alert('Link sent', 'Check your inbox for a new verification link.');
    } catch (error: any) {
      Alert.alert('Could not resend link', error.message);
    } finally {
      setVerificationLoading(false);
    }
  };

  const handleVerificationSignOut = async () => {
    setVerificationLoading(true);
    try {
      await signOut(auth);
      setCurrentUser(null);
    } catch (error: any) {
      Alert.alert('Sign out failed', error.message);
    } finally {
      setVerificationLoading(false);
    }
  };

  const toggleAuthMode = () => {
    void Haptics.selectionAsync();
    setIsSignUp((current) => !current);
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboard}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.topNote}>
            <Text style={styles.topNoteText}>FIELD NOTES · NO. 01</Text>
            <View style={styles.sunStamp}>
              <Text style={styles.sunStampText}>☼</Text>
            </View>
          </View>

          <View style={styles.card}>
            <View style={styles.cardRule} />
            {currentUser && !currentUser.emailVerified ? (
              <>
                <Text style={styles.badge}>ONE LAST LITTLE STEP</Text>
                <Text style={styles.title}>Verify your email</Text>
                <Text style={styles.subtitle}>
                  We sent a note to{' '}
                  <Text style={styles.emailAddress}>{currentUser.email}</Text>.
                  Tap the link in that email, then come back here.
                </Text>

                <TouchableOpacity
                  activeOpacity={0.78}
                  style={[styles.button, verificationLoading && styles.buttonDisabled]}
                  onPress={handleVerificationCheck}
                  disabled={verificationLoading}
                >
                  <Text style={styles.buttonText}>
                    {verificationLoading ? 'Checking…' : 'I’ve Verified — Continue  →'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.7}
                  style={[styles.secondaryButton, verificationLoading && styles.buttonDisabled]}
                  onPress={handleResendVerification}
                  disabled={verificationLoading}
                >
                  <Text style={styles.secondaryButtonText}>Resend Link</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.65}
                  style={styles.switchBtn}
                  onPress={handleVerificationSignOut}
                  disabled={verificationLoading}
                >
                  <Text style={styles.switchText}>Sign Out</Text>
                </TouchableOpacity>
              </>
            ) : (
              <>
                <Text style={styles.badge}>A LITTLE HONESTY, PLEASE</Text>
                <Text style={styles.title}>Snap<Text style={styles.titleAccent}>Roast</Text></Text>
                <Text style={styles.subtitle}>
                  {isSignUp
                    ? 'Start your field notes. Your photos are about to get a friendly reality check.'
                    : 'A tiny bit of sunshine, a candid opinion, and your roast history—all in one place.'}
                </Text>

                <Text style={styles.fieldLabel}>EMAIL ADDRESS</Text>
                <TextInput
                  style={styles.input}
                  placeholder="you@example.com"
                  placeholderTextColor="#8A8D8D"
                  autoCapitalize="none"
                  autoComplete="email"
                  keyboardType="email-address"
                  textContentType="emailAddress"
                  value={email}
                  onChangeText={setEmail}
                />

                <Text style={styles.fieldLabel}>PASSWORD</Text>
                <TextInput
                  style={styles.input}
                  placeholder="At least 6 characters"
                  placeholderTextColor="#8A8D8D"
                  secureTextEntry
                  autoComplete={isSignUp ? 'new-password' : 'current-password'}
                  textContentType={isSignUp ? 'newPassword' : 'password'}
                  value={password}
                  onChangeText={setPassword}
                />

                <TouchableOpacity
                  activeOpacity={0.78}
                  style={[styles.button, loading && styles.buttonDisabled]}
                  onPress={handleAuth}
                  disabled={loading}
                >
                  <Text style={styles.buttonText}>
                    {loading ? 'One moment…' : isSignUp ? 'Make my account  →' : 'Come on in  →'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.65}
                  style={styles.switchBtn}
                  onPress={toggleAuthMode}
                >
                  <Text style={styles.switchText}>
                    {isSignUp
                      ? 'Already have a note? Sign in'
                      : 'New around here? Create an account'}
                  </Text>
                </TouchableOpacity>
              </>
            )}
          </View>

          <Text style={styles.footer}>MADE FOR THE LOVE OF A GOOD LAUGH</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F6F1E7',
  },
  keyboard: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 24,
  },
  topNote: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
    paddingHorizontal: 4,
  },
  topNoteText: {
    color: '#1B6CA8',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.8,
  },
  sunStamp: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 21,
    backgroundColor: '#F2D78C',
    borderWidth: 2,
    borderColor: '#13293D',
  },
  sunStampText: {
    color: '#E05A47',
    fontSize: 27,
    lineHeight: 32,
  },
  card: {
    backgroundColor: '#FFFDF9',
    borderRadius: 8,
    padding: 26,
    borderWidth: 2,
    borderColor: '#13293D',
    shadowColor: '#13293D',
    shadowOffset: { width: 3, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 3,
  },
  cardRule: {
    height: 5,
    width: 48,
    backgroundColor: '#E05A47',
    marginBottom: 22,
  },
  badge: {
    color: '#1B6CA8',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.5,
    marginBottom: 8,
  },
  title: {
    color: '#13293D',
    fontFamily: 'Georgia',
    fontSize: 39,
    fontWeight: '700',
    letterSpacing: -1.5,
    marginBottom: 10,
  },
  titleAccent: {
    color: '#E05A47',
  },
  subtitle: {
    color: '#56636A',
    fontSize: 14,
    lineHeight: 21,
    marginBottom: 22,
  },
  emailAddress: {
    color: '#13293D',
    fontWeight: '800',
  },
  fieldLabel: {
    color: '#13293D',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.1,
    marginBottom: 7,
  },
  input: {
    backgroundColor: '#F6F1E7',
    color: '#13293D',
    borderRadius: 5,
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontSize: 15,
    marginBottom: 16,
    borderWidth: 1.5,
    borderColor: '#B9C1BF',
  },
  button: {
    backgroundColor: '#1B6CA8',
    borderRadius: 5,
    padding: 15,
    alignItems: 'center',
    marginTop: 4,
    borderWidth: 2,
    borderColor: '#13293D',
    shadowColor: '#13293D',
    shadowOffset: { width: 3, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 3,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonText: {
    color: '#FFFDF9',
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  secondaryButton: {
    alignItems: 'center',
    padding: 13,
    marginTop: 13,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: '#1B6CA8',
    backgroundColor: '#FFFDF9',
  },
  secondaryButtonText: {
    color: '#1B6CA8',
    fontSize: 14,
    fontWeight: '800',
  },
  switchBtn: {
    marginTop: 22,
    alignItems: 'center',
    paddingVertical: 4,
  },
  switchText: {
    color: '#1B6CA8',
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
  footer: {
    color: '#7C8582',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1.4,
    textAlign: 'center',
    marginTop: 27,
  },
});
