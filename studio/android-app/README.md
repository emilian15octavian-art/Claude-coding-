# BD316 Studio: Android app

This wraps `studio/public/` (the phone UI) with Capacitor 8 (MIT; 8.x runs on Node 22, 9.x needs Node 24). The app has no editing engine
inside: it talks to the PC worker (`node studio/server.mjs`). On first start, open the **PC** tab and
enter the address the worker prints, for example `http://100.x.y.z:8316` (Tailscale) or
`http://192.168.1.20:8316` (Wi-Fi), plus the token.

Plain `http` to the PC is allowed (`cleartext: true`), because the worker runs on your own network.
Over the internet, use Tailscale rather than opening a port.

## Official release build (v1.0.0+)

The `android/` project is committed (icons, splash, versioning, signing setup), so every build is the same.

Requirements: Node 22, JDK 21, the Android SDK (platform 36) with `ANDROID_HOME` set, and the release key.

1. Put the release key somewhere private and create `android/keystore.properties`. This file is git-ignored.
   ```
   storeFile=C:/keys/bd316-studio-release.jks
   storePassword=...
   keyAlias=bd316studio
   keyPassword=...
   ```
2. Bump `version` in `studio/package.json`. `versionCode` is derived from it (1.2.3 → 10203).
3. From the repository root, run `node studio/scripts/release.mjs`. Add `--full` to also run the e2e and phone-UI tests.

The script syncs the version into the app, service worker and Gradle. It builds the minified web bundle
(esbuild), runs the tests, then builds and verifies the signed APK and AAB. Results go to `studio/dist/` with
SHA-256 checksums.

For a quick debug build without the release key, run `npm run apk`.

Notes:
- **Cleartext http** is allowed because the worker runs on your own network (LAN or Tailscale).
- **Backup is off**, so the worker token never leaves the phone in a cloud backup.
- **R8 shrinking is off**. The app is a thin WebView shell, and Capacitor's bridge relies on reflection.
- **Gradle 429 errors**: if Gradle gets `429 Too Many Requests` from repo.maven.apache.org, use the identical
  mirror `https://repo1.maven.org/maven2/` (a user-level `~/.gradle/init.d` script works).

Install on the phone: copy the APK across and open it. Allow "install unknown apps" for My Files if asked.
Uninstall the 0.x debug build first, because it was signed with a different key.
