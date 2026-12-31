# SnapRoast

**Snap a photo. Get roasted. Climb the leaderboard.**

SnapRoast is an AI-powered mobile app built with **Expo**, **React Native**, **Firebase**, and **Gemini**. Users sign up or sign in, stay authenticated across restarts, capture or pick a photo (including on an Android emulator), receive a `0–100` score with three personalized roasts from Gemini, and compete on a live Cloud Firestore leaderboard.

---

## Key Features

- **Persistent Auth Flow:** Email/password sign-up, sign-in, sign-out, and AsyncStorage session restoration via a root auth gate.
- **Camera & Gallery Capture:** Native camera capture (`expo-camera`) plus gallery picker (`expo-image-picker`) for fast emulator testing.
- **Multimodal AI Roasts:** Sends the photo + mode context to Gemini and parses a structured `score` (`0–100`) and `roasts` array.
- **Live Leaderboard:** Real-time Firestore listener (`onSnapshot`) surfacing top and lowest scores.
- **Native Feedback:** Tactile haptics (`expo-haptics`) on auth actions, capture, and errors.

---

## System Architecture & Security (UML)

### Component & Trust-Boundary Diagram

```text
+=======================================================================+
|                        TRUST BOUNDARY: CLIENT                         |
|                 Mobile App (Expo / React Native / Android)            |
|                                                                       |
|  +-----------------------+     auth state      +-------------------+  |
|  |  src/app/_layout.tsx  | ==================> |  src/app/login.tsx|  |
|  |     <<Auth Gate>>     | <================== |  Sign Up / Login  |  |
|  +-----------+-----------+     router.replace  +---------+---------+  |
|              |                                           |            |
|              | authenticated                             | credentials  |
|              v                                           |            |
|  +-----------------------+                               |            |
|  |   src/app/index.tsx   |                               |            |
|  | Camera / AI / Feed UI |                               |            |
|  +-----+-----------+-----+                               |            |
|        |           |                                     |            |
| (1) Base64   (2) SDK calls                               |            |
+--------|-----------|-------------------------------------|------------+
         |           |                                     |
         |           | HTTPS / TLS                         | HTTPS / TLS
         |           v                                     v
         |   +-------------------------------------------------------+
         |   |              TRUST BOUNDARY: FIREBASE CLOUD           |
         |   |                                                       |
         |   |  +---------------------+   +-----------------------+  |
         |   |  |   Firebase Auth     |   |    Cloud Firestore    |  |
         |   |  | ID Token / JWT +    |   |  roasts collection    |  |
         |   |  | Refresh Session     |   |  (Security Rules)     |  |
         |   |  +---------------------+   +-----------------------+  |
         |   +-------------------------------------------------------+
         |
         | HTTPS + API Key (Prototype: EXPO_PUBLIC_GEMINI_API_KEY)
         v
+-----------------------------------------------------------------------+
|                 TRUST BOUNDARY: GOOGLE GEMINI API                     |
|  gemini-2.5-flash  --->  Vision Inference  --->  JSON (score, roasts) |
+-----------------------------------------------------------------------+
```

### Auth & Session Persistence Sequence Diagram

```text
User          login.tsx       _layout.tsx      Firebase Auth      AsyncStorage
 |                |                 |                  |                 |
 |-- email/pw --->|                 |                  |                 |
 |                |-- signIn / signUp() -------------->|                 |
 |                |                 |                  |-- persist token ->|
 |                |                 |<-- onAuthState ----|                 |
 |                |                 |    Changed(user) |                 |
 |                |<-- route('/') --|                  |                 |
 |                                                                       |
 |  [App Closed & Reopened]                                              |
 |                                  |-- read session ------------------->|
 |                                  |<-- restored token -----------------|
 |                                  |-- skip /login; render index.tsx    |
```

### Security & Design Trade-Offs

| Concern | Current MVP Choice | Production Upgrade |
| :--- | :--- | :--- |
| **Session Auth** | Firebase Auth + `AsyncStorage` persistence + `_layout.tsx` guard | Add email verification, MFA, and strict `request.auth != null` Firestore rules |
| **Database Access** | Firestore client SDK (`db`) | Lock writes to authenticated `uid` ownership & validate `score` bounds (`0..100`) |
| **Gemini API Key** | Direct client call via `EXPO_PUBLIC_GEMINI_API_KEY` | Backend proxy (Cloud Function / server) so secret keys never ship in the APK |
| **Payload Size** | Compressed Base64 image from picker/camera | Upload media to object storage or resize/proxy before inference |

---

## How It Works

1. **Authenticate:** `_layout.tsx` listens to `onAuthStateChanged`. Unauthenticated users are routed to `/login`; signed-in users enter `/`.
2. **Capture:** The user snaps a photo or selects one from the gallery (with optional category/mode context).
3. **Infer:** The client sends the image + JSON schema instructions to Gemini (`gemini-2.5-flash`).
4. **Persist:** Validated results (`userEmail`, `category`, `score`, `headline`, `roasts`, `createdAt`) are written to the `roasts` collection in Cloud Firestore.
5. **Stream:** Leaderboard queries subscribe via `onSnapshot` so new scores appear without manual refreshes.

---

## Tech Stack

