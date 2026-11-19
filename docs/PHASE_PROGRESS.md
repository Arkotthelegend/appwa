# Phase progress

## Phase 1

The original Android practice and saved-results flow, catalog and question authoring, PostgreSQL persistence, CI definitions and free-hosting configuration are retained. See [Phase 1 verification](PHASE_1.md).

## Phase 2

The admin can manage multiple staff roles, edit all three question types with version checks, preview Markdown and math, upload private diagrams, compare revision history, submit and independently approve content, assign explanation work, and handle learner reports. The updated Android client supports multiple answers and shows the user's report status. Schema upgrades are additive and preserve Phase 1 attempts.

- [Admin guide](ADMIN_CMS.md)
- [Architecture](ARCHITECTURE.md)
- [API reference](API.md)
- [Online setup and migration recovery](DEPLOYMENT.md)

### Local verification

| Check | Result |
| --- | --- |
| PostgreSQL | Applied both migrations to a fresh disposable PostgreSQL 18.6 database. Also applied the Phase 2 upgrade over Phase 1 fixture data and verified the existing publication, saved selection, progression and report. The development seed ran twice successfully. |
| Role bootstrap | The deliberate first Super Admin command succeeded once and refused a repeat. |
| Backend | Build and TypeScript check passed. All 17 tests passed, including five HTTP integration tests using real PostgreSQL and simulated Supabase Auth. |
| Admin | TypeScript and Vite production build passed. Browser smoke test verified the role-aware dashboard, opening a live question as a new draft, KaTeX preview, draft save, and side-by-side revision comparison. |
| Android | Debug APK build and all three unit tests passed. Android lint reported zero errors and 16 warnings. |
| Android interactive smoke test | APK installed and opened the sign-in screen. Repeated emulator key-event timeouts interrupted sign-in, so the Android report UI was not verified end to end. The real PostgreSQL HTTP tests covered submission, access control, assignment and resolution. |

Hosted verification requires the provider projects and environment values. File bytes use the private PostgreSQL image store. Android renders text and attached diagrams. Browser previews render KaTeX. Report status is available on demand in the learner app.

## Phase 3

Implemented configurable normal practice, server-timed exams, question palettes and review marks, partial and finalized results, learning analytics, bookmarks, wrong-answer review, and paginated history. The Android app has Burmese screens and restores saved exam state after reopening. The backend stores immutable question revision references and finalizes expired exams on access.

| Check | Result |
| --- | --- |
| Migration | Applied the Phase 2 and Phase 3 migrations over a populated Phase 1 fixture in disposable PostgreSQL. The existing publication, answer, result and report remained readable. |
| Backend | TypeScript build and lint passed. All 23 tests passed, including real PostgreSQL integration tests. |
| Admin | TypeScript and Vite production build passed. |
| Android | Debug and instrumentation APKs built. Six unit tests and four Compose component tests passed. Lint reported zero errors and 13 warnings. |
| Android emulator | The authenticated API 37 smoke test completed a practice question, saved a bookmark, and preserved an exam review mark through activity recreation. After a force-stop, the app restored the exam with 26 seconds remaining. The expired result showed one wrong and two unanswered questions. |
| Hosted | Requires configured Supabase, Render and Cloudflare projects. |

See the [Android guide](ANDROID_APP.md), [migration and recovery guide](DATABASE.md), and [verification checklist](TESTING.md).

## Phase 4

Implemented checksum-verified subject, topic and difficulty packs, Room-backed practice and session recovery, local history, bookmarks and review, and persistent WorkManager synchronization. Server receipts deduplicate uploaded events, and bookmark versions reconcile changes made on separate devices. Pack updates preserve saved revision history. Timed exams remain server-verified.

| Check | Result |
| --- | --- |
| PostgreSQL | Applied all four migrations over a Phase 1 fixture. Separately upgraded the populated Phase 3 test database and preserved both existing bookmarks and all nine sessions. |
| Backend and admin | Backend build and TypeScript check passed. All 24 backend tests passed, including PostgreSQL integration. Admin production build passed. |
| Android builds | Debug and instrumentation APKs built. Eight unit tests and eight instrumentation tests passed. Lint reported zero errors and 22 warnings. |
| API 37 emulator | Downloaded Mathematics, disabled both networks, practiced and bookmarked offline, and synced automatically after reconnecting. PostgreSQL recorded five receipts, one completed practice and one unfinished practice. Pack deletion preserved the completed result. A force-stop and cold reopen while offline restored the unfinished session with its answer draft ready to save. The online practice and timed-exam smoke test also passed. |

Hosted deployment, two-physical-device reconciliation, low-storage conditions, and long slow-network downloads were not verified. Backend tests verify republish and archive deltas. Installing the changed pack on a device after an admin republish remains a manual release check. Tests cover conflict reconciliation and ownership using PostgreSQL and controlled Android responses.

