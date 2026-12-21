# Reed app audit, December 22, 2026

## Beta 52 follow-up

December 22, 2026 · Working tree based on `9393cd3`. The original beta 51 findings below are preserved for comparison. [Build evidence](PHASE_PROGRESS.md#beta-52-audit-follow-up-december-22-2026) · [Physical phone results](ANDROID_UX_AUDIT.md#beta-52-audit-follow-up-december-22-2026)

- **Dependencies.** Full local npm audits reported zero advisories in all three projects. Backend uses scoped overrides for websocket-driver 0.8.3 and Effect 3.22.6. Admin resolves KaTeX 0.19.1 across Markdown dependencies. Web builds use Vite 7.3.8. Backend tests use Vitest 4.1.12. Recheck the overrides with future parent upgrades. No Android advisory scan was performed.
- **Browser acceptance.** All 19 checks passed after aligning pagination, permissions, FAQ actions, routes, payment form locators, bulk limits and competition scheduling with the current interfaces. Ranked GitHub import now requests selectable questions in its separate tab and disables confirmation for an empty selection. Obsolete inline JSON upload steps are replaced by checks of the current ranked links and importer. The API import remains covered by the scheduled competition suite.
- **Backend.** A concurrent intermediate run hit one support test timeout. The final fresh database run passed 288 tests under the default limits, including three catalog boundary cases. One optional rehearsal was skipped.
- **Performance.** A fresh 60-question download now requires four API reads before images instead of five. Question reads no longer hold the asset storage lock. Asset downloads still do. With the updated API, 1,000 entries take ten catalog reads instead of 50. That is a request model. The phone used the existing hosted API. Today checks for an active exam before loading its remaining cards independently.
- **Remaining work.** Deploy and verify the API and web changes through the normal release process. Check a large catalog, slow connectivity and shared-browser session policy. The hosted payment check stopped before submission.

## Original beta 51 scope

Windows checkout [9393cd3](https://github.com/AungPhyoeNaing/reed/tree/9393cd3b62d89b3ceaf851f6e9bd6e01afaa5b27) · Android 0.1.50-beta (51) · Follow-up to the December 16 review of `4f125a5`. The [release history](PHASE_PROGRESS.md#beta-49-production-rollout-december-21-2026) records the beta 49 server rollout. Betas 50 and 51 changed Android. This review did not recheck hosted services.

## Release decision

Keep the build in controlled beta. Resolve the backend dependency findings and restore reliable browser acceptance evidence before expanding distribution. Run signed-in acceptance on a physical phone with a slow connection. Local test success alone cannot establish production readiness.

## Dependencies and privacy

Fresh `npm audit --omit=dev` and `npm ls` results count package entries. Multiple packages can trace to the same advisory. The counts do not establish that an affected code path runs in Reed.

| Priority | Current evidence | Next check |
| --- | --- | --- |
| High | Backend has one critical and three high entries. Firebase Admin 14.5.1 brings in websocket-driver 0.7.5 through the database client and faye-websocket. [Advisory](https://github.com/advisories/GHSA-c4gv-fww2-jp3r). Reed's auth.ts imports Firebase app and auth. | Upgrade the parent chain to resolve all reported ranges, including those below 0.8.3. Verify token handling, sign-in and the resolved tree. |
| High | Prisma and @prisma/config 6.19.0 lead to the pinned Effect 3.20.0. These account for all three high entries. [Effect advisory](https://github.com/advisories/GHSA-7589-6fvf-x4pw). | Revisit the override, resolve above the reported affected range through 3.22.0 and rerun client generation, upgrade and integration tests. |
| Medium | Admin uses persistent IndexedDB or local Firebase sign-in. Payment uses session persistence. See api.ts in each web project. | Verify shared-browser restart, sign-out and reauthentication for sensitive actions. Decide the intended Admin session lifetime. |
| Low | Four low Admin entries trace to [KaTeX](https://github.com/advisories/GHSA-238p-pmpm-9mq7) 0.16.47, including the remark and rehype paths. Payment has zero reported production entries. | Update the math dependencies together and verify Myanmar text, equations and malformed input in preview. |

The Android main manifest disables backups and cleartext by default. The API configures Helmet, no-store and CORS in backend/src/app.ts. A text scan of HEAD (452 tracked paths) found no matches for selected private-key headers, GitHub token and AWS access key patterns. This scan excludes history, binary content, untracked files and deployed secrets. Android dependency advisories and deployed session controls remain unverified.

## Learner experience and performance

1. **Find packs still waits for every page.** PackBrowser.kt lines 21–36 and 79–93 copy accumulated items and withhold the directory while loading. backend/src/offline-packs.ts returns 20 at a time. For 1,000 unique entries, that models 50 serial reads and 25,500 list elements copied. Measure time to first usable subject. Fetch subject summaries first and defer full lists while preserving complete search and download eligibility.
2. **Downloads still compete for the read allowance.** OfflineDownloads.kt lines 130–199 hold the storage lock across network work. A fresh 60-question part takes a manifest and four chunks of 15. Each rebuilds a snapshot in offline-packs.ts. Thirty such parts in one window consume all 150 reads before catalog and assets (offline-controller.ts). This is arithmetic, not observed throttling. Measure a large subject, cancellation and sign-out. Stage downloads outside the commit lock, pace requests and reuse immutable payloads with fresh access checks.
3. **Today still waits on optional data.** PracticeViewModel.kt lines 472–517 prioritizes the active exam, then publishes practice, history, statistics and Daily Exam together. Delay one response in a fixture and verify the other cards independently. MainActivity.kt lines 148–154 also waits 940 ms plus up to 320 ms on animated entry. Measure first usable content separately from activity launch.
4. **The exam submission guard remains in place.** ExamWrites.kt and PracticeViewModel.kt lines 844–856 flush before submission and retry a mismatch. learning-sessions.ts checks supplied selections under the grading lock. Test rapid last-answer changes, backgrounding, reconnect and expiry on a signed device. Unsent edits remain vulnerable to process death.
5. **Two performance questions still need measurements.** Practice selection aggregates learner history and orders candidates by last seen and random order (learning-catalog.ts:154–178). Capture a representative query plan before changing it. Admin and payment read deadlines remain 85 and 75 seconds respectively in their api.ts files. Measure slow-network recovery separately from these timeout limits.

## Verification

Backend TypeScript build and lint passed. Both web production builds passed. Admin entry JS was 133.18 kB gzip plus a separate 119.98 kB Markdown chunk. Payment entry JS was 108.20 kB gzip. All four payment unit tests passed. These sizes match the earlier review.

### Database and API

Two disposable PostgreSQL 17 databases on Windows used the Phase 1 fixture, migration chain through subject order (32 migrations), seed and both DB and upgrade flags. With Node 24.18.0 and concurrent emulator and browser work, the first run had 277 passes, 8 failures in payments and 1 skip. Three payment tests timed out at five seconds. Later assertions in that suite also failed.

On a fresh database, `npm test -- --testTimeout=30000 --hookTimeout=60000` passed 285 tests in 378.91 seconds, including all 14 payment checks, upgrade backfill, Daily Exam concurrency and offline reconciliation. The optional full-bank rehearsal was skipped. This establishes a pass with extended time limits. Default timeout stability under load remains open. Both containers were removed.

### Browser acceptance

**9 passed and 10 failed in 5.9 minutes.** The CI workflow runs `npm run test:browser` in payment-web. The local Playwright run used the two local Vite servers and simulated API and Firebase responses. See [payment.spec.mjs](../payment-web/test/browser/payment.spec.mjs). Failures prevent sign-off on the affected workflows. Several checks stopped before reaching the business action.

| Test line | Evidence | Follow-up |
| --- | --- | --- |
| 51 | Test returns a cursor and clicks Load More. WorkflowPanels.tsx reads page, pageSize, total and totalPages. | Supply a two-page numbered fixture and verify role changes after navigating. |
| 217 | Expected desk=reports. Browser reached desk=support&view=reports with the requested filters. | Check the destination and Back behavior using the current route. |
| 360 | The last amount input was hidden. The matched markup corresponds to the collapsed filter in PaymentDesk.tsx:271–276. The approval input is at line 180. | Scope the locator to the approval form and verify the checklist still blocks premature approval. |
| 411 | The page snapshot contains the test transfer reference in a button. The selector requires an older label inside .question-row. | Use the accessible payment control and verify the hold and eventual grant through completion. |
| 605, 644 | Expected a selection limit of 20. Both screens showed 200, consistent with QuestionRegister.tsx:29, workflow-contracts.ts:69 and the [Admin guide](ADMIN_CMS.md). | Update the expected limit and retain the eligibility and permission assertions. |
| 104, 458, 870, 976 | Timed out finding the FAQ review action, mobile catalog link, daily ranked creation button and ranked subject selector. | Check the expected role, language and navigation against each current screen. Keep all four flows open pending reproduction. |

### Android

The existing signed hosted APK matched the [beta 51 record](PHASE_PROGRESS.md#android-beta-51-december-22-2026) byte digest and certificate. APK v2 verification passed. A read-only Medium Phone API 37 emulator with SwiftShader installed version code 51 and launched MainActivity three times with `am start -S -W`. TotalTime was 4,821, 4,130 and 3,161 ms (median 4,130). Other suites ran concurrently. The result measures cold activity launches on this host. Neither a regression against the previous single launch nor real-device responsiveness can be inferred.

Gradle reran 49 debug unit tests, all passing including four ExamWrites tests. The historical release entry records 48. Debug lint reported 0 errors, 74 warnings and 1 hint, including 23 unused resources and 16 Gradle dependency warnings. Gradle reused the lint analysis.

**Verification hazard.** The connected Gradle task printed BUILD SUCCESSFUL even though Android rejected debug version code 1 over code 40. Require fresh test results and a nonzero executed count before accepting a green task. The audit installed the debug APK with downgrade allowed only on the temporary read-only emulator and used AndroidJUnitRunner directly.

**77 distinct checks passed across runs, 3 skipped.** A WebView package update killed the first test process during login rotation. The runner and system logs identified the interruption. Reruns covered the remaining classes. Login rotation timed out waiting for the keyboard and the payment copy assertion read a null clipboard. Enabling the soft keyboard alone did not fix it. Android denied clipboard access while a System UI timeout dialog held focus. After dismissing the dialog, both tests passed together in 18.826 seconds. The ranked competition, seeded practice/exam and offline reconnect flows require dedicated learners and were skipped. No single uninterrupted full-suite pass was recorded.
