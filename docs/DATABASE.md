# Learning data and migration

## Custom competitions

Migration `20261231000000_custom_competitions` adds `CustomCompetitionDateMode` (`SINGLE_DAY`, `DATE_RANGE`), `CustomCompetitionStatus` (`DRAFT`, `PUBLISHED`, `ARCHIVED`), `CustomCompetition`, `CustomCompetitionPoster` (compressed WebP bytes), `CustomCompetitionSubmission` (one per `(competitionId, userId)` storing `participantName`, `currentGrade`, `phoneNumber`, optional `answerText`, `status`, `adminNote`, and reviewer metadata), and `CustomCompetitionSubmissionImage` (up to 5 ordered compressed WebP answer photos per submission). Deleting a competition cascades its poster and submissions; account deletion explicitly deletes the learner's `CustomCompetitionSubmission` rows and images. Legacy `CompetitionEvent`, `CompetitionSeason`, and leaderboard tables remain untouched. [API contract](API.md#custom-competitions)

Migration `20261231010000_custom_competition_rewards` adds `CustomCompetitionRewardTier` (`FIRST`, `SECOND`, `THIRD`, `SPECIAL`) and `CustomCompetitionReward` (unique per `submissionId`, storing `tier`, `achievementLabel`, optional `message`, `awardedById`, `awardedAt`, and nullable `popupSeenAt` for the one-time Android celebration popup). Account deletion removes `CustomCompetitionReward` rows before `CustomCompetitionSubmission`.

Migration `20261231020000_daily_exam_subject_allocation` adds nullable `subjectAllocation JSONB` on `DailyExamConfiguration`. When `NULL`, `DailyExamGenerator` splits `questionCount` evenly across all 6 slots (`AUTO`); when set to a validated 6-slot map summing to `questionCount` (`6–50`, allowing `0` to skip a subject), readiness checks and upcoming paper generation use those exact per-subject counts (`CUSTOM`).

## Subject notes

