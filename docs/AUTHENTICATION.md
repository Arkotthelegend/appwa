# Firebase authentication and application authorization

## Subject notes

Both current admin roles can use **Content → Notes**. Admin reads require `question.read`. Writes require `question.read`, `question.create` and `question.publish` together. Published free subject notes and their pictures are publicly readable. Drafts require admin access. Keep private material out of this library. Grammar entitlements and question access are independent.

The web apps use the Firebase Authentication client SDK. Android issues Firebase Email/Password requests through Retrofit. On configured Android builds, Credential Manager opens the Google picker and Reed exchanges the resulting Google ID token for Firebase credentials through Identity Toolkit. Reed stores the Firebase refresh credential encrypted with Android Keystore. All three clients send the Firebase ID token as `Authorization: Bearer …` over HTTPS. [Android sign-in setup](FIREBASE_SETUP.md#android-google-sign-in)

NestJS uses the Firebase Admin SDK to verify the ID token signature, token type, project, audience, issuer and expiry. It checks allowed provider, tenant and token times on verified claims. The API then uses the existing Identity Toolkit account lookup to confirm the same UID and enforce disabled accounts and session revocation. The token verifier uses Google’s public signing certificates and the explicit project ID, so the current deployment does not need an Admin service account key for these operations. [Token verification](https://firebase.google.com/docs/auth/admin/verify-id-tokens) · [Session revocation](https://firebase.google.com/docs/auth/admin/manage-sessions)

`AppUser.firebaseProjectId` plus `AppUser.firebaseUid` is unique. The internal UUID remains the foreign-key target for progress, roles, payments, events and support. Public sign-up creates a learner with no staff privileges. The API uses the authenticated account from the guard for ownership and checks current PostgreSQL permissions for privileged routes. Firebase console project IAM controls Firebase project access. Reed’s staff roles are assigned in the CMS after [bootstrap](ADMIN_CMS.md#first-super-admin).

After a successful Firebase account lookup, the API saves the account's available name, email and latest authenticated calendar day for the CMS. Requests on the same Myanmar calendar day share one activity marker per account. `admin:read` grants access to aggregate counts. `admin.manage` grants access to the account directory with names and emails. The account data comes from the Firebase lookup for the authenticated UID. [Admin account API](API.md#admin-account-activity)

Staff accounts can hold any combination of specialist roles (`QUESTION_EDITOR`, `QUESTION_AUTHOR`, `NOTES_ADMIN`), and their permissions combine via union on each request. `SUPER_ADMIN` is exclusive and supersedes specialist roles because it already includes every permission; assigning `SUPER_ADMIN` removes specialist roles, and assigning a specialist role to a `SUPER_ADMIN` replaces `SUPER_ADMIN`. The API checks current PostgreSQL permissions on privileged routes and restricts `SUPER_ADMIN` changes to another `SUPER_ADMIN`. The `UserRole` join table stores `(userId, roleCode)` pairs against the same internal account UUID. [Staff roles](ADMIN_CMS.md#first-super-admin)

The provider allowlist includes `password` and `google.com`. Firebase controls whether a Google identity resolves to an existing Firebase UID. Reed resolves the account by project and UID. If Firebase reports a provider conflict, Android asks the learner to use the original sign-in method.

Earlier accounts without a Firebase mapping require an operator-verified reconciliation. Confirm the old internal account and new Firebase UID through trusted records, back up the database, and perform a reviewed transaction that attaches the UID to the existing row. Investigate a conflicting mapping before modifying any aliases or foreign keys. Do not infer identity from email or create duplicates to work around conflicts.

KPay reference submissions and history use the authenticated learner’s internal account. The existing payment permissions apply to both methods. Premium is granted only after approval by an assigned reviewer with `payment.approve`. [Reviewer permissions](PAYMENT_VERIFICATION.md#permissions)

The Firebase Web API key and project identifiers are client settings. Database logins, Supabase service keys and signing keys are confidential. Report verification or login failures using a request ID and error category.

## Membership and payment permissions

The API checks the authenticated learner’s chapter access when selecting questions and serving session content or downloads. Chapter 1 is available with Free access. Later chapters require an active full or applicable scoped grant. Only an active full-plan grant enables Everyday AI under the membership policy. A signed checkout quote and offline permit are bound to the authenticated account. Learners see the configured KPay receiving number in signed-in payment options and their own decisions in payment notices. The assigned reviewer uses the existing payment review permission to place an Android reference on hold. Approval still requires the separate approval permission and verified transfer details.

## Profile photo access

The profile photo route resolves its owner from the verified Firebase identity and mapped internal account UUID for every read, upload, removal and visibility change. The Android system picker grants access to the selected image. Full-size photos are available only to their owners. When the owner enables sharing for the current photo, authenticated leaderboard requests can receive its thumbnail in ranked rows. [API contract](API.md#profile-photos)

## Curriculum profile and Daily Exam access

When `CURRICULUM_REQUIRED=true`, the learner's persisted `(schoolGrade, subjectCombination)` on `AppUser` authorizes subject, topic, question, practice, timed exam, Daily Exam, and offline pack routes. The 30-second Firebase account-lookup cache used during exam bursts also covers `/v1/daily-exam/` endpoints. Internal scheduler ticks (`/v1/internal/daily-exam/tick`) authenticate separately with Bearer `DAILY_EXAM_SCHEDULER_SECRET`.
