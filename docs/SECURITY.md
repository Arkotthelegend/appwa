# Platform security

The Phase 8 API verifies Firebase ID tokens with the Admin SDK before checking the account and resolving the PostgreSQL UUID. Staff permissions remain server-side. The API generates an `X-Request-Id` and records sanitized error metadata. Help answers are plain text with audited staff edits and version checks. Android diagnostics are available only on configured builds and require tester opt-in. [Authentication](AUTHENTICATION.md) · [Phase 8 audit](PHASE8_AUDIT.md)

## Direct APK self-updates

- `GET /v1/app-release` and `GET /v1/app-release/download` are public metadata/redirect endpoints. Only Superadmins (`admin.manage` + `superadmin === true`) can publish or clear releases via `PUT`/`DELETE /v1/admin/app-release`, with optimistic version locking and audit logging (`app_release.publish` / `app_release.clear`).
- Release URLs must use `https://` with no embedded credentials, and the client verifies final redirect targets remain HTTPS before enforcing a 150 MiB download ceiling and matching the full **SHA-256** checksum before invoking Android's installer via `FileProvider`.
- Keep the direct release signing keystore strictly offline/restricted; Android rejects in-place updates from a different signer.

## Account deletion and legal endpoints

- `DELETE /v1/me` requires `{ "confirm": true }`, blocks staff accounts (`UserRole` rows) before calling Firebase (`403 STAFF_ACCOUNT_PROTECTED`), and deletes the Firebase account before modifying PostgreSQL so `REAUTH_REQUIRED` or upstream failures leave local data untouched.
- Deletion removes personal rows (`ProfilePhoto`, `SupportMessage`, `SupportConversation`, `SupportTicket`, `DailyQuestionAllowance`, `OfflineQuestionPermit`, `PaymentNotice`, `SyncEventReceipt`, `QuestionBookmark`, `BookmarkSyncState`, `Progression`, and non-ranked `PracticeSession` trees) while preserving immutable ranked competition and payment audit tables with anonymized `AppUser` (`deletedAt` set, identifiers cleared) and `UserRating` (`displayName = 'Deleted learner'`).
- Deleted accounts (`deletedAt IS NOT NULL`) are excluded from Admin account directory and dashboard active user counts.
- `GET/POST /legal/delete-account` renders Helmet-CSP-safe HTML with no inline scripts and rate-limits web deletion attempts per IP (5 attempts per 15 minutes). Express enables `trust proxy = 1` so `request.ip` resolves the client IP behind Render’s reverse proxy rather than locking out all users on a single proxy address. Public read endpoints (`/v1/notes`, `/v1/app-text`, `/v1/app-release`) apply a bounded per-IP limit (240 GET/HEAD requests/min, max 4,096 tracked IPs) and `/v1/me/notifications` applies bounded per-account limits (60 reads/min, 30 writes/min, max 8,192 keys). `GET /legal/privacy` discloses data collection, student safety (no ads, `AD_ID` removed), retention, and deletion options.

