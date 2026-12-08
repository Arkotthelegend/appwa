# Run Reed locally on Windows

For the Android learner app, follow steps 1–3. Steps 4–5 add the admin CMS and the payment portal.

| Component | What it does | Local address |
| --- | --- | --- |
| `backend/` | NestJS API. Verifies Firebase identities, enforces roles, and stores content, attempts, rankings, and entitlements through Prisma. | `http://localhost:3000` |
| PostgreSQL 17 | Stores application data in the `quiz` schema. The root Compose file starts this service. | `127.0.0.1:5432` |
| `android-app/` | Kotlin and Jetpack Compose learner app for practice, timed exams, offline packs, progress, and ranked events. Room and WorkManager handle local storage and synchronization. | Uses `http://10.0.2.2:3000` from the emulator |
| `admin-web/` | React and Vite CMS for question publishing, competitions, payment review, and support. | `http://localhost:5173` |
| `payment-web/` | React and Vite portal for manual KBZPay submissions. Approved submissions unlock Premium access through the API. | `http://localhost:5174` |

Use **Node.js 22.12+ within the 22.x line, or Node.js 24.x**, with npm. For Android, use Android Studio with **SDK Platform 37.0**, **Build Tools 36.0.0**, and **JDK 25** for Gradle. The repository wrapper supplies Gradle 9.6.0. The app runs on Android 8.0 (API 26) or newer.

Start each PowerShell block from the repository root unless the instructions specify otherwise. Use a separate terminal for each long-running process.

## 1. Create a Firebase test project

