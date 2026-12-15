# Review a submission

For Android submissions, check the provider shown beside the recipient. Match the transfer against that KPay or Wave account. Portal screenshots use KPay. [Recipient setup](PAYMENT_SYSTEM.md#android-reference-submissions)

1. Open the CMS payment queue. Use **Submission method** to find **Reference from Android** (Android မှ ငွေလွှဲအမှတ်) or portal screenshot submissions. A Superadmin may claim an unassigned submission or assign it to another Superadmin. A reviewer cannot review their own submission.
2. Check the learner account, original package price, receiving account and submitted reference or screenshot. Open the official transaction history for the receiving account and find the incoming transfer independently.
3. Compare the destination, received amount, transaction reference and transfer time with the available submission details. Check prior approvals across both submission methods. Reject an Android submission with actionable feedback if the reference is wrong or cannot be matched. Use the amendment action for a portal screenshot that needs more evidence.
4. Enter the amount and actual received time in Myanmar time, using the seconds displayed by the ledger. For an Android reference, enter the independently verified matching reference. Check every verification item, enter a private review note, and confirm approval with **Verify transfer and grant Premium** for an Android submission.
5. Check that the payment is approved and the account has the expected scope and expiration. The review and audit history identifies the actor and action.

When **Reviews** is your only payment view, the queue opens directly. Super Admins can find screenshot cleanup under the payment **Audit log** and expand the screenshot cleanup section (**ဖန်သားပြင်ပုံ ရှင်းရန်**) to run it.

## Telegram Mini App subscription checks

The Android queue uses the same submitted reference field for numeric Telegram IDs and references. Use the submission context to tell them apart, since both values can be numeric. Check a submitted Telegram ID in the Reed Telegram Mini App records and confirm the subscription is still active. The **Verify transfer and grant Premium** action is for independently verified transfers. Handle any remaining subscription access steps separately from transfer approval.

## When there is no reliable reference

The no-reference confirmation applies to portal screenshot submissions. Compare actual recipient ledger entries at the same amount and time and review prior use. Record how the specific incoming transfer was identified. A receiver, amount, and second-level timestamp form a conservative duplicate guard. It can flag two distinct same-amount transfers recorded at the same second. Leave ambiguous transfers unapproved until the receipt can be reliably identified. Screenshot hashes track stored evidence integrity.

## Permissions

| Role | Capabilities |
| --- | --- |
| Superadmin | Review and assign payments, manage products and recipients, inspect payment evidence and audit records, and manage grants |
| Admin | Manage content and its Premium classification and handle non-payment support |

The PostgreSQL transaction locks the submission, validates permissions and receipt identity, creates one entitlement, marks approval, and appends decision and audit records. A failed write rolls back the transaction. A retried approval returns the committed result. Unique constraints cover verified references per recipient, the conservative receipt fingerprint, and fulfillment per submission.

Open a submission from **Payments → Reviews** to see the review on its own page. **Back to payments** returns to the filtered queue. Under **Submission details**, a Super Admin can assign a different reviewer. If you submitted the payment yourself, have that reviewer claim and verify it in their own account.

## Android references on hold

If the reference or incoming funds cannot be matched, choose **Put payment on hold**. Add correction instructions if useful. Reed displays **Payment not received** to the learner and keeps the submission available to its assigned reviewer. Once the original transfer is independently verified, approve the same submission using its original recipient, expected amount and matching reference. If the learner submitted a mistyped reference, use the dashboard feedback to direct them to the correction workflow. A verified full-plan approval activates Premium and creates one learner notice.
