# Practice and CMS API

## Custom competitions

Authenticated learner endpoints (`Authorization: Bearer <Firebase ID token>`):
- `GET /v1/custom-competitions` returns `{ serverNow, items }` for `PUBLISHED` custom competitions with `dateMode` (`SINGLE_DAY` | `DATE_RANGE`), `startDate`/`endDate` (`YYYY-MM-DD`, Asia/Yangon), `startsAt`/`endsAt` (exclusive next-day midnight UTC), computed `phase` (`UPCOMING` | `ACTIVE` | `ENDED`), `hasPoster`, `version`, and the caller's `mySubmission`.
- `GET /v1/custom-competitions/:id` returns a single published competition with `serverNow` and `mySubmission`.
- `GET /v1/custom-competitions/:id/poster` streams the compressed static WebP poster (`image/webp`).
- `POST /v1/custom-competitions/:id/submit` accepts JSON or `multipart/form-data` (`details` JSON string + up to 5 `images` files, max 6 MiB raw each). Requires `participantName`, `currentGrade`, `phoneNumber`, and at least one of `answerText` (≤ 20,000 chars) or 1+ image. Compresses images server-side via `sharp` to WebP (max 1600px, target 380 KB) before saving. Returns `409` before `startDate` or on duplicate submission, `410` after `endDate`, `400` on validation/image failure.
- `GET /v1/custom-competitions/:id/my-submission/images/:imageId` streams one of the caller's submitted answer photos.
- `GET /v1/custom-competitions/rewards/me` returns `{ items, unseen }` of the learner's earned custom competition achievements (declared above `/:id`).
- `POST /v1/custom-competitions/rewards/:rewardId/seen` marks the one-time celebration popup seen (`popupSeenAt`) idempotently.

Superadmin-only routes (require `competition.manage` and `superadmin === true`):
- `GET /v1/admin/custom-competitions` lists all custom competitions with `submissionCount` and `pendingReviewCount`.
- `POST /v1/admin/custom-competitions` / `PATCH /v1/admin/custom-competitions/:id` accept JSON or `multipart/form-data` (`details` JSON + optional `poster` file, compressed to WebP max 1280px, target 320 KB). PATCH supports optimistic `version` and `removePoster: true`.
- `DELETE /v1/admin/custom-competitions/:id` deletes a competition and cascades its poster and submissions.
- `GET /v1/admin/custom-competitions/:id/poster` streams the poster preview (including Draft/Archived).
- `GET /v1/admin/custom-competitions/submissions` accepts optional `competitionId`, `status` (`SUBMITTED` | `REVIEWED`), `rewarded` (`true` | `false`), `rewardTier`, `q`, `offset`, `limit` and returns `{ items, total, next, counts }` including `counts.rewarded` and each row's `reward`.
- `GET /v1/admin/custom-competitions/submissions/:submissionId/images/:imageId` streams a submitted answer photo (`image/webp`).
- `PATCH /v1/admin/custom-competitions/submissions/:submissionId/review` updates `{ status: "SUBMITTED" | "REVIEWED", adminNote? }` and logs an audit entry.
- `PUT /v1/admin/custom-competitions/submissions/:submissionId/reward` grants or updates `{ tier: "FIRST" | "SECOND" | "THIRD" | "SPECIAL", achievementLabel, message? }`, auto-marks the submission `REVIEWED`, queues a `COMPETITION_REWARD` notification on initial grant, and preserves `popupSeenAt` on edits.
- `DELETE /v1/admin/custom-competitions/submissions/:submissionId/reward` revokes the reward and logs an audit entry.

## Subject notes

Public `GET /v1/notes` returns an array of `{id, liveVersion}` for published edits and archive markers. No row means use bundled content. `GET /v1/notes/:id` returns `{version, topicId, topic}` with the stable Android ID. Null topic removes that ID. Never-published drafts return 404. Fetch changed entries only, match the manifest version before activating and retain the last complete cache through failures.

Public `GET /v1/notes/subjects` returns published custom note subjects ordered by `sortOrder` then creation time (`[{ key, titleEn, titleMy, subtitleEn, subtitleMy, sections, sortOrder, version }]`, cached for 60s and invalidated on admin mutations). Admin routes (`note.read` to list, `note.read` + `note.manage` to write — available to `NOTES_ADMIN` and `SUPER_ADMIN`):
- `GET /v1/admin/notes/subjects` returns all custom subjects with `topicCount`.
- `POST /v1/admin/notes/subjects` creates a custom subject with 1–12 unique section slugs (`key` must not collide with built-ins `my`, `phy`, `chem`, `eco`, `en`, `grammar`).
- `PATCH /v1/admin/notes/subjects/:key` updates subject metadata, status, sort order, and sections with optimistic `version` locking (`409` on stale version or when removing a section that still has notes).
- `DELETE /v1/admin/notes/subjects/:key` deletes an empty custom subject (`409` if any `StudyNote` still references it).
- Public `GET /v1/notes/builtin-sections` returns custom section arrays configured for built-in note subjects (`{ my: [...], phy: [...], chem: [...], eco: [...], en: [...] }`, cached 60s; never returned from `/v1/notes/subjects` so older APKs stay compatible).
- `GET /v1/admin/notes/builtin-sections` (`note.read`) returns `{ [key]: { version, sections } }` for all five built-in subjects.
- `PUT /v1/admin/notes/builtin-sections/:key` (`note.read` + `note.manage`) saves up to 12 custom sections for a built-in subject with optimistic `version` locking (`400` for reserved keys like `grammar` or built-in defaults, `409` on stale version or when removing a section that still has notes).
- `POST /v1/admin/notes` accepts up to **6** pictures (`pictures.max(6)`) and built-in groups, built-in custom section groups (`G10-G12/<section>` for `my`, `G10-G12/<subject>/<section>` for `phy`/`chem`/`eco`/`en`), or custom 3-segment groups `G10|G11|G12/<subjectKey>/<sectionKey>` matching configured sections.

## Direct APK releases (OTA self-updater)

Public `GET /v1/app-release` (`Cache-Control: public, max-age=60`, `Access-Control-Allow-Origin: *`) returns `{ published: false }` when no release is active, or `{ published: true, versionCode, versionName, minVersionCode, apkUrl, sha256, notesEn, notesMy, updatedAt }`. Public `GET /v1/app-release/download` responds with `302` redirect to the current `apkUrl` (or `404` when unpublished) so landing pages can keep a permanent download link.

Superadmin-only routes (require `admin.manage` and `superadmin === true`):
- `GET /v1/admin/app-release` returns `{ release, version }`.
- `GET /v1/admin/app-release/chapter1-bundle` exports published non-ranked `chapterNumber = 1` topics and deterministic `currentTopicVersion` / `pastTopicVersion` / `allTopicVersion` hashes as `chapter1_bundle.json` (gzip-negotiated) for bundling inside Android APK assets.
- `PUT /v1/admin/app-release` accepts `{ version, versionCode, versionName, minVersionCode, apkUrl, sha256, notesEn, notesMy }`, validates HTTPS URL (no credentials), 64-hex SHA-256, and `minVersionCode <= versionCode`, enforces optimistic `version` locking (`409` on conflict), and writes an `app_release.publish` audit event.
- `DELETE /v1/admin/app-release` clears the published release, pauses update prompts, and writes an `app_release.clear` audit event.

### Server-side shared catalog & asset cache

