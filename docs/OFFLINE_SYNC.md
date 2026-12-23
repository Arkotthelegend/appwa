# Offline learning and synchronization

## Subject notes

The free Myanmar, Physics, Chemistry, Economics and English reader checks the [notes manifest](API.md#subject-notes) on resume and every minute in the foreground. Updated topics and pictures are written to app-private storage before the index changes. Failed transfers keep the last complete index. Archiving takes effect on the next successful sync. This cache is independent of question packs and the signed-in Grammar service.

Phase 4 adds downloadable Normal Practice to the Android app. A learner signs in online once, downloads a pack, and can then open the app, answer questions, see explanations, bookmark items and reopen results while disconnected. Pressure Exam still uses a server-created session and deadline.

```mermaid
sequenceDiagram
    participant CMS as Admin CMS
    participant API as NestJS API
    participant PG as PostgreSQL
    participant App as Android app
    participant Room as Room and private files
    participant Worker as WorkManager
    CMS->>API: Publish a reviewed revision
    API->>PG: Switch the published revision pointer
    App->>Worker: Request a question pack
    Worker->>API: Fetch manifest, missing question chunks and diagrams
    Worker->>Room: Verify checksums and commit the pack
    App->>Room: Save draft, graded answer and outbox event
    Worker->>API: Upload a bounded event batch after reconnecting
    API->>PG: Validate revisions, grade and commit receipts
    API-->>Worker: Return per-event acknowledgments
    Worker->>API: Request pack changes and progress since the saved cursor
    Worker->>Room: Apply bookmark changes, summary and cursor
    Room-->>App: Refresh library and sync state
```

## Pack format and downloads

Pack IDs are `s.<subject UUID>.<zero-based part>.v2` or `t.<topic UUID>.<part>.v2`, with a `p` prefix for Premium packs. When **Find packs** opens online, Android requests 100 metadata entries per page with `X-Reed-Catalog-Size: 100` and follows cursors until the server returns null. Older servers continue to return up to 20. Subjects appear as pages arrive. Subject downloads wait for a complete catalog. Only metadata is loaded. Search runs locally across the index. A failed page can be retried from the last successful cursor. Subject totals use chapter packs to avoid counting the same questions again in subject packs. The two views show five entries per page and order parts numerically. The API inserts the optional difficulty before `.v2`, as in `s.<subject UUID>.0.EASY.v2`. Parts contain up to 60 questions, ordered by stable question ID. Adding a question can shift membership across part boundaries. A manifest contains the subject, topic, difficulty set, publication time metadata, total bytes, a version digest, an authenticated cursor, and each revision and diagram checksum. Content is fetched in batches of up to 20 revision IDs. The Android downloader requests up to 20 at a time and reuses unchanged question bytes and verified diagram files.

The manifest checksum is SHA-256 over UTF-8 lines formatted as `revisionId:checksum`, in manifest order, joined with LF and without a trailing newline. Each question payload is a UTF-8 JSON string with its own checksum. Question data includes the published revision ID, prompt, choices and grading keys, explanation, difficulty, topic, and optional image references. Diagram bytes are private WebP files of up to 256 KiB each. A download becomes available only after validation and the Room transaction succeed. When a pack update fails, the previously installed pack stays available. A refreshed manifest removes outdated membership and can become empty after all questions are archived.

**Download all** uses the complete subject catalog, independent of the current filter or page. For each access tier it queues chapter packs, falling back to subject packs only if no chapters are listed for that tier. It skips active transfers and matching installed parts unless their count changed, an update is flagged or authorization expired. Each part uses its own account-scoped WorkManager job and can be stopped or retried independently. Downloaded groups Room records by subject and chapter using the part number in the pack ID. It needs no network catalog.

Downloads are serialized per app, use network constraints and default to Wi-Fi only. Text chunks support gzip. Media is downloaded separately, bounded and checked before installing. Interruptions can require a retry of the unfinished pack. Already-installed matching text and diagrams are reused. Storage checks include a 4 MiB reserve. Deleting a pack preserves practice history and pending events. Diagrams are stored once per checksum and account and retained while any installed pack or saved attempt references them.

Only currently published general-practice content appears in packs. Offline grading requires local answer keys, which a device owner can inspect. The Phase 3 general-practice Pressure Exam may use the same public question bank. Its API continues to withhold feedback until submission and its results are computed server-side. A future ranked or confidential competition needs a separate content eligibility boundary.

## Bundled Myanmar notes

The free [Myanmar notes](ANDROID_APP.md#myanmar-notes-by-grade) ship in `assets/myanmar_notes.json`. They require no pack, network, Grammar refresh or session. Reading cards creates no practice events. A new app build distributes changes.

To regenerate from the reference checkout, use `node scripts/export-myanmar-notes.mjs <reference-checkout>` from the repository root. The exporter reads committed files from HEAD and records the source commit. It follows the grade configuration for lesson order and drama, includes the five Grade 12 figures of speech, and skips the Grade 11 prose lesson အလုပ် when its vocabulary file is absent. It checks the alternate ရေသည် file against the canonical play before dropping it. Recheck the grade totals in `GrammarNotesTest` when changing sources.

## Bundled subject notes

The free [Subject notes](ANDROID_APP.md#subject-notes-by-grade) ship in `assets/subject_notes.json` (140 topics: 119 flashcard/Q&A topics with 1,113 cards and 21 English dialogue reading units). They work offline without packs or sync.

To regenerate from the reference checkout, run `node scripts/export-subject-notes.mjs <reference-checkout>`. The exporter reads committed files from `HEAD`, replaces the duplicated `G11_chem_Chapter_1_definition.json` (Hydrocarbons) with `G11_chem_Chapter_1_Key_Terms.json` (Gas Laws), fixes control-character LaTeX escape typos and wraps bare Physics formulas in `$...$`, and validates all 301 LaTeX expressions with bundled KaTeX and `mhchem`.

## Offline formulas

The app bundles KaTeX, the chemistry extension and fonts. Online and downloaded questions share the same renderer. Previously downloaded packs need no refresh for typesetting. Formula display does not change answer IDs, grading, storage or sync.

## Offline chapter practice

After choosing a downloaded pack, choose one chapter, a quiz type, then the whole chapter or a listed subsection. The count and draw both use the matching questions in that pack only. Grade 12 learners open **Old questions** for past practice. Subject packs can contain both banks, so a pack may have no chapters in the chosen bank.

New payloads include `practiceTags` limited to `past-question` and `subsection:` tags. The payload checksum changes. Refresh existing packs for subsection choices. Before refresh, the app recognizes legacy past topics by the `Past Questions — ` prefix and offers whole-chapter practice.

## Offline chapter access

Free Chapter 1 packs work offline without a daily quota. Later chapters use signed revision permits tied to an active entitlement, for up to 24 hours. Reconnect after reboot to revalidate Premium access.

Pack IDs end in `.v2` and reflect the chapter access policy. Sync outstanding practice on the previous release before updating, then download fresh packs. The updated Android app blocks legacy pack payloads and hides unverified question details in old offline results while retaining their scores. Older APKs can still display previously downloaded files locally.

## Local data and credentials

Room schema v2 retains the legacy cache and outbox, and adds account-scoped packs, pack question and diagram references, transfers, practice sessions and immutable revision snapshots, bookmarks, and synchronization state. Answer submission and its outbox event share one transaction. Local selection drafts and question index persist before submission. History retains the saved question payload even after a content update or pack deletion. Room Flow drives installed packs, transfer state and queue counts.

Room schema v6 extends stored offline packs with optional `schoolGrade` and `applicability` metadata (`AutoMigration` from v5 to v6). `GET /v1/offline/packs` and local offline catalog views filter packs to match the signed-in learner's configured curriculum (`PROFILE_REQUIRED` if unset, `CURRICULUM_FORBIDDEN` for cross-grade/combination manifests), while keeping previously downloaded practice history readable across profile changes.

To bound device growth, local history keeps the latest 250 completed sessions and all unfinished sessions or sessions with queued or conflicted events. Older synchronized sessions remain available through online history. Storage totals estimate the retained question text and diagram bytes.

The Android Keystore-backed store encrypts the Firebase refresh token and verified app account identity. After the move to Firebase, sign in online to restore access to the offline library. Sign-out clears credentials and cancels that account's work. Downloaded packs, history and unsent attempts remain in app-private storage under their original account, available after that same app account signs in again. Workers check the authenticated user before sending events. A revoked or expired refresh session requires a new sign-in after the server responds.

## Event delivery and reconciliation

`POST /v1/sync/events` takes up to 20 events. Each has a stable `eventId` UUID and one of these types.

| Type | Fields in addition to `type` and `eventId` |
| --- | --- |
| `PRACTICE_START` | `sessionId`, `subjectId`, `startedAt`, ordered `items` with `itemId` and `revisionId` |
| `PRACTICE_ANSWER` | `sessionId`, `itemId`, `optionIds`, `answeredAt` |
| `PRACTICE_COMPLETE` | `sessionId`, `completedAt` |
| `BOOKMARK_SET` | `questionId`, `bookmarked` |

The server derives ownership from Auth. It validates that every start references an eligible previously published revision in the subject, and recomputes each answer from that immutable revision. It bounds reported timestamps by server receipt time and session ordering. These are unverified Normal Practice records. Client scores and counters are outside the event contract.

Successful application and its receipt commit together. Resending an identical event returns `ACCEPTED`, even after the original response was lost. A changed payload under an accepted ID is rejected. The app removes only individually acknowledged events. Definitive failures are retained as conflicts. Later events for a conflicted session stay queued behind it, while unrelated work continues. Temporary network errors and retry responses use WorkManager exponential backoff with jitter. The UI exposes queue and conflict counts, last success, and a manual retry. Permanent conflicts stay available for reconciliation and are not silently resubmitted.

The results screen observes the signed-in account's start, answer and completion events for the displayed offline session. Any retained conflict shows **Sync needs review** and opens Help from the result. Remaining pending events show **Waiting to sync**. Once all of that session's events are acknowledged, the label changes to **Synced to your account**. Bookmarks and other sessions have their own delivery status.

**Retry missed questions** starts a fresh offline practice session from the incorrect and unanswered questions still covered by installed packs. For a Premium result, the original pack must still authorize the session and supply the retry questions. The new attempt uses the same sync events as other offline practice.

Bookmark conflicts follow server-committed changes. A per-account version advances on each effective bookmark mutation, including edits from online clients. Android displays a local pending choice until its event is acknowledged and retains the latest server value during that interval. Learning progress is derived from unique accepted answer records, including answers from different devices. The progress response reconciles the account summary and paged bookmarks. Signed cursors are scoped to the authenticated account and dataset. A rejected cursor triggers a fresh manifest or bookmark snapshot while preserving pending changes.

WorkManager runs queued uploads on connected networks, checks installed manifests on eligible runs, and schedules a periodic refresh. Wi-Fi constraints apply to downloads and updates. The app can continue offline when the API is cold or unavailable. Android can delay background work. Current limits and release checks are listed in the [testing guide](TESTING.md).

On API 28 and newer, downloads can request unmetered Wi-Fi explicitly. A debug loopback API can also use a network request without relying on external Internet validation. Older Android versions use WorkManager's network-type fallback. [AndroidX WorkManager network constraints](https://developer.android.com/reference/kotlin/androidx/work/Constraints.Builder#setRequiredNetworkRequest(android.net.NetworkRequest,androidx.work.NetworkType))

## Implementation map

| Area | Main source files |
| --- | --- |
| Offline endpoints, validation and cursors | `backend/src/offline-controller.ts`, `offline-contracts.ts`, `offline-cursors.ts` |
| Pack manifests, chunks, assets and deltas | `backend/src/offline-packs.ts` |
| Event receipts, grading and progress reconciliation | `backend/src/offline-sync.ts` and the existing learning services |
| Room storage and local practice | `Cache.kt`, `OfflineStorage.kt`, `OfflinePractice.kt` |
| Downloads, networking and account-scoped work | `OfflineApi.kt`, `OfflineDownloads.kt`, `OfflineWork.kt`, `Network.kt`, `SavedSignIn.kt` |
| Navigation, offline screens and shared practice UI | `PracticeViewModel.kt`, `MainActivity.kt`, `OfflineUi.kt`, `OfflineScreens.kt`, `LearningScreens.kt` |

## Practice selection

Current packs omit Grade 12 Mathematics Chapter 2 and Economics Chapter 6, retaining past questions. Refresh old packs. Typed blanks use the `fill-blank` practice tag, normalize the full answer locally and sync the corresponding option ID. Typed text stays on the device. Practice automatically selects up to 50 available items per part.
