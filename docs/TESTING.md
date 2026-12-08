# Platform testing

## Scheduled competition load rehearsal

On a disposable PostgreSQL database, set `RUN_DB_TESTS=1` and `RUN_COMPETITION_LOAD=1` and run `npm test -- --no-file-parallelism test/scheduled-competition.test.ts` from `backend/`. The rehearsal sends separate simultaneous 200-request bursts for entry to a 20-question event, saving one answer, and submitting with result retrieval. It uses fixture identities and a controlled server clock. Run the same learner workflow on the intended APK against staged services to measure the real mobile network and Firebase contribution. The Android `CompetitionScheduleTest` verifies the schedule and access notice in both languages.

For Phase 8, run the full backend suite against disposable PostgreSQL after applying the populated Phase 1 fixture and all migrations. Include both health routes, the CORS allowlist, request ID uniqueness, an invalid Firebase token, learner denial of FAQ writes, concurrent payment fulfillment and private evidence controls. Run both Firebase-mode Vite builds and `node scripts/verify-hosting.mjs admin` and `node scripts/verify-hosting.mjs payment` from the root. Run `:app:assembleBeta` alongside the existing Android checks. Follow the [private beta checklist](BETA_TESTING.md) for tests that require the deployed services or a signed APK.

## Phase 3 testing

## Hosted Android and Myanmar localization