To reduce repeated Supabase reads and egress, NestJS caches public non-ranked catalog data in memory (`backend/src/catalog-cache.ts`):
- `subjects` (`GET /v1/subjects`), `subjectTopics` (`GET /v1/subjects/:id/topics`), and `topicPools` (`GET /v1/practice/pool` + single-topic `GET /v1/questions/available-count`) use bounded LRU + 5-minute TTL caches, filtering entitlement scopes and per-user bookmarks per request so Free/Premium access stays strictly isolated.
- Admin catalog, question, and GitHub import mutations invalidate `subjects`, `subjectTopics`, and `topicPools` immediately upon commit.
- Immutable `QuestionAsset` WebP bytes (24 MiB / 256-entry LRU, 30-min TTL) and offline pack asset checksum metadata (512 entries, 30-min TTL) are cached across learners, and practice/offline asset responses send `Cache-Control: private, max-age=86400, immutable`.

## Learner notifications & admin notices

Authenticated learner endpoints (`Authorization: Bearer <Firebase ID token>`):
- `GET /v1/me/notifications/summary` returns `{ unreadTotal, unreadUpdates, unreadReports, latestId, latestCategory, latestKind, latestTitleEn, latestTitleMy, latestBodyEn, latestBodyMy, latestCreatedAt }` combining unread personal notices and unread published broadcast announcements.
- `GET /v1/me/notifications` returns `{ unreadTotal, unreadUpdates, unreadReports, unreadReportIds, updates }` where `updates` merges published `AppAnnouncement` entries (`source: "ANNOUNCEMENT"`) and personal `UPDATES` notifications (`source: "PERSONAL"`), newest first (max 50), and `unreadReportIds` lists report UUIDs with unread replies.
- `POST /v1/me/notifications/read` accepts `{ category?: "UPDATES" | "REPORTS" | "ALL", id?: uuid, source?: "ANNOUNCEMENT" | "PERSONAL" }` and returns refreshed `{ unreadTotal, unreadUpdates, unreadReports }`.

Resolving a question report automatically creates a `REPORTS` / `REPORT_REPLY` notification; payment review outcomes (`APPROVED`, `REJECTED`, `ON_HOLD`, `MORE_INFO_REQUIRED`) and support ticket replies automatically create `UPDATES` notifications.

Admin notice routes (require `admin.manage`):
- `GET /v1/admin/announcements` lists up to 100 announcements newest first.
- `POST /v1/admin/announcements` creates an announcement (`{ kind: "UPDATE" | "ANNOUNCEMENT", titleEn, titleMy, bodyEn, bodyMy, published? }`) and records an `announcement.create` audit event.
- `PATCH /v1/admin/announcements/:id` updates an announcement (partial fields supported) and records an `announcement.update` audit event.
- `DELETE /v1/admin/announcements/:id` deletes an announcement and records an `announcement.delete` audit event.

