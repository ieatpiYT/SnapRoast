import { initializeApp } from 'firebase/app';
import { initializeAuth } from 'firebase/auth';
// @ts-ignore - getReactNativePersistence is exported in the React Native bundle
import { getReactNativePersistence } from '@firebase/auth';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: "AIzaSyDVGTvRgPnNDfTSso1MrMs5BTkTZ_jsXjQ",
  authDomain: "https://firebaseapp.com",
  projectId: "snaproast-83c35",
  storageBucket: "snaproast-83c35.firebasestorage.app",
  messagingSenderId: "233179099455",
  appId: "1:233179099455:web:044f5fa07124d32274238a",
};

const app = initializeApp(firebaseConfig);

export const auth = initializeAuth(app, {
  persistence: getReactNativePersistence(AsyncStorage),
});

export const db = getFirestore(app);
