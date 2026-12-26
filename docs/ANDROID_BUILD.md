# Android builds

Use the Gradle wrapper in `android-app/` with Android SDK Platform 37.0 and Build Tools 36.0.0. The Gradle daemon requires JDK 25, as declared in `gradle/gradle-daemon-jvm.properties`. Use a local JDK 25 or let the wrapper provision it. CI starts the wrapper with JDK 21 and uses the configured daemon toolchain. On Windows use `gradlew.bat`.

| Variant | Package | API setting | Signing |
| --- | --- | --- | --- |
| `debug` | `org.reedlearning.app.debug` | `PRACTICE_API_DEBUG` | Local Android debug key |
| `beta` | `org.myanmarpractice.app.beta` | `PRACTICE_API_BETA`, HTTPS origin | Operator-managed beta key |
| `release` | `org.reedlearning.app` | `PRACTICE_API_RELEASE`, HTTPS origin | Direct release keystore (`PRACTICE_RELEASE_*`) |

Set `PRACTICE_FIREBASE_PROJECT_ID` and `PRACTICE_FIREBASE_API_KEY` for the existing project through your shell or private Gradle properties. Debug permits a loopback development origin. For an online test set the Render HTTPS origin explicitly. Set `PRACTICE_VERSION_CODE` and `PRACTICE_VERSION_NAME` for each distributed build. Increase the beta version code and reuse its signing key for each update.

