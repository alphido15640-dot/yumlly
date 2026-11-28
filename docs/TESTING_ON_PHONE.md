# Testing the Android APK

## 1. Build it (on this PC)

```powershell
powershell -ExecutionPolicy Bypass -File C:\Claude\Yumlly\scripts\build-apk.ps1
```

- The first run downloads Gradle and its dependencies into `.tools\gradle-home` and compiles native code (20 to 40 minutes). Later builds take a few minutes.
- Output: `dist\Yumlly-<version>.apk`
- The build bakes in this PC's Wi-Fi address (e.g. `http://192.168.0.12:4000`) as the default server. Pass `-ApiUrl https://your-server` to point at a hosted API instead.
- The APK targets 64-bit ARM phones (practically every Android phone since 2017). For very old phones, add `-Abis "arm64-v8a,armeabi-v7a"`.
- The JDK and Android SDK live in `.tools` (`scripts\setup-android-tools.ps1` reinstalls them).

## 2. Start the server on the PC

Double-click **`C:\Claude\Yumlly\start-server.cmd`** (or run it from any terminal). It uses the portable Node.js in `.tools` and prints the address to enter on your phone. Keep the window open while testing.

(`.ps1` scripts such as `.tools\env.ps1` are blocked by Windows' default execution policy in a normal PowerShell window; the `.cmd` launcher avoids that.)

The phone must be on the **same Wi-Fi** as the PC. The first time Node listens on port 4000, Windows asks whether to allow it on private networks. Choose **Allow**. If you dismissed that prompt, allow `node.exe` (in `C:\Claude\Yumlly\.tools\node`) under Windows Security → Firewall → Allow an app.

## 3. Install on the phone

1. Copy `dist\Yumlly-<version>.apk` to the phone (USB cable, Google Drive, or email it to yourself).
2. Open it on the phone. Android asks you to allow installs from that source (Files, Drive or Gmail); allow it for this install.
3. Open **Yumlly**.

If the app can't reach the server, tap **Server** at the bottom of the welcome or log-in screen and enter the PC's address, e.g. `192.168.0.12:4000`. It's remembered on the phone and also editable later in Settings → Server.

Demo login: run `npm run seed` on the PC first, then log in as `demo` with the password the seed script prints.

## What works in this testing build
- Camera meal analysis, barcode scanning (live camera), gallery photos, pedometer steps
- All social features against your PC's server
- Push notifications: the build includes them, but delivery needs a Firebase (FCM) configuration file for Android, which isn't set up yet, so the permission prompt works but notifications won't arrive. See docs/SETUP.md, "Push notifications".

## Limits (testing build only)
- Signed with Android's debug key: fine for sideloading, not for Google Play. A Play Store release needs your own upload key (EAS or a local keystore).
- Talks to the server over plain HTTP on your Wi-Fi. A public release must use an HTTPS server; then remove `usesCleartextTraffic` from `apps/mobile/app.json`.
