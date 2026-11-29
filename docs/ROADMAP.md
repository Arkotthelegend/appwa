# Reed development roadmap

Last updated November 29, 2026.

## Android and support baseline

- Hosted debug APK 0.1.8, version code 9, includes the learner interface updates and the Myanmar copy review. The APK built and passed signature, endpoint and unit test checks. The local API 37 emulator passed 28 focused UI tests against the same Android source. [Verification](PHASE_PROGRESS.md#myanmar-copy-verification) · [Android builds](ANDROID_BUILD.md)
- Admin Myanmar wording and the language selector passed local browser checks with simulated staff data. Built-in support guidance uses the corresponding Android labels. [Admin CMS](ADMIN_CMS.md) · [Support guide](CUSTOMER_SUPPORT_AI.md)
- Completed practice offers a retry for eligible incorrect and unanswered questions. Downloaded results show their own delivery status and link to Help for conflicts. [Learner guide](ANDROID_APP.md) · [Offline verification](PHASE_PROGRESS.md#offline-result-sync-verification) · [Retry verification](PHASE_PROGRESS.md#missed-question-retry-verification)
- Support chat offers approved guides, named-topic catalog answers and optional everyday chat with a shared request and token budget. [Support verification](PHASE_PROGRESS.md#everyday-chat-and-reed-knowledge-verification)

## Private Android beta

Verify the stock Myanmar FAQ migration on disposable PostgreSQL and run the hosted support checks with designated learner and staff accounts. Check installation, sign-in, Myanmar text wrapping at larger sizes and offline behavior on physical devices with the intended release build. [Release checks](TESTING.md) · [Audit follow-up](PHASE8_AUDIT.md#november-20-2026-myanmar-copy-follow-up)

## November 29 KPay and support rollout

The scoped release includes Android KPay references, CMS review and bilingual support guidance. See the separate profile photo rollout below. [Verification](PHASE_PROGRESS.md#android-kpay-and-support-release-verification)

The API and both Admin sites are live on the November 29 release. Activating a Premium package and an authorized KPay receiving account precedes the payment acceptance test. [Hosted verification](PHASE_PROGRESS.md#android-kpay-and-support-release-verification)

## November 29 profile photo rollout

The API release adds private profile photos and optional ranking thumbnails for the installed Android 0.1.19 build. The production database upgrade and API deployment passed health and route checks. Authenticated acceptance on Android 0.1.19 remains open. [Verification](PHASE_PROGRESS.md#profile-photo-server-verification) · [Audit](PHASE8_AUDIT.md#november-29-2026-profile-photo-rollout)