| Layer | Technology | Role |
| :--- | :--- | :--- |
| Framework | Expo + React Native | Cross-platform mobile runtime & dev builds |
| Language | TypeScript | Static typing across UI and Firebase calls |
| Routing | Expo Router (`src/app/`) | File-based navigation & auth gate |
| Auth | Firebase Authentication | Email/password accounts & token lifecycle |
| Database | Cloud Firestore | Document storage & real-time updates |
| Persistence | `@react-native-async-storage/async-storage` | Local session storage across restarts |
| AI Vision | Google Gemini API (`gemini-2.5-flash`) | Image critique & structured JSON output |
| Device APIs | `expo-camera`, `expo-image-picker`, `expo-haptics` | Capture, gallery selection, haptics |

---

## Project Structure

```text
SnapRoast/
├── src/
│   └── app/
│       ├── _layout.tsx          # Root layout & declarative Auth Gate
│       ├── login.tsx            # Sign-up / sign-in UI + Firebase Auth
│       ├── index.tsx            # Camera/gallery capture, Gemini call, live feed
│       └── leaderboard.tsx      # Dedicated top / worst roast rankings (if split)
├── firebaseConfig.ts            # Firebase app, Auth persistence, Firestore exports
├── .env                         # Local secrets (gitignored): EXPO_PUBLIC_GEMINI_API_KEY
├── .gitignore                   # Excludes .env, node_modules, native build artifacts
├── app.json                     # Expo app metadata, scheme, Android package
└── package.json                 # Dependencies & scripts
```

---

## Getting Started

### Prerequisites

- **Node.js** (LTS) and **npm**
- **Android Studio** + Android Emulator (e.g., `Medium_Phone_API_37.0`) with SDK / `adb` configured
- **Firebase Project** (Auth Email/Password + Cloud Firestore enabled)
- **Google AI Studio API Key**

### 1. Install Dependencies

```bash
npm install
```

If recreating from scratch, install Expo-compatible modules:

```bash
npx expo install firebase @react-native-async-storage/async-storage expo-camera expo-image-picker expo-haptics
```

### 2. Configure Firebase

1. Open the [Firebase Console](https://console.firebase.google.com/) and create a project (`SnapRoast`).
2. Register a **Web** app (`</>`) and copy the config values.
3. Enable **Build -> Authentication -> Sign-in method -> Email/Password**.
4. Enable **Build -> Firestore Database** (start in test mode for local dev; tighten rules before release).
5. Ensure `firebaseConfig.ts` initializes `auth` with React Native `AsyncStorage` persistence and exports `auth` and `db` (do **not** call `getAnalytics()` in React Native).

```ts
import { initializeApp } from "firebase/app";
import { initializeAuth } from "firebase/auth";
// @ts-ignore - React Native bundle exports getReactNativePersistence
import { getReactNativePersistence } from "@firebase/auth";
import { getFirestore } from "firebase/firestore";
import AsyncStorage from "@react-native-async-storage/async-storage";

const firebaseConfig = {
  apiKey: "YOUR_FIREBASE_API_KEY",
  authDomain: "YOUR_PROJECT_ID.firebaseapp.com",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_PROJECT_ID.firebasestorage.app",
  messagingSenderId: "YOUR_MESSAGING_SENDER_ID",
  appId: "YOUR_FIREBASE_APP_ID",
};

const app = initializeApp(firebaseConfig);

export const auth = initializeAuth(app, {
  persistence: getReactNativePersistence(AsyncStorage),
});

export const db = getFirestore(app);
```

### 3. Configure Gemini Environment Variable

Create `.env` in the project root (and confirm `.env` is in `.gitignore`):

```env
EXPO_PUBLIC_GEMINI_API_KEY=your_gemini_api_key_here
```

### 4. Build & Run on Android (Development Build)

First build (or after adding native dependencies):

```bash
npx expo run:android
```

Subsequent sessions (with emulator running):

```bash
npx expo start --clear
```

Press `s` if you need to switch to **Development Build**, then press `a` to launch on the Android emulator.

---

## Verification Checklist

- [ ] Sign up with a new email/password account and land on the main screen.
- [ ] Sign out, sign back in, and verify session persistence after force-closing the app.
- [ ] Capture or pick a photo on the emulator (`base64` payload populated).
- [ ] Confirm Gemini returns a numeric `score` (`0–100`) and 3 `roasts` without JSON parse errors.
- [ ] Verify the new document appears in Firestore and updates the live leaderboard without reload.
- [ ] Confirm `.env` is not tracked by `git status`.

---

## Troubleshooting

| Symptom | Cause | Fix |
| :--- | :--- | :--- |
| Old app name / Gradle path error after rename | Stale native `android/` folder | Run `npx expo prebuild --clean --platform android && npx expo run:android` |
| Stale code or `.env` not picked up | Metro bundler cache | Run `npx expo start --clear` |
| Emulator camera is blank/awkward | Virtual camera limitation | Use the **Pick from Gallery** flow with test images |
| `Unable to locate a Java Runtime` | `JAVA_HOME` unset | Point `JAVA_HOME` to Android Studio's bundled `jbr` in `~/.zshrc` |

---

## Roadmap

- Personal roast history & category filters (desk setup, outfits, study notes)
- Server-side Gemini proxy + API key restrictions before public launch
- Stricter Firestore security rules (user-scoped writes & schema validation)
- Shareable roast summary cards and moderation controls
```
