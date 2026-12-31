# Phase progress

## Shared server-side cache & Bundled Free Chapter 1 (`v1.0.8`), December 31, 2026

- **Scope (`f264ddc1320498be7615190629f1564f783f49e0` + `974ee27d6a531a130b368cfe2d0af18f7e5f5c71`):** Zero DB schema migration. Added Render in-memory LRU/TTL `CatalogCache` (`subjects`, `subjectTopics`, `topicPools`, `assetMeta`, `24 MiB` `assetBytes` with automatic admin write invalidation and `Cache-Control: private, max-age=86400, immutable` on practice/offline asset endpoints) and bundled all **21 Free Chapter 1 topics (`5,222` questions across G10–G12 Myanmar, English, Mathematics, Chemistry, Physics, Biology, Economics)** inside `android-app/app/src/main/assets/chapter1_bundle.json` (`3,432,608` bytes raw, `791,434` bytes / `772.9 KiB` gzipped).
- **Local verification:**
  - `backend`: `tsc --noEmit`, `vitest run test/catalog-cache.test.ts test/chapter-practice.test.ts test/practice-pool-commit.test.ts test/study-notes.test.ts test/app-text.test.ts` (`17/17` passed, `2` DB-only skipped), and `npm run build` passed.
  - `admin-web`: Firebase build and `node scripts/verify-hosting.mjs admin` passed (`AppReleaseDesk-TQwX-Vwm.js`).
  - `android-app`: `compileDebugKotlin` and `testDebugUnitTest` (including `Chapter1BundleTest`) passed (`BUILD SUCCESSFUL in 1m 12s`).
- **Live deployment & export:**
  - Firebase Hosting (`hosting:admin`, `reed-774b9`): deployed `113` files (`42` uploaded; live probes `200` on `/` and `AppReleaseDesk-TQwX-Vwm.js`).
  - Render API (`https://reed-v0z7.onrender.com`): deployed `f264ddc` (`/health/ready` `200`, unsigned `GET /v1/admin/app-release/chapter1-bundle` `401`).
  - Exported live `chapter1_bundle.json` via Admin **Download** button (`generatedAt: "2026-12-31T10:37:26.500Z"`, `21` topics, `5,222` questions, validated non-empty 16-hex version hashes and `chapterNumber === 1` on every topic).
- **Signed `Reed-1.0.8.apk` (`versionCode=9`, `versionName=1.0.8`, `minVersionCode=2`, built from `974ee27`) — LIVE:**
  - Built R8-minified release (`BUILD SUCCESSFUL in 3m 29s`; `lintVitalRelease` & `uploadCrashlyticsMappingFileRelease` succeeded; temporary `google-services.json` removed).
  - Saved at `C:\Users\stephen\.reed-signing\direct-release-1.0.8\Reed-1.0.8.apk` (`7,214,501` bytes vs `6,379,128` bytes in `v1.0.7` → **`+835,373` bytes / `+815.8 KiB` delta** for `5,222` questions; SHA-256 `812c87db95ba66ddab5e8d9c0be65c494c4e3a5b45ff4ed0d8458721ce89e0d9`; `apksigner` cert SHA-256 `d6931e614b59b7dcc14a410f45d4ddb6d74599cc3fdab7a5cf77d3d558f70ecd`; `mapping.txt` verified for `BundledChapter1Catalog` & `BundledChapter1Revision`).
  - Published GitHub Release `v1.0.8` (`Latest`) at `https://github.com/Arkotthelegend/reference/releases/tag/v1.0.8` (`Reed-1.0.8.apk`).
  - Published via **Admin → App settings → App updates** (`updatedAt: "2026-12-31T10:43:42.415Z"`). Live probes: `GET https://reed-v0z7.onrender.com/v1/app-release` → `200` (`versionCode: 9`, `versionName: "1.0.8"`, matching `apkUrl` and `sha256`), `HEAD /v1/app-release/download` → `302`, `HEAD` on GitHub `v1.0.8` and `latest` asset URLs → `302`.

## Custom note subjects & Daily Exam subject allocation rollout (`v1.0.7`), December 31, 2026

- **Scope (`2f8e0d698c235ba00b4b62b7f0d1cfb32887ce7e`):** Combined release shipping **Custom Note Subjects** (grade-scoped `G10–G12`, 1–12 bilingual sections per subject, `NOTES_ADMIN` + `SUPER_ADMIN` CRUD, reserved-key & section-in-use guards, offline Android caching via extensionless `subjects` file) and **Daily Exam editable per-subject allocation** (**Auto** even split vs **Custom per subject** counts with `0` to skip, total `6–50`).
- **Local verification:**
  - `backend`: `prisma generate`, `tsc --noEmit`, `vitest run test/app-text.test.ts test/study-notes.test.ts test/daily-exam-rules.test.ts test/custom-competitions.test.ts test/admin-roles.test.ts` (`28/28` passed across 5 suites), and `npm run build` passed. `backend/src/app-text.json` synced to `803` paired strings.
  - `admin-web`: `npm run build`, `npm run build -- --mode firebase`, and `node scripts/verify-hosting.mjs admin` passed.
  - `android-app`: `compileDebugKotlin` and `testDebugUnitTest` passed (`BUILD SUCCESSFUL in 1m 32s`).
- **Supabase migrations (`gfdyftldrsvsqchrucnx`, `quiz` schema):**
  - Pre-check confirmed `total_migrations = 40`, `failed_migrations = 0`, `app_users = 8`, `has_subject_allocation = false`, `has_study_note_subject = false`, `already_recorded = 0`.
  - Applied atomically in one `BEGIN; ... COMMIT;` transaction with `SET search_path TO quiz;`:
    - `20261231020000_daily_exam_subject_allocation` (SHA-256 `641fdddd9f0b25d8ac3001bf3d8f7534320a4f349604aef49f8c30c2f23f01a7`)
    - `20261231030000_custom_note_subjects` (SHA-256 `3777940ed5e74c4f88df156fab0dd0b5064b3e2e0de25ac2e28dfb1c962e956c`)
  - Post-check confirmed `total_migrations = 42`, `failed_migrations = 0`, `app_users = 8`, `has_subject_allocation = true`, `has_study_note_subject = true`, `already_recorded = 2`.
- **Firebase Hosting (`hosting:admin`, `reed-774b9`):** Deployed `113` files (`43` uploaded; `index-O9lJPzZm.js`, `NotesDesk-DlZZCqdM.js`, `CompetitionDesk-BlE7A-Eg.js`). Live probes returned HTTP `200` on `/`, `NotesDesk-DlZZCqdM.js`, and `CompetitionDesk-BlE7A-Eg.js`.
- **Render API (`https://reed-v0z7.onrender.com`):** Auto-deployed `2f8e0d6`. Live probes: `GET /health/ready` → `200`, `GET /v1/notes/subjects` → `200` (`[]`), unsigned `GET /v1/admin/notes/subjects` → `401`, unsigned `GET /v1/admin/daily-exam/config` → `401`, CORS `OPTIONS /v1/admin/notes/subjects` (`Origin: https://reed-774b9.web.app`, `POST`) → `204`.
- **Signed `Reed-1.0.7.apk` (`versionCode=8`, `versionName=1.0.7`, `minVersionCode=2`, built from `2f8e0d6`) — LIVE:**
  - Built R8-minified release (`BUILD SUCCESSFUL in 5m 53s`, `lintVitalRelease` & `uploadCrashlyticsMappingFileRelease` succeeded; temporary `google-services.json` removed).
  - Saved at `C:\Users\stephen\.reed-signing\direct-release-1.0.7\Reed-1.0.7.apk` (`6,379,128` bytes, SHA-256 `497fb39793946508779109a06eba79dcbe6f52e2b9e7f97225997e456d4ddc72`, `apksigner` cert SHA-256 `d6931e614b59b7dcc14a410f45d4ddb6d74599cc3fdab7a5cf77d3d558f70ecd`; `mapping.txt` confirmed `CustomNoteSubject` & `CustomNoteSection` preserved).
  - Published GitHub Release `v1.0.7` (`Latest`) at `https://github.com/Arkotthelegend/reference/releases/tag/v1.0.7` (`Reed-1.0.7.apk`).
  - Published via **Admin → App settings → App updates** (`updatedAt: "2026-12-31T10:15:32.984Z"`). Live probes: `GET https://reed-v0z7.onrender.com/v1/app-release` → `200` (`published: true`, `versionCode: 8`, `versionName: "1.0.7"`, `minVersionCode: 2`, matching `apkUrl` and `sha256`); `HEAD /v1/app-release/download` → `302` to `Reed-1.0.7.apk`; `HEAD` on GitHub `v1.0.7` and `latest` asset URLs → `302`.
- **Remaining:** Physical-device test of custom note subject creation, multi-section filtering, offline sync, and custom Daily Exam per-subject allocation.

## Custom competitions & reward system rollout, December 31, 2026

- **Scope (`d66f9ba5d071feb04bfb1fa0172abdd6822fb176`):** Removed legacy **Special Events** UI from Admin Dashboard (`CompetitionDesk.tsx`) and Android **Ranked competitions** (`CompetitionHub`) while preserving legacy `CompetitionEvent`, Elo, and leaderboard tables/endpoints. Added **Custom Competitions** (single-day or inclusive date range in `Asia/Yangon`, optional compressed WebP poster, pre-event `WorkManager` reminders at `08:00 AM` Myanmar time, text + up to 5 compressed camera/gallery answer photos, participant name/grade/phone), Admin **Answer Sheets** inspection tab (filters, summary counts, zoom/rotate lightbox, internal notes), and the **Reward System** (`FIRST`, `SECOND`, `THIRD`, `SPECIAL` with custom achievement labels, one-time celebration popup, permanent Profile/Competition History achievements, and `COMPETITION_REWARD` notifications).
- **App text & backend verification:** Synced `backend/src/app-text.json` to `801` paired strings (`python scripts/app-text.py`) and updated `backend/test/app-text.test.ts` count assertion (`757 → 801`). `backend` `npm run lint`, `npm run build`, and `vitest run test/app-text.test.ts test/custom-competitions.test.ts test/admin-roles.test.ts test/competition-rules.test.ts` passed (`20/20`).
- **Supabase migrations (`gfdyftldrsvsqchrucnx`, `quiz` schema):**
  - Pre-check confirmed neither migration existed (`app_users = 8`).
  - Applied atomically in one `BEGIN; ... COMMIT;` transaction with `SET search_path TO quiz;`:
    - `20261231000000_custom_competitions` (SHA-256 `4f687d9cdf9f621ea498f74aad15f9e099c120d42255b03d1c1226a11ddb3f22`)
    - `20261231010000_custom_competition_rewards` (SHA-256 `b139e0da283bb47940f80c73c37f91d980bef776f6874b118a86d9aacf6673ff`)
  - Post-check verified all `5` tables (`CustomCompetition`, `CustomCompetitionPoster`, `CustomCompetitionReward`, `CustomCompetitionSubmission`, `CustomCompetitionSubmissionImage`), `total_migrations = 40`, `failed_migrations = 0`, `applied_new = 2`, `app_users = 8`.
- **Firebase Hosting (`hosting:admin`, `reed-774b9`):** Verified (`node scripts/verify-hosting.mjs admin`) and deployed `113` files (`43` uploaded; `index-Bw4SUk8z.js`, `CompetitionDesk-CjgbmTZi.js`). Live HTTPS probes confirmed `/` loads `index-Bw4SUk8z.js` and `CompetitionDesk-CjgbmTZi.js` contains `Custom Competitions`, `Answer Sheets Review`, and `Award Prize & Achievement`.
- **Render API (`https://reed-v0z7.onrender.com`):** Auto-deployed `d66f9ba`. Live probes: `GET /health/ready` → `200`, `GET /v1/custom-competitions` → `401`, `GET /v1/custom-competitions/rewards/me` → `401`, `GET /v1/admin/custom-competitions/submissions` → `401`, CORS `OPTIONS /v1/admin/custom-competitions/submissions/.../reward` (`Origin: https://reed-774b9.web.app`, `PUT`) → `204` (`ACAO: https://reed-774b9.web.app`).
- **Signed `Reed-1.0.6.apk` (`versionCode=7`, `versionName=1.0.6`, built from `d66f9ba`) — LIVE:**
  - Built R8-minified release with `PRACTICE_API_RELEASE=https://reed-v0z7.onrender.com`, `PRACTICE_FIREBASE_TELEMETRY=true`, `KPAY_REFERENCE_SUBMISSION=true`, `IN_APP_APK_UPDATE=true` (`BUILD SUCCESSFUL in 4m 18s`; `lintVitalRelease` & `uploadCrashlyticsMappingFileRelease` succeeded; temporary `google-services.json` removed).
  - Saved at `C:\Users\stephen\.reed-signing\direct-release-1.0.6\Reed-1.0.6.apk` (`6,378,032` bytes, SHA-256 `4fc9d74ac1adb6287ac5fe3971334403248e1da05a1e26971349baf2e6d056a0`, `apksigner` SHA-256 `d6931e614b59b7dcc14a410f45d4ddb6d74599cc3fdab7a5cf77d3d558f70ecd`; `mapping.txt` verified for `CustomCompetitionItem`, `CustomCompetitionReward`, `CustomCompetitionSubmission`, `CustomCompetitionReminderWorker`, `CustomCompetitionListResponse`, `CustomCompetitionRewardsResponse`).
  - Published GitHub Release `v1.0.6` (`Latest`) at `https://github.com/Arkotthelegend/reference/releases/tag/v1.0.6` (`HEAD` on `Reed-1.0.6.apk` → `302` to GitHub CDN).
  - Published via **Admin → App settings → App updates** (`minVersionCode=2`, `updatedAt: "2026-12-31T09:25:11.732Z"`). Live probes: `GET https://reed-v0z7.onrender.com/v1/app-release` → `200` (`published: true`, `versionCode: 7`, `versionName: "1.0.6"`, matching `apkUrl` and `sha256`), `HEAD https://reed-v0z7.onrender.com/v1/app-release/download` → `302` to `https://github.com/Arkotthelegend/reference/releases/download/v1.0.6/Reed-1.0.6.apk`.
- **Remaining:** Physical-device check of camera/gallery compressed upload, pre-event reminder notification, Admin lightbox review, reward grant, one-time celebration popup, and Profile Achievements.

## Filter-scoped practice pool caching & batch commit, December 31, 2026

- **Scope (`3cb837baca2ff76039b75a85d6a9929b2402bafb`):** Replaced per-answer online practice DB calls with filter-scoped local Room caching and a single-transaction batch commit on finish/leave (Pattern A). Zero Prisma schema migration; existing `POST /v1/practice/sessions` continues to omit `isCorrect` for backwards compatibility with older Android clients.
- **Backend changes (`contracts.ts`, `learning-catalog.ts`, `learning-sessions.ts`, `assets.ts`, `learning-controller.ts`, `controllers.ts`, `test/practice-pool-commit.test.ts`):**
  - Added deterministic 16-hex SHA-256 `contentVersion` to `GET /v1/subjects/:id/topics?bank=...` (`""` for locked chapters).
  - Added gzip-negotiated `GET /v1/practice/pool` scoped strictly to `(subjectId, topicId, bank, quizType, subsection)` (up to 500 accessible non-ranked revisions, with `knownVersion` short-circuit returning `unchanged: true, items: []`).
  - Added `POST /v1/practice/sessions/commit` writing `PracticeSession`, `PracticeItem`, `Answer`, `AnswerSelection`, and `Progression` in one serializable transaction (1–50 items, idempotent by `sessionId`, re-verifying curriculum and `readableRevision` access).
  - Added on-demand `GET /v1/practice/revisions/:revisionId/assets/:assetId` for `image/webp` stem/explanation diagrams.
- **Android changes (`Cache.kt`, `Network.kt`, `PracticePoolCache.kt`, `PracticeRepository.kt`, `PracticeViewModel.kt`, `PracticePoolCacheTest.kt`, `schemas/.../7.json`):**
  - Added Room schema v7 (`AutoMigration(from = 6, to = 7)`) with `CachedPracticeScope`, `CachedPracticeQuestion`, and `PendingPracticeCommit`, plus 30-day unused scope pruning and owner cleanup on sign-out/account deletion.
  - Added `PracticePoolStore`, `ActivePracticeDraftStore`, instant local grading (`SINGLE_CHOICE`, `TRUE_FALSE`, `MULTIPLE_CHOICE`, `FILL_BLANK`), least-recently-practiced selection, on-demand disk-cached revision images (`practice-assets/<ownerId>/<assetId>.webp`), local retry of missed questions, and automatic pending commit flush on reconnect/foreground/startup (with 404 fallback to legacy backend).
- **Local verification (December 31, 2026):**
  - `backend`: `npm run lint`, `npm run build`, and `npm test` passed (`23` passed, `7` skipped DB suites; `271` passed, `105` skipped, `0` failed), including `test/practice-pool-commit.test.ts` (3 unit passed, 1 DB-gated skipped).
  - `android-app`: `.\gradlew.bat testDebugUnitTest` passed with Android Studio JBR (`BUILD SUCCESSFUL in 1m 39s`), generated `android-app/app/schemas/org.myanmarpractice.app.LocalDatabase/7.json`, and passed all unit tests including `PracticePoolCacheTest`.
- **Production deployment (December 31, 2026, commit `3cb837baca2ff76039b75a85d6a9929b2402bafb`):**
  - Pushed `3cb837b` to `origin/main` (16 tracked files; untracked `Reed-Gemini-Neon-Prompt.txt` excluded). No DB migration and no `admin-web`/`payment-web` changes required.
  - Live Render API (`https://reed-v0z7.onrender.com`) probes passed after auto-deploy: `GET /health/ready` → `200`, `GET /v1/practice/pool` (unauthenticated) → `401`, `POST /v1/practice/sessions/commit` (unauthenticated) → `401`, `GET /v1/practice/revisions/00000000-0000-0000-0000-000000000000/assets/00000000-0000-0000-0000-000000000000` (unauthenticated) → `401`.
- **Signed `Reed-1.0.5.apk` (`versionCode=6`, `versionName=1.0.5`, built from `3cb837b`) — LIVE:**
  - Built R8-minified release with `PRACTICE_API_RELEASE=https://reed-v0z7.onrender.com`, `PRACTICE_FIREBASE_TELEMETRY=true`, `KPAY_REFERENCE_SUBMISSION=true`, `IN_APP_APK_UPDATE=true` (`BUILD SUCCESSFUL in 3m 35s`, `lintVitalRelease` & `uploadCrashlyticsMappingFileRelease` succeeded; temporary `google-services.json` removed).
  - Saved at `C:\Users\stephen\.reed-signing\direct-release-1.0.5\Reed-1.0.5.apk` (`6,302,580` bytes, SHA-256 `c368a59c0d2403daa759b5c2edb19e9cb418cdcd81fd15af911830cf5922b899`, metadata and `mapping.txt` alongside it).
  - `apksigner` v2 verified (`Signer #1 SHA-256: d6931e614b59b7dcc14a410f45d4ddb6d74599cc3fdab7a5cf77d3d558f70ecd`); `mapping.txt` confirmed `PoolQuestion`, `PracticePoolResponse`, `PracticeCommitRequest`, and `ActiveLocalPractice` retained.
  - Published GitHub Release `v1.0.5` (`Latest`) at `https://github.com/Arkotthelegend/reference/releases/tag/v1.0.5` (`HEAD` on `Reed-1.0.5.apk` → `302` to GitHub CDN).
  - Published via **Admin → App settings → App updates** on `https://reed-774b9.web.app/?desk=app-release` (`minVersionCode=2`, `updatedAt: "2026-12-30T19:12:43.668Z"`). Live probes confirmed `GET https://reed-v0z7.onrender.com/v1/app-release` → `200` (`published: true`, `versionCode: 6`, `versionName: "1.0.5"`, matching `apkUrl` and `sha256`) and `HEAD https://reed-v0z7.onrender.com/v1/app-release/download` → `302` to `https://github.com/Arkotthelegend/reference/releases/download/v1.0.5/Reed-1.0.5.apk`.
- **Remaining:** Verify first download, repeat cached practice, local grading, batch commit, and offline recovery on a physical Android device.

## Fill-in-the-blank import and MCQ-only competitions, December 31, 2026

- **Scope (local working tree):** Enabled importing typed fill-in-the-blank and English initial-letter questions (`type: "blank"`) from `Arkotthelegend/reference` (`b3cd3ec8f28058107e3bee1461865698016a550b`) into Reed's practice bank using the existing `SINGLE_CHOICE` + `fill-blank` tag format, while enforcing MCQ-only Competitions (Daily Exam and Special Competitions) and keeping Timed Exams and legacy starts free of `fill-blank` items.
- **GitHub importer & CMS (`github-import-content.ts`, `github-question-source.ts`, `github-question-imports.ts`, `admin-web/src/GitHubQuestionImport.tsx`):**
  - Removed `fill_blank` from `deferredKinds`; added `blankAnswerNormalize`, `wrongChoiceForBlank`, and `effectiveType` helpers; converted `c` (or string `a` when `c` is omitted for initial-letter prompts) with math delimiter normalization and `explanation: ""`.
  - Recognized `_blank.json`, `_initial.json`, and `_initial_letter.json` as `fill_blank`.
  - Keyed `promptKey` and `answerKey` by `effectiveType` (`FILL_BLANK` vs `SINGLE_CHOICE`) to prevent ~408 prompt collisions with existing MCQs, and preserved `'fill-blank'` when appending `subsection:...` tags.
  - Restricted ranked/competition imports to `mcq` only (deferring `true_false` and `fill_blank` in the API and hiding them in the competition import view).
- **Competition, exam, and practice safeguards (`daily-exam-generator.ts`, `competition-admin.ts`, `learning-catalog.ts`, `learning-sessions.ts`, `practice.ts`):**
  - Added `AND NOT ('fill-blank' = ANY(r.tags))` to Daily Exam eligibility and counts queries.
  - Restricted Special Competition candidates and checks (`competition-admin.ts`) to `type: 'SINGLE_CHOICE'` without `fill-blank`.
  - Excluded `fill-blank` from Timed Exams (`startExam` → `chooseRevisions(..., allowFillBlank = false)`) and legacy unconfigured `Practice.start(...)`.
  - Reused `blankAnswerNormalize` in `blankChoice` for a single normalization implementation.
- **Bulk migration (`question-bank-migration.ts`, `prisma/migrate-question-bank.ts`):**
  - Updated `PINNED_SOURCE_COMMIT` to `b3cd3ec8f28058107e3bee1461865698016a550b` and moved fill-in-the-blank from unsupported to reconciled eligible counts.
  - Added additive `--only-fill-blank` flag (blocked with `--reset`), keyed `existingByKey` by `effectiveType`, and locked apply verification to `30,039` MCQ/TF + `14,553` Fill-Blank.
- **Dry-run reconciliation (`b3cd3ec8f28058107e3bee1461865698016a550b`):**
  - MCQ + True/False: `48,010` source = `30,039` eligible unique + `17,864` duplicates + `38` conflict rows (`14` groups) + `69` invalid.
  - Fill-in-the-Blank: `24,252` source = **`14,553`** eligible unique (`G10: 4,042`, `G11: 4,570`, `G12: 4,615`, `G12_OLD: 1,326`) + `9,529` duplicates + `31` conflict rows (`13` groups) + `139` invalid (`132` missing answer in G11 Eco Ch2/4, `5` control chars, `2` malformed `type`).
  - Total eligible unique: `44,592` (`0` non-empty explanations, `0` unnormalized `\(` delimiters).
- **Android fix (`PracticeViewModel.kt`):** Recorded mapped option ID in `selectedIds` after online fill-in-the-blank grading so the **End practice** answered count matches offline behavior.
- **Local verification (December 31, 2026):**
  - `backend`: `npm run lint`, `npm run build`, and `npm test` passed (`22` passed, `7` skipped DB suites; `268` passed, `104` skipped, `0` failed), including `github-question-source.test.ts` (`7/7`), `question-bank-migration.test.ts` (`8/8`), and `chapter-practice.test.ts` (`3/3` unit).
  - `admin-web`: `npm run build` (`tsc --noEmit && vite build`) exited `0`.
  - `android-app`: `:app:testDebugUnitTest --no-daemon` passed (`BUILD SUCCESSFUL in 56s`).
  - `migrate-question-bank.ts --dry-run`: exited `0` with exact reconciliation and `pinnedCommitMatches: true`.
  - Docker Desktop was not running locally, so `RUN_DB_TESTS=1` PostgreSQL integration suites (`chapter-practice.test.ts`, `github-question-import.test.ts`, `daily-exam-integration.test.ts`) were skipped.
- **Deployment (December 31, 2026, commit `19cf8225c98a51118d66b36729e469955edafaf5`):**
  - Pushed `19cf822` to `origin/main` (22 tracked files; untracked scratch file excluded).
  - Built (`npm --prefix admin-web run build -- --mode firebase`), verified (`node scripts/verify-hosting.mjs admin`), and deployed Firebase `hosting:admin` to `reed-774b9` (`112` files, `41` new uploaded; `index-CpCEb4iX.js`, `GitHubQuestionImport-BiU_2NX7.js`, `index-uZI4e7Oo.css`).
  - Live HTTPS probes: `GET https://reed-774b9.web.app/` → `200` (references `index-CpCEb4iX.js`), `GET /assets/GitHubQuestionImport-BiU_2NX7.js` → `200` (MCQ-only competition filter confirmed), `GET https://reed-v0z7.onrender.com/health/ready` → `200 {"status":"ok"}`, unsigned `GET /v1/admin/question-imports/github` → `401`, CORS `OPTIONS /v1/admin/question-imports/github` (`Origin: https://reed-774b9.web.app`) → `204` (`ACAO: https://reed-774b9.web.app`).
  - **Render API (`srv-dbtbertckfvc73ec75u0`) confirmed Live:** Auto-Deploy succeeded in `57s` on commit `19cf8225c98a51118d66b36729e469955edafaf5` at `Dec 31, 2026 12:19:39 AM GMT+6:30` (MCQ-only competition/daily-exam guards and fill-blank GitHub import are live).
- **Supabase pre-import inspection & backup snapshot (`gfdyftldrsvsqchrucnx`, Free plan):**
  - Free plan has no hosted scheduled backups; pre-import DB size was `76 MB` (`quiz` schema `95 MB`).
  - Pre-import `quiz` counts: `21` subjects, `242` topics, `30,040` questions (`30,039` published revisions), `81,410` options, `0` `fill-blank` revisions, `8` app users, `0` `SUBJECT`/`PACK` scoped entitlements.
  - Created verified in-DB snapshot schema `backup_20261231_pre_fill_blank` (with RLS enabled on new snapshot tables; copying `Subject`, `Topic`, `Question`, `QuestionRevision`, `QuestionOption`, `AppUser`, `UserRole`, `UserEntitlement`, `PaymentSubmission`, `DailyExamConfiguration`). Snapshot counts matched live (`21` subjects, `242` topics, `30,040` questions, `30,041` revisions, `81,410` options, `8` users); post-backup DB size `105 MB`.
- **Live production import completed (December 31, 2026):**
  - Replaced Prisma's nested `findMany` options lookup with a single SQL `JOIN` + `array_agg` query in `prisma/migrate-question-bank.ts` (`dda8069`) after hitting PostgreSQL's `32,767` bind-variable limit on the first attempt (`0` rows written).
  - Operator ran `--only-fill-blank --apply --publish` against hosted Supabase (`gfdyftldrsvsqchrucnx`, `quiz` schema). Read-only SQL verification confirmed: `subjects = 21`, `topics = 243` (`+1`: `Grade 11 English | Unit 2`), `questions = 44,593` (`30,040 + 14,553`), `published_revisions = 44,592` (`30,039 + 14,553`), `fill_blank_published = 14,553` (`fill_blank_past = 1,326`, `english_fill_blank = 2,309`), `options_count = 110,516` (`81,410 + 29,106`), `fill_blank_audit_logs = 1`, `db_size = 131 MB` (including the backup snapshot schema).
- **Remaining:** Verify **Fill in the Blank** (**ကွက်လပ်ဖြည့်**) typed practice (including English initial-letter) and MCQ-only Daily Exam on a physical Android device; optionally run `DROP SCHEMA backup_20261231_pre_fill_blank CASCADE;` afterward to reclaim Free-tier storage; optionally redeploy the Render Admin mirror (`reed-admin.onrender.com`); and run `RUN_DB_TESTS=1` integration suites when PostgreSQL/Docker is available.

## Specialist admin roles rollout, December 30, 2026

- **Google sign-in & admin-only gate (`7d36c88`, deployed to `https://reed-774b9.web.app`):**
  - Added **Continue with Google** (`GoogleAuthProvider`, `prompt: 'select_account'`, `browserPopupRedirectResolver`, `authDomain` defaulting to `<projectId>.firebaseapp.com`) to `admin-web` with bilingual error messages (`auth/popup-blocked`, `auth/unauthorized-domain`, general failures; silent cancel on popup close).
  - Moved initial `GET /me` verification into `SessionGate` before mounting `<Workspace>` so accounts without `admin:read` are immediately signed out back to the login screen with a bilingual admin-only notice (applies to both Email/Password and Google sign-in, plus mid-session focus revocation checks; transient errors show **Retry** / **Sign out** without signing out valid admins).
  - Deployed Firebase `hosting:admin` (`112` files, `index-C1OnYPN2.js`, `index-uZI4e7Oo.css`). Live probes: `GET https://reed-774b9.web.app/` → `200` (contains `index-C1OnYPN2.js`), `GET /assets/index-C1OnYPN2.js` → `200` (contains `Continue with Google`, `select_account`, `Only accounts with an assigned admin role`, `firebaseapp.com`).
  - Pending manual check: confirm `reed-774b9.web.app` and `reed-admin.onrender.com` are listed in Firebase Console → Authentication → Settings → Authorized domains (agent browser paused at Google sign-in).
- **Scope (`835db45`):** Replaced the legacy two-role (`SUPER_ADMIN`, `ADMIN`) model with four single-role specialist assignments: `SUPER_ADMIN` (full access, 35 permissions), `QUESTION_EDITOR` (မေးခွန်းပြုပြင်သူ — fix/repair/self-publish/archive public & ranked questions + triage Question reports, 13 permissions), `QUESTION_AUTHOR` (မေးခွန်းထည့်သူ — create & self-publish own public questions only, 5 permissions), and `NOTES_ADMIN` (မှတ်စုစီမံသူ — Subject notes & Grammar notes only, 3 permissions). Added `question.self_approve`, `question.publish_own`, `note.read`, and `note.manage`.
- **Supabase migration (`20261230000000_specialist_admin_roles`, `quiz` schema on `gfdyftldrsvsqchrucnx`):**
  - Pre-check confirmed `2` `SUPER_ADMIN` accounts and migration absent.
  - Applied migration cleanly (checksum `1fc5056e58e3e307887ccac666deb96e63ab8812a50dfae21d6fd0b133ba6fb8`, `finished_at: 2026-12-30 13:05:10.944276+00`).
  - Post-check: `AdminRole` = `NOTES_ADMIN`, `QUESTION_AUTHOR`, `QUESTION_EDITOR`, `SUPER_ADMIN`; `RolePermission` = `NOTES_ADMIN: 3`, `QUESTION_AUTHOR: 5`, `QUESTION_EDITOR: 13`, `SUPER_ADMIN: 35`; `UserRole` = `SUPER_ADMIN: 2` (0 legacy `ADMIN`).
