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

### System & Auth Flow

```text
+-------------------------------------------------------+
|              MOBILE CLIENT (Expo / Android)           |
|                                                       |
|  [_layout.tsx: Auth Gate]                             |
|       │                                               |
|       ├──▶ Not Logged In ──▶ [login.tsx]              |
|       │                                               |
|       └──▶ Logged In ──────▶ [index.tsx]              |
|                                 │                     |
|                        (Photo + Base64)               |
+---------------------------------|---------------------+
           │                      │
           ▼                      ▼
+--------------------+  +-------------------------------+
|   FIREBASE CLOUD   |  |       GOOGLE GEMINI API       |
|                    |  |                               |
| • Firebase Auth    |  | • gemini-2.5-flash            |
|   (JWT Tokens +    |  |   (Vision Inference -> JSON)  |
|   AsyncStorage)    |  +-------------------------------+
|                    |
| • Cloud Firestore  |
|   (Live 'roasts'   |
|   collection)      |
+--------------------+