See the [offline design and event contract](OFFLINE_SYNC.md), [migration guide](DATABASE.md), and [testing checklist](TESTING.md).

For Phase 5, define a separate question eligibility rule and a verified server event source for ranked results before introducing ratings. Offline practice uses the public practice bank and records ordinary learning progress.

## Phase 5

Implemented official Myanmar-local daily exams, weekly archives, three ranked boards, season Elo, configurable leagues and achievements. Android reuses the timed exam engine and polls the visible leaderboard. The Competition desk schedules fixed protected question sets, reviews signals, records cancellation and invalidation reasons, and reconciles results.

| Check | Result |
| --- | --- |
| Migration | Applied all five migrations over a populated Phase 1 fixture in disposable PostgreSQL and verified the existing records. |
| Backend | All 29 tests passed, including live PostgreSQL checks for concurrent entry and submission, deadline grading, eligibility, cancellation, rating idempotency, immutable records and weekly aggregation. |
| Admin | TypeScript and Vite production build passed. |
| Android | Debug and instrumentation APKs built. Eight unit tests passed. Lint reported zero errors and 22 warnings. |
| API 37 emulator | Eight component, Room and sync tests passed. Three authenticated flows passed separately. The ranked flow covered rules, entry, timer, saved answers, confirmed submission, pending Elo and refreshed rank. The regression flows covered practice and timed exam recreation, and offline practice with sync after reconnecting. |

Hosted verification requires configured provider accounts. Event capacity is bounded at 200, reconciliation runs on access or an authorized request, and finalized results have no retroactive correction workflow. See [competition rules](COMPETITIONS.md), [Elo](ELO_RATING.md), [leaderboards](LEADERBOARDS.md), [security](SECURITY.md) and [deployment](DEPLOYMENT.md).

For Phase 6, start with explanations grounded in reviewed public practice revisions and evaluate Myanmar-language correctness and citations. Keep protected competitive content outside the tutor's retrieval scope.

## Phase 7

Implemented a standalone KBZPay payment portal, CMS verification and audit desk, payment and support RBAC, transactional entitlement grants, online and offline Premium access, and Android account status and support. The repository has no standalone Phase 6 chatbot implementation. The support surface uses deterministic FAQs and authenticated ticket escalation. Firebase remains the account provider.

See the [manual payment system](PAYMENT_SYSTEM.md), [verification procedure](PAYMENT_VERIFICATION.md), [Premium access and offline policy](PREMIUM_ENTITLEMENTS.md), [Google Play assumptions](GOOGLE_PLAY_COMPLIANCE.md), and [test procedures](TESTING.md).

| Local verification | Result |
| --- | --- |
| PostgreSQL | Applied all migrations to a fresh database and applied the upgrade over populated Phase 1 data on disposable PostgreSQL 18.6. The existing publication, selection, report and result remained readable. |
| Backend | Build, TypeScript check and all 40 tests passed. The integration suite used real PostgreSQL with simulated Firebase and evidence storage. |
| Web | Both production builds, four portal unit tests, and three portal/CMS Chrome tests passed. The browser used simulated provider and API responses. |
| Android | Debug, unsigned release and instrumentation APK builds passed. Ten unit tests and nine targeted instrumentation tests passed on API 37. A Compose test failed to attach on one combined run and passed when its suite was rerun separately. |

Hosted acceptance requires the Firebase, Supabase, Render, and Cloudflare Pages project configuration. The hosted private bucket, a real KBZPay transfer, and the final Google Play distribution build require their respective provider checks.

## Admin workflow verification

On November 19, 2026, the Windows worktree based on `8b447bc` added the ticket inbox and detail pane, assignment filters, shareable queue links, and Overview shortcuts to assigned work. The learner-facing support API keeps its existing response shape. [CMS guide](ADMIN_CMS.md) · [Admin API](API.md)

The Admin Firebase-mode build and TypeScript checks passed. All 11 Playwright tests passed in local Chrome using simulated Firebase and API responses. They covered inbox loading and assignment, mobile focus, reload and Back for queue links, Overview shortcuts, and existing question, support and payment workflows. Four payment unit tests and 41 non-database backend tests passed. The 71 PostgreSQL cases were skipped because the local Docker service was unavailable. Hosted staff acceptance remains pending.

## Admin account activity verification

On November 19, 2026, the isolated Windows release based on `77ef3c7` passed the backend build and TypeScript checks, the Admin Firebase-mode build, all 113 backend tests with PostgreSQL 17.11 and all 12 Chrome tests with simulated Firebase and API responses. The migration passed on a populated Phase 1 fixture. The tests covered daily deduplication, Myanmar midnight, profile access, account filtering and pagination. Hosted rollout is pending. [CMS guide](ADMIN_CMS.md#account-activity-and-directory)
