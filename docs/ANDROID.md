# Android app guide

The Android app is the same React app as the website, packaged as a native Android project with [Capacitor](https://capacitorjs.com). The Android project lives in `client/android`. It talks to the same Express server and MySQL database as the website.

## Requirements

- Node.js 22 or newer
- Android Studio, with the Android SDK and an emulator (Device Manager)
- The backend set up as described in the main README (MySQL running, `server/.env` filled in)

## 1. Start the backend

```bash
cd server
npm install
npm run dev
```

The API runs on http://localhost:5000. Keep this terminal open.

## 2. Build the web app for Android

```bash
cd client
npm install
npm run build:android
```

This builds the React app with the settings in `client/.env.android` and copies it into `client/android`.

## 3. Run the app in Android Studio

```bash
npm run android
```

This builds the app and opens `client/android` in Android Studio. You can also open the `client/android` folder yourself from Android Studio. Then pick an emulator at the top and press **Run ▶**.

On the emulator, the app reaches the laptop's server at `http://10.0.2.2:5000/api`. `10.0.2.2` is how the Android emulator reaches the computer it runs on.

## 4. Build an APK

In Android Studio, open the **Build** menu and choose **Build APK(s)** (in newer versions it is under **Generate App Bundles or APKs**). Or from a terminal:

```bash
cd client/android
./gradlew assembleDebug
```

If Gradle can't find Java, point `JAVA_HOME` at Android Studio's own JDK (on Linux usually `/opt/android-studio/jbr`).

The APK is created at `client/android/app/build/outputs/apk/debug/app-debug.apk`.

## Using a real phone

1. Connect the phone and the laptop to the same Wi-Fi.
2. Find the laptop's IP address: `hostname -I` on Linux, `ipconfig` on Windows.
3. In `client/.env.android`, set `VITE_API_URL=http://<laptop-ip>:5000/api`.
4. Run `npm run build:android` again and install the new APK on the phone.
5. If the phone still can't connect, allow port 5000 in the laptop's firewall.

## Troubleshooting

| Problem | Fix |
|---|---|
| White screen when the app opens | Wait a few seconds; if it stays white, run `npm run build:android` again |
| Login shows "Network Error" | The backend is not running, or `VITE_API_URL` in `client/.env.android` is wrong |
| The emulator closes by itself | The laptop is low on memory; close other programs and start the emulator again |
| `npm run android` says Node is too old | Run `npm install` inside `client` first; the Capacitor scripts use the Node 24 that it installs |

## Notes

- Web push notifications don't work inside the Android app; notifications still show in the in-app 🔔 list.
- After changing any React code, run `npm run build:android` again before pressing Run.