Migration `20261223000000_study_notes` adds `StudyNote`. A row stores working JSON, a separately published snapshot and versions, including captioned WebP images. Seed topics are read from the bundled catalogue until first written. Their SHA-256 keys derive from the existing Android topic IDs. New topics use UUIDs. A non-null live version with null live content hides a topic. Saves check the working version and record an audit event in the same transaction. Back up the database and keep the baseline with the release. [Editor](ADMIN_CMS.md#subject-notes)

Migration `20261231030000_custom_note_subjects` adds `StudyNoteSubject` for grade-scoped (`G10`, `G11`, `G12`) custom note subjects managed by `NOTES_ADMIN` and `SUPER_ADMIN`. Each row stores a lowercase slug `key` (excluding built-in keys `my`, `phy`, `chem`, `eco`, `en`, `grammar`), bilingual `titleEn`/`titleMy` and optional `subtitleEn`/`subtitleMy`, a JSON array of 1–12 sections (`{ key, labelEn, labelMy }`), `status` (`DRAFT` | `PUBLISHED` | `ARCHIVED`), `sortOrder`, and optimistic `version`. Custom topics live in `StudyNote` using the 3-segment group format `G10|G11|G12/<subjectKey>/<sectionKey>`.

## Android app text

Migration `20261222000000_app_text` adds append-only `AppTextRevision` snapshots of sparse overrides, indexed by publication status and version. Each draft or publication has a version, actor ID and timestamp. The write and admin audit log commit together. Retain rows for history and recovery. [Publication workflow](ADMIN_CMS.md#android-app-text)

Migration `20261205000000_scheduled_competition_scale` extends `20261204020000_scheduled_competitions` with nullable `"entryEndsAt" TIMESTAMP(3)` on `CompetitionEvent`, raises the `"CompetitionEvent_window_check"` capacity ceiling to `1000` with `entryEndsAt` bounds (`startsAt < entryEndsAt <= endsAt`), and scopes `"CompetitionEvent_one_daily"` to `WHERE status NOT IN ('DRAFT', 'CANCELLED') AND format = 'DAILY'` so multiple `SCHEDULED_WINDOW` events can share a Myanmar date. Apply both migrations before deploying the matching API. [Release procedure](DEPLOYMENT.md#scheduled-competition-rollout)

Migration `20261205010000_daily_competition_maker` extends `"CompetitionEvent_window_check"` to accept a same-date opening time for `DAILY` events with the existing next-midnight close. It keeps legacy daily rows valid, retains the minimum full-sitting window, and leaves the one-daily-event index in place.

Apply migrations from `backend/` with `DATABASE_URL` and `DIRECT_URL` pointing to the private `quiz` schema.

Migration `20261221000000_subject_order` adds `Subject.sortOrder` and assigns the starting curriculum order to existing subjects. New subjects default to 100.

## Grammar notes

Migration `20261212000000_grammar_notes` adds standalone `GrammarTopic` and `GrammarItem` tables (plus `GrammarGroup` and `GrammarTopicStatus` enums) completely decoupled from `Subject`, `Topic`, `Question`, `PracticeSession`, and `QuestionBank` reset scripts. Run `npm run db:seed-grammar-notes` from `backend/` on an empty catalog to load 86 topics and 2,527 distinct exercises from `backend/prisma/grammar_notes.json`. Review existing CMS changes first because seeding updates notes and ordering. The default `scripts/export-grammar-notes.mjs` export writes the complete server seed and a separate Android asset containing only public notes and counts.

## Multi-role admin assignments

Migration `20270102010000_multi_admin_roles` drops the single-role unique index `UserRole_userId_key` from `UserRole` while keeping the composite primary key `(userId, roleCode)`. This allows an account to hold multiple specialist roles (`QUESTION_EDITOR`, `QUESTION_AUTHOR`, `NOTES_ADMIN`) simultaneously; the API enforces Option A exclusivity so `SUPER_ADMIN` supersedes specialist roles. No data backfill is required. [Migration](../backend/prisma/migrations/20270102010000_multi_admin_roles/migration.sql)

## Two admin roles and Google sign-in FAQ

Migration `20261204010000_two_admin_roles` consolidates non-Superadmin legacy staff roles into `ADMIN`, removes legacy role rows, enforces one staff role per account via unique `UserRole(userId)`, and excludes payment permissions from `ADMIN`. [Migration](../backend/prisma/migrations/20261204010000_two_admin_roles/migration.sql) · [Rollout](DEPLOYMENT.md#two-admin-roles-and-account-directory)

Migration `20261204000000_google_sign_in_faq` refreshes the original version-1 published `ACCOUNT:en` and `ACCOUNT:my` FAQ answers to mention **Continue with Google** while preserving staff revisions. [Migration](../backend/prisma/migrations/20261204000000_google_sign_in_faq/migration.sql) · [Rollout](DEPLOYMENT.md#android-google-sign-in-rollout)

## Premium package covers

The Premium package rollout adds `PremiumProductImage` through migration `20261202000000_premium_product_images`. The table keeps one optional WebP cover per package and caps each image at 256 KiB. Existing packages need no backfill. [Rollout](DEPLOYMENT.md#premium-package-rollout)

## Question-bank replacement

The replacement is a data operation on the existing `quiz` schema. The scoped reset deletes catalog and question records and their practice, exam, bookmark, report, import receipt, review, and competition dependencies in foreign-key order. It resets account bookmark counters for the new bank and checks row counts for retained accounts, permissions, payments, entitlements, support, configuration, and audit records. Maintain a verified backup and keep writers paused through import reconciliation.

The pinned manifest recreates public questions as first published revisions with ordered choices and empty explanations. Grade 12 past topics use `chapterNumber = null` and their questions carry the `past-question` tag. A subject-scoped entitlement matches a subject UUID. A pack-scoped entitlement matches the question pack code. Replacing those keys requires a planned mapping that also accounts for product scope keys and payment snapshots. [Cutover procedure](DEPLOYMENT.md#question-bank-replacement-cutover)

## GitHub question import

Migration `20261201000000_github_question_import` adds `QuestionImportSession` for account-bound discovery and preview data and `QuestionImport` for durable receipts. Sessions expire after an hour. Import activity removes expired sessions. Receipts store the repository, commit, actor, destination, source mapping, file paths and blob SHAs, counts, item issues and created question IDs.

Unique selection and preview keys make confirmation idempotent. The selection includes repository, commit, mapped source chapter and subsection, sorted files and destination topic. PostgreSQL serializes imports to the same subject. The confirmation transaction creates any approved catalog entries, first draft revisions with ordered options, audit entries and the receipt. Failed writes roll back together. Duplicate matching checks the mapped grade and chapter family in the destination subject as well as the selected topic. Existing head and published revisions and an imported question's original prompt help identify duplicates and answer conflicts. Question IDs and published revisions follow the existing revision workflow.

The migration adds tables and indexes without a data backfill. The initial Super Admin can delegate importer and reviewer roles on a migrated database with zero subjects, topics and questions. [Migration](../backend/prisma/migrations/20261201000000_github_question_import/migration.sql) · [Rollout](DEPLOYMENT.md#github-question-import-rollout)

## Membership and payment notices

Migration `20261129030000_membership_policy` adds `DailyQuestionAllowance`, keyed by learner and Myanmar calendar day, and `OfflineQuestionPermit`, keyed by learner and request ID. An online charge or offline reservation updates the daily balance in the same transaction as its reservation or session. Each accepted offline start debits the issued permit once. Room version 5 adds a local permit and balance while keeping installed packs, sessions and outbox rows.

The migration adds the `ON_HOLD` payment state and `PaymentNotice`. Hold and full-plan approval notices reference the corresponding immutable review event. The approval, entitlement grant and notice commit together. Existing grants, payment histories and portal submissions retain their existing scope and duration. [Migration](../backend/prisma/migrations/20261129030000_membership_policy/migration.sql)

## Learner notifications and announcements

Migration `20261227000000_learner_notifications` adds `AppAnnouncement` (broadcast EN/MY updates and announcements), `AnnouncementRead` (per-user read receipt composite key `userId, announcementId`, cascading on delete), and `LearnerNotification` (per-user `UPDATES`/`REPORTS` alerts generated automatically on question report resolutions, payment reviews, and support replies, cascading on delete). Account deletion explicitly removes `AnnouncementRead` and `LearnerNotification` rows. [Migration](../backend/prisma/migrations/20261227000000_learner_notifications/migration.sql)

## Profile photos

`ProfilePhoto` holds one row per internal `AppUser.id`. A database constraint caps the full WebP `BYTEA` at 64 KiB, the foreign key cascades account deletion, and one upsert replaces the bytes atomically. Removing the photo deletes its live row. The additive migration requires no backfill. Existing accounts display the default icon until they upload. PostgreSQL backups include saved photos. [Profile photo migration](../backend/prisma/migrations/20261129000000_profile_photo/migration.sql)

The ranking photo migration adds nullable `rankingThumbnail` bytes capped at 8 KiB. NULL means the photo is private. Existing photos stay private after upgrade. A database trigger clears the thumbnail when the full photo is overwritten, including by an earlier API version during rollback. The ranking query reads shared thumbnails for the current page and current learner using account IDs internally. [Ranking photo migration](../backend/prisma/migrations/20261129010000_ranking_profile_photos/migration.sql)

Phase 7 adds the product, recipient, submission, evidence revision, review event, entitlement, payment audit, and support ticket tables, a Premium flag, and a nullable pack code on questions. Existing questions default to free. The incremental migration adds payment and support permissions, narrowly scoped receipt and fulfillment uniqueness, integer amount and scope constraints, and append-only review and audit records. The draft snapshot and approved submissions are protected from updates. Android Room automatically migrates existing databases to version 3 and retains learning records. Use the separate Supabase bucket setup script for financial files. [Phase 7 migration](../backend/prisma/migrations/20261114000000_phase_seven/migration.sql), [storage setup](DEPLOYMENT.md)

```sh
npm ci
npm run build
npm run db:migrate
npm run db:seed
```

Seeding is optional in an existing environment. The Phase 3 migration is `20261110000000_phase_three`.

| Record | Purpose |
| --- | --- |
| `PracticeSession` | Owner, subject, mode, start and completion timestamps. Exams also store the fixed duration, deadline and final score. An active-exam partial unique index allows one active exam per learner. |
| `PracticeItem` | Stable position and revision snapshot, with exam visit and review flags. |
| `ExamSelection` | Editable option choices keyed by item and option. Composite foreign keys constrain both to the same revision. Finalization moves selections into graded records. |
| `Answer`, `AnswerSelection` | One immutable grade per answered item and the exact selected option IDs. |
| `Progression` | Existing per-subject counts kept in sync transactionally for legacy clients. |
| `QuestionBookmark` | One bookmark per learner and stable question ID, independent of the publication revision. |

An exam result is the finalized session plus its graded items. An unanswered item has no grade row. The completion transaction writes all grades, updates legacy progression, removes drafts, and saves the result state together. The database stores newly generated learning timestamps in UTC. Existing rows retain their timestamps, and existing sessions default to `PRACTICE`.

A study day has at least one graded answer during the Asia/Yangon calendar date. Normal answers use their save time. Exam answers use the manual submission time or the deadline when finalized on expiry. The streak counts consecutive study days ending today or yesterday. The progress API derives counts from graded records, so retries and unsubmitted exam drafts do not add activity.

Migration `20261119010000_support_ai_token_budget` adds `SupportAiUsage.reservedTokens` with a zero default for earlier usage rows. Both chat modes reserve estimated tokens alongside request counts. `20261120000000_support_myanmar_ui_copy` aligns three stock Myanmar answers with the Android labels and matches the original published answer and version to preserve staff edits. [Support guidance](CUSTOMER_SUPPORT_AI.md) · [AI quota settings](AI_FREE_TIER.md)

## Upgrade and recovery

1. Before upgrading, back up the private `quiz` schema and its Prisma migration ledger with a PostgreSQL client compatible with your database. Set `POSTGRES_URL` to the provider connection URI without Prisma query parameters.

   ```sh
   pg_dump --dbname="$POSTGRES_URL" --format=custom --schema=quiz --file=quiz-before-phase3.dump
   ```

2. Test the restore on an isolated empty database. Set `RECOVERY_POSTGRES_URL` to that database's PostgreSQL URI.

   ```sh
   pg_restore --dbname="$RECOVERY_POSTGRES_URL" --no-owner --exit-on-error quiz-before-phase3.dump
   ```

   Pause writes for the migration, run `npm run db:migrate`, and then start the updated backend. Verify health, a saved Phase 2 result and a new timed exam before reopening write traffic.
3. If the Phase 3 migration fails, inspect the migration ledger and PostgreSQL log. Once you verify the transaction rolled back, use `npx prisma migrate resolve --rolled-back 20261110000000_phase_three`, correct the cause, and retry.
4. After a successful migration, prefer a forward fix so you retain exams and new study history. If you must restore the pre-upgrade database, pause writes and restore the backup with the matching Phase 2 application versions. Export any newer records needed for reconciliation before restoring. Keep the original Supabase Auth user IDs.

## Phase 4 additions

Apply `20261110010000_phase_four` using `npm run db:migrate`. It adds `PracticeSession.source`, defaults existing records to `ONLINE`, and constrains `OFFLINE` sessions to practice. `SyncEventReceipt` records accepted event IDs and payload fingerprints per account. `BookmarkSyncState` stores the last state and version for each stable question ID, including removals. A trigger versions existing API writes and offline events alike. The migration backfills existing bookmarks and creates a private signing key for account-scoped cursors.

Before production rollout, take a `quiz` schema backup as above. Use a Phase 4 filename and include the migration ledger. If migration fails, verify rollback before `npx prisma migrate resolve --rolled-back 20261110010000_phase_four`. A restored older snapshot loses records accepted after its backup time. Preserve matching mobile and API versions for restore testing.

The app upgrades Room from 1 to 2 using the checked-in schemas and an additive Room migration. Existing cache and outbox rows are preserved. Pack and session rows have separate lifecycles, and account ownership is part of their primary and foreign keys. [Room and storage behavior](OFFLINE_SYNC.md)

## Phase 5 upgrade

Back up and restore-test the private `quiz` schema. Apply `20261110020000_phase_five` using `npm run db:migrate`. The transactional migration adds a public-by-default bank flag and a nullable competition event reference to existing exam sessions. Existing question, session, progress and sync records keep their IDs.

`CompetitionSeason` defines nonoverlapping periods and versioned rating rules. `CompetitionEvent` holds a fixed ordered `CompetitionQuestion` snapshot and checksum. `CompetitionEntry` binds the user, event and online exam through a composite foreign key. `CompetitionSignal` stores deduplicated observations. `RatedMatch` persists participants and outcome before `RatingEvent` records their immutable changes. `UserRating` is the indexed current projection, `CompetitionAchievement` deduplicates awards, and `CompetitionWeek` records archived periods. The existing `AdminAuditLog` stores sensitive operations.

Validate an existing result and offline sync receipt, verify the role grants, then publish a test event. Prefer a forward repair after new writes. Restoring the previous backup discards subsequent writes.

## Firebase Authentication upgrade

Migration `20261113000000_firebase_auth` adds a unique Firebase project ID and UID pair to `AppUser`. Existing app UUIDs keep their associated roles, history and offline ownership records. Fresh Firebase accounts receive an app UUID on first sign-in.

For an existing Supabase deployment, verify the Firebase project and UID for each legacy account before cutover. While sign-ins are paused, set `firebaseProjectId` and `firebaseUid` on that account's existing `AppUser` row. Use the original app UUID to identify the row and require an independently verified account mapping. Each pair can belong to only one row. Have users sign in again with Firebase after the change.

## Admin account activity migration

Migration `20261119000000_account_activity` adds nullable `displayName`, `email` and `lastActiveDay` to `AppUser`, with an index on `lastActiveDay`. Apply it before starting the updated API. Existing internal account IDs and roles stay in place. The API fills these fields when an account next authenticates. The activity field stores the most recent `Asia/Yangon` calendar date per account. The dashboard derives the current day's count from that date. [Deployment](DEPLOYMENT.md#render-admin-update)

## Android KPay reference records

The Android KPay migration adds an immutable `PaymentSubmission.source` field. Existing rows default to `SCREENSHOT`. Android records use `ANDROID_REFERENCE` and require a reference and submission time. Approval uses the existing receipt and entitlement uniqueness constraints. [Migration](../backend/prisma/migrations/20261129020000_android_payment_reference/migration.sql)

## Curriculum and autonomous Daily Exam

Migration `20261208000000_curriculum_and_daily_exam` adds:

- Enums `SchoolGrade` (`G10`, `G11`, `G12`), `SubjectCombination` (`BIO`, `ECO`), `CurriculumSubject`, `CurriculumApplicability` (`COMMON`, `BIO_ONLY`, `ECO_ONLY`), `DailyExamOccurrenceStatus`, and `DailyExamEntryStatus`.
- Nullable `schoolGrade`, `subjectCombination`, and `curriculumUpdatedAt` on `AppUser` with check constraint `AppUser_curriculum_pair_check` ensuring grade and combination are both null or both set.
- Curriculum mapping columns (`schoolGrade`, `curriculumSubject`, `applicability`) on `Subject` with `Subject_curriculum_consistency_check` and partial unique index `Subject_grade_curriculum_unique` preventing duplicate grade-subject slots.
- Nullable `PracticeSession.subjectId` plus `dailyExamPaperId` (`PracticeSession_subject_or_daily_exam_check`), linking Daily Exam sessions into the existing session/item engine.
- `DailyExamConfiguration`, `DailyExamOccurrence`, `DailyExamPaper`, `DailyExamPaperItem`, `DailyExamEntry`, and `DailyExamSchedulerRun`, with `check_item_bank()` validation (migration `20261216010000_daily_exam_public_bank` requires public Daily Exam items at their frozen paper positions and ranked-only manual competition items at their fixed positions) and append-only/immutability triggers (`protect_daily_exam_paper_item()`, `protect_daily_exam_entry()`).

Run `npm run db:backfill-curriculum` from `backend/` to inspect (`dry-run`) or apply (`--apply`) heuristic curriculum classification across legacy subjects (`already_mapped`, `mappable`, `ambiguous`, `conflict`, `unmapped`) before enforcing `CURRICULUM_REQUIRED=true`. [Backfill script](../backend/prisma/backfill-curriculum.ts) · [Migration](../backend/prisma/migrations/20261208000000_curriculum_and_daily_exam/migration.sql)


## Chapter access

Migration `20261210000000_chapter_access` adds nullable `Topic.chapterNumber` with a 1–999 check constraint. The backfill uses unambiguous numeric import receipts and explicitly numbered catalog names. Null topics require an entitlement. Historical daily allowance and reservation tables are retained for rollback and data history.
