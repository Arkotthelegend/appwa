# Reed

[Documentation](docs/README.md) · [Development roadmap](docs/ROADMAP.md) · [Phase 8 audit](docs/PHASE8_AUDIT.md) · [Existing deployment](docs/DEPLOYMENT.md) · [Private Android beta](docs/BETA_TESTING.md)

An objective-question practice platform for Android learners. Learners can download question packs, practice offline, and synchronize saved answers and bookmarks when connectivity returns. Online learners can take server-timed exams, track progress by subject and topic, and enter ranked competitions. The multi-admin CMS supports independent review, explanations, diagrams, learner reports and customer support. Each attempt retains the published revision used to grade it.

The private Android build accepts a transaction reference from a completed KBZPay transfer under **Account → Profile → Buy Premium → Payments**. CMS reviewers verify the transfer before granting Premium. The standalone portal continues to handle screenshot submissions. [Payment setup](docs/PAYMENT_SYSTEM.md) · [Deployment](docs/DEPLOYMENT.md) · [Google Play assumptions](docs/GOOGLE_PLAY_COMPLIANCE.md)

| Directory | Contents |
| --- | --- |
| `backend/` | NestJS, Prisma, PostgreSQL, Firebase Authentication verification, and API tests |
| `admin-web/` | Vite, React, TypeScript, Tailwind, shadcn/ui Button, and self-hosted Noto Sans Myanmar |
| `payment-web/` | Standalone Firebase-authenticated KBZPay portal and portal/CMS browser tests |
| `android-app/` | Kotlin, Jetpack Compose, MVVM, Hilt, Retrofit/OkHttp, Room, and WorkManager |
| `docs/` | [Guides for learners, developers and operators](docs/README.md) |

## Local setup

For PowerShell commands and setup for all four components, see the [Windows local setup guide](docs/LOCAL_SETUP.md).

Use Node 22.12+ in the 22.x line or Node 24.x, npm, PostgreSQL 17 or Docker Compose, and Android Studio with Android SDK Platform 37.0 and Build Tools 36.0.0. The Gradle 9.6.0 wrapper uses JDK 25 for its daemon. The API and PostgreSQL run locally, and Firebase handles sign-in.

1. Create a [Firebase project](https://console.firebase.google.com/). In **Authentication → Sign-in method**, enable **Email/Password**. In **Authentication → Users**, add one test learner with an email and password. In **Project settings → General**, copy the **Project ID** and **Web API Key**. Register a Web app under **Your apps** if you need to generate or view the web configuration. [Firebase password sign-in](https://firebase.google.com/docs/auth/web/password-auth) · [Firebase API keys](https://firebase.google.com/docs/projects/api-keys)

2. Start PostgreSQL from the repository root. On Windows, start Docker Desktop before running this command.

   ```sh
   docker compose up -d --wait
   ```

   With an existing PostgreSQL install, create a UTF-8 database and use its connection URLs in the next step. The example Compose credentials apply only to the loopback development container.

3. Copy `backend/.env.example` to `backend/.env`. Set `FIREBASE_PROJECT_ID` and `FIREBASE_API_KEY`. The database URLs in the example work with the included Compose file. For another PostgreSQL instance, set both URLs with `schema=quiz`.

   ```sh
   cd backend
   npm ci
   npm run build
   npm run db:migrate
   npm run db:seed
   npm run dev
   ```

   Keep the API terminal open. [API health](http://localhost:3000/health) returns `{"status":"ok"}` when the database is available. Seeding adds three published Mathematics questions. In PowerShell, use `npm.cmd` if `npm.ps1` is blocked by the execution policy.

4. Set the following in `~/.gradle/gradle.properties` (`%USERPROFILE%\.gradle\gradle.properties` on Windows), using the same values as the backend. Open `android-app/` in Android Studio, sync Gradle, select an emulator, and click **Run**. After signing in as the learner, open **Today → Start practice → Mathematics (သင်္ချာ)**. The Android app uses the Firebase Auth REST API with these settings. [Android build options](docs/ANDROID_BUILD.md)

   ```properties
   PRACTICE_FIREBASE_PROJECT_ID=your-firebase-project-id
   PRACTICE_FIREBASE_API_KEY=your-firebase-web-api-key
   ```

   The emulator uses `http://10.0.2.2:3000` by default to reach the local API. For a USB device, use `adb reverse tcp:3000 tcp:3000` and set `PRACTICE_API_DEBUG=http://127.0.0.1:3000`.

   ```sh
   cd android-app
   ./gradlew :app:assembleDebug
   ```

   On Windows, use `.\gradlew.bat`. The APK is at `android-app/app/build/outputs/apk/debug/app-debug.apk`. Android uses a Keystore-encrypted refresh token to restore sign-in and looks up the learner's active exam after reopening.

To use the admin website, also [set up the admin and its first Super Admin account](docs/ADMIN_CMS.md).

## Verify the full flow

Publish a question through the admin as an author and a different reviewer. In Android, select the subject, configure a practice session, submit an answer and open its detailed result. Start a one-minute exam, save a selection, reopen the app, and let the deadline pass. Check both results in History and retry a wrong answer to see its review status change. Follow the full [manual verification checklist](docs/TESTING.md).

To try offline learning, open **Study → Offline library**, download the seeded Mathematics pack, and disconnect the emulator or phone. Complete a session and reopen its result from local history. Reconnect and check that pending events drain and online progress updates. [Offline workflows](docs/OFFLINE_SYNC.md)

## Checks

From `backend/`, run `npm run build`, `npm run lint`, and `npm test`. To include the HTTP integration tests, point `DATABASE_URL` and `DIRECT_URL` at a migrated **disposable** PostgreSQL database and set `RUN_DB_TESTS=1` in the shell. The tests create records, so keep the database separate from shared environments. They use simulated Firebase Auth responses and real PostgreSQL.

To test upgrading saved Phase 1 data, start with an empty disposable local database and set both `RUN_DB_TESTS=1` and `RUN_UPGRADE_TEST=1`. From `backend/`, run `npm run test:phase-one-fixture`, `npm run db:migrate`, and `npm test`, in that order. The first command installs only the Phase 1 migration and inserts a legacy publication, answer, progression row and report.

From `admin-web/`, run `npm run build`. From `android-app/`, run `./gradlew :app:testDebugUnitTest :app:lintDebug :app:assembleDebug :app:assembleDebugAndroidTest`. With an emulator or test device attached, run `./gradlew :app:connectedDebugAndroidTest` for instrumentation tests. GitHub Actions runs the Android instrumentation suite on an emulator and the backend suite with a PostgreSQL service.

## Try a ranked competition

Create a season and schedule a daily event using independently approved ranked questions. On Android, open **Study → Ranked competitions**, enter the event, and submit the timed exam. Daily and weekly standings update as the server verifies entries. Elo settles after closure when the server pairs verified peers. [Competition setup](docs/COMPETITIONS.md) · [Elo](docs/ELO_RATING.md) · [Leaderboards](docs/LEADERBOARDS.md) · [Security](docs/SECURITY.md)

For future changes, update the affected guide in the same change and keep the roadmap tied to dated verification results. [Documentation maintenance](docs/README.md#keeping-docs-current)

