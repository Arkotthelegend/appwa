# Review a KBZPay submission

1. Open the CMS payment queue. A Payment Reviewer claims an unassigned submission or a Super Admin assigns it. A reviewer cannot review their own submission.
2. Check the original package price, submission details, and evidence revisions. Sign in independently to the legitimate receiving account using the provider's supported process. Find the incoming entry in its actual transaction history.
3. Compare the destination, received amount, transaction reference, transfer time, and sender context. Compare the transaction with previously approved receipts. Resolve discrepancies before approving. Ask the customer for more information when the official record and submission cannot be matched. If the transfer never arrived or evidence is fraudulent, reject with a customer-facing reason.
4. Enter the amount and actual received time in Myanmar time, using the seconds displayed by the ledger. Enter the independently verified reference when available. Check every verification item, enter a private review note, and confirm approval.
5. Check that the payment is approved and the account has the expected scope and expiration. The review and audit history identifies the actor and action.

## When there is no reliable reference

Use the no-reference confirmation only after comparing actual recipient ledger entries at the same amount and time and reviewing prior use. Record how the specific incoming transfer was identified. A receiver, amount, and second-level timestamp form a conservative duplicate guard. It can flag two distinct same-amount transfers recorded at the same second. Resolve ambiguous matches through the manual process and leave the payment unapproved until the receipt can be reliably identified. Screenshot hashes track stored evidence integrity and never establish receipt identity.

## Permissions

| Role | Phase 7 capabilities |
| --- | --- |
| Super Admin | Assign other reviewers, manage products and recipients, review payments, inspect audit records, delete evidence, and extend or revoke grants |
| Payment Reviewer | See assigned records and the unclaimed queue, claim a record, then inspect its evidence and request information, reject, or approve |
| Content Manager | Manage learning content and set Premium classification before first publication |
| Support Agent | Read ticket messages and limited status summaries, send replies, and close tickets |

The PostgreSQL transaction locks the submission, validates permissions and receipt identity, creates one entitlement, marks approval, and appends decision and audit records. A failed write rolls back the transaction. A retried approval returns the committed result. Unique constraints cover verified references per recipient, the conservative receipt fingerprint, and fulfillment per submission.