- **Render API (`dep-dcqg3e0u01pc73e9ni5g`):** Auto-deployed commit `835db45828d46033632782ce71c9233cb7185376` (`Live`, `Dec 30, 2026 13:06:00 UTC`). Probes: `GET /health/ready` → `200 {"status":"ok"}`, `GET /v1/admin/notes` → `401`, `GET /v1/admin/grammar-notes/topics` → `401`, CORS `OPTIONS /v1/admin/notes` (`Origin: https://reed-774b9.web.app`) → `204` (`ACAO: https://reed-774b9.web.app`).
- **Firebase Admin (`https://reed-774b9.web.app`):** Deployed `112` files (`index-KdfxhGvr.js`, `AccountsAuditDesk-CzbJEwL9.js`, `AdminOverview-CHZI2Zlk.js`, `QuestionEditor-5jYZkFtv.js`, `QuestionRegister-Be6DzhVS.js`, `GitHubQuestionImport-Dq39gVob.js`). Probes: `GET /` → `200` (contains `index-KdfxhGvr.js`), `GET /assets/AccountsAuditDesk-CzbJEwL9.js` → `200` (contains `QUESTION_EDITOR`, `QUESTION_AUTHOR`, `NOTES_ADMIN`).
- **Local verification:** `backend` `npm run lint`, `npm run build`, and `admin-web` `npm run build` exited 0; `backend` `npx vitest run` passed `233` tests (including all `7` new tests in `test/admin-roles.test.ts`; `104` DB integration tests skipped without `RUN_DB_TESTS=1`; `1` unrelated pre-existing `test/question-bank-migration.test.ts` pinned-clone SHA mismatch `b3cd3ec8...` vs `7f63e7cd...`).
- **Remaining:** Optional manual redeploy of the Render Admin mirror (`reed-admin.onrender.com`) and signed-in UI verification when assigning new specialist accounts in **Accounts**.

## Free-tier Daily Exam tuning, 9:00 PM leaderboard & security hardening, December 27, 2026

- **Zero-mid-exam-write Daily Exam batch submit (`contracts.ts`, `learning-controller.ts`, `learning-sessions.ts`, `daily-exam-controller.ts`, `daily-exam-scheduler.ts`, `ExamWrites.kt`, `PracticeViewModel.kt`):**
  - Extended `examSubmitInput` with optional `answers: [{ itemId, optionIds }]` while retaining `expectedAnswers` and legacy `PUT /v1/exams/:id/answers/:itemId` support for older `Reed v1.0.0–v1.0.3` builds.
  - Granted a `45s` post-deadline transit grace (`DAILY_EXAM_SUBMIT_GRACE_MS = 45_000`) for Daily Exam batch submissions and read/scheduler expiry while keeping scored `completedAt` clamped to `deadline` and strict `410 EXAM_EXPIRED` on late per-question `PUT`s.
  - Added pure-JVM-testable `DailyExamDraftStore` (backed by `SharedPreferences`) so Daily Exam taps and review flags persist locally with zero mid-exam HTTP writes, then send one batch submission on finish or after `150–2,000 ms` expiry jitter. Cleared drafts on completion, sign-out, and account deletion.
- **9:00 PM leaderboard release & retention (`daily-exam-rules.ts`, `daily-exam.ts`, `daily-exam-scheduler.yml`, `DailyExamScreens.kt`, `CompetitionApi.kt`, `DailyExamAutomation.tsx`, `support-guides.ts`):**
  - Added `dailyLeaderboardReleasesAt` (`21:00 Asia/Yangon`, or `endsAt + 45s` if later), `isDailyLeaderboardReleased`, and `resolveDefaultLeaderboardDates` (retains yesterday’s published leaderboard until today’s Daily Exam starts).
  - Returned personal `score` immediately on submit/result/today while withholding rankings (`leaderboardReady: false`, `rank: null`, `rows: []`) until 9:00 PM; added `21:00 Asia/Yangon` (`30 14 * * *` UTC) scheduler cron; removed 15s Daily Leaderboard polling; added jittered `250–3,000 ms` refresh at `18:00:00` countdown expiry; added bilingual **Calculating** (**တွက်ချက်နေသည်**) strings (`757` paired strings in `backend/src/app-text.json`).
  - Cached Daily Exam config (`30s`), frozen grade papers (`10 min`, single-transaction `enter()` skipping second `FOR UPDATE` read), and completed grade leaderboards (`30 min`, invalidated via `DailyExamAdmin`). Avoided unconditional `scheduler.maybeRecover()` on non-overdue reads and replaced `getHistory()` N+1 `rankOf()` queries with cache hits + one batched `PARTITION BY "occurrenceId"` query.
- **Security & free-tier hardening (`app.ts`, `auth.ts`, `app-text-controller.ts`, `notes-controller.ts`, `app-release-controller.ts`, `notifications.ts`, `MainActivity.kt`):**
  - Enabled Express `trust proxy = 1` so `POST /legal/delete-account` IP rate limiting resolves real client IPs behind Render’s reverse proxy.
  - Added bounded per-IP rate limiting (`240 GET/HEAD/min`, max `4,096` IPs) for public `/v1/notes`, `/v1/app-text`, and `/v1/app-release` routes, per-account limits on `/v1/me/notifications/*` (`60 reads/min`, `30 writes/min`), and instance-scoped TTL caches (`60s` public reads, `30s` published announcements).
  - Expanded `AuthGuard` 30s verified-token lookup cache to safe learner GET routes while keeping identity/deletion/payment/entitlement/mutation routes uncached.
  - Throttled Android foreground polling (`pollNotifications` `20s → 120s`, `AppTextCache` & `NotesCache` `60s → 15 min`, exam `synchronize` `20s → 30s` and skipped during Daily Exam).
- **Docs updated:** `docs/API.md`, `docs/COMPETITIONS.md`, `docs/LEADERBOARDS.md`, `docs/ANDROID_APP.md`, `docs/SECURITY.md`, `docs/ROADMAP.md`.

Verification (local Windows working tree, December 27, 2026):
- **String catalog:** `python scripts/app-text.py` → `757 paired strings`.
- **Backend:** `npm run lint`, `npm run build` (Prisma generate + `tsc`), and `npx vitest run test/daily-exam-rules.test.ts test/app-text.test.ts test/app-release.test.ts test/study-notes.test.ts test/notifications.test.ts test/account-deletion.test.ts test/auth.test.ts test/support-local.test.ts test/support-chat.test.ts` passed (`8` suites passed, `1` skipped; `154` passed, `62` skipped, `0` failed).
- **Admin CMS:** `npm run lint` and `npm run build` passed (`dist/assets/CompetitionDesk-CGODQv4Y.js`, `dist/assets/index-DOm_CrzF.js`).
- **Android:** `.\gradlew.bat :app:testDebugUnitTest :app:assembleDebug` passed (`BUILD SUCCESSFUL in 47s`; `64/64` unit tests passed across `15` suites, including new `dailyExamDraftStorePersistsSelectionsMarksOverlayAndBatchSubmission`).
- **Pending:** Optional Render Admin mirror deploy, PostgreSQL integration test run (`RUN_DB_TESTS=1 RUN_DAILY_EXAM_LOAD=1 npx vitest run test/daily-exam-integration.test.ts`) when Docker is running, and physical-device verification of the `v1.0.4` OTA upgrade, batch submission, and 9:00 PM leaderboard UI.
- **Production rollout (`7b1aa80`, December 27, 2026):**
  - Pushed `7b1aa808cd824492a93dde5d1e2722d89c3c9eeb` to `origin/main` (triggering Render API auto-deploy; zero DB migrations required; updated `.github/workflows/daily-exam-scheduler.yml` with `30 14 * * *` UTC / `21:00 Asia/Yangon` cron).
  - Built, verified (`node scripts/verify-hosting.mjs admin`), and deployed Firebase `hosting:admin` to `https://reed-774b9.web.app` (`112` files, `41` new uploaded; `index-R5FZDnHs.js`, `CompetitionDesk-DX1SG_xh.js`).
  - Live HTTPS probes passed: Render API `GET /health/ready` (`200 {"status":"ok"}`), `GET /v1/app-text` (`200`), `GET /v1/notes` (`200`), `GET /v1/app-release` (`200`, currently `v1.0.3` code `4`), anonymous `GET /v1/daily-exam/leaderboard` (`401`), anonymous `POST /v1/daily-exam/submit` (`401`), CORS `OPTIONS /v1/admin/daily-exam/overview` (`204`, `ACAO: https://reed-774b9.web.app`), Firebase Admin `/` (`200`, references `index-R5FZDnHs.js`), and `/assets/CompetitionDesk-DX1SG_xh.js` (`200`).
- **Signed `Reed-1.0.4.apk` (`versionCode=5`, built from `7b1aa80`):**
  - Built R8-minified release with `PRACTICE_API_RELEASE=https://reed-v0z7.onrender.com`, `PRACTICE_FIREBASE_TELEMETRY=true`, `KPAY_REFERENCE_SUBMISSION=true`, `IN_APP_APK_UPDATE=true` (`BUILD SUCCESSFUL in 4m 32s`, `lintVitalRelease` & `uploadCrashlyticsMappingFileRelease` succeeded; temporary `google-services.json` removed).
  - `apksigner` v2 verified (`Signer #1 SHA-256: d6931e614b59b7dcc14a410f45d4ddb6d74599cc3fdab7a5cf77d3d558f70ecd`); `mapping.txt` confirmed `StoredDailyExamDraft`, `ExamSubmission`, and `DailyExamLeaderboard` retained with `-keepclassmembers` field preservation.
  - Archived at `C:\Users\stephen\.reed-signing\direct-release-1.0.4\Reed-1.0.4.apk` (`6,269,808` bytes, SHA-256 `c653cc4dcb1557cdb7458b0e0d1a6dba98034d49686841916c0ef81fb61d99df`) alongside `mapping.txt` and `release-metadata.txt`.
  - **GitHub Release (`v1.0.4`):** Published as **Latest** at `https://github.com/Arkotthelegend/reference/releases/tag/v1.0.4` (`Reed-1.0.4.apk` attached); `HEAD .../Reed-1.0.4.apk` returned `302` to GitHub CDN (`release-assets.githubusercontent.com`).
  - **Admin OTA publication:** Published via **Admin → App settings → App updates** (`https://reed-774b9.web.app/?desk=app-settings&view=release`, `updatedAt: "2026-12-27T15:10:35.300Z"`). Live probes: `GET https://reed-v0z7.onrender.com/v1/app-release` → `200` (`Cache-Control: public, max-age=60`, `versionCode: 5`, `versionName: "1.0.4"`, `minVersionCode: 2`, exact SHA-256), `HEAD /v1/app-release/download` → `302` to `https://github.com/Arkotthelegend/reference/releases/download/v1.0.4/Reed-1.0.4.apk`.

## Admin Priority 3 & Reed v1.0.3 rollout, December 27, 2026

- **Admin Priority 3 (`ac4eee6`, deployed to `https://reed-774b9.web.app`):**
  - Refactored `admin-web/src/GrammarDesk.tsx` into a responsive split-pane workspace reusing `.notes-columns`, `.notes-sidebar`, `.notes-index`, `.notes-editor-shell`, and `.notes-mobile-back`, with `AdminDialog` unsaved-changes discard prompts when switching topics, opening Create, or returning to list on narrow screens.
  - Cleaned up `admin-web/src/CompetitionDesk.tsx` Special Events: renamed tab to **Special Events (Optional)**, added an informational banner clarifying **Daily Exam Automation**, replaced all `window.confirm` calls with `AdminDialog`, added an unsaved-draft guard when on Special Events, and localized remaining status/validation messages.
  - Verification: `admin-web` `npm run lint`, `npm run build`, and `npm run build -- --mode firebase` passed; Firebase Hosting deployed `112` files (`index-w1wkFaAE.js`, `GrammarDesk-CtYoA8BZ.js`, `CompetitionDesk-DL7_qP05.js`, all `200`).
- **Production rollout (`0cfe256` & `35dc228`):** Pushed `9ed315b..0cfe256` to `origin/main` (Render API auto-deploy verified: `GET /health/ready` `200`, anonymous `GET /v1/admin/entitlements?q=test` `401`, CORS `OPTIONS` `PATCH /v1/admin/payment-recipients/:id` `204`) and deployed `hosting:admin` to `https://reed-774b9.web.app`.
- **Android `Reed v1.0.3` (`versionCode=4`, `minVersionCode=2`, built from `ac4eee6`):**
  - Verification: `:app:testDebugUnitTest :app:lintDebug` passed (`BUILD SUCCESSFUL in 1m 46s`); signed R8 `:app:assembleRelease` passed (`BUILD SUCCESSFUL in 3m 5s`, `lintVitalRelease` & `uploadCrashlyticsMappingFileRelease` succeeded); `apksigner` v2 verified (`Signer #1 SHA-256: d6931e614b59b7dcc14a410f45d4ddb6d74599cc3fdab7a5cf77d3d558f70ecd`); `mapping.txt` retained `NotificationSummaryResponse` and `NotificationPollWorker`.
  - Artifact archived at `C:\Users\stephen\.reed-signing\direct-release-1.0.3\Reed-1.0.3.apk` (`6,267,876` bytes, SHA-256 `406310998ad24b367b8db31102f29521e272112d0987550112bd06d485cf3073`). Temporary `android-app/app/src/release/google-services.json` removed.
  - **GitHub Release (`v1.0.3`):** Published as **Latest** at `https://github.com/Arkotthelegend/reference/releases/tag/v1.0.3`; `HEAD .../Reed-1.0.3.apk` returned `302 Found` to GitHub CDN.
  - **Admin OTA publication:** Published via **Admin → App settings → App updates** (`https://reed-774b9.web.app/?desk=app-settings&view=release`, `updatedAt: "2026-12-27T09:48:02.945Z"`). Live probes: `GET https://reed-v0z7.onrender.com/v1/app-release` → `200 OK` (exact `versionCode: 4`, `versionName: "1.0.3"`, `minVersionCode: 2`, SHA-256), `HEAD /v1/app-release/download` → `302 Found` to `Reed-1.0.3.apk`.
  - **Remaining:** Optionally redeploy Render Admin mirror (`reed-admin.onrender.com`) manually in Render Dashboard, and verify the updated notification bell/tab badges on a physical Android device.

## Admin Dashboard UI/UX cleanup & optimization (Priority 1 + 2), December 27, 2026

- **Dark-mode tokens & shared modal (`styles.css`, `AdminDialog.tsx`):** Added missing `@theme inline` token mappings (`amber-100`, `emerald-100`, `emerald-800`, `rose-100`, `rose-300`) and created `AdminDialog` (accessible `role="dialog"`, Escape/backdrop dismiss, optional required textarea prompt mode). Replaced native `window.confirm`/`window.prompt` across `PaymentDesk.tsx`, `DailyExamAutomation.tsx`, `GrammarDesk.tsx`, `AppReleaseDesk.tsx`, and `AnnouncementsDesk.tsx`.
- **Navigation & Overview (`AppSettingsDesk.tsx`, `main.tsx`, `AdminOverview.tsx`):** Consolidated **App updates** and **App text (Advanced)** under **Administration → App settings** (`AppSettingsDesk.tsx` with caution banner on the App text tab while keeping `?desk=app-release` and `?desk=app-text` working). Moved **Notices** to **Operations**. Removed the orphaned Explanation Assignments row from `AdminOverview` (`?desk=explanations` remains reachable by URL). Wired `onDirtyChange` into `GrammarDesk`, `SupportDesk`, and `CompetitionDesk`.
- **Backend additive enhancements (`payment-contracts.ts`, `entitlements.ts`, `payments.ts`, `payment-controller.ts`, `payment-methods.test.ts`):** Added `q` name/email/username/UUID search on `GET /v1/admin/entitlements` and idempotent `PATCH /v1/admin/payment-recipients/:id` toggling `isActive` (and deactivating sibling active recipients for the same provider).
- **Payments & Packages (`PaymentDesk.tsx`, `PremiumPackages.tsx`):** Enabled one-step auto-claim + review (`assign` then decision) for eligible reviewers while keeping optional **Take ownership**; moved legacy `SCREENSHOT` source filter into **More filters**; hid screenshot buttons when `evidence` is empty; relabeled screenshot purging to **Legacy screenshot cleanup**; replaced **User UUID** search in **Access grants** with learner name/email/ID search (`q`); added 1-click **Activate / Deactivate** recipient controls; limited new packages to full Premium (`ALL`, showing `SUBJECT`/`PACK` scope selector only on existing legacy packages); fixed EN/MY i18n leaks.
- **Support, Questions, Grammar, Daily Exam (`SupportDesk.tsx`, `SupportKnowledgeDesk.tsx`, `QuestionRegister.tsx`, `QuestionEditor.tsx`, `GitHubQuestionImport.tsx`, `GrammarDesk.tsx`, `DailyExamAutomation.tsx`, `CompetitionDesk.tsx`):** Narrowed FAQ status filter to `DRAFT`/`PUBLISHED`/`ARCHIVED`, moved FAQ editor above the list with auto-focus + unsaved guard, auto-loaded `SupportAiDesk` on tab open, removed redundant **GitHub Import** button from `QuestionRegister` header, removed conflicting `bg-emerald-600`/`bg-blue-600` button overrides in `QuestionEditor`, localized validation/import labels, added `GrammarDesk` dirty guard and 20-item sentence pagination, and split `DailyExamAutomation` into 3 bilingual tabs (`Schedule & Readiness`, `Occurrences & Results`, `Automation Logs`) with unsaved guard.
- **Docs:** Updated `docs/ADMIN_CMS.md`, `docs/ROADMAP.md`, and `docs/PHASE_PROGRESS.md`.

Verification (local Windows working tree, December 27, 2026):
- **Backend:** `npm run lint` (`tsc --noEmit`) passed; `npx vitest run test/payment-methods.test.ts test/payments.test.ts` passed (`2` suites, `4` passed, `13` skipped DB tests, `0` failed).
- **Admin CMS:** `npm run lint` (`tsc --noEmit`), `npm run build`, and `npm run build -- --mode firebase` passed (`index-CrV66RSl.js`, `index-BHFHJdOQ.css`, `AdminDialog-C7wOHPd_.js`, `AppSettingsDesk-3r3QMHve.js`, `PaymentDesk-BoUI1Pib.js`, `SupportDesk-paPD9LBG.js`, `GrammarDesk-CWdf1RUA.js`, `CompetitionDesk-B8DvYl90.js`).
- **Remaining:** Commit, push backend + deploy Firebase Hosting (`hosting:admin`, and optional Render Admin mirror) when ready.

## Admin Dashboard & Support/Reports optimization + Android bell badge fix, December 27, 2026

- **Android notification badge fix (`NotificationsScreen.kt`, `MainActivity.kt`, `ReedPaletteTest.kt`):** Added `CompactBadgeTextStyle` (`10.sp`, `lineHeight = 11.sp`, `includeFontPadding = false`, `tnum`) and fixed badge dimensions (`17.dp` pill on `NotificationBellButton`, `18.dp` pill on `TabLabelWithBadge`, `10.dp` gold dot with `1.5.dp` `colors.background` cutout border) plus high-contrast `NotificationBadgeFill` (`#DC2626`) / `NotificationBadgeInk` (`#FFFFFF`) tested in `ReedPaletteTest.kt`. Grouped `NotificationBellButton` and `ThemeToggle` together in `PracticeHeader`.
- **Backend (`backend/src/reports.ts`):** Added additive `adminLink` (`user: { select: { displayName: true, email: true } }`) for `Reports.list` and `Reports.get` so admins see the reporter on each question report.
- **Admin notifications & Overview (`useWorkspaceResource.ts`, `AdminNotifications.tsx`, `AdminOverview.tsx`, `main.tsx`, `styles.css`):** Added visibility-aware background polling (`60s`), a header bell popover with permission-scoped counts, arrival toast alerts, optional browser desktop notifications, sidebar count pills (`support`, `payments`, `questions`), clickable Overview KPI cards with manual refresh, and a clickable **Total open reports** row.
- **Support & Reports desk (`SupportDesk.tsx`, `WorkflowPanels.tsx`, `api.ts`, `styles.css`):** Skipped catalog fetching on the Support inbox tab, kept both **Support inbox** and **Question reports** mounted after first visit, added tab count pills, lifted `/admin/support/staff` and `/admin/assignees?kind=report` queries out of detail panes, retained stale rows during refresh, added quick status/assignment/priority chips and client-side search, converted **Question reports** to a responsive split-pane layout with KaTeX `RichText` prompt rendering and copyable ID, added Previous/Next steppers, and added bilingual quick reply/resolution template chips with automatic learner-notification reminders.

Verification (local Windows working tree, December 27, 2026):
- **Backend:** `npm run lint` (`tsc --noEmit`) passed; `npx vitest run test/notifications.test.ts test/app-text.test.ts test/account-deletion.test.ts` passed (`3` suites, `14/14` tests).
- **Admin CMS:** `npm run lint` (`tsc --noEmit`), `npm run build`, and `npm run build -- --mode firebase` passed (`index-BJ5HWt42.js`, `index-ClHwuwA4.css`, `AdminOverview-BX2MVVC8.js`, `SupportDesk-BWNEIg7o.js`, `WorkflowPanels-BRmjtQBR.js`).
- **Android:** `.\gradlew.bat :app:testDebugUnitTest :app:assembleDebug` succeeded (`BUILD SUCCESSFUL in 50s`; `15` suites, `63` tests, `0` failures, `0` errors, `0` skipped, including the `notification badge` contrast check in `ReedPaletteTest`).
- **Remaining:** Push/deploy backend + Admin (`hosting:admin` and optional Render Admin), and release `v1.0.3` APK when ready to ship the Android badge fix.

## Light-theme card fix & learner Notification Center, December 27, 2026

Implemented both items from the December 27 client request:

- **Android light-theme cards (`StudySurfaces.kt`, `CompetitionScreens.kt`, `DailyExamScreens.kt`, `GrammarScreens.kt`, `LearnerProfile.kt`, `LearningScreens.kt`, `OfflineScreens.kt`, `ReedLoginScreen.kt`, `ReedPaletteTest.kt`):** Replaced the hardcoded dark charcoal `StudyBanner` fills and static light text colors with theme-aware `StudyBannerColors` / `ColorScheme.studyBannerColors(primary)` and `LocalStudyBannerTint` / `studyBannerTint()`. In light mode, `primary = true` uses a white-to-light-gold gradient with a gold border and dark text; `primary = false` uses a white-to-soft-gray gradient with an outline and dark text. Added a `panelEdge()` border to the white logo box inside `ReedLoginBanner` in light mode and added `studyBannerAdaptsToLightAndDarkThemesWithContrast()` in `ReedPaletteTest.kt`.
- **Backend notifications & announcements (`schema.prisma`, `20261227000000_learner_notifications`, `notifications.ts`, `reports.ts`, `payments.ts`, `support.ts`, `account-deletion.ts`, `app.ts`, `notifications.test.ts`):** Added `AppAnnouncement`, `AnnouncementRead`, and `LearnerNotification` models and additive migration. Added `GET /v1/me/notifications/summary`, `GET /v1/me/notifications`, `POST /v1/me/notifications/read`, and `GET/POST/PATCH/DELETE /v1/admin/announcements` (requiring `admin.manage` with audit events). Emitted `LearnerNotification` entries automatically on question report resolutions (`REPORTS`/`REPORT_REPLY`), Android payment reviews (`UPDATES`/`PAYMENT_REVIEW`), and support ticket replies (`UPDATES`/`SUPPORT_REPLY`). Updated account deletion to clean up `AnnouncementRead` and `LearnerNotification` rows.
- **Admin CMS (`AnnouncementsDesk.tsx`, `main.tsx`):** Added **Administration → Notices** (`?desk=announcements`) for creating, editing, publishing/hiding, and deleting bilingual EN/MY `UPDATE` and `ANNOUNCEMENT` notices.
- **Android Notification Center (`NotificationsScreen.kt`, `LearnerNotifications.kt`, `ic_notifications_bell.xml`, `Network.kt`, `PracticeRepository.kt`, `OfflineWork.kt`, `PracticeViewModel.kt`, `MainActivity.kt`, strings):** Added a bell button with unread badge beside the theme toggle on `Screen.Home`, a 2-tab `Screen.Notifications` page (**Updates & Account** and **My reports**), an opt-in Android 13+ notification permission card, app-update banner card integration, `New` / `New reply` badges, graceful 404 fallback for older servers, `Account → Support → My reports` routing to the Reports tab, foreground/launch/20s polling, 15-minute `NotificationPollWorker`, and system notification deep-linking via `OPEN_NOTIFICATIONS` / `EXTRA_NOTIFICATION_TAB`.
- **App text & docs:** Regenerated `backend/src/app-text.json` (`754` paired strings via `python scripts/app-text.py`), updated `backend/test/app-text.test.ts` to assert `754` keys, and updated `docs/ANDROID_APP.md`, `docs/API.md`, `docs/DATABASE.md`, `docs/ADMIN_CMS.md`, and `docs/ROADMAP.md`.

Verification (local Windows working tree, December 27, 2026):
- **App text sync:** `python scripts/app-text.py` → `754 paired strings`.
- **Backend:** `npx prisma generate`, `npm run lint` (`tsc --noEmit`), and `npm run build` (`prisma generate && tsc -p tsconfig.build.json`) passed. `npm test` (`vitest run`) passed `notifications.test.ts` (`2/2`), `app-text.test.ts` (`4/4`), and `account-deletion.test.ts` (`8/8` after adding `announcementRead`/`learnerNotification` mocks); `221` passed / `104` skipped (DB suites) / `1` pre-existing unrelated failure (`test/question-bank-migration.test.ts`, local `reference` clone at `b3cd3ec8...` instead of `7f63e7cd...`).
- **Admin CMS:** `npm run lint` (`tsc --noEmit`) and `npm run build` (`tsc --noEmit && vite build`) passed (`AnnouncementsDesk-DCFDOZge.js` emitted).
- **Android:** `.\gradlew.bat :app:testDebugUnitTest :app:assembleDebug` succeeded (`BUILD SUCCESSFUL in 1m 55s`). Unit tests: `15` suites, `63` tests, `0` failures, `0` errors, `0` skipped (including `ReedPaletteTest#studyBannerAdaptsToLightAndDarkThemesWithContrast`).
- **Remaining:** Apply migration `20261227000000_learner_notifications` to Supabase, deploy Backend & Admin CMS, build a signed release APK, and verify notifications/system alerts on an Android device.

**Signed `Reed-1.0.2.apk` ready (`dd2b491`, December 27, 2026):**
- **Local commit:** `dd2b491` (`dd2b49141bf617cbfccec1a34a4f9dcc661be468`, not pushed yet so Render API waits for the Supabase migration).
- **Migration checksum:** `backend/prisma/migrations/20261227000000_learner_notifications/migration.sql` (LF endings, SHA-256 `be3cd29140a455d277c30d18ee25b0f7192c08b0afba8645478f5440e9926707`).
- **Android release checks:** `:app:lintDebug` passed (`BUILD SUCCESSFUL in 1m 41s`, telemetry off) and signed R8 `:app:assembleRelease` passed (`BUILD SUCCESSFUL in 3m 35s`, `uploadCrashlyticsMappingFileRelease` and `lintVitalRelease` succeeded).
- **Artifact & signature:** Archived to `C:\Users\stephen\.reed-signing\direct-release-1.0.2\Reed-1.0.2.apk` (`org.reedlearning.app`, `versionCode=3`, `versionName=1.0.2`, `6,267,872` bytes, SHA-256 `ddc20586272ed758a57c033c1d2572c9e75fd5805af15310773235b27efa4d8f`, `apksigner` v2 verified, signer cert SHA-256 `d6931e614b59b7dcc14a410f45d4ddb6d74599cc3fdab7a5cf77d3d558f70ecd`, `API_URL=https://reed-v0z7.onrender.com/`, `KPAY_REFERENCE_SUBMISSION=true`, `IN_APP_APK_UPDATE=true`, `FIREBASE_TELEMETRY_AVAILABLE=true`). `mapping.txt` verified keeping `NotificationSummaryResponse`, `NotificationsFeedResponse`, `LearnerNotificationItem`, `MarkNotificationsReadInput`, `MarkNotificationsReadResponse`, and `NotificationPollWorker`. Temporary `android-app/app/src/release/google-services.json` removed.

**Production rollout (`dd2b491`, December 27, 2026):**
- **Render API (`https://reed-v0z7.onrender.com`):** Pushed `dd2b491:main` (without `[skip render]`) to trigger auto-deploy. Live HTTPS probes passed: `/health/ready` → `200 {"status":"ok"}`, `/v1/app-text` → `200`, anonymous `/v1/me/notifications/summary` → `401`, `/v1/me/notifications` → `401`, `/v1/admin/announcements` → `401`, and `OPTIONS /v1/admin/announcements` CORS preflights from both `https://reed-774b9.web.app` and `https://reed-admin.onrender.com` → `204`.
- **Firebase Hosting (`hosting:admin`, project `reed-774b9`):** Deployed `110` files to `https://reed-774b9.web.app` (`index-2D7EsEbb.js`, `index-B1DsXuRr.css`, `AnnouncementsDesk-CBam3CPm.js`). Live HTTPS probes returned `200` on `/` (`index-2D7EsEbb.js` matched) and `/assets/AnnouncementsDesk-CBam3CPm.js` (`8,700` bytes).
- **Render Admin (`https://reed-admin.onrender.com/`):** Returned `200` serving previous entry `index-CJqF8Bcg.js`; trigger **Manual Deploy → Deploy latest commit** in Render Dashboard if you also want the Render Admin mirror updated.
- **Supabase (`gfdyftldrsvsqchrucnx`, schema `quiz`):** Applied `20261227000000_learner_notifications` (checksum `be3cd29140a455d277c30d18ee25b0f7192c08b0afba8645478f5440e9926707`) via Supabase SQL Editor (`Run without RLS`, matching the rest of the Prisma-managed `quiz` schema). Pre-check: `migration_applied=0`, `tables_present=0`, `total_applied_migrations=36`, `failed_migrations=0`, `app_users=8`. Post-check: `migration_applied=1`, `tables_present=3` (`AppAnnouncement`, `AnnouncementRead`, `LearnerNotification`), `total_applied_migrations=37`, `failed_migrations=0`, `app_users=8`.
- **GitHub Release (`v1.0.2`):** Published `Reed v1.0.2` (`Latest`, targeting `main`) at `https://github.com/Arkotthelegend/reference/releases/tag/v1.0.2` with `Reed-1.0.2.apk` (`5.98 MB` / `6,267,872` bytes, `sha256:ddc20586272ed758a57c033c1d2572c9e75fd5805af15310773235b27efa4d8f`). `HEAD https://github.com/Arkotthelegend/reference/releases/download/v1.0.2/Reed-1.0.2.apk` returned `302 Found` to GitHub CDN (`release-assets.githubusercontent.com`).
- **Admin CMS OTA publication (`Reed v1.0.2` live):** Published via **Admin → Administration → App updates** (`https://reed-774b9.web.app/?desk=app-release` → `Live release: v1.0.2 (code 3, minimum 2).`, preserving existing `minVersionCode=2`, `updatedAt: "2026-12-27T08:06:54.659Z"`). Live HTTPS probes passed: `GET https://reed-v0z7.onrender.com/v1/app-release` → `200 OK` (`published: true`, `versionCode: 3`, `versionName: "1.0.2"`, `minVersionCode: 2`, exact SHA-256 & EN/MY notes) and `HEAD https://reed-v0z7.onrender.com/v1/app-release/download` → `302 Found` (`Cache-Control: no-store`, `Location: https://github.com/Arkotthelegend/reference/releases/download/v1.0.2/Reed-1.0.2.apk`).
- **Remaining:** Optionally redeploy the Render Admin mirror (`https://reed-admin.onrender.com/`) and verify light-mode cards, bell badge, 2-tab Notifications screen, and system notification alerts on a physical Android device.

## Accounts & Audit optimization and UI/UX upgrade, December 26, 2026

Windows working tree based on `6a6eb79` (after the App text catalog sync). Optimized and redesigned **Administration → Accounts & Audit** (`?desk=people` / `?desk=people&view=audit`):

