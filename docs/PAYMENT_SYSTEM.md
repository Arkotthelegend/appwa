# Manual KBZPay payments

Reed supports manual verification of completed KBZPay transfers. The private Android build accepts the transaction reference on the learner’s existing account. The separate `payment-web` application still accepts screenshots. Both paths send submissions to the same CMS queue and use the same Premium entitlement rules. PostgreSQL holds payment and access records. The portal signs in with Firebase email/password and stores its browser session per tab. Its screenshot objects are held privately in Supabase.

## Android reference submissions

An approved package stays locked for Android re-purchase while that learner's access to the same package is active, regardless of duration. Learners can read the plan details and refresh KPay payments after expiry. An active no-expiry plan remains locked.

1. While signed in to Reed, open **Account → Profile → Account access → KPay payments** and choose a Premium package. Tap **Copy** (ကူးယူရန်) next to the KPay recipient number and paste it into KPay. Verify the recipient and transfer the listed amount.
2. Return to **Submit a KPay payment** and paste the transaction reference from the completed transfer voucher. Tap **Send for review**.
3. In **KPay payment history**, check the review status and any feedback. Tap **Check access again** to refresh the history and effective access. Submit a corrected reference as a new request if staff reject a mistyped one.

Learners with an active Reed Telegram Mini App subscription can paste their numeric Telegram ID into **KPay reference or Telegram ID** and tap **Send for review** without making a new payment. The ID goes into the existing Android review queue for staff to check against the Mini App subscription records. [Reviewer guide](PAYMENT_VERIFICATION.md#telegram-mini-app-subscription-checks)

The API snapshots the chosen package and configured receiving account, records the authenticated owner, and places the submission directly in the queue. For a KPay purchase, staff verify the reference, amount and time against the official incoming transfer before granting access. Android accepts the transaction reference as text. The form does not process transfers or require a screenshot or portal visit. [Android learner guide](ANDROID_APP.md#kpay-payments)

## Portal screenshot submissions

1. Sign in, select an active package, and open its payment draft. The draft records the package version, original integer MMK price, access scope, duration, and receiving account.
2. In KBZPay, verify the recipient and manually transfer the expected amount. Return to the portal and record the claimed amount, transfer time in Myanmar time, any transaction reference, and a screenshot. Sender name, the last four phone digits, and notes are optional.
3. Check the confirmation and submit the record. A screenshot alone cannot activate access. Reviewers verify receipt separately.
4. Open **ငွေလွှဲမှတ်တမ်း** to check the status and customer-facing feedback. If requested, add a new screenshot and a note. The initial submission amount and reference remain in the record.

Only the backend sets the expected amount, payment state, user ID, and grant. The portal retries an already attempted upload with its request ID. Reloading the tab lets the user reopen the existing draft from history. A repeated, deliberate purchase creates a new draft, but the same independently verified transfer can be fulfilled only once.

## Admin setup and accounting

The CMS sales overview counts approved KPay purchases across both submission methods. It uses the independently verified transfer time and amount saved in the approval event. Historical approvals without a recorded verified amount use the original quoted amount, which approval requires the received amount to match. The report shows gross verified sales before any provider-side refunds. [Admin sales overview](ADMIN_CMS.md#sales-overview)

In the CMS **Payments** (ငွေပေးချေမှု) section, configure an authorized KBZPay recipient and activate packages for the intended Premium content. Save the recipient’s display name and transfer phone number. Reviews identify the recipient by name and masked number. Switching recipients leaves existing submissions tied to their original destination. New Android submissions use the recipient active when they are submitted. During a changeover, review transfers sent to the previous recipient through the original portal draft if one exists, or handle them through support. The system stores no bank login credentials.

Example SKUs are `PREMIUM_30D`, `PREMIUM_90D`, and `PREMIUM_LIFETIME`. Create them in the CMS with deliberate prices and Burmese and English descriptions. A blank duration represents permanent access under the published terms. Payment status and entitlement status are tracked separately. A refund or reversal happens with the payment provider, followed by an audited entitlement revocation with a reason referencing the approved submission.

| From | Action | To |
| --- | --- | --- |
| Draft | Customer submits valid evidence | Submitted |
| Completed transfer | Learner submits its KPay reference in Android | Submitted |
| Draft or submitted | Customer cancels | Cancelled |
| Submitted | Reviewer claims or Super Admin assigns | Under review |
| Under review | Assigned reviewer requests an amendment on a portal submission | More information required |
| More information required | Customer adds new evidence | Under review |
| Under review | Assigned reviewer independently verifies and approves | Approved |
| Under review | Assigned reviewer gives a rejection reason | Rejected |

Assignment during active review preserves the current state. Approval and rejection are terminal. Evidence revisions and review events are separate records. The browser interface shows reviewer history, owner status, product and reviewer filters, activity counts, and audit history.

See the [review procedure](PAYMENT_VERIFICATION.md), [API reference](API.md), and [deployment guide](DEPLOYMENT.md).
