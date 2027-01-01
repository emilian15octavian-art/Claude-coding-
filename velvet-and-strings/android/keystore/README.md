# Signing key

`velvet-strings.jks` signs every debug and release build (see `android/app/build.gradle`), so each new APK
installs over the previous one and keeps the songs stored on the phone.

- It lives in the repository on purpose: cloud build containers are temporary, and a lost key forces an
  uninstall (which deletes the app's data). Keep this repository private: anyone with the key could sign an
  app that installs as an update to yours.
- It is meant for personal sideloading. For the Google Play Store, create a separate upload key and keep it
  out of the repository.
- Alias `velvet`, RSA 3072, valid 10 000 days. The passwords are in `build.gradle`; they add no protection
  because the file is in the repository.

The first build signed with this key (5.1) cannot install over 5.0 and earlier, which were signed with a
temporary debug key: back up your songs (Library ▸ Back up all), uninstall the old app, install 5.1,
then Library ▸ Restore.
