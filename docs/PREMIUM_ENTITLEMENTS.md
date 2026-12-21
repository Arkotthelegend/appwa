# Premium entitlements

A product scope is all Premium questions, one subject, or one question pack code. In the CMS, a publisher classifies a question while it is still unpublished. Set the question's pack code and use the same code when creating a pack-scoped product. A subject-scoped product uses the subject UUID. Existing questions were migrated as free, and ranked questions remain in their existing competition bank. Classification changes after first publication are blocked because older clients may already hold free copies.

## Access and renewal

Android KPay pauses new reference submissions for each plan while the learner has active access from that same package. The card stays available to read. A fixed-duration plan becomes available after expiry and refresh. A no-expiry plan stays unavailable for re-purchase while active. A retry of an existing reference still returns its original submission.

Approval grants the name, scope, and duration stored in the original draft. A fixed-duration grant starts at approval. For an active finite entitlement with the same user, product and scope, the new expiry is the latest matching expiry plus the purchased number of 24-hour days. Without a matching finite entitlement the duration runs from approval. Permanent grants have no expiry. Multiple grants can overlap, and revoking one grant leaves any other active grants in effect.

Admins can extend a finite grant from the later of its current expiry and the current server time. Extension and revocation require an explicit confirmation, reason, and audit entry. The API evaluates entitlements against server time. Expired or revoked grants cannot authorize new protected reads, pack downloads, or new learning sessions. Progress and aggregate results remain available. A historical result hides protected question detail while preserving its score.

## Offline access

Free packs continue to work offline under the existing policy. A Premium pack contains only revisions covered by an active account grant. The manifest, content chunks and individual image requests each enforce authorization. The server issues a signed account- and revision-bound offline permit for at most 24 hours, capped by the underlying access available for every revision in the pack. Android uses elapsed time anchored to the manifest request, and requires online revalidation after reboot. It can renew a permit for unchanged installed content when online. Changed content requires a new pack download. A successful refresh that reports no Premium access invalidates the device's saved permits.

The local app checks before starting, resuming, answering, displaying protected review items, and loading images. An open question view is cleared when its permit expires. Results retain their scores. The server checks signed permits for late offline progress uploads, including owner and revision membership, and accepts session starts from the signed window within a 30-day sync grace period. Offline activity is regular practice. It does not affect rated competition.

Revocation may take effect only when the offline permit expires or the device reconnects and refreshes. The permit is a limit enforced by the app, not DRM. Downloaded files and answers exist locally and should be treated accordingly.

## Full-access membership

Chapter 1 is free across all three grades and has unlimited attempts. An active `ALL` grant unlocks every published chapter. Existing subject and pack grants unlock content within their purchased scope for the agreed term. An unclassified topic requires a grant until staff confirm its chapter. The Android KPay tab offers full-access packages. With the membership policy enabled, full access also qualifies for Everyday AI when configured.

## Grammar self-check

Only a current ALL grant unlocks Grammar exercises. Notes and rules stay free offline. The API strips prompts and answers for other users. The app stores public notes on disk and holds authorized exercises in memory.
