# Reed development roadmap

## Specialist admin roles rollout, December 30, 2026

Replaced the legacy `ADMIN` role with four single-role specialist assignments (`SUPER_ADMIN`, `QUESTION_EDITOR`, `QUESTION_AUTHOR`, `NOTES_ADMIN`), enabling Option C fast self-publish (`question.self_approve` for editors, `question.publish_own` for authors on their own public questions), Question Reports triage for `QUESTION_EDITOR`, and isolated `note.read`/`note.manage` permissions covering both Subject notes and Grammar notes for `NOTES_ADMIN`. **Production rollout (`835db45`):** Applied Supabase migration `20261230000000_specialist_admin_roles` in the `quiz` schema (4 roles, permission counts `3`/`5`/`13`/`35`, `2` `SUPER_ADMIN` accounts, checksum `1fc5056e58e3e307887ccac666deb96e63ab8812a50dfae21d6fd0b133ba6fb8`), auto-deployed Render API (`dep-dcqg3e0u01pc73e9ni5g`, `Live`, `/health/ready` `200`, anonymous `/v1/admin/notes` & `/v1/admin/grammar-notes/topics` `401`, CORS `OPTIONS /v1/admin/notes` `204`), and deployed Firebase `hosting:admin` (`https://reed-774b9.web.app`, `index-KdfxhGvr.js`, `AccountsAuditDesk-CzbJEwL9.js` containing all three new role codes). **Google sign-in & admin-only gate (`7d36c88`):** Deployed **Continue with Google** (`select_account` popup) and pre-workspace `SessionGate` to `https://reed-774b9.web.app` (`index-C1OnYPN2.js`, `index-uZI4e7Oo.css`, live HTTP `200` bundle probes passed); accounts without `admin:read` are immediately signed out on both Email/Password and Google sign-in. Confirm `reed-774b9.web.app` and `reed-admin.onrender.com` in Firebase Authentication → Authorized domains. [Verification record](PHASE_PROGRESS.md#specialist-admin-roles-rollout-december-30-2026) · [Admin CMS](ADMIN_CMS.md#first-super-admin) · [Rollout](DEPLOYMENT.md#specialist-admin-roles)

## Free-tier Daily Exam tuning, 9:00 PM leaderboard & security hardening, December 27, 2026

Optimized the **1-minute Daily Automation Exam** for the existing Free-tier setup without expanding the `18:00–18:05` entry window or requiring any database migrations (backward-compatible with `Reed v1.0.0–v1.0.3`): switched Android Daily Exam sittings to local-first `DailyExamDraftStore` with a single batch submission (`POST /v1/exams/:id/submit` / `POST /v1/daily-exam/submit` `{ answers }`, `45s` post-deadline transit grace with `completedAt` clamped to `deadline`, and `0.15–2s` expiry jitter); added bounded in-memory caching for Daily Exam config, prepared grade papers (single-transaction `enter()`), finalized leaderboards, and public/announcement reads; batched `getHistory()` rank lookups; implemented the **9:00 PM (`21:00 Asia/Yangon`)** Daily Leaderboard release (**Calculating** / **တွက်ချက်နေသည်** until 9:00 PM, keeping the previous day’s standings until the next Daily Exam opens, and removing 15s leaderboard polling); throttled foreground notification/text/notes polling; expanded `AuthGuard` 30s token caching; and fixed Express `trust proxy = 1` plus public/notification rate limits. Synced `backend/src/app-text.json` to `757` paired strings and updated Admin CMS schedule preview + EN/MY support guides. **Production rollout (`7b1aa80`):** Pushed `7b1aa80` to `origin/main` (triggering Render API auto-deploy and updating `.github/workflows/daily-exam-scheduler.yml` with the `21:00 Asia/Yangon` cron), deployed Firebase `hosting:admin` (`https://reed-774b9.web.app`, `112` files, `index-R5FZDnHs.js`, `CompetitionDesk-DX1SG_xh.js`), and verified live HTTPS probes (`/health/ready` `200`, `/v1/app-text` `200`, `/v1/notes` `200`, `/v1/app-release` `200`, anonymous `/v1/daily-exam/leaderboard` & `/v1/daily-exam/submit` `401`, CORS `OPTIONS /v1/admin/daily-exam/overview` `204`, Firebase Admin `/` & `CompetitionDesk` `200`). **`Reed v1.0.4` (`versionCode=5`, `minVersionCode=2`) is LIVE:** Built from `7b1aa80` (`C:\Users\stephen\.reed-signing\direct-release-1.0.4\Reed-1.0.4.apk`, `6,269,808` bytes, SHA-256 `c653cc4dcb1557cdb7458b0e0d1a6dba98034d49686841916c0ef81fb61d99df`, `apksigner` v2 verified `d6931e614b59b7dcc14a410f45d4ddb6d74599cc3fdab7a5cf77d3d558f70ecd`), published at `https://github.com/Arkotthelegend/reference/releases/tag/v1.0.4` (`Latest`), and live via **Admin → App settings → App updates** (`updatedAt: "2026-12-27T15:10:35.300Z"`; `GET /v1/app-release` → `200`, `HEAD /v1/app-release/download` → `302` to `Reed-1.0.4.apk`, `HEAD` on GitHub asset → `302` to GitHub CDN). Remaining optional checks: Render Admin mirror redeploy, PostgreSQL `RUN_DB_TESTS=1` verification when Docker is running, and physical-device verification of the `v1.0.4` batch-submit and 9:00 PM leaderboard flow. [Verification record](PHASE_PROGRESS.md#free-tier-daily-exam-tuning-900-pm-leaderboard--security-hardening-december-27-2026)

## Admin Priority 3 & Reed v1.0.3 rollout, December 27, 2026

Completed **Admin Dashboard Priority 3** (`ac4eee6`, deployed to `https://reed-774b9.web.app`): refactored **Grammar notes** (`GrammarDesk.tsx`) into a responsive split-pane workspace reusing `.notes-columns` with unsaved-changes discard dialogs, and cleaned up **CompetitionDesk** Special Events (optional-events note banner, `AdminDialog` replacing `window.confirm`, unsaved-draft guard, and bilingual status/validation copy). Built, signed, and published **`Reed v1.0.3` (`versionCode=4`, `minVersionCode=2`)** containing the Android notification bell/tab badge sizing fix: `https://github.com/Arkotthelegend/reference/releases/tag/v1.0.3` (`Reed-1.0.3.apk`, `6,267,876` bytes, SHA-256 `406310998ad24b367b8db31102f29521e272112d0987550112bd06d485cf3073`) and live via **Admin → App settings → App updates** (`updatedAt: "2026-12-27T09:48:02.945Z"`; `GET /v1/app-release` → `200`, `HEAD /v1/app-release/download` → `302`). [Verification record](PHASE_PROGRESS.md#admin-priority-3--reed-v103-rollout-december-27-2026)

## Admin Dashboard UI/UX cleanup & optimization (Priority 1 + 2), December 27, 2026

Completed Priority 1 and Priority 2 from the full `admin-web` audit: added dark-mode semantic color tokens (`amber-100`, `emerald-100/800`, `rose-100/300`), a shared accessible modal dialog (`AdminDialog.tsx`) replacing native `window.confirm`/`window.prompt` across Payments, Daily Exam, Grammar, App updates, and Notices, a consolidated **Administration → App settings** desk (`AppSettingsDesk.tsx` combining App updates and advanced App text with caution banner; legacy `?desk=app-release` and `?desk=app-text` preserved), moved **Notices** under **Operations**, removed the orphaned Explanation Assignments row from Overview and duplicate **GitHub Import** button from QuestionRegister, simplified Support FAQs to 3 active filter states with top-mounted editor + auto-loading AI stats + dirty guards, enabled one-step auto-claim & review in **PaymentDesk**, hid legacy `SCREENSHOT` portal clutter and web-only `SUBJECT`/`PACK` scopes for new packages, added **Access grants** name/email search (`q` on `GET /v1/admin/entitlements`) and 1-click KPay/Wave recipient toggles (`PATCH /v1/admin/payment-recipients/:id`), added Daily Exam sub-tabs and bilingual copy, added Grammar sentence pagination and dirty guards, and fixed EN/MY i18n leaks. **Production rollout (`0cfe256`, including `35dc228`):** Pushed to `origin/main` (triggering Render API auto-deploy; no DB migrations required), deployed Firebase `hosting:admin` (`https://reed-774b9.web.app`, `112` files), and verified live HTTPS probes (`/health/ready` `200`, anonymous `/v1/admin/entitlements?q=test` `401`, CORS preflight `PATCH /v1/admin/payment-recipients/...` `204`, and `200` on new Admin chunks). [Verification record](PHASE_PROGRESS.md#admin-dashboard-uiux-cleanup--optimization-priority-1--2-december-27-2026)

## Admin Dashboard & Support/Reports optimization + Android bell badge fix, December 27, 2026

Upgraded the Admin Dashboard with visibility-aware 60s polling, a header **Notifications bell** (`AdminNotificationCenter.tsx`) with live queue counts, arrival toasts, and optional browser desktop alerts, sidebar numeric badges, clickable **Overview** KPI cards, and a redesigned **Support & Reports** split-pane workspace (tab badges, lifted staff/assignee queries, skipped catalog fetch on ticket inbox, quick filter pills, instant search, Previous/Next steppers, reporter name/email from additive `adminLink` in `backend/src/reports.ts`, KaTeX-rendered prompts, and bilingual quick-reply templates). Fixed oversized Myanmar-font-padding badges on the Android **Notifications** bell icon and tab count pills (`CompactBadgeTextStyle`, cutout borders, grouped header actions). Local verification passed Backend (`lint`, `14/14` targeted tests), Admin CMS (`lint`, default + Firebase builds), and Android (`63/63` unit tests, `assembleDebug`). Rollout and `v1.0.3` APK pending. [Verification record](PHASE_PROGRESS.md#admin-dashboard--supportreports-optimization--android-bell-badge-fix-december-27-2026)

## Light-theme card fix & learner Notification Center, December 27, 2026

Fixed all remaining dark hero/banner cards in Android light mode (`StudyBanner` across 8 screens now uses theme-aware light surfaces and readable dark text via `studyBannerColors()` and `studyBannerTint()`), and implemented the client-requested **Notification Center**: a header bell icon with unread badge next to the theme toggle, a 2-tab **Notifications** screen (**Updates & Account** and **My reports**), automatic learner notifications when admins resolve question reports, review payments, or reply to support tickets, a new **Admin → Administration → Notices** desk (`AnnouncementsDesk.tsx`) for bilingual broadcast updates/announcements, and Android system notification alerts with WorkManager polling and deep-linking. Synced `backend/src/app-text.json` to `754` paired strings. Local verification passed Android (`63/63` unit tests, `assembleDebug`), Admin CMS lint/build, and Backend Prisma/lint/build/tests (only pre-existing unrelated `question-bank-migration.test.ts` clone-SHA mismatch). Rollout and signed APK/device verification remain pending. [Verification record](PHASE_PROGRESS.md#light-theme-card-fix--learner-notification-center-december-27-2026)

**Production rollout (`dd2b491`):** Supabase `gfdyftldrsvsqchrucnx` applied `20261227000000_learner_notifications` (`migration_applied=1`, `tables_present=3`, `total_applied_migrations=37`, `failed_migrations=0`, `app_users=8`, checksum `be3cd29140a455d277c30d18ee25b0f7192c08b0afba8645478f5440e9926707`). Pushed `dd2b491:main` (Render API live) and deployed Firebase `hosting:admin` to `https://reed-774b9.web.app` (`index-2D7EsEbb.js`, `AnnouncementsDesk-CBam3CPm.js`, both `200`). **`Reed v1.0.2` (`versionCode=3`, `minVersionCode=2`) is LIVE:** published at `https://github.com/Arkotthelegend/reference/releases/tag/v1.0.2` (`Reed-1.0.2.apk`, `6,267,872` bytes, SHA-256 `ddc20586272ed758a57c033c1d2572c9e75fd5805af15310773235b27efa4d8f`) and in **Admin → App updates** (`updatedAt: "2026-12-27T08:06:54.659Z"`; live `GET /v1/app-release` → `200`, `HEAD /v1/app-release/download` → `302` to GitHub Release asset). Render Admin (`https://reed-admin.onrender.com/`) is still serving `index-CJqF8Bcg.js` and needs a manual deploy if desired. Remaining check: physical-device verification of light-mode cards, bell badge, 2-tab Notifications screen, and OS alerts.

## Accounts & Audit optimization and UI/UX upgrade, December 26, 2026

Optimized `GET /v1/admin/users` and `GET /v1/admin/audit-logs` (UUID search, parallel cursor/page-1 queries, `lastActiveDay`/grade metadata, and batched `targetUser` resolution for `entity: 'user'` audit rows) and rebuilt **Admin → Accounts & Audit** as a dedicated lazy-loaded ledger (`AccountsAuditDesk.tsx`) with email-username fallback, monogram avatars, `Active today` status, copyable IDs, inline role drawers, full audit categories, bilingual action labels, structured detail chips, and one-click cross-links between Accounts and Audit Log. **Production rollout (`4c548f9`):** Pushed `4c548f9` to `origin/main` (no DB migrations required), verified Render API probes (`/health/ready` `200`, `/v1/app-text` `200`, anonymous `/v1/admin/{app-text,users,audit-logs}` `401`, all 6 CORS preflights `204`), and deployed Firebase `hosting:admin` to `https://reed-774b9.web.app` (`index-CJqF8Bcg.js`, `AccountsAuditDesk-DckBaghU.js`, `AppTextDesk-CYr40CI_.js`). Render Admin (`https://reed-admin.onrender.com/`) is still serving `index-DnXQN0bk.js` and needs a manual deploy of `4c548f9` in Render Dashboard (`srv-dbtc6jgae00c73aam3jg`). [Verification record](PHASE_PROGRESS.md#accounts--audit-optimization-and-uiux-upgrade-december-26-2026)

## Admin App text catalog sync, December 26, 2026

Verified **Administration → App text** (`?desk=app-text`) across Admin CMS, live Render API/Admin probes, and Android `stringResource` wiring, and refreshed `backend/src/app-text.json` via `python scripts/app-text.py` from `708` to `736` paired Android strings (+31 OTA updater / account deletion / privacy policy keys, -3 removed resume keys). Added catalog-parity and Nest HTTP round-trip tests in `backend/test/app-text.test.ts` and updated `docs/ADMIN_CMS.md`. Deployed via `4c548f9` (see above). [Verification record](PHASE_PROGRESS.md#admin-app-text-check--catalog-sync-december-26-2026)

## Today subject card & Support payment auto-navigation, December 26, 2026

Moved **Choose a subject** on the **Today** tab directly below **Today’s practice** (`LearningScreens.kt`), reusing the Today’s practice card layout with a stronger gold border, horizontal gradient wash, books artwork, and high-contrast **Practice** pill CTA. Restored and broadened automatic **Payments** tab navigation in Support chat for English and Myanmar payment-related queries across both Android (`SupportChatModels.kt`, working immediately against the current backend when `KPAY_REFERENCE_SUBMISSION` is enabled) and backend (`support-knowledge.ts`, `support-guides.ts`, `support-chat.ts`), while preserving Play-safe suppression, privacy filtering, and exclusions for unrelated bills and academic terms (`sound wave`, `heat transfer`, `price elasticity`). [Verification record](PHASE_PROGRESS.md#today-subject-card--support-payment-auto-navigation-december-26-2026)

Local verification passed Android `:app:testDebugUnitTest` (`62/62`), `:app:lintDebug`, `:app:compileDebugAndroidTestKotlin`, `:app:assembleDebug`, R8-shrunk `:app:assembleRelease` (`BUILD SUCCESSFUL in 4m 55s`), and emulator instrumented tests on `Medium_Phone_API_37.0` (`LearningScreensTest#todayKeepsThePracticeActionAvailableWhenTheThemeChanges`, `HomeNavigationTest#todayPrioritizesDownloadedPracticeUntilTheConnectionReturns`; `2/2` passed, Dark and Light `Today` previews visually checked), plus backend `lint`, `build`, and all non-DB support/payment tests (`216/217` non-DB tests passed; the single failure was unrelated `test/question-bank-migration.test.ts` expecting the local `reference` clone at `7f63e7cd...` instead of `b3cd3ec8...`).

**Signed `Reed-1.0.1.apk` ready (`6801696`):** Pushed `6801696` to `origin/main` (triggering Render API auto-deploy; `GET https://reed-v0z7.onrender.com/health/ready` → `200 {"status":"ok"}`) and built `C:\Users\stephen\.reed-signing\direct-release-1.0.1\Reed-1.0.1.apk` (`org.reedlearning.app`, `1.0.1` code `2`, `6,241,708` bytes, SHA-256 `1a47d66c31d8accef557a1b1fe61ee5fc21e7407df4fbefc8401e1cf392e9058`, signer cert SHA-256 `d6931e614b59b7dcc14a410f45d4ddb6d74599cc3fdab7a5cf77d3d558f70ecd`, `KPAY_REFERENCE_SUBMISSION=true`, `IN_APP_APK_UPDATE=true`, `FIREBASE_TELEMETRY_AVAILABLE=true`, Crashlytics mapping uploaded). Upload to `Arkotthelegend/reference` Release `v1.0.1` and publish via **Admin → Administration → App updates** to roll out the OTA update.

## Direct APK distribution & in-app OTA updater, December 26, 2026

Client switched to **direct APK distribution** from the landing page (`org.reedlearning.app`, no Play Store upload). Re-enabled full KPay/Wave payments (`KPAY_REFERENCE_SUBMISSION = true`) on `release`, added `AppRelease` (`20261226010000_app_release`), `GET /v1/app-release`, `GET /v1/app-release/download`, Superadmin `GET/PUT/DELETE /v1/admin/app-release`, **Admin → Administration → App updates** (`AppReleaseDesk.tsx`), the Android in-app OTA self-updater (`AppUpdater.kt`, HTTPS + SHA-256 verification + `FileProvider` + `REQUEST_INSTALL_PACKAGES` + optional/forced prompts + **Account → Settings → Check for updates**), and updated `signed-release` CI to build and verify signed `.apk` artifacts. [Verification record](PHASE_PROGRESS.md#direct-apk-distribution--in-app-ota-updater-december-26-2026)

Local verification passed backend build/lint/`203` unit tests, Admin CMS lint + Firebase Vite build, and Android `59` unit tests, `lintDebug`, `assembleDebug`, `assembleBeta`, and R8-shrunk `assembleRelease`. Built signed production `Reed-1.0.0.apk` (`6,225,320` bytes, SHA-256 `d5b0a5ec3ce6289543516c146469993b989ba384e6b7f2d78925eea4aafc4155`, `KPAY_REFERENCE_SUBMISSION=true`, `IN_APP_APK_UPDATE=true`, `FIREBASE_TELEMETRY_AVAILABLE=true`).

**Production rollout complete (`fcd3584`):** Supabase `gfdyftldrsvsqchrucnx` applied `20261226010000_app_release` (`quiz."AppRelease"`, checksum `a9aa90a56e3cd88ca79e78ea3e71f381142c75c261446c22e93b46fb02ca635c`, `36` applied, `0` failed, `app_users` unchanged at `7`). Render API auto-deployed `dep-dcnnic6q1p3s73c5e990` (`57.8s`, Live), Render Admin manually deployed `dep-dcnnj25ckfvc73eg7fm0` (`27.4s`, Live), and Firebase Hosting `hosting:admin` deployed to `https://reed-774b9.web.app` (`AppReleaseDesk-dbFezTjP.js`). Live HTTPS probes passed for `/health/ready` (`200`), `/v1/app-release` (`200`, `{"published":false}`, `public, max-age=60`, `ACAO: *`), `/v1/app-release/download` (`404`, no release published yet), anonymous `/v1/admin/app-release` (`401`), `reed-admin.onrender.com` (`200`), and `reed-774b9.web.app` (`200`).

**Live release published (`v1.0.0`, code `1`):** Fixed two issues caught while publishing: `AppReleaseDesk.tsx` double-`JSON.stringify()` (`9241968`; redeployed `reed-admin` `dep-dcnnp9t6e07s738j0bdg` and Firebase `hosting:admin` `AppReleaseDesk-Bs2Ot3Qx.js`) and NestJS 11 / Express 5 skipping global body parsers after path-scoped `json()`/`urlencoded()` middleware (`66b5897`; added global `json()` + `urlencoded({ extended: true })` and regression test, `204` passed, auto-deployed Render API `dep-dcnnruc9v7es73cird0g`). `Reed-1.0.0.apk` (`6,225,320` bytes) is live on `Arkotthelegend/reference` Release `v1.0.0` and published via **Admin → Administration → App updates** (`PUT /v1/admin/app-release` `200`, `updatedAt: 2026-12-26T08:44:48.640Z`). Live probes verified `GET /v1/app-release` (`200`, `published: true`, `public, max-age=60`, `ACAO: *`) and `GET /v1/app-release/download` (`302` to `https://github.com/Arkotthelegend/reference/releases/download/v1.0.0/Reed-1.0.0.apk`, `no-store`).

**Landing page live (`Arkotthelegend/reference` `b3cd3ec8`):** Redesigned the web landing view (`paintWebsiteLanding()`) on **`https://reededucation.net`** in pure borderless dark Neumorphism (`#1B273B` navy, scoping the three legacy `box-shadow: none !important` rules to `html:not([data-reed-shell="web"])` so the Telegram Mini App remains unchanged), keeping both **Download Android APK** (`https://reed-v0z7.onrender.com/v1/app-release/download`) and **Open in Telegram** (`https://t.me/reededucation_bot`) plus **Join Telegram Channel** in the footer. Live probes verified `https://reededucation.net/` (`200`, `APK_LINKS=3`, `TG_BOT_LINKS=3`, `TG_CH_LINKS=1`), `GET /v1/app-release` (`200`, `published: true`), `GET /v1/app-release/download` (`302` → `Reed-1.0.0.apk`), and `HEAD` on the GitHub Release asset (`302` → GitHub CDN).

Remaining acceptance check: run a physical Android device test covering install from `reededucation.net`, sign-in, KPay/Wave submission, and one live OTA upgrade (`1.0.0` → `1.0.1`).

## Google Play Store readiness, December 26, 2026

Implemented code blockers for a consumption-only Google Play release (`org.reedlearning.app`, keeping `org.myanmarpractice.app.beta` for private beta): account deletion (`20261226000000_account_deletion`, `DELETE /v1/me`, in-app UI + local cleanup, and public web form), bilingual Privacy Policy (`GET /legal/privacy`) and Account Deletion (`GET/POST /legal/delete-account`) pages, `X-Reed-Distribution: play` support chat/FAQ filtering, Play-safe locked-chapter labels, release signing config, R8/ProGuard (`proguard-rules.pro`), and `:app:bundleRelease` / `signed-release` CI workflow. Local verification passed backend build/lint/198 unit tests and Android 55 unit tests, `lintDebug`, `assembleDebug`, `assembleBeta`, `assembleRelease`, and R8-minified `bundleRelease` (`app-release.aab`, 10,424,913 bytes; Gson DTO field names preserved in `mapping.txt`). [Verification record](PHASE_PROGRESS.md#google-play-store-readiness-december-26-2026) · [Play compliance guide](GOOGLE_PLAY_COMPLIANCE.md)

**Production rollout complete (`bbb9ee4`):** Supabase `gfdyftldrsvsqchrucnx` applied `20261226000000_account_deletion` (35 applied, 0 failed; `app_users` unchanged at 7), and Render API auto-deployed `dep-dcnjq6jbc2fs73fbvuo0` (`58.8s`, Live). Live HTTPS probes passed for `/health`, `/health/live`, `/health/ready`, `/legal/privacy`, `/legal/delete-account`, anonymous `DELETE /v1/me` (`401`), `X-Reed-Distribution` CORS preflight (`204`), and both Admin hosts (`200`). No Admin/Payment web rollout was needed.

**Signed Play bundle ready (`1.0.0`, code `1`):** Registered `org.reedlearning.app` in Firebase `reed-774b9` (`1:1095033748787:android:43b01c2af651a137c65246`) with the upload key SHAs, built and verified signed `app-release.aab` (`10,439,090` bytes, SHA-256 `d239bf87da176397bf723d378155a9bc517bb05d64b1229f8d652130c557456a`, `upload_cert_sha256=D6:93:1E:...0E:CD`) with `https://reed-v0z7.onrender.com/`, R8 shrinking, and Firebase telemetry/Crashlytics mapping upload.

Remaining manual steps: back up the upload keystore off-device, optionally mirror signing secrets into the GitHub `play-release` environment, upload `app-release.aab` to Play Console, register the **Play App Signing** certificate SHA-1/SHA-256 in Firebase for `org.reedlearning.app`, complete Play Console declarations (Data safety, Target audience for Grade 10–12 minors, Privacy Policy & Account Deletion URLs, store listing, reviewer test account), and test the internal-track release on a physical device.

## Beta 54 rollout, December 23, 2026

[Signed beta 54](ANDROID_UX_AUDIT.md#beta-54-rollout-december-23-2026) built for `4a372ff`. [Production checks](PHASE_PROGRESS.md#beta-54-rollout-december-23-2026) passed for both public sync endpoints, the signed-in Firebase Admin workspaces and both Admin hosting targets. Signed Android device acceptance remains open.

## Subject notes and profile themes, December 23, 2026

Local implementation covers the five free subject libraries, captioned pictures, offline sync and the light Profile card. [CMS and API checks](PHASE_PROGRESS.md#subject-notes-and-profile-themes-december-23-2026) · [Android results](ANDROID_UX_AUDIT.md#subject-notes-and-profile-themes-december-23-2026) · [Release steps](DEPLOYMENT.md#subject-notes). Hosted rollout and signed device verification remain pending.

## Android app text, December 22, 2026

Bilingual publishing and offline caching passed [local CMS and API checks](PHASE_PROGRESS.md#android-app-text-december-22-2026) and [emulator checks](ANDROID_UX_AUDIT.md#android-app-text-december-22-2026). Hosted rollout and a signed update remain pending. [Release steps](DEPLOYMENT.md#android-app-text)

## Beta 53 rollout, December 22, 2026

[Production verification](PHASE_PROGRESS.md#beta-53-rollout-december-22-2026) for `d5dbf9d` passed on Render API, Render Admin and Firebase Admin. See the [Android verification scope](ANDROID_UX_AUDIT.md#beta-53-rollout-december-22-2026).

## Notes redesign, December 22, 2026

Beta 53 updates all six Notes subjects, including section search, dialogue layouts, scrollable lesson headings and answer counts. [Physical and emulator checks](ANDROID_UX_AUDIT.md#notes-redesign-december-22-2026) · [Signed build](PHASE_PROGRESS.md#notes-redesign-december-22-2026) · [Learner guide](ANDROID_APP.md#finding-and-reading-notes)

The phone used an account without full Premium. Exercise interactions passed with local fixtures. Hosted full Premium and physical tablet verification remain open.

## Beta 52 audit follow-up, December 22, 2026

Local production and development npm audits cleared, all 19 browser checks passed and the signed upgrade passed a physical-phone exam and pack download. [Audit follow-up](REED_AUDIT_9393cd3.md#beta-52-follow-up) · [Build and API checks](PHASE_PROGRESS.md#beta-52-audit-follow-up-december-22-2026) · [Phone checks](ANDROID_UX_AUDIT.md#beta-52-audit-follow-up-december-22-2026)

The API and web changes await deployment. Verify large catalog paging on the updated service and repeat under controlled slow connectivity. Payment evidence review and entitlement changes were tested with fixtures only.

## Beta 51 audit, December 22, 2026

Keep wider rollout pending. The [cross-app audit](REED_AUDIT_9393cd3.md) at `9393cd3` found unresolved backend dependency advisories and ten failing browser checks, including obsolete test expectations. Restore browser coverage and verify signed-in exam and payment flows on a phone. [Local checks](PHASE_PROGRESS.md#beta-51-audit-december-22-2026) · [Android evidence](ANDROID_UX_AUDIT.md#beta-51-audit-december-22-2026)

## Android beta 51, December 22, 2026

The Today tab now uses the Ranked competitions header for Daily Exam, a chart for daily statistics and a gold stopwatch for Timed exam. [Android build](PHASE_PROGRESS.md#android-beta-51-december-22-2026) · [Screen checks](ANDROID_UX_AUDIT.md#android-beta-51-december-22-2026)

## Android beta 50, December 22, 2026

Android beta 50 refreshes the Today exam controls, keeps Grammar navigation visible on narrow screens and uses a 12-hour Yangon clock. [Verification](PHASE_PROGRESS.md#android-beta-50-december-22-2026) · [Screen checks](ANDROID_UX_AUDIT.md#android-beta-50-december-22-2026)

## Beta 49 production rollout, December 21, 2026

Supabase, Render API, Render Admin and Firebase Admin are deployed for beta 49. Public endpoint and Admin asset checks passed. Signed-in acceptance and physical-device verification remain open. [Deployment evidence](PHASE_PROGRESS.md#beta-49-production-rollout-december-21-2026) · [Android checks](ANDROID_UX_AUDIT.md#beta-49-production-rollout-december-21-2026)

## Production subject order, December 21, 2026

Production Supabase now has all 32 migrations. The backup restored and passed the isolated API checks. Render API, Render Admin and Firebase Admin rollout and signed-in acceptance remain pending. [Migration and checks](PHASE_PROGRESS.md#production-subject-order-december-21-2026) · [Beta 49 acceptance](ANDROID_UX_AUDIT.md#production-subject-order-december-21-2026)

## Hosted beta 49, December 21, 2026

Signed hosted beta 49 passed an upgrade and cold launch. Production remains pending. The existing API recovered from HTTP 429. Release commit [ef6baa0](https://github.com/AungPhyoeNaing/reed/commit/ef6baa07803d1a81eb084d13da3130c978364b4b) awaits rollout. [Deployment checks](PHASE_PROGRESS.md#hosted-beta-49-december-21-2026) · [APK verification](ANDROID_UX_AUDIT.md#hosted-beta-49-december-21-2026)

## Client practice audit, December 21, 2026

Local verification passed for the Today and practice changes, CMS subject order, syllabus exclusions, typed blanks and Premium Grammar. The reminder is implemented. Device delivery, signed-in acceptance and rollout are open. [API, migration and build results](PHASE_PROGRESS.md#client-practice-audit-december-21-2026) · [Android checks and limits](ANDROID_UX_AUDIT.md#client-practice-audit-december-21-2026)

## Compact home beta 48, December 18, 2026

Signed hosted beta 48 passed an in-place upgrade from beta 47 and a cold launch on API 37. Signed-in physical-device verification remains open. [Build record](PHASE_PROGRESS.md#compact-home-beta-48-december-18-2026) · [Signature and APK](ANDROID_UX_AUDIT.md#compact-home-beta-48-december-18-2026)

## Compact home, December 17, 2026

The English Android interface puts the profile shortcut and Elo beside the learner’s name. Today opens practice for the saved grade and combination. Profile owns edits and no longer offers a ranking photo switch. Local debug verification passed. See the December 18 upgrade result above. [Test results](PHASE_PROGRESS.md#compact-home-december-17-2026) · [Screenshots and coverage](ANDROID_UX_AUDIT.md#compact-home-december-17-2026)

## Exam submission and Daily Exam entry, December 16, 2026

Beta 47 waits for outstanding answers before submission. The API checks the final selection under the exam lock. The Daily Exam entry fix preserves the separate manual competition bank. Production is live on [ffa24a9](https://github.com/AungPhyoeNaing/reed/commit/ffa24a97b67fc60537f9a7954b254928049f0f0f) with 31 migrations applied. Signed hosted beta 47 and API readiness were verified. A physical slow-network check remains open. [Release evidence](PHASE_PROGRESS.md#exam-submission-december-16-2026) · [Android audit](ANDROID_UX_AUDIT.md#exam-submission-december-16-2026)

## Staff messages in Support chat, December 15, 2026

Learners can send feedback and check replies inside Support chat. Payment history and My reports highlight staff replies. Render is live on `44ba2ff` and signed private beta `0.1.45-beta (46)` is ready. A signed-in staff exchange on a physical device remains open. [Implementation and tests](PHASE_PROGRESS.md#staff-messages-december-15-2026) · [Android checks](ANDROID_UX_AUDIT.md#staff-replies-december-15-2026)

## Premium and competition navigation, December 15, 2026

Production API and both Admin sites deployed from `466a6cd`. Signed hosted private beta `0.1.44-beta (45)` includes the practice fixes, wallet selection, Premium shortcut, remaining days and Study competition card. Verified Wave recipient setup and live transfer review remain pending. [Release record](PHASE_PROGRESS.md#premium-and-wallets-december-15-2026) · [Android checks](ANDROID_UX_AUDIT.md#premium-and-competitions-december-15-2026)

## Android practice fixes, December 15, 2026

Beta 45 includes numeric chapter order and safe resumption after Premium ends. [Verification record](PHASE_PROGRESS.md#practice-fixes-december-15-2026) · [Pending device checks](ANDROID_UX_AUDIT.md#practice-regression-checks-december-15-2026)

## Notes menu wrapping fix, 3D subject icons & Beta `0.1.43-beta (44)`

December 14, 2026 · Fixed `NoteSubjectCard` badge squishing on long titles (`FlowRow` wrapping), added six cohesive gold-and-charcoal 3D WebP icons (`reed_3d_note_*.webp`) for all Notes categories, verified `7/7` `GrammarScreensTest` on `emulator-5588`, and built signed hosted Private Beta [Reed-0.1.43-beta-hosted.apk](../android-app/app/build/outputs/apk/beta/Reed-0.1.43-beta-hosted.apk) (`0.1.43-beta (44)`, SHA-256 `6DEE117C6DDCB00791D15AC3D50B8DAE628587AF01D4FA4528A403D81A41CDD7`). [Phase progress](PHASE_PROGRESS.md#notes-menu-layout-fix-and-3d-subject-icons-december-14-2026) · [Android UX audit](ANDROID_UX_AUDIT.md#notes-menu-icons-and-card-wrapping-december-14-2026)

## Production rollout — Chapter practice, Grade 12 old questions, offline LaTeX, Myanmar and subject notes

December 13, 2026 · Release `38cf493` (`38cf49344ac0d3541dcf6c5b8154f11eb224fc2d`) pushed to `origin/main` and deployed live to Render API (`dep-dcfd158m7kps73e0fc5g`, `1m 5s`, `Deploy succeeded | Live`). Live HTTPS probes on `https://reed-v0z7.onrender.com` returned HTTP `200` (`{"status":"ok"}`) for `/health`, `/health/live`, and `/health/ready`, and HTTP `401` on unauthenticated `/v1/subjects`, `/v1/questions/available-count?subjectId=...&bank=PAST&quizType=SINGLE_CHOICE`, and `/v1/subjects/.../topics?bank=PAST`. Zero Prisma schema/migration changes and zero Admin CMS changes were needed. GitHub Actions `Platform CI` push run #83 (`49138188823`) and dispatched `signed_beta` run #84 (`0.1.42`, `versionCode 43`, `49138534300`) were started, and signed hosted Private Beta [Reed-0.1.42-beta-hosted.apk](../android-app/app/build/outputs/apk/beta/Reed-0.1.42-beta-hosted.apk) (`org.myanmarpractice.app.beta`, `0.1.42-beta (43)`, SHA-256 `7933EFC858E5DF0B293397E7A9E68D0737D5319C9791CC68F5E9F8E43BE51D2E`, `apksigner` v2 verified) alongside hosted debug [Reed-0.1.42-debug-hosted.apk](../android-app/app/build/outputs/apk/debug/Reed-0.1.42-debug-hosted.apk) (SHA-256 `D9A5103CCFFFF7FCDE4115BFCC56AC8D7FAEAAB61470E97E48A4A6B6C2414E4D`) are built and ready for physical device installation once reconnected. [Rollout evidence](PHASE_PROGRESS.md#production-rollout-december-13-2026-38cf493)

## Subject notes by grade (Physics, Chemistry, Economics, English)

December 13, 2026 · Added free offline **Physics** (definitions & KaTeX formulas, G10–12), **Chemistry** (definitions, G10–12), **Economics** (G12 definitions), and **English Dialogues & Q&A** (G10–12 dialogues + G12 Q&A) inside **Notes** (`subject_notes.json`, 140 topics, 1,113 cards + 21 dialogue units), verified on `emulator-5588` and packaged in hosted debug `0.1.42 (43)`. [Learner guide](ANDROID_APP.md#subject-notes-by-grade) · [Export & reconciliation](OFFLINE_SYNC.md#bundled-subject-notes) · [Phase verification](PHASE_PROGRESS.md#subject-notes-december-13-2026) · [Android audit](ANDROID_UX_AUDIT.md#subject-notes-december-13-2026)

## Android offline LaTeX formula rendering

December 13, 2026 · Completed and verified locally on the working tree based on `3d3de66`, with hosted debug APK `0.1.42 (43)` (`https://reed-v0z7.onrender.com/`) and unsigned `beta` build prepared. Android now typesets `$...$`, `$$...$$`, `\(...\)`, `\[...\]`, `mhchem` chemistry notation, legacy Physics vector/delta expressions, and `_{2,}` formula answer blanks completely offline via bundled KaTeX 0.16.47 (`FormulaViewPool` pre-loaded shell reuse + `LazyColumn` virtualization across bookmarks, review, and reports). Deploy the updated backend API to Render before distributing the Android update, then run signed beta and physical device verification. [Phase verification](PHASE_PROGRESS.md#android-latex-formula-rendering-december-13-2026) · [Android UX audit](ANDROID_UX_AUDIT.md#latex-formula-rendering-december-13-2026) · [Learner display guide](ANDROID_APP.md#connectivity-and-display) · [Offline formulas](OFFLINE_SYNC.md#offline-formulas)

## Myanmar notes by grade

December 13, 2026 · Local working tree based on `3d3de66`. **Notes → Myanmar** opens at the profile grade and supports independent browsing of Grades 10–12. The bundled catalog contains 1,051 free offline cards, including five Grade 12 figures of speech categories. English Grammar sync stays separate. Pending release and physical device checks. [Learner guide](ANDROID_APP.md#myanmar-notes-by-grade) · [Source reconciliation](PHASE_PROGRESS.md#myanmar-notes-december-13-2026) · [Android verification](ANDROID_UX_AUDIT.md#myanmar-notes-december-13-2026)

## Chapter practice and Grade 12 old questions

December 13, 2026 · Implemented and tested locally on the working tree based on `3d3de66`. Practice now selects one chapter, one quiz type and a whole chapter or subsection. The Grade 12 **Old questions** tab uses existing past publications. Native typed blanks remain deferred. Roll out the API before the Android client, then verify hosted catalog and offline refresh. [Phase verification](PHASE_PROGRESS.md#chapter-practice-december-13-2026) · [Android audit](ANDROID_UX_AUDIT.md#chapter-practice-december-13-2026) · [Learner steps](ANDROID_APP.md#normal-practice)

## Admin CMS Accounts & Audit pagination

Working tree changes based on `2cabe56` replace the append-only Load More controls in **Accounts & Audit** with full server-backed numbered pagination (`GET /v1/admin/users` and `GET /v1/admin/audit-logs`), page-size switching (`10` / `20` / `50`), total matching counts, smart ellipsis page navigation, jump-to-page, URL state sync, and Audit Log text search (`action`, `entityId`, actor) while preserving legacy `after` cursor callers. Backend TypeScript lint, build, and `102/102` unit tests (`administration-pagination.test.ts`, `daily-exam-rules.test.ts`, `support-local.test.ts`) plus Admin CMS `vite build` (Render and Firebase modes) passed locally on December 13, 2026, and release `2426f32` deployed live to Render API (`dep-dcfaluegekts73af7900`), Render Admin (`dep-dcfam47f3r2c738936t0`), and Firebase Admin Hosting (`https://reed-774b9.web.app`, matching `index-BuzOoxuX.js` bundle). [Verification & rollout](PHASE_PROGRESS.md#december-13-2026-accounts--audit-numbered-pagination) · [Accounts & Audit guide](ADMIN_CMS.md#account-activity-and-directory)

## Notes tab and offline Grammar notes

Working tree changes based on `c25fdf9` add the **Notes** (`မှတ်စု`) Home tab and an offline, free-for-all **Grammar** reader (`Notes → Grammar → Grammar Topics / Past Exam → Topic Detail`) backed by `android-app/app/src/main/assets/grammar_notes.json` (exported from `Arkotthelegend/reference` commit `7f63e7cd51cbf7ff6e982938bee3b011ed55ccf6`). Learners browse **55** standard topics (`53` with structured notes, `2,316` sentences) and **31** past-exam topics (`232` sentences) and check each sentence mentally before tapping **Tap to view answer** (**အဖြေကြည့်ရန် နှိပ်ပါ**), completely independent from practice quota, exams, and leaderboards.

Staff can also create, edit, publish/archive, delete, and bulk-import Grammar categories, structured note blocks, and sentences from **Admin → Content → Grammar notes** (`GrammarDesk.tsx`) backed by standalone `GrammarTopic` / `GrammarItem` tables (`20261212000000_grammar_notes`), with `GET /v1/grammar-notes` syncing updates into Android's local cache while preserving the bundled catalog when offline or unseeded. Backend `tsc --noEmit` + build + `97` unit tests (`grammar-notes.test.ts` and `support-local.test.ts`), Admin `tsc --noEmit && vite build`, and Android `:app:testDebugUnitTest` (`25` tests), `:app:lintDebug`, `:app:assembleDebug`, and `:app:assembleDebugAndroidTest` passed on December 12, 2026. On December 13, 2026, release `3ae61a1` rolled out to production: Supabase `gfdyftldrsvsqchrucnx` (`quiz` schema) applied `20261212000000_grammar_notes` and seeded `86` topics / `2,527` unique items (`21` exact source duplicates skipped), Render API (`dep-dceolm0473hc738lpp50`) passed health `200`, unsigned `401`, and Admin CORS `204` probes, and Render Admin (`dep-dceomuss728c738tvbgg`) plus Firebase Admin Hosting (`https://reed-774b9.web.app`) served matching `index-WaG7nEud.js` and `GrammarDesk-DyhEz7TE.js` bundles; signed-in physical Android APK sync verification and emulator `connectedDebugAndroidTest` remain open. [Production rollout](PHASE_PROGRESS.md#december-13-2026-grammar-notes-production-rollout) · [Beta audit](PHASE8_AUDIT.md#december-13-2026-grammar-notes-production-rollout) · [Admin CMS & sync verification](PHASE_PROGRESS.md#december-12-2026-admin-grammar-notes-cms-and-live-sync) · [Android guide](ANDROID_APP.md#notes-and-grammar) · [Admin guide](ADMIN_CMS.md#grammar-notes)

## Question-bank replacement (`Arkotthelegend/reference`)

Local dry run and disposable PostgreSQL 17 rehearsal passed on December 12, 2026 against Reed base commit `8d69130` and pinned source commit `7f63e7cd51cbf7ff6e982938bee3b011ed55ccf6`. Source explanations are omitted (`explanation: ""`), `\(...\)` / `\[...\]` math delimiters normalize to `$...$` / `$$...$$`, and drafts can be submitted and published without explanations across the API and Admin CMS. Scoped reset, replacement, and idempotency re-run cleared old question-dependent records while preserving accounts, roles, payments, entitlements, support records, and audit history, and published **30,039** unique MCQ and true/false questions across all 21 Grade × Subject slots (`G10`: 8,062; `G11`: 9,373; `G12 current`: 10,123; `G12 past old_*`: 2,481). The hosted `quiz` inventory on Supabase project `gfdyftldrsvsqchrucnx` found 1,233 questions and zero subject- or pack-scoped grants. [Local rehearsal verification](PHASE_PROGRESS.md#december-12-2026-question-bank-replacement-rehearsal) · [Release review and hosted preflight](PHASE_PROGRESS.md#december-12-2026-question-bank-release-review) · [Cutover procedure](DEPLOYMENT.md#question-bank-replacement-cutover)

On December 12, 2026, the hosted replacement published the rehearsed 30,039-question bank after a verified backup. The hosted repeat created zero rows and the 21 curriculum mappings reconciled. The API and both Admin sites went live on `de6caf2`. Signed-in Admin publishing and physical Android checks for G10–G12, both electives, Free and Premium access, and scoring passed. Android displays LaTeX as plain text, and Daily Exam was updated on December 13, 2026 and deployed live to Render API (`198b3a2`, `dep-dcfa5jutlv9c73ct69f0`) to draw from the published grade/subject MCQ bank (`rankedOnly=false`) rather than requiring separate ranked-only content. [Hosted cutover evidence](PHASE_PROGRESS.md#december-12-2026-hosted-question-bank-cutover) · [Daily Exam MCQ selection update](PHASE_PROGRESS.md#december-13-2026-daily-exam-public-mcq-selection-and-beta-install) · [Beta audit](PHASE8_AUDIT.md#december-12-2026-hosted-question-bank-acceptance)

### Content follow-up

Review the 14 answer-conflict groups covering 38 rows and the 69 invalid rows with the content owner. Record the accepted answer and source position for each correction before importing it through the CMS or a follow-up patch. [Source reconciliation](PHASE_PROGRESS.md#december-12-2026-question-bank-replacement-rehearsal)

Plan dedicated formats around versioned content tied to question revisions, explicit client capability for the new payloads, and a new offline payload version with deterministic sync. Keep existing choice-based practice, exam, and offline contracts usable on older builds. The first release of each format needs matching Admin editing and preview, Android practice and review, and online/offline verification.

- **Fill-in-the-blank and English initial-letter (24,252 source rows; 14,553 eligible unique — LIVE).** Runtime support (Android typed input UI, `SINGLE_CHOICE` + `fill-blank` tag, NFC/case/whitespace/punctuation grading, offline packs, and Admin editor guidance) shipped in Beta 49 (`ef6baa0`). On December 31, 2026, commit `19cf822` enabled `fill_blank` import in both the GitHub Question Importer and the bulk migration runner (`--only-fill-blank --apply --publish`, pinned to `b3cd3ec8f28058107e3bee1461865698016a550b`), separated `FILL_BLANK` prompt deduplication from MCQs, enforced MCQ-only Competitions (Daily Exam & Special Competitions), excluded `fill-blank` from Timed Exams and legacy unconfigured starts, and updated Android `PracticeViewModel` to record online typed-blank `selectedIds` for accurate answered counts. Render API (`19cf822`, Auto-Deploy `Live`) and Firebase Admin Hosting (`https://reed-774b9.web.app`, `index-CpCEb4iX.js` / `GitHubQuestionImport-BiU_2NX7.js`) are deployed, and after fixing the 32,767 bind-variable limit (`dda8069`), all **14,553** fill-in-the-blank questions (`1,326` past, `2,309` English initial-letter) are live and published in Supabase `gfdyftldrsvsqchrucnx` (`44,592` total published revisions, `243` topics, `110,516` options, `131 MB` DB size with `backup_20261231_pre_fill_blank`). Remaining: physical Android spot check and optional drop of the backup schema afterward. [Phase progress](PHASE_PROGRESS.md#fill-in-the-blank-import-and-mcq-only-competitions-december-31-2026) · [Cutover command](DEPLOYMENT.md#additive-fill-in-the-blank-import-without-reset)
- **Worked math (6,570).** Preserve the pinned source solution `c` in a typed revision field. Validate LaTeX and sanitize any HTML or SVG for display. Use a learner reveal action and record completion separately from a scored selection.
- **English Q&A (154).** Preserve each of the 16 units, its ordered prompts, and reference responses. Provide a response and reveal workflow for self-checking, with progress that syncs alongside the offline copy.

## Today tab

The Today practice card opens a subject grid from G10, G11 or G12. Signed hosted beta `0.1.39-beta` (40) built and launched on the API 37 emulator on December 11, 2026. [Grade shortcut verification](PHASE_PROGRESS.md#december-11-2026-practice-grade-shortcuts)

Signed beta `0.1.38-beta` (39) and the hosted API now include the Today and chatbot updates from `49976e1`. The updated signed beta launched on the Infinix X678B and the Myanmar chatbot summary was verified against the live API on December 11, 2026. [Rollout verification](PHASE_PROGRESS.md#december-11-2026-today-and-chatbot-rollout)

The Android Today redesign and Daily Exam card refresh were verified on December 9, 2026. Hosted debug build `0.1.35` (36) installed and launched on the Infinix X678B. [Verification and screen previews](PHASE_PROGRESS.md#december-9-2026-today-tab)

## Grade, subject combination, and autonomous Daily Exam

Working tree changes based on `63d1c29` deliver the app-wide Grade (`G10`, `G11`, `G12`) and Subject Combination (`BIO`, `ECO`) curriculum system alongside the Autonomous Daily Ranked Exam system (**Daily Exam** / **နေ့စဉ် စာမေးပွဲ**):

- Learners configure one grade and subject combination once via onboarding or **Account → Profile** (**Learning Profile**), persisted on `AppUser` and enforced server-side across subjects, topics, question counts, practice, timed exams, Daily Exam, bookmarks, wrong-answer review, offline packs, assets, and support guides while preserving historical results and blocking mid-exam profile changes.
- Daily Exam runs autonomously per `Asia/Yangon` calendar day (default `18:00` start, `18:05` exclusive entry cutoff, `60s` full sitting upon join, `18` published `SINGLE_CHOICE` `rankedOnly=false` MCQs across all 6 subjects—15 identical `COMMON` slots plus 3 `BIOLOGY` or `ECONOMICS` elective slots within the same grade, zero practice quota debit, `PROVISIONAL` → `FINAL` grade-separated leaderboards, versioned config + audit logs, and zero-traffic scheduler ticks; protected `rankedOnly=true` questions remain reserved for Special / Scheduled Ranked Competitions). [Daily Exam public MCQ update](PHASE_PROGRESS.md#december-13-2026-daily-exam-public-mcq-selection-and-beta-install)
- Local verification on December 8, 2026 passed `npx prisma migrate deploy` across all 27 migrations, `db:seed`, `backfill-curriculum.ts` dry-run, all `16/16` backend test files (`243 passed | 1 skipped` with `RUN_DB_TESTS=1 RUN_DAILY_EXAM_LOAD=1`, including 80-learner Daily Exam concurrency bursts), backend TypeScript check & build, Admin CMS lint & Vite build, and Android JVM unit tests, Android Lint, and debug/androidTest APK builds. Emulator/device instrumentation (`connectedDebugAndroidTest`) and external production provisioning (`20261208000000_curriculum_and_daily_exam`, Render/GitHub/Supabase cron activation) remain pending. [Verification](PHASE_PROGRESS.md#december-8-2026-grade-subject-combination-and-autonomous-daily-exam) · [API contract](API.md#learning-profile-and-daily-exam) · [Competitions](COMPETITIONS.md#autonomous-daily-ranked-exam) · [Deployment](DEPLOYMENT.md#curriculum-and-autonomous-daily-exam-rollout)

## KPay navigation from Support chat

Direct purchase questions in English and Myanmar open **KPay payments** in supported Android builds. Back returns to the same conversation. The support API and Android checks ran locally. A signed-in run against the hosted API remains open. [Verification](PHASE_PROGRESS.md#december-8-2026-kpay-navigation-from-support-chat) · [Audit](PHASE8_AUDIT.md#december-8-2026-kpay-navigation-from-support-chat) · [Learner guide](ANDROID_APP.md#payments)

## Admin roles, directory and Android Google sign-in

Release `92964a9` introduced Supabase migrations `20261204000000_google_sign_in_faq` and `20261204010000_two_admin_roles` and was deployed to Render API, Render Admin, and Firebase Admin Hosting. Hosted-API debug APK `0.1.30 (31)` launched on Infinix X678B. Live hosted-API Google sign-in verification and signed distribution APK checks remain open. [Production rollout](PHASE_PROGRESS.md#december-5-2026-admin-and-google-sign-in-production-rollout) · [Integration verification](PHASE_PROGRESS.md#december-5-2026-admin-and-google-sign-in-integration)

## Scheduled competitions and ranked question imports

The initial scheduled template shipped in `8d99100`. Release `a49d615` added multiple `SCHEDULED_WINDOW` slots per Myanmar day, a one-per-day limit for `DAILY`, the optional `window.entryCloses` (`entryEndsAt`) cutoff, `2–1000` capacity, direct GitHub repository import into the ranked bank (`rankedOnly: true`), and backend and Android concurrency improvements.

On December 5, 2026, the owner confirmed Supabase migration `20261205000000_scheduled_competition_scale` was applied. Render API health, signed-out authorization, and both origins' CORS preflights passed on `a49d615`. Render Admin and Firebase Admin Hosting served matching `index-C7OiVyeP.js` and `CompetitionDesk-aHGH-jfM.js` bundles. The hosted-API Android debug APK `0.1.32 (33)` checksum matched. Physical-device acceptance, distribution signing, and the hosted load rehearsal remain open. [Production evidence](PHASE_PROGRESS.md#december-5-2026-scheduled-competition-scaling-production-rollout) · [Local verification](PHASE_PROGRESS.md#december-5-2026-scheduled-competition-scaling-and-ranked-github-repository-import) · [Audit](PHASE8_AUDIT.md#december-5-2026-scheduled-competition-scaling-and-ranked-github-import-audit) · [Release procedure](DEPLOYMENT.md#scheduled-competition-rollout)

Release `4bcfa60` went live on December 5, 2026, after applying Supabase migration `20261205010000_daily_competition_maker`. It adds the daily ranked competition maker and lets Superadmins approve and publish their own submitted questions individually or in batches. Regular Admins need a separate reviewer for their own contributions. Render API checks passed, both Admin hosts serve `index-BSZwnyKT.js`, and a signed-in Superadmin opened the live maker and ranked importer. [Production evidence](PHASE_PROGRESS.md#december-5-2026-daily-ranked-maker-and-superadmin-production-rollout) · [Audit](PHASE8_AUDIT.md#december-5-2026-daily-ranked-maker-and-superadmin-production-release) · [Admin workflow](ADMIN_CMS.md#daily-ranked-competition-maker) · [Release procedure](DEPLOYMENT.md#daily-ranked-competition-maker-rollout)

## December 3 source integration

The source release brings the current Android learner flows, project-wide documentation and private beta CI onto the production branch. The existing API and Admin workflows keep their deployed contracts, including GitHub imports and difficulty filters for older clients. The signed beta and hosted acceptance remain separate milestones. [Verification](PHASE_PROGRESS.md#december-3-2026-source-integration) · [Release audit](PHASE8_AUDIT.md#december-3-2026-source-integration-gates)

## Android profile photo preview

Learners can tap their saved picture in Account → Profile for a larger view. Private Android 0.1.27 (28) updated and passed the preview check on the signed-in Infinix X678B. [Production verification](PHASE_PROGRESS.md#android-image-previews-and-purchase-lock-production-rollout)

## Active Android plan purchase lock

Android KPay locks each purchased plan while access is active, including packages with no expiry. API commit `8524b27` is live and the matching private APK is installed on the Infinix X678B. [Production verification](PHASE_PROGRESS.md#android-image-previews-and-purchase-lock-production-rollout) · [Payment regression tests](PHASE_PROGRESS.md#active-android-plan-purchase-lock)

Android also lets learners open a package cover without selecting the package. [Viewer verification](PHASE_PROGRESS.md#android-package-cover-viewer)

Last updated December 8, 2026.

## Client-managed GitHub question import

The GitHub question import schema, API and Admin builds went live on December 1, 2026. The Chapter 3.1 pilot and additional source checks passed on disposable PostgreSQL. Hosted staging acceptance and a signed-in run on the intended physical Android device remain gates for the production content pilot. Fill-in-the-blank, grammar rewrite, notes and flashcards stay in follow-up scope. [Admin guide](ADMIN_CMS.md#import-from-github) · [Local verification](PHASE_PROGRESS.md#github-question-import-verification) · [Production rollout](PHASE_PROGRESS.md#production-github-question-import-rollout) · [Audit](PHASE8_AUDIT.md#december-1-2026-github-question-import)

## Android and support baseline

- Hosted debug APK 0.1.8, version code 9, includes the learner interface updates and the Myanmar copy review. The APK built and passed signature, endpoint and unit test checks. The local API 37 emulator passed 28 focused UI tests against the same Android source. [Verification](PHASE_PROGRESS.md#myanmar-copy-verification) · [Android builds](ANDROID_BUILD.md)
- Admin Myanmar wording and the language selector passed local browser checks with simulated staff data. Built-in support guidance uses the corresponding Android labels. [Admin CMS](ADMIN_CMS.md) · [Support guide](CUSTOMER_SUPPORT_AI.md)
- Completed practice offers a retry for eligible incorrect and unanswered questions. Downloaded results show their own delivery status and link to Help for conflicts. [Learner guide](ANDROID_APP.md) · [Offline verification](PHASE_PROGRESS.md#offline-result-sync-verification) · [Retry verification](PHASE_PROGRESS.md#missed-question-retry-verification)
- Support chat offers approved guides, named-topic catalog answers and optional everyday chat with a shared request and token budget. [Support verification](PHASE_PROGRESS.md#everyday-chat-and-reed-knowledge-verification)

## Private Android beta

Verify the stock Myanmar FAQ migration on disposable PostgreSQL and run the hosted support checks with designated learner and staff accounts. Check installation, sign-in, Myanmar text wrapping at larger sizes and offline behavior on physical devices with the intended release build. [Release checks](TESTING.md) · [Audit follow-up](PHASE8_AUDIT.md#november-20-2026-myanmar-copy-follow-up)

## November 29 KPay and support rollout

The scoped release includes Android KPay references, CMS review and bilingual support guidance. See the separate profile photo rollout below. [Verification](PHASE_PROGRESS.md#android-kpay-and-support-release-verification)

The API and both Admin sites are live on the November 29 release. Activating a Premium package and an authorized KPay receiving account precedes the payment acceptance test. [Hosted verification](PHASE_PROGRESS.md#android-kpay-and-support-release-verification)

## November 29 profile photo rollout

The API release adds private profile photos and optional ranking thumbnails for the installed Android 0.1.19 build. The production database upgrade and API deployment passed health and route checks. Authenticated acceptance on Android 0.1.19 remains open. [Verification](PHASE_PROGRESS.md#profile-photo-server-verification) · [Audit](PHASE8_AUDIT.md#november-29-2026-profile-photo-rollout)

## Free and Premium access

The November 29, 2026 release introduced the original daily allowance and KPay payment options. Android 0.1.20 passed signed-in checks for that release. Live payment approval and Premium AI acceptance with a designated account remain open. [Production verification](PHASE_PROGRESS.md#production-membership-rollout) This milestone extends the existing KPay reference form, staff review queue and entitlement grants. [Payment workflow](PAYMENT_SYSTEM.md) · [Entitlements](PREMIUM_ENTITLEMENTS.md) · [Support chat](CUSTOMER_SUPPORT_AI.md)

- **Free.** Unlimited Chapter 1 practice in every subject in Grades 10, 11, and 12. Later chapters appear locked.
- **Premium.** An active full-access grant unlocks every published chapter. Existing scoped grants retain their scope. Everyday AI remains available as configured.
- **Enforcement.** The API enforces chapter access, including offline content and sync. The new APK requires fresh downloads.
- **Payment instructions.** In the signed-in Android payment tab, show the selected package price and the active KPay recipient's name and transfer phone number. The learner pays in KPay and submits the completed transfer reference in Reed. Bind the submission to the recipient and quoted price the learner saw so staff can review the correct destination and amount.
- **Staff review.** Reviewers find Android references in the existing CMS queue. Verify the code, amount and recipient against the actual incoming KPay transfer. Put an unmatched submission on hold and show **Payment not received** with any learner-facing correction instructions. Keep the submission reviewable. Approval records the verified receipt and grants full Premium in one transaction. Retrying approval must never produce a second grant.
- **Learner notification.** On the next app open or refresh, show **Payment not received** for a new hold or **You're now a Premium user** for a new approval. Show each decision once and keep the current status in payment history. Refresh access immediately after approval. Provide English and Myanmar copy for the app, Admin CMS and regular Reed support chat.

The chapter access release is live. Production serves Chapter 1 in all 21 grade and subject combinations. Signed beta 0.1.37-beta (38) started a 20-question Free session and opened the KPay reference form from a locked chapter. Google sign-in passed on a physical Infinix X678B after Firebase registration. [Physical-device verification](PHASE_PROGRESS.md#december-11-2026-signed-beta-google-sign-in) A live KPay transfer, staff approval and the resulting Premium unlock on the signed beta remain open. Another 577 imported questions await publication, including Grade 12 Myanmar poetry with an unconfirmed chapter mapping. [Production and signed beta verification](PHASE_PROGRESS.md#december-10-2026-chapter-access-production-rollout) · [Local verification](PHASE_PROGRESS.md#chapter-access-verification) · [Release audit](PHASE8_AUDIT.md#december-10-2026-chapter-access-production-acceptance) · [Rollout](DEPLOYMENT.md#membership-policy-rollout)

## Admin payment review

Admin release `1c5670c` simplifies the queue and moves payment decisions into a focused review. Both Admin hosts serve it. [Verification](PHASE_PROGRESS.md#admin-payment-review-simplification) · [Reviewer guide](PAYMENT_VERIFICATION.md)

### Sales overview

Release `36fc602` went live on the Render API, Render Admin and Firebase Admin on December 11, 2026. Superadmins can open **Sales this month** from the Dashboard or **Payments → Sales overview**. The report groups verified KPay sales by transfer date in Myanmar time and links to the matching payment reviews. The signed-in Superadmin workflow passed on both Render Admin and Firebase Admin. [CMS guide](ADMIN_CMS.md#sales-overview) · [Production verification](PHASE_PROGRESS.md#december-11-2026-admin-sales-overview-production-rollout) · [Audit](PHASE8_AUDIT.md#december-11-2026-admin-sales-overview)

First-time versus returning buyers is a follow-up. Classify buyers against their full approved purchase history so a returning buyer who purchases early in the selected period is counted correctly.

## Admin question review and navigation

Release `9ac54d9` went live on the Render API and both Admin hosts on December 2, 2026. It adds bulk Allow and Publish, grouped navigation, and the liquid-glass theme. Hosted health, bundles, authentication guards, and signed-in selection passed. A designated production batch is still needed to verify the two writes. [Production verification](PHASE_PROGRESS.md#production-bulk-question-rollout) · [Dashboard audit](PHASE8_AUDIT.md#december-2-2026-admin-dashboard-follow-up) · [CMS guide](ADMIN_CMS.md#bulk-question-actions)

Admin release 1a433a8 is live on both hosts as of December 2, 2026. It matches the Android appearance, keeps narrow-screen dropdowns usable, and loads data and desk code on demand. [Theme and performance verification](PHASE_PROGRESS.md#admin-theme-dropdowns-and-performance)

Admin release 1e0749e is live on both hosts. The startup screen shows the current loading phase and offers Admin tips during longer waits. [Loading screen verification](PHASE_PROGRESS.md#admin-startup-loading-screen)

The December 2, 2026 production question reset cleared the catalog and GitHub import receipts. API release `4c54be1` is live and hides empty session summaries from the online app. [Reset and history verification](PHASE_PROGRESS.md#production-question-bank-reset-and-learner-history)

## Chatbot release guidance

API release `4395da1` is live as of December 2, 2026. Support chat covers Android History and the current Admin workflows in English and Myanmar. Signed-in production reply verification remains open. [Support guide](CUSTOMER_SUPPORT_AI.md#current-admin-workflows) · [Verification](PHASE_PROGRESS.md#chatbot-release-guidance)

API release `0993fec` is live and covers payment, practice, live grade availability and contacting staff across common Burmese phrasings. [Learner guidance](CUSTOMER_SUPPORT_AI.md#current-app-workflows) · [Verification](PHASE_PROGRESS.md#burmese-chatbot-intent-matching)

## Premium package editor and Android selection

The API and Render Admin run `a9a655c`, and Firebase Admin serves the matching bundle. The cover migration, catalog, CORS and signed-in Admin template controls were verified. Hosted private APK 0.1.26 (27) updated and launched on the Infinix X678B. Signed-in package purchase verification remains open. [Production verification](PHASE_PROGRESS.md#premium-package-production-rollout)
