# Deployment

## Multi-role admin assignments

Apply migration `20270102010000_multi_admin_roles` before deploying the matching API and Admin CMS releases:

1. From `backend/`, run `npm run db:migrate` against the target `quiz` schema (drops the single-role unique index `UserRole_userId_key` while keeping `(userId, roleCode)` as the composite primary key; no data backfill is required).
2. Manually deploy Render API `reed` (`srv-dcroj8lckfvc73djhq6g`, `https://reed-qj0p.onrender.com`) from `Arkotthelegend/appwa` `main` and verify `/health/ready` returns `200`.
3. Deploy Admin CMS: manually deploy Render static site `reed-admin` (`srv-dcrokl2jnfac739i86h0`, `https://reed-admin-syuu.onrender.com`) and deploy Firebase `hosting:admin` (`reed-774b9`, `https://reed-774b9.web.app`).
4. No Android APK or Payment Web changes are required.

## Premium package ordering, display name editing, photo crop & English Initial Letter

Before deploying the matching API, Admin CMS, and Android releases, apply the additive migration `20270102000000_premium_product_sort_order` (adds `PremiumProduct.sortOrder INTEGER NOT NULL DEFAULT 100` and index `PremiumProduct_sortOrder_idx`):

1. Run `npm run db:migrate` from `backend/` against the target `quiz` schema (safe additive column; older clients remain compatible).
2. Deploy the API (adds `PATCH /v1/me` display name editing with 2–30 character cap, `POST /v1/admin/products/reorder`, `sortOrder` ordering on product routes, and updated `backend/src/app-text.json` with 818 paired strings).
3. Deploy Admin CMS (`render` + `hosting:admin`) to enable **Display order** / **↑** **↓** package reordering and **Initial Letter** labels for English typed questions.
4. Build and release the matching signed Android APK so learners receive interactive profile photo cropping, **Change display name** (2–30 chars), and **Initial Letter** labels for English typed practice.

## Specialist admin roles

Before deploying the four-role RBAC update (`SUPER_ADMIN`, `QUESTION_EDITOR`, `QUESTION_AUTHOR`, `NOTES_ADMIN`), back up the database and verify at least one active `SUPER_ADMIN` can sign in. Apply migration `20261230000000_specialist_admin_roles` in the same maintenance window as the matching API and Admin CMS releases:

- Adds `note.read`, `note.manage`, `question.self_approve`, and `question.publish_own`.
- Creates `QUESTION_EDITOR`, `QUESTION_AUTHOR`, and `NOTES_ADMIN`, migrates any existing non-`SUPER_ADMIN` staff assignments (including legacy `ADMIN`) to `QUESTION_EDITOR`, removes the legacy `ADMIN` role, and refreshes `"RolePermission"` rows for all four roles.
- Afterwards, use **Accounts** as a Superadmin to reassign staff accounts to **Question Author**, **Notes Admin**, or **Superadmin** as needed. Operator CLI grants now use `npm run db:grant-admin -- <UUID> [QUESTION_EDITOR|QUESTION_AUTHOR|NOTES_ADMIN]`.

## Subject notes

Apply migration `20261223000000_study_notes` before deploying the API and Admin. Verify the 198 initial topics at **Content → Notes**, then distribute one compatible Android update. Older versions keep their packaged notes. Publish subsequent edits from the CMS without rebuilding the APK. To remove a publication, archive it and allow devices to sync. Rolling back the server alone leaves downloaded notes on devices.

For deliberate changes to the two bundled source books run `python scripts/notes-catalog.py` and commit `backend/src/bundled-notes.json` with the assets. Preserve topic IDs. Existing installations receive changes through CMS publication. Never edit the baseline to make routine corrections.

## Android app text

