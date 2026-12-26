# Distribution mode (Direct APK vs. future Google Play)

> **Current decision (December 26, 2026):** Reed ships via **direct APK distribution** from the client's landing page (`org.reedlearning.app`) with **no Google Play submission** at this time. Accordingly, `release` sets `KPAY_REFERENCE_SUBMISSION = true` (full KPay & Wave payments enabled) and `IN_APP_APK_UPDATE = true` (`REQUEST_INSTALL_PACKAGES` + `FileProvider` OTA self-updater). If Google Play distribution is ever revisited later, flip both flags to `false` on a Play-specific build type/flavor and strip `REQUEST_INSTALL_PACKAGES` via manifest merger so the backend switches to `X-Reed-Distribution: play`.

The sections below retain the consumption-only Play reference design for future use.

The `release` Android variant follows the consumption-only design for Google Play distribution. Users can sign in, use free content, refresh their Premium status, use content already granted to their accounts, view the Privacy Policy, and permanently delete their account. The KPay and Wave reference form and history are enabled only in the `debug` and privately distributed `beta` variants (`BuildConfig.KPAY_REFERENCE_SUBMISSION = true`).

## What is implemented in code

- **Consumption-only UI (`release`)**: `BuildConfig.KPAY_REFERENCE_SUBMISSION` is `false` in `release`, hiding the Payments tab, Buy Premium cards, payment notices, and Support chat payment redirects. Locked chapter dialogs display **View subscriptions** instead of **Upgrade to Premium**.
- **Play-safe Support chat & FAQs**: Android requests send `X-Reed-Distribution: play` in `release` builds and `beta` in `debug`/`beta` builds. When the backend receives `X-Reed-Distribution: play`, built-in Support chat guides return neutral consumption-only answers (no KPay, Wave, Buy Premium, or private beta wording, and no `OPEN_KPAY_PAYMENTS` notice), and `/v1/support/context` plus `/v1/support/faqs` filter out entries that mention external payment methods.
- **Privacy Policy & Account Deletion**:
  - Public bilingual Privacy Policy hosted at `GET /legal/privacy` and linked from the sign-in screen and **Account → Settings → Privacy policy**.
  - In-app account deletion under **Account → Settings → Delete account** (`DELETE /v1/me`) supporting both Email/Password and Google Sign-In accounts, clearing local Room caches, offline packs, and Firebase auth.
  - Public bilingual web account deletion page at `GET/POST /legal/delete-account` for users who uninstalled Reed and registered with Email/Password.
- **Android release packaging**: `release` enables R8 code/resource shrinking with [proguard-rules.pro](../android-app/app/proguard-rules.pro), supports upload-keystore signing via `PRACTICE_RELEASE_*`, and builds signed `.aab` bundles via `:app:bundleRelease` and the `signed-release` GitHub Actions job.

Google documents consumption-only apps and distinguishes certain informational text from actionable external checkout links. This app uses neutral status messaging and relies on no regional alternative billing exception. The payment portal is a separate website that users open independently. [Google Play Payments policy](https://support.google.com/googleplay/android-developer/answer/9858738), [Google Play policy guidance on consumption-only apps](https://support.google.com/googleplay/android-developer/answer/10281818?hl=en)

## Remaining non-code Play Console items

Before submitting to Google Play Console:
1. Deploy the backend migration (`20261226000000_account_deletion`) and API commit so `/legal/privacy`, `/legal/delete-account`, `DELETE /v1/me`, and `X-Reed-Distribution: play` are live on the production HTTPS origin.
2. Create an upload keystore, configure the `play-release` GitHub environment secrets/variables (`PRACTICE_API_RELEASE`, `PRACTICE_FIREBASE_PROJECT_ID`, `PRACTICE_FIREBASE_API_KEY`, `RELEASE_KEYSTORE_BASE64`, `PRACTICE_RELEASE_STORE_PASSWORD`, `PRACTICE_RELEASE_KEY_ALIAS`, `PRACTICE_RELEASE_KEY_PASSWORD`, and optional `RELEASE_GOOGLE_SERVICES_JSON_BASE64`), and run the `signed-release` workflow to produce `app-release.aab` and `mapping.txt`.
3. Register the **Play App Signing** certificate SHA-1/SHA-256 in Firebase for `org.reedlearning.app` (required for **Continue with Google**).
4. Complete Play Console declarations:
   - Privacy Policy URL: `https://<production-api>/legal/privacy`
   - Account deletion URL: `https://<production-api>/legal/delete-account`
   - **Data safety** form (account info, learning/exam records, optional profile photo, support chat, optional opt-in Firebase Analytics/Crashlytics, `AD_ID` removed, no ads).
   - **Target audience & content** (Grade 10–12 learners typically aged 15–18, including minors under 18).
   - Store listing assets (icon, feature graphic, phone/tablet screenshots, English & Myanmar descriptions), content rating questionnaire, and reviewer test credentials.
5. Verify the signed Play release build (internal testing track) on a physical device end-to-end before promoting to production.

## Android build variants

The consumption-only design above applies to the `release` variant. The reference form for completed KPay and Wave transfers is available in local `debug` and privately distributed `beta` builds. [Private payment flow](PAYMENT_SYSTEM.md#android-reference-submissions)
