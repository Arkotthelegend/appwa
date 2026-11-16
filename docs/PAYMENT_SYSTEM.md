# Manual KBZPay payments

The separate `payment-web` application uses the same Firebase email/password account as Android. The API maps the verified Firebase project and UID to the existing application account. Supabase holds the private evidence objects, and PostgreSQL holds payment and access records. Browser Firebase sessions for the payment portal are scoped to the browser tab session. The portal uses first-party email/password sign-in.

## Customer flow

1. Sign in, select an active package, and open its payment draft. The draft records the package version, original integer MMK price, access scope, duration, and receiving account.
2. In KBZPay, verify the recipient and manually transfer the expected amount. Return to the portal and record the claimed amount, transfer time in Myanmar time, any transaction reference, and a screenshot. Sender name, the last four phone digits, and notes are optional.
3. Check the confirmation and submit the record. A screenshot alone cannot activate access. Reviewers verify receipt separately.
4. Open **ငွေလွှဲမှတ်တမ်း** to check the status and customer-facing feedback. If requested, add a new screenshot and a note. The initial submission amount and reference remain in the record.

Only the backend sets the expected amount, payment state, user ID, and grant. The portal retries an already attempted upload with its request ID. Reloading the tab lets the user reopen the existing draft from history. A repeated, deliberate purchase creates a new draft, but the same independently verified transfer can be fulfilled only once.

## Admin setup and accounting

In the CMS **ငွေပေးချေမှု** section, configure an authorized KBZPay recipient and activate packages only after creating the relevant content and completing test reviews. Save the recipient's display name and transfer phone number. Review lists identify the recipient by name and masked number. Switching active recipients leaves previous drafts tied to their original destination. Verify both accounts can be monitored during a changeover. The system stores no bank login credentials.

Example SKUs are `PREMIUM_30D`, `PREMIUM_90D`, and `PREMIUM_LIFETIME`. Create them in the CMS with deliberate prices and Burmese and English descriptions. A blank duration represents permanent access under the published terms. Payment status and entitlement status are tracked separately. A refund or reversal happens with the payment provider, followed by an audited entitlement revocation with a reason referencing the approved submission.

| From | Action | To |
| --- | --- | --- |
| Draft | Customer submits valid evidence | Submitted |
| Draft or submitted | Customer cancels | Cancelled |
| Submitted | Reviewer claims or Super Admin assigns | Under review |
| Under review | Assigned reviewer requests an amendment | More information required |
| More information required | Customer adds new evidence | Under review |
| Under review | Assigned reviewer independently verifies and approves | Approved |
| Under review | Assigned reviewer gives a rejection reason | Rejected |

Assignment during active review preserves the current state. Approval and rejection are terminal. Evidence revisions and review events are separate records. The browser interface shows reviewer history, owner status, product and reviewer filters, activity counts, and audit history.

See the [review procedure](PAYMENT_VERIFICATION.md), [API reference](API.md), and [deployment guide](DEPLOYMENT.md).
