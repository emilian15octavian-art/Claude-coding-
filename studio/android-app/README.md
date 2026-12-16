# BD316 Studio: Android app

This wraps `studio/public/` (the phone UI) with Capacitor 8 (MIT; 8.x runs on Node 22, 9.x needs Node 24). The app has no editing engine
inside: it talks to the PC worker (`node studio/server.mjs`). On first start, open the **PC** tab and
enter the address the worker prints, for example `http://100.x.y.z:8316` (Tailscale) or
`http://192.168.1.20:8316` (Wi-Fi), plus the token.

Plain `http` to the PC is allowed (`cleartext: true`), because the worker runs on your own network.
Over the internet, use Tailscale rather than opening a port.

## Build the APK (on the PC, once)

Requirements: Node 22, JDK 21, and the Android SDK. Android Studio installs the SDK and asks you to
accept Google's SDK licence.

```bash
cd studio/android-app
npm install
npm run add      # first time only: creates android/
npm run apk      # android/app/build/outputs/apk/debug/app-debug.apk
npm run zip      # studio/dist/bd316-studio-debug-apk.zip
```

Install it: copy the APK to the phone and open it (allow "install unknown apps" for your file manager),
or run `adb install -r android/app/build/outputs/apk/debug/app-debug.apk`.

The PWA does the same job with no build: open the worker link in Chrome, then use
**⋮ → Add to Home screen**.