Authenticated `GET /v1/admin/notes` and `GET /v1/admin/notes/:id` require `note.read`, and `POST /v1/admin/notes` requires `note.read` and `note.manage` (**Notes Admin** and **Superadmin**). `GET /v1/admin/notes` lists summaries. Append `/:id` for the working document. POST to the collection with optional id, working version (0 for new or untouched), status DRAFT, PUBLISHED or ARCHIVED, and note. A note contains title, group, items (q/a), noteBlocks (type/text) and pictures (caption/data URL). Groups use G10–G12 with poetry, prose, play or figures for Myanmar, phy/definitions or phy/formulas, chem/definitions, eco/definitions, en/dialogues or en/qa. Max request 5 MiB. The response includes the saved working document with processed images. Stale writes return 409. [Permissions](AUTHENTICATION.md#subject-notes) · [Limits](ADMIN_CMS.md#subject-notes)

## Android app text

Public `GET /v1/app-text?version=N` returns the latest published `{version, overrides}`. Each override maps a resource key to optional `en` and `my` strings. With no release, version is 0 and overrides are empty. Equal versions return only `{version}`. Replace the local snapshot on change, including removed overrides.

All `/v1/admin/app-text` routes require a Firebase bearer token and `admin.manage`. GET returns defaults, latest version and overrides, liveVersion, live and up to 30 history records. GET `/:version` returns that revision's overrides. POST accepts `{version, publish, changes: [{key, language?, text}]}` and returns the new version. Omitting `language` applies a unified hybrid edit: it validates against the `en` default, mirrors `{en: text, my: text}` for wire compatibility with older APKs, or removes the entire override when `text` matches the `en` default. Passing `language` (`en` or `my`) keeps legacy per-language updates. Send the latest working version, including for publish. A stale write returns 409. Unknown keys, blank strings, changed format tokens or strings over 2,000 UTF-16 units return 400. Limit 2,000 edits and 1 MiB JSON per request.

The API is versioned under `/v1`. The health probes and active product discovery are public. `GET /health/live` checks the process, while `GET /health/ready` and its `GET /health` alias check PostgreSQL. Account and administrative endpoints require `Authorization: Bearer <Firebase ID token>`. The API verifies the token with Firebase Admin SDK and checks account status through Google's account lookup. `GET /v1/me` returns the app account UUID, display name, permissions, and a `superadmin` boolean derived from the current role. `PATCH /v1/me` accepts `{ displayName }` (normalized, 2–30 characters, no `@`, max 10 requests/min/user), updates Firebase Auth (`accounts:update`), clears the lookup cache, updates `AppUser` and `UserRating` (leaving immutable `DailyExamEntry` history untouched), and returns the same JSON shape as `GET /v1/me`. PostgreSQL maps the Firebase account to its app UUID and stores admin role assignments.

Premium package endpoints (`GET /v1/products`, `GET /v1/payments/references/options`, `GET /v1/admin/products`) order packages by `sortOrder ASC`, then `durationDays ASC` (nulls last), `priceMmk ASC`, and `sku ASC`. `POST /v1/admin/products` and `PATCH /v1/admin/products/:id` accept optional integer `sortOrder` (`0–9999`, default `100`). `POST /v1/admin/products/reorder` (`product.manage`) accepts `{ orderedIds: string[] }` (unique UUIDs, 1–250 items), assigns sequential `sortOrder` values (`10, 20, 30…`), logs a `product.reorder` audit record, and returns the reordered list.

Set `ENABLE_SWAGGER=true` for the OpenAPI JSON at `/docs/openapi.json`. Request schemas come from the same Zod definitions as runtime validation. Errors use `{ statusCode, code, message, details? }`. Validation details contain `path` and `message` entries. Responses include `X-Request-Id` for support correlation.

## Profile photos

Each method uses the owner from the verified Firebase identity. The route accepts no account selector. Responses carry `Cache-Control: no-store`.

| Method and path | Result |
| --- | --- |
| GET `/v1/me/profile-photo` | HTTP 200 with `image/webp` bytes, `ETag`, and `X-Reed-Photo-Shared` set to `true` or `false`. Returns 404 for an account without a photo. |
| PUT `/v1/me/profile-photo` | Upload one multipart file named `photo`. Returns the saved bytes and a new photo's headers (HTTP 200, sharing off). |
| PUT `/v1/me/profile-photo/ranking-visibility` | Send `{ shared: boolean }`. Enabling requires `If-Match` with the `ETag` of the photo on display. Returns `{ shared }`, 404 when enabling without a photo, or 409 when the photo changed or the tag is missing. Turning sharing off is repeat-safe. |
| DELETE `/v1/me/profile-photo` | Remove the caller’s photo. Returns 204 even if no photo exists. |

Uploads accept static JPEG, PNG, or WebP up to the 1 MiB multipart limit and with at most 8 million decoded pixels. The API applies embedded orientation, makes a centered 256 × 256 crop, strips metadata, and limits the result to 64 KiB. Invalid images return 400, requests over the multipart limit return 413, and the in-process limit of ten changes per minute per account returns 429. The existing `/v1/me` JSON contract stays compatible with older clients.

Authenticated requests to `/v1/leaderboards/daily`, `/weekly`, and `/elo` with `X-Reed-Ranking-Photos: true` include an optional `photoThumbnail` for shared rows and the corresponding `me` row. The value is base64-encoded 80 × 80 WebP, at most 8 KiB before encoding. Rows without a shared photo omit the field. The board uses the current sharing choice even for past events and exposes no photo URL or account ID.

## Membership policy

`GET /v1/membership` and the optional membership object on `GET /v1/entitlements/me/status` retain `remaining` and `resetsAt` as null for compatibility. `GET /v1/questions/available-count` returns the accessible question count for the filters.

### Chapter practice filters

Deploy the API before updating Android. Older clients can omit all new filters to keep their existing catalog and session behavior. No schema migration is needed.

- `GET /v1/subjects` and `GET /v1/subjects/:id/topics` accept optional `bank=CURRENT` or `bank=PAST`. CURRENT excludes revisions tagged `past-question`. PAST requires that tag and a G12 subject. With a bank specified, topics include `practiceOptions`, an array of `{ type, subsections: string[] }` drawn from accessible public revisions, and `contentVersion` (a 16-hex SHA-256 fingerprint of accessible revision IDs and `updatedAt` timestamps, or `""` when locked). Locked topics have an empty array.
- `GET /v1/questions/available-count` and `POST /v1/practice/sessions` accept the same optional `bank`, plus `quizType` (SINGLE_CHOICE, TRUE_FALSE, MULTIPLE_CHOICE or FILL_BLANK) and `subsection` (a nonempty label of up to 200 characters). Send one topic in `topicIds` for normal chapter practice. Omit subsection for the whole chapter. Otherwise the exact `subsection:<label>` tag is required. Counts and fresh sessions retain curriculum, access and ranked exclusions. CURRENT and refreshed offline packs omit Grade 12 Mathematics Chapter 2 and Economics Chapter 6 except past questions. FILL_BLANK selects SINGLE_CHOICE revisions tagged `fill-blank`. The MCQ filter excludes those revisions. Practice session detail sets `revision.fillBlank` on typed questions. The answer endpoint accepts `{ "text": "blue" }` (1–400 characters) for these questions. Grading ignores case, repeated whitespace and trailing periods, question marks and exclamation marks. Only the corresponding correct or incorrect option ID is stored. Daily Exams, Special Competitions, Timed Exams (`POST /v1/exams`), and legacy unconfigured `POST /v1/practice/sessions` starts exclude `fill-blank` revisions; Competitions (Daily Exam and Special Competitions) are strictly MCQ-only (`SINGLE_CHOICE` without `fill-blank`). A retry uses the original missed items.
- **Filter-scoped practice pool & single-transaction batch commit (backwards-compatible additive endpoints; no schema migration; deploy API before Android updates):**
  - `GET /v1/practice/pool?subjectId=&topicId=&bank=&quizType=&subsection=&knownVersion=` returns `{ unchanged, version, topicVersion, subject, topic, count, totalCount, items }` (gzip-negotiated with `Vary: Accept-Encoding`). Strictly scoped to the selected filter slice (up to 500 accessible public non-ranked revisions). Each item includes `revisionId`, `questionId`, `prompt`, `type`, `fillBlank`, `explanation`, `image`, `explanationImage`, `options` (including `isCorrect` for instant local grading), and `bookmarked`. When `knownVersion` matches `version`, returns `unchanged: true` with `items: []`. Existing `POST /v1/practice/sessions` continues to omit `isCorrect`.
  - `POST /v1/practice/sessions/commit` accepts `{ sessionId, subjectId, startedAt, completedAt?, items: [{ itemId, revisionId, optionIds?, text?, answeredAt? }] }` (1–50 unique items/revisions; `optionIds` and `text` mutually exclusive). Creates the completed `PRACTICE` session, `PracticeItem`, `Answer`, `AnswerSelection`, and `Progression` updates inside one serializable transaction, re-validating curriculum and `readableRevision` access (returning HTTP 403 `PREMIUM_LOCKED` if revoked). Retrying the same `sessionId` returns the existing completed session idempotently.
  - `GET /v1/practice/revisions/:revisionId/assets/:assetId` serves the `image/webp` stem or explanation image for an accessible public non-ranked revision (subject to curriculum and `readableRevision` checks) so pool-based sessions fetch images on demand.
- Exam and collection requests keep their prior contracts. Typed blanks are unavailable.

`GET /v1/subjects/:id/topics` returns published topics with `id`, `name`, nullable `chapterNumber`, and `locked`. A topic is locked when the learner can read none of its published practice questions. Free reads Chapter 1 and any content covered by existing scoped grants. An active full-access grant reads all published chapters. The curriculum profile still determines which subjects are browsable in a single session.

`POST /v1/membership/offline` returns `{ "enabled": false }` for older clients. Sync accepts the legacy `questionPermit` field for compatibility. Locked offline revisions require a signed revision permit. New pack identifiers end in `.v2`. Topic create and patch endpoints accept optional `chapterNumber` (1–999, or null to clear it).

`GET /v1/payments/references/options` returns KPay in `recipient` and Wave in `waveRecipient` (null if unavailable). Full Premium packages include corresponding `quote` and `waveQuote` tokens. Send the chosen token in the existing `quote` field. The server derives `paymentMethod` from the signed recipient and includes it in reference history. Unquoted legacy and portal submissions use KPay. `POST /v1/admin/payment-recipients` accepts `provider` (KPay by default or Wave). Activation replaces only the same provider’s recipient. Each payable option carries a signed quote bound to the learner, package version, original price and recipient for 24 hours. Pass it as `quote` when posting the transaction reference. `POST /v1/admin/payments/:id/hold` accepts `requestId` and optional `feedback` and `notes` from the assigned reviewer. `GET /v1/payments/references/notices` returns the learner’s pending hold and approval notices. `POST /v1/payments/references/notices/:id/seen` acknowledges a notice, idempotently and within the caller’s account.

## Phase 7 payments, access and support

Android payment options include `alreadyPurchased`. A package with an active grant for the same account and product ID returns `true` and a null quote, including no-expiry access. New Android references for that package return HTTP 409 with `PLAN_ALREADY_PURCHASED` while the grant is active. Existing request-ID retries still return the original submission.

| Method and path | Result |
| --- | --- |
| GET `/v1/products`, `/v1/products/:id` | Active package catalog, version, and `hasImage` |
| GET `/v1/products/:id/image` | Active package cover as WebP |
| POST `/v1/payments/submissions` | Starts a draft with `productId`, `version`, and UUID `requestId`. Returns the original draft on retry. |
| GET `/v1/payments/my-submissions`, `/v1/payments/submissions/:id` | Owner history and details |
| POST `/v1/payments/submissions/:id/evidence` | Multipart `screenshot` and `details` JSON. First upload includes `requestId`, `confirmed`, claimed MMK, payment time and optional receipt fields. An amendment includes `requestId` and `notes`. |
| GET `/v1/payments/submissions/:id/evidence/:evidenceId` | Owner-only WebP bytes |
| POST `/v1/payments/submissions/:id/cancel` | Cancels the owner's draft or submitted request |
| GET `/v1/entitlements/me`, `/status`, `/scopes` | Own grants, status and active scopes |
| GET `/v1/subjects/premium-access` | Subject counts for available and locked premium questions |
| PATCH `/v1/admin/questions/:id/access` | Publisher sets classification before first publication |
| GET `/v1/admin/payments`, `/v1/admin/payments/:id` | Visible queue counts, paginated results and review details |
| GET `/v1/admin/payment-sales` | Superadmin sales totals, trends, and approved purchase records |
| GET `/v1/admin/payments/:id/review-history`, `/evidence/:evidenceId` | Append-only events or an authorized preview |
| PATCH `/v1/admin/payments/:id/assign` | Claims a payment or assigns an eligible reviewer |
| POST `/v1/admin/payments/:id/request-info`, `/approve`, `/reject` | Assigned reviewer actions. Approval validates confirmation and verified amount and returns `DUPLICATE_RECEIPT` for a reused identity. |
| GET, POST `/v1/admin/products`; PATCH `/v1/admin/products/:id` | Versioned product management. Writes accept JSON or multipart `details` JSON and an optional `image`. Send `removeImage: true` to clear a cover. |
| GET `/v1/admin/products/:id/image` | Cover preview for staff with `product.manage`, including hidden packages |
| GET, POST `/v1/admin/payment-recipients` | Configure the active manual payment recipient |
| GET `/v1/admin/entitlements`, `/v1/admin/users/:id/entitlements` | Admin grant history |
| POST `/v1/admin/entitlements/:id/revoke`, `/extend` | Confirmation, reason and an idempotent request UUID |
| GET `/v1/admin/payment-audit`; POST `/v1/admin/payment-evidence/purge` | Super Admin audit and confirmed evidence deletion |
| GET `/v1/support/context`; GET, POST `/v1/support/tickets` | Localized FAQ overrides, own structured review status, ticket history and escalation |
| GET `/v1/admin/support/tickets`, `/v1/admin/support/tickets/:id`; POST `/v1/admin/support/tickets/:id/reply` | Support queue, ticket detail with limited account status, and audited reply. The list supports `status`, `offset`, `assignment=mine`, `assignment=unassigned`, and `summary=true`. |
| GET, POST `/v1/admin/support/faqs`; PATCH `/v1/admin/support/faqs/:id` | Search and draft FAQ content, then review, approve, publish or archive with optimistic versions. |

### Admin sales report

`GET /v1/admin/payment-sales` requires both `payment.read` and `admin.manage`. Pass `period=month` (default), `previous`, `all`, or `custom`. Custom ranges require inclusive `from` and `to` values in `YYYY-MM-DD` format. Periods and date buckets use the verified transfer date in `Asia/Yangon`. Approvals with no usable verified date appear in all-time results with `date: null`.

The result includes `salesMmk`, `purchases`, `buyers`, and `undated`, plus `granularity` (`day` or `month`), `trend` (`date`, `salesMmk`), and `plans` (`id`, `name`, `salesMmk`, `purchases`). `items` contains up to 20 purchases with `id`, `plan`, `displayName`, `email`, `salesMmk`, and `date`. Use `next` as `offset` to continue. `productId` filters only the purchase list. `summary=1` returns just the four totals.

See [Customer support chat](CUSTOMER_SUPPORT_AI.md) for the learner chat, published FAQ, and staff usage and configuration routes.

`GET /v1/support/usage` reports `conversationEnabled` when Reed AI help is configured and enabled. `POST /v1/support/chat` accepts optional boolean `everydayChat`, which clients send as `true` after learner opt-in. Ordinary support requests can omit it. AI-selected Reed help uses source `AI`, and the server uses `CLARIFY` for redirects. Existing transcripts can contain historical `CONVERSATION` responses. Quota notices and request ID idempotency apply to both modes.

For a direct request to start a KPay or Wave payment or buy Premium, the built-in guide can return `notice: "OPEN_KPAY_PAYMENTS"` on a `GUIDE` reply. Android builds with the payment tab open it for a newly received reply in the active chat. The notice is retained on the saved turn for idempotent replies. Opening a transcript displays the saved answer.

List endpoints that use `offset` return `items` and a nullable `next` offset. Review and ticket mutations accept UUID request IDs for retries. Dates use ISO 8601 with an explicit offset.

| Method and path | Purpose |
| --- | --- |
| `GET /v1/me` | User UUID, assigned permissions, and `superadmin` role indicator |
| `DELETE /v1/me` | Permanently delete the caller's learner account and personal data (JSON body `{ "confirm": true }`). Blocks staff accounts (`403 STAFF_ACCOUNT_PROTECTED`) and returns `409 REAUTH_REQUIRED` if Firebase requires recent sign-in. |
| `GET /legal/privacy` | Public bilingual (English + Myanmar) Privacy Policy HTML page (`Cache-Control: public, max-age=300`) |
| `GET/POST /legal/delete-account` | Public bilingual web account-deletion page and rate-limited Email/Password deletion form (`Cache-Control: no-store`) |
| `GET /v1/admin/dashboard` | Subject and question counts, revision totals by status, operational triage alerts (`pendingPayments`, `openTickets`, `unavailableDailyExams`), and account activity (excludes soft-deleted accounts) |

Support endpoints (`/v1/support/context`, `/v1/support/faqs`, and `/v1/support/chat`) accept an optional `X-Reed-Distribution` header (`play` or `beta`, defaulting to `beta`). When set to `play`, responses omit external payment instructions (KPay, Wave, Buy Premium, private Android beta), suppress `OPEN_KPAY_PAYMENTS` notices, and return neutral consumption-only status wording.
| `GET /v1/admin/catalog` | Subjects ordered by `sortOrder` then name, their topics (ordered by `chapterNumber` then name, each with active non-archived `questionCount`, `typeCounts`, `subsections`, and `subsectionsByType`), and published question counts (`publishedPublicCount`, `publishedRankedCount`). Respects the caller's ranked-bank access. |
| `POST /v1/admin/subjects` | Create a subject with `{ name }` |
| `PATCH /v1/admin/subjects/:subjectId` | Rename a subject |
| `POST /v1/admin/subjects/:subjectId/topics` | Create a topic with `{ name }` |
| `PATCH /v1/admin/topics/:topicId` | Rename a topic |
| `GET /v1/admin/questions?after=<UUID>` | Page of up to 50 questions and the next cursor. Supports `type=SINGLE_CHOICE\|FILL_BLANK\|TRUE_FALSE\|MULTIPLE_CHOICE` (`FILL_BLANK` matches `SINGLE_CHOICE` tagged `fill-blank`; `SINGLE_CHOICE` excludes `fill-blank`), `subsection=<value>` (matches `subsection:<value>` tag), `curriculumSubject`, `schoolGrade`, `subjectId`, `topicId`, `status`, `q`, `readiness`, `bank`, plus legacy `difficulty`, `tag`, and `combination`. |
| `GET /v1/admin/questions/:questionId` | Latest revision, including draft options and grading key |
| `POST /v1/admin/questions` | Create a draft |
| `PUT /v1/admin/questions/:questionId` | Save full Phase 1 draft fields with its current `version` |
| `PATCH /v1/admin/questions/:questionId` | Save changed draft fields with its current `version` |
| `POST /v1/admin/questions/:questionId/transitions` | Apply legacy `{ action, version }` or open a new draft with `revise` |
| `POST /v1/admin/questions/:questionId/submit-review` | Submit a current draft |
| `POST /v1/admin/questions/:questionId/approve` | Approve a submitted revision (`question.review`, or `question.publish_own` for the author's own public question). Self-approval is allowed for `SUPER_ADMIN`, `QUESTION_EDITOR` (`question.self_approve`), and `QUESTION_AUTHOR` (`question.publish_own` on own questions). |
| `POST /v1/admin/questions/:questionId/approve-publish` | Approve and publish a submitted revision atomically with `{ version, note? }` (`SUPER_ADMIN` / `QUESTION_EDITOR` for any eligible revision, `QUESTION_AUTHOR` for own public questions) |
| `POST /v1/admin/questions/:questionId/request-changes` | Return a submitted revision with a required note (`question.review`) |
| `POST /v1/admin/questions/:questionId/publish` | Publish an approved revision (`question.publish`, or `question.publish_own` for own public questions) |
| `POST /v1/admin/questions/:questionId/archive` | Remove the publication from new practice (`question.archive`) |
| `GET /v1/admin/questions/:questionId/revisions` | List revision snapshots and review metadata |
| `GET /v1/admin/questions/:questionId/revisions/:revisionId` | Exact revision with review decisions |
| `POST /v1/admin/questions/duplicate-check` | Find up to ten other questions with the same normalized stem |
| `POST /v1/admin/questions/batch-submit` | Submit up to 200 versioned drafts atomically |
| `POST /v1/admin/questions/batch-approve` | Approve up to 200 submitted revisions atomically (`question.review`, or `question.publish_own` for own public questions) |
| `POST /v1/admin/questions/batch-approve-publish` | Approve and publish up to 200 submitted revisions atomically (`SUPER_ADMIN` / `QUESTION_EDITOR` for any eligible revision, `QUESTION_AUTHOR` for own public questions) |
| `POST /v1/admin/questions/batch-publish` | Publish up to 200 approved revisions atomically (`question.publish`, or `question.publish_own` for own public questions) |
| `GET/POST /v1/admin/explanation-assignments` | List assigned work or assign the current draft. GET with `mine=true` lists only the caller's active assignments. |
| `PATCH /v1/admin/explanation-assignments/:id` | Save, submit or cancel an assignment with its version |
| `GET /v1/admin/reports` | Filter and page the report inbox. Use `mine=true` for the caller's assignments and `status=OPEN` for open reports. |
| `GET/PATCH /v1/admin/reports/:id` | Read exact revision and history or change assignment and priority |
| `POST /v1/admin/reports/:id/resolve` | Close an open report with a resolution |
| `GET /v1/admin/users?admins=true&q=<name-email-or-uuid>&page=1&pageSize=20` | Admin and Superadmin directory with optional case-insensitive name/email or exact UUID search, `lastActiveDay`/`schoolGrade`/`subjectCombination` metadata, staff filter, numbered pagination (`page`, `pageSize`, `total`, `totalPages`), and legacy `after=<UUID>` cursor support |
| `GET /v1/admin/roles` | List roles and their permissions |
| `PUT /v1/admin/users/:id/roles` | Atomically replace another registered user's role set with `{ roleCodes: [...] }`. Allows 1–3 specialist roles (`QUESTION_EDITOR`, `QUESTION_AUTHOR`, `NOTES_ADMIN`), exclusive `SUPER_ADMIN` (supersedes specialist roles), or `[]` to revoke all staff roles. Logs `admin.role.grant`, `admin.role.update`, or `admin.role.revoke` (Superadmin only for `SUPER_ADMIN` changes; no self-changes). |
| `POST /v1/admin/users/:id/roles` | Grant a single role (`{ roleCode }`) to another registered user. Specialist roles add cumulatively; granting `SUPER_ADMIN` replaces specialist roles, and granting a specialist role to a `SUPER_ADMIN` replaces `SUPER_ADMIN` (Superadmin only for `SUPER_ADMIN` changes). |
| `DELETE /v1/admin/users/:id/roles/:roleId` | Revoke a single role by its code while preserving any other assigned specialist roles |
| `GET /v1/admin/assignees?kind=explanation\|report` | Find eligible assignees with display names and emails |
| `GET /v1/admin/audit-logs?entity=<name>&q=<query>&page=1&pageSize=20` | Read append-only administrative audit events with optional `entity` filter, `q` text search (`action`, `entity`, `entityId`, actor name/email, or exact `actorId` UUID), actor profile details, batched `targetUser` resolution on `user` entries, numbered pagination (`page`, `pageSize`, `total`, `totalPages`), and legacy `after=<UUID>` cursor support |
| `POST /v1/admin/assets` | Upload multipart `image` plus `alt` text |
| `GET /v1/admin/assets/:id` | Read an authorized private diagram (`Cache-Control: private, max-age=86400, immutable`) |
| `GET /v1/subjects` | Subjects with published questions |
| `GET /v1/subjects/:id/topics` | Topics with published questions in the selected subject |
| `GET /v1/questions/available-count` | Count accessible questions by subject, topics, difficulty and optional practice filters |
| `POST /v1/practice/sessions` | Start or retry a session using `{ subjectId, requestId }` (both UUIDs) |
| `PUT /v1/practice/sessions/:sessionId/items/:itemId/answer` | Save and grade `{ optionId }` or `{ optionIds }` |
| `GET /v1/practice/sessions/:sessionId/items/:itemId/assets/:assetId` | Read a displayed stem diagram or the explanation diagram after answering |
| `GET /v1/practice/sessions/:sessionId` | Saved aggregate `{ id, completedAt, total, answered, correct }` |
| `GET /v1/practice/sessions/:id/state` | Restore the ordered practice session and saved feedback |
| `POST /v1/practice/sessions/:id/complete` | Complete practice, including a partially answered session |
| `GET /v1/practice/sessions/:id/result` | Detailed completed practice result |
| `GET /v1/learning/active?mode=PRACTICE\|EXAM` | Most recent unfinished session or `{ session: null }`. Current Android builds call only `mode=EXAM`; `mode=PRACTICE` is retained for compatibility with older clients. |
| `POST /v1/exams` | Start or retry an exam using its request UUID |
| `GET /v1/exams/:id` | Restore saved choices, flags, timing and status |
| `PUT /v1/exams/:id/answers/:itemId` | Record a visit, save an answer, or change its review mark |
| `POST /v1/exams/:id/submit` | Finalize an exam and return the persisted result. Optional JSON body supports `expectedAnswers` (legacy save precondition returning `409 EXAM_ANSWERS_PENDING` on mismatch) and `answers` (batch-submit `[{itemId, optionIds}]` used by Daily Exam so learners avoid mid-exam writes). For Daily Exam, batch submissions remain accepted up to 45 seconds after `deadline` for transit jitter while clamping scored `completedAt` to `deadline`. Already completed or expired sessions return the server result. |
| `GET /v1/exams/:id/result` | Detailed finalized exam result |
| `GET /v1/progress` | Cumulative `{ subject, answered, correct }` per subject |
| `GET /v1/progress/summary` | Totals, distinct questions, last practice, daily goal, streak, `todayAnswered` and `todayCorrect` by Myanmar date. The completed-session count includes only sessions with at least one question. |
| `GET /v1/progress/subjects` and `/v1/progress/topics` | Grade counts and accuracy for attempted subjects and topics |
| `GET /v1/progress/history?after=…` | Session history with cursor pagination. Only sessions with at least one question appear. Uncompleted practice sessions are omitted; active timed exams remain listed. |
| `GET /v1/bookmarks` | Owner's saved questions, optionally filtered by subject |
| `POST /v1/bookmarks` | Save `{ questionId }` idempotently |
| `DELETE /v1/bookmarks/:id` | Remove the stable question ID from the owner's bookmarks |
| `POST /v1/bookmarks/sessions` | Start a practice session from bookmarked questions |
| `GET /v1/review/wrong-answers` | Owner's previously incorrect questions and mastery status |
| `POST /v1/review/sessions` | Start an unresolved review batch or retry a specified question |
| `POST /v1/questions/:id/reports` | Submit an issue for an exact displayed revision |
| `GET /v1/me/question-reports` | Read the signed-in learner's report statuses and resolution text |

To practise missed questions from a completed practice session, post `{ subjectId, requestId, retrySessionId }` to `/v1/practice/sessions`. Use the original session ID for `retrySessionId` and a new UUID for `requestId`. The API selects current published versions of the caller's incorrect and unanswered questions in their original order, subject to current access. An ineligible source or empty selection returns HTTP 404. Detailed practice results include `retryQuestionCount` so the app can show the eligible count. An app connected to an older API can omit the button when the count is absent.

## Admin account activity

The question list includes `reviewAction` for the caller. Its value is `approve`, `publish`, or `null`. Use it to show row selection in the matching queue. A Superadmin's own submitted revisions can return `approve`. The API rechecks the current role, permissions, version, and publication rules for protected and public question banks on writes.

Batch routes accept `{ "items": [{ "questionId": "<UUID>", "version": 7 }] }` with 1–200 distinct question IDs. HTTP 201 returns `{ "submitted": n }`, `{ "approved": n }`, or `{ "published": n }` for the matching route. A failure rolls back every change and audit write in that batch. Refresh the queue after a stale version or state conflict.

Bulk manual creation routes (declared above `questions/:questionId`):
- `POST /v1/admin/questions/bulk-duplicate-check` (`question.read`) accepts `{ topicId, rankedOnly?, items: [{ prompt, effectiveType? }] }` (1–100 items) and returns `{ matches: [{ index, existingQuestionId }] }` against non-archived head revisions in that chapter and bank, keying `FILL_BLANK` separately from `SINGLE_CHOICE`.
- `POST /v1/admin/questions/bulk` (`question.create`, plus `competition.manage` for `rankedOnly: true`, edit permission for `SUBMIT_REVIEW`, and self-approve + publish permissions for `PUBLISH`) accepts `{ items, rankedOnly?, mode?: "DRAFT" | "SUBMIT_REVIEW" | "PUBLISH", skipDuplicates? }` (1–100 validated `questionInput` items). Validates all referenced topics and actor-owned image assets in a single serializable transaction; when `skipDuplicates` is `true`, omits matching existing chapter questions (`already_exists`) and repeated prompts inside the batch (`duplicate_in_batch`); when `mode` is `PUBLISH`, enforces the cross-bank historically published prompt check (`409` on conflict) and writes `SUBMITTED`/`APPROVED` decisions plus audit entries. Returns `{ created: [{ index, questionId, revisionId, status }], skipped: [{ index, reason, existingQuestionId? }], createdCount, skippedCount }` and invalidates the shared catalog cache when at least one question is created.

The dashboard requires `admin:read`. Its `approved` count covers visible questions ready to publish for users with `question.publish` and is zero otherwise. The `awaitingReview` count and recent questions follow the caller’s question-bank visibility. Operational counts (`pendingPayments`, `openTickets`, and `unavailableDailyExams` for today in `Asia/Yangon`) are returned when the caller holds the corresponding permission (`payment.read`, `support.manage`, `competition.manage`) and `null` otherwise. The `accountActivity` object contains `{ totalUsers, totalAdmins, dailyOnlineUsers, day }`. The daily count covers distinct authenticated accounts that made an API request on `day`, a `YYYY-MM-DD` date in `Asia/Yangon`.

The directory requires `admin.manage` and returns `{ items, next }` with up to 50 accounts sorted by UUID. Each item has `id`, `createdAt`, `roles`, and nullable `displayName` and `email`. Omit `admins` to include all accounts, or pass `admins=true` for accounts with staff roles. Use `next` as `after` to continue with the same filter. Assignee, support ticket, report, payment, entitlement, and audit endpoints include nullable `displayName` and `email` summary fields where available.

## Questions

A draft takes `topicId`, `prompt` and `options`. Optional fields include `explanation`, `type`, `difficulty`, `tags`, `references`, `imageId`, `explanationImageId` and `changeSummary`. Each reference is an HTTPS URL of up to 1,000 characters. Options contain `text` and `isCorrect`. The API trims and NFC-normalizes user content. `SINGLE_CHOICE` requires exactly one correct choice, `MULTIPLE_CHOICE` at least two, and `TRUE_FALSE` exactly the choices `မှန်` and `မှား` with one correct. Other types accept two to eight distinct options.

An explanation is optional for single and batch review submission and for publication. A draft with an active explanation assignment follows the assignment workflow. A regular Admin's contributions require another reviewer. A Superadmin can approve their own submitted revision and can use `approve-publish` to record approval and publication together. The combined action checks both `question.review` and `question.publish` and advances the revision by two versions. It records both audit events and marks the approval event with `selfApproval: true` when the actor contributed to the revision. A change request sends the draft back for a new snapshot. Opening a new draft from a publication keeps the prior version live until its replacement is published. Use the latest `version` for mutations. A stale edit returns HTTP 409.

The register accepts `q`, `status`, `type`, `difficulty`, `subjectId`, `topicId`, `tag`, `readiness` and `after`. For drafts, `readiness=ready` includes drafts with or without explanations. The `needs_explanation` filter finds unassigned items with empty explanations. The report inbox accepts `status`, `reason`, `priority`, `subjectId`, `questionId`, `from`, `to` and `after`. Date filters take ISO 8601 timestamps. A collection page returns `{ items, next }`.

### GitHub question imports

Routes under `/v1/admin/question-imports/github` require `question.create`. Previews with `rankedOnly: true` also require `competition.manage`. Confirmation also checks `catalog:write` and explicit approval if the selected subject or topic must be created. Discovery and preview IDs are private to the creating account and expire after one hour. A completed confirmation can be retried with its original preview ID after expiration.

| Method and suffix | Request and response |
| --- | --- |
| POST `/discover` | Send `{ repository }` with a public `https://github.com/owner/repo` root URL. Returns `discoveryId`, repository, default branch, commit SHA and files with pinned URLs, proposed source mappings, kinds and inferred-grade flags. |
| POST `/preview` | Send `{ discoveryId, mapping, files, destination, rankedOnly?, selectQuestions? }`. `rankedOnly` defaults to `false`. Set `rankedOnly: true` to target the protected ranked bank and `selectQuestions: true` to receive eligible `questions` with `path`, one-based `number`, and `prompt`. Mapping has `grade` as `"10"`, `"11"` or `"12"`, `subject`, `chapter` and nullable `subsection`. Files have `path` and `kind`. Destination has `subject` and `topic`, each an object containing either `id` or `name` for creation. Returns the pinned commit, file counts and errors, item issues, draft samples, destination, `rankedOnly`, counts, and either `previewId` and `expiresAt` or a `blocked` reason. |
| POST `/confirm` | Send `{ previewId, approveCatalog, selectedQuestions? }`. To import a subset, send 1–250 unique `{ path, number }` pairs from a selectable preview. Omitting the selection confirms all eligible items up to the batch limit. Returns the committed receipt, source and destination, reconciled counts, and created question IDs with source positions. Retry with the same selection to receive the original receipt with `repeated: true` and a zero created count. |
| GET the base path | Returns the signed-in importer's 20 most recent receipt summaries. |
| GET `/:batchId` | Returns the original receipt for the signed-in importer, including file blob SHAs, pinned URLs and per-item results. |

Discovery lists JSON blobs under `quizzes/` and `notes/`. File kinds are `mcq`, `true_false`, `fill_blank` (including `_fill_blank.json`, `_blank.json`, `_initial.json`, and `_initial_letter.json`), `grammar`, `formula`, `definition`, `notes` and `other`. Preview supports up to 12 files of 512 KiB each and 500 source items. Use a selectable ranked preview to choose a batch of up to 250 from a larger eligible set; ranked (`rankedOnly: true`) previews accept `mcq` only and defer `true_false` and `fill_blank`. Fill-in-the-blank items are converted into `SINGLE_CHOICE` drafts tagged `fill-blank` (preserving any `subsection:<label>` tag), with the answer string from `c` (or `a` when `c` is omitted and `a` is a string for initial-letter prompts) and a fallback non-correct option; prompt deduplication keys on effective type (`FILL_BLANK` vs `SINGLE_CHOICE`) so matching MCQ stems do not collide. Successful preview stores its verified data without writing to the catalog or question bank. Reed uses the existing validator and default `MEDIUM` difficulty. New imports omit source explanations (`e`), store `explanation: ""`, and normalize `\(...\)` and `\[...\]` to `$...$` and `$$...$$` in stems and choices. The `missingExplanation` count is zero for new previews and receipts. Earlier receipts can retain historical counts. A failed file has a null count and blocks confirmation. Confirmation revalidates against current permissions, catalog and questions before committing. A stale destination or newly eligible items require a fresh preview. Learner endpoints continue to read published revisions and return `explanation: ""` when the published text is empty.

## Practice and timed exams

A practice start returns `{ id, subjectId, items }`. Each item contains `id`, zero-based `position`, and `revision` with `id`, `prompt`, and `options`. Options contain `id` and `text`. Legacy requests choose up to ten published revisions, newest first. Configured requests add `questionCount` (1–50), optional `topicIds` and optional `difficulties` (`EASY`, `MEDIUM`, `HARD`). Omitted or empty filters include all values. The count endpoint takes the same filters as comma-separated query strings. Configured starts prefer unseen questions and can return fewer items if the pool is smaller. An empty pool returns 404. Both session modes use a client-generated UUID for retrying starts.

Use `GET /v1/subjects?multiple=true` to include subjects that have only multiple-choice questions. Configured starts include all three types by default. Legacy starts opt in with `"allowMultiple": true`. A practice answer returns `{ isCorrect, correctOptionId, correctOptionIds, explanation, explanationImage, remaining }`. Replaying the same set returns the persisted grade. A different selection after saving returns 409. Practice automatically completes after the last unanswered item is graded. Explicit completion also works with unanswered items.

Exam starts use the same configuration fields and require `durationMinutes` (1–120). Exam responses and detailed practice states include `mode`, `status`, `serverNow`, `deadline`, `items` and `result`. Each item has `selectedIds`, `visited`, `marked`, `bookmarked` and nullable `feedback`. Exam answer updates accept `{ optionIds?, marked? }`. An empty JSON object records a visit, an empty `optionIds` array clears a saved selection, and omitted fields retain their values. Use the session item UUID in the route.

Exam status is `ACTIVE`, `COMPLETED` or `EXPIRED`. The first access at or after the deadline finalizes saved answers. Result endpoints return 409 before completion and an exam write at or after expiry returns 410. Foreign sessions and items return 404. Finalized feedback contains the pinned key and explanation. Unanswered feedback has `isCorrect: null`. The `result` includes score, duration, total, answered, correct, incorrect, unanswered and accuracy (0–1). Session accuracy divides correct answers by all questions. Progress accuracy divides correct answers by answered questions.

## History and collections

History, bookmarks and wrong-answer review return `{ items, next }` with pages of up to 20. Pass `next` as `after` to continue. Bookmark and review lists accept `subjectId`. Review also accepts `topicId`. An unavailable question remains in the collection with `available: false` and an empty prompt. Collection sessions accept the configured practice body and an optional `questionId` for single-question retries. An unqualified review batch uses previously wrong questions whose most recent graded answer was still incorrect.

## Offline packs and sync

All routes require the same Firebase ID token. Pack content is for downloadable Normal Practice and includes the public practice answer keys.

| Method and path | Request and response |
| --- | --- |
| `GET /v1/offline/packs` | Optional `after`, `q` and `difficulty`. Returns up to 20 catalog entries and `next` by default. The optional request header `X-Reed-Catalog-Size: 100` raises the page limit to 100. Other values keep the default. Clients must follow `next` until null, including on older servers that ignore the header. |
| `GET /v1/offline/packs/:id/manifest` | Returns question count, size, revision and diagram checksums, version, and signed pack cursor. |
| `GET /v1/offline/packs/:id/content` | Requires `version` and comma-separated `revisions` (1–20 UUIDs). Returns `{ version, items }` with a JSON string payload and checksum per item. Supports gzip. |
| `GET /v1/offline/packs/:id/assets/:assetId` | Returns checked WebP bytes for a diagram in the current pack. |
| `GET /v1/offline/changes` | Requires `packId` and `cursor`. Returns `unchanged`, the updated manifest when changed, and `removedRevisionIds`. |
| `POST /v1/sync/events` | Accepts `{ events }` with up to 20 offline events. Returns `{ results }` with `eventId`, `status` and optional `code` per event. |
| `GET /v1/sync/status` | Returns the timestamp of the account's last accepted event. |
| `GET /v1/progress/sync` | Optional `cursor`. Returns the next bookmark page, `cursor`, `more` and the reconciled summary where available. |

HTTP 409 with `PACK_CHANGED` requests a new manifest. HTTP 409 with `SYNC_CURSOR_INVALID` requests a full reconciliation. Fetch the manifest again for content, or omit the progress cursor for bookmarks. Event statuses are `ACCEPTED`, `RETRY` and `REJECTED`. Continue with only the individually acknowledged events removed from the outbox. Offline routes apply per-account request limits and return 429 when throttled. [Pack format and event fields](OFFLINE_SYNC.md)

## Grammar notes

`GET /v1/grammar-notes` requires Firebase authentication and returns published topics, rules, `noteBlocks` and `exerciseCount` for all learners. Only active ALL grants receive `items` with prompts and answers. Others receive an empty array.

Admin routes under `/v1/admin/grammar-notes` require `note.read` for reads (`GET /topics`, `GET /topics/:id`) and `note.manage` for writes (`POST /topics`, `PATCH /topics/:id`, `DELETE /topics/:id`, `POST /topics/:id/items`, `POST /topics/:id/items/bulk`, `PATCH /topics/:id/items/:itemId`, `DELETE /topics/:id/items/:itemId`).

## Example requests

Request bodies below assume the correct bearer token and the latest version returned by the API.

```http
PATCH /v1/admin/questions/QUESTION_UUID
Content-Type: application/json

{"version":3,"explanation":"၂ နှင့် ၄ သည် ကိန်းစုံများဖြစ်သည်။","changeSummary":"ရှင်းလင်းချက် ပြင်ဆင်သည်။"}
```

```http
POST /v1/admin/questions/QUESTION_UUID/request-changes
Content-Type: application/json

{"version":4,"note":"အဖြေမှန်၏ တွက်ချက်ပုံ ထည့်ပါ။"}
```

```http
POST /v1/questions/QUESTION_UUID/reports
Content-Type: application/json

{"revisionId":"DISPLAYED_REVISION_UUID","reason":"TYPO","details":"စာလုံးပေါင်း စစ်ဆေးပေးပါ။"}
```

Reasons are `WRONG_ANSWER`, `UNCLEAR_QUESTION`, `WRONG_EXPLANATION`, `TYPO`, `DUPLICATE` and `OTHER`. The same learner can report each reason once per displayed revision and submit at most five reports per hour. Resolution requires `{ version, status, note }` and also `duplicateOfId` for `DUPLICATE`. The reporting learner sees the note.

## Ranked competitions

The admin event input accepts `capacity` from `2–1000` and an optional `window: { opens, entryCloses?, closes }` in same-day Myanmar `HH:mm` format (`opens < entryCloses <= closes`). Omitting `window` selects the `DAILY` template. An optional `dailyStart` sets the Myanmar opening time in `HH:mm` and must leave room for a full sitting before next midnight. Daily events still have a one-per-date publication limit. Multiple `SCHEDULED_WINDOW` events may share a Myanmar date. Event details include `format`, `entryEndsAt`, `registrationClosesAt`, `serverNow`, and the caller’s `viewerEntry`. Both `/competitions/active` and `/competitions/upcoming` return ordered matching events (`startsAt` ascending), and `/competitions` lists events with pagination.

The admin candidate list accepts a prompt search via `q` and a chapter or article filter via `topicId` within its required `subjectId`. `POST /v1/admin/competitions/import-questions` imports 1–20 protected drafts and returns `{ created, skipped }`. Send `{ questions }` with a `topicId` on each Reed question or `{ topicId, questions }` to apply one destination to a batch of Reed records or GitHub-style multiple-choice and true/false records. [Competition rules](COMPETITIONS.md)

Routes below use the existing `/v1` prefix. They require authentication. Admin routes require `competition.manage`, and ranked question creation also requires `question.create`.

| Method and path | Purpose |
| --- | --- |
| GET /competitions, /competitions/active, /competitions/upcoming | List events and read current and upcoming windows |
| GET /competitions/:id | Event rules, capacity and effective status |
| POST /competitions/:id/enter | Create or resume one owned timed exam |
| GET /competitions/:id/my-entry | Own entry or null |
| POST /competitions/:id/submit | Finalize through the shared grader |
| GET /competitions/:id/result | Own aggregate grade, daily rank and Elo state |
| GET /leaderboards/daily, /leaderboards/weekly, /leaderboards/elo | Board page with current-user row |
| GET /leaderboards/me?type=daily | Own rank for daily, weekly or elo |
| GET /ratings/me, /competitive-profile/me | Own rating, league, recent changes and awards |
| GET /ratings/me/history, /competitive-profile/me/history | Paginated own history |
| GET /ratings/leagues, /ratings/seasons | League rules and available seasons |
| GET, POST /admin/competitions | List events or create a draft |
| GET, PATCH /admin/competitions/:id | Preview or edit a draft |
| POST /admin/competitions/:id/publish, /cancel, /reconcile | Publish, cancel with a reason, or reconcile |
| GET /admin/competitions/:id/entries, /audit, /matches | Participants, signals, audit and ratings |
| GET, POST /admin/competitions/seasons | List or create seasons |
| GET /admin/competitions/candidates?subjectId=… | Select approved, protected revisions |
| POST /admin/competition-entries/:id/invalidate | Invalidate a verified result with a reason before pairing |
| POST /admin/questions/ranked | Create a protected draft |

Use the shared exam state and `PUT /v1/exams/:id/answers/:itemId` to resume and save selections. Ranked responses omit question feedback. Boards accept `limit` from 1–100, `offset` from 0–5000 and `near=true`. Daily accepts `eventId` or a Myanmar `day` in YYYY-MM-DD, weekly accepts `day`, and Elo accepts `seasonId`. Histories accept `offset` and optional `seasonId`. See `/docs/openapi.json` in development.

## Android KPay reference review

Authenticated `POST /v1/payments/references` accepts `productId`, the product `version`, UUID `requestId`, and `claimedReference`. The new record is submitted immediately. `GET /v1/payments/references` returns the signed-in learner’s paged reference history and the last four reference characters. Staff can filter the existing payment queue with `source=ANDROID_REFERENCE`. Approval requires an independently verified matching reference. [Payment workflow](PAYMENT_SYSTEM.md)

## Learning profile and Daily Exam

When `CURRICULUM_REQUIRED=true` (the default), `GET /v1/me` includes nullable `schoolGrade` (`G10` | `G11` | `G12`), `subjectCombination` (`BIO` | `ECO`), `curriculumUpdatedAt`, and `curriculumRequired`. Question-based learning endpoints return HTTP 409 `PROFILE_REQUIRED` until configured, HTTP 403 `CURRICULUM_FORBIDDEN` for cross-grade or cross-combination access, and HTTP 409 `ACTIVE_EXAM_EXISTS` when attempting to change curriculum mid-exam.

| Method and path | Purpose |
| --- | --- |
| `GET /v1/me/curriculum` | Read current curriculum profile and allowed subjects (`COMMON` + `BIOLOGY` or `ECONOMICS`) |
| `PUT /v1/me/curriculum` | Set or update `{ schoolGrade, subjectCombination }` unless an active exam exists |
| `GET /v1/admin/catalog/summary` | Admin grade-by-subject slot matrix and incomplete mapping warnings |
| `GET /v1/daily-exam/today` | Current Myanmar-day Daily Exam schedule, readiness, paper metadata, own entry, `leaderboardReady`, and `leaderboardReleasesAt` |
| `POST /v1/daily-exam/enter` | Enter within the active entry window (returns or resumes the owned `PracticeSession`) |
| `POST /v1/daily-exam/submit` | Grade and verify own Daily Exam entry early or at expiry (accepts optional batch `{ answers }` or `{ expectedAnswers }`; 45s post-deadline transit grace with `completedAt` clamped to `deadline`) |
| `GET /v1/daily-exam/result?day=YYYY-MM-DD` | Detailed result and review for caller's Daily Exam entry (`score` immediate; `rank` null until `leaderboardReady` at 21:00 `Asia/Yangon`) |
| `GET /v1/daily-exam/leaderboard?day=YYYY-MM-DD&grade=G10..G12` | Grade-separated Daily Exam standings (`BIO`+`ECO` combined). Returns `leaderboardReady: false` with empty rows until 21:00 `Asia/Yangon`; omitting `day` keeps the previous day's published standings visible until today's Daily Exam starts |
| `GET /v1/daily-exam/history` | Paginated own Daily Exam attempt history (batched rank lookup; unreleased ranks return `null`) |
| `GET /v1/admin/daily-exam/overview` | Consolidated Daily Exam dashboard payload (`config`, `readiness`, `occurrences`, `runs`) |
| `GET, PUT /v1/admin/daily-exam/config` | Read and update versioned Daily Exam config with optimistic `version` and audit log |
| `GET /v1/admin/daily-exam/readiness`, `/preview` | Per-grade/subject published MCQ readiness counts and schedule preview |
| `GET /v1/admin/daily-exam/occurrences`, `/results` | List scheduled/unprepared occurrences and per-grade participant results |
| `POST /v1/admin/daily-exam/occurrences/:id/retry`, `/cancel` | Retry `UNAVAILABLE` occurrence generation or cancel with reason |
| `POST /v1/admin/daily-exam/entries/:entryId/invalidate` | Invalidate a verified Daily Exam entry with audit reason |
| `GET /v1/admin/daily-exam/runs`; `POST /v1/admin/daily-exam/run-now` | Inspect scheduler execution logs or trigger immediate tick |
| `POST /v1/internal/daily-exam/tick` | Optional external scheduler entrypoint protected by Bearer `DAILY_EXAM_SCHEDULER_SECRET` (alongside the built-in in-process scheduler) |

## Subject ordering

Admin subject POST and PATCH accept optional integer `sortOrder` from 0 to 9999 under the existing catalog permission. Default 100. Catalog and learner subjects use ascending order then name.