Apply `20261222000000_app_text` with the usual migration deploy, then deploy the API and Admin CMS. Verify anonymous GET `/v1/app-text` excludes drafts. Release one compatible Android update. Existing builds without sync keep their bundled text. Subsequent edits to supported keys require only [CMS publication](ADMIN_CMS.md#android-app-text). To revert, restore and publish a prior snapshot before taking the API offline. Offline phones retain their cached version until they reconnect.

When changing Android string resources, run `python scripts/app-text.py` from the repository root and commit the updated `backend/src/app-text.json`. Keep resource keys and format signatures stable. New controls or keys need a matching app release.

## Two admin roles and account directory

Back up the database and record the current staff assignments before the role migration. Confirm at least one existing Superadmin can sign in. Agree which former payment reviewers still need payment access because existing non-Superadmin staff migrate to Admin. Coordinate the API, migration and Admin CMS releases in the same maintenance window. Bring up the updated API with staff traffic paused before applying `20261204010000_two_admin_roles`, then publish the matching Admin CMS. Use **Accounts** to assign Superadmin access to the approved payment operators. Reassign any open payment work held by users who became Admin.

Verify staff and learner access using designated accounts. Check both account searches, direct payment and evidence requests from an Admin, and a Superadmin's ability to handle an assigned payment. Restoring old role assignments requires the captured mapping or a database restore. [Admin CMS](ADMIN_CMS.md#account-activity-and-directory) · [Recovery](BACKUP_RECOVERY.md)

## Android Google sign-in rollout

Enable the Firebase Google provider and register the intended APK’s package and signing certificate. Deploy the API release that accepts `google.com` Firebase ID tokens, then distribute the APK built with the project's Web OAuth client ID. Apply the support FAQ data migration through the usual migration workflow. It updates the original published English and Myanmar answers and preserves staff revisions. Verify existing email sign-in and verify a designated Google test account against the hosted API, including first sign-in, a returning sign-in, cancellation, session restoration and sign-out. Check that a returning Google sign-in resolves to the same Reed account. [Firebase setup](FIREBASE_SETUP.md#android-google-sign-in)

## Scheduled competition rollout

Apply `20261204020000_scheduled_competitions` and `20261205000000_scheduled_competition_scale` after reviewing the database backup. Deploy the matching Render API and confirm `/health/ready` before publishing Render Admin and the Firebase `hosting:admin` target. Verify multiple same-day scheduled slots, the optional entry cutoff, capacity up to 1,000, Free and Premium admission, and ranked GitHub repository import (`rankedOnly: true`). The local 250-user burst rehearsal passed after adding in-process per-event entry serialization paired with advisory locks, scoped token caching, and Android jitter retries; run a staging load rehearsal against representative Supabase pooling latency before large production openings. Record rate limits, error rates, p95 latency, database connections and Android timer and answer-save behavior. [Competition rules](COMPETITIONS.md) · [First production rollout](PHASE_PROGRESS.md#scheduled-competition-production-rollout)

## Exam answer verification and Daily Exam entry

For beta 47, export the production quiz schema, restore it into an isolated database and verify both pending migrations there. Apply `20261216000000_subscription_labels` and `20261216010000_daily_exam_public_bank` before deploying the API. Confirm the Daily Exam trigger checks the exact public paper item and position, and the manual competition branch still requires ranked questions. Deploy the API with optional submission checks, verify readiness and distribute the matching signed beta. Existing clients can still submit with an empty body.

## Curriculum and autonomous Daily Exam rollout

1. Back up the `quiz` schema and confirm Prisma migration status. Apply `20261208000000_curriculum_and_daily_exam`.
2. From `backend/`, run `npm run db:backfill-curriculum` (dry-run first, then `npx tsx prisma/backfill-curriculum.ts --apply` or map subjects manually in Admin CMS) so every active subject has `(schoolGrade, curriculumSubject, applicability)` assigned before enabling strict curriculum enforcement (`CURRICULUM_REQUIRED=true`).
3. Leave `DAILY_EXAM_IN_PROCESS_SCHEDULER=true` (the default outside test/Vitest) on the always-on Render Starter API so `DailyExamScheduler` runs its startup sweep and Yangon checkpoints (`00:05`, `T-20m`, `T-5m`, `endsAt + 60s`, and `21:00` leaderboard release) internally without external cron workflows (replacing `.github/workflows/daily-exam-scheduler.yml`). Optionally set `DAILY_EXAM_SCHEDULER_SECRET` (at least 16 characters) if you also want an external trigger such as `scripts/supabase-daily-exam-cron.sql` to call `POST /v1/internal/daily-exam/tick`.
4. Deploy the matching Render API, Admin CMS (`render` + `firebase hosting:admin`), and Android app (`Room` v6 AutoMigration from v5). Verify readiness in **Admin → Daily Exam** across Grades 10, 11, and 12 (each requires ranked `SINGLE_CHOICE` MCQs in its 6 grade subjects).

## Daily ranked competition maker rollout

Apply `20261205010000_daily_competition_maker` after reviewing the database backup. Deploy the matching API and verify readiness before publishing the Admin build. In staging, create a daily draft with a non-midnight opening time and verify its next-midnight close and one-per-day limit. Check chapter filtering, one-question and batch GitHub imports, and local JSON import with designated staff accounts. Verify that a Superadmin can approve and publish their own submissions, a regular Admin needs a separate reviewer for their own submissions, and the published questions appear in the ranked picker. [Admin workflow](ADMIN_CMS.md#daily-ranked-competition-maker)

## Environment runbooks

Use the service-specific guides for [Firebase projects and Hosting](FIREBASE_SETUP.md), [Render](RENDER_SETUP.md), [Supabase](SUPABASE_SETUP.md), and [backup and recovery](BACKUP_RECOVERY.md). Use the [Android build guide](ANDROID_BUILD.md) and [private beta checklist](BETA_TESTING.md) for signing, artifacts, and device acceptance.

## Firebase Hosting for the admin and payment sites

Firebase Hosting on the Spark plan serves the two Vite sites over HTTPS. Firebase Authentication handles email/password registration and sign-in. Deploy the NestJS API and PostgreSQL separately. Keep payment evidence in the private storage configured below. [Hosting pricing](https://firebase.google.com/pricing) · [Firebase Hosting and dynamic services](https://firebase.google.com/docs/hosting/serverless-overview)

1. In the Firebase project used by the API and APK, enable **Authentication → Sign-in method → Email/Password**. Register or reuse a Firebase Web app for the Vite settings.
2. Deploy the API at an HTTPS origin and run the database migrations. Restore the intended question content and confirm the published revisions are available to learners. Local PostgreSQL publications are stored in the local database volume.
3. From the repository root, install the two web apps' dependencies with `npm --prefix admin-web ci` and `npm --prefix payment-web ci`. In each web app, create `.env.firebase.local` using its `.env.example` and set the same four public values for the deployed API and Firebase project. The hosting build requires an HTTPS API origin. Keep database and private storage credentials on the server.
4. In Firebase Console, create or select two Hosting sites. Sign in with the Firebase CLI and map their actual site IDs to the two targets. Run these examples with your own IDs. [Firebase multisite setup](https://firebase.google.com/docs/hosting/multisites)

   ```sh
   firebase login
   firebase target:apply hosting admin YOUR_ADMIN_SITE_ID --project YOUR_PROJECT_ID
   firebase target:apply hosting payment YOUR_PAYMENT_SITE_ID --project YOUR_PROJECT_ID
   ```

5. Set the API's `CORS_ORIGINS` to both sites' exact HTTPS origins and add their hostnames to Firebase Auth's authorized domains. From the repository root, run `firebase deploy --only hosting --project YOUR_PROJECT_ID`. The predeploy hooks build both sites with their Firebase-mode settings. Confirm hosted sign-in, practice availability and the payment portal with test accounts.

For Android direct distribution from the client's landing page, apply migration `20261226010000_app_release` (creates `AppRelease`), deploy the API and Admin CMS (`render` + `hosting:admin`), host the signed `org.reedlearning.app` APK on HTTPS object/release storage, and publish its `versionCode`, `versionName`, `minVersionCode`, HTTPS URL, SHA-256 checksum, and bilingual notes in **Admin → Administration → App updates**. Point the landing page's Download button to `https://<production-api>/v1/app-release/download` so website HTML does not need updates per release.

For Android, the login screen offers **Create account** when Email/Password is enabled. On successful Firebase registration, the app calls `/v1/me` to create the learner profile and opens the home screen. For Google Play, apply migration `20261226000000_account_deletion` (adds `AppUser.deletedAt` and index) and deploy the API so `/legal/privacy`, `/legal/delete-account`, `DELETE /v1/me`, and `X-Reed-Distribution: play` are live, then build a signed release `.aab` with `:app:bundleRelease` (or the `signed-release` CI job) using the production HTTPS API origin. [Google Play distribution checklist](GOOGLE_PLAY_COMPLIANCE.md) · [Google Play account deletion requirements](https://support.google.com/googleplay/android-developer/answer/13327111)

## Render Admin update

The existing Render targets are [Reed API](https://reed-qj0p.onrender.com) and [Reed Admin](https://reed-admin-syuu.onrender.com). Verify migration status against the hosted database, then deploy the API before the Admin CMS. The Admin build uses the ticket-detail route and updated queue filters. Verify the new API responds before deploying Admin. [Admin API](API.md)

For the account activity release, verify a hosted database backup and apply `20261119000000_account_activity` through Prisma before deploying the API and then Render Admin. The current Docker image starts the API directly. Confirm the counts and directory access with designated staff and learner accounts. [Account activity guide](ADMIN_CMS.md#account-activity-and-directory)

## Admin sales overview rollout

The sales report uses the existing payment tables on PostgreSQL 17. Deploy the API commit on Render and verify `/health/ready` returns HTTP 200 and a signed-out request to `/v1/admin/payment-sales?summary=1` returns HTTP 401. Then deploy the same commit to Render Admin and publish only the Firebase `hosting:admin` target. Sign in as a Superadmin on both hosts to check the dashboard summary, the All time report, and return from an existing approved payment review. [CMS sales overview](ADMIN_CMS.md#sales-overview)

## Bulk question rollout

For bulk question approval and publication, deploy the API before the Admin CMS. This feature uses the existing database schema. Verify both queues with authorized staff and designated test questions on the intended release. [Bulk question actions](ADMIN_CMS.md#bulk-question-actions)

## GitHub question import rollout

Rehearse in disposable PostgreSQL or staging confirmed for test writes. Use separate Firebase accounts for the importing Admin, reviewing Admin, and Android learner. For an empty-catalog pilot, run migrations and bootstrap the first Super Admin through the normal CMS setup. Verify zero subjects, topics and questions before the first preview. Skip sample question seeding in this environment. [Admin account setup](ADMIN_CMS.md#first-super-admin)

### Back up, migrate and deploy

1. Use the release checkout and verify the target environment with `npx prisma migrate status`. For the PostgreSQL tools, use the provider's direct or session-pooler PostgreSQL URI without Prisma parameters. Keep the backup in restricted storage and record its checksum.

   ```sh
   pg_dump --dbname="$POSTGRES_URL" --format=custom --schema=quiz --file=quiz-before-github-import.dump
   pg_restore --list quiz-before-github-import.dump
   pg_restore --dbname="$RECOVERY_POSTGRES_URL" --no-owner --exit-on-error quiz-before-github-import.dump
   ```

2. Restore-test into an isolated empty database. Verify the migration ledger, account UUID mappings, and catalog, draft and publication counts. Run `npm run db:migrate` from `backend/` against the release target to apply `20261201000000_github_question_import`. Recheck Prisma status. Deploy the API, verify `/health/ready` and staff authorization, then deploy the matching Admin build.
3. The importer uses GitHub's public endpoints by default. If needed, set `GITHUB_IMPORT_TOKEN` on the API only to authenticate GitHub metadata requests. Use read-only access. Raw file retrieval is unauthenticated and the source must be public.

### Import and reconcile

1. Import Grade 11 Chemistry Chapter 3.1 as a local or staging pilot. Verify 74 source items, 55 drafts and 19 deferred items on an empty catalog. Open the receipt and retry the exact selection to verify zero additional drafts. Submit the draft revisions from the register, then have the separate reviewer approve and publish a sample with an empty explanation.
2. Rehearse a different chapter, such as Grade 11 Chemistry 4.1, and a source with known data issues, such as Grade 12 Biology 2.4 MCQ. Preview each chapter before importing. Prefer the verified Chapter 3 subsections. For other chapters, compare whole-chapter and subsection counts and sample content before choosing a source.
3. Reconcile successful preview counts as source = eligible + already present + invalid + conflicts + deferred. Reconcile a committed receipt as source = created + already present + invalid + conflicts + deferred. New imports omit source explanations and report zero missing-explanation issues. File failures have unknown counts and require a fresh preview. Keep receipts and download the source report for deferred-only selections.
4. Fix malformed JSON, answer keys, control characters and duplicate choices in GitHub. Discover again to pick up the corrected commit. For an imported question with a changed source answer or wording, use the existing Reed revision and review workflow to correct its stable question record.
5. Check the intended Android build with a designated learner. Verify the mapped chapter, draft exclusion, a first-option MCQ, both true/false values, explanations, Myanmar text, offline download, and sync. Record the build, API commit, pinned source commit and outcome.

### Recover or authorize production

If confirmation times out, reopen its receipt or retry the same preview. Reconcile the committed question IDs and audit record before running another selection. For undesired drafts or publications, use the existing correction or archive workflow. For a migration or release problem, pause imports and prefer a forward fix that preserves new work. If a full restore is required, pause writes, reconcile any later records that must be retained, and restore the verified backup with the matching prior API and Admin builds.

Production migration and deployment require explicit authorization. Begin production question import and publication after staging acceptance and explicit authorization. Record the approved environment, chapter mapping, pinned commit and expected counts before each production batch. Fill-in-the-blank, grammar rewrite, notes, formula, definition and flashcards remain follow-up work. [CMS procedure](ADMIN_CMS.md#import-from-github) · [Testing record](PHASE_PROGRESS.md#github-question-import-verification)

## Question-bank replacement cutover

This data cutover targets Supabase project `gfdyftldrsvsqchrucnx` and the `quiz` schema. It replaces the public and ranked question banks and clears old practice, exams, bookmarks, reports, and question-linked competition records. The replacement manifest contains public-bank questions. Plan ranked content repopulation before reopening ranked competitions or Daily Exams. Have Android learners sync before the cutover and refresh offline packs afterward. [Reset scope](DATABASE.md#question-bank-replacement)

1. Use the release checkout and a clean local copy of `Arkotthelegend/reference` at `7f63e7cd51cbf7ff6e982938bee3b011ed55ccf6`. Set `DATABASE_URL` with `schema=quiz` through the authorized operator session. Confirm the connection endpoint and project independently from the database name. From `backend/`, run `npm run db:migrate-question-bank -- --source /path/to/reference --dry-run --inspect-db`. Record the database, schema, preserved and dependent counts, and scoped entitlements in the restricted operations log. Resolve `SUBJECT` and `PACK` scope dependencies, including product scope keys, before clearing the catalog. The runner blocks reset when scoped grants exist.
2. Pause API and scheduler writes for the maintenance window. Export the hosted `quiz` schema in custom format with `--no-owner --no-privileges`, inspect it with `pg_restore --list`, and record its SHA-256 and storage location in the restricted operations log outside the repo. Use the direct or session-pooler backup URI with standard PostgreSQL parameters. [Backup and recovery](BACKUP_RECOVERY.md#export-and-verify)
3. Run the following from `backend/`. Use the same source path and database for each operation.

   ```sh
   npm run db:migrate-question-bank -- --source /path/to/reference --reset --confirm-reset --apply --publish
   npm run db:migrate-question-bank -- --source /path/to/reference --apply --publish
   npm run db:backfill-curriculum
   ```

4. Reconcile 30,039 publications, 21 subjects, 242 topics, and 81,404 choices. Expect `created: 0`, `alreadyPresent: 30039`, and `dbConflict: 0` on the second run and 21 `already_mapped` with zero unmapped or conflicting slots. The reset commits before the batched import. If the reset succeeded and an import batch failed, resume with `--apply --publish` during the maintenance window. For rollback, use the verified backup and the prior API and Admin builds. [Recovery](BACKUP_RECOVERY.md#migration-failure)
5. Deploy the reviewed API commit, verify `/health/ready`, and then deploy the matching Render Admin and Firebase `hosting:admin` builds. Verify explanation-free submit and publish with designated staff. On the designated Android build, verify G10, G11, and G12 BIO/ECO filtering, Free Chapter 1 and Premium access to later chapters and Past Questions, MCQ and `မှန်`/`မှား` scoring with blank explanation text, Myanmar Unicode, and the readability of formula text. Record actual Android and Admin formula rendering, the database counts, backup checksum, API commit, Admin build, and Android APK build in the phase record. [Phase progress](PHASE_PROGRESS.md)

### Additive fill-in-the-blank import (without reset)

To add typed fill-in-the-blank and English initial-letter questions to the live `quiz` bank without resetting existing MCQ/true-false questions, accounts, sessions, or history:

1. Use a clean local copy of `Arkotthelegend/reference` at `b3cd3ec8f28058107e3bee1461865698016a550b` and set `DATABASE_URL` with `schema=quiz` for the intended Supabase target.
2. Run a read-only dry-run and inspect first:
   ```sh
   npm run db:migrate-question-bank -- --source /path/to/reference --dry-run --inspect-db
   ```
   Confirm `mcqTfEligibleUnique: 30039`, `fillBlankEligibleUnique: 14553` (`G10: 4042`, `G11: 4570`, `G12: 4615`, `G12_OLD: 1326`), `fillBlankInvalidRows: 139`, `fillBlankDuplicatesCollapsed: 9529`, and `fillBlankConflictRows: 31` (`13` groups).
3. Take a verified `pg_dump` backup of the `quiz` schema, then run the additive idempotent import (cannot be combined with `--reset`):
   ```sh
   npm run db:migrate-question-bank -- --source /path/to/reference --only-fill-blank --apply --publish
   npm run db:migrate-question-bank -- --source /path/to/reference --only-fill-blank --apply --publish
   ```
   Expect `created: 14553`, `alreadyPresent: 0`, `dbConflict: 0` on the first run and `created: 0`, `alreadyPresent: 14553`, `dbConflict: 0` on the second run, with existing MCQ/true-false questions untouched.
4. Deploy the updated API (enforcing MCQ-only Daily Exams and Special Competitions, and excluding `fill-blank` from Timed Exams and legacy starts) and matching Admin Web build. On Android, open a chapter with blank questions and verify **Fill in the Blank** (**ကွက်လပ်ဖြည့်**) typed grading online and offline, plus confirm Daily Exams remain MCQ-only.

## Customer support rollout

Apply `20261119010000_support_ai_token_budget` and `20261120000000_support_myanmar_ui_copy` before restarting the updated API. Verify both readiness and the migrated FAQ labels with a designated learner and staff account. Everyday AI chat is off by default and requires `AI_CONVERSATION_ENABLED=true` alongside the existing AI switches and learner opt-in. Exercise the flow with the mock provider before enabling a live provider. [Support checks](CUSTOMER_SUPPORT_AI.md#manual-android-check) · [AI configuration](AI_FREE_TIER.md)

## Premium package rollout

Verify the production `quiz` export and Prisma migration status. Apply `20261202000000_premium_product_images`, then deploy the matching API and verify that the public catalog and existing payment routes respond. Deploy only the Admin sites, then install or distribute the hosted private Android APK. The additive table can stay in place during an API rollback. [Package workflow](ADMIN_CMS.md#premium-packages)

## Android KPay and support chat rollout

For Wave support, deploy the provider-aware API before updating Admin and Android. The existing payment tables already store provider and payment method. Confirm that all API instances use KPay for legacy options and portal drafts before enabling Wave in **Packages and recipients**. Verify both receiving accounts with the operator. If reverting to a KPay-only API, disable the Wave recipient first and keep the Wave review records available to staff.

Verify the production quiz backup and Prisma status. Apply the Android KPay migration `20261129020000_android_payment_reference` and any pending approved stock FAQ migrations before deploying the API. Deploy the Admin CMS after API readiness, then build the private APK. This release keeps the installed clients’ existing difficulty contract. Leave the screenshot portal on its existing release. [Payment verification](PAYMENT_VERIFICATION.md) · [Support checks](CUSTOMER_SUPPORT_AI.md#manual-android-check)

## Membership policy rollout

1. Back up the private database. Apply `20261210000000_chapter_access` and inspect the topic chapter numbers. In Admin Catalog, confirm Chapter 1 for every subject in Grades 10, 11, and 12, including both electives. Resolve mismatches and blank mappings against the curriculum before activating the release.
2. Ask beta learners to sync old offline activity. Coordinate the API, Admin CMS, and matching Android APK rollout. Direct learners to download new packs. Old APKs can still read legacy copies already stored on the device.
3. Verify Free Chapter 1 access past ten attempts, locked later chapters, fresh downloads, Premium approval and expiry, and Daily Exam and ranked entry. Confirm the active full-access product and KPay recipient. The membership flag remains relevant to KPay and Everyday AI configuration.

## Profile photo rollout

1. In the API release checkout, point the backend migration commands at the private production `quiz` schema. Run `npx prisma migrate status` from `backend/` and confirm the pending migrations match the release. Use a TLS direct or session-pooler connection to save a restricted custom-format backup of `quiz` with `pg_dump`. Verify its manifest with `pg_restore --list` and record the checksum.
2. Run `npm run db:migrate` from `backend/` to apply `20261129000000_profile_photo` and `20261129010000_ranking_profile_photos`. Check that Prisma reports the schema is up to date. Both migrations are additive and need no backfill. Their database objects can stay in place after an API rollback. [Database model](DATABASE.md#profile-photos)
3. In Render, deploy the reviewed API commit. Check that `/health/ready` returns HTTP 200 and that an unsigned request to `/v1/me/profile-photo` returns HTTP 401.
4. On a build with profile controls, use a designated learner to upload a photo, reopen Profile and verify the saved image, then remove it. To check leaderboard sharing, enable it for the current photo and verify a second signed-in learner can see the thumbnail on applicable boards. Refresh after replacement or removal to verify the default icon. [Learner guide](ANDROID_APP.md#profile-photo)

## Existing hosted test setup

The original hosted test setup uses a Render Docker service for the API and Cloudflare Pages for the Vite sites. The Firebase Hosting steps above replace the Cloudflare Pages steps when using Firebase for the web frontends. [Render free services](https://render.com/docs/free) · [Cloudflare Pages limits](https://developers.cloudflare.com/pages/platform/limits/)

The repository contains the deployment configuration. Follow the steps below in accounts you control to bring it online.

## Phase 7 payment portal and private storage

1. Run [payment-evidence.sql](../backend/prisma/supabase/payment-evidence.sql) in the testing Supabase project's SQL Editor. It provisions the private bucket and blocks direct browser access with a restrictive Storage policy. The bucket accepts re-encoded WebP up to 5 MiB. Lower the limit if needed for your deployment. [Private bucket fundamentals](https://supabase.com/docs/guides/storage/buckets/fundamentals), [Storage access control](https://supabase.com/docs/guides/storage/security/access-control)
2. In Render, set `SUPABASE_STORAGE_URL` to the HTTPS project origin and `SUPABASE_STORAGE_KEY` to a server-only Supabase secret key or legacy service-role key. Do not put this key in Vite variables or Android. Set `PAYMENT_EVIDENCE_MAX_BYTES` and `PAYMENT_EVIDENCE_RETENTION_DAYS` as needed. [Supabase API keys](https://supabase.com/docs/guides/getting-started/api-keys)
3. Create a second Cloudflare Pages project with root directory `payment-web`, build command `npm run build`, output directory `dist`, and the same public Vite variables as the CMS. A repo with both sites uses two Pages projects. Register or reuse a Web app from the same Firebase project as Android and allow the applicable testing origins. Set `VITE_API_URL` to the API HTTPS origin. [Cloudflare Pages React deployment](https://developers.cloudflare.com/pages/framework-guides/deploy-a-react-site/)
4. Add exact CMS and portal Pages origins to `CORS_ORIGINS` on Render, separated by commas. Locally, use `http://localhost:5173,http://localhost:5174` and run `npm run dev` in each app. Point both at the same local API.
5. In the CMS with a Superadmin account, configure any additional Superadmin or Admin staff accounts, an authorized test recipient, and a test package with integer MMK pricing. Run the [Phase 7 scenarios](TESTING.md) with a simulated transfer ledger and synthetic screenshots. Confirm with a direct anonymous request that the hosted bucket cannot serve evidence publicly.
6. Choose an operator and schedule for retention cleanup. Run the payment audit tab's cleanup action regularly, repeating until eligible work is exhausted. A targeted deletion requires the evidence UUID and a confirmation. Establish the applicable retention rules before creating real financial records.

The tested deployment configuration uses Firebase Authentication for continuity with existing accounts. Supabase Free currently includes 1 GB of object storage. Watch storage, egress and database usage. Render Free can sleep after 15 idle minutes and usually takes about a minute to wake. Cloudflare Pages applies free-plan limits to builds and assets. Check provider limits before public testing. [Supabase pricing](https://supabase.com/pricing), [Render Free](https://render.com/docs/free), [Cloudflare Pages limits](https://developers.cloudflare.com/pages/platform/limits/)

## 1. Firebase and PostgreSQL

1. Create a Firebase project, enable **Email/Password**, and create test accounts under **Authentication → Users**. Register a Web app and copy its `projectId`, `apiKey`, and `appId` from **Project settings**. Use the same Firebase project in the API, admin site, and Android build. [Firebase setup for web](https://firebase.google.com/docs/web/setup)
2. Provision PostgreSQL and copy your provider's runtime connection URI for `DATABASE_URL` and a connection URI that supports migrations for `DIRECT_URL`. Add `schema=quiz` to both URLs and enable TLS according to your provider. Percent-encode any reserved characters in the database password. Keep both URLs in the backend environment.

   ```dotenv
   DATABASE_URL=postgresql://DB_USER:PERCENT_ENCODED_PASSWORD@DB_HOST:5432/DB_NAME?schema=quiz&sslmode=require&connection_limit=3
   DIRECT_URL=postgresql://DB_USER:PERCENT_ENCODED_PASSWORD@DB_HOST:5432/DB_NAME?schema=quiz&sslmode=require
   ```

3. From `backend/` on your workstation, use the test database URLs in your shell or private `.env`. Run `npm ci`, `npm run build`, `npm run db:migrate`, and optionally `npm run db:seed`. Follow the [admin setup](ADMIN_CMS.md#first-super-admin) for the first Super Admin.
4. The private `quiz` schema stores diagrams, exam sessions and saved selections. The database image limit is 256 assets, each at most 256 KiB after conversion. The backend finalizes expired exams when accessed, including after a cold start.

## 2. Render API

Connect a repository containing these files. Use the root `render.yaml` Blueprint, or create a **Docker** web service with the Free instance type, root directory `backend`, Dockerfile `./Dockerfile`, and health check `/health`. Apply migrations before rollout. The container binds to Render's injected `PORT`. Use a single instance for the test deployment. [Render Blueprint specification](https://render.com/docs/blueprint-spec), [Render monorepos](https://render.com/docs/monorepo-support).

Set `DATABASE_URL`, `DIRECT_URL`, `FIREBASE_PROJECT_ID`, and `FIREBASE_API_KEY`. Use the Firebase Web API key for the project's Identity Toolkit API. Set `CORS_ORIGINS` to the exact Pages origin, such as `https://myanmar-practice-admin.pages.dev`, without a trailing slash. You can update it after Pages assigns its hostname. Leave `ENABLE_SWAGGER=false` for public testing. Verify `https://YOUR-API.onrender.com/health` returns `{"status":"ok"}`.

## 3. Cloudflare Pages admin

Create a Pages project from the same repository with root directory `admin-web`, build command `npm run build`, and build output directory `dist`. Use Node 22 and set these build environment variables. [Cloudflare Pages React guide](https://developers.cloudflare.com/pages/framework-guides/deploy-a-react-site/).

| Variable | Value |
| --- | --- |
| `NODE_VERSION` | `22` |
| `VITE_API_URL` | The Render HTTPS origin |
| `VITE_FIREBASE_PROJECT_ID` | The Firebase Web app's `projectId` |
| `VITE_FIREBASE_API_KEY` | The Firebase Web app's `apiKey` |
| `VITE_FIREBASE_APP_ID` | The Firebase Web app's `appId` |

Vite puts `VITE_*` values in public JavaScript. Keep secrets out of these variables. Redeploy after changing a build variable. Add the resulting origin to Render's CORS allowlist and verify admin login and publishing. Preview domains are separate origins and need their own allowlist entry if used for testing.

## Build an Android test APK

In `android-app/`, pass the public settings to the debug build. Use the deployed **HTTPS** API origin. For Android Studio, the same keys can go in your private `~/.gradle/gradle.properties` or in its process environment.

```sh
./gradlew :app:assembleDebug \
  -PPRACTICE_API_DEBUG=https://YOUR-API.onrender.com \
  -PPRACTICE_FIREBASE_PROJECT_ID=YOUR_PROJECT_ID \
  -PPRACTICE_FIREBASE_API_KEY=YOUR_WEB_API_KEY
```

On Windows, invoke `.\gradlew.bat` and put the arguments on one line. Install `app/build/outputs/apk/debug/app-debug.apk` on an Android 8.0+ test device with `adb install -r` or the system installer. Sign in with a Firebase learner account and run the [manual testing checklist](TESTING.md). The local debug build uses `http://10.0.2.2:3000` by default. The release build takes an HTTPS API origin from `PRACTICE_API_RELEASE`.

## Upgrade to Phase 3

Before a hosted rollout, follow the [database backup and migration steps](DATABASE.md). Apply the migration from a workstation or let the Render container run it at startup. After `/health` succeeds, open an existing result and start a timed exam with a confirmed learner. Allow the API to wake if the first request is slow, then retry. Verify the expired result after reopening the app and confirm that the Cloudflare-hosted admin can still publish new content.

## Upgrade to Phase 4

Back up the private `quiz` schema and apply `20261110010000_phase_four` with `npm run db:migrate` or Render startup. The migration creates the private signing key used for sync cursors. Keep the schema and signing key on the server. The existing Android APK flags and Cloudflare Pages settings still apply.

Build the debug APK against the hosted HTTPS API. With a confirmed learner, download a pack, disable connectivity, finish a practice session, then reconnect and verify that history and progress reconcile. Repeat after publishing a changed revision. Hosting sleep can delay downloads and background sync. Device storage, database size and provider transfer quotas also apply. [Offline testing checklist](TESTING.md)

## Upgrade a Phase 1 environment

1. Back up the private `quiz` schema, including its migration ledger, using `pg_dump --format=custom --schema=quiz --file=quiz-before-phase2.dump` with PostgreSQL connection settings. Use the provider's standard connection URI without Prisma-specific parameters such as `schema` or `connection_limit`. Use a PostgreSQL client compatible with the server and test restoring the backup in an isolated environment.
2. Pause Phase 1 write traffic. Apply `20261108010000_phase_two` with `npm run db:migrate` from `backend/`. It backfills the published and working revision pointers and the original single-answer selections. It preserves existing publications using their recorded publication times and leaves historical reviewer and editor attribution empty where Phase 1 had no record.
3. Start the Phase 2 API and admin, check `/health`, and verify a published Phase 1 question and an existing result. Then resume writes.

The Phase 2 migration wraps schema and backfill work in a database transaction. If it fails, inspect the migration log and verify the transaction rolled back before running `npx prisma migrate resolve --rolled-back 20261108010000_phase_two` and retrying. After a successful rollout, prefer a forward fix to retain newer revisions and reports. If a full rollback is required, pause writes and restore the pre-upgrade snapshot together with the Phase 1 app versions. Restoring that snapshot discards writes made after it was taken. Preserve the Auth UUID mapping when validating the restore.

## Upgrade to Phase 5

Back up the private schema and apply `20261110020000_phase_five`. Build the Android debug APK with the hosted HTTPS settings. Create learner, competition manager and reviewer accounts. Publish an independently approved protected question and schedule a small event. With two learners, check provisional ranks and both rating changes after Myanmar midnight. The Competition desk can run Reconcile until FINALIZED.

Use one API instance for the current process-local rate limits. Persisted deadlines and pairs allow a sleeping API to catch up on the next relevant request.

## Rollback

Roll back Hosting to the previous release in Firebase. Re-deploy the last verified API image or commit in Render. Phase 8 adds an independent FAQ table, so the previous app and API can operate with the extra table present. For schema or data failures, follow the restore runbook on a disposable target and inspect writes since the backup before any live recovery decision. Record the Git SHA, Hosting versions, migration name and APK digest in the release log.

## Grammar notes rollout

Before releasing the December 21 practice changes, apply `20261221000000_subject_order` with `npm run db:migrate`, then release the API before the CMS and Android client. Check both Free and full Premium Grammar responses, refresh packs, verify subject order and test notification permission on a device. Older APKs contain bundled exercises and need upgrading. The seed source is now `backend/prisma/grammar_notes.json`. Check existing CMS edits before seeding as the script updates note blocks and ordering.

Apply migration `20261212000000_grammar_notes` (`npm run db:migrate` from `backend/`) before deploying the API and Admin builds that expose `/v1/grammar-notes` and **Content → Grammar notes**. To populate the existing 86 topics and 2,527 unique sentences from 2,548 source entries so staff can edit them immediately in the CMS, run `npm run db:seed-grammar-notes` from `backend/` on an empty catalog. If `GrammarTopic` is not yet seeded, Android automatically retains only its bundled public notes in `assets/grammar_notes.json`.

The support migration changes the FAQ key and permits multiple entries per category and language. If the support release needs rollback, turn off AI first and keep the new FAQ editing routes behind maintenance until a compatible API/admin pair is available. Rehearse a forward fix or coordinated rollback on a disposable copy before restoring any live schema.
