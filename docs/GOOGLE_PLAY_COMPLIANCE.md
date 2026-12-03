# Google Play consumption-only design

The `release` Android variant follows the consumption-only design for a future Play distribution. Users can sign in, use free content, refresh their Premium status and use content already granted to their accounts. Support shows structured review status and general account help. The KPay reference form and history are enabled in the `debug` and privately distributed `beta` variants.

Google documents consumption-only apps and distinguishes certain informational text from actionable external checkout links. This app uses neutral status messaging and relies on no regional alternative billing exception. The portal is a separate website that users open independently. [Google Play Payments policy](https://support.google.com/googleplay/android-developer/answer/9858738), [Google Play policy guidance on consumption-only apps](https://support.google.com/googleplay/android-developer/answer/10281818?hl=en)

Before publishing, review the policy and applicable programs for all actual distribution territories. Inspect the signed release build, navigation, support copy and replies, release listing and any outbound destinations at that time. Review financial evidence collection, disclosure and retention in the privacy policy and Play Data safety materials as applicable. This phase generates a local release artifact for inspection. Play approval requires the actual review process.

## Android build variants

The consumption-only design above applies to the `release` variant. The reference form for completed KPay transfers is available in local `debug` and privately distributed `beta` builds. [Private payment flow](PAYMENT_SYSTEM.md#android-reference-submissions)