Only Superadmins (`admin.manage`) can use the account directory and manage staff roles. Names and emails are served with `Cache-Control: no-store`. The API enforces the Superadmin boundary for all role grants/revocations across the four specialist roles (`SUPER_ADMIN`, `QUESTION_EDITOR`, `QUESTION_AUTHOR`, `NOTES_ADMIN`) and blocks self-service role changes. [Admin account API](API.md#admin-account-activity)

## Support chat

Daily AI Assist requires learner opt-in before eligible text can go to the configured provider. The API filters common sensitive patterns and sends the current question and public help titles. The provider selects candidate indices. Reed keeps conversation history and resolves authenticated account status, catalog permissions, FAQ publication and chat ownership on the server. [Support routing and privacy](CUSTOMER_SUPPORT_AI.md#routing-and-privacy)

## Profile photos

Only the authenticated owner can read or change the full photo. The API rate-limits changes before parsing multipart input, bounds decoding, strips metadata during WebP conversion, and responds with `Cache-Control: no-store`. An authenticated ranking request can receive a small thumbnail after that owner opts in for the current photo. Enabling sharing checks the displayed photo's version. Replacing or removing it revokes sharing without leaving a separate live object. The Android system picker supplies the chosen image without a shared-storage permission grant to Reed. [Photo API](API.md#profile-photos)

## Ranked competition security

The server verifies Firebase ID tokens and checks resource ownership. It issues a timed session with a protected question set and computes deadline, score, correct count, duration, Elo and league on the server. Unique official entry and rating history constraints, row locks, database transactions, and repeat-safe APIs keep the same result under retries. Competition endpoints apply bounded per-account request limits. Shared exam writes have a separate limit. Limits are process-local in the current single-instance configuration.

Ranked questions cannot change banks. Ordinary practice, study reports, bookmarks, offline manifests and uploads reject protected revisions. The admin question register restricts the protected bank to staff with competition or review permissions, and staff may deliberately assign a draft for explanation work. Publication checks normalized exact prompts against previous publication in the other bank. This check cannot detect paraphrases, duplicate diagrams or questions previously shared elsewhere. Learners receive the question options needed for their owned exam and aggregate grades. Ranked answer keys and explanation assets stay protected.

Question self-approval is controlled by server-side permissions checked in the database when a question changes: `SUPER_ADMIN` and `QUESTION_EDITOR` (`question.self_approve`) may approve/publish their own edits, and `QUESTION_AUTHOR` (`question.publish_own`) may approve/publish only public questions they created (`creatorId === actorId`) without gaining access to others' questions or the ranked bank. Combining approval and publication still applies publication checks and creates separate audit records; the approval record identifies self-approval. Notes and Grammar endpoints are isolated behind dedicated `note.read` and `note.manage` permissions.

The review desk shows short completions, invalid choices or item requests, entry and submission replays, and repeated pairings. Network retries can legitimately produce replay signals. Review evidence before disqualification. A defective question can be handled uniformly by cancelling the event before pairing. Afterwards the current release has an immutable final ledger and no administrative retroactive rescore.

The system cannot fully prevent screenshots, collaboration, multiple accounts, or question sharing. The one-entry rule is per verified account. Keep the `quiz` schema private. For a broader rollout, add abuse monitoring, moderation procedures, and a separately audited correction policy.

Curriculum boundaries (`CURRICULUM_REQUIRED=true`) enforce per-user `(schoolGrade, subjectCombination)` access server-side on subject/topic/question/practice/exam/offline/asset endpoints and reject cross-grade/combination requests (`CURRICULUM_FORBIDDEN`), while blocking profile switches while any timed or Daily Exam sitting is active (`ACTIVE_EXAM_EXISTS`). Autonomous Daily Exam scheduler triggers (`POST /v1/internal/daily-exam/tick`) authenticate with constant-time Bearer comparison (`timingSafeEqual`) against `DAILY_EXAM_SCHEDULER_SECRET`, coordinate across instances with `pg_try_advisory_xact_lock`, and rely on PostgreSQL triggers (`protect_daily_exam_paper_item`, `protect_daily_exam_entry`) to keep generated papers and verified entries immutable.

## Phase 7 payment controls

- Firebase credentials resolve the backend account. Owner routes filter by account and payment ID. Staff payment routes require Superadmin permissions and enforce reviewer assignment for decisions. Payment-review and Premium-access support tickets also require Superadmin permissions.
- Android submissions accept a completed transfer reference and return only its last four characters in the Android history. Reviewers must independently verify the matching reference before approval. Receipt reuse checks cover Android and portal submissions together.
- Evidence is decoded, checked against its declared MIME, size- and pixel-bounded, and rewritten as metadata-free WebP. The private bucket is isolated from question images. The generated object key is server-side. The backend authorizes reads and streams bytes with `Cache-Control: no-store`.
- Rate limits apply to payment API requests before multipart parsing. PostgreSQL also bounds draft and evidence reservations per account. The API logs exception classes and codes. Keep receipt details out of ordinary operational logs, analytics, ticket replies, and payment audit notes.
- The evidence cleanup action defaults to 90 days for terminal submissions. Pending reviews retain their evidence. Abandoned upload reservations become eligible after one hour. A Superadmin may explicitly redact a selected evidence file. Database state changes are recorded, and a failed storage deletion remains retryable. A separate operational decision governs financial metadata and any legal hold.
- Approval uses immutable original terms, independent recipient verification, record locking, unique fulfillment and receipt keys, and append-only review and audit records. A verified screenshot still requires matching actual received funds.

See [payment verification](PAYMENT_VERIFICATION.md), [deployment](DEPLOYMENT.md), and [entitlement enforcement](PREMIUM_ENTITLEMENTS.md).

## Admin account activity

The API records the available name and email from Firebase after authenticating the account. The account directory requires `admin.manage` and uses `Cache-Control: no-store`. The dashboard shows aggregate counts to staff with `admin:read`. [Admin account API](API.md#admin-account-activity)

## GitHub question import

The server constructs requests to GitHub's API and raw content host from a validated repository URL and the pinned commit tree. Redirects are disabled. Requests have time and byte limits, and Reed verifies the downloaded file against its Git blob SHA. Optional API credentials stay on the server and are used for GitHub metadata requests. Confirmation uses the signed-in account's expiring preview and rechecks current permissions before writing. Import receipts are scoped to the importer. Imported questions start as drafts and follow the same role-based approval and publication checks as manually authored questions. [Import API](API.md#github-question-imports)

## Reed AI help

Sending eligible everyday chat to the configured AI provider requires learner opt-in. The API filters common sensitive patterns and limits conversation context to recent successful everyday exchanges from the same chat. Reed resolves account status, question catalog access and approved Help copy on the server. [Support routing and privacy](CUSTOMER_SUPPORT_AI.md#routing-and-privacy)
Reed AI help requires learner opt-in before eligible text can go to the configured provider. The API filters common sensitive patterns and sends the current question and public help titles. The provider selects candidate indices. Reed keeps conversation history and resolves authenticated account status, catalog permissions, FAQ publication and chat ownership on the server. [Support routing and privacy](CUSTOMER_SUPPORT_AI.md#routing-and-privacy)
