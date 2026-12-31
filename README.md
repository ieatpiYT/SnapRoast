# SnapRoast

**Snap a photo. Get roasted. Climb the leaderboard.**

SnapRoast is an AI-powered mobile app built with Expo, React Native, Firebase, and Gemini. Users can sign in, snap or upload a photo, receive a humorous AI-generated score and three personalized roasts, then compete on a live leaderboard.

## Features

- **Email/password authentication** — Sign up, sign in, and stay signed in between sessions.
- **Camera and gallery support** — Take a new photo or choose an existing image, including on an Android emulator.
- **AI-generated roasts** — Send the selected image to Gemini and receive a score from 0–100 plus three roast callouts.
- **Live leaderboard** — Save roast scores to Cloud Firestore and display the top and worst scores in real time.
- **Native mobile feedback** — Use haptics for actions such as signing in and taking a photo.

## Architecture

```mermaid
flowchart TD
    subgraph PHONE["1. YOUR PHONE SCREEN — src/app/"]
        LOGIN["login.tsx<br/>Signs users in/up"]
        INDEX["index.tsx<br/>Snaps/picks a photo<br/>and sends it to Gemini AI"]
        BOARD["leaderboard.tsx<br/>Shows top/worst roast scores live"]
    end

    subgraph FIREBASE["2. FIREBASE — firebaseConfig.ts"]
        AUTH["Firebase Auth<br/>Remembers who you are"]
        DB["Cloud Firestore<br/>Saves roast scores"]
    end

    subgraph GEMINI["3. GEMINI AI API"]
        AI["Looks at the photo<br/>Returns a score (0–100) + 3 roasts"]
    end

    LOGIN -->|"Email + password"| AUTH
    AUTH -->|"Authenticated session"| LOGIN
    INDEX -->|"Photo"| AI
    AI -->|"Score + 3 roasts"| INDEX
    INDEX -->|"Save roast score"| DB
    DB -->|"Live score updates"| BOARD
```

## How It Works

1. A user creates an account or signs in with Firebase Authentication.
2. The user takes a photo with the device camera or picks one from the gallery.
3. The app sends the image to a Gemini model that supports image input.
4. Gemini returns a score from 0–100 and three humorous roast callouts.
5. The app displays the result and saves the roast score to Cloud Firestore.
6. The leaderboard listens for Firestore updates and refreshes as new scores arrive.

## Tech Stack

| Layer | Technology |
| --- | --- |
| Mobile framework | Expo + React Native |
| Language | TypeScript |
| Navigation | Expo Router |
| Authentication | Firebase Authentication |
| Database | Cloud Firestore |
| AI vision | Google Gemini API |
| Camera and gallery | `expo-camera` and `expo-image-picker` |
| Haptics | `expo-haptics` |
| Session persistence | `@react-native-async-storage/async-storage` |

## Project Structure

```text
SnapRoast/
├── src/
│   └── app/
│       ├── _layout.tsx       # Auth gate and app navigation
│       ├── login.tsx         # Sign-up and sign-in screen
│       ├── index.tsx         # Camera, photo picker, and AI roast flow
│       └── leaderboard.tsx   # Live top/worst roast leaderboard
├── firebaseConfig.ts         # Firebase initialization, Auth, and Firestore
├── metro.config.js           # Metro bundler configuration
├── app.json                  # Expo app configuration
└── package.json              # Dependencies and scripts
```

## Getting Started

### Prerequisites

- Node.js and npm
- Android Studio with an Android emulator configured
- A Firebase project
- A Google AI Studio account and Gemini API key

### 1. Install dependencies

```bash
npm install
```

If you are recreating the project and the native packages are not already listed in `package.json`, install them with Expo:

```bash
npx expo install firebase @react-native-async-storage/async-storage expo-camera expo-image-picker expo-haptics
```

### 2. Configure Firebase

In the [Firebase Console](https://console.firebase.google.com/):

1. Create a project and register a **Web** app.
2. Enable **Authentication → Sign-in method → Email/Password**.
3. Create a **Cloud Firestore** database.
4. Copy the web app configuration into `firebaseConfig.ts`.

The configuration should look like this:

```ts
const firebaseConfig = {
  apiKey: "YOUR_FIREBASE_API_KEY",
  authDomain: "YOUR_PROJECT_ID.firebaseapp.com",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_PROJECT_ID.firebasestorage.app",
  messagingSenderId: "YOUR_MESSAGING_SENDER_ID",
  appId: "YOUR_FIREBASE_APP_ID",
};
```

`firebaseConfig.ts` should export the initialized `auth` and `db` instances. Use React Native persistence with AsyncStorage so users remain signed in after reopening the app.

> **Note:** Do not initialize Firebase Analytics with `getAnalytics()` in the React Native app. The browser-oriented Analytics SDK expects a web environment.

### 3. Configure Gemini

Create an API key in [Google AI Studio](https://aistudio.google.com/) and configure it where `src/app/index.tsx` makes its Gemini request. Use a Gemini model that supports image input, and request a structured response containing:

- A numeric `score` from 0–100
- An array of exactly three `roasts`

For local development, keep the key in an environment file that is excluded from Git rather than committing it to the repository.

> **Important:** A key bundled into a mobile app can be extracted. Direct Gemini requests are convenient for a prototype, but a public production release should send the image through a trusted backend that keeps the Gemini key server-side.

### 4. Run on Android

For the first development build, or after adding native packages:

```bash
npx expo run:android
```

After the development build is installed, start the Metro bundler with:

```bash
npx expo start
```

Press `a` in the Expo terminal to open the app on the Android emulator.

> **Emulator tip:** Use the gallery picker for testing if the emulator does not provide a usable camera image.

## Testing Checklist

- [ ] Create a new account with email and password.
- [ ] Sign out, then sign back in with the same account.
- [ ] Close and reopen the app to confirm the session persists.
- [ ] Take a photo with the camera.
- [ ] Pick a photo from the gallery.
- [ ] Confirm Gemini returns one score and three roasts.
- [ ] Save a roast score to Firestore.
- [ ] Confirm the leaderboard updates without manually reloading.
- [ ] Test both high and low scores to verify leaderboard ordering.

## Security Notes

- Never commit a Gemini API key or other private secret to GitHub.
- Use Firestore test mode only for temporary local development. Before sharing the app, add security rules that restrict reads and writes appropriately.
- Validate score values and roast content before saving them to Firestore.
- Consider moving Gemini requests behind a backend before publishing the app.

## Troubleshooting

### The app still uses an old project name or path

Regenerate the native Android project and rebuild:

```bash
npx expo prebuild --clean --platform android
npx expo run:android
```

### The emulator is installed but the app is not running

Start Metro and launch the existing development build instead of rebuilding everything:

```bash
npx expo start
```

Then press `a`.

### The camera is awkward to test on an emulator

Use the **Pick from Gallery** option with any test image. This exercises the same Gemini and leaderboard flow without requiring a physical camera.

## Future Improvements

- Roast history and personal statistics
- Multiple roast categories, such as desk setups, outfits, and study notes
- Friend-only leaderboards
- Shareable roast result cards
- Moderation and reporting tools
- A server-side Gemini proxy for production API-key protection

---
