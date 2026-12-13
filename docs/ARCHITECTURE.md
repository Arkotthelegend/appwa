# Platform architecture

The Kotlin Android app and the React Admin and Payment sites use the NestJS REST API. The sites are separate Firebase Hosting targets. The Admin CMS also has a Render static site. Firebase Authentication issues the ID token, the API verifies it and checks the account, and PostgreSQL resolves the identity to an internal UUID with application roles and entitlements. [Authentication](AUTHENTICATION.md) · [Hosted endpoints](DEPLOYMENT.md)

```mermaid
flowchart LR
  Sites["Firebase Hosting · Admin and Payment<br/>Render Static Site · Admin"] --> API["Render · NestJS API"]
  Android["Android · Compose"] --> API
  Sites --> Auth["Firebase Authentication"]
  Android --> Auth
  API --> Auth
  API --> DB[("Supabase PostgreSQL · quiz")]
  API --> Evidence["Supabase Storage · private payment evidence"]
  Android --> Room[("Room · offline packs and sync queue")]
```

## Manual payment and premium access

Private Android builds send KPay references to NestJS under the learner’s Firebase identity. The separate React portal uses the same identity and APIs for screenshot submissions, with NestJS mediating private Supabase evidence uploads and reads. PostgreSQL snapshots package terms for both paths. CMS approval after independent KBZPay verification atomically records the decision and creates the entitlement. The learning API uses that entitlement for catalog, sessions, collections, assets, and pack access. Android's Account access screen reads the same entitlement state, and the client checks expiring authorizations for downloaded Premium content. Support has built-in FAQs, owner-scoped review status, and a ticket queue for staff. [Payments](PAYMENT_SYSTEM.md) · [Premium access](PREMIUM_ENTITLEMENTS.md)

## Content and publication

```mermaid
flowchart LR
  Draft --> Review["In review"]
  Review --> Changes["Changes requested"]
  Changes -->|"Save new revision"| Draft
  Review -->|"Approve"| Approved
  Review -->|"Superadmin approves and publishes"| Published
  Approved --> Published
  Published -->|"Open new draft"| Draft
  Published --> Archived
```

A question holds a stable ID, its original creator, a working revision pointer, and an optional published revision pointer. Each draft save adds a snapshot containing the topic, question type, options, explanation, tags, references, diagrams and authorship. Moving a question to a new topic changes its catalog placement after publication. Previous publications keep their original topic and keys.

Publication switches the pointer and archives the previous publication in one transaction. A Superadmin can commit approval and publication in the same transaction. A regular Admin's contributions require an independent reviewer. Every operation affecting a draft checks its version. A serializable transaction retries database serialization conflicts, then detects stale client versions and returns HTTP 409. Review decisions and administrative audit events are append-only. The database enforces snapshot content immutability, matching pointer ownership and publication state.

## Learning sessions

A practice or exam session stores a stable order of immutable revision IDs. Configured sessions select from the current published pointers and prefer unseen or least recently served questions. A normal practice answer writes one grade and returns feedback immediately. A repeated answer with the same set returns the saved grade. Phase 1 requests can still send a single `optionId` and receive `correctOptionId`.

An exam uses the same session and item tables and stores a UTC start and deadline, duration, visit and review flags, and editable option selections. The database allows one active exam per learner. Exam reads and writes lock the owned session row, then sample PostgreSQL's clock. At or after the deadline the transaction freezes the saved choices, records grades, and completes the session at the deadline. Manual completion uses the same transaction before the deadline. A late write returns 410 after the finalization commits. Access through exam state, active session discovery, history, or progress can finalize an expired exam without a worker.

The active exam response exposes learner selections, prompt, choices and stem diagrams. Grading keys and explanations, including their private diagrams, become available when the exam finishes. Reports retain their original revision association. Historical results use pinned revisions, even after republication or archive.

Compose screens use Navigation Compose, an activity-scoped Hilt ViewModel and a StateFlow. The repository handles Retrofit and preserves the existing Room cache for normal practice. Android derives remaining time from the latest server time and deadline, anchored to `SystemClock.elapsedRealtime()`. Returning to the foreground or polling while active refreshes the anchor. A zero countdown triggers an exam state request and lets the server decide whether to finalize. An encrypted refresh token restores sign-in. Server session discovery and saved item state restore the exam and the visible question.

Learning analytics derive from the existing graded records, including normal answers recorded before session completion. Draft exam answers enter analytics only at finalization. The study day uses Asia/Yangon, and bookmarks point to stable question IDs. Review mastery is based on the latest grade for each question previously answered incorrectly.

## Offline learning

Android reads downloaded Normal Practice from Room and stores checked diagrams in private files. A saved attempt owns a revision snapshot independently of its pack. Practice writes and outbox events commit together. WorkManager uploads bounded account-specific batches and applies bookmarks and progress using a signed cursor. The backend recomputes offline grades and stores them as ordinary unverified practice. Pack manifests detect changes in the published catalog and direct the downloader to the changed content. [Offline architecture and sequence](OFFLINE_SYNC.md)

