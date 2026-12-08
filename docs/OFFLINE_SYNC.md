# Offline learning and synchronization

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

Pack IDs are `s.<subject UUID>.<zero-based part>` or `t.<topic UUID>.<part>`, with a `p` prefix for Premium packs. Current Android builds browse packs by subject or topic. The API continues to serve older packs with a `.EASY`, `.MEDIUM` or `.HARD` suffix for client compatibility. Parts contain up to 60 questions, ordered by stable question ID. Adding a question can shift membership across part boundaries. A manifest contains the subject, topic, difficulty set, publication time metadata, total bytes, a version digest, an authenticated cursor, and each revision and diagram checksum. Content is fetched in batches of up to 20 revision IDs. The Android downloader requests up to 15 at a time and reuses unchanged question bytes and verified diagram files.

The manifest checksum is SHA-256 over UTF-8 lines formatted as `revisionId:checksum`, in manifest order, joined with LF and without a trailing newline. Each question payload is a UTF-8 JSON string with its own checksum. Question data includes the published revision ID, prompt, choices and grading keys, explanation, difficulty, topic, and optional image references. Diagram bytes are private WebP files of up to 256 KiB each. A download becomes available only after validation and the Room transaction succeed. When a pack update fails, the previously installed pack stays available. A refreshed manifest removes outdated membership and can become empty after all questions are archived.

Downloads are serialized per app, use network constraints and default to Wi-Fi only. Text chunks support gzip. Media is downloaded separately, bounded and checked before installing. Interruptions can require a retry of the unfinished pack. Already-installed matching text and diagrams are reused. Storage checks include a 4 MiB reserve. Deleting a pack preserves practice history and pending events. Diagrams are stored once per checksum and account and retained while any installed pack or saved attempt references them.

Only currently published general-practice content appears in packs. Offline grading requires local answer keys, which a device owner can inspect. The Phase 3 general-practice Pressure Exam may use the same public question bank. Its API continues to withhold feedback until submission and its results are computed server-side. A future ranked or confidential competition needs a separate content eligibility boundary.

## Offline question allowances

When the membership policy is enabled, connect and select **Prepare offline questions** in the Offline Library or pack setup. The API reserves a Free learner’s remaining daily slots for one device through Myanmar midnight. Those slots are counted against online use when reserved, and sync consumes the signed permit without charging the same slots again. Unused slots reset at midnight. A Premium permit is limited to 24 hours and the active grant’s expiration. Reconnect after a reboot to revalidate the device’s saved permit.

Room stores the available slots and debits them atomically when creating a new session. The server verifies ownership, time and remaining slots at sync. Existing offline sessions can still be resumed and reviewed locally. Synchronize queued sessions from older builds before enabling the policy.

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

## Offline question allowances

When the membership policy is enabled, connect and select **Prepare offline questions** in the Offline Library or pack setup. The API reserves a Free learner’s remaining daily slots for one device through Myanmar midnight. Those slots are counted against online use when reserved, and sync consumes the signed permit without charging the same slots again. Unused slots reset at midnight. A Premium permit is limited to 24 hours and the active grant’s expiration. Reconnect after a reboot to revalidate the device’s saved permit.

Room stores the available slots and debits them atomically when creating a new session. The server verifies ownership, time and remaining slots at sync. Existing offline sessions can still be resumed and reviewed locally. Synchronize queued sessions from older builds before enabling the policy.
