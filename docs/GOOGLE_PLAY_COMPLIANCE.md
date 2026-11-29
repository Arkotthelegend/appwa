# Google Play consumption-only design

The Play-distributed application consumes previously granted account access. Users can sign in, use free content, see their current Premium status and scope, refresh access, and access Premium content already granted to their accounts. Support shows structured review status and general account help. Android contains no payment submission form, receipt upload, recipient account, external checkout link, checkout WebView, KPay QR code, purchase CTA, or automatic portal navigation.

Google documents consumption-only apps and distinguishes certain informational text from actionable external checkout links. This app uses neutral status messaging and relies on no regional alternative billing exception. The portal is a separate website that users open independently. [Google Play Payments policy](https://support.google.com/googleplay/android-developer/answer/9858738), [Google Play policy guidance on consumption-only apps](https://support.google.com/googleplay/android-developer/answer/10281818?hl=en)

Before publishing, review the policy and applicable programs for all actual distribution territories. Inspect the signed release build, navigation, support copy and replies, release listing and any outbound destinations at that time. Review financial evidence collection, disclosure and retention in the privacy policy and Play Data safety materials as applicable. This phase generates a local release artifact for inspection. Play approval requires the actual review process.

## Android build variants

The consumption-only design above applies to the `release` variant. The reference form for completed KPay transfers is available in local `debug` and privately distributed `beta` builds. [Private payment flow](PAYMENT_SYSTEM.md#android-reference-submissions)