Build the hosted debug APK with the intended API origin and a version code at least as high as the installed debug build. Verify the package metadata, signature and packaged API URL. Test the Myanmar and English settings, including practice results, chapter selection, offline sync labels, ranked standings and support. Exercise the Admin language switch in a fresh browser and reload it to check persistence. [Android builds](ANDROID_BUILD.md) · [Support checks](CUSTOMER_SUPPORT_AI.md#manual-android-check) · [Verification record](PHASE_PROGRESS.md#myanmar-copy-verification)

## Automated checks

From `backend/` run the following commands. For the integration suite, set `RUN_DB_TESTS=1` and use a migrated disposable PostgreSQL database on the `quiz` schema. For an upgrade check on a fresh disposable database, also set `RUN_UPGRADE_TEST=1` and run `npm run test:phase-one-fixture` before the migration.

```sh
npm run build
npm run lint
npm run db:migrate
npm run db:seed
npm test
```

The HTTP tests exercise real PostgreSQL with simulated Firebase Authentication responses. With `RUN_DB_TESTS=1`, Vitest runs test files one at a time because they share the same PostgreSQL schema. Tests that send simultaneous requests still exercise concurrency. The Phase 3 cases cover exact-set scoring, deadlines, concurrent finalization, unauthorized access, answer key protection, historical revision changes, Yangon activity, bookmark ownership and review mastery.

From `android-app/`, with Android SDK Platform 37.0 installed, run the following. The connected task requires a booted emulator or USB device.

```sh
./gradlew :app:testDebugUnitTest :app:lintDebug :app:assembleDebug :app:assembleDebugAndroidTest
./gradlew :app:connectedDebugAndroidTest
```

Platform CI runs the connected suite on an API 36 Google APIs emulator and uploads its reports. The suite covers Compose navigation, the Today offline and reconnect states, Room migration, and offline sync. Enable **Show on-screen keyboard** in the emulator's physical keyboard settings before running `LoginRotationTest`. CI sets this with `adb shell settings put secure show_ime_with_hard_keyboard 1`. Tests that require a seeded API and dedicated learner or ranked event use the opt-in runner arguments below. Verify those flows on the signed release candidate during private beta acceptance.

On Windows use `.\gradlew.bat`. The unit tests cover selections, navigation, palette state, countdown reanchoring, and restored item choice. The Compose tests cover multi-select, palette navigation, result counts, progress emptiness and retry. From `admin-web/`, run `npm run build` to verify the existing CMS.

The API 37 emulator checks use Espresso 3.7, which uses the supported Android input service API. [AndroidX Test release notes](https://developer.android.com/jetpack/androidx/releases/test#espresso-3.7.0)

`LocalLearningFlowTest` is opt-in. Point the debug build at a seeded local API and use a dedicated synthetic learner with no active exam. Pass `localLearnerEmail` and `localLearnerPassword` as instrumentation runner arguments. The flow signs in, finishes one practice question, bookmarks it, starts an exam, and checks that the review mark survives activity recreation.

## Manual local or hosted checklist

For membership, use an updated Android build and designated Free learner and reviewer accounts. Check the tenth and eleventh attempt across question modes, retry the same start, and verify the reset at Myanmar midnight. Prepare an offline reservation, confirm another device shares the same balance, and sync twice. Confirm regular Reed chat works and Everyday AI is Premium-only. In the KPay tab, verify the recipient and price, submit a simulated reference, place it on hold and confirm the hold message. Approve after checking the simulated incoming transfer, then verify a single grant, the Premium message, and Free access after expiry. [Rollout](DEPLOYMENT.md#membership-policy-rollout)

For profile photos, the PostgreSQL integration suite exercises authentication, owner isolation, metadata removal, invalid and oversized uploads, concurrent replacement, repeat deletion, and opt-in thumbnails on the Daily, Weekly and Elo boards. Android's `ProfilePhotoTest` covers the profile controls and EXIF orientation, cropping and resize. `HomeNavigationTest` checks images in both the podium and ranking list. On a release candidate, use the picker with a ranked learner, switch accounts, confirm the thumbnail appears after opt-in, then refresh the board after disabling sharing or replacing the photo.

1. Apply migrations, optionally seed the sample questions, and configure the Android API origin and Firebase project settings. Sign in as a Firebase learner. Verify the name and empty Home state with a new account.
2. Select a grade or subject. On **Choose chapters**, verify **All chapters** when every box is clear, then select two chapters and verify the count and the fixed **Continue** action while scrolling. Test a filter with zero questions and request more questions than are available. Confirm only published content is served. Submit single-choice, multiple-choice and true/false answers. Verify explanations, image alt text, bookmarks, and the learner report action.
3. Leave a practice session, reopen it, and check the saved answer. Finish with at least one item unanswered. Open the detailed result from History.
4. Start a one-minute exam with at least three items. Answer one, mark one for review and visit another without answering. Check the palette labels and the manual submission summary. Rotate and background the app. Force-stop and reopen with time remaining. Verify the same exam, saved selections and remaining time.
5. Repeat and disconnect the device before expiry. Attempt a change and observe the retry state. Reconnect after expiry. Verify only saved choices count, unanswered items are included, and no correct keys or explanations were visible before completion. Submit a separate exam manually and compare its outcome.
6. Bookmark a question, retry it from the collection and remove the bookmark. Retry a wrong answer correctly and check that review shows the new mastery status. Compare progress with History and test Light and Dark mode, larger fonts and Myanmar combining marks.
7. Publish a changed revision or archive a bookmarked question in the admin. Confirm the old result still shows its original revision and the collection handles the new publication state.

For the online setup and APK flags, see [Deployment](DEPLOYMENT.md).

## GitHub question import pilot

Use a disposable PostgreSQL database. Set both Prisma URLs to it, run `npm run db:migrate`, and omit sample question seeding. Set `RUN_DB_TESTS=1` and `RUN_GITHUB_IMPORT_EMPTY=1` for the focused empty-catalog pilot. Optionally set `REED_GITHUB_IMPORT_FIXTURE` to a local checkout of the source repository so the GitHub HTTP fixture serves its actual committed JSON blobs. Run from `backend/`.

```sh
npm test -- test/github-question-source.test.ts test/github-question-import.test.ts
```

The pilot exercises the first Super Admin bootstrap and staff delegation, pinned source validation, preview isolation, permissions, atomic rollback, concurrent retry, receipt totals, draft visibility, three publication samples, and online and offline grading. Run the full suite separately with `RUN_GITHUB_IMPORT_EMPTY` unset. For browser and Android acceptance, follow the [rollout procedure](DEPLOYMENT.md#github-question-import-rollout) with distinct staff and learner accounts. [Dated evidence](PHASE_PROGRESS.md#github-question-import-verification)

## Phase 4 offline checks

The existing backend integration run covers authenticated downloads, checksums, content deltas, concurrent duplicate delivery, partial rejection, account isolation, bookmark tombstones and historical grades. Android adds local grading and checksum unit tests, a real Room 1→2 upgrade and reopen test, and an instrumented sync test using controlled responses. The optional `OfflineFlowTest` uses a seeded API and a dedicated synthetic account. Pass `offlineLearnerEmail` and `offlineLearnerPassword` as instrumentation runner arguments on an emulator whose connectivity can be toggled.

The Room tests check that partial acknowledgments keep the session waiting, a conflict takes precedence over pending events, and another account's events, other sessions and bookmarks cannot affect a practice result. The Compose test checks the result labels and the conflict Help action. The seeded flow leaves the reopened result on screen during reconnection and waits for its label to update automatically.

1. Sign in and download a Mathematics pack from **အော့ဖ်လိုင်း မေးခွန်းများ**. Check the displayed size and switch between unrestricted and Wi-Fi-only settings. Try canceling an in-progress download and retry it.
2. Turn off Wi-Fi and mobile data. Start downloaded practice, select an answer, force-stop the app, and reopen. Check that the question and draft selection return. Submit, read the explanation, bookmark a question and finish the session.
3. Open local history and wrong-answer review while offline. Delete the pack and verify the saved result and pending events remain.
4. Reconnect. Check that pending changes drain and the online history shows one matching session. Repeat after a temporary API outage or lost upload response. Check duplicate delivery against the backend test.
5. On another device with the same account, change a bookmark and finish a separate session. Synchronize both devices. Confirm the most recently committed bookmark state and combined answer totals.
6. Download a pack, publish a replacement revision, and use **ယခု ချိတ်ဆက်ရန်**. Wait for the update to finish. Check that new practice uses the revised question and earlier history retains its explanation. Archive the question and verify it disappears from new practice after the update.
7. With one account's events pending, sign out and sign in as a different learner. Verify that the other learner cannot see or upload the first learner's data. Reconnect using the first account and check the pending events.
8. On an isolated test device, simulate low storage and a network interruption while downloading a diagram. Check the retry message and verify that a previous pack and pending history remain usable.
9. Start an online Pressure Exam and disconnect. Confirm the timer continues and the app still requires the original server session to finalize it.

## Phase 5 checks

Run the backend tests with `RUN_DB_TESTS=1` on a fresh disposable database. The dated fixture covers Myanmar boundaries, independent question approval, offline isolation, concurrent entry and submission, deadline grading, eligibility, cancellation, invalidation, ratings and archives. Include the Phase 1 fixture to verify the migration path.

For `CompetitionFlowTest`, build the debug APK against a test API. Pass `rankedLearnerEmail`, `rankedLearnerPassword` and `rankedEventTitle`. Use a fresh learner and an open one-minute, one-question event with zero eligibility minimum and no other entrants. The flow checks the hub, league, rules, timer, submission confirmation, pending Elo, daily rank and manual refresh.

For a multi-device smoke test, change another learner's score while the board is visible and wait for one polling interval. Navigate away and background the activity to check that polling stops. Reconcile after closure and confirm one rating change per matched peer.

# Phase 7 verification

On a disposable local PostgreSQL database, run the backend build, lint, and tests. For the populated upgrade fixture, set both `RUN_DB_TESTS=1` and `RUN_UPGRADE_TEST=1`, then run `npm run test:phase-one-fixture` before `npm run db:migrate`. Run the full suite on a fresh fixture for each full upgrade test. The payment cases simulate Firebase and Supabase, and use PostgreSQL to verify rollback and concurrent fulfillment.

In `payment-web`, run `npm test` and `npm run build`. Install dependencies in both web apps, then run `npx playwright install chromium` and `npm run test:browser` from the portal. Alternatively, set `PHASE7_BROWSER_BINARY` to a local Chromium or Chrome executable. Browser cases exercise the actual components with deterministic provider and API responses. Test fixtures do not perform transfers.

For Android KPay references, run `backend/test/payments.test.ts` with the PostgreSQL fixture, the Playwright test matching `KPay references`, and `PaymentReferencesUiTest` on a debug emulator or device. Verify owner-only history, concurrent retries, reviewer reference matching, and reuse across screenshot and Android records. Use the [beta checklist](BETA_TESTING.md#release-checklist) for a deployed private build.

For Admin bulk question actions, run the `allows and publishes selected revisions atomically` case in `backend/test/vertical-slice.test.ts` with `RUN_DB_TESTS=1`. Run the `bulk allow and publish` case from the portal Playwright suite to verify eligible selection, confirmation, stale-version recovery, and the narrow layout. During hosted acceptance, use designated test revisions under an authorized reviewer and confirm per-question audit entries after publication. [CMS guide](ADMIN_CMS.md#bulk-question-actions)

## Curriculum and Daily Exam verification

Run all backend unit, PostgreSQL integration, and Daily Exam concurrency tests sequentially from `backend/` with PostgreSQL running:

```sh
RUN_DB_TESTS=1 RUN_DAILY_EXAM_LOAD=1 npx vitest run --no-file-parallelism
```

This executes `test/curriculum.test.ts`, `test/daily-exam-rules.test.ts`, `test/curriculum-integration.test.ts` (curriculum onboarding, cross-grade/combination blocking, mid-exam profile lock, backfill dry-run/apply), and `test/daily-exam-integration.test.ts` (scheduler secret auth, BIO/ECO common-slot parity, `UNAVAILABLE` grade handling, entry cutoff, Free quota independence, and 80-learner concurrent enter/answer/submit/leaderboard bursts). Pre-curriculum legacy suites (`vertical-slice.test.ts`, `payments.test.ts`, `github-question-import.test.ts`) stub `CURRICULUM_REQUIRED=false`. In `android-app/`, run `.\gradlew.bat :app:testDebugUnitTest :app:lintDebug :app:assembleDebug :app:assembleDebugAndroidTest` to verify `CurriculumAndDailyExamTest` and APK builds.

In `android-app`, run `testDebugUnitTest assembleDebug assembleRelease assembleDebugAndroidTest` with the Gradle wrapper. Run the Room, offline sync, and Compose tests on a disposable emulator. Do a release manifest and app navigation inspection for checkout entry points. The built release APK is unsigned.

| Hosted scenario | Check |
| --- | --- |
| Valid manual submission | Use two test identities. Submit synthetic evidence, compare a simulated ledger entry, approve, refresh Android, and confirm one entitlement. |
| Fake or duplicate transfer | Reject fabricated evidence and try reusing a verified reference. Check that neither creates a second entitlement. |
| Concurrent review | Claim the same submission from two reviewer sessions. Submit concurrent approval retries from the assigned reviewer and check for exactly one grant. |
| Expiration and revocation | Confirm that protected download and asset reads fail and historical aggregate results remain visible. |
| Premium offline | Download a pack, disconnect, answer, reconnect, and sync. Clear the permit or reboot offline and check that protected content is locked and free practice still works. |
| Unauthorized staff | Sign in as Admin and verify payment actions and payment support tickets are hidden and direct requests are denied. |
| Backend unavailable | Interrupt a draft or screenshot response. Restore the API and retry with the existing request ID. Inspect payment history for duplicates. |
| Storage privacy | Try direct anonymous and authenticated browser access to stored paths. Confirm that only configured backend-authorized evidence endpoints serve objects. |
| Android release | Inspect installed navigation, account status and support screens on representative Android versions in the actual distribution build. |

## Bulk question acceptance

For Admin bulk question actions, run the `allows and publishes selected revisions atomically` case in `backend/test/vertical-slice.test.ts` with `RUN_DB_TESTS=1`. Run the `bulk allow and publish` case from the portal Playwright suite to verify eligible selection, confirmation, stale-version recovery, and the narrow layout. During hosted acceptance, use designated test revisions under an authorized reviewer and confirm per-question audit entries after publication. [CMS guide](ADMIN_CMS.md#bulk-question-actions)

## Curriculum and Daily Exam verification

Run all backend unit, PostgreSQL integration, and Daily Exam concurrency tests sequentially from `backend/` with PostgreSQL running:

```sh
RUN_DB_TESTS=1 RUN_DAILY_EXAM_LOAD=1 npx vitest run --no-file-parallelism
```

This executes `test/curriculum.test.ts`, `test/daily-exam-rules.test.ts`, `test/curriculum-integration.test.ts` (curriculum onboarding, cross-grade/combination blocking, mid-exam profile lock, backfill dry-run/apply), and `test/daily-exam-integration.test.ts` (scheduler secret auth, BIO/ECO common-slot parity, `UNAVAILABLE` grade handling, entry cutoff, Free quota independence, and 80-learner concurrent enter/answer/submit/leaderboard bursts). Pre-curriculum legacy suites (`vertical-slice.test.ts`, `payments.test.ts`, `github-question-import.test.ts`) stub `CURRICULUM_REQUIRED=false`. In `android-app/`, run `.\gradlew.bat :app:testDebugUnitTest :app:lintDebug :app:assembleDebug :app:assembleDebugAndroidTest` to verify `CurriculumAndDailyExamTest` and APK builds.
