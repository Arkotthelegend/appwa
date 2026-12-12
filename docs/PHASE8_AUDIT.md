# Phase 8 beta readiness audit

## December 13, 2026 Grammar Notes production rollout

Release `3ae61a1` is live on Supabase (`gfdyftldrsvsqchrucnx`, `quiz` schema), Render API (`dep-dceolm0473hc738lpp50`), Render Admin (`dep-dceomuss728c738tvbgg`), and Firebase Admin Hosting (`https://reed-774b9.web.app`). Migration `20261212000000_grammar_notes` (checksum `b31bf03f3e75f307a39f6890641db156d424ed3c9e67e9ff64411a4118d42eb6`) is recorded in `quiz."_prisma_migrations"`, and `86` topics / `2,527` unique items are seeded. API health checks returned HTTP `200`, unsigned `/v1/grammar-notes` and `/v1/admin/grammar-notes/topics` returned HTTP `401`, Admin CORS preflights returned HTTP `204` for both origins, and both Admin hosts served identical `index-WaG7nEud.js` and `GrammarDesk-DyhEz7TE.js` bundles with `X-Content-Type-Options: nosniff`. Signed-in physical Android sync testing and `connectedDebugAndroidTest` remain open. [Production evidence](PHASE_PROGRESS.md#december-13-2026-grammar-notes-production-rollout)

## December 12, 2026 Hosted question-bank acceptance

Release `de6caf2` published 30,039 replacement questions to Supabase and passed a hosted repeat import, curriculum reconciliation, API readiness, and signed-in Admin submit, publish, and archive with blank explanation text. Both Admin hosts served the same release bundles. Signed beta `0.1.39-beta` (40) on an Infinix X678B verified grade grids, both elective filters, Free Chapter 1, Premium access to later chapters and past questions, and MCQ and Myanmar true/false scoring. Admin rendered the preview equation with KaTeX. Android displayed raw LaTeX, including the `$` delimiters. Daily Exam requires ranked question content before reopening. [Cutover and device evidence](PHASE_PROGRESS.md#december-12-2026-hosted-question-bank-cutover)

## December 8, 2026 KPay navigation from Support chat

Local support API checks verified the purchase navigation notice in both languages and preserved ordinary chat replies for status, timing and voucher questions. A 12-case phrasing check also covered alternate payment verbs and Myanmar spacing and polite endings. Android limits the action to payment-enabled builds and newly received replies in the active conversation. The hosted API and signed-in device check remain open. [Local verification](PHASE_PROGRESS.md#december-8-2026-kpay-navigation-from-support-chat) · [API contract](API.md#phase-7-payments-access-and-support)

## December 5, 2026 daily ranked maker and Superadmin production release

Release `4bcfa60` is live on Render API, Render Admin, and Firebase Admin Hosting. Supabase migration `20261205010000_daily_competition_maker` was applied after a fresh verified encrypted backup. Its ledger checksum is `f82240fe14ded70618dee643f4c03299cf85684816e55649e95eaf0b20b54290`. Health, signed-out authorization, the eight Admin CORS preflights and bundle parity passed. A signed-in Superadmin opened the deployed maker and ranked GitHub importer. The review queue was empty during the smoke check. The local 215 backend tests and 19 Edge tests covered the approval and publication writes, ordinary Admin authorization and rollback. The GitHub Android job failed during SDK setup. [Production evidence](PHASE_PROGRESS.md#december-5-2026-daily-ranked-maker-and-superadmin-production-rollout) · [Android job](https://github.com/AungPhyoeNaing/reed/actions/runs/47480585379/job/145550300584)

## December 5, 2026 Superadmin question workflow

Local API and browser verification checked Superadmin approval and publication for submitted questions, including ranked questions. The API rechecks the role on write, records self-approval in the audit log and rolls back a combined action when publication fails. A regular Admin's self-approval request and use of the combined action were rejected. [Verification results](PHASE_PROGRESS.md#december-5-2026-superadmin-question-approval-and-publication)

## December 5, 2026 daily ranked competition maker

Local verification based on `d8f0990` passed the Phase 1 upgrade to migration `20261205010000_daily_competition_maker`, all 214 backend tests, and 18 Edge browser tests. The tests covered the one-per-day publication guard, independent ranked-question review, selected GitHub imports, and a JSON upload mapped to a chapter. [Verification results](PHASE_PROGRESS.md#december-5-2026-daily-ranked-competition-maker) · [Production rollout](#december-5-2026-daily-ranked-maker-and-superadmin-production-release)

## December 5, 2026 scheduled competition scaling and ranked GitHub import audit

Release `a49d615` passed the Phase 1-to-latest 25-migration upgrade rehearsal on local PostgreSQL 17.12, `backend` build/lint, all 213 Vitest tests across 12 suites, the local 250-learner burst benchmark (`Enter p95 3122 ms`, `Save answer p95 846 ms`, `Submit+result p95 1908 ms`, 0 failures at 100 concurrent sockets), `admin-web` lint/Firebase build/hosting verification, 17 Edge browser tests (`44.8s`), and Android `0.1.32 (33)` unit tests, lint, and debug/instrumentation APK builds. [Local verification](PHASE_PROGRESS.md#december-5-2026-scheduled-competition-scaling-and-ranked-github-repository-import)

On December 5, 2026, the owner confirmed Supabase migration `20261205000000_scheduled_competition_scale` was applied and recorded in `quiz._prisma_migrations`. Its source SHA-256 matched `6f1f2ef31d18510579846f181e37c3a1e1a9423dc382ec2bb298dfffe4d56ab7`. Render API and Render Admin reached Live on `a49d615`. All three API health probes returned HTTP 200, both signed-out competition routes returned HTTP 401, and both Admin origins received HTTP 204 for both CORS preflights. Render Admin and Firebase Admin Hosting returned HTTPS 200 with `X-Content-Type-Options: nosniff` and matching `index-C7OiVyeP.js` and `CompetitionDesk-aHGH-jfM.js` bundles. [Production evidence](PHASE_PROGRESS.md#december-5-2026-scheduled-competition-scaling-production-rollout)

The hosted-API debug APK `0.1.32 (33)` matched SHA-256 `a3734ccc459a32e0a6554d5f7c5d867ba3ff6ee073ff55b717a84b06d44f5f5a`. No device appeared in ADB. The GitHub Actions Android job stopped during SDK installation. Physical-device acceptance, a signed distribution APK, and the hosted load rehearsal with Firebase Auth and the Supabase pooler remain open. [Rollout procedure](DEPLOYMENT.md#scheduled-competition-rollout) · [GitHub Actions Android job](https://github.com/AungPhyoeNaing/reed/actions/runs/47472579488/job/145524425470)

## December 5, 2026 integration and production rollout

On December 5, 2026, release `92964a9` went live on Supabase (`20261204000000_google_sign_in_faq`, `20261204010000_two_admin_roles`), Render API, Render Admin and Firebase Admin Hosting after confirming the two existing `SUPER_ADMIN` staff accounts. Earlier local verification passed the schema upgrade rehearsal, 210 backend tests, 4 empty-DB GitHub import tests, 17 Edge browser tests, Android unit/lint checks, and live Google sign-in on Infinix X678B debug `0.1.29 (30)` against the local integrated API. Hosted Google sign-in verification on `0.1.30 (31)` and the signed distribution package check remain open. [Production rollout](PHASE_PROGRESS.md#december-5-2026-admin-and-google-sign-in-production-rollout) · [Integration verification](PHASE_PROGRESS.md#december-5-2026-admin-and-google-sign-in-integration)

## December 4, 2026 scheduled competition follow-up

On December 4, 2026, Supabase migration `20261204020000_scheduled_competitions`, Render API and Render Admin `8d99100`, and the matching Firebase Admin bundle went live. Health, access controls and a signed-in bilingual editor check passed. Android debug 0.1.28 (29) passed the local emulator schedule check. Distribution signing, physical-device Free and Premium admission and timer behavior, and the hosted load rehearsal remain open. [Production verification](PHASE_PROGRESS.md#scheduled-competition-production-rollout) · [Local test results](PHASE_PROGRESS.md#scheduled-competitions-and-ranked-question-imports)

## December 3, 2026 Android image preview follow-up

Private Android 0.1.27 (28) passed the signed-in profile photo and Premium cover checks on the Infinix X678B. The profile photo opens at 816 pixels high from a 222-pixel avatar, and both Close and Android Back dismiss it. The active owned plan remained readable and its send control was disabled. [Production verification](PHASE_PROGRESS.md#android-image-previews-and-purchase-lock-production-rollout)

## Reed AI help

November 20, 2026. Local mocked-provider checks verified that the backend accepts approved help indices and rejects free-form provider replies. Local chat-service checks exercised off-topic requests and Reed workflows with the option on. The Android consent test compiled. A live Groq response, database integration and the updated toggle on a hosted APK remain open acceptance checks. [Support checks](CUSTOMER_SUPPORT_AI.md#manual-android-check)


## November 18, 2026 offline result follow-up

The [offline result sync verification](PHASE_PROGRESS.md#offline-result-sync-verification) records the local Android build and checks for per-session sync status. The signed beta build still needs a physical-device check for the status change on reconnection and a single result in account history.

The [missed question retry verification](PHASE_PROGRESS.md#missed-question-retry-verification) records the local Android and API checks. The signed beta checklist includes a one-tap retry from the score with the deployed API and with a downloaded pack.

## November 19, 2026 Android design follow-up

The [Android practice design verification](PHASE_PROGRESS.md#android-practice-design-verification) records the refreshed APK and checks for learner controls and visual accessibility. Verify audible feedback, silent and vibrate modes, and the practice layout on physical hardware before signing off on the beta build.

The [hosted APK verification](PHASE_PROGRESS.md#education-academic-palette-and-hosted-apk) records the Education Academic palette, hosted API configuration, in-place update and cold launch on a physical phone. Signed beta acceptance and learner sign-in remain separate checks.

The [Account and leaderboard verification](PHASE_PROGRESS.md#account-and-leaderboard-verification) records the hosted build with the sign-out confirmation and podium. The signed beta checklist includes the sign-out confirmation flow.

## November 19, 2026 Help and chapter layout follow-up

Android chapter selection groups the chapter list under the chosen grade or subject and keeps Continue with the current scope. Help shows the current ticket status alongside the topic and date, with a distinct area for staff replies. [Local layout verification](PHASE_PROGRESS.md#help-and-chapter-layout-verification)

The signed beta still needs the chapter workflow with the hosted catalog and the support workflow with a reply from a staff test account. [Private beta checklist](TESTING.md) · [Android manual checks](TESTING.md)

Hosted debug APK 0.1.7, version code 8, passed signature and packaged endpoint checks. Physical installation and a fresh Firebase sign-in on that APK remain unverified. [Build record](PHASE_PROGRESS.md#help-and-chapter-layout-verification)

## November 19, 2026 everyday chat follow-up

The [local verification record](PHASE_PROGRESS.md#everyday-chat-and-reed-knowledge-verification) covers opt-in, published support answers, topic-level access checks, shared request and estimated-token limits, and fallback on a simulated 429. Hosted acceptance still needs the token-budget migration, a live Groq smoke test with synthetic English and Myanmar messages, and the Android flow on the intended beta build. [Deployment](DEPLOYMENT.md#customer-support-rollout) · [Support checks](CUSTOMER_SUPPORT_AI.md#manual-android-check)

## November 20, 2026 Myanmar copy follow-up

The [local verification record](PHASE_PROGRESS.md#myanmar-copy-verification) covers Android resource parity, 28 emulator UI tests and Admin rendering with simulated staff data. Before deployment, verify the stock FAQ copy migration on disposable PostgreSQL and check that it preserves staff edits. For release acceptance, check Myanmar wrapping at larger text sizes on a physical device and match Help instructions to the controls in the signed build. [Beta checklist](TESTING.md) · [Support checks](CUSTOMER_SUPPORT_AI.md#manual-android-check)

Hosted debug APK 0.1.8, version code 9, passed the packaged endpoint, Firebase configuration and signature checks. Installation and fresh sign-in on a physical device remain pending. [Hosted debug verification](PHASE_PROGRESS.md#myanmar-copy-verification)

## November 29, 2026 Android KPay and support deployment

API and both Admin deployments passed public smoke tests for commit `5ec5b6e`. Supabase Prisma status is current. Android reference submission requires an active package and a receiving account. The production counts for both were zero at rollout. The signed private beta and authenticated acceptance checks remain open. [Deployment evidence](PHASE_PROGRESS.md#android-kpay-and-support-release-verification)

## November 29, 2026 profile photo rollout

The production database upgrade and Render deployment for `fa97830` passed readiness and unsigned route checks. For physical-device acceptance, use Android 0.1.19 and a designated learner account to save a photo, reopen Profile and confirm persistence. Enable sharing and check the thumbnail with a second signed-in learner before confirming that it disappears after opt-out. [Verification](PHASE_PROGRESS.md#profile-photo-server-verification) · [Rollout](DEPLOYMENT.md#profile-photo-rollout)

## November 29, 2026 membership policy follow-up

The local membership candidate adds an account-wide 10-question Free allowance, signed offline reservations, Premium-only Everyday AI, and KPay hold and approval notices. The emulator verified the payment form and offline accounting. Simulated browser tests verified holding and approving an Android reference. The updated API and Admin are live. Signed-in Android 0.1.20 showed the allowance, active package and configured recipient. Live hold, approval and Premium AI acceptance remain open with designated accounts. [Production verification](PHASE_PROGRESS.md#production-membership-rollout) [Verification](PHASE_PROGRESS.md#free-and-premium-verification) · [Rollout](DEPLOYMENT.md#membership-policy-rollout)

## November 29, 2026 payment review follow-up

The simplified payment queue and review are live on both Admin hosts. Windows Edge fixture coverage and a signed-in Render check verified the release at `1c5670c`. [Verification](PHASE_PROGRESS.md#admin-payment-review-simplification)

## December 1, 2026 GitHub question import

The local release candidate was exercised on PostgreSQL 17.12, Windows Edge and the API 37 emulator. The import and publication test used designated fixture identities. The learner API verified draft exclusion, review gating, both question types, explanations and offline sync. For hosted acceptance, run the client-managed import with a staging Content Manager and separate Reviewer. Verify the published chapter and offline sync with the intended signed Android build on a physical device. Record the staging API commit, source commit, Android build and test outcome before starting the production content batch. [Local evidence](PHASE_PROGRESS.md#github-question-import-verification) · [Rollout](DEPLOYMENT.md#github-question-import-rollout)

Production schema and app deployment succeeded at `6f255d6` after a verified backup and restore. The API passed readiness and signed-out authorization checks, and both Admin sites received the import module. Production retained 88 published questions and zero import receipts at verification. Staging and physical Android acceptance remain open for the content pilot. [Production rollout](PHASE_PROGRESS.md#production-github-question-import-rollout)

## December 2, 2026 Admin dashboard follow-up

| Area | Finding | Change |
| --- | --- | --- |
| Sign-in and sidebar | Intro copy repeated the sign-in prompt. The breadcrumb repeated the page heading. Ten desks shared one undifferentiated menu. | Use one sign-in card and group authorized links into Content, Operations, and Administration. |
| Dashboard | The review count appeared twice. Large metric cards competed with queues, and approved questions had no shortcut. | Put review, publication, and assigned work first. Show question and account totals in compact rows. |
| Questions and catalog | Row statuses repeated the selected queue, long prompts expanded the register, and the editor repeated the header status in a workflow diagram. Approval and publication required opening each record. | Keep row statuses in the combined queue, limit list previews to two lines, and show the current status in the editor header. Add versioned batch actions to the relevant queues. Remove the duplicate catalog heading. |
| Reports and explanations | The reports queue showed seven filters up front. Explanation writers need a separate place to edit and submit their assigned revision. | Show assignment and status first and group the other filters under More filters. Keep the assigned explanation queue accessible from the Dashboard and sidebar. |
| Competitions | The event list split each row across an action and a metadata line. Elo and audit details took up space during routine event review. | Make each event one row and collapse Elo, event checksum, and audit details. |
| Payments and support | Payment navigation duplicated the only available view for some roles. Payment review and support used different navigation treatments. | Open the sole payment view directly and use the same section controls where multiple views exist. Place payment screenshot cleanup inside the audit disclosure. |
| Accounts and audit | Account activity took a full dashboard row and audit repeated its page title. | Keep counts compact and retain the authorized account directory and audit history. |

The source review found remaining Myanmar-only labels in competition management, advanced payment settings, and report and explanation details. Staff usage data was unavailable, so the review identified redundant controls and copy from the existing screens and preserved operational workflows. Hosted staff acceptance is pending. [Local verification](PHASE_PROGRESS.md#admin-bulk-question-and-dashboard-verification) · [Web Interface Guidelines](https://raw.githubusercontent.com/vercel-labs/web-interface-guidelines/main/command.md)

The production candidate at the current GitHub baseline passed the PostgreSQL upgrade suite and the browser suite. Hosted mutation checks remain pending release and access to designated test revisions. [Production candidate](PHASE_PROGRESS.md#bulk-question-production-candidate)

The API and both Admin sites went live on December 2, 2026 at `9ac54d9`. A signed-in reviewer reached the dashboard, selected and cleared 20 in-review questions, and opened GitHub import. The Approved queue was empty during the check. Production write acceptance awaits a designated batch. [Production verification](PHASE_PROGRESS.md#production-bulk-question-rollout)

Admin release 1a433a8 matched Android and tested native dropdowns in both appearance modes. The Dashboard and catalog load independently. Both hosts served the verified build on December 2, and the signed-in Render check expanded More filters and loaded the Subject choices. [Theme verification](PHASE_PROGRESS.md#admin-theme-dropdowns-and-performance)

Admin release 1e0749e added startup messages and pausable tips to both Admin hosts. The browser regression simulated delayed requests and checked exit on success and retry after failure. [Verification](PHASE_PROGRESS.md#admin-startup-loading-screen)

## December 3, 2026 chat language and image zoom follow-up

The Android working tree adds a reply language picker to the existing transcript and zoom controls to the saved profile photo and Premium package cover preview. Signed-in device acceptance with the hosted API remains open. [Verification](PHASE_PROGRESS.md#android-chat-language-and-image-zoom) · [Support acceptance](CUSTOMER_SUPPORT_AI.md#manual-android-check)

## November 29, 2026 full Android 0.1.19 follow-up

Hosted debug 0.1.19 updated the Infinix X678B in place. Signed-in device verification covered the redesigned navigation, the profile photo entry point and the KPay submission screen. The photo API and migrations are live. [Photo rollout](PHASE_PROGRESS.md#profile-photo-server-rollout) KPay needs an active package and receiving account for production acceptance. [Build and device verification](PHASE_PROGRESS.md#full-hosted-android-0119-build)

## November 29, 2026 support chat feature follow-up

The working tree based on `8b447bc` adds English and Myanmar support for the current payment, profile, result and question setup flows. Local checks on PostgreSQL 17 with simulated Firebase and AI verified that directions and status requests route correctly, labeled payment references stay out of stored chat, and the new guides use zero provider requests. Run the bilingual acceptance prompts against the hosted API with a designated learner account before closing the beta check. [Verification](PHASE_PROGRESS.md#support-chat-current-feature-verification) · [Manual acceptance](CUSTOMER_SUPPORT_AI.md#manual-android-check)

## November 29, 2026 ranking photos follow-up

Local PostgreSQL and Android checks verified opt-in sharing on ranked boards and the return to the default icon after opt-out or replacement. Hosted acceptance remains open. Verify the shared thumbnail across two designated sign-ins and confirm it disappears on refresh after sharing is disabled. [Verification](PHASE_PROGRESS.md#ranking-photo-verification) · [Rollout](DEPLOYMENT.md#profile-photo-rollout)

## November 29, 2026 profile photo follow-up

The working tree adds private photo upload, replacement and removal in Android Account → Profile. The populated PostgreSQL upgrade, authenticated photo route, Android profile controls, and image preparation passed local verification. The hosted migration and API deployment passed production checks. The signed Android picker flow remains open. Use a designated account to check persistence across sign-in and account switching. [Verification](PHASE_PROGRESS.md#profile-photo-verification) · [Rollout](DEPLOYMENT.md#profile-photo-rollout)

## November 19, 2026 private beta readiness follow-up

The Platform CI Android job now runs instrumentation on an API 36 emulator before the protected signing job can run. The signing job requires Firebase configuration for the beta package, builds with diagnostics available, and publishes APK metadata with the verified file. The [local verification record](PHASE_PROGRESS.md#private-beta-readiness-verification) lists checks run from the Windows working tree based on `8b447bc`.

GitHub job results, a distribution-signed APK, fresh sign-in, a signed in-place update, offline and exam acceptance on physical hardware, and live opt-in diagnostics still need evidence from the intended beta environment. [Android build](ANDROID_BUILD.md) · [Private beta checklist](BETA_TESTING.md#release-checklist)

## Android usability and sound

November 20, 2026. Debug 0.1.9 (10), SHA-256 `921e1295338c4def6eaf3fa022c4c801d6cd74c382afc1468beacc2a63c5df38`, contained the hosted API origin and all six audio resources. Cold-launch and keyboard frame samples showed substantial delays on the emulator. Physical-device timings, password entry through rotation, TalkBack traversal and audible playback remain open. [Component findings and measurements](ANDROID_UX_AUDIT.md)

## December 3, 2026 source integration gates

The integration checks used local fixtures and the API 37 emulator. Signed beta installation, the seeded Android end-to-end flows, and authenticated acceptance with the intended hosted services still need results for this release. The production dependency audit reported three high findings and one critical finding in the existing backend dependency tree. Dependency remediation and verification remain open. [Integration results](PHASE_PROGRESS.md#december-3-2026-source-integration) · [Private beta checklist](BETA_TESTING.md#release-checklist)

## December 10, 2026 chapter access follow-up

Free curriculum access now follows chapter membership. The API enforces the same rule for question selection, protected content reads, offline packs, and offline sync. Full Premium follows the existing KPay entitlement flow. The chapter migration and full backend suite ran against disposable PostgreSQL from the Windows working tree based on `4e87dd7`. Hosted catalog and signed beta checks are pending. [Verification](PHASE_PROGRESS.md#chapter-access-verification)

The December 10 hosted readiness check found the previous Render catalog bundle and an unsigned local beta build. Hosted chapter mappings and signed beta access remain unverified. [Hosted readiness results](PHASE_PROGRESS.md#hosted-catalog-and-signed-beta-readiness)

The production database migration and mapped curriculum inventory were verified on December 10. The signed beta installed and launched at API 37. End-to-end Free and Premium checks await production content publication and service activation. [Production chapter mapping and signed candidate](PHASE_PROGRESS.md#production-chapter-mapping-and-signed-candidate)

## December 10, 2026 chapter access production acceptance

Render API and both Admin hosts served `20164bb`. The hosted Free profile verified Chapter 1 for 21 grade and subject combinations and a later chapter lock. Signed beta `0.1.37-beta` (38) on the API 37 Medium Phone emulator started 20 Free Chapter 1 questions and reached the hosted KPay transaction-reference form through the Chapter 2.1 upgrade prompt. Live KPay payment approval and subsequent Premium access in the signed beta remain open. The earlier local database tests used a simulated transfer. [Production and emulator evidence](PHASE_PROGRESS.md#december-10-2026-chapter-access-production-rollout)

## December 11, 2026 admin sales overview

The Windows working tree based on `14d281c` verified the sales endpoint on PostgreSQL 17.12. The report and drill-down use approved submissions and the recorded approval evidence. Requests from unauthenticated users, learners, and Admin accounts were denied. The local English desktop and Myanmar mobile-sized Edge checks exercised dashboard and purchase navigation with fixtures. [Local verification](PHASE_PROGRESS.md#december-11-2026-admin-sales-overview) · [API contract](API.md#admin-sales-report)

Production `36fc602` passed the signed-out API check and the Superadmin sales and review workflow on Render Admin. Both Admin hosts served matching bundles. A subsequent signed-in Superadmin check on Firebase Admin verified the monthly totals, plan drill-down, an approved payment review, and return with the date and plan filters retained. [Production verification](PHASE_PROGRESS.md#december-11-2026-admin-sales-overview-production-rollout)