All three variants (`debug`, `beta`, and `release`) include the full KPay and Wave reference form and history under **Payments** (`KPAY_REFERENCE_SUBMISSION = true`) and in-app OTA APK update checks (`IN_APP_APK_UPDATE = true`). Enable each wallet by configuring its recipient on the updated API and activating a package. [Deployment order](DEPLOYMENT.md#android-kpay-and-support-chat-rollout) · [Distribution notes](GOOGLE_PLAY_COMPLIANCE.md)

To include **Continue with Google**, set `PRACTICE_GOOGLE_WEB_CLIENT_ID` after registering the package and signing certificate in Firebase. A blank setting hides the button. For signed beta CI, supply the same setting as a variable in the `private-beta` environment. [Firebase Google setup](FIREBASE_SETUP.md#android-google-sign-in)

For a hosted debug APK to install on a phone, pass the Render origin as a command-line Gradle property so it takes precedence over the developer's loopback setting. With the hosted Firebase project and key configured locally, run this example from `android-app` and use a version code at least as high as the installed debug build.

~~~powershell
.\gradlew.bat '-PPRACTICE_API_DEBUG=https://reed-v0z7.onrender.com' '-PPRACTICE_VERSION_CODE=28' '-PPRACTICE_VERSION_NAME=0.1.27' :app:testDebugUnitTest :app:assembleDebug
~~~

Before installing, verify the generated debug `BuildConfig.API_URL` is the hosted HTTPS origin and that the Firebase project and API key are present. Keep a separately named copy of the verified APK because both debug configurations write to `app/build/outputs/apk/debug/app-debug.apk`.

~~~sh
./gradlew :app:testDebugUnitTest :app:lintDebug :app:assembleDebug :app:assembleDebugAndroidTest :app:assembleBeta
~~~

For a signed beta, supply all four settings `PRACTICE_BETA_KEYSTORE`, `PRACTICE_BETA_STORE_PASSWORD`, `PRACTICE_BETA_KEY_ALIAS` and `PRACTICE_BETA_KEY_PASSWORD` through a restricted key store and secret environment. Keep an encrypted copy of the signing key. Use APK Signature Scheme verification before distribution:

~~~sh
apksigner verify --verbose --print-certs app/build/outputs/apk/beta/app-beta.apk
~~~

When the key settings are absent, Gradle produces `app-beta-unsigned.apk` for build verification. The debug APK at `app/build/outputs/apk/debug/app-debug.apk` is installable on trusted development devices. The beta has a separate package and local app data.

To use CI for signing, configure required reviewers on the GitHub `private-beta` environment, then add `PRACTICE_API_BETA`, `PRACTICE_FIREBASE_PROJECT_ID`, and `PRACTICE_FIREBASE_API_KEY` as environment variables. Add `BETA_KEYSTORE_BASE64` and the three signing secrets `PRACTICE_BETA_STORE_PASSWORD`, `PRACTICE_BETA_KEY_ALIAS`, and `PRACTICE_BETA_KEY_PASSWORD`. Add `BETA_GOOGLE_SERVICES_JSON_BASE64` with the base64-encoded JSON downloaded for `org.myanmarpractice.app.beta` from the same Firebase project. The job checks the project and package before building and removes both temporary files after signing.

Run **Platform CI** manually from the release candidate commit with signed beta enabled, a version code greater than the previous beta, and the intended version name. The signing job waits for the test jobs, including the Android emulator suite, and for the environment’s configured review. Keep artifact access limited to authorized collaborators. The artifact name includes the version code and Git SHA. Its `release-metadata.txt` records the checked-out commit, application ID, version code, version name, signing certificate SHA-256, and APK SHA-256. Verify the APK against that digest before installing it for the [acceptance checks](BETA_TESTING.md#release-checklist).

## Direct release APKs (`.apk`) and R8

The `release` variant (`org.reedlearning.app`) enables R8 code shrinking, resource shrinking, and obfuscation using [proguard-rules.pro](../android-app/app/proguard-rules.pro) (keeping Gson DTO field names, Retrofit interfaces, Room entities/DAOs, and Hilt/WorkManager workers), full KPay/Wave payments, and in-app OTA APK self-updates (`REQUEST_INSTALL_PACKAGES` + `FileProvider`). To sign a local direct release APK, set all four settings together: `PRACTICE_RELEASE_KEYSTORE`, `PRACTICE_RELEASE_STORE_PASSWORD`, `PRACTICE_RELEASE_KEY_ALIAS`, and `PRACTICE_RELEASE_KEY_PASSWORD`. Build the APK with:

~~~powershell
.\gradlew.bat '-PPRACTICE_API_RELEASE=https://reed-v0z7.onrender.com' '-PPRACTICE_VERSION_CODE=1' '-PPRACTICE_VERSION_NAME=1.0.0' :app:assembleRelease
~~~

The APK is written to `app/build/outputs/apk/release/app-release.apk` and the R8 mapping file to `app/build/outputs/mapping/release/mapping.txt`. Compute its SHA-256 checksum (`Get-FileHash -Algorithm SHA256`), upload the APK to HTTPS object/release storage, and publish the version/URL/SHA-256 in **Admin → Administration → App updates**.

To build a signed direct release APK in CI, configure the GitHub `play-release` environment with variables `PRACTICE_API_RELEASE`, `PRACTICE_FIREBASE_PROJECT_ID`, `PRACTICE_FIREBASE_API_KEY` (and optional `PRACTICE_GOOGLE_WEB_CLIENT_ID`), plus secrets `RELEASE_KEYSTORE_BASE64`, `PRACTICE_RELEASE_STORE_PASSWORD`, `PRACTICE_RELEASE_KEY_ALIAS`, `PRACTICE_RELEASE_KEY_PASSWORD`, and optional `RELEASE_GOOGLE_SERVICES_JSON_BASE64` (for `org.reedlearning.app`; enables `PRACTICE_FIREBASE_TELEMETRY=true` when present). Trigger **Platform CI** manually with `signed_release=true`, `release_version_code`, and `release_version_name`. The `signed-release` job verifies the APK with `apksigner verify --verbose --print-certs` and uploads `app-release.apk`, `release-metadata.txt`, and `mapping.txt`.

## Firebase monitoring

The protected signed beta job builds with diagnostics available. Analytics and Crashlytics collection default off and the tester opts in under Help. For a local diagnostics-capable build, register the exact package in the existing Firebase project, place its `google-services.json` in the variant’s source set, and set `PRACTICE_FIREBASE_TELEMETRY=true` when building that variant. The Google Services and Crashlytics Gradle plugins apply only to telemetry-enabled builds.

For controlled testing, use the matching package and build version in Analytics DebugView and Crashlytics. For Analytics on a connected debug device, set `adb shell setprop debug.firebase.analytics.app PACKAGE_ID`, opt in, then exercise login, study, ranked and Help flows. Turn debug mode off with `adb shell setprop debug.firebase.analytics.app .none.`. Verify an approved test crash or sanitized diagnostic from a development build and check symbolication. Current builds are not minified. If R8 is enabled later, confirm that the matching Crashlytics mapping is uploaded for each build. [Analytics DebugView](https://firebase.google.com/docs/analytics/debugview) · [Crashlytics setup](https://firebase.google.com/docs/crashlytics/get-started?platform=android)

## Bundled fonts

Android packages the Inter and Noto Sans Myanmar variable TrueType fonts and selects the family by the app language. Their SIL Open Font License texts ship in the APK's assets. The fonts load locally on API 26 and later. [Inter license](../android-app/app/src/main/assets/licenses/inter-ofl.txt) · [Noto Sans Myanmar license](../android-app/app/src/main/assets/licenses/noto-sans-myanmar-ofl.txt)

## Bundled practice artwork and audio

The built-in ImageGen tool created the notebook and medal specifically for Reed. Both ship as 384-pixel transparent PNGs in Android's drawable resources. On November 19, 2026, ImageGen recolored the notebook, medal and support mascot using the Education Academic palette. The three short practice cues are locally synthesized PCM WAV files in Android's raw resources. The APK reads these assets locally. [Education Academic palette](https://tailwindcolor.tools/color-schemes/education-academic)

### Notebook illustration

> Use case: stylized-concept. Asset type: small Android learning app illustration on a teal dashboard, offline-ready bundled art. Create a single compact sculptural vignette with an open ivory field notebook, a jade-green pencil and three curved river-reed leaves growing behind it. The open notebook is the main readable silhouette, with incised page lines only. Rounded tactile enamel and matte ceramic, teal #11796C, seafoam #A6E1CE, ivory #FFF6DD, restrained marigold #F7C269 accent. Soft studio lighting from upper left, slight isometric angle, polished and playful for teens and adults. Centered square framing, large subject filling 85%, tight silhouette, transparent background including corners, minimal contact shadow. No people, no mascot, no lettering, no numerals, no logos, no background panel.

[Notebook asset](../android-app/app/src/main/res/drawable-nodpi/reed_study_notebook.png)

### Practice medal

> Use case: stylized-concept. Asset type: Android app practice result illustration, legible as a 72 dp icon. A single tactile 3D ceramic rosette achievement medal, matte warm marigold center engraved with a simple upright reed leaf, soft scalloped edges and one short jade ribbon folded underneath. Three-quarter soft studio lighting, dimensional enamel, friendly academic field-notebook theme. Tight square composition, one primary silhouette, transparent background, minimal shadow. Colors jade #11796C, mint #A6E1CE, marigold #F7C269, warm ivory #FFF6DD. No text, no lettering, no numbers, no confetti, no backdrop panel.

[Medal asset](../android-app/app/src/main/res/drawable-nodpi/reed_practice_medal.png)

### Education Academic recolor

The notebook edit kept the book, pencil and leaves in place and requested a Blue 800 cover, pencil and leaves, Slate 50 pages and amber accents. The medal edit kept the ceramic shape and requested a Blue 800 ribbon and trim, a white edge and an amber center. The support mascot edit kept the pose, face and book and requested a Blue 800 body with slate highlights, a navy face screen and amber accents. Each edit retained transparent framing. [Support mascot asset](../android-app/app/src/main/res/drawable-nodpi/reed_chat_mascot.webp)

Ten bundled 3D WebP icons (`reed_3d_*.webp` in `drawable-nodpi`) illustrate the home tabs, Study menu links, banners, and offline pack icons alongside six subject-note 3D WebP icons (`reed_3d_note_grammar.webp`, `reed_3d_note_myanmar.webp`, `reed_3d_note_english.webp`, `reed_3d_note_physics.webp`, `reed_3d_note_chemistry.webp`, `reed_3d_note_economics.webp`), the launch-pad loading animation, and tactile primary button.