1. In the [Firebase console](https://console.firebase.google.com/), create a development project. Under **Authentication → Sign-in method**, enable **Email/Password**. Under **Authentication → Users**, add a test learner. Add a separate test administrator if you plan to use the CMS. [Firebase password sign-in](https://firebase.google.com/docs/auth/web/password-auth)
2. Under **Project settings → General → Your apps**, register a **Web app** and copy its `projectId`, `apiKey`, and `appId`. Use the same project's values across the API, Android, and both websites. Android reads its two Firebase values from Gradle and uses the Firebase Auth REST API, so you can use the Web configuration for Android too. [Firebase Web app setup](https://firebase.google.com/docs/web/setup)

## 2. Start PostgreSQL and the API

Install and open Docker Desktop, then start the database from the repository root. [Docker Desktop for Windows](https://docs.docker.com/desktop/setup/install/windows-install/)

```powershell
docker compose up -d --wait
docker compose ps
```

The `postgres` service should show as healthy. If you already have PostgreSQL 17 running, you can use it instead. Create a UTF-8 development database and set both Prisma URLs to that database with `?schema=quiz`. The database user needs permission to create and migrate the schema.

```powershell
Set-Location .\backend
Copy-Item .env.example .env
notepad .env
```

Copy the example only on first setup. In `backend/.env`, replace `FIREBASE_PROJECT_ID` and `FIREBASE_API_KEY`. The example's `DATABASE_URL` and `DIRECT_URL` match the included Compose service. From the same terminal, after saving the file, run these commands in order.

```powershell
npm.cmd ci
npm.cmd run build
npm.cmd run db:migrate
npm.cmd run db:seed
npm.cmd run dev
```

The build generates Prisma Client, the migrations create the database tables, and the seed adds staff role definitions and **three published Grade 10 Common Mathematics questions**. Keep the API terminal open. In another terminal, `Invoke-RestMethod http://localhost:3000/health` should report `status: ok`. Optionally run `npm.cmd run db:backfill-curriculum` to inspect legacy subject mappings, and configure `DAILY_EXAM_SCHEDULER_SECRET` in `backend/.env` when testing `POST /v1/internal/daily-exam/tick`. The example also enables [Swagger UI](http://localhost:3000/docs).

To exercise everyday chat locally, set `AI_PROVIDER=mock`, `AI_ENABLED=true`, `AI_FALLBACK_ENABLED=true` and `AI_CONVERSATION_ENABLED=true` in the development API’s `.env` before starting it. Sign in with the test learner and follow the Android chat steps. The mock uses no provider key or inference quota. [Support chat manual check](CUSTOMER_SUPPORT_AI.md#manual-android-check)

## 3. Run the Android learner app

Add these lines to `%USERPROFILE%\.gradle\gradle.properties`. Create the file if needed and keep any existing settings.

```properties
PRACTICE_FIREBASE_PROJECT_ID=your-firebase-project-id
PRACTICE_FIREBASE_API_KEY=your-firebase-web-api-key
```

In Android Studio, open **`android-app/`** as the project. Use JDK 25 for Gradle, sync, select the `app` debug run configuration and the `Medium_Phone_API_37.0` emulator if available, then click **Run**. The debug build defaults to `http://10.0.2.2:3000`, the emulator address for the Windows host. Sign in with the test learner, select **Grade 10** and **Biology Combination** (or **Economics Combination**) in the **Learning Profile** onboarding prompt or **Account → Profile**, then open **Today → Start practice → Mathematics (သင်္ချာ)**, answer a question, and open the result.

To build the APK from PowerShell, run the following. Adjust `JAVA_HOME` to your JDK 25 installation. The result is `android-app/app/build/outputs/apk/debug/app-debug.apk`.

```powershell
Set-Location .\android-app
$env:JAVA_HOME = 'C:\Program Files\Android\Android Studio\jbr'
.\gradlew.bat :app:assembleDebug
```

For a USB-connected device, enable USB debugging and authorize the computer. Run the following while the device is connected, then add `PRACTICE_API_DEBUG=http://127.0.0.1:3000` to your Gradle user properties and rebuild the debug app.

```powershell
& "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" reverse tcp:3000 tcp:3000
```

While online, open **Study → Offline library** and download the Mathematics pack to try offline practice and synchronization. [Offline packs and sync](OFFLINE_SYNC.md)

## 4. Start the admin CMS and grant access

In a new terminal at the repository root, create `admin-web/.env` from its example.

```powershell
Set-Location .\admin-web
Copy-Item .env.example .env
notepad .env
```

Fill in the Firebase Web app values and keep the local API origin.

```dotenv
VITE_API_URL=http://localhost:3000
VITE_FIREBASE_PROJECT_ID=your-firebase-project-id
VITE_FIREBASE_API_KEY=your-firebase-web-api-key
VITE_FIREBASE_APP_ID=your-firebase-web-app-id
```

Save the file, then run `npm.cmd ci` and `npm.cmd run dev` from `admin-web/`. Open the [admin CMS](http://localhost:5173), open browser DevTools → **Network**, and sign in as the test administrator. Open the `GET /v1/me` response and copy its `id` field, the application's PostgreSQL account UUID. A new account will see the restricted admin screen until you assign its role.

For a fresh database, run the following in a separate PowerShell terminal at the repository root. Replace `APP_ACCOUNT_UUID` with the copied UUID.

```powershell
Set-Location .\backend
npm.cmd run db:bootstrap -- APP_ACCOUNT_UUID --confirm-first-super-admin
```

Reload the CMS. When a Super Admin already exists, use the CMS role management screen to grant access. Test publication from the review queue with a Superadmin's own submitted question and test the separate-reviewer requirement with a regular Admin. For ranked play, create a season and publish a daily event with approved and published ranked questions. [CMS roles](ADMIN_CMS.md) · [Competition setup](COMPETITIONS.md)

## 5. Start the payment portal

In another terminal at the repository root, copy the example, enter the same four `VITE_*` values as the CMS, and start the portal.

```powershell
Set-Location .\payment-web
Copy-Item .env.example .env
notepad .env
```

After saving, run `npm.cmd ci` and `npm.cmd run dev` from `payment-web/`. Open the [payment portal](http://localhost:5174) and sign in with the learner account.

For the evidence upload and approval flow, run [payment-evidence.sql](../backend/prisma/supabase/payment-evidence.sql) in a development Supabase project's SQL Editor to create the private bucket. Set `SUPABASE_STORAGE_URL` to the Supabase HTTPS project origin and `SUPABASE_STORAGE_KEY` to its server secret or legacy service-role key in **`backend/.env`**. Restart the API. In the CMS, configure a test KBZPay recipient and activate a test package so it appears in the portal. Use the [browser test suite](TESTING.md#phase-7-verification) to exercise submission and review with simulated responses and no transfers. [Payment setup](PAYMENT_SYSTEM.md) · [Reviewer workflow](PAYMENT_VERIFICATION.md)

## Troubleshooting

| Symptom | Check |
| --- | --- |
| Docker command missing | Install and launch Docker Desktop, then reopen PowerShell. |
| `/health` returns 503 | Run `docker compose ps`. Confirm PostgreSQL is healthy on port 5432 and both URLs in `backend/.env` point to it. |
| API reports invalid environment variables | Start it from `backend/` with a saved `.env`. Check both Prisma URLs for `schema=quiz` and replace the Firebase placeholders. |
| Web app cannot reach the API | Use the `localhost` URLs above. `CORS_ORIGINS` in the API must contain the exact web origins, including ports and without trailing slashes. Restart the API and Vite servers after changing their environment files. |
| Sign-in fails | Check Email/Password is enabled, the test user exists, and the clients and API share one Firebase project. If Firebase reports an unauthorized web domain, add `localhost` in the test project's Authentication settings. [Firebase Auth troubleshooting](https://firebase.google.com/docs/auth/faq-and-troubleshooting#limit-your-authorized-authentication-domains) |
| Android cannot reach the API | Verify `/health` on Windows, then check the build's API origin. Use `10.0.2.2` on the emulator and `127.0.0.1` with ADB reverse on a USB device. Rebuild after changing Gradle properties. |
| Admin shows restricted access | Verify the UUID came from `/v1/me` for the intended account, and check the Super Admin assignment. |
| Portal has no packages or evidence upload fails | Check for an active package and recipient in the CMS. For uploads, check the private Supabase bucket and the backend storage settings. |

Press **Ctrl+C** in the API and Vite terminals when you're done. Run `docker compose stop` from the repository root to stop PostgreSQL and keep its data. For a hosted deployment, see the [deployment guide](DEPLOYMENT.md).