- **Backend (`backend/src/administration.ts`):** Added exact UUID search (`id` on `users()`, `actorId` on `history()`), parallelized `count` + `findMany` via `Promise.all` on cursor and page-1 loads (preserving `count`-first clamping for `page > 1`), added `lastActiveDay`, `schoolGrade`, and `subjectCombination` to `directorySelect`, and added batched `attachTargetUsers()` so `entity: 'user'` audit rows resolve `targetUser` (`{ id, displayName, email }`) in one deduplicated query with zero extra queries on non-user pages.
- **Tests (`backend/test/administration-pagination.test.ts`):** Kept all 4 existing tests passing and added tests for UUID search + page-1 metadata on `users()`, batched/deduplicated `targetUser` resolution + `actorId` UUID search on `history()`, and skipping `appUser.findMany` when no user audit entries are present.
- **Admin UI (`admin-web/src/AccountsAuditDesk.tsx`, `api.ts`, `main.tsx`, `WorkflowPanels.tsx`, `i18n.tsx`, `styles.css`):** Extracted **Accounts** and **Audit Log** into a dedicated lazy-loaded ledger module. Added `accountUsername()` / `personDisplay()` email local-part fallback, role-tinted monogram avatars, `@username` + email display, curriculum grade pills, Yangon-safe `Active today` / last-active dates, copyable IDs, inline role-management drawers, loading skeletons, empty-state filter resets, complete Audit entity categories (including `AppTextRevision`, `AppRelease`, `StudyNote`, `assignment`, `asset`, `competition-season`, `daily_exam_scheduler`, `support.ai`), human-readable bilingual action labels with semantic status dots, clickable actor/target chips linking **Audit Log ↔ Accounts**, and structured detail chips for audit payloads.
- **Docs:** Updated `docs/ADMIN_CMS.md`, `docs/API.md`, and `docs/ROADMAP.md`.

Production rollout (`4c548f9`, December 26, 2026):
- **Git push:** Pushed `4c548f9` (`4c548f954803142ae59d7a1312dcc04b27902afc`) to `origin/main` (without `[skip render]`) to trigger Render API auto-deploy. No database migrations were required.
- **Render API HTTPS probes:** `GET https://reed-v0z7.onrender.com/health/ready` → `200` `{"status":"ok"}`, `GET /v1/app-text` → `200` `{"version":0,"overrides":{}}`, anonymous `GET /v1/admin/app-text`, `/v1/admin/users`, and `/v1/admin/audit-logs` → `401`, and CORS `OPTIONS` preflights from both `https://reed-774b9.web.app` and `https://reed-admin.onrender.com` → `204`.
- **Firebase Hosting (`hosting:admin`, project `reed-774b9`):** Built and deployed `107` files (`index-CJqF8Bcg.js`, `index-CetZ_oEN.css`, `AccountsAuditDesk-DckBaghU.js` `24,125` bytes, `AppTextDesk-CYr40CI_.js` `10,208` bytes). Live HTTPS probes returned HTTP `200` on `https://reed-774b9.web.app/` and both chunk URLs. (`hosting:payment` was not touched.)
- **Render Admin (`srv-dbtc6jgae00c73aam3jg`):** Still serving previous entry `index-DnXQN0bk.js` (`200`); trigger **Manual Deploy → Deploy latest commit** in the Render dashboard to update `https://reed-admin.onrender.com/` to `4c548f9`.

## Admin App text check & catalog sync, December 26, 2026

Windows working tree based on `6a6eb79`. Checked **Administration → App text** (`?desk=app-text`) across `admin-web`, `backend`, `android-app`, and live hosted endpoints:

- **Live read-only probes:** `GET https://reed-v0z7.onrender.com/v1/app-text` → HTTP `200` `{"version":0,"overrides":{}}`, `GET /v1/app-text?version=0` → HTTP `200` `{"version":0}`, anonymous `GET /v1/admin/app-text` → HTTP `401`, and CORS preflights from `https://reed-774b9.web.app` and `https://reed-admin.onrender.com` → HTTP `204` allowing `POST`. Both Admin hosts serve `index-DnXQN0bk.js`.
- **Android & Admin wiring:** Verified `AppTextDesk.tsx` uses a plain object body in `api()` (no double-`JSON.stringify`), `AppText.kt` handles overrides safely, and all Kotlin string usages route through `org.myanmarpractice.app.stringResource(...)`.
- **Catalog synced (`backend/src/app-text.json`):** Re-ran `python scripts/app-text.py`, updating the catalog from `708` to `736` paired Android strings: added `31` missing keys (`20` `app_update_*` strings from `fcd3584`, `10` `delete_account*` strings, and `privacy_policy` from `bbb9ee4`) and removed `3` obsolete keys (`resume_offline_practice`, `resume_practice_subject`, `resume_saved_practice` from `f1c1d3c`). Updated `docs/ADMIN_CMS.md` to reflect `736` pairs.
- **Tests expanded (`backend/test/app-text.test.ts`):** Added a catalog-parity test against `android-app/app/src/main` string resources and a Nest HTTP round-trip test using `configureApp` (covering auth `401`, permission `403`, workspace load, draft save `201`, draft isolation, revision read/404, stale write `409`, placeholder validation `400`, publish `201`, and unchanged version response).
- **Rollout:** Deployed with commit `4c548f9` (see [Accounts & Audit rollout](#accounts--audit-optimization-and-uiux-upgrade-december-26-2026)). No production database writes were performed.

## Today subject card & Support payment auto-navigation, December 26, 2026

Windows working tree based on `59dff46`. Fixed two items for the main APK (`org.reedlearning.app`) and synced backend support routing and docs:

- **Android Today screen (`LearningScreens.kt`):** Moved **Choose a subject** below **Today’s practice** (`TodayPracticeActions`) and added `ChooseSubjectCard` with `ChooseSubjectCardColors` / `ColorScheme.chooseSubjectCardColors()`. Uses the **Today’s practice** card anatomy (`extraLarge` surface, horizontal gradient wash, `ReedLayout.inset` padding, bold `titleLarge` heading, `64.dp` `reed_3d_books` artwork) differentiated with a `1.5.dp` gold border and high-contrast gold **Practice** pill CTA (`R.string.regular_practice` to preserve the `Start practice` absence check in `LearningScreensTest.kt`). Added contrast assertions in `ReedPaletteTest.kt` and vertical order assertion in `LearningScreensTest.kt`.
- **Android Support chat payment auto-navigation (`SupportChatModels.kt`):** Added `isPaymentRelatedQuestion()` covering English and Myanmar payment, KPay/Wave, Premium, subscribe/upgrade/buy, pricing, voucher/receipt/transfer, and payment status questions while excluding sensitive strings, unrelated real-world bills, and academic terms (`sound wave`, `heat transfer`, `price elasticity`). Updated `withSupportChatReply()` to trigger `openPayments` on fresh `Screen.SupportChat` replies (only when `BuildConfig.KPAY_REFERENCE_SUBMISSION` is true) either when `row.notice == "OPEN_KPAY_PAYMENTS"` or when `row.answer != null && isPaymentRelatedQuestion(pending.message)`. Expanded `SupportPaymentNavigationTest.kt`.
- **Backend support routing (`support-knowledge.ts`, `support-guides.ts`, `support-chat.ts`):** Relaxed `safeSupportQuestion()` for learner payment phrases (keeping `safeSupportCopy()` strict), updated `updates` guide wording for the new Today layout, made `wave` matching avoid physics terms, added `isPaymentRelatedGuideTopic()` and `unrelatedPayment` guards, and emitted `OPEN_KPAY_PAYMENTS` (suppressed when `distribution === 'play'`) across payment-related `GUIDE`, `ACCOUNT`, and follow-up replies. Updated `support-ai.test.ts`, `support-local.test.ts`, and `support-chat.test.ts`.
- **Docs:** Updated `docs/ANDROID_APP.md`, `docs/CUSTOMER_SUPPORT_AI.md`, and `docs/ROADMAP.md`.

Verification:
- **Backend:** `npm run lint` (`tsc --noEmit`) and `npm run build` (`prisma generate && tsc -p tsconfig.build.json`) passed. `npm test` (`vitest run`) passed all support/payment/deletion suites (`support-ai.test.ts` `17/17`, `support-local.test.ts` `114/114`, `account-deletion.test.ts` `8/8`; `19` passed, `7` DB suites skipped, `216` passed, `104` skipped). The only failure (`test/question-bank-migration.test.ts`, `1` test) is unrelated: the pinned local `reference` clone is at `b3cd3ec8f28058107e3bee1461865698016a550b` from the landing page rollout rather than `7f63e7cd51cbf7ff6e982938bee3b011ed55ccf6`.
- **Android:** With `JAVA_HOME="C:\Program Files\Android\Android Studio\jbr"`, `.\gradlew.bat :app:testDebugUnitTest :app:lintDebug :app:compileDebugAndroidTestKotlin :app:assembleDebug :app:assembleRelease` succeeded (`BUILD SUCCESSFUL in 4m 55s`). Unit tests: `15` suites, `62` tests, `0` failures, `0` errors, `0` skipped.
- **Emulator (`Medium_Phone_API_37.0`, API 37 / Android 17):** `:app:connectedDebugAndroidTest` passed `LearningScreensTest#todayKeepsThePracticeActionAvailableWhenTheThemeChanges` (`19.108s`) and `HomeNavigationTest#todayPrioritizesDownloadedPracticeUntilTheConnectionReturns` (`5.289s`, `0` failures). Re-ran `todayKeepsThePracticeActionAvailableWhenTheThemeChanges` with `am instrument -e reedPreview true` (`OK (1 test)`, `12.362s`) and visually inspected `dark-today.png` (`649,780` bytes) and `light-today.png` (`675,719` bytes): **Choose a subject** sits directly below **Today’s practice** with a `1.5.dp` gold border, gradient wash, books artwork, and high-contrast gold **Practice** pill with clean alignment and contrast in both themes.
- **Git push & Render API probe (`6801696`):** Pushed `6801696b0a817b1fcccbe3b5e8dfa7b37c844b9f` to `origin/main` (without `[skip render]`) to trigger Render API auto-deploy. `GET https://reed-v0z7.onrender.com/health/ready` returned HTTP `200` `{"status":"ok"}`.
- **Signed production APK (`Reed-1.0.1.apk`, code `2`):** Built and `apksigner` v2-verified `C:\Users\stephen\.reed-signing\direct-release-1.0.1\Reed-1.0.1.apk` (`org.reedlearning.app`, `versionCode=2`, `versionName=1.0.1`, `6,241,708` bytes, SHA-256 `1a47d66c31d8accef557a1b1fe61ee5fc21e7407df4fbefc8401e1cf392e9058`, signer cert SHA-256 `d6931e614b59b7dcc14a410f45d4ddb6d74599cc3fdab7a5cf77d3d558f70ecd`, `API_URL=https://reed-v0z7.onrender.com/`, `KPAY_REFERENCE_SUBMISSION=true`, `IN_APP_APK_UPDATE=true`, `FIREBASE_TELEMETRY_AVAILABLE=true`, Crashlytics mapping uploaded; `ChatTurn`, `AppReleaseResponse`, and `DeleteAccountRequest` verified present in `mapping.txt`). Archived with `mapping.txt` and `release-metadata.txt` in `C:\Users\stephen\.reed-signing\direct-release-1.0.1\`. Temporary `android-app/app/src/release/google-services.json` removed.
- **Remaining:** Upload `Reed-1.0.1.apk` to `Arkotthelegend/reference` Release `v1.0.1`, publish via **Admin → Administration → App updates**, and confirm the live Support chat redirect flow on a physical device.

## Direct APK distribution & in-app OTA updater, December 26, 2026

Windows working tree based on `4c63740`. Switched `org.reedlearning.app` (`release`) from Google Play consumption-only mode to **direct APK distribution** for the client's landing page:

- **Backend:** Added `AppRelease` model and additive migration `20261226010000_app_release` (LF line endings), `AppReleaseController` (`GET /v1/app-release`, `GET /v1/app-release/download` 302 redirect, and Superadmin-only `GET/PUT/DELETE /v1/admin/app-release` with optimistic version locking and audit logs), and 5 unit tests in `backend/test/app-release.test.ts`.
- **Admin CMS:** Added **Administration → App updates** (`admin-web/src/AppReleaseDesk.tsx`, Superadmin-only) with live status, copyable landing-page download and metadata URLs, forced-update `minVersionCode`, HTTPS URL and 64-hex SHA-256 validation, bilingual notes, and pause/clear support.
- **Android:** Set `KPAY_REFERENCE_SUBMISSION = true` and `IN_APP_APK_UPDATE = true` on `release` (`org.reedlearning.app`, keeping R8 shrinking and `release` signing). Added `REQUEST_INSTALL_PACKAGES`, `FileProvider` (`res/xml/file_paths.xml`), `AppUpdater.kt` (HTTPS redirect-aware downloader, 150 MiB limit, SHA-256 verification, cached APK pruning, `ON_RESUME` unknown-sources return, optional/mandatory dialog, browser fallback), **Account → Settings → Check for updates**, bilingual strings, and 4 unit tests in `AppUpdaterTest.kt`.
- **CI:** Updated `.github/workflows/ci.yml` so the `android` job builds `:app:assembleRelease` and `signed-release` verifies and uploads `app-release.apk`, `release-metadata.txt`, and `mapping.txt`.

Verification:
- **Backend:** `npm run build`, `npm run lint` (`tsc --noEmit`), and `npm test` passed (`20` passed, `7` DB suites skipped; `203` passed, `104` skipped, `0` failed).
- **Admin CMS:** `npm run lint` and `npm run build -- --mode firebase` passed (`AppReleaseDesk-dbFezTjP.js` emitted).
- **Android:** `:app:testDebugUnitTest` (`59` tests passed after fixing the SHA-256 expectation in `AppUpdaterTest.kt`), `:app:lintDebug`, `:app:assembleDebug`, `:app:assembleBeta`, and `:app:assembleRelease` passed (`BUILD SUCCESSFUL in 3m 43s`).
- **Signed production APK:** Built and `apksigner` v2-verified `C:\Users\stephen\.reed-signing\direct-release-1.0.0\Reed-1.0.0.apk` (`org.reedlearning.app`, `1.0.0` code `1`, `6,225,320` bytes, SHA-256 `d5b0a5ec3ce6289543516c146469993b989ba384e6b7f2d78925eea4aafc4155`, signer cert SHA-256 `d6931e614b59b7dcc14a410f45d4ddb6d74599cc3fdab7a5cf77d3d558f70ecd`, `API_URL=https://reed-v0z7.onrender.com/`, `KPAY_REFERENCE_SUBMISSION=true`, `IN_APP_APK_UPDATE=true`, `FIREBASE_TELEMETRY_AVAILABLE=true`, Crashlytics mapping uploaded, `AppReleaseResponse` and `DeleteAccountRequest` preserved in `mapping.txt`).

Production rollout (`fcd3584`, December 26, 2026):
- **Supabase (`gfdyftldrsvsqchrucnx`):** Applied `20261226010000_app_release` atomically with `quiz.` schema qualification (strictly additive `CREATE TABLE IF NOT EXISTS quiz."AppRelease"` + `_prisma_migrations` record, checksum `a9aa90a56e3cd88ca79e78ea3e71f381142c75c261446c22e93b46fb02ca635c`). Verified `quiz."AppRelease"` exists, `36` applied migrations, `0` failed migrations, and `7` `quiz."AppUser"` rows.
- **Render API (`srv-dbtbertckfvc73ec75u0`):** Auto-deploy `dep-dcnnic6q1p3s73c5e990` built commit `fcd3584` (`fcd358476616908dac27100e1497ec0ef165e3d3`) and reached `Live` in `57.8s` (Dec 26, 2026 at 2:52:08 PM GMT+6:30).
- **Render Admin (`srv-dbtc6jgae00c73aam3jg`):** Manual deploy `dep-dcnnj25ckfvc73eg7fm0` built commit `fcd3584` and reached `Live` in `27.4s` (Dec 26, 2026 at 2:53:36 PM GMT+6:30).
- **Firebase Hosting (`hosting:admin`, project `reed-774b9`):** Built (`tsc --noEmit && vite build --mode firebase`, emitting `AppReleaseDesk-dbFezTjP.js` and `index-ClRNNRwx.js`) and deployed cleanly to `https://reed-774b9.web.app`.
- **Live HTTPS probes:**
  - `GET https://reed-v0z7.onrender.com/health/ready` → HTTP `200` `{"status":"ok"}`.
  - `GET https://reed-v0z7.onrender.com/v1/app-release` → HTTP `200` (`Cache-Control: public, max-age=60`, `Access-Control-Allow-Origin: *`), `{"published":false}`.
  - `GET https://reed-v0z7.onrender.com/v1/app-release/download` → HTTP `404` (`Cache-Control: no-store`, no release published yet).
  - `GET https://reed-v0z7.onrender.com/v1/admin/app-release` (anonymous) → HTTP `401` (`Cache-Control: no-store`).
  - `GET https://reed-admin.onrender.com/` and `GET https://reed-774b9.web.app/` → HTTP `200`.

Release publication & body-parser fixes (`9241968`, `66b5897`, December 26, 2026):
- **Admin CMS body fix (`9241968`):** Removed double `JSON.stringify()` in `admin-web/src/AppReleaseDesk.tsx` (passing a plain object to `api()`). Rebuilt cleanly (`AppReleaseDesk-Bs2Ot3Qx.js`, `index-DnXQN0bk.js`), redeployed Render Admin (`dep-dcnnp9t6e07s738j0bdg`, `26.6s`, `Live`) and Firebase Hosting `hosting:admin`.
- **Backend global body-parser fix (`66b5897`):** Path-scoped `json()` / `urlencoded()` middleware registered before `app.listen()` caused NestJS 11's `ExpressAdapter.isMiddlewareApplied()` to detect `jsonParser` / `urlencodedParser` on `router.stack` and skip registering global parsers, leaving `req.body === undefined` on non-scoped routes (including `PUT /v1/admin/app-release`). Added explicit global `app.use(json())` and `app.use(urlencoded({ extended: true }))` in `backend/src/app.ts` and an HTTP regression test in `backend/test/app-release.test.ts`. Verified `npm run lint`, `npm run build`, and `npm test` (`204` passed, `104` skipped, `0` failed; `app-release.test.ts` `6/6` passed). Render API auto-deployed `dep-dcnnruc9v7es73cird0g` (`1m`, `Live`).
- **GitHub Release & Admin CMS publication:** `Reed-1.0.0.apk` (`6,225,320` bytes) is live on `Arkotthelegend/reference` Release `v1.0.0` (`https://github.com/Arkotthelegend/reference/releases/download/v1.0.0/Reed-1.0.0.apk`). Published via **Admin → Administration → App updates** (`PUT /v1/admin/app-release` → HTTP `200`, `versionCode: 1`, `versionName: "1.0.0"`, `minVersionCode: 1`, SHA-256 `d5b0a5ec3ce6289543516c146469993b989ba384e6b7f2d78925eea4aafc4155`, `version: 1`, `updatedAt: "2026-12-26T08:44:48.640Z"`).
- **Live HTTPS probes:**
  - `GET https://reed-v0z7.onrender.com/v1/app-release` → HTTP `200` (`Cache-Control: public, max-age=60`, `Access-Control-Allow-Origin: *`), `{"published":true,"versionCode":1,"versionName":"1.0.0","minVersionCode":1,...}`.
  - `GET https://reed-v0z7.onrender.com/v1/app-release/download` → HTTP `302` (`Cache-Control: no-store`), `Location: https://github.com/Arkotthelegend/reference/releases/download/v1.0.0/Reed-1.0.0.apk`.

Landing page rollout (`Arkotthelegend/reference` `b3cd3ec8`, December 26, 2026):
- Pushed `b3cd3ec8` (`b3cd3ec8f28058107e3bee1461865698016a550b`) to `Arkotthelegend/reference` `main` (`index.html`), deploying pure borderless dark Neumorphism (`#1B273B` base, `#0D1420` / `#293A56` opposing soft shadows, zero borders) to `https://reededucation.net` while scoping the three pre-existing global `box-shadow: none !important` rules to `html:not([data-reed-shell="web"])` so the Telegram Mini App is unchanged.
- Preserved both `Download Android APK` (`https://reed-v0z7.onrender.com/v1/app-release/download`) and `Open in Telegram` (`https://t.me/reededucation_bot`) in the hero, mobile dock, and How to Start step 1, with `Join Telegram Channel` in the footer.
- **Live HTTPS probes:**
  - `GET https://reededucation.net/` → HTTP `200`, `HAS_1B273B=True`, `HAS_SCOPE=True`, `APK_LINKS=3`, `TG_BOT_LINKS=3`, `TG_CH_LINKS=1`.
  - `GET https://reed-v0z7.onrender.com/v1/app-release` → HTTP `200` (`public, max-age=60`), `published: true`, `versionName: "1.0.0"`, `versionCode: 1`. *(Note: an immediate probe briefly saw HTTP `429` before recovering to `200` / `302`.)*
  - `GET https://reed-v0z7.onrender.com/v1/app-release/download` → HTTP `302` (`no-store`) → `https://github.com/Arkotthelegend/reference/releases/download/v1.0.0/Reed-1.0.0.apk`.
  - `HEAD https://github.com/Arkotthelegend/reference/releases/download/v1.0.0/Reed-1.0.0.apk` → HTTP `302` → `release-assets.githubusercontent.com` CDN.

Pending acceptance check:
- Verify a physical-device install from `reededucation.net`, sign-in, KPay/Wave submission/review, and one live OTA update drill (`1.0.0` → `1.0.1`).

## Google Play Store readiness, December 26, 2026

Windows working tree based on `f1c1d3c`. Implemented all code, packaging, and documentation blockers for a Google Play consumption-only release:

- **Account deletion:** Added `AppUser.deletedAt` and index (`20261226000000_account_deletion`), filtered soft-deleted accounts from Admin dashboard counts and user directory queries, implemented `AccountDeletion` + `DELETE /v1/me` (blocks staff accounts before Firebase deletion; deletes Firebase auth before PostgreSQL transaction; deletes `QuestionBookmark` before `BookmarkSyncState`; preserves immutable ranked/payment rows with anonymized `UserRating.displayName = 'Deleted learner'` and cleared `AppUser` identifiers), and added in-app **Account → Settings → Delete account** with confirmation checkbox and full local cache/offline pack/outbox cleanup.
- **Hosted bilingual legal pages:** Added `LegalController` serving Helmet-CSP-safe English + Myanmar HTML at `GET /legal/privacy` and `GET/POST /legal/delete-account` (no inline scripts, no `payment-web` links, IP rate limit 5 attempts per 15 minutes). Linked Privacy Policy on the Android sign-in screen and under **Account → Settings → Privacy policy**.
- **Play consumption-only support & UI:** Android sends `X-Reed-Distribution: play` on `release` builds (`beta` on `debug`/`beta`). The backend suppresses `OPEN_KPAY_PAYMENTS`, switches `payment`/`access`/`chapters` guides to neutral consumption-only replies, and filters FAQs mentioning external payment methods. Locked-chapter dialogs in `release` show **View subscriptions** instead of **Upgrade to Premium**.
- **Release signing, R8 & `.aab` CI:** Added `PRACTICE_RELEASE_*` signing config, enabled `isMinifyEnabled = true` and `isShrinkResources = true` with `android-app/app/proguard-rules.pro` (preserving Gson DTO fields, Retrofit interfaces, Room entities/DAOs, and Hilt/WorkManager workers), updated `android-app/.env.example`, and added `:app:bundleRelease` plus the `signed-release` job to `.github/workflows/ci.yml`.

Verification:
- **Backend:** `prisma generate`, `npm run build`, `npm run lint` (`tsc --noEmit`), and `npm test` passed (`19` suites passed, `7` DB-backed suites skipped; `198` tests passed, `104` skipped, `0` failed), including 8 new tests in `test/account-deletion.test.ts` and updated `deletedAt: null` expectations in `test/administration-pagination.test.ts`.
- **Android:** With `JAVA_HOME='C:\Program Files\Android\Android Studio\jbr'` and `-PPRACTICE_API_RELEASE=https://api.example.com -PPRACTICE_API_BETA=https://api.example.com`, `.\gradlew.bat :app:testDebugUnitTest :app:lintDebug :app:assembleDebug :app:assembleBeta :app:assembleRelease :app:bundleRelease` exited `0` (`BUILD SUCCESSFUL in 4m 35s`). All `55` JVM unit tests across `14` suites passed (`0` failures, `0` errors), including 3 new tests in `PlayReleaseTest.kt`. Generated `android-app/app/build/outputs/bundle/release/app-release.aab` (`10,424,913` bytes) and `android-app/app/build/outputs/mapping/release/mapping.txt` (`66,527,494` bytes); verified Gson DTO classes (`Account`, `AccountAccess`, `ChatTurn`, `CurriculumProfile`, `DeleteAccountRequest`, `DeleteAccountResponse`, `PracticeSession`) retained their class names and field names in `mapping.txt`.

Production rollout (`bbb9ee4`, December 26, 2026):
- **Supabase (`gfdyftldrsvsqchrucnx`):** Pre-flight confirmed `34` applied migrations, `0` failed, `7` `AppUser` rows, and `0` active timed exams. Applied `20261226000000_account_deletion` atomically via SQL Editor (no external `pg_dump` export taken because `pg_dump` is unavailable locally; migration is strictly additive nullable `TIMESTAMPTZ(6)` column + index). Post-migration verified `quiz."AppUser"."deletedAt"` (`timestamp with time zone`), checksum `91db10bce6aa5c374c5cb4d6720cd39a349b0c1ad35beddf0eb01ea879d76f8d`, `finished_at = 2026-12-26 04:04:52.097855+00`, `applied_steps_count = 1`, `35` applied migrations, and `7` `AppUser` rows.
- **Render API (`srv-dbtbertckfvc73ec75u0`):** Auto-deploy `dep-dcnjq6jbc2fs73fbvuo0` built commit `bbb9ee4` (`bbb9ee43ef737c8a2a74408a1fc278c151159239`) and reached `Live` in `58.8s` (dec 26, 2026 at 10:35:46 AM GMT+6:30). No `reed-admin` or Firebase Hosting rollout was needed (`admin-web/` and `payment-web/` were unchanged).
- **Live HTTPS probes:**
  - `GET /health`, `/health/live`, `/health/ready` → HTTP `200` `{"status":"ok"}`.
  - `GET /legal/privacy` → HTTP `200` (`text/html; charset=utf-8`, `Cache-Control: public, max-age=300`), bilingual English + Myanmar content, links `/legal/delete-account`, no `<script` or `payment-web`.
  - `GET /legal/delete-account` → HTTP `200` (`text/html; charset=utf-8`, `Cache-Control: no-store`), bilingual content, `<form method="POST" action="/legal/delete-account" autocomplete="off">`, no `<script`.
  - `DELETE /v1/me` (anonymous, `{"confirm":true}`) → HTTP `401`.
  - `OPTIONS /v1/support/chat` (Origin `https://reed-774b9.web.app`, requesting `Authorization, X-Reed-Distribution`) → HTTP `204`, `Access-Control-Allow-Headers` includes `X-Reed-Distribution`.
  - `GET https://reed-admin.onrender.com` and `GET https://reed-774b9.web.app` → HTTP `200`.

Signed Play bundle (`1.0.0`, versionCode `1`, built from `445d019`):
- **Upload keystore:** Generated RSA-2048 PKCS12 keystore outside the repository (`C:\Users\stephen\.reed-signing\reed-play-upload.keystore`, alias `reed-play-upload`, restricted ACL). Upload certificate SHA-1 `D5:B8:E8:9C:C1:56:A4:58:23:C3:74:67:39:AE:80:57:4F:D5:64:EA`, SHA-256 `D6:93:1E:61:4B:59:B7:DC:C1:4A:41:0F:45:D4:DD:B6:D7:45:99:CC:3F:DA:B7:A5:CF:77:D3:D5:58:F7:0E:CD`.
- **Firebase (`reed-774b9`):** Created Android app `Reed Play Release` (`1:1095033748787:android:43b01c2af651a137c65246`, package `org.reedlearning.app`) and registered both upload certificate SHAs. Downloaded `release-google-services.json` outside the repo and removed the temporary copy under `android-app/app/src/release/` after the build.
- **Bundle verification:** `:app:bundleRelease` succeeded (`BUILD SUCCESSFUL in 3m 27s`) with `APPLICATION_ID="org.reedlearning.app"`, `VERSION_CODE=1`, `VERSION_NAME="1.0.0"`, `API_URL="https://reed-v0z7.onrender.com/"`, `FIREBASE_PROJECT_ID="reed-774b9"`, `FIREBASE_TELEMETRY_AVAILABLE=true`, `KPAY_REFERENCE_SUBMISSION=false`, and Crashlytics mapping upload (`uploadCrashlyticsMappingFileRelease`). Verified signature via `jarsigner -verify` (`jar verified.`) and `keytool -printcert -jarfile`. Updated `.github/workflows/ci.yml` to use `jarsigner -verify` instead of `-strict` (which rejects self-signed Android upload certificates).
- **Archived artifacts (outside repo):** `C:\Users\stephen\.reed-signing\play-release-1.0.0\app-release.aab` (`10,439,090` bytes, SHA-256 `d239bf87da176397bf723d378155a9bc517bb05d64b1229f8d652130c557456a`), `mapping.txt`, and `release-metadata.txt`.

Remaining before Play Console production:
- Back up `reed-play-upload.keystore` and `play-release.properties` securely off-device, and optionally configure the `play-release` GitHub environment secrets/variables for future CI builds.
- Upload `app-release.aab` to Play Console (internal testing first), then register the **Play App Signing** certificate SHA-1/SHA-256 in Firebase for `org.reedlearning.app` (for **Continue with Google**).
- Complete Play Console declarations (Privacy Policy URL, Account Deletion URL, Data Safety, Target Audience for Grade 10–12 minors, store listing assets, content rating, and reviewer test credentials) and verify the signed internal-track release on a physical device.

## Beta 54 rollout, December 23, 2026

Pushed `4a372ff98fd0297057954a255f752270cd76b67a` to main. On December 23 around 12:59 Myanmar time, Render API readiness returned 200, both new anonymous admin routes returned 401 and both public sync endpoints returned 500. The deployed commit and database state were unconfirmed. Render Admin and Firebase Admin served `index-KWyoB1b0.js`. Local Firebase-mode build produced `index-BCMO7pcI.js` and passed hosting target verification. Production backup, migration and Admin releases were pending at that check. No payment deployment.

A disposable PostgreSQL 17 rehearsal with a simulated 32-entry Prisma ledger applied both additive SQL files in a transaction and rejected a repeat. The earlier local Prisma deployment tested the full migration chain. The production verification below supersedes this rehearsal.

At 13:13 Myanmar time, confirmed [Render API](https://dashboard.render.com/web/srv-dbtbertckfvc73ec75u0/deploys/dep-dclmif142hec7392b560) had auto-deployed `4a372ff` before the migrations. Production had 32 successful migrations, no failed records and no active timed sessions. The restricted PostgreSQL 17 export `quiz-before-beta54.dump` was 7,899,145 bytes, SHA-256 `977d7a7f8a8145129be28c04799c34998c74fb2bd69d79ab32ef5a67a8cd333c`. Restored it in an isolated container, verified 11 counts and user and question ID digests, then rehearsed both migrations. Prisma applied only `20261222000000_app_text` and `20261223000000_study_notes` to production. Both checksums matched, all 34 migrations succeeded, and the counts and digests stayed unchanged. The temporary connection file and restore container were removed.

By 13:15, health, readiness, liveness, /v1/app-text, /v1/app-text?version=0 and /v1/notes returned 200. Both admin endpoints returned 401 anonymously and allowed CORS preflights from both Admin origins. [Render Admin](https://dashboard.render.com/static/srv-dbtc6jgae00c73aam3jg/deploys/dep-dclmr8cs728c73fhjg30) deployed `4a372ff`. Firebase deployed only `hosting:admin`. Both served the same entry, AppTextDesk and NotesDesk JavaScript bytes as the verified local Firebase build. Signed-in Firebase Admin showed [708 text pairs](https://reed-774b9.web.app/?desk=app-text) at v0 and [198 topics](https://reed-774b9.web.app/?desk=notes) across Myanmar (58), Physics (72), Chemistry (24), Economics (7) and English (37). Checks were read-only. No production test content was published. [App text release](DEPLOYMENT.md#android-app-text) · [Notes release](DEPLOYMENT.md#subject-notes)

## Subject notes and profile themes, December 23, 2026

Windows working tree based on `e4c281f`. Applied the full migration chain to a fresh local PostgreSQL database. Local Nest checks used test identities to verify permission denial, editing a packaged Myanmar lesson, stale version conflict, draft isolation, publication and archiving. Chrome checks used an isolated Notes desk with the local controller and database. Verified card search and editing, creation of a Chemistry topic with a card and a captioned PNG, draft, preview, publication as WebP and a 390 px layout. Admin and backend builds passed. Backend tests passed 189 with 104 skipped. [Android evidence](ANDROID_UX_AUDIT.md#subject-notes-and-profile-themes-december-23-2026). No hosted data changed.

## Android app text, December 22, 2026

Windows working tree based on `e4c281f`. Admin production build, API build and type check passed. Vitest passed 187 tests with 104 skipped. All 33 migrations applied to disposable local PostgreSQL. Nest HTTP checks with simulated identity verified permission denial, 1,416 edits, 708 published keys and an unchanged version response. In Chrome, an isolated editor connected to the local controller with test identity passed draft isolation, Excel export and import, preview, publishing and concurrent write rejection. [Android evidence](ANDROID_UX_AUDIT.md#android-app-text-december-22-2026). No production changes.

## Beta 53 rollout, December 22, 2026

Released `d5dbf9d` on [Render API](https://dashboard.render.com/web/srv-dbtbertckfvc73ec75u0/deploys/dep-dckodkmk1f9s73a74u6g). GET /health, /health/live and /health/ready returned 200 ok. Anonymous requests to /v1/subjects, /v1/grammar-notes, /v1/daily-exam/today and /v1/offline/packs returned 401.

[Render Admin](https://dashboard.render.com/static/srv-dbtc6jgae00c73aam3jg/deploys/dep-dckoeetg1s2s73fdq0j0) and [Firebase Admin](https://reed-774b9.web.app) both served HTTP 200 and index-KWyoB1b0.js matching the local Firebase build byte for byte. Firebase target verification passed. Payment entry script text matched the Firebase build despite different filenames. No payment deployment or database migration.

## Notes redesign, December 22, 2026

Android 0.1.52-beta (53), Windows working tree based on `9393cd3` including the beta 52 changes. Signed `Reed-0.1.52-beta-hosted.apk` targets https://reed-v0z7.onrender.com/. The final APK is 15,943,375 bytes, SHA-256 `d0c702e2c05d379276e376e3f9ef5671b2cf0cbb83de6ab67fc8d9121f54af86`. The v2 signature matched the previous beta signer. The Infinix X678B upgraded from 52 in place and retained sign-in.

All 49 Android unit tests passed. Debug lint reported 0 errors, 65 warnings and 1 hint. Eleven [Notes screen checks](ANDROID_UX_AUDIT.md#notes-redesign-december-22-2026) passed across API 37 debug runs before the final count resource cleanup. Reinstalled the final signed code 53 on the phone and verified English dialogue line counts, a Physics search for Torque, Chapter 2 with four cards, one revealed answer and the restored query after Back. All 101 local support tests passed after the English and Myanmar guidance update. Hosted support was not redeployed. [Learner guide](ANDROID_APP.md#finding-and-reading-notes)

## Beta 52 audit follow-up, December 22, 2026

Windows working tree based on `9393cd3`, Node 24.18.0, PostgreSQL 17. Backend build and lint passed. The final Phase 1 upgrade, migration, seed and default-timeout suite passed 288 tests with the optional full-bank rehearsal skipped. Both Vite builds, four payment unit tests and all 19 Playwright checks passed. See [dependency and acceptance details](REED_AUDIT_9393cd3.md#beta-52-follow-up).

Signed hosted `Reed-0.1.51-beta-hosted.apk`, code 52, targets https://reed-v0z7.onrender.com/. SHA-256 `5160ff7b86a58833b6ab01c3c25f2122f507913d78b0e77d5dd6eb0c8f7b12c4`. APK v2 verification passed with the beta 51 certificate. Debug build, test APK and 49 unit tests passed. Debug lint reported zero errors, 74 warnings and one hint. [Infinix verification](ANDROID_UX_AUDIT.md#beta-52-audit-follow-up-december-22-2026). No service rollout or production schema changes.

## Beta 51 audit, December 22, 2026

Windows at `9393cd3`. Backend build and lint, both web builds, four payment unit tests and 49 Android debug unit tests passed. PostgreSQL 17 upgrade and integration checks passed 285 with one optional rehearsal skipped on a fresh run with extended timeouts after eight payment failures. Local Playwright passed 9 of 19. See the [audit and failure triage](REED_AUDIT_9393cd3.md) and [Android measurements](ANDROID_UX_AUDIT.md#beta-51-audit-december-22-2026). No deployment or production data changes.

## Android beta 51, December 22, 2026

Signed `Reed-0.1.50-beta-hosted.apk` (org.myanmarpractice.app.beta, code 51) targets https://reed-v0z7.onrender.com/. SHA-256 `db0f1ec28b2d64e433548121636b3a6924c184a1e03d83bbc690e7920629fb98`. The v2 signature matched the beta 50 certificate. The API 37 emulator upgraded from beta 50 and cold-launched MainActivity in 2,452 ms.

Windows working tree based on `459f63b`, including the [beta 50 changes](#android-beta-50-december-22-2026). The public API, Admin sites and database are unchanged. All 48 Android unit tests and eight [emulator checks](ANDROID_UX_AUDIT.md#android-beta-51-december-22-2026) passed.

## Android beta 50, December 22, 2026

Windows checkout based on `459f63b`. The Android learner app now uses Asia/Yangon for calendar dates and a shared AM/PM clock for both languages. Countdown durations, deadlines and reminder scheduling are unchanged. All 48 debug unit tests passed, including midnight rollover, noon, offset input and Myanmar locale coverage. Six [connected checks](ANDROID_UX_AUDIT.md#android-beta-50-december-22-2026) passed on the API 37 emulator. No server or database changes.

Signed `Reed-0.1.49-beta-hosted.apk` (org.myanmarpractice.app.beta, code 50) targets https://reed-v0z7.onrender.com/. Existing v2 signer SHA-256 `cfe2faa045282d4af4ce6be83b2e1f71da0247a05e66f4652998bae2538df5a0` verified. APK SHA-256 `90199af5e37b55373077c1ca838e357b6b272ebedaaae9ed161021b1769ae6af`. The read-only emulator updated from beta 49 in place and cold-launched MainActivity in 1,373 ms.

## Beta 49 production rollout, December 21, 2026

After the [verified backup and migration](#production-subject-order-december-21-2026), both Render services deployed commit `a4d9676c897f32abdd34e38d40d800ee877e9761` from main. The documentation successor `ae3873c` has identical application sources. Both services retained manual deployment.

- At 23:52 Myanmar time the [API](https://reed-v0z7.onrender.com/health/ready) went live as `dep-dcklvuou01pc73fg4edg`. Logs confirmed Nest startup. All three health endpoints returned 200 with status ok. Anonymous GET requests to /v1/subjects, /v1/grammar-notes, /v1/daily-exam/today and /v1/offline/packs returned 401.
- At 23:53 [Render Admin](https://reed-admin.onrender.com) went live as `dep-dckm0ss0916s73epd3i0`. The Firebase build and target verification passed. Only `hosting:admin` was released to [Firebase Admin](https://reed-774b9.web.app). The payment portal was untouched.
- Both home pages returned 200. All 23 JavaScript files per site matched local SHA-256 hashes, including `index-DmPD7-gH.js` (`93dc6a795351274cd5c6ab81d9edd61c7fce4195876fd636a3da0a6b789579a3`). Both origins passed the API CORS check. Temporary local Render credentials were removed.

Browser startup failed, so rendering and console checks remain open. No authorized staff or learner session was available for live Catalog, question editor, Grammar, payment review or [learner checks](ANDROID_UX_AUDIT.md#beta-49-production-rollout-december-21-2026).

## Production subject order, December 21, 2026

At 23:37 Myanmar time, the Windows checkout of `a4d9676c897f32abdd34e38d40d800ee877e9761` applied `20261221000000_subject_order` to production using Prisma. The migration was the sole pending migration. Before deployment, the check found zero active timed exams and zero Daily Exam entries in progress. Prisma then reported 32 applied, no failed migrations and an up-to-date schema. The applied SQL checksum matched the checkout. All three grades had the intended subject ordering, with Myanmar 10, English 20, Mathematics 30, Chemistry 40, Physics 50 and both electives 60.

PostgreSQL 17 exported the `quiz` schema in custom format to the restricted local backup folder. Archive `quiz-before-subject-order.dump`, 7,884,083 bytes, SHA-256 `1d2a6f0b8fc5cdc7ca49cbc71b20d70cc577fb6cd06d5a42f38037488b87fab9`. The table of contents, disposable restore, 31 prior migrations, sampled row digests and 11 table counts matched. The migration rehearsal and isolated API readiness check passed. The disposable containers and temporary database settings were removed.

Production counts before and after matched for 21 subjects, 30,040 questions, 7 users, 9 payment submissions, 7 entitlements, 86 Grammar topics, 2,527 Grammar items, 18 practice sessions, 18 answers, 0 competition entries and 6 support tickets. No Grammar reseeding, payment changes or live scored attempts.

Before the rollout, Render access was pending. The existing API returned 429 on the first post-migration probes. On retry, /health, /health/live and /health/ready returned 200 with status ok. Anonymous requests to /v1/subjects, /v1/grammar-notes, /v1/daily-exam/today and /v1/offline/packs returned 401. These results cover the existing deployment only. The last recorded API deployment was dep-dch68m8u01pc7385gug0 (ffa24a9) and Admin was dep-dcgetimgekts73epaptg (466a6cd). Both Admin hosts returned 200 and served `index-DDex7qU4.js`. The verified local Firebase Admin build produced `index-DmPD7-gH.js`. The payment portal was untouched. The subsequent rollout followed the [release sequence](DEPLOYMENT.md).

## Hosted beta 49, December 21, 2026

The Firebase-mode Admin build and hosting target verification passed on Windows. Both Admin hosts returned HTTP 200. Before rollout the hosted API readiness and Grammar endpoints returned HTTP 429. The readiness response reported `x-render-routing: hibernate-rate-limited`. Production Supabase and Render connections were unavailable. The migration, API, Render Admin and Firebase Admin updates remain pending. At 17:46 Myanmar time both health probes returned 200 and signed-out Grammar and subjects requests returned 401 on the existing service. Release commit [ef6baa0](https://github.com/AungPhyoeNaing/reed/commit/ef6baa07803d1a81eb084d13da3130c978364b4b) was pushed with Render skipped. Apply the [deployment sequence](DEPLOYMENT.md) before distributing beta 49.

The Grammar exporter reproduced the server catalog and public Android asset in an isolated directory from source commit `7f63e7c`. Both matched the release files. [Signed build details](ANDROID_UX_AUDIT.md#hosted-beta-49-december-21-2026).

## Client practice audit, December 21, 2026

Windows working tree based on `0938ffc`. The API and admin production builds and TypeScript checks passed. A disposable PostgreSQL 17 instance upgraded the populated Phase 1 fixture through all 32 migrations, including `20261221000000_subject_order`. The final backend run passed 285 tests. The optional full-bank rehearsal was skipped. The fresh run used `RUN_DB_TESTS=1`, `RUN_UPGRADE_TEST=1` and Vitest timeouts of 30 seconds per test and 60 seconds per hook after a payment case exceeded five seconds during parallel build activity.

Coverage included subject order validation, both chapter exclusions with retained past papers, typed answer grading, daily correct counts, Free and full Premium Grammar responses, offline access and payment regressions. A legacy subject without grade metadata initially lost offline access. The corrected filter passed the regression test. A separate local Grammar seed loaded 86 topics and 2,527 unique items, skipping 21 duplicates.

[Android results](ANDROID_UX_AUDIT.md#client-practice-audit-december-21-2026) · [Release sequence](DEPLOYMENT.md). No production changes. Confirm real notification delivery, CMS ordering with staff credentials and signed-in device behavior before rollout. Admin broadcasts and subscription emails remain outside this change.

## Compact home beta 48, December 18, 2026

On Windows, the working tree based on fc9103c passed :app:assembleBeta including vital lint. The hosted API returned ok on /health/ready on retry. No backend deployment was made. The APK upgraded beta 47 on the Medium Phone API 37 emulator and launched successfully. [APK verification](ANDROID_UX_AUDIT.md#compact-home-beta-48-december-18-2026)

## Compact home, December 17, 2026

On Windows with the working tree based on fc9103c, Android 0.1.0 debug passed 43 unit tests and 10 targeted connected tests on Medium Phone API 37. A separate instrumentation run passed the narrow header case and repeated the Today theme test with previews enabled. The English and Myanmar support guide suite passed 101 tests. The 62 PostgreSQL chat cases were skipped without a test database. No hosted deployment or physical device run. [Android audit](ANDROID_UX_AUDIT.md#compact-home-december-17-2026)

## Exam submission, December 16, 2026

[Render deployment](https://dashboard.render.com/web/srv-dbtbertckfvc73ec75u0/deploys/dep-dch68m8u01pc7385gug0) went live at 16:44 Myanmar time from [ffa24a9](https://github.com/AungPhyoeNaing/reed/commit/ffa24a97b67fc60537f9a7954b254928049f0f0f). Prisma reported 31 applied migrations on Supabase. Checksums matched for `20261216000000_subscription_labels` and `20261216010000_daily_exam_public_bank`. Verified the corrected bank and paper position checks and zero remaining old FAQ labels. No exams were in progress immediately before migration. The temporary database restore and temporary connection file were removed after verification.

The hosted API returned HTTP 200 and `status=ok` on `/health`, `/health/live` and `/health/ready`. Anonymous requests to `/v1/subjects`, `/v1/daily-exam/today` and `/v1/offline/packs` returned 401. The Admin and payment web sources were unchanged. No live scored submission was created. Backend TypeScript checks and production compilation passed. [Signed beta verification](ANDROID_UX_AUDIT.md#exam-submission-december-16-2026).

Windows working tree based on `4f125a5`. The Android queue coalesces edits per question and preserves the last selection across refreshes. Submit waits for saves and retries failed choices. An optional API precondition verifies submitted choices against persisted selections under the existing lock. On a mismatch the client refreshes, retries differences and submits once more. Server expiry and bodyless clients retain existing semantics. [API](API.md) · [Android evidence](ANDROID_UX_AUDIT.md#exam-submission-december-16-2026)

On disposable PostgreSQL 17, the first full integration run exposed a mismatch between public Daily Exam generation and the ranked-only entry trigger. Migration `20261216010000_daily_exam_public_bank` aligns the bank while checking the exact frozen question and position. Prerelease tests passed 283 cases, including Daily Exam concurrency, ranked submission and the legacy upgrade fixture, with the optional full-bank rehearsal skipped. The chapter test now tolerates a curriculum slot already seeded by the Daily Exam suite. Stale Help and payment expectations were updated to the current navigation.

The 16:35 Myanmar time quiz export restored locally with 29 applied migrations. Both pending migrations succeeded on the restored copy. Six stock FAQ answers referenced the old label before migration, zero afterwards. Five historical checksums differed only by line endings. The historical GitHub import checksum differed independently, but columns, constraints and indexes matched the clean migration database. No applied migration was rewritten.

## Staff messages, December 15, 2026

[Render production](https://dashboard.render.com/web/srv-dbtbertckfvc73ec75u0/deploys/dep-dcggijkipgvc73fi5ghg) went live on [44ba2ff](https://github.com/AungPhyoeNaing/reed/commit/44ba2ff16f60a5192b53a63611ebb19976e5707d). GET requests to `/health`, `/health/live` and `/health/ready` returned 200. Unauthenticated requests to `/v1/support/tickets` and `/v1/support/conversations` returned 401. Only the API guidance needed deployment. No database or Admin changes were required.

Windows backend TypeScript checks passed. The full single-worker Vitest run passed 179 tests and skipped 103. Android debug lint and signed beta assembly passed. [Reed 0.1.45-beta (46)](../android-app/app/build/outputs/apk/beta/Reed-0.1.45-beta-hosted.apk) · 15,709,391 bytes · SHA-256 `4C13DDC20F184E5F483469383514E59ACD84379706A34DD2684CF497F7D0DCC1`.

The Android working tree based on `3a9ca4c` shares the Help request form and ticket history with Support chat. Opening the staff panel online fetches the latest tickets. English and Myanmar support answers describe both routes. The existing ticket API and permissions are unchanged. On Windows, 99 backend tests in `support-local.test.ts` and 36 Android debug unit tests passed. [Android checks](ANDROID_UX_AUDIT.md#staff-replies-december-15-2026)

## Premium and wallets, December 15, 2026

Released [466a6cd](https://github.com/AungPhyoeNaing/reed/commit/466a6cdb21961857078704fd1733db5484ca47af) from Windows. The full local backend rerun with one worker passed 179 tests with 103 skipped after a question-bank fixture timed out during concurrent builds. Android debug lint and beta assembly passed.

* [Render API deployment](https://dashboard.render.com/web/srv-dbtbertckfvc73ec75u0/deploys/dep-dcgesncipgvc73fcvdgg) succeeded. All three health endpoints returned 200. Unauthenticated payment options, Admin recipient list and subjects returned 401.
* [Render Admin deployment](https://dashboard.render.com/static/srv-dbtc6jgae00c73aam3jg/deploys/dep-dcgetimgekts73epaptg) and Firebase `hosting:admin` succeeded. [Render](https://reed-admin.onrender.com) and [Firebase](https://reed-774b9.web.app) returned 200 and served `PaymentDesk-DgfG_eEq.js` with Wave and provider selection. No database migration, recipient change or payment portal release.
* [Signed private beta APK](../android-app/app/build/outputs/apk/beta/Reed-0.1.44-beta-hosted.apk) · 15,708,655 bytes · SHA-256 `87E43DBFD8A42E7A4268ED0772A6F841DE3DE0F951D37E930C7D07417561BFEA`.

Backend and Admin TypeScript checks passed. Vitest passed 101 payment and local support tests across three files, with 12 database tests skipped. The Android emulator passed 13 payment and navigation tests.

The Android debug build passed 36 unit tests, including partial days, expiry and unlimited plans. The wallet test uses simulated database records and signed quotes for both providers. PostgreSQL integration and actual transfer review remain unverified. [Android checks](ANDROID_UX_AUDIT.md#premium-and-competitions-december-15-2026) · [Rollout order](DEPLOYMENT.md#android-kpay-and-support-chat-rollout)

## Practice fixes, December 15, 2026

Windows, debug working tree based on `3a8f732` · `gradlew.bat :app:testDebugUnitTest` passed all 35 tests, including numeric ordering with missing chapters and safe screen keys for empty locked sessions and results.

Android now sorts numbered chapters online and offline. Resuming a fully locked session no longer requires reading a question to build the access screen. [Device checks](ANDROID_UX_AUDIT.md#practice-regression-checks-december-15-2026) remain pending.

## Notes menu layout fix and 3D subject icons, December 14, 2026

- **UI fix (`GrammarScreens.kt`, `drawable-nodpi/reed_3d_note_*.webp`).** Replaced the non-wrapping `Row` in `NoteSubjectCard` with `FlowRow` (`itemVerticalAlignment = Alignment.CenterVertically`) so long titles such as **English Dialogues & Q&A** (`အင်္ဂလိပ်စာ ဖတ်စာနှင့် စကားပြော`) wrap cleanly without squishing the `Offline · Free` badge. Generated six cohesive gold-and-charcoal transparent 3D WebP icons (`reed_3d_note_grammar.webp`, `reed_3d_note_myanmar.webp`, `reed_3d_note_english.webp`, `reed_3d_note_physics.webp`, `reed_3d_note_chemistry.webp`, `reed_3d_note_economics.webp`) matching Reed's existing 3D icon set.
- **Verification & signed Beta (`0.1.43-beta`, `versionCode 44`).** `:app:testDebugUnitTest` (`33/33`), `:app:lintDebug`, and `7/7` `GrammarScreensTest` tests on `emulator-5588` passed (including `notesMenuKeepsLongTitlesAndOfflineTagsReadableAtNarrowWidth` in English and Myanmar at `320.dp` width / `1.3f` font scale). Built signed hosted Private Beta [Reed-0.1.43-beta-hosted.apk](../android-app/app/build/outputs/apk/beta/Reed-0.1.43-beta-hosted.apk) (`org.myanmarpractice.app.beta`, `API_URL = https://reed-v0z7.onrender.com/`, `KPAY_REFERENCE_SUBMISSION = true`, `15,707,391` bytes, APK SHA-256 `6DEE117C6DDCB00791D15AC3D50B8DAE628587AF01D4FA4528A403D81A41CDD7`), verified via `apksigner` v2 (`CN=Reed Private Beta, O=Reed`, cert SHA-256 `cfe2faa045282d4af4ce6be83b2e1f71da0247a05e66f4652998bae2538df5a0`).

## Production rollout, December 13, 2026 (`38cf493`)

- **Release commit (`38cf49344ac0d3541dcf6c5b8154f11eb224fc2d`).** Committed and pushed chapter practice filters, Grade 12 old questions, offline KaTeX formula rendering, Myanmar notes, and subject notes (`78` files) to `origin/main` (leaving unrelated local `Reed-Gemini-Neon-Prompt.txt` unstaged). Zero database migrations or `admin-web` changes were included, so Supabase schema and Admin CMS hosting stayed unchanged.
- **Render API deploy (`srv-dbtbertckfvc73ec75u0`).** Manual deploy [dep-dcfd158m7kps73e0fc5g](https://dashboard.render.com/web/srv-dbtbertckfvc73ec75u0/deploys/dep-dcfd158m7kps73e0fc5g) reached **Live** (`Deploy succeeded`, `1m 5s`). Live HTTPS probes passed: `/health`, `/health/live`, and `/health/ready` returned HTTP `200` (`{"status":"ok"}`); unauthenticated `GET /v1/subjects`, `GET /v1/questions/available-count?subjectId=00000000-0000-0000-0000-000000000000&bank=PAST&quizType=SINGLE_CHOICE`, and `GET /v1/subjects/00000000-0000-0000-0000-000000000000/topics?bank=PAST` returned HTTP `401`.
- **Android CI & signed Beta (`0.1.42-beta`, `versionCode 43`).** Built and signed hosted Private Beta [Reed-0.1.42-beta-hosted.apk](../android-app/app/build/outputs/apk/beta/Reed-0.1.42-beta-hosted.apk) locally from `38cf493` (`org.myanmarpractice.app.beta`, `API_URL = https://reed-v0z7.onrender.com/`, `KPAY_REFERENCE_SUBMISSION = true`, Firebase project/key & Google Web Client ID configured, `15,604,877` bytes, APK SHA-256 `7933EFC858E5DF0B293397E7A9E68D0737D5319C9791CC68F5E9F8E43BE51D2E`). `apksigner verify --verbose --print-certs` passed (APK Signature Scheme v2, `CN=Reed Private Beta, O=Reed`, cert SHA-256 `cfe2faa045282d4af4ce6be83b2e1f71da0247a05e66f4652998bae2538df5a0`). `Platform CI` push run [#83](https://github.com/AungPhyoeNaing/reed/actions/runs/49138188823) and manually dispatched `signed_beta` run [#84](https://github.com/AungPhyoeNaing/reed/actions/runs/49138534300) were also triggered on `main`; local hosted debug [Reed-0.1.42-debug-hosted.apk](../android-app/app/build/outputs/apk/debug/Reed-0.1.42-debug-hosted.apk) (`SHA-256 D9A5103CCFFFF7FCDE4115BFCC56AC8D7FAEAAB61470E97E48A4A6B6C2414E4D`) also remains available (physical device `1026925398002773` was disconnected during rollout).

## Subject notes, December 13, 2026

Windows working tree based on `3d3de66`. Exported all remaining non-MCQ subject study material from the [pinned reference checkout](https://github.com/Arkotthelegend/reference/tree/7f63e7cd51cbf7ff6e982938bee3b011ed55ccf6) via [export-subject-notes.mjs](../scripts/export-subject-notes.mjs) into `android-app/app/src/main/assets/subject_notes.json` (SHA-256 `9903C5FD0DC5BC5B6E3C02473A0423D737C0F15753313165E07E046EF2634748`, deterministic across repeated runs):

- **Catalog & reconciliation (`140` topics: `1,113` flashcards/Q&A + `21` dialogue reading units).** Physics G10 (11 ch: 62 defs, 78 formulas), G11 (12 ch: 61 defs, 118 formulas), G12 (13 ch: 204 defs, 89 formulas); Chemistry G10 (8 ch: 47 defs), G11 (8 ch: 60 defs — reconciled accidental Ch 1 Hydrocarbons duplicate with `G11_chem_Chapter_1_Key_Terms.json` Gas Laws glossary), G12 (8 ch: 124 defs); Economics G12 (7 ch, omitting absent Ch 6: 116 Myanmar definitions); English Dialogues G10 (6), G11 (7), G12 (8) and Grade 12 Q&A (16 units/poems, 154 cards). Fixed control-character JSON escape typos, delimited bare Physics formulas, and validated all `301` LaTeX expressions against bundled KaTeX + `mhchem` with `0` errors.
- **Android UI & KaTeX support (`SubjectNotes.kt`, `GrammarScreens.kt`, `PracticeViewModel.kt`, `MainActivity.kt`, `LearningScreens.kt`).** Added subject cards in `NotesMenu`, `Screen.SubjectNotes` with Grade/Section chips (auto-selecting profile grade when available without mutating profile), direct reading layout for dialogue-only topics, and `QuestionText` KaTeX rendering in `GrammarSentenceCard` when formulas are present.
- **Verification & updated hosted build (`0.1.42`, `versionCode 43`).** Backend `npm run lint` and `123/123` non-DB tests passed (`98/98` in `support-local.test.ts` including new `subjectNotes` guide). Android `:app:assembleDebug :app:testDebugUnitTest :app:assembleDebugAndroidTest :app:lintDebug` passed (`33/33` JVM unit tests across 9 suites, including `7/7` in `GrammarNotesTest`). Targeted `:app:connectedDebugAndroidTest` on `emulator-5588` passed `15/15` tests (`6/6` `GrammarScreensTest` including `subjectNotesSupportGradeSwitchingKaTeXFormulasEconomicsAndDialogues`, `2/2` `LearningScreensTest`, `1/1` `OfflineRoomTest`, `6/6` `HomeNavigationTest`). Rebuilt hosted debug [Reed-0.1.42-debug-hosted.apk](../android-app/app/build/outputs/apk/debug/Reed-0.1.42-debug-hosted.apk) (SHA-256 `D9A5103CCFFFF7FCDE4115BFCC56AC8D7FAEAAB61470E97E48A4A6B6C2414E4D`, `API_URL = https://reed-v0z7.onrender.com/`) and verified `:app:assembleBeta` (`0.1.42-beta (43)` unsigned, `15,588,493` bytes, `lintVitalBeta` clean).

## Android LaTeX formula rendering, December 13, 2026

Windows working tree based on `3d3de66`. Finished and hardened offline KaTeX 0.16.47 typesetting across practice, timed exams, Daily Exam, ranked sittings, result review, bookmarks, wrong-answer review, offline packs, and reports (`QuestionText.kt`, `katex/render.js`, `PracticeApplication.kt`, `LearningScreens.kt`, `OfflineScreens.kt`, `MainActivity.kt`):

- **Renderer hardening & performance.** Converted `FormulaView` / `render.js` to a pre-loaded KaTeX shell (`window.renderFormula`, `window.clearFormula`) managed by a bounded `FormulaViewPool` (max 10 views, `MutableContextWrapper` rebind/release, and `onTrimMemory`/`onLowMemory` clearing in `PracticeApplication`). Formula height shrinks and expands via `<main>` measurement delivered over `WebChromeClient.onReceivedTitle` with zero `@JavascriptInterface` bridge, width-guarded resize fitting, `_{2,}` answer-blank rendering (`\underline{\phantom{000}}`), strict CSP (`default-src 'none'`), and `blockNetworkLoads = true`. Virtualized `CollectionScreen` (`Bookmarks`/`Review`), `OfflineCollection` (`OfflineBookmarks`/`OfflineReview`), and `MyReportsScreen` (`Reports`) with `ScreenLazyColumn`.
- **Android verification.** `:app:assembleDebug :app:testDebugUnitTest :app:assembleDebugAndroidTest :app:lintDebug` passed (`32/32` JVM unit tests across 9 suites, including 4 tests in `QuestionTextTest`). Targeted `:app:connectedDebugAndroidTest` on read-only `emulator-5588` (`Medium_Phone_API_37.0`) passed `14/14` tests (`LearningScreensTest#offlineMathPhysicsAndChemistryRenderAndAllowAnswerTaps`, `LearningScreensTest#formulaRendererHandlesMatricesMyanmarDisplayMathLongEquationsThemeFallbackAndReuse`, `OfflineRoomTest#chapterOnePracticeHasNoOfflineQuotaAndLegacyPacksAreLocked`, `5/5` `GrammarScreensTest`, and `6/6` `HomeNavigationTest`).
- **Backend verification.** `npm run lint` (`tsc --noEmit`) exited `0` and Vitest passed `121/121` non-DB tests across 7 suites (`chapter-practice`, `contracts`, `support-local`, `github-question-source`, `github-question-import` [6 skipped without `RUN_DB_TESTS=1`], `daily-exam-rules`, `administration-pagination`; `1` DB-gated case in `chapter-practice.test.ts` skipped). Production Supabase was not touched.
- **Hosted Android build (`0.1.42`, `versionCode 43`).** Built hosted debug APK with `-PPRACTICE_API_DEBUG=https://reed-v0z7.onrender.com -PPRACTICE_VERSION_CODE=43 -PPRACTICE_VERSION_NAME=0.1.42` (`32/32` JVM unit tests passed), verified `BuildConfig` (`API_URL = https://reed-v0z7.onrender.com/`, Firebase project/key and Google Web Client ID configured), and copied output to `android-app/app/build/outputs/apk/debug/Reed-0.1.42-debug-hosted.apk` (SHA-256 `B8573DD97C7C6A7FE80CE70A9ED45AC69AEF3B89E9995D672517EFB5554A635A`). Verified `:app:assembleBeta` (`0.1.42-beta`, `versionCode 43`, `lintVitalBeta` clean) producing `app-beta-unsigned.apk` (`15,500,462` bytes). [Android UX audit](ANDROID_UX_AUDIT.md#latex-formula-rendering-december-13-2026) · [Build guide](ANDROID_BUILD.md)
- **Next rollout gates.** Deploy the updated backend API to Render before distributing the Android update (required for new practice filters), then build signed beta and verify on a physical Android device.

## Myanmar notes, December 13, 2026

Windows working tree based on `3d3de66`. The [source checkout](https://github.com/Arkotthelegend/reference/tree/7f63e7cd51cbf7ff6e982938bee3b011ed55ccf6) assigns Grade 10 and 11 their own folders and Grade 12 the root files. The exporter follows `grades.js` and the Grade 12 restriction for figures of speech in `index.html`. The 55 glossary files contain 1,063 rows, including a duplicate Grade 11 poetry file (12 rows) and a second copy of ရေသည် (157 rows). The three Grade 11 true/false filenames with 46 glossary entries also duplicate canonical cards. The result contains 894 vocabulary cards and 157 figures of speech across 58 lessons. The Grade 11 prose lesson အလုပ် has only quiz files. The poetry and drama sets for မဲဇာတောင်ခြေ contain 29 and 49 cards respectively and remain separate.

The [export](OFFLINE_SYNC.md#bundled-myanmar-notes) reproduced the same asset hash twice. Backend TypeScript lint, 96 local support tests and 28 Android unit tests passed. Debug app and instrumentation APK assembly succeeded. [Android verification](ANDROID_UX_AUDIT.md#myanmar-notes-december-13-2026). No production data or remote repository changes.

## Chapter practice, December 13, 2026

Windows working tree based on `3d3de66`. Compared the existing published question snapshot with the migration classification for [the reference source](https://github.com/Arkotthelegend/reference/tree/7f63e7cd51cbf7ff6e982938bee3b011ed55ccf6/quizzes). Of 30,039 published questions, 2,481 carried `past-question` across Grade 12 Physics (527), Chemistry (429), Myanmar (391), Biology (382), Economics (289), English (282) and Mathematics (181). This reuses those publications without a new import. Typed answers are deferred.

- Local PostgreSQL 17.12 with all 29 migrations applied to a disposable database. TypeScript lint and 121 tests passed across chapter practice, learning, contracts, local support, GitHub source and import suites. Tested bank selection, locked topics, ranked exclusion, per-type labels, exact subsection counts and draws, older unfiltered sessions and imported offline payloads. The initial schema-only fixture lacked the offline signing key. Repeating with full migrations and a curriculum-valid test subject passed.
- [Android verification](ANDROID_UX_AUDIT.md#chapter-practice-december-13-2026) passed locally. No production writes, deployment or physical phone installation. Verify hosted Grade 12 profiles for both combinations and pack refresh after deploying the [API changes](API.md#chapter-practice-filters).

## December 13, 2026 Accounts & Audit numbered pagination

Added numbered pagination, page size selection (`10` / `20` / `50`), total counts, smart ellipsis page buttons, jump-to-page, URL state persistence, and Audit Log text search for **Accounts** (`GET /v1/admin/users`) and **Audit Log** (`GET /v1/admin/audit-logs`) on the Windows working tree based on `2cabe56`:

- **Backend (`backend/src/controllers.ts`, `backend/src/administration.ts`).** Extended `userDirectoryQuery` and `auditQuery` with validated `page` (`1..10000`) and `pageSize` (`5..100`) plus `q` search on `/v1/admin/audit-logs` (`action`, `entity`, `entityId`, actor name/email). `Administration.users()` and `Administration.history()` now return `{ items, next, total, page, pageSize, totalPages }` while preserving legacy `after` cursor mode when `page` is omitted.
- **Admin CMS (`admin-web/src/PaginationBar.tsx`, `WorkflowPanels.tsx`, `api.ts`, `i18n.tsx`, `main.tsx`, `styles.css`).** Replaced the append-only Load More lists in `People` (`Accounts`) and `AuditLog` with `useNumberedPage` + reusable `PaginationBar` (`Showing {from}–{to} of {total}`, per-page selector, First/Previous/numbered/Next/Last buttons, jump-to-page for `> 5` pages, refresh action, smooth top scroll, and URL query sync across `page`, `pageSize`, `q`, `admins`, and `entity`), plus Audit Log text search and expanded entity categories.
- **Verification.** Backend `npm run lint` (`tsc --noEmit`), `npm run build` (`prisma generate && tsc -p tsconfig.build.json`), and `npm test -- test/administration-pagination.test.ts test/daily-exam-rules.test.ts test/support-local.test.ts` (`3/3` files, `102/102` tests) passed. Admin CMS `npm run build` (`tsc --noEmit && vite build`) and `npm run build -- --mode firebase` both exited `0`.
- **Production rollout (`2426f32`, `2426f327e54176e53fca7fc5ade28281b1fe98c4`).** Render API (`dep-dcfaluegekts73af7900` on `srv-dbtbertckfvc73ec75u0`, `1m 1s`) and Render Admin (`dep-dcfam47f3r2c738936t0` on `srv-dbtc6jgae00c73aam3jg`, `24.4s`) reached **Live**, and `firebase.cmd deploy --only hosting:admin --project reed-774b9` completed. Live probes passed: `/health`, `/health/live`, and `/health/ready` returned HTTP `200` (`{"status":"ok"}`); unauthenticated `GET /v1/admin/users?page=1&pageSize=20` and `GET /v1/admin/audit-logs?page=1&pageSize=20` returned HTTP `401`; both `https://reed-admin.onrender.com` and `https://reed-774b9.web.app` returned HTTP `200` and served matching `index-BuzOoxuX.js` bundles (`HTTP 200`). [Render API deploy](https://dashboard.render.com/web/srv-dbtbertckfvc73ec75u0/deploys/dep-dcfaluegekts73af7900) · [Render Admin deploy](https://dashboard.render.com/static/srv-dbtc6jgae00c73aam3jg/deploys/dep-dcfam47f3r2c738936t0) · [Firebase Admin Hosting](https://reed-774b9.web.app/)

## December 13, 2026 Daily Exam public MCQ selection and Beta install

Updated the Daily Exam generator (`backend/src/daily-exam-generator.ts`) and integration specs (`backend/test/daily-exam-integration.test.ts`) on the Windows working tree based on `e84f00c`, and installed signed hosted Beta `0.1.41-beta` (`versionCode: 42`) on the physical device:

- **Daily Exam question pool (`backend/src/daily-exam-generator.ts`).** Switched `eligibleByGrade()` from `q."rankedOnly" = true` to `q."rankedOnly" = false` so Daily Exam selects random least-recently-used `SINGLE_CHOICE` MCQs from each grade and subject's published question bank (using `JOIN LATERAL` on `QuestionOption` without redundant `DISTINCT ON`), while keeping the protected `rankedOnly = true` bank reserved for Special / Scheduled Ranked Competitions. Added `eligibleCountsByGrade()` so `checkReadiness()` evaluates all 21 Grade × Subject slots in one grouped SQL query, and updated insufficiency warnings to say `eligible MCQ`.
- **Verification & physical device install.** Backend `npm run lint` (`tsc --noEmit`), `npm run build` (`prisma generate && tsc -p tsconfig.build.json`), and `npm test -- test/daily-exam-rules.test.ts test/support-local.test.ts` (`2/2` files, `98/98` tests) passed on Windows (`daily-exam-integration.test.ts` requires `RUN_DB_TESTS=1` against PostgreSQL and was updated without live DB execution in this run). Installed `android-app/app/build/outputs/apk/beta/Reed-0.1.41-beta-hosted.apk` (`org.myanmarpractice.app.beta`, `versionName=0.1.41-beta`, `versionCode=42`, SHA-256 `33fd46455d3c053da18c4eee556c9e7fbc7b858cceaa973e15a16ec4c35af3f7`) onto connected physical `Infinix_X678B` (`adb install -r` succeeded; `dumpsys package` verified `versionCode=42` / `versionName=0.1.41-beta`).
- **Hosted Render API deploy (`198b3a2`, `198b3a2e7805478d6395f20480df717194b20778`).** Manual deploy `dep-dcfa5jutlv9c73ct69f0` on `srv-dbtbertckfvc73ec75u0` reached **Live** (`Deploy succeeded`, Duration `1m 1s`). Verified live probes: `/health`, `/health/live`, and `/health/ready` each returned HTTP `200` (`{"status":"ok"}`), and unauthenticated `GET /v1/daily-exam/today` returned HTTP `401`. [Render API deploy](https://dashboard.render.com/web/srv-dbtbertckfvc73ec75u0/deploys/dep-dcfa5jutlv9c73ct69f0)

## December 13, 2026 Grammar Notes production rollout

Release `3ae61a1` (`3ae61a1ba98a28d6bdffdeb10b836cfe9e770775`) went live across Supabase, Render API, Render Admin, and Firebase Admin Hosting:

- **Supabase (`gfdyftldrsvsqchrucnx`, schema `quiz`).** Applied `20261212000000_grammar_notes` (checksum `b31bf03f3e75f307a39f6890641db156d424ed3c9e67e9ff64411a4118d42eb6`) and recorded it in `quiz."_prisma_migrations"`. Seeded all **86** published Grammar topics (`55` `STANDARD`, `31` `PAST_EXAM`) and **2,527** unique `(prompt, answer)` items (`21` exact within-topic duplicates skipped out of `2,548` raw items; verified locally against `grammar_notes.json` and in Supabase SQL Editor with `topics = 86`, `items = 2527`, `migration_logged = 1`).
- **Render API (`srv-dbtbertckfvc73ec75u0`).** Manual deploy of `3ae61a1` reached Live. `/health`, `/health/live`, and `/health/ready` each returned HTTP `200` (`{"status":"ok"}`). Unsigned `GET /v1/grammar-notes` and `GET /v1/admin/grammar-notes/topics` returned HTTP `401`. CORS `OPTIONS` preflights for `/v1/admin/grammar-notes/topics` returned HTTP `204` with matching `Access-Control-Allow-Origin` for both `https://reed-774b9.web.app` and `https://reed-admin.onrender.com`. [Render API deploy](https://dashboard.render.com/web/srv-dbtbertckfvc73ec75u0/deploys/dep-dceolm0473hc738lpp50)
- **Admin hosts.** Render Admin reached Live on `3ae61a1` and `firebase.cmd deploy --only hosting:admin --project reed-774b9` completed. Both `https://reed-admin.onrender.com` and `https://reed-774b9.web.app` returned HTTP `200`, `X-Content-Type-Options: nosniff`, and served identical entry `index-WaG7nEud.js` and lazy `GrammarDesk-DyhEz7TE.js` (HTTP `200`). [Render Admin deploy](https://dashboard.render.com/static/srv-dbtc6jgae00c73aam3jg/deploys/dep-dceomuss728c738tvbgg) · [Firebase Admin Hosting](https://reed-774b9.web.app/)

## December 12, 2026 Admin Grammar Notes CMS and live sync

Added full **Admin CMS** management and live Android synchronization for **Notes → Grammar** on the Windows working tree based on `c25fdf9`:

- **Database & seed (`backend/prisma/schema.prisma`, `20261212000000_grammar_notes`, `seed-grammar-notes.ts`).** Added standalone `GrammarTopic` and `GrammarItem` tables (plus `GrammarGroup` and `GrammarTopicStatus` enums) and an idempotent `npm run db:seed-grammar-notes` script to seed the 86 bundled topics and 2,548 items.
- **API (`grammar-contracts.ts`, `grammar-notes.ts`, `grammar-controller.ts`, `app.ts`).** Added authenticated learner sync `GET /v1/grammar-notes` (`PUBLISHED` topics) and permission-guarded Admin endpoints under `/v1/admin/grammar-notes` (`question.read` / `question.create`) for topic CRUD, ordered note block updates, sentence CRUD, and bulk JSON import with duplicate skipping and `AdminAuditLog` recording.
- **Admin Dashboard (`admin-web/src/GrammarDesk.tsx`, `main.tsx`, `i18n.tsx`).** Added **Content → Grammar notes** (`Grammar မှတ်စုများ`) with group/status/search filters, topic creation/editing/deletion, ordered `heading`/`paragraph`/`example`/`bullet` block editor with bold preview, single sentence CRUD, and JSON file/paste bulk import.
- **Android sync (`Network.kt`, `PracticeRepository.kt`, `GrammarNotes.kt`, `GrammarScreens.kt`, `PracticeViewModel.kt`, `MainActivity.kt`).** Added non-blocking `GET /v1/grammar-notes` sync with atomic local caching (`grammar_notes_cache.json`), keeping the bundled `assets/grammar_notes.json` catalog intact whenever offline or when the backend returns empty `topics`.
- **Verification.** Backend `npx prisma generate`, `npm run lint` (`tsc --noEmit`), `npm run build`, and `vitest run test/grammar-notes.test.ts test/support-local.test.ts` (`2/2` files, `97/97` tests) passed. Admin `npm run build` (`tsc --noEmit && vite build`) succeeded. Android `.\gradlew.bat :app:testDebugUnitTest :app:lintDebug :app:assembleDebug :app:assembleDebugAndroidTest` succeeded (`25/25` JVM unit tests across 8 suites including `GrammarNotesTest`, clean `lintDebug`, and debug + androidTest APKs built). Live database migration apply (`db:migrate`), `db:seed-grammar-notes`, and emulator `connectedDebugAndroidTest` remain pending against a live PostgreSQL instance and Android device/emulator.

## December 12, 2026 Notes tab and offline Grammar notes

Added a **Notes** (`မှတ်စု`) Home tab and an offline, free-for-all **Grammar** notes flow on the Windows working tree based on `c25fdf9` from the pinned `Arkotthelegend/reference` checkout (`7f63e7cd51cbf7ff6e982938bee3b011ed55ccf6`):

- **Source export (`scripts/export-grammar-notes.mjs` → `android-app/app/src/main/assets/grammar_notes.json`).** Exported **86** grammar categories and **2,548** self-check items: **55** `standard` topics (`EN_GRAMMAR_TOPICS`, `53` structured `noteBlocks` from `notes/grammar_*.json` including recovered `grammar_inversion_full_verb.json`, `2,316` rewrite items) and **31** `past_exam` topics (`oldENGrammarTopics`, `232` items).
- **Android UI (`HomeNavigation.kt`, `GrammarNotes.kt`, `GrammarScreens.kt`, `PracticeViewModel.kt`, `MainActivity.kt`).** Added `HomeTab.Notes` between **Study** and **Account** with a **Grammar** card opening `GrammarTopicsScreen` (Standard vs Past Exam filter chips + search) and `GrammarDetailScreen` (collapsible Grammar Note + line-by-line sentences with answers hidden behind **Tap to view answer** / **အဖြေကြည့်ရန် နှိပ်ပါ** and **Show all / Hide all**). Standalone from practice quota, exams, and leaderboards.
- **Support & documentation.** Updated `backend/src/support-guides.ts` (`about`, `updates`, `grammarNotes`), `backend/test/support-local.test.ts`, `docs/ANDROID_APP.md`, and `docs/CUSTOMER_SUPPORT_AI.md`.
- **Verification.** `node scripts/export-grammar-notes.mjs` reconciled `55` standard topics (`53` notes, `2,316` items) and `31` past-exam topics (`232` items). Backend `npm run lint` (`tsc --noEmit`) and `npm test -- test/support-local.test.ts` (`93/93` tests) passed. Android `.\gradlew.bat :app:testDebugUnitTest :app:lintDebug :app:assembleDebug :app:assembleDebugAndroidTest` succeeded (`24/24` JVM unit tests across 8 suites including `GrammarNotesTest`, clean `lintDebug`, and debug + androidTest APKs built; emulator/device `connectedDebugAndroidTest` for `GrammarScreensTest` and `HomeNavigationTest` not yet executed).

## December 12, 2026 Question-bank replacement rehearsal

Local dry run, code updates, and disposable PostgreSQL 17 rehearsal completed on the Windows working tree based on `8d69130` against the pinned `Arkotthelegend/reference` clone at commit `7f63e7cd51cbf7ff6e982938bee3b011ed55ccf6`. Hosted Supabase project `gfdyftldrsvsqchrucnx` (`quiz` schema) was not modified because authorized hosted database credentials are not present in this shell.

- **Dry-run reconciliation (`backend/src/question-bank-migration.ts`).** Audited all `2,169` non-`.gitkeep` files under `quizzes/`: `151` excluded files (`55` current English grammar, `31` old English grammar, `55` Myanmar ခက်ဆစ်/ခက်စစ်, `3` mislabelled G11 Myanmar `မှား_မှန်` glossary files with `46` entries, `5` Myanmar အလင်္ကာ, `1` MIIT `miit_en_mcq.json`, `1` empty `old_mm_အပြော_မှား_မှန်.json`) and `107` study-material files (`992` items: definitions, formulas, key terms, dialogues). Across `48,010` in-scope MCQ and true/false source rows (`G10`: `13,003`; `G11`: `15,844`; `G12`: `16,648`; `G12_OLD`: `2,515`), raising the HTTPS reference URL limit from `500` to `1,000` characters preserved encoded Myanmar filename provenance (`47,941` valid, `69` invalid). Deduplication within `(grade, past-status, subject, topic)` yielded **`30,039`** eligible unique questions (`G10`: `8,062` [`4,638` MCQ, `3,424` TF]; `G11`: `9,373` [`5,207` MCQ, `4,166` TF]; `G12`: `10,123` [`5,898` MCQ, `4,225` TF]; `G12_OLD`: `2,481` [`1,493` MCQ, `988` TF]), `17,864` exact duplicates collapsed, and `14` conflicting answer groups (`38` rows) quarantined.
- **Unsupported formats (deferred with counts).** Preserved in manifest without lossy MCQ conversion: `24,259` fill-in-the-blank rows (`24,257` `type: "blank"` including initial-letter plus `2` typo-type rows in G10 Chemistry Chapter 2 — requires a new `FILL_BLANK` type, text input UI, and normalized grading online/offline), `6,570` worked-math rows (`type: "math_show"`, `c` holds HTML/SVG/LaTeX worked solutions — requires worked-solution reveal UI preserving `c` while omitting `e`), and `154` English Q&A items across `16` units (`quizzes/en_qa.json` — requires open-response/reveal card UI).
- **Disposable PostgreSQL 17 reset, import, and idempotency (`backend/prisma/migrate-question-bank.ts`).** On local Docker PostgreSQL 17 (`practice`, `quiz` schema, populated with `92` users, `31` user roles, `11` premium products, `14` payment submissions, `11` entitlements, `5` support tickets, `97` FAQs, `863` audit logs, plus `30,040` prior/legacy questions and practice/exam/competition rows), `--reset --confirm-reset --apply --publish --allow-scoped-entitlements` cleared all question-dependent tables to `0`, kept 100% of preserved table row counts unchanged, and imported + published `30,039` explanation-free questions (`21` subjects, `242` topics, `81,404` options). A second `--apply --publish` run recorded `created: 0`, `alreadyPresent: 30039`, `dbConflict: 0`. `npm run db:backfill-curriculum` reported `21` `already_mapped`, `0` `unmapped`, `0` `conflict`.
- **Verification.** `REED_FULL_BANK_VERIFY=1 npx vitest run test/question-bank-rehearsal.test.ts` passed (`1/1`) against the rehearsed `30,039`-question database, verifying `21`-subject curriculum filtering (`G10+BIO`, `G11+ECO`, `G12+BIO`), Free Chapter 1 vs locked later chapters and `Past Questions — *`, Premium unlock, scoring and `explanation: ""` across `7` practice sessions (including `$...$` math, Myanmar Unicode, `TRUE_FALSE`, and `G12_OLD`), `>500`-char encoded Myanmar URL preservation, timed exam submission, offline pack manifest/content payload, and explanation-free Admin CMS `create -> submit-review -> approve-publish`. On a fresh disposable `practice_test` database with all `28` migrations and `db:seed`, `RUN_DB_TESTS=1 npm test` passed `17` passed | `1` skipped (`18` files), `257` passed | `2` skipped (`259` tests; skipped tests are `RUN_UPGRADE_TEST=1` and `REED_FULL_BANK_VERIFY=1`). Backend `npm run lint`, `npm run build`, and `admin-web` `npm run build` all exited `0`.

## December 12, 2026 Question-bank release review

The release checkout based on `8d69130` reproduced the saved manifest's totals and grade counts for the pinned source. The runner rejects mixed dry-run and write flags, requires an unchanged pinned checkout for writes, verifies the connected `quiz` schema, and blocks resets if scoped grants exist. On Windows, backend `npm run lint`, backend `npm run build`, Admin `npm run build -- --mode firebase`, and backend `npm test` passed. The latter reported 160 passed and 102 skipped, including the database integration tests covered by the earlier disposable rehearsal.

Read-only Supabase SQL Editor inspection on `gfdyftldrsvsqchrucnx` found database `postgres`, schema `quiz`, 21 subjects, 89 topics, 1,233 questions, 1,344 revisions, 4,096 options, and 36 practice sessions. The snapshot included 6 accounts, 7 payment submissions, 5 entitlements, 5 support tickets, 96 FAQs, and 4,195 admin audit rows. The project had zero `SUBJECT` or `PACK` entitlements and products. Hosted backup, replacement, deployment, and Android/Admin acceptance are tracked separately from this inspection. Android source inspection shows question stems and answer choices use Compose `Text`. Admin uses KaTeX. Formula readability still needs a device check.

## December 12, 2026 Hosted question-bank cutover

- **Backup.** With the Render API suspended for the cutover, PostgreSQL 17.12 tools exported the complete `quiz` schema from Supabase `gfdyftldrsvsqchrucnx` (`postgres`, server 17.11) in custom format. `pg_restore --list` verified the archive. Captured at 20:42 Myanmar time from release `de6caf2`. SHA-256 `1c028e0be5c43d12c9e01498c008847e393d6b2fe3ccbbab17757bbf9418f3bd`. The dump and verification logs are in restricted storage outside the repo.
- **Replacement.** The hosted migration CLI verified the target and zero scoped grants. The scoped reset cleared the intended 31 tables and all 24 tracked retained table counts matched before and after the reset. The import published 30,039 revisions over 21 subjects and 242 topics with 81,404 choices and zero database conflicts. The import added one audit entry.
- **Database verification.** The import-only repeat reported `created: 0`, `alreadyPresent: 30039`, and `dbConflict: 0`. The curriculum check reported 21 `already_mapped`, zero `unmapped`, and zero `conflict`. A separate read-only query confirmed 8,062 Grade 10, 9,373 Grade 11, 10,123 Grade 12 current, and 2,481 Grade 12 past publications. All 30,039 had empty explanation text.
- **Release and Admin CMS.** Render API and Render Admin are live on `de6caf2`. The API health probes returned HTTP 200, signed-out question access returned 401, and both Admin origins returned 204 for the CORS preflight. Render and Firebase Hosting served `index-BrTaKcpx.js` and `QuestionEditor-Bp92NG7h.js`. On Firebase Admin, a signed-in Superadmin submitted a ranked validation question with a blank explanation, confirmed KaTeX rendered its equation, approved and published it, then archived the test item. [API deployment](https://dashboard.render.com/web/srv-dbtbertckfvc73ec75u0/deploys/dep-dcelfpegekts73c92lc0) · [Render Admin deployment](https://dashboard.render.com/static/srv-dbtc6jgae00c73aam3jg/deploys/dep-dcelgm3ncjis73agitrg) · [Firebase Admin](https://reed-774b9.web.app/)
- **Android Premium.** The signed hosted `0.1.39-beta` (40) on an Infinix X678B showed six Economics-profile subjects in each of the G10, G11, and G12 grids, with Economics and the five common subjects. Grade 11 Mathematics Chapter 2 allowed practice and reported 122 available questions. Grade 12 Mathematics **Past Questions — Chapter 1** opened practice setup with 18 available questions. A Chapter 2 MCQ and a Grade 11 Myanmar poetry `မှန်`/`မှား` item both returned correct grades with blank explanation text. The Myanmar question and choices rendered legibly. Android showed the literal `$` delimiters and exponent syntax in the math stem and choices. Basic expressions were readable, and Android needs native formula rendering for typeset math. The learner profile was restored to Grade 11 Economics after testing.
- **Android Free.** On the same signed APK and physical phone, a separate Free learner selected Grade 12 Biology as its first learning profile. The subject grid showed Biology and the five common subjects. Grade 12 Mathematics Chapter 1 showed 100 available questions and started an online practice session. Chapter 2 and **Past Questions — Chapter 1** each opened the Premium upgrade prompt. The installed APK SHA-256 matched the signed beta file `850d89d4986ad001f9d0b0bfc3e1231c2c29392667f34c82ffbb057d75f1dc74`.
- **Final inventory and ranked availability.** A read-only query after the Admin check found 30,039 published public questions, zero published ranked questions, and the archived validation item. On the tested Android build, Daily Exam reported insufficient eligible ranked MCQs after the reset.

## December 11, 2026 Practice grade shortcuts

The Windows working tree based on `49976e1` passed Android unit tests, three targeted Compose tests on the API 37 Medium Phone emulator, the backend TypeScript check, and all 91 local support tests. Signed hosted APK `0.1.39-beta` (40) matched the private beta certificate and cold-launched on the emulator. APK SHA-256 `850d89d4986ad001f9d0b0bfc3e1231c2c29392667f34c82ffbb057d75f1dc74`. The physical phone was disconnected. [Emulator evidence](ANDROID_UX_AUDIT.md#practice-grade-shortcuts-december-11-2026)

## December 11, 2026 Today and chatbot rollout

Render deployed `49976e1` and all three health endpoints returned HTTP 200. The signed hosted APK `0.1.38-beta` (39) from the same commit matched the existing signing certificate, updated the Infinix X678B in place and opened the signed-in Today screen. The phone’s Myanmar support chat returned the new summary after asking “What is new in Reed”. Android unit tests and all 91 local support tests passed. APK SHA-256 `c8ca632bf2c04e31cf78eb0d7dab2501958b804722dd73bb19427f22de65485c`. [Render deployment](https://dashboard.render.com/web/srv-dbtbertckfvc73ec75u0/deploys/dep-dcdef2c9v7es73bdp1i0) · [Support audit](chatbot-implementation-report.md#december-11-2026-hosted-verification)

## December 11, 2026 Today navigation integration

The Today navigation and bilingual support changes were integrated on top of the chapter-access production records at `02c4c98`. The backend build and 91 local support tests passed. Android debug unit tests and the instrumentation APK build passed on Windows. The instrumentation suite was not run for this integration. [Today milestone](ROADMAP.md#today-tab)


## December 9, 2026 Today chatbot guidance

On Windows, the working tree based on `20bf756` passed the backend TypeScript check, build and all 91 local support tests. The new navigation cases checked the returned guide and verified that neither FAQ lookup nor a model call was needed. The answers follow Android 0.1.35 (36). Hosted API rollout is pending. [Support audit](chatbot-implementation-report.md#december-9-2026-today-and-rankings)

## December 9, 2026 Today tab

The Daily Exam card refresh passed Android unit tests and the Today theme-switching Compose test on the API 37 Medium Phone emulator. Hosted debug APK `0.1.35` (36), built from the Windows working tree based on `20bf756`, installed and opened on an Infinix X678B. APK SHA-256 `6f0f0cbf4c378bb601fde1917d3176210b72d63e82e767da1b7fffd93ba68e8c`. [Light and dark previews](ANDROID_UX_AUDIT.md#today-tab-december-9-2026)

Hosted debug APK `0.1.34` (35), built from the Windows working tree based on `20bf756`, updated the previous debug install on an Infinix X678B. ADB confirmed version 35 and a successful cold launch. The build points to the hosted Render API. APK SHA-256 `76ef928e563096c47260badd5ab54911faf14d764f56189dddaecfc90b18c7a1`.

The Windows debug build based on `20bf756` passed Android unit tests. Two API 37 Medium Phone Compose tests passed for theme switching, subject selection and offline resume priority. Backend TypeScript checks and all 83 local support tests passed. [Screen previews](ANDROID_UX_AUDIT.md#today-tab-december-9-2026)

## December 8, 2026 Grade, subject combination, and autonomous Daily Exam

Working tree changes based on `63d1c29` implement end-to-end Grade (`G10`, `G11`, `G12`) and Subject Combination (`BIO`, `ECO`) filtering and the Autonomous Daily Ranked Exam system across Prisma/PostgreSQL, NestJS, Jetpack Compose Android (Room schema v6), and React Admin CMS.

- **Database & Backfill (`20261208000000_curriculum_and_daily_exam`).** Applied all 27 Prisma migrations cleanly (`npx prisma migrate deploy`) to disposable PostgreSQL 17 (`reed-test-pg`), ran `npm run db:seed`, and ran `npx tsx prisma/backfill-curriculum.ts` dry-run (`totalSubjects: 1`, `already_mapped: 1`). Additive migration adds curriculum columns/constraints on `AppUser` and `Subject`, makes `PracticeSession.subjectId` nullable with check constraint, adds `DailyExamConfiguration`, `DailyExamOccurrence`, `DailyExamPaper`, `DailyExamPaperItem`, `DailyExamEntry`, and `DailyExamSchedulerRun`, extends `check_item_bank()`, and adds append-only/immutability triggers on paper items and entries.
- **Backend & Load Tests.** With `RUN_DB_TESTS=1 RUN_DAILY_EXAM_LOAD=1 npx vitest run --no-file-parallelism` against PostgreSQL 17, passed `16/16` test files and `243 passed | 1 skipped` out of `244` tests (`vertical-slice` optional Phase 1 upgrade test skipped unless `RUN_UPGRADE_TEST=1`; legacy pre-curriculum suites `vertical-slice.test.ts`, `payments.test.ts`, and `github-question-import.test.ts` explicitly stub `CURRICULUM_REQUIRED=false` while `curriculum-integration.test.ts` and `daily-exam-integration.test.ts` test `CURRICULUM_REQUIRED=true`). `curriculum-integration.test.ts` (`4/4`), `daily-exam-integration.test.ts` (`2/2`, including 80-learner concurrent bursts: `enter` p95 `1223 ms` / `1246 ms` total, `save answer` p95 `6xx-1093 ms`, `submit` p95 `907 ms`, `result + leaderboard` p95 `490 ms`), `curriculum.test.ts` (`5/5`), and `daily-exam-rules.test.ts` (`5/5`) all passed. Backend `npm run lint` (`tsc --noEmit`) and `npm run build` passed.
- **Android & Admin CMS.** Android `:app:testDebugUnitTest` (including `CurriculumAndDailyExamTest`), `:app:lintDebug`, `:app:assembleDebug`, and `:app:assembleDebugAndroidTest` all passed (`BUILD SUCCESSFUL`). Admin CMS `npm run lint` and `npm run build` passed cleanly (`vite build`).
- **Pending external & device checks.** Android instrumentation (`connectedDebugAndroidTest`) did not run locally (no ADB emulator/device attached). Production deployment, Supabase migration, curriculum backfill on production catalog rows, and `DAILY_EXAM_SCHEDULER_SECRET` cron setup (`render.yaml`, `.github/workflows/daily-exam-scheduler.yml`, or `scripts/supabase-daily-exam-cron.sql`) remain operator rollout tasks. [Roadmap](ROADMAP.md#grade-subject-combination-and-autonomous-daily-exam) · [Rollout procedure](DEPLOYMENT.md#curriculum-and-autonomous-daily-exam-rollout)

## December 8, 2026 KPay navigation from Support chat

The Windows working tree based on `24ee3e4` opens **KPay payments** from direct purchase questions and preserves the conversation for Back. Status, review timing and voucher follow-ups remain in chat. The existing support notice field carries the navigation signal, so rollout uses the matching API and Android build with the current schema.

- **API.** The TypeScript check passed. Both support suites passed all 133 tests against a freshly migrated and seeded PostgreSQL 17.12 database with fixture identities. The navigation case covered English and Myanmar phrasing, idempotent replies, and questions that should stay in chat.
- **Phrasing follow-up.** Added English equivalents for making a payment with KPay and starting Premium, with regression checks for Myanmar spacing and polite endings. The TypeScript check and all 83 local support tests passed, including 12 phrasing cases through the chat service.
- **Android.** The debug and release APKs built. Debug 0.1.0 (1) passed 18 unit tests, including the fresh reply and restored conversation checks. The API 37 Medium Phone emulator passed 11 Support chat and KPay Compose tests, including copying the exact recipient number. A separate MainActivity smoke test with fixture replies checked that a status reply stayed in chat, a purchase reply selected the payment tab, and Back restored the same answer. Debug APK SHA-256 `0a50792619b66054df057bab61c471b3b8bc0bf39a3ec9ef86d5ace2c54dfe42`. A signed-in run against the hosted API remains open.

## December 5, 2026 daily ranked maker and Superadmin production rollout

Release `4bcfa601e39bd66a4935025c51fbed7e1c4985a2` fast-forwarded `main` from `d8f0990`. The release includes the daily ranked maker and the Superadmin approval and publication controls. The release checkout passed 215 backend tests and 19 Edge browser tests. [Maker verification](#december-5-2026-daily-ranked-competition-maker) · [Question workflow verification](#december-5-2026-superadmin-question-approval-and-publication)

- **Supabase.** A fresh restricted export of the production `quiz` schema passed a full archive decode and an encrypted round-trip checksum check. The backup SHA-256 was `4d73755ad59d30cf444834ea051126c040fa05f2728188e45e49321ef992a16a`. Prisma applied only `20261205010000_daily_competition_maker`, SHA-256 `f82240fe14ded70618dee643f4c03299cf85684816e55649e95eaf0b20b54290`. Prisma then reported the schema up to date. The ledger contained 26 finished migrations, the daily window constraint validated, and the one-daily-event index remained valid.
- **Render API.** Auto-deploy was disabled, so the API and Admin were manually pinned to the same release. After the API reached Live, `/health/live`, `/health/ready`, and `/health` each returned HTTP 200. Signed-out requests to `/v1/me`, the competition lists and candidate picker, and both approve-and-publish endpoints returned HTTP 401. The competition list, GitHub preview, and single and batch approve-and-publish routes returned HTTP 204 to CORS preflights from each Admin origin with matching allow-origin headers. [Render API deploy](https://dashboard.render.com/web/srv-dbtbertckfvc73ec75u0/deploys/dep-dc9pfmu8bjmc73fu05gg)
- **Admin hosts.** Render Admin reached Live and `firebase.cmd deploy --only hosting:admin --project reed-774b9` completed. Both returned HTTPS 200 and `X-Content-Type-Options: nosniff` for the home page and tested assets. The local Firebase-mode build and both hosts served byte-identical `index-BSZwnyKT.js`, `CompetitionDesk-DXL0-sIf.js`, `QuestionEditor-CjjjYWa2.js`, and `QuestionRegister-Dlz4sIcG.js`. [Render Admin deploy](https://dashboard.render.com/static/srv-dbtc6jgae00c73aam3jg/deploys/dep-dc9pgc6k1f9s73fmtvj0) · [Firebase Admin Hosting](https://reed-774b9.web.app/)
- **Signed-in smoke check and CI.** A Superadmin session on Render opened the daily maker, checked its Myanmar schedule, catalog and import controls, and opened the ranked GitHub importer. The production review queue was empty. Approval and publication writes were exercised in the local integration and browser tests. GitHub Actions passed Backend, Admin, and Payment Portal. Its Android job stopped at SDK installation before Gradle. [Platform CI](https://github.com/AungPhyoeNaing/reed/actions/runs/47480585379)

## December 5, 2026 Superadmin question approval and publication

The Windows working tree based on `d8f0990` adds **Approve and publish** to the Superadmin question editor and review queue. The action records both transitions in one transaction. Regular Admins continue to need a different reviewer for revisions they contributed to.

The API build and type check passed. All 215 backend tests passed after the Phase 1 fixture upgrade through 26 migrations on disposable PostgreSQL 17.12. The integration test verifies single and batch actions, role checks, approval and publication audit records, and rollback when publication is blocked by a question in the other bank.

The Admin type check, Firebase-mode build (`index-BSZwnyKT.js`) and Hosting artifact check passed. All 19 Edge browser tests passed with fixture accounts. They verify that Superadmins can use both controls on their own submissions and regular Admins see their existing controls. [Question workflow](ADMIN_CMS.md#questions-and-approvals) · [Production rollout](#december-5-2026-daily-ranked-maker-and-superadmin-production-rollout)

## December 5, 2026 daily ranked competition maker

The Windows working tree based on `d8f0990` adds **Create daily ranked competition** to the Admin Dashboard and Competition desk. The maker sets a Myanmar opening time, duration, capacity and season. It filters the approved ranked bank by subject and chapter or article and imports selected GitHub questions or local JSON as protected drafts.

- **API and database.** The Phase 1 fixture upgraded through all 26 migrations on disposable PostgreSQL 17.12. The API build and type check passed, as did all 214 tests in 12 files. Competition checks covered the custom opening time, next-midnight close, early-entry rejection, one daily event per date, topic filtering and both JSON record formats. GitHub checks covered single and batch selection, an invalid source position and a confirmation retry.
- **Admin.** The Admin type check, Firebase-mode build (`index-h_DwiuGT.js`) and Hosting artifact check passed. All 18 browser tests passed in Edge with fixture authentication and API responses. The maker test used a 390-pixel viewport and verified chapter creation, the JSON upload, GitHub individual and bulk controls, schedule retention and draft saving.

[Admin workflow](ADMIN_CMS.md#daily-ranked-competition-maker) · [Release procedure](DEPLOYMENT.md#daily-ranked-competition-maker-rollout) · [Production rollout](#december-5-2026-daily-ranked-maker-and-superadmin-production-rollout)

## December 5, 2026 scheduled competition scaling production rollout

Release `a49d61569aef2b80239f10c311502cca289d2e11` fast-forwarded `main` from `25000e3`. The owner had already applied Supabase migration `20261205000000_scheduled_competition_scale` and recorded it in `quiz._prisma_migrations`. The checked-in SQL matched SHA-256 `6f1f2ef31d18510579846f181e37c3a1e1a9423dc382ec2bb298dfffe4d56ab7`.

- **Render API.** Auto-deploy was disabled on both Render services, so each was manually deployed at `a49d615`. After the API reached Live, `GET /health/live`, `GET /health/ready`, and `GET /health` returned HTTP 200 with `{"status":"ok"}`. Signed-out `GET /v1/competitions` and `GET /v1/admin/competitions` returned HTTP 401. All four CORS preflights returned HTTP 204 with the matching `Access-Control-Allow-Origin`. The checks used `https://reed-774b9.web.app` and `https://reed-admin.onrender.com` for both `/v1/admin/competitions` (GET) and `/v1/admin/question-imports/github/preview` (POST). [Render API deploy](https://dashboard.render.com/web/srv-dbtbertckfvc73ec75u0/deploys/dep-dc9o6m0jo6nc739395eg)
- **Render Admin and Firebase Admin Hosting.** Render Admin reached Live and replaced `index-BwfGiOrO.js`. The Firebase-mode build and Hosting artifact verification passed, and `firebase.cmd deploy --only hosting:admin --project reed-774b9` completed. Both sites returned HTTP 200 over HTTPS and `X-Content-Type-Options: nosniff` for the home page and JavaScript assets. Both served `index-C7OiVyeP.js` and `CompetitionDesk-aHGH-jfM.js`, with matching SHA-256 digests for each file across both hosts and the local production build. [Render Admin deploy](https://dashboard.render.com/static/srv-dbtc6jgae00c73aam3jg/deploys/dep-dc9o7c6k1f9s73fioqh0) · [Firebase Admin Hosting](https://reed-774b9.web.app/)
- **Android.** The hosted-API debug APK at `android-app/app/build/outputs/apk/debug/app-debug.apk` was verified as `org.myanmarpractice.app.debug` version `0.1.32 (33)`, targeting `https://reed-v0z7.onrender.com`. APK SHA-256 was `a3734ccc459a32e0a6554d5f7c5d867ba3ff6ee073ff55b717a84b06d44f5f5a`. ADB listed no device, so installation and cold launch are pending. The Android GitHub Actions job stopped during SDK installation before Gradle ran. [Windows build verification](#december-5-2026-scheduled-competition-scaling-and-ranked-github-repository-import) · [GitHub Actions Android job](https://github.com/AungPhyoeNaing/reed/actions/runs/47472579488/job/145524425470)

## December 5, 2026 scheduled competition scaling and ranked GitHub repository import

Work on feature branch `codex/scheduled-competition-scale-github` (branched from `main` at `25000e3`) adds multiple same-day `SCHEDULED_WINDOW` events (keeping one-per-Myanmar-day scoped to `DAILY`), optional `window.entryCloses` (`entryEndsAt`) cutoff inside `opens < entryCloses <= closes`, capacity up to `1000`, direct GitHub repository bulk import into the protected ranked question bank (`rankedOnly: true` at `?desk=questions&import=github&ranked=true`), and backend/Android burst concurrency optimizations.

- **Database & backend.** Migration `20261205000000_scheduled_competition_scale` replayed cleanly on top of the Phase 1 fixture across all 25 Prisma migrations on disposable PostgreSQL 17.12 (`reed-comp-scale-check`). Backend `npm run build`, `npm run lint` (`tsc --noEmit`), and `npx vitest run --no-file-parallelism` (`RUN_DB_TESTS=1`, `RUN_UPGRADE_TEST=1`) passed all 12 test files and 213 tests (0 failed, 0 skipped).
- **250-user burst benchmark.** Running `test/scheduled-competition.test.ts` with `RUN_COMPETITION_LOAD=1` (250 learners capped at 100 concurrent sockets, after adding `Competitions.serializeEntry` per-event admission queueing + advisory locking, 30s auth lookup cache on `/v1/exams/*` and `/v1/competitions/*`, skipping `readableRevision` queries on competition exams, 5s idle reconciliation throttle, and 16,384-key rate-limit map guard) passed 2/2 tests with 0 failed requests: **Enter 20-question exam** `p95 3122 ms` (`elapsed 7041 ms`), **Save one answer** `p95 846 ms` (`elapsed 2066 ms`), **Submit and read result** `p95 1908 ms` (`elapsed 4498 ms`).
- **Admin CMS & browser suite.** `admin-web` passed `npm run lint`, `npm run build -- --mode firebase` (with CI fixture env vars), and `node scripts/verify-hosting.mjs admin`. The Edge browser suite in `payment-web` passed all 17 Playwright specs (`44.8s`), including the extended scheduled competition editor assertions (`Last entry at`, `500` capacity, and ranked GitHub repository import link).
- **Android (`0.1.32 (33)`).** `.\gradlew.bat :app:testDebugUnitTest :app:lintDebug :app:assembleDebug :app:assembleDebugAndroidTest` compiled cleanly against `-PPRACTICE_API_DEBUG=https://reed-v0z7.onrender.com` (`BUILD SUCCESSFUL`), covering parallel `competitions.list()` schedule loading, skipping empty `PUT` visit requests on ranked exams, 20s `/v1/exams/` read timeout, and bounded jitter retries on transient HTTP 429/502/503/504 responses. [Production rollout](#december-5-2026-scheduled-competition-scaling-production-rollout)

## December 5, 2026 admin and Google sign-in production rollout

On December 5, 2026, release `92964a998a3f87a804af54f30708c46634af2d1b` went live after the owner reviewed the two existing `SUPER_ADMIN` staff accounts in the Admin directory. Supabase SQL Editor applied `20261204000000_google_sign_in_faq` and `20261204010000_two_admin_roles` in one transaction with their Prisma ledger checksums (`a0c491e9de32f3b7319eadfbdb02c26dcedde23aa07f4c90f071e94827e22aa6` and `c7208751fb9c11e35e78865f179283640ba02209fa9e0554efb1e9393757503d`).

- **Render API.** `/health/live`, `/health/ready` and `/health` returned HTTP 200. Unauthenticated `/v1/me` and `/v1/admin/users?q=test` returned HTTP 401. CORS preflight for `/v1/admin/users` returned HTTP 204 for both `https://reed-774b9.web.app` and `https://reed-admin.onrender.com`.
- **Admin CMS.** Render Admin and Firebase Admin Hosting (`https://reed-774b9.web.app`) both serve the updated `index-BwfGiOrO.js` bundle over HTTPS with HTTP 200 and `X-Content-Type-Options: nosniff` (plus `Cache-Control: no-cache` on Firebase Hosting).
- **Android.** Hosted-API debug APK `0.1.30 (31)` (`org.myanmarpractice.app.debug`, SHA-256 `e052a0817b2cefc6f2b5c707203c19877f9294b29dc7300f5c7f4860a1812505`, `API_URL = https://reed-v0z7.onrender.com/`) built and launched cleanly on the Infinix X678B with **Continue with Google** visible. Subsequently, the 10 bundled 3D WebP icons (`reed_3d_*.webp`) and matching Study UI, launch-pad animation and tactile button updates were restored cleanly on `main`; hosted debug APK `0.1.31 (32)` (`SHA-256: 776666d3afdf251f1f1d75fca242fe088f8bc91e29558b0da90604f6da97bdbe`) passed all 15 JVM unit tests, lint, instrumentation test APK build, and installed/launched cleanly on the Infinix X678B. Live hosted Google sign-in verification on the phone and the signed distribution APK remain open.

## December 5, 2026 admin and Google sign-in integration

Windows integration testing used production source `a72b76c` and the selected two-role, directory, Android authentication and dashboard localization changes. The build retains the deployed GitHub importer, scheduled competition and question difficulty contracts.

- All 210 backend tests passed on disposable PostgreSQL 17 upgraded from the Phase 1 fixture. All 4 tests in `backend/test/github-question-import.test.ts` also passed on a disposable empty migrated PostgreSQL 17 database. A separate rehearsal applied the two new migrations after the already-applied scheduling migration. It consolidated legacy staff assignments, preserved Superadmin access and a learner without staff roles, and verified the importer table, difficulty column, unique user role and payment permissions.
- After the final UI copy update, the Admin Firebase-mode build (`npm --prefix admin-web run build -- --mode firebase`), `node scripts/verify-hosting.mjs admin`, and all 17 Edge browser cases passed with fixture data, including account search, bilingual form state, GitHub import, payment boundaries and the scheduled editor.
- The Android debug and instrumentation APKs built with a fixture Google Web client ID, lint passed, and all 15 JVM tests passed. A separately built debug APK `0.1.29 (30)` (`org.myanmarpractice.app.debug` from `77b6fe6`) using Firebase project `reed-774b9`, registered debug SHA-1/SHA-256 certificates and the project Web OAuth client ID passed live Google sign-in on a physical **Infinix X678B (Android 14)** via `adb reverse` against the local `codex/integrated-admin-auth` API and disposable PostgreSQL 17. Picker cancellation, first sign-in, session restoration, sign-out and returning sign-in all succeeded with zero API or Android errors and resolved to a single `AppUser` record (display name, email and `2026-12-05` Myanmar activity day saved). Verifying Google sign-in against the deployed hosted API and with the intended distribution package and signing certificate remains open.
- In a separate 200-user local competition rehearsal, p95 was 4.13 seconds for entry, 1.23 seconds for saving an answer and 2.60 seconds for submission and result retrieval. This used simulated authentication.

The production staff migration and application rollout remain pending. Capture the existing staff assignments and review payment access before promotion. [Deployment procedure](DEPLOYMENT.md#two-admin-roles-and-account-directory)

## Scheduled competition production rollout

On December 4, 2026, release `8d99100c68e5473c5748144f892fa3ff0c4938ca` went live after the operator resumed the deployment. The production rollout used Supabase SQL Editor to apply `20261204020000_scheduled_competitions` and record its source checksum in the Prisma ledger in the same transaction. The earlier request to defer taking a backup was honored. Preflight found no active events. The post-migration check found three existing Daily events and 31 practice sessions, a valid unique Myanmar-date index, two validated constraints and one finished migration record.

- **Render API.** Deploy `dep-dc9fce61egvs738u2e8g` reached Live on `8d99100`. `/health/live`, `/health/ready` and `/health` returned HTTP 200. Unauthenticated learner and Admin competition requests returned HTTP 401. Both Admin origins passed the API preflight check. [Render API deploy](https://dashboard.render.com/web/srv-dbtbertckfvc73ec75u0/deploys/dep-dc9fce61egvs738u2e8g)
- **Admin CMS.** Render deploy `dep-dc9fd4jl550s73bvfv0g` reached Live on the same commit. Firebase Hosting released the matching `index-DscTr77e.js` and `CompetitionDesk-WPm6TS2g.js` bundles. Both hosts served those assets over HTTPS. An existing staff session on Render opened the production events list and verified the Scheduled template, Myanmar time fields, question search and GitHub JSON file control in the editor. The editor was checked in English and Myanmar with no draft saved. [Render Admin deploy](https://dashboard.render.com/static/srv-dbtc6jgae00c73aam3jg/deploys/dep-dc9fd4jl550s73bvfv0g) · [Firebase Admin](https://reed-774b9.web.app/?desk=competitions)
- **Android and load.** The hosted-API debug APK 0.1.28 (29) passed the local API 37 emulator schedule check. The 200-learner rehearsal used disposable PostgreSQL and simulated authentication. Distribution signing, physical-device acceptance, live Free and Premium entry, and a hosted load rehearsal remain open. [Local verification](#scheduled-competitions-and-ranked-question-imports) · [Load rehearsal procedure](TESTING.md#scheduled-competition-load-rehearsal)

## Scheduled competitions and ranked question imports

Production preflight on December 4, 2026 used a separate release branch based on `origin/main` at `e2d5627` and preserved the existing production GitHub importer. The currently deployed Render API was `8524b27` and returned HTTP 200 on all three health endpoints. The release branch passed the API and Firebase CMS builds, the scheduled editor browser test, and an API 37 emulator schedule test on debug APK 0.1.28 (29), SHA-256 `1bce91ba41fa66c35e77b025c032f78c9439023fccb40964eeb9d0012cb925ec`. The operator requested holding production backup and deployment during testing.

The production-based candidate also passed all 209 backend tests after the Phase 1 fixture upgrade on disposable PostgreSQL 17. Its 200-user local rehearsal with simulated authentication measured p95 of 5.55 seconds for entry, 2.09 seconds for answer save and 4.14 seconds for submission with result retrieval.

On December 4, 2026, the Windows working tree based on `8b447bc` applied the migrations to disposable PostgreSQL 17 upgraded from the Phase 1 fixture. With eight database connections and simulated authentication, separate bursts of 200 entrants to a 20-question event, answer saves and submissions all succeeded. The final rehearsal measured p95 of 6.85 seconds for entry, 2.58 seconds for one answer save and 4.51 seconds for submission with result retrieval. An earlier run hit transaction acquisition timeouts during submission. The final run used a 15-second pool acquisition window for exam transactions. The fixture verified late-entry cutoff, a Free learner with a spent allowance, the 200-seat cap and stable retry identity.

All 176 backend tests passed with database files run sequentially. The Admin CMS production build and 15 Playwright cases passed in Edge, including saving the scheduled window and submitting a GitHub-format JSON file. Android debug 0.1.0 (1), SHA-256 `c8cffc3513d696e50af0c00841c88400677e4c007f0e66aa06e66a672d90de87`, passed 15 unit tests and the bilingual schedule test on the API 37 emulator. Three debug cold launches during local work took 3.42, 4.19 and 4.33 seconds. These launches measured startup and the schedule test used fixture data. Measure end-to-end entry and answer saves on the signed APK with the staged API and actual Firebase accounts before a production event. [Staged load procedure](TESTING.md#scheduled-competition-load-rehearsal)

## December 3, 2026 source integration

Windows verification used source commit `c1e890d`, based on production commit `437b14b`. The backend, Admin and payment portal retain the deployed application code. The Android app keeps the server's existing question and pack contracts, including the difficulty fields used by earlier clients.

- **Backend and database.** Node 24.18.0. Build and type check passed. The populated Phase 1 fixture, all 21 migrations, and the seed completed on disposable PostgreSQL 17.12. All 208 tests passed, including the upgrade, GitHub question import, support, payments, membership and offline sync.
- **Admin and payment portal.** Both type checks, Firebase-mode builds, and Hosting artifact checks passed with fixture configuration. All four payment unit tests passed. Sixteen Playwright scenarios passed in the full Chrome run. The Admin account-directory scenario timed out during its first page load and passed on a targeted retry.
- **Android build.** Gradle 9.6.0, Android SDK 37.0 and JDK 25. All 15 unit tests passed, lint completed successfully, and the debug, instrumentation and unsigned beta APKs built. The debug APK was version 0.1.0 (1). English and Myanmar each shipped 554 matching string identifiers.
- **Android instrumentation.** On the API 37 Medium Phone emulator, 48 of 52 cases passed and three skipped because they require a seeded API and dedicated learner or ranked-event fixtures. The login-rotation case timed out waiting for the software keyboard while Android System UI was unresponsive. A cold-boot retry hit system and app ANRs. The keyboard check remains open for the CI emulator and a physical device.
- **Documentation.** The index covers setup, architecture, workflows, support, data, testing and operations. Relative links added or changed here resolved. Earlier results remain tied to their original builds.

[Integration gates](PHASE8_AUDIT.md#december-3-2026-source-integration-gates) · [Platform checks](TESTING.md)

## Android image previews and purchase lock production rollout

On December 3, 2026, Render deployed API commit `8524b27`. All three health probes and the public Premium catalog returned HTTP 200. The profile photo and Android payment options routes returned HTTP 401 without sign-in. The plan lock uses the existing database schema. [Render deployment](https://dashboard.render.com/web/srv-dbtbertckfvc73ec75u0/deploys/dep-dc85pijm8hqs73b2fikg)

Private Android debug 0.1.27 (28) was built against the production API from the Windows working tree based on `8b447bc`. The APK used the same signing certificate as 0.1.26, passed 15 unit tests and six API 37 instrumentation tests, and updated the Infinix X678B in place. On the signed-in phone, the saved Myanmar profile photo opened at 816 pixels high from a 222-pixel avatar. Both Close and Android Back returned to the profile. APK SHA-256 `14309ed3e611bcb196de688c2a5d457166ded34e176cccda353c133f655a3183`. In the signed-in KPay screen, an owned plan opened and the send control was disabled. Its package cover opened separately.

## Android profile photo preview

On December 3, 2026, Android debug 0.1.0 (1) from the Windows working tree based on `8b447bc` built successfully and passed 15 unit tests and six instrumentation tests on an API 37 Medium Phone emulator. The profile check opened and closed the saved picture, reopened it offline, and closed the preview when the photo was cleared. It also verified the separate add, change, sharing, and remove controls. Four KPay cases covered the shared viewer and reference flow. Debug APK SHA-256 `b5233f72ae3acfd2e18c79b8c9c9481532fbf305410d9272717140ac89192cbc`. The hosted build and physical device were verified later. [Production verification](#android-image-previews-and-purchase-lock-production-rollout) · [Audit](PHASE8_AUDIT.md#december-3-2026-android-image-preview-follow-up)

## Android package cover viewer

On December 3, 2026, the Windows Android working tree based on `8b447bc` passed the debug build, 15 unit tests, and four KPay Compose tests on an API 37 Medium Phone emulator. The cover test opens and closes an owned plan image without selecting the plan, then selects its details and verifies that sending a reference remains disabled. The viewer uses the already loaded cover and requires no API change. Debug APK SHA-256 `39c21bbdc8171c1619b39c89bd04309cdbfb28919f33af91ec87025da75e0ed4`.

## Active Android plan purchase lock

On December 3, 2026, the backend checkout based on `1415cb2` passed the API build, TypeScript checks, and all 208 tests on disposable PostgreSQL 17. The payment tests cover 7-, 30-, and 90-day plans and no-expiry access, including stale quote rejection, per-account availability, and availability at the finite expiry boundary. Android continues to render the verified grey, readable card and disables its reference submission using the same API field. This rollout is pending.

## Active monthly Android plan lock

On December 3, 2026, the backend release checkout based on `1415cb2` passed the build, TypeScript checks, and all 207 backend tests on disposable PostgreSQL 17. The payment regression verified that an active 30-day full Premium plan has no quote, that a stale quote cannot submit a second reference, that request-ID retries preserve the original result, and that checkout opens again after expiry.

The Android working tree based on `8b447bc` passed the debug build, 15 unit tests, and three KPay Compose tests on an API 37 Medium Phone emulator. The new case opened an owned plan, read its details, and verified that submission was disabled. Production rollout is pending.

## Premium package production rollout

On December 2, 2026, the signed hosted APK 0.1.26 (27) updated 0.1.25 (26) in place on the physical Infinix X678B. Android reported the new version and confirmed that Reed cold-launched and reached the foreground. Signed-in package purchase verification is still open.

On December 2, 2026, the Windows release checkout based on `467910e` passed the Admin build, API build and TypeScript checks. All 207 API tests passed on disposable PostgreSQL 17 after upgrading the populated Phase 1 fixture. Coverage included multipart cover upload, draft visibility, response metadata, stale writes, and the existing payment flows.

Hosted private Android debug build 0.1.26 (27) came from the current Android working tree based on `8b447bc`. All 15 unit tests passed. The prior local Android build also passed the two package-selection and KPay Compose checks on API 37. The hosted APK signature verified. SHA-256 `98d3e647b1941a39fc358eacb5ffe8482a44b632443ec9bd10337478c0e35d19`.

On December 2, 2026, a fresh restricted production database export passed archive-manifest and encrypted round-trip checksum checks. Prisma applied `20261202000000_premium_product_images` and reported the schema up to date. The new cover table had zero rows. Render deployed API and Admin commit `a9a655c`. All three health endpoints and the public catalog and detail returned HTTP 200. Staff package and learner option endpoints returned HTTP 401 without sign-in. Both Admin origins passed CORS preflight.

Render and Firebase Hosting served the matching Admin payment bundle `PaymentDesk-Ba-hpVS7.js`. A signed-in Render Admin check opened **Use as template** for the existing package and verified the duration controls, cover input, preview and hidden-draft setting. It canceled without creating a package. The payment portal returned HTTP 200. The hosted private APK matches the earlier signing certificate. No physical device was connected for the hosted APK check. [API deployment](https://dashboard.render.com/web/srv-dbtbertckfvc73ec75u0/deploys/dep-dc850k1ksfps73fc0660) · [Render Admin deployment](https://dashboard.render.com/static/srv-dbtc6jgae00c73aam3jg/deploys/dep-dc851lajnfac73fg1lm0) · [Firebase Admin](https://reed-774b9.web.app/)

## Burmese chatbot intent matching

On December 2, 2026, the API checkout based on `5dcefd3` passed the build, TypeScript checks and all 206 backend tests after applying the existing migrations to the populated Phase 1 fixture on disposable PostgreSQL 17. The checks covered Burmese payment, practice and support paraphrases with and without Everyday AI. Authenticated HTTP tests covered spaced and connected grade questions, Myanmar digits and unavailable grades against the published catalog.

Render deployed API commit `0993fec` on December 2, 2026. Production readiness returned HTTP 200, and a signed-out Burmese chat request returned HTTP 401. Signed-in production reply verification remains open. [Render deployment](https://dashboard.render.com/web/srv-dbtbertckfvc73ec75u0/deploys/dep-dc82r3nlk1mc738aeb6g)

## Chatbot release guidance

On December 2, 2026, the API checkout based on `c41179a` passed the build, TypeScript checks and all 192 backend tests on disposable PostgreSQL 17 with the populated Phase 1 upgrade fixture. The 57 focused support tests exercised English and Myanmar questions about recent learner history, Admin navigation, bulk actions and GitHub imports with no provider calls. The tests also verified that requests for Admin credentials still redirect.

Render deployed API commit `4395da1` to production on December 2, 2026. The ready check returned HTTP 200 and a signed-out chat request returned HTTP 401. Signed-in production reply verification remains open. [Render deployment](https://dashboard.render.com/web/srv-dbtbertckfvc73ec75u0/deploys/dep-dc82k46q1p3s73f3bgeg)

## Production question bank reset and learner history

On December 2, 2026, the Reed production Supabase SQL editor verified that the question bank, question and answer details, and GitHub import receipts and previews were empty after the confirmed reset. The database retained 30 practice session summaries, three competition events, two competition entries, and nine progression records.

The API follow-up excludes sessions without question items from online history and the completed-session count. On December 2, 2026, the Windows release checkout based on `c634cdb` passed the API build, TypeScript checks, and all 182 tests against disposable PostgreSQL 17 after upgrading the Phase 1 fixture. The history regression inserts 21 empty sessions ahead of a valid result and verifies the result stays visible on the first page and the completed-session count stays accurate. The existing APK picks up the change when it refreshes online.

Render deployed API commit `4c54be1` to production on December 2, 2026. The ready check returned HTTP 200. Both history and summary returned HTTP 401 when signed out. No Android device was connected for a signed-in production check. [Render deployment](https://dashboard.render.com/web/srv-dbtbertckfvc73ec75u0/deploys/dep-dc82fsmc6qcc73e1aq50)

## Reed AI help

On November 20, 2026, the local Windows working tree based on `8b447bc` passed backend TypeScript checks and 61 tests. Regression cases covered bilingual redirects, an unrelated question with an app keyword, local workflow follow-ups and rejection of provider-written replies. Android debug unit tests passed and the updated consent instrumentation package compiled. The database-dependent tests and hosted acceptance remain pending. [Beta audit](PHASE8_AUDIT.md#reed-ai-help)


## Phase 1

The original Android practice and saved-results flow, catalog and question authoring, PostgreSQL persistence, CI definitions and free-hosting configuration are retained. See [Phase 1 verification](PHASE_1.md).

## Phase 2

The admin can manage multiple staff roles, edit all three question types with version checks, preview Markdown and math, upload private diagrams, compare revision history, submit and independently approve content, assign explanation work, and handle learner reports. The updated Android client supports multiple answers and shows the user's report status. Schema upgrades are additive and preserve Phase 1 attempts.

- [Admin guide](ADMIN_CMS.md)
- [Architecture](ARCHITECTURE.md)
- [API reference](API.md)
- [Online setup and migration recovery](DEPLOYMENT.md)

### Local verification

| Check | Result |
| --- | --- |
| PostgreSQL | Applied both migrations to a fresh disposable PostgreSQL 18.6 database. Also applied the Phase 2 upgrade over Phase 1 fixture data and verified the existing publication, saved selection, progression and report. The development seed ran twice successfully. |
| Role bootstrap | The deliberate first Super Admin command succeeded once and refused a repeat. |
| Backend | Build and TypeScript check passed. All 17 tests passed, including five HTTP integration tests using real PostgreSQL and simulated Supabase Auth. |
| Admin | TypeScript and Vite production build passed. Browser smoke test verified the role-aware dashboard, opening a live question as a new draft, KaTeX preview, draft save, and side-by-side revision comparison. |
| Android | Debug APK build and all three unit tests passed. Android lint reported zero errors and 16 warnings. |
| Android interactive smoke test | APK installed and opened the sign-in screen. Repeated emulator key-event timeouts interrupted sign-in, so the Android report UI was not verified end to end. The real PostgreSQL HTTP tests covered submission, access control, assignment and resolution. |

Hosted verification requires the provider projects and environment values. File bytes use the private PostgreSQL image store. Android renders text and attached diagrams. Browser previews render KaTeX. Report status is available on demand in the learner app.

## Phase 3

Implemented configurable normal practice, server-timed exams, question palettes and review marks, partial and finalized results, learning analytics, bookmarks, wrong-answer review, and paginated history. The Android app has Burmese screens and restores saved exam state after reopening. The backend stores immutable question revision references and finalizes expired exams on access.

| Check | Result |
| --- | --- |
| Migration | Applied the Phase 2 and Phase 3 migrations over a populated Phase 1 fixture in disposable PostgreSQL. The existing publication, answer, result and report remained readable. |
| Backend | TypeScript build and lint passed. All 23 tests passed, including real PostgreSQL integration tests. |
| Admin | TypeScript and Vite production build passed. |
| Android | Debug and instrumentation APKs built. Six unit tests and four Compose component tests passed. Lint reported zero errors and 13 warnings. |
| Android emulator | The authenticated API 37 smoke test completed a practice question, saved a bookmark, and preserved an exam review mark through activity recreation. After a force-stop, the app restored the exam with 26 seconds remaining. The expired result showed one wrong and two unanswered questions. |
| Hosted | Requires configured Supabase, Render and Cloudflare projects. |

See the [Android guide](ANDROID_APP.md), [migration and recovery guide](DATABASE.md), and [verification checklist](TESTING.md).

## Phase 4

Implemented checksum-verified subject, topic and difficulty packs, Room-backed practice and session recovery, local history, bookmarks and review, and persistent WorkManager synchronization. Server receipts deduplicate uploaded events, and bookmark versions reconcile changes made on separate devices. Pack updates preserve saved revision history. Timed exams remain server-verified.

| Check | Result |
| --- | --- |
| PostgreSQL | Applied all four migrations over a Phase 1 fixture. Separately upgraded the populated Phase 3 test database and preserved both existing bookmarks and all nine sessions. |
| Backend and admin | Backend build and TypeScript check passed. All 24 backend tests passed, including PostgreSQL integration. Admin production build passed. |
| Android builds | Debug and instrumentation APKs built. Eight unit tests and eight instrumentation tests passed. Lint reported zero errors and 22 warnings. |
| API 37 emulator | Downloaded Mathematics, disabled both networks, practiced and bookmarked offline, and synced automatically after reconnecting. PostgreSQL recorded five receipts, one completed practice and one unfinished practice. Pack deletion preserved the completed result. A force-stop and cold reopen while offline restored the unfinished session with its answer draft ready to save. The online practice and timed-exam smoke test also passed. |

Hosted deployment, two-physical-device reconciliation, low-storage conditions, and long slow-network downloads were not verified. Backend tests verify republish and archive deltas. Installing the changed pack on a device after an admin republish remains a manual release check. Tests cover conflict reconciliation and ownership using PostgreSQL and controlled Android responses.

See the [offline design and event contract](OFFLINE_SYNC.md), [migration guide](DATABASE.md), and [testing checklist](TESTING.md).

For Phase 5, define a separate question eligibility rule and a verified server event source for ranked results before introducing ratings. Offline practice uses the public practice bank and records ordinary learning progress.

## Phase 5

Implemented official Myanmar-local daily exams, weekly archives, three ranked boards, season Elo, configurable leagues and achievements. Android reuses the timed exam engine and polls the visible leaderboard. The Competition desk schedules fixed protected question sets, reviews signals, records cancellation and invalidation reasons, and reconciles results.

| Check | Result |
| --- | --- |
| Migration | Applied all five migrations over a populated Phase 1 fixture in disposable PostgreSQL and verified the existing records. |
| Backend | All 29 tests passed, including live PostgreSQL checks for concurrent entry and submission, deadline grading, eligibility, cancellation, rating idempotency, immutable records and weekly aggregation. |
| Admin | TypeScript and Vite production build passed. |
| Android | Debug and instrumentation APKs built. Eight unit tests passed. Lint reported zero errors and 22 warnings. |
| API 37 emulator | Eight component, Room and sync tests passed. Three authenticated flows passed separately. The ranked flow covered rules, entry, timer, saved answers, confirmed submission, pending Elo and refreshed rank. The regression flows covered practice and timed exam recreation, and offline practice with sync after reconnecting. |

Hosted verification requires configured provider accounts. Event capacity is bounded at 200, reconciliation runs on access or an authorized request, and finalized results have no retroactive correction workflow. See [competition rules](COMPETITIONS.md), [Elo](ELO_RATING.md), [leaderboards](LEADERBOARDS.md), [security](SECURITY.md) and [deployment](DEPLOYMENT.md).

For Phase 6, start with explanations grounded in reviewed public practice revisions and evaluate Myanmar-language correctness and citations. Keep protected competitive content outside the tutor's retrieval scope.

## Phase 7

Implemented a standalone KBZPay payment portal, CMS verification and audit desk, payment and support RBAC, transactional entitlement grants, online and offline Premium access, and Android account status and support. The repository has no standalone Phase 6 chatbot implementation. The support surface uses deterministic FAQs and authenticated ticket escalation. Firebase remains the account provider.

See the [manual payment system](PAYMENT_SYSTEM.md), [verification procedure](PAYMENT_VERIFICATION.md), [Premium access and offline policy](PREMIUM_ENTITLEMENTS.md), [Google Play assumptions](GOOGLE_PLAY_COMPLIANCE.md), and [test procedures](TESTING.md).

| Local verification | Result |
| --- | --- |
| PostgreSQL | Applied all migrations to a fresh database and applied the upgrade over populated Phase 1 data on disposable PostgreSQL 18.6. The existing publication, selection, report and result remained readable. |
| Backend | Build, TypeScript check and all 40 tests passed. The integration suite used real PostgreSQL with simulated Firebase and evidence storage. |
| Web | Both production builds, four portal unit tests, and three portal/CMS Chrome tests passed. The browser used simulated provider and API responses. |
| Android | Debug, unsigned release and instrumentation APK builds passed. Ten unit tests and nine targeted instrumentation tests passed on API 37. A Compose test failed to attach on one combined run and passed when its suite was rerun separately. |

Hosted acceptance requires the Firebase, Supabase, Render, and Cloudflare Pages project configuration. The hosted private bucket, a real KBZPay transfer, and the final Google Play distribution build require their respective provider checks.

## Admin workflow verification

On November 19, 2026, the Windows worktree based on `8b447bc` added the ticket inbox and detail pane, assignment filters, shareable queue links, and Overview shortcuts to assigned work. The learner-facing support API keeps its existing response shape. [CMS guide](ADMIN_CMS.md) · [Admin API](API.md)

The Admin Firebase-mode build and TypeScript checks passed. All 11 Playwright tests passed in local Chrome using simulated Firebase and API responses. They covered inbox loading and assignment, mobile focus, reload and Back for queue links, Overview shortcuts, and existing question, support and payment workflows. Four payment unit tests and 41 non-database backend tests passed. The 71 PostgreSQL cases were skipped because the local Docker service was unavailable. Hosted staff acceptance remains pending.

## Admin account activity verification

On November 19, 2026, the isolated Windows release based on `77ef3c7` passed the backend build and TypeScript checks, the Admin Firebase-mode build, all 113 backend tests with PostgreSQL 17.11 and all 12 Chrome tests with simulated Firebase and API responses. The migration passed on a populated Phase 1 fixture. The tests covered daily deduplication, Myanmar midnight, profile access, account filtering and pagination. Hosted rollout is pending. [CMS guide](ADMIN_CMS.md#account-activity-and-directory)

## Offline result sync verification

On November 18, 2026, the Windows workspace built Reed Android 0.1.0, version code 1, for package `org.myanmarpractice.app.debug` from the working tree based on `8b447bc`. All 14 Android unit tests passed. The debug APK SHA-256 was `3575418fb14d2f979b39ee835366fd21de0fa5fb9811ea1e69ded69b8ec47080`.

All 14 targeted instrumentation tests in `OfflineRoomTest`, `OfflineSyncTest`, and `LearningScreensTest` passed on an API 37 emulator using AndroidJUnitRunner through ADB. They covered partial acknowledgments, conflict and account isolation, the sync labels and Help action, and existing Room upgrade and replay behavior.

The seeded backend flow and the signed beta build's physical-device restart and reconnect check remain pending. See the [private beta checklist](TESTING.md).

## Missed question retry verification

On November 18, 2026, the Windows workspace built Reed Android 0.1.0, version code 1, from the working tree based on `8b447bc`. The debug APK SHA-256 was `31026d9572b516726cb43dc3b53dbf8d438b9b692510af71f641685b38faf6b0`. The Android unit tests, backend type check and 41 non-database backend tests passed.

The backend applied all 12 migrations to disposable localhost PostgreSQL. Eight vertical-slice tests passed with the optional upgrade fixture skipped. The retry case covered unanswered selection, a new session, replay of the same request, ownership, completed-source validation and archive handling.

Five Room and Compose tests passed on an API 37 emulator after an initial runner startup timeout. They covered the one-tap button, its absence with zero eligible questions, and a fresh offline retry after reinstalling a pack.

Verify the online and airplane-mode flows with the signed beta APK and its deployed API. [Private beta checklist](TESTING.md)

## Android practice design verification

On November 19, 2026, the Windows workspace built Reed Android 0.1.0, version code 1, for package `org.myanmarpractice.app.debug` from the working tree based on `8b447bc`. The debug APK SHA-256 was `7d95033184982d79d1851ac229a08e9b22da30cc3f595e7cec0d6e4a1384accc`. All 14 Android unit tests passed, including the practice button and banner color contrast checks.

Android lint passed with zero errors. On an API 37 emulator, 15 focused learning, offline-control and navigation tests passed. The welcome test passed separately after a launcher dialog interrupted its first capture. App-window previews were reviewed for the practice action, selected answer states, the result illustration and the retry button. The previews used test questions.

Check the signed beta build on a physical phone for audio playback, silent and vibrate modes, and the fixed practice action on a long question. [Private beta checklist](TESTING.md)

## Education Academic palette and hosted APK

On November 19, 2026, the Windows workspace built hosted Reed Android 0.1.1, version code 2, for package `org.myanmarpractice.app.debug` from the working tree based on `8b447bc`. The APK SHA-256 was `ce35d58a5f68105306c837629797f63daa5fa0adf4e6c9a8819a1506ebfb3f96`. All 14 Android unit tests passed, including theme contrast.

Render readiness returned `{"status":"ok"}`. The generated Firebase settings matched the hosted web configuration, and the packaged APK contained the hosted HTTPS origin. The APK installed over the previous debug build on a physical LRA-AL00 and cold-launched to the learner home screen. A fresh password sign-in remains pending. [Hosted build procedure](ANDROID_BUILD.md)

## Account and leaderboard verification

On November 19, 2026, hosted Reed Android 0.1.2, version code 3, built from the Windows working tree based on `8b447bc`. The debug APK SHA-256 was `c63e95f05d920e4c1acca84b8ed05dd67f35a52b847e1b1fa1343fca870fd095`. All 14 Android unit tests passed. The APK installed over the existing debug build and cold-launched on a physical LRA-AL00.

Three Compose tests passed on an API 37 emulator. They checked bottom and side tab navigation and that the podium centers first place and shows each rank once, including when the list is shown in place of the podium.

Signed beta acceptance includes cancelling and confirming sign-out with a designated learner. [Private beta checklist](TESTING.md)

## Light-mode Liquid Glass and deep layer styling verification

On November 19, 2026, hosted Reed Android 0.1.6, version code 7, was built with `-PPRACTICE_API_DEBUG=https://reed-v0z7.onrender.com`. All 14 unit tests passed, including color contrast and WCAG thresholds. The APK was installed and verified on a physical Huawei Honor 30 Lite (`LRA-AL00` / `HMQNW20616003335`, Android 10).

The update enforces iOS-inspired Liquid Glass aesthetics exclusively in Light Mode while leaving Dark Mode 100% untouched:
- **Canvas & Backdrops**: Soothing tinted slate base (`#DFE6ED`) with ambient fluid radial lighting pools (cyan, indigo, amber) to eliminate flat glare and eye strain.
- **Thick Diffused Shadows**: 12dp–16dp elevation shadows (`ambientColor = 0x480F2544`, `spotColor = 0x600F2544`) lifting surfaces off the background.
- **Crystalline Specular Highlights**: 1.2dp multi-stop specular borders, top-edge reflection lines, and corner caustics.
- **Deepest Layers Covered**: Extended beyond overview tabs to quiz questions, option cards (A, B, C, D with selected states), persistent bottom question action dock, topic selection checkboxes, filter chips, review question items, offline catalog pack cards, leaderboard rows, and customer support chat bubbles.
- **Functional Integrity**: Normal practice question answering, grading, and session completion were tested live with backend synchronization. [Android app guide](ANDROID_APP.md)

## Help and chapter layout verification

On November 19, 2026, the Windows working tree based on `8b447bc` built Android 0.1.0, version code 1, for `org.myanmarpractice.app.debug`. The APK SHA-256 was `8ae719439c46534a8c0a1e227e24f1bb946bf7d0dc5577a49ca9460f87633b02`. Backend TypeScript and all 41 non-database tests passed. The 71 database-backed tests were skipped.

Android lint and all 14 unit tests passed. On a local API 37 emulator, the chapter selection and four support UI tests passed with sample data. The chapter test covered the default scope, selecting chapters and reaching Continue after scrolling. Support checks covered waiting, under-review and resolved states, staff replies, reload, pagination, and large Myanmar text. Visual previews covered the chapter chooser and the English light-mode and Myanmar dark-mode support cards.

The compact chapter heading was then verified on a rebuilt debug APK with SHA-256 `6a03b461b0d76dee0cd003388511772786a2b236452b9efbf5f233c71227932f`. Android lint, all 14 unit tests, and the focused chapter selection test passed. The emulator preview showed more checklist rows with Continue visible at the bottom.

On November 19, the same Android source was packaged for the hosted API as Reed 0.1.7, version code 8, for `org.myanmarpractice.app.debug`. All 14 unit tests passed. Android SDK tools verified the APK signature and package metadata. Inspection of its DEX confirmed the hosted Reed origin, Firebase email/password sign-in and refresh endpoints, and no loopback Reed API URL. The APK SHA-256 was `1bc3429790dd32bf3a87d8dedd2dfb8353118e65e9cd6aef044b85f2363d3ac5`. Fresh sign-in and installation of this exact build on physical hardware remain unverified.

## Everyday chat and Reed knowledge verification

On November 19, 2026, the Windows working tree based on `8b447bc` passed the backend build and TypeScript checks. All 14 migrations applied to a disposable PostgreSQL 18.6 database upgraded from the populated Phase 1 fixture. All 120 backend tests passed, including 61 support chat tests. The new cases covered learner opt-in, same-chat context, sensitive message filtering, published FAQ selection, named-topic access, request replay, shared token reservations, and a simulated provider 429.

The Admin production build passed. Android debug 0.1.0, version code 1, for `org.myanmarpractice.app.debug` passed all 14 unit tests. The five focused support UI tests passed on an API 37 emulator, including dismissing, accepting, and turning off everyday chat. The debug APK SHA-256 was `0691bfc31ec481082b8778a16f1434389b3fb4a3641686c8fb4842bc1d1418fb`.

The API checks used a mock provider. Live Groq inference, hosted deployment, and end-to-end acceptance on the intended beta build remain pending. [Phase 8 follow-up](PHASE8_AUDIT.md#november-19-2026-everyday-chat-follow-up) · [Provider configuration](AI_FREE_TIER.md)

## Myanmar copy verification

On November 20, 2026, Gemini in Google Antigravity reviewed the Myanmar copy in the Windows working tree based on `8b447bc`. Codex integrated the suggestions and checked the wording against the English resources and screen behavior. Android changed 89 Myanmar resource entries. All 469 resource keys and format placeholders matched across Myanmar and English.

Android debug 0.1.0, version code 1, built and passed lint, all 14 unit tests and 28 focused instrumentation tests on a local API 37 emulator. The tests covered sign-in layout, learner navigation, practice and results, offline controls, chapter selection, and support chat. Android SDK tools verified the debug APK signature. The APK SHA-256 was `21e9443899d87e8f26ecde8f6106267c88bca794fc6e0b7876bdc12cd7f09e1d`.

The Admin TypeScript and Vite production build passed. A local Edge session with simulated Firebase and API responses verified Myanmar rendering, the accessible language selector, the English switch and its persistence, the signed-in dashboard, and Premium entitlement labels in both language settings. Backend TypeScript and 43 non-database tests passed. An in-memory SQLite fixture verified the stock FAQ update guards, revision preservation and idempotence. PostgreSQL integration, hosted staff acceptance and physical-device acceptance on the signed beta remain pending. [Android learner guide](ANDROID_APP.md) · [Admin CMS](ADMIN_CMS.md) · [Support guidance](CUSTOMER_SUPPORT_AI.md) · [Phase 8 follow-up](PHASE8_AUDIT.md#november-20-2026-myanmar-copy-follow-up)

On November 20, the Windows working tree based on `8b447bc` also built the hosted debug APK `org.myanmarpractice.app.debug` version 0.1.8, version code 9. All 14 Android unit tests passed. The APK signature verified and matched the signer of the local debug build. Packaged checks confirmed the Render HTTPS origin, Firebase authentication configuration and updated Myanmar labels. The hosted APK SHA-256 was `dc03931cf57421cdc3d44f51ac8b3f3f4c29c07e16cb0c8b81e35f34ce26d108`. The public Render readiness endpoint returned HTTP 200. Installation and fresh sign-in on a physical device remain pending for this artifact.

The isolated Git candidate based on `f642158` rebuilt hosted debug 0.1.8, passed Android lint and all 14 Android unit tests, and passed the Admin build and Edge language and entitlement checks with simulated staff data. The backend generated Prisma Client, built successfully and passed all 43 non-database tests. The 78 PostgreSQL-backed tests were skipped in this run.

## Android KPay and support release verification

On November 29, 2026, the release worktree based on `f225320` preserved the difficulty API and schema for existing installations. The backend passed all 169 tests on PostgreSQL 17 after upgrading a populated Phase 1 fixture. Four focused payment browser tests passed in Edge with simulated responses. The debug unit and APK builds passed. [Rollout procedure](DEPLOYMENT.md#android-kpay-and-support-chat-rollout)

On the hosted release on November 29, Render deployed API and Admin commit `5ec5b6e`. Firebase released the Admin site at 10:50 Myanmar time. Both sites served the new JavaScript payment desk with Android review. The API readiness checks passed and the reference endpoint returned HTTP 401 without authentication. The existing screenshot portal returned HTTP 200. Supabase Prisma status was up to date after `20261120000000_support_myanmar_ui_copy` and `20261129020000_android_payment_reference`. A restricted pre-migration export passed the backup manifest and checksum checks.

The production database had zero active Premium packages and zero active KPay recipients. Configure both before accepting submissions. Authenticated end-to-end payment and chatbot acceptance remain open. Hosted debug APK 0.1.18 (19) passed unit tests, signature verification and the packaged API origin check. APK SHA-256 `d44b3b87d94060677beb98e9f52bd1ba8bcb4b6970f2ddad96c84e7c73509af6`. [API deploy](https://dashboard.render.com/web/srv-dbtbertckfvc73ec75u0/deploys/dep-dc5qf4u1egvs73ctrth0) · [Render Admin deploy](https://dashboard.render.com/static/srv-dbtc6jgae00c73aam3jg/deploys/dep-dc5qg6mc6qcc73a1u8mg)

## Profile photo server verification

On November 29, 2026, a Windows release checkout based on `1463888` applied the two photo migrations to disposable PostgreSQL 17 using a populated Phase 1 fixture upgraded through the Android KPay reference migration. The API build, type check and all 170 backend tests passed with PostgreSQL enabled. Authenticated tests covered owner isolation, upload validation, metadata removal, replacement and deletion. The Daily, Weekly and Elo tests covered optional thumbnails, sharing changes and compatibility with clients that omit the photo header. [API contract](API.md#profile-photos) · [Rollout](DEPLOYMENT.md#profile-photo-rollout)

On November 29, 2026, production Supabase applied `20261129000000_profile_photo` and `20261129010000_ranking_profile_photos` after verification of the restricted `quiz` backup. Prisma reported the schema up to date. Render deployed API commit `fa97830`. All three health endpoints returned HTTP 200. Unsigned photo GET, upload and visibility requests returned HTTP 401, and the hosted CMS origin passed the upload CORS preflight. KPay reference GET and POST still required sign-in. An authenticated upload on the physical Android 0.1.19 build remains to be verified. [Render deployment](https://dashboard.render.com/web/srv-dbtbertckfvc73ec75u0/deploys/dep-dc5u33ec6qcc73aetdh0)

## Free and Premium verification

On November 29, 2026, work based on local commit `8b447bc` verified the Android KPay and offline flows in the Windows workspace. Android debug 0.1.0 (1) built and passed 15 unit tests and five focused API 37 emulator tests covering the receiving number, quote submission, Room upgrades, and local offline accounting. APK SHA-256 `ca9602d9ca7303a8c52b15ac43d17b6a752da785d8c8902b6db2fb81e33a4366`.

The API build and type check passed. All 171 tests passed on fresh disposable PostgreSQL 17 with simulated Firebase and AI. The enabled-policy checks verified shared practice, exam and ranked charges, retry and concurrency, Myanmar midnight, signed offline leases, Free and Premium AI eligibility, quote stability after product and recipient changes, one approval grant, notice ownership and acknowledgement, and Free access after expiration. An earlier run hit a fixture transaction timeout while other builds were active. The final run used one worker and a fresh database.

The Admin production build and four payment browser tests passed in Edge with simulated providers. These checks covered holding an unmatched Android reference and approving it after verification, plus existing portal retry, reviewer permissions and approval. All four portal unit tests passed. The membership migration applied on disposable PostgreSQL 17 after both the populated Phase 1 upgrade and the 18-migration production baseline at `b9c70a2`. Production rollout and signed-device acceptance remain open. [Runbook](DEPLOYMENT.md#membership-policy-rollout)

## Production membership rollout

On November 29, 2026, Reed debug 0.1.20 (21) updated 0.1.19 in place on the Infinix X678B. The signed APK built from the Android working tree, passed 15 unit tests, and used the production Reed API and Firebase project. APK SHA-256 `1f841fce77d75f1f1f1359b722fce07b56c7c79ce50b2f7d09da8c8c4af1eb4e`.

Release checkout `ef18675` passed all 171 backend tests with PostgreSQL 17 and the existing production question contract. After verifying a restricted production backup, Prisma applied `20261129030000_membership_policy` and reported the schema up to date. The API and both Admin sites went live. All three API health probes returned HTTP 200, and both Admin sites served the hold-review interface. The signed-in phone showed the Free question balance and the active Sample Premium package with its configured KPay receiving number. Live payment approval and Premium AI with a designated account remain open. [Render API](https://dashboard.render.com/web/srv-dbtbertckfvc73ec75u0/deploys/dep-dc655ieq1p3s73cqqte0) · [Render Admin](https://dashboard.render.com/static/srv-dbtc6jgae00c73aam3jg/deploys/dep-dc655497lnhs73e1tje0)

## Admin payment review simplification

On November 29, 2026, the Admin production build at `1c5670c` passed the Vite build and five Windows Edge tests with simulated providers. Checks covered portal uploads, evidence review, Android hold and approval, reviewer permissions, and the self-submission message. The self-submission view also passed at 390 CSS pixels. Render and Firebase served the new payment bundle. The signed-in Render check opened the reported payment and confirmed the separate review view and collapsed history. [Render deployment](https://dashboard.render.com/static/srv-dbtc6jgae00c73aam3jg/deploys/dep-dc65j4gu01pc73ba2uh0)

## GitHub question import verification

December 1, 2026. The isolated Windows worktree `codex/github-question-import` started at `53f849da4f91b0d56eda203e95d52f3b7fb67ec9`, the checked `origin/main` ref. The original checkout was 12 commits behind with pending changes. The implementation uses the baseline question contract, including its default `MEDIUM` difficulty. Baseline `npm run build` and `npm test` passed 90 non-database tests, with 81 PostgreSQL tests skipped in that run. The migrated baseline passed 170 tests with `RUN_DB_TESTS=1` and one upgrade test skipped. The Admin baseline production build passed.

| Source selection | Source | Created | Already present | Invalid | Conflicts | Deferred |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Grade 11 Chemistry 3.1, first import | 74 | 55 | 0 | 0 | 0 | 19 |
| Grade 11 Chemistry 3.1, same selection again | 74 | 0 | 55 | 0 | 0 | 19 |
| Grade 11 Chemistry 4.1 | 81 | 56 | 0 | 0 | 0 | 25 |
| Grade 12 Biology 2.4, MCQ only | 24 | 23 | 0 | 1 | 0 | 0 |

The file fixture used committed blobs from source commit `7f63e7cd51cbf7ff6e982938bee3b011ed55ccf6`. The public GitHub request independently returned that commit and the 25 MCQ, 30 true/false and 19 fill-in-the-blank Chapter 3.1 items. The Chapter 3 whole-chapter and subsection sets matched on all 87 MCQ, 90 true/false and 50 fill-in-the-blank prompts and keys. A separate Chapter 4 comparison matched 89 MCQ, 105 true/false and 130 fill-in-the-blank prompts and keys. The 2.4 Biology fixture contained an unsupported control character. An additional simulated issue selection verified malformed and unavailable file reporting, conflicts, missing explanations, invalid keys, duplicate choices and deferred notes.

With disposable PostgreSQL 17.12, the import pilot ran from zero subjects, topics and questions after all 20 migrations. The actual first Super Admin CLI and CMS role delegation worked with fixture identities. Preview left the catalog untouched. An injected failure on the second draft rolled back the batch. A concurrent retry left 55 drafts and one receipt even after the mocked default branch changed. The learner API hid drafts, then served one first-option MCQ and both true/false values after separate approval and publication. Online grading, explanations, offline download and repeated sync passed from API fixtures.

Backend `npm run build` and `npm run lint` passed. The populated upgrade rehearsal ran `npm run test:phase-one-fixture`, `npm run db:migrate`, `npm run db:seed` and `npm test` with `RUN_DB_TESTS=1` and `RUN_UPGRADE_TEST=1`. All 181 tests passed. The focused empty-catalog run passed all 10 import tests. Vitest runs PostgreSQL test files sequentially to avoid conflicts between unrelated suites sharing the same schema. The import suite still sends simultaneous confirmation requests to PostgreSQL and checks their receipts and draft count.

The Admin `npm run build` passed. Windows Edge completed the empty-catalog walkthrough using live public GitHub, the local API and simulated Firebase identities. The check covered the 74-item preview, English and Myanmar views, a 390-pixel layout, the downloadable deferred-item report, the 55-draft receipt, a 20-draft submission, and separate approval and publication.

The local recovery rehearsal used PostgreSQL 17.12 `pg_dump` and `pg_restore`. A custom-format dump of the populated pilot's `quiz` schema restored into an empty database. Both sides matched on 20 applied migrations, two subjects, four topics, 177 questions, three publications, 122 drafts and five receipts. Account UUID and receipt contents checksums matched. Dump SHA-256 `e9d8cb12449860174d1f5024a50cb98ab0e6bc3e0a5326e162d6bec24e523079`.

Android `:app:testDebugUnitTest :app:lintDebug :app:assembleDebug :app:assembleDebugAndroidTest` passed, including 14 unit tests. The API 37 emulator passed 16 targeted UI and sync tests. The authenticated `LocalLearningFlowTest` and `OfflineFlowTest` were skipped without their opt-in learner credentials. The local debug APK SHA-256 was `2cdadb9ced6c7b812775b3f74a5c65d1172ccb1c85a4730268f7c9f7c6ae3919`. Hosted staging and signed-in acceptance on the intended physical device remain pending. [How to reproduce the pilot](TESTING.md#github-question-import-pilot) · [Rollout](DEPLOYMENT.md#github-question-import-rollout)

The change adds the Admin import screen, translations and Questions navigation, and updates the Admin stylesheet. The backend adds import controllers, contracts, GitHub retrieval and conversion, draft confirmation, Prisma models and the additive migration. The existing question service supplies initial draft creation and audit writes. The two import test suites and Vitest configuration cover the disposable rehearsal. [Admin screen](../admin-web/src/GitHubQuestionImport.tsx) · [Backend service](../backend/src/github-question-imports.ts) · [Migration](../backend/prisma/migrations/20261201000000_github_question_import/migration.sql) · [PostgreSQL tests](../backend/test/github-question-import.test.ts)

## Production GitHub question import rollout

December 1, 2026. Before migration, a consistent snapshot of the production Supabase `quiz` schema was exported and restored into an isolated, password-protected local PostgreSQL 17.12 instance. The restore matched the migration ledger, account mappings and publication IDs. The encrypted archive and checksum were retained in the restricted operations directory. The restored database successfully applied `20261201000000_github_question_import` before the live migration.

Production Supabase applied `20261201000000_github_question_import` from release `6f255d6f3e3e6b06c992d4e473bdeca04515be43`. Prisma reported all 20 migrations up to date. Both import tables were present. The database still had 88 questions, all published, and the import receipt table contained zero rows.

Render deployed the matching API and Admin at that commit and marked both live. Chrome returned a healthy response from `/health/ready` and HTTP 401 for the signed-out import history route. Firebase Hosting deployed only the Admin site. HTTP checks returned 200 for its HTML, release bundle and GitHub import module. [Release commit](https://github.com/AungPhyoeNaing/reed/commit/6f255d6f3e3e6b06c992d4e473bdeca04515be43) · [Render API deployment](https://dashboard.render.com/web/srv-dbtbertckfvc73ec75u0/deploys/dep-dc7c3195efls73ftj5ug) · [Render Admin deployment](https://dashboard.render.com/static/srv-dbtc6jgae00c73aam3jg/deploys/dep-dc7c4415efls73ftlm3g) · [Firebase Admin](https://reed-774b9.web.app/)

A separate Reed staging target was unavailable in the hosting accounts inspected. No physical device was connected. The hosted staging import, separate reviewer publication, and signed-in Android acceptance remain pending before the production content batch.

The Admin follow-up at `b9e3dc3` prefills Arkotthelegend/reference in the editable repository field. On December 1, 2026, the Admin build passed, Firebase Hosting returned the updated import bundle over HTTP 200, and Render marked the pinned Admin deployment successful. [Render Admin deployment](https://dashboard.render.com/static/srv-dbtc6jgae00c73aam3jg/deploys/dep-dc7g1qflot8c73bukfog) · [Firebase Admin](https://reed-774b9.web.app/)

## Admin bulk question and dashboard verification

On December 2, 2026, the Windows working tree based on `8b447bc` passed the Admin 0.1.0 production build (`index-CrYGnT41.js`) and the API build and TypeScript checks. All 172 API tests passed on disposable PostgreSQL 17.12 with the populated Phase 1 upgrade fixture. The new test verified batch authorization, self-approval rejection, valid approval and publication, stale-version rollback, replay protection, publication pointers, and per-question audit entries.

All 15 Playwright cases passed in Windows Edge 158 with simulated Firebase and API responses. The new case covered confirmation and cancellation, eligible rows, refresh after a stale revision, and publishing on a 390 CSS pixel viewport. Fixture previews covered Dashboard, Bulk Allow, and mobile Bulk Publish. The Questions layout fit 320, 390, 768, and 1360 CSS pixels. The Admin audit desk opened and displayed an approval entry in the same fixture. All four payment web unit tests passed.

Hosted rollout and acceptance with designated staff accounts are pending. [CMS guide](ADMIN_CMS.md#bulk-question-actions) · [API](API.md) · [Dashboard audit](PHASE8_AUDIT.md#december-2-2026-admin-dashboard-follow-up)

## Bulk question production candidate

On December 2, 2026, the isolated `codex/admin-bulk-production` checkout based on `28597c3` preserved the live question difficulty contract and the GitHub import workflow. Backend build and TypeScript checks passed. All 182 backend tests passed on disposable PostgreSQL 17.12 after applying the 20 existing migrations to a populated Phase 1 fixture. The suite covered authorization, atomic rollback, audit records and online and offline question use. All 15 Edge browser cases passed, and the Admin Firebase build and Hosting target validation passed with entry bundle `index-DQwM325E.js`.

The candidate needs no database migration. Production deployment is pending access to the Render deployment controls. Deploy and verify the API before publishing the two Admin sites. [Rollout](DEPLOYMENT.md#bulk-question-rollout)

## Production bulk question rollout

On December 2, 2026, Render deployed API and Admin commit `9ac54d9`. Firebase Hosting published the matching Admin bundle to `reed-774b9`. Both hosts served `index-DQwM325E.js` from a direct Questions link. Its SHA-256 was `82555bf0d2565deab63ce578153e37347f8bb2e3d764a5b9c94f22716aa8557e`. All three API health checks returned HTTP 200. Both batch endpoints returned HTTP 401 without sign-in and accepted CORS preflights from both Admin origins. [API deployment](https://dashboard.render.com/web/srv-dbtbertckfvc73ec75u0/deploys/dep-dc7grk59fdbs7397n0dg) · [Render Admin deployment](https://dashboard.render.com/static/srv-dbtc6jgae00c73aam3jg/deploys/dep-dc7gsje8bjmc73ds0ueg) · [Firebase Admin](https://reed-774b9.web.app/)

A signed-in Render Admin session opened the new Dashboard, followed the review shortcut, verified that selecting loaded rows capped the selection at 20, and cleared that selection. The GitHub import screen retained its default repository. The Approved queue was empty. Production approval and publication still need a designated test batch. The PostgreSQL and browser fixture tests exercised both writes. [Candidate verification](#bulk-question-production-candidate)

## Admin theme, dropdowns, and performance

On December 2, 2026, the Windows checkout based on bc06184 built Admin for Firebase Hosting and passed the Hosting target check. The build uses the current Android ReedPalette colors and subsets of the Inter and Noto Sans Myanmar fonts. The Desktop and 390-pixel fixture previews were inspected in Microsoft Edge. The layout fit 320, 390, 768, and 1360 CSS pixels.

All 16 Edge browser cases passed with simulated Firebase and API responses. The new case covered the system theme, saved override, keyboard queue changes, long subject and topic names, and queue navigation while the catalog request was delayed. It also confirmed that Dashboard skips the catalog call and Questions opens without another Dashboard request. The gzipped entry JavaScript decreased from 140.33 kB to 125.52 kB in the Vite build. Optional desk chunks load on navigation.

Admin commit 1a433a8 went live on Render and Firebase Hosting on December 2, 2026. Both sites served the same entry index-IETqEjn-.js and the matching local WOFF2 fonts. The signed-in Render smoke check opened More filters in dark mode and found nine choices in the native Subject dropdown. It then returned to Dashboard. The existing free-tier API can still delay the initial authenticated response after idling. [Render deployment](https://dashboard.render.com/static/srv-dbtc6jgae00c73aam3jg/deploys/dep-dc7h6kl6e07s73f63vsg) · [Firebase Admin](https://reed-774b9.web.app/)

## Admin startup loading screen

On December 2, 2026, the Admin build based on 4eda0ba added a branded startup screen with separate session, connection and Dashboard messages. After 1.5 seconds, an extended connection or Dashboard wait shows practical English or Myanmar tips. Tips rotate every nine seconds and can be paused. The screen follows live request state and exits to the dashboard or its existing Retry action. No change to the API is required.

The production-mode build and Hosting configuration check passed. All 17 Edge browser cases passed with simulated Firebase and API responses. The new case held the account and Dashboard requests separately, then verified phase changes, pause, success, failure and retry.

On December 2, 2026, Render and Firebase Hosting deployed Admin commit 1e0749e. Both public Admin hosts returned the matching index-CmhTquMt.js entry bundle. [Render deployment](https://dashboard.render.com/static/srv-dbtc6jgae00c73aam3jg/deploys/dep-dc80gquc6qcc73dru4dg) · [Firebase Admin](https://reed-774b9.web.app/)

## Android chat language and image zoom

On December 3, 2026, Android debug 0.1.0 (1) from the Windows working tree based on `8b447bc` built successfully. All 15 unit tests and 12 focused instrumentation tests passed on the API 37 Medium Phone emulator. The Compose checks covered switching the chat reply language in both directions while the draft and transcript stay visible, pinch zoom and double-tap reset on the profile photo, and the zoom buttons on an owned Premium cover without selecting the plan. Debug APK SHA-256 `e39dd9f3c58a5a2b4e077751128833441a5bf86b60bdbb3129d1f946ad3aa4c4`. Signed-in device checks of replies against the hosted API remain open. [Android learner guide](ANDROID_APP.md#account-access-and-support) · [Support acceptance](CUSTOMER_SUPPORT_AI.md#manual-android-check)

## Looping study loading

On December 2, 2026, Windows Android debug 0.1.0 (1) from the working tree based on `8b447bc` assembled with the repeating bot animation and bilingual encouragement. All 15 Android unit tests and 47 local support tests passed. APK SHA-256 `80de0fe1648c0636f450a48f20701ce1f299eaa40bc1ef40aaa23ad029f234bc`. [UX audit](ANDROID_UX_AUDIT.md#looping-study-loading)

On the API 37 Medium Phone emulator, all five loading-screen Compose tests passed. They covered the two-second threshold, remaining visible across two loop periods, completion, dismissal, theme changes and Myanmar loading text.

On December 2, 2026, hosted debug 0.1.25 (26) built with the Render API and local Firebase configuration. It updated 0.1.24 in place on the Infinix X678B running Android 14. ADB verified the installed version and a successful cold launch. APK SHA-256 `8af6426691677bb3edcca5f8377bbb42322ac62ed70661259125406dc9b2af2e`.

## Study break theme

On December 1, 2026, Android debug 0.1.0 (1) from the Windows working tree based on `8b447bc` built with the full-screen study break wired to Reed’s app theme. All 15 Android unit tests passed. APK SHA-256 `d5189da1ba3b083688ca3155d18cd8d9ea9d88e7aa490516e7fe23cc33f95c64`. [UX audit](ANDROID_UX_AUDIT.md#full-screen-study-break)

All five loading-screen Compose tests passed on the API 37 Medium Phone emulator. The theme regression test captured the canvas in light mode, switched themes while the study break was open and matched the dark canvas to Reed’s palette.

On December 2, 2026, hosted Android debug 0.1.24 (25) updated 0.1.23 in place on the Infinix X678B running Android 14. ADB confirmed the installed version and a successful cold launch.

## Full-screen study break

On December 1, 2026, Android debug 0.1.0 (1) assembled from the Windows working tree based on `8b447bc`. All 15 Android unit tests and all 47 local support tests passed. Android lint reported zero errors and 44 warnings. APK SHA-256 `1ea79844d3efa2727a8a79d6afed76bac44596793a4902a2047a2386d847209c`. [Learner guide](ANDROID_APP.md#longer-loading-waits) · [UX audit](ANDROID_UX_AUDIT.md#full-screen-study-break)

On the Android API 37 Medium Phone emulator, five focused Compose tests passed. They verified timing, manual dismissal, completion while a hint is open, Myanmar controls, and the launch screen. Original-palette emulator captures show the English challenge, its hint, and the Myanmar challenge. Comparing the bot at two animation times showed motion with Android animations enabled and identical bot pixels with animations disabled. Physical-device frame pacing and signed-beta acceptance remain open. [Emulator captures](screenshots/2026-12-01-full-screen-study-break.jpg)

## Android History filters

On November 29, 2026, hosted Android debug 0.1.23 (24) built from the Windows working tree based on `8b447bc`. Android unit tests passed. An in-place installation and app launch succeeded on the Infinix X678B. A focused Compose test on the phone verified combined mode and Myanmar-date filtering, result row selection, and older-page availability with fixture sessions. Live account history and offline paging remain to be exercised. The local support suite passed 47 tests. The integration support chat suite skipped its 61 tests in this run. [History navigation audit](ANDROID_UX_AUDIT.md#history-navigation)

## Support chat current feature verification

On November 29, 2026, the Windows working tree based on `8b447bc` passed the backend build, TypeScript lint, and all 170 tests. The PostgreSQL 17 fixture started with populated Phase 1 records and applied migrations through `20261129020000_android_payment_reference`. Firebase and the AI provider used test doubles.

Twenty-two English and Myanmar workflow prompts returned built-in guidance with AI Assist both off and on, with zero provider calls. Three labeled payment-reference examples were omitted from chat history. Authenticated tests distinguished directions from account lookup, returned an Android review when a newer portal review existed, and denied cross-account disclosure. Hosted and Android-client acceptance remain pending. [Feature audit](chatbot-implementation-report.md#november-29-2026-feature-refresh) · [Manual acceptance](CUSTOMER_SUPPORT_AI.md#manual-android-check)

## Android KPay reference verification

On November 29, 2026, the Windows working tree based on `8b447bc` passed all 145 backend tests on disposable PostgreSQL 17 after installing the populated Phase 1 fixture and applying all migrations. The new payment case verified authenticated and owner-scoped submissions, retry behavior, reviewer matching, one grant after concurrent approvals, rejection feedback, and receipt reuse protection across the portal and Android. Both stock review FAQs updated to version 2.

The Admin CMS and portal Firebase-mode builds passed. Local Edge passed four focused browser tests using simulated provider and API responses, covering portal upload retry, screenshot approval, reviewer permissions and rejection, and Android reference approval. The portal’s four unit tests passed. Android debug 0.1.0, version code 1, passed 15 unit tests and the targeted submission and retry UI test on the Medium Phone API 37 emulator. Beta and release variants assembled, with reference submission enabled for debug and beta. Debug APK SHA-256 `1746f5d068b721fee16143ce0379a169cf5fdeaf7e0e749da02243dac203a17c`.

Hosted approval and verification on a signed private beta with designated accounts remain pending. [Android learner guide](ANDROID_APP.md#account-access-and-support) · [Reviewer guide](PAYMENT_VERIFICATION.md) · [Beta audit](PHASE8_AUDIT.md#november-29-2026-android-kpay-and-support-deployment)

## Ranking photo verification

On November 29, 2026, the Windows working tree based on `8b447bc` passed all 144 backend tests with simulated Firebase authentication on disposable PostgreSQL 17. The schema upgraded from the populated Phase 1 fixture through `20261129010000_ranking_profile_photos`. The tests checked private defaults, opt-in thumbnails on Daily, Weekly and Elo boards, opt-out, stale consent, and photo replacement through both current and earlier write paths. The English and Myanmar support prompts passed.

Android debug 0.1.0 (1) passed all 15 unit tests and seven focused API 37 emulator tests. The emulator covered the sharing switch, shared photos on the podium and ranking rows, and fallback when a shared photo disappears. Lint reported zero errors and 43 warnings. The debug APK SHA-256 is `071ff317b4ee9727193538c3531ceb0fd9c0e7e819ae5a061e2860f90d00cd61`. Hosted verification with two designated accounts and a signed beta APK remains pending. [Leaderboard behavior](LEADERBOARDS.md) · [Rollout](DEPLOYMENT.md#profile-photo-rollout)

## Profile photo verification

On November 29, 2026, the Windows working tree based on `8b447bc` built and type-checked the API. All 142 backend tests passed on disposable PostgreSQL 17 upgraded from the populated Phase 1 fixture through `20261129000000_profile_photo`. The new HTTP test used simulated Firebase authentication and verified owner isolation, upload validation, metadata stripping, concurrent replacement and repeat deletion. English and Myanmar support prompts used the built-in guide. A rerun during the Android build hit database setup and test timeouts. The final run with one Vitest worker and a 30-second test timeout passed all 142 tests. [API contract](API.md#profile-photos) · [Database migration](DATABASE.md#profile-photos)

Android debug 0.1.0 (1) passed all 15 unit tests. The initial API 37 emulator run passed the 18 navigation and screen regressions and the photo controls check. Its image preparation test exposed lost detail in wide crops. After adjusting sampling, both focused photo tests passed on the same emulator. The rebuilt debug APK passed signature and manifest checks and requests no shared photo-library permissions. Lint reported zero errors and 43 warnings, including three suggestions in the photo preparation code for AndroidX EXIF and Kotlin bitmap APIs. APK SHA-256 `4e576073d0bbd3a23b824e7327f452e46ef230c5e26167d3cbb37a00c87769e7`. [Learner guide](ANDROID_APP.md#account-access-and-support) · [Test checklist](TESTING.md#manual-local-or-hosted-checklist)

Both web apps passed their local Firebase-mode builds and Hosting configuration checks. Public HTTPS checks returned HTTP 200 from the current Render API health endpoint and Render Admin CMS. Both Firebase Hosting domains timed out from the Windows workspace. Provider dashboard usage and private bucket access were outside the public checks. [Hosting inventory](DEPLOYMENT.md) · [Storage and capacity](INFRASTRUCTURE_LIMITS.md#storage-layout-and-capacity)

## Premium Gold dark mode refresh

On November 28, 2026, Windows debug build 0.1.0 (1) for `org.myanmarpractice.app.debug`, from the working tree based on `8b447bc`, assembled and passed all 15 unit tests. Lint reported zero errors and 38 warnings. The palette tests check 4.5:1 text contrast on the lightest and darkest combinations of the translucent featured panels and navigation. They also check the contrast of the theme toggle icon. The debug APK SHA-256 is `4d1fdba275203f7ba5d2b5401c3c3afbe3f969888507b18d6efc8b67cc2641a4`. [Android UX audit](ANDROID_UX_AUDIT.md#dark-mode-refresh)

The API 37 emulator reported startup timeouts for system processes and ended the instrumentation run before any tests ran. An isolated preview APK from the same working tree, `org.myanmarpractice.app.darkpreview` version 0.1.0 (1), passed all 19 focused tests on the Infinix X678B running Android 14 (API 34). The tests covered the Today practice action in both themes, bottom and rail navigation, practice and result states, the timed exam header at 160% text size, and sign-in after rotation. The preview APK SHA-256 is `8905a8272456012f2578dd52aae739a21254edadea9867e99f188117ece9768a`.

The Today fixture was rerun on the same phone after matching its heading color to the app. The focused test passed, and the English Today fixture and running Myanmar sign-in screen were visually reviewed on the phone. [Today capture](screenshots/2026-11-28-premium-gold-dark-today.png)

Later on November 28, Windows built hosted debug 0.1.14 (15), package `org.myanmarpractice.app.debug`, from the working tree based on `8b447bc`. All 15 unit tests passed. APK Signature Scheme v2 and the packaged Render HTTPS origin verified, and the Render health endpoint returned `ok`. The APK SHA-256 was `c49b544402a648ef5737c69c7b4f53cb986050c901a8e3d2589e6dff55d98f62`. On the Infinix X678B running Android 14, ADB upgraded hosted debug 0.1.13 (14) in place, confirmed 0.1.14 (15) was installed, and cold-launched the app successfully.

## Premium Gold Android presentation

On November 27, 2026, the first Windows debug build of the Premium Gold presentation passed all 14 unit tests and assembled both the app and instrumentation APKs. Lint completed with zero errors and 38 warnings. The local debug build was version 0.1.0, version code 1, package `org.myanmarpractice.app.debug`, on the working tree based on `8b447bc`. Its APK SHA-256 was `d41c22f291574f9fec76781da4403a37f92991c99fd0d9eec6ae5f186eab3278`.

The first API 37 Medium Phone emulator run at 1080 × 2400 and 420 dpi passed 31 tests. Three seeded API flows skipped because a seeded learner and API were unavailable. The sign-in rotation test reproduced the earlier timeout waiting for the software keyboard. English chapter, graded-practice and result fixtures were captured for visual review. [Premium Gold UX audit](ANDROID_UX_AUDIT.md#premium-gold)

The revised debug APK on the same base and version has SHA-256 `e99a0807409188be2d1ccc0c350614bdee7b25013b206c50dbd4b82cce71ba66`. The app and instrumentation APKs assembled, all 14 unit tests passed again, lint reported zero errors and 38 warnings, and `apksigner` verified the debug APK's v2 signature. The English and Myanmar resources each contain the same 471 string identifiers. The follow-up emulator run used a 720 × 1600 display override at 280 dpi and system dark mode. The targeted checks passed for touch-driven sign-in rotation and for the exam timer and question list at 160% text size.

The full follow-up suite passed 33 tests and skipped three credentialed flows for seeded practice and exams, ranked competition, and download-to-sync. It covered tab navigation, chapter selection, graded practice, result review, ranked standings, local offline Room behavior, pickers, and the support interface. Hosted service checks, TalkBack traversal, physical-device performance and signed-beta acceptance remain open. [Preview captures and audit](ANDROID_UX_AUDIT.md#premium-gold)

### Hosted Infinix install

On November 27, 2026, Windows built hosted debug 0.1.12, version code 13, from the working tree based on `8b447bc`. All 14 unit tests passed. The APK signature verified, the package included the Render HTTPS origin and Firebase client configuration, and Render readiness returned HTTP 200. APK SHA-256 was `95ea99b0a7daf9842025899459e268b826538c82a029bd706957010e4138a859`.

A fresh ADB install on the Infinix X678B running Android 14 succeeded. The installed package reported 0.1.12, cold launch completed, and the two sign-in fields appeared. Signed-in acceptance remains open.

### 90 Hz display verification

On November 27, 2026, Windows built hosted debug 0.1.13, version code 14, from the working tree based on `8b447bc`. All 14 unit tests passed, and lint finished with zero errors and 38 warnings. The APK signature, packaged Render HTTPS origin and Firebase client configuration verified. APK SHA-256 was `af8f2dd233e8c73aad18137ec8157dd6ebd0598a260914557fcc7a2cb86b4c0f`.

The in-place update installed on the Infinix X678B running Android 14. Android reported display mode 2 and a 90 Hz render rate at 1080 × 2400 during cold launch to Reed's sign-in screen and after reopening Reed from the home screen. The home screen used mode 1 at 120 Hz between the two Reed checks. [Learner guide](ANDROID_APP.md#connectivity-and-display)

## Android usability and sound

On November 20, 2026, hosted debug 0.1.9 (10) built from the local Windows working tree, passed 14 unit tests and completed lint with 25 warnings. Android SDK tools verified the APK signature. On an API 37 medium-phone emulator, 27 of 28 selected instrumentation cases passed. A focused sign-in rotation rerun again timed out waiting for the password keyboard. The app packages six sound effects, including three new regular-practice cues. [Measurements and scope](ANDROID_UX_AUDIT.md) · [Acceptance gaps](PHASE8_AUDIT.md#android-usability-and-sound)

The roadmap tracks the next milestones and links to their verification results. The entries below record earlier implementation and testing. [Development roadmap](ROADMAP.md)

## Private beta readiness verification

On November 19, 2026, the Windows workspace based on `8b447bc` built Reed Android 0.1.0 (version code 1). Android lint and all 14 unit tests passed. The debug and instrumentation APKs built successfully. The unsigned `org.myanmarpractice.app.beta` APK had SHA-256 `5ab94465c6952153c89f924bef4116425db99a7685706bed28155898ce0841e1`.

On the local API 37 emulator, AndroidJUnitRunner discovered 31 instrumentation tests. The first run passed 26, skipped three seeded-account flows, and exposed two test assertion issues. After placing the Today fixture in its normal vertical layout and identifying the Wi-Fi switch by its visible label, all seven tests in those two classes passed on rerun. The debug APK SHA-256 was `554d27b80c24f6366250df65189469fa4c99e44f891e4d98e231b451eef9c154`. The rebuilt instrumentation APK SHA-256 was `ed020fbb64138c921e96daaf77c9f2912aceff09e31b23fb055196ab7da0575a`.

Backend TypeScript and 41 non-database tests passed. The 71 database-backed tests were skipped in this run. Local checks parsed the Platform CI YAML and verified the Bash syntax of the emulator setup and release steps.

The GitHub emulator and protected signing jobs need a run from the candidate commit. Record the signed artifact’s metadata and complete the physical-device and live diagnostics checks before distribution. [Phase 8 follow-up](PHASE8_AUDIT.md#november-19-2026-private-beta-readiness-follow-up) · [Private beta checklist](BETA_TESTING.md#release-checklist)

## Full hosted Android 0.1.19 build

On November 29, 2026, hosted debug 0.1.19 (20) was built from the full Android working tree based on `8b447bc`. It includes the recent navigation and result review, dark mode, loading tips, profile and ranking photo controls, chapter selection without difficulty, and KPay submission. All 15 Android unit tests passed, and the APK signature and packaged Render API origin verified. APK SHA-256 `b79ff7f82e6c7b0c57090b0345fdd1c2202f7180542cc238dd1c5c4bb0f606ae`.

ADB updated the Infinix X678B in place from 0.1.18 (19). The installed APK matched the build digest and cold-launched successfully. The signed-in launch showed the new Today, Study and Account navigation. Account displayed Add profile photo, and Account access showed Submit a KPay payment with the no-packages message from the hosted service. The hosted photo route returned HTTP 404 and photo upload and ranking thumbnails remain pending server rollout.

## Profile photo server rollout

On November 29, 2026, production Supabase applied `20261129000000_profile_photo` and `20261129010000_ranking_profile_photos` after verification of the restricted `quiz` backup. Prisma reported the schema up to date. Render deployed API commit `fa97830`. All three health endpoints returned HTTP 200. Unsigned photo GET, upload and visibility requests returned HTTP 401, and the hosted CMS origin passed the upload CORS preflight. KPay reference GET and POST still required sign-in. An authenticated upload on the physical Android 0.1.19 build remains to be verified. [Render deployment](https://dashboard.render.com/web/srv-dbtbertckfvc73ec75u0/deploys/dep-dc5u33ec6qcc73aetdh0)

The Windows release checkout based on `1463888` also passed the API build, type check and 170 tests on PostgreSQL 17 upgraded from the populated Phase 1 fixture with the KPay migration already applied.

## Question difficulty removal

The November 28 workspace rehearsal removed difficulty from the Android practice, exam, and offline setup screens. The local rehearsal also evaluated removing difficulty from the API and database. The December 3 integration retains the deployed API contracts, offline pack IDs, GitHub import and stored difficulty values.

## Focused Android navigation

On November 28, 2026, Windows built hosted Android debug 0.1.17 (18), package `org.myanmarpractice.app.debug`, from the working tree based on `8b447bc`. APK signature verification and the packaged hosted HTTPS origin check passed. The APK SHA-256 is `13f8121a318e279a8e87a43cf29a1bc73d48cd03783738a08b0d5ed231ed2951`. All 15 Android unit tests passed. Lint reported zero errors and 40 warnings. Backend type checking and 35 support tests passed. The 61 database-backed support chat tests were skipped. [UX audit](ANDROID_UX_AUDIT.md#focused-mobile-navigation) · [Learner guide](ANDROID_APP.md)

The initial local API 37 emulator run passed 29 of 30 focused UI tests. The remaining test exposed a crash when switching result tabs. After separating Summary and Questions state, the rebuilt APK passed the result navigation and offline sync status tests on the same emulator. Visual review used a 360 dp question review fixture. Physical phone testing was deferred at the learner's request. [Question review capture](screenshots/2026-11-28-question-review-tabs.png)

## Delayed study encouragement

On November 28, 2026, hosted Android debug 0.1.16 (17), from the working tree based on `8b447bc`, passed 15 unit tests. Lint completed with zero errors and 38 warnings. On an Android 14 Infinix X678B, two Compose tests verified the two-second threshold, immediate clearing, cancellation of short waits and manual dismissal during ongoing loading. The signed debug APK updated 0.1.15 in place and cold-launched successfully. APK SHA-256 `03fdb3d23feb89fb53bf46c3c4a9b801e34d65d3efdfeaa7318d9f12e4140097`. [Learner guide](ANDROID_APP.md#longer-loading-waits) · [UX audit](ANDROID_UX_AUDIT.md#delayed-study-encouragement)

## Binance-inspired Android palette

On November 28, 2026, hosted debug 0.1.15 (16) from the working tree based on `8b447bc` applied yellow `#FCD535` actions, `#F0B90B` pressed actions, charcoal surfaces and neutral-gray glass layers across Android. Light mode uses yellow primary buttons with dark text and neutral surfaces. All 15 unit tests passed. APK signature verification passed. The APK SHA-256 is `0f26cf501bd7848bb766217c68d8f41b5da37cff2b58f82bc8a35a68304674fa`. The Infinix X678B accepted the in-place update and cold-launched successfully. Visual review covered the authenticated Today screen on that phone. [Learner guide](ANDROID_APP.md)

## Chapter access verification

On December 10, 2026, the Windows working tree based on `4e87dd7` applied all migrations to a fresh disposable PostgreSQL instance. The backend suite passed 252 tests. The legacy Phase 1 fixture check was skipped. Integration tests covered the eleventh Free practice attempt, later chapter locks, offline pack and sync authorization, KPay approval with a simulated transfer, expiry and revocation, curriculum eligibility, and ranked entry with an exhausted legacy allowance. The Admin CMS production build and backend type check passed. Android debug build 37 (`chapter-access-local`) passed 21 unit tests and five focused instrumentation tests on the API 37 Medium Phone emulator. The device tests covered the locked chapter upgrade prompt, unlimited offline practice, old pack blocking, Premium permit expiry, and local Room migration.

Before release, confirm the Chapter 1 mappings in the hosted catalog across all three grades and both subject combinations, then verify the signed beta APK against that release. Existing learners should sync queued offline activity before rollout and download the chapter-aware packs after updating. [Deployment steps](DEPLOYMENT.md#membership-policy-rollout)

### Hosted catalog and signed beta readiness

On December 10, 2026, Render API `/health` and `/health/ready` returned HTTP 200. The Render Admin catalog bundle `Catalog-Dnz_-HxG.js` returned HTTP 200 and did not include the new chapter number field. The Firebase Admin request timed out. The GitHub `main` ref was `4e87dd7`, and the chapter access migration was still local and untracked. These checks verified service readiness and a release mismatch. They did not establish Grade 10, 11, or 12 chapter coverage in production.

The local beta package `org.myanmarpractice.app.beta` was version `0.1.0-beta` (1). `apksigner verify` rejected it as unsigned. The other available hosted APKs used the debug package ID. Signed beta Free and Premium acceptance remains pending a matching hosted release and a signed private beta artifact. [Rollout](DEPLOYMENT.md#membership-policy-rollout) · [Signed beta CI](ANDROID_BUILD.md)

### Production chapter mapping and signed candidate

On December 10, 2026, the production API was serving Render commit `4e87dd7`. PostgreSQL 17.11 applied `20261210000000_chapter_access` after verification of the private `quiz` backup and migration ledger. The backup SHA-256 was `cd23a5e4bab5e47930d772e8b3eae3fd34df583186c787c8c6ff02e777967dcd`. Prisma reported the schema up to date.

The hosted database has Chapter 1 topic mappings for all 21 combinations of grade and subject, including both electives. Grade 10 has 224 published Chapter 1 practice questions across all seven subjects. Grades 11 and 12 had zero published general-practice questions. There were zero published later-chapter practice questions across all grades. The ranked bank was excluded from these counts.

The production CMS imported 858 practice drafts in 16 receipts from [the approved source at `7f63e7cd51cb`](https://github.com/Arkotthelegend/reference/tree/7f63e7cd51cbf7ff6e982938bee3b011ed55ccf6). A receipt-scoped operation mapped and audited 13 topics created after the migration. One Grade 12 Myanmar poetry topic awaits confirmation of its chapter number. The explicitly numbered Grade 12 Myanmar speaking topic supplies the Chapter 1 mapping. The CMS moved 756 ready drafts to **In Review**. The remaining 102 need explanations, including every question in the mapped Grade 12 Myanmar speaking batch. Production access rules remain on the previous release until publishable content is available across all grades and there is a later chapter for the upgrade test.

The release worktree based on `4e87dd7` passed 244 PostgreSQL-backed backend tests with one Phase 1 fixture test skipped. The Admin production build, Android unit tests, and Android beta compilation passed. Signed beta `0.1.37-beta` (38), package `org.myanmarpractice.app.beta`, installed and launched on the API 37 Medium Phone emulator. The APK verified under signature schemes v2 and v3. Certificate SHA-256 `cfe2faa045282d4af4ce6be83b2e1f71da0247a05e66f4652998bae2538df5a0`. APK SHA-256 `f94f1e6d0101905a1948653b2e614271b577109f200ba4ae6a96d829b7337eae`. The signed APK was built locally with the newly authorized private-beta key. The production Free and Premium behavior checks are pending content publication and deployment of the candidate API and Admin builds.

### December 10, 2026 chapter access production rollout

- **Publication.** Added 102 missing explanations. The audited CMS workflow published 281 reviewed questions from the 858-question import. All imported questions now have explanations. Publication is pending for 567 questions in review and 10 Grade 12 Myanmar poetry drafts with an unconfirmed chapter mapping. The review queue includes ranked-bank duplicates and items needing answer or wording verification. [Question source](https://github.com/Arkotthelegend/reference/tree/7f63e7cd51cbf7ff6e982938bee3b011ed55ccf6)
- **Production.** Render deployed release commit `20164bb`. The API returned HTTP 200 on `/health`, `/health/live` and `/health/ready`. Render Admin and Firebase Admin both served `index-B1DVAgLT.js` and the chapter-aware `Catalog-DvV6h90k.js`. [Release commit](https://github.com/AungPhyoeNaing/reed/commit/20164bbeffef1340c9237e6cb8466577797623db) · [Render Admin](https://reed-admin.onrender.com/) · [Firebase Admin](https://reed-774b9.web.app/)
- **Free catalog.** Signed-in requests across both subject combinations in each grade returned unlocked Chapter 1 topics in all 21 grade and subject combinations. Production has 492 published Chapter 1 practice questions, with 224 in Grade 10, 125 in Grade 11, and 143 in Grade 12. Grade 10 Biology Chapter 2.1 has 13 Premium questions. The API returned 11 questions for an 11-question Free request and HTTP 404 when the same learner attempted to start a locked chapter directly.
- **Signed beta.** On the API 37 Medium Phone emulator, a Free learner signed in using `0.1.37-beta` (38), selected Grade 10 Biology Chapter 1.2 and reached **Question 1 / 20**. Chapter 2.1 showed a Premium lock and opened the upgrade prompt. **Upgrade to Premium** opened **KPay payments** with two packages, and selecting a package displayed the transaction-reference form. Live transfer, staff approval and the resulting Premium unlock in the signed app are pending. The PostgreSQL suite exercised approval and entitlement with a simulated transfer. [Release audit](PHASE8_AUDIT.md#december-10-2026-chapter-access-production-acceptance)

### December 11, 2026 signed beta Google sign-in

Registered org.myanmarpractice.app.beta with its SHA-1 and SHA-256 signing fingerprints in Firebase project reed-774b9. On a physical Infinix X678B, Google sign-in returned to the login screen before registration. After registration, the same installed signed beta 0.1.37-beta (38) from 20164bb completed Google sign-in and opened Today with the Grade 10 Economics profile.

### December 11, 2026 admin sales overview

The Windows working tree based on `14d281c` passed the API build and type check and the Admin CMS production build (`index-CcCv9CY4.js`). All 13 payment tests passed on fresh PostgreSQL 17.12 after application of all 28 repository migrations. The report test covered Superadmin authorization, both submission methods, repeated buyers, historical names and prices, the Myanmar midnight boundary, undated approvals, an empty period, and pagination.

Local Edge checks used simulated authentication and API responses. The English desktop and Myanmar mobile-sized sessions opened Sales overview from the Dashboard, applied a custom period, selected a plan, advanced to the next page, opened an approved record, and returned to the same filters and page. [Audit](PHASE8_AUDIT.md#december-11-2026-admin-sales-overview)

### December 11, 2026 admin sales overview production rollout

- **API.** Render deployed `36fc602` first. All three health endpoints returned HTTP 200. The sales endpoint returned HTTP 401 without sign-in. CORS preflights returned HTTP 204 for both hosted Admin origins. [Render API deploy](https://dashboard.render.com/web/srv-dbtbertckfvc73ec75u0/deploys/dep-dce2j5favr4c738m7gvg)
- **Admin CMS.** Render and Firebase both served the release HTML and byte-identical `index-B0ZomMLx.js`, `PaymentSales-BCOcual4.js` and `PaymentDesk-C_8Nx3qW.js`, verified against the local Firebase-mode build. Firebase deployed the Admin Hosting target. [Render Admin deploy](https://dashboard.render.com/static/srv-dbtc6jgae00c73aam3jg/deploys/dep-dce2ju0n74is738qv7mg) · [Firebase Admin](https://reed-774b9.web.app/)
- **Superadmin.** The existing session on Render Admin loaded all three monthly dashboard metrics, opened **All time** in **Sales overview**, and verified a plan drill-down. An existing approved payment opened from the report, and **Back to payments** restored the report and selected period. The check made no payment changes. On Firebase Admin, a signed-in Superadmin verified the Dashboard summary, opened the sales report, selected **All time** and a plan, opened an existing approved payment, and returned to the same report and filters without changing the payment.
