# Private online beta

## Distribution

Run the [deployment checklist](DEPLOYMENT.md) and download the signed CI artifact from the recorded release commit. Keep `release-metadata.txt` with the APK and verify the file SHA-256 before installing it. Use that APK for the checklist and record the device, Android version, date, and result for each step. Check a fresh install and an in-place update from the preceding beta signed by the same key on a physical Android device. [Android build](ANDROID_BUILD.md)

After the Firebase Android app is registered and the owner approves the tester list, upload the signed APK to that app through Firebase App Distribution. Assign a private tester group with the approved addresses, and send the invite only through the approved distribution action. Where App Distribution is unavailable, share the APK and SHA-256 through a restricted link with the individual testers. The same signing certificate and package ID are required for updates. [Firebase App Distribution](https://firebase.google.com/docs/app-distribution)

Testers should install from the private link, sign in with a designated Firebase account, and report build version, device model, time, screen and steps. Use a request ID from the API if it is available. Use simulated receipts and redact identity or financial details from reports.

## Release checklist

| Workflow | What to verify on the beta deployment |
| --- | --- |
| Account | Register and sign in. Open **Account settings → Sign out**, check that **Stay signed in** keeps the session, then confirm sign-out. Check revoked or expired credentials and verify a learner cannot access admin routes. |
| Content and practice | Draft, independently approve, publish, fetch in Android, and complete practice. On **Choose chapters**, verify **All chapters**, the selected chapter count, and **Continue** after scrolling. Verify progress and report ownership. Finish a practice session with one correct, one incorrect and one unanswered question. Tap **Retry 2 missed questions** below the score and verify the two missed questions open in a fresh session. Repeat using a downloaded pack in airplane mode. |
| Timed exam | Save answers, restart the process, reach expiry, and confirm the server’s outcome. |
| Offline practice | On a physical phone, download a pack, start an online exam and return to Today. In airplane mode, confirm **Offline library** is the main action and the exam shows **Connection required**. Open a downloaded pack, answer one question, and leave early to confirm the partial result completes and appears in Offline library history without a resume shortcut. Repeat and leave with zero answers to confirm no empty session appears. Finish practice, restart Reed while offline, reopen the result from Offline library history and check **Waiting to sync**. Reconnect with the result open, check that it changes to **Synced to your account**, and confirm the session appears once in account history. |
| Ranked | Enter an eligible test event, submit, verify server score and rank, and verify the rating after finalization. |
| Support | Search Help, see the locally available FAQ, publish an FAQ answer with a staff account, and escalate an unmatched question. In **Your support requests**, tap **Reload status** and verify the current status and staff reply. Check readability with large Myanmar text and verify scoped review status. If everyday chat is enabled for beta, verify opt-in, a bilingual reply and follow-up, a named-topic question, and a quota fallback. [Support checks](CUSTOMER_SUPPORT_AI.md#manual-android-check) |
| Payment and premium | Submit simulated evidence, prove object privacy, independently verify the test ledger entry, approve twice with the same request ID, confirm one grant, and check premium access and eventual expiration. |
| Android KPay reference | In the private beta, submit a reference for a simulated incoming transfer. Check that the app shows a pending review and that Payments lists the Android source. Verify and approve the matching reference in the CMS. Refresh Subscriptions and confirm the review and Premium grant. Check that an incorrect reference can be rejected with feedback. |
| Recovery | Observe Render cold start, interrupt a read and a download, simulate transient database failure, and verify repeated submissions and app restart. |
| Device and telemetry | Check Myanmar and English, light and dark mode, large text, budget hardware, and a signed APK update. On a fresh install, confirm diagnostics default off. Opt in under Help and verify a controlled Analytics event and Crashlytics diagnostic for that beta package and version. Confirm the practice action stays visible on a long question and that optional sounds play for saved answers and completion in normal sound mode. Check that silent and vibrate modes suppress the sounds. |

Log results as pass, fail or unverified with build and date. A working install does not establish account login, entitlement, storage privacy, telemetry or backup verification. Keep beta approval pending until the required hosted gates in the [audit](PHASE8_AUDIT.md) have evidence.