## Explanation assignments and reports

Assignments pin an initial revision and track a working revision. An assigned explanation writer can save only explanation text or its diagram and must submit that version for review. Review notes remain visible on the task across revisions.

A learner report references a revision in that learner's practice history. Reports are deduplicated by learner, revision and reason and limited per learner in PostgreSQL. Reports and review decisions keep timestamped history. The learner can read their own resolution from the Android report screen.

## Image storage and rich text

PNG, JPEG and WebP files are decoded, dimension-limited and re-encoded as static WebP. Images are private rows in the `quiz` PostgreSQL schema and served by authorized API routes. This keeps local and hosted Phase 2 on the same storage path and limits image storage to about 64 MiB of encoded data. Admin previews render Markdown and KaTeX with raw HTML and remote images disabled. Android uses native text and authenticated diagrams, with a network-blocked Android System WebView for formula fields (`QuestionText`). `FormulaViewPool` reuses up to 10 pre-loaded local KaTeX WebView shells across question transitions (re-binding contexts and clearing on memory trim via `PracticeApplication`), inserting escaped question text as DOM `textContent` and sizing `<main>` via `WebChromeClient.onReceivedTitle`. Bundled KaTeX 0.16.47 uses untrusted mode, `mhchem`, expansion and size limits, and 20 packaged WOFF2 fonts. There is no JavaScript bridge. Bookmarks, wrong-answer review, and report lists use `LazyColumn` virtualization (`ScreenLazyColumn`), and the Compose container handles selection and scrolling. [Sharp input options](https://sharp.pixelplumbing.com/api-constructor/), [React Markdown security](https://github.com/remarkjs/react-markdown#security).

Android profile photos use an independent private PostgreSQL row per account. The API decodes and crops the upload to a 256 × 256 WebP and caps the stored bytes at 64 KiB. When the owner opts in, the API adds an 80 × 80 thumbnail to the same row and returns it on authenticated leaderboard pages that request photos. A single database write replaces the full photo and clears its thumbnail. Android uses the system picker and keeps displayed images in memory. [Photo API](API.md#profile-photos) · [Storage and capacity](INFRASTRUCTURE_LIMITS.md#storage-layout-and-capacity)

## Ranked competitions

Android uses authenticated REST. Ranked sittings reuse the existing exam state, selection validation, countdown and transactional grader. An event supplies the fixed question set and scoring configuration. The grader verifies an official entry instead of updating learning progress. Offline packs remain on the public question bank.

```mermaid
sequenceDiagram
    participant A as Android
    participant C as Competition API
    participant E as Shared exam service
    participant D as PostgreSQL
    A->>C: Enter daily event
    C->>D: Lock event and create one entry
    A->>E: Save selections and submit
    E->>D: Lock session, grade and verify entry
    A->>C: Read standings
    C->>D: Reconcile expired exams and rank verified entries
    C->>D: Persist pairs, then apply both Elo deltas atomically
```

Read-triggered reconciliation tolerates a sleeping API. A season lock orders Elo by event date. Event locks order enrollment, grading, cancellation and pairing. [Competition lifecycle](COMPETITIONS.md)

## App-wide grade and subject combination

Learners select one school grade (`G10`, `G11`, `G12`) and one subject combination (`BIO` or `ECO`) saved on `AppUser` (`schoolGrade`, `subjectCombination`, `curriculumUpdatedAt`). Every grade maintains independent `Subject` records tagged with `(schoolGrade, curriculumSubject, applicability)` where `COMMON` covers Myanmar, English, Mathematics, Physics, and Chemistry, and `BIO_ONLY` / `ECO_ONLY` cover Biology and Economics. Central filtering in `backend/src/curriculum.ts` gates catalog listings, topic trees, question availability, practice, timed exams, Daily Exam, bookmarks, wrong-answer review, offline packs, assets, and catalog support answers. Changing a learner's curriculum profile is blocked (`ACTIVE_EXAM_EXISTS`) while an active timed exam or Daily Exam sitting is in progress, while previously saved results and learning history remain accessible.

## Autonomous Daily Ranked Exam

Unlike manual `DAILY` or `SCHEDULED_WINDOW` competitions, the autonomous Daily Exam schedules one occurrence per grade (`G10`, `G11`, `G12`) per Myanmar (`Asia/Yangon`) calendar day from database-backed `DailyExamConfiguration` (default `18:00` start, `18:05` exclusive entry cutoff, `60s` full individual duration upon join, `18` `SINGLE_CHOICE` `rankedOnly=true` MCQs). For each grade, `DailyExamGenerator` draws 3 MCQs per subject and freezes shared `COMMON` items identically across both `BIO` and `ECO` papers alongside 3 `BIOLOGY` or `ECONOMICS` elective MCQs. Papers reuse `LearningSessions` (`PracticeSession.dailyExamPaperId`) and the transactional grader without debiting the Free daily question counter, updating `DailyExamEntry` (`PROVISIONAL` → `FINAL` once finalized in bounded batches by `DailyExamScheduler`).

