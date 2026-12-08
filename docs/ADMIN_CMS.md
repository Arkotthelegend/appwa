# Admin CMS

## First Super Admin

Start the API and apply the database migrations as described in the [local setup](../README.md#local-setup). In the same Firebase project, create a separate user for the Super Admin. Register a Firebase Web app and copy its `projectId`, `apiKey`, and `appId` to the matching variables in `admin-web/.env` using `.env.example`. Use `http://localhost:3000` for `VITE_API_URL`.

From `admin-web/`, run `npm ci` and `npm run dev`. Open the [local admin](http://localhost:5173). In the browser's developer tools, open **Network**, then sign in with the intended account. Select the `/v1/me` request and copy the `id` from the response. This is the PostgreSQL account UUID. Use a database-operator shell from `backend/` to run:

```sh
npm run db:bootstrap -- APP_ACCOUNT_UUID --confirm-first-super-admin
```

This command works only when the database has no Superadmin. Public sign-up creates a learner account. After bootstrap, use **Accounts** (**အကောင့်များ**) to manage access for another account. Each account has at most one staff role. Both roles can grant or remove ordinary Admin access. Superadmins can also grant or remove Superadmin access. The API rechecks permissions on each privileged request and prevents self-service role changes.

| Role | Capabilities |
| --- | --- |
| Admin | Manage the catalog, questions, explanations, reports, competitions, non-payment support, FAQs, accounts, ordinary Admin access and the CMS audit log. |
| Superadmin | All Admin capabilities plus question self-approval, payments, products and recipients, Premium grants, payment evidence and audit, payment support tickets and Superadmin access changes. |

Existing Superadmins retain that role. Other existing staff roles consolidate into Admin. [Migration and rollout](DEPLOYMENT.md#two-admin-roles-and-account-directory)

## Overview and queue links

When a connection or Dashboard request takes longer, Reed shows its current loading state and rotates Admin tips. Use **Pause tips** to keep one on screen. If the request fails, use **Retry**.

Admin uses Reed’s gold accents, slate dark surfaces, and light palette. It follows the device appearance until you use the sun or moon in the header. The browser remembers your choice.

Use **မြန်မာ** or **English** in the language selector. In Myanmar, question history shows each revision as **မူ** followed by its number. Use **စစ်ဆေးရန် ပို့ရန်** to submit a draft for review and **ထုတ်ဝေရန်** to publish an approved revision.

**Work queues** (**လုပ်ဆောင်ရန်**) links to questions awaiting review, approved questions ready to publish, and your assigned explanation work and reports. The sidebar groups desks under **Content**, **Operations**, and **Administration** and shows the destinations available to your role. On a narrow screen, open the administration menu to see those groups.

The selector updates the sign-in screen and the labels, statuses, dates and buttons in the open workspace. Reed keeps the selection in this browser. You can switch languages while reviewing a payment or editing a competition draft and keep the current form values. User-entered questions, names, notes and FAQ content appear in their original language.

Copy the browser URL to reopen a desk later or share it with another authorized staff member. Question and report filters and their open records are included in the link, along with the support inbox view, filters and open ticket. Payment queue links include the status, product, page and open submission. The remaining payment filters stay local to the current queue session. An **Assigned to me** link uses the account of the person who opens it.

## Account activity and directory

On **Dashboard**, **Account activity** shows three counts. **Total accounts** includes all accounts registered with the Reed API. **Total administrators** counts each account with at least one staff role once. **Online today** counts each learner or staff account that made an authenticated request to Reed today, using Myanmar time. The count starts again at local midnight. Offline activity contributes when the app next connects and makes an authenticated request.

Both staff roles can use **View accounts** or **Accounts** in the sidebar. **All accounts** lists registered learners and staff with their display names, email addresses, registration dates and roles. Search by any part of a name or email. Choose **Administrators only** to narrow the list or **Load More** to continue through the results. Reed records accounts when they first connect to its API and shows the name and email supplied by Firebase when available. A Firebase-only account appears after it connects to Reed. **Manage role** opens the actions available for that account.

## Questions and approvals

1. Pick a subject and topic, question type and difficulty. Add the Myanmar Unicode stem and answer choices. True/false choices are **မှန်** and **မှား**. Multiple-answer questions require at least two correct options.
2. Add an explanation, optional tags, HTTPS references and diagrams. Markdown and KaTeX math can be previewed in the browser. Use `$x^2$` for inline math and `$$…$$` for display math. Provide a short alt description for each PNG, JPEG or WebP diagram.
3. Check for duplicate stems, preview, and save. A draft can omit the explanation. Submit requires one. The register supports search, filters and batch submission of up to 20 current drafts with version checks.
4. A reviewer can request changes with a note or approve. A regular Admin needs another reviewer for a revision they authored, edited, or explained. A Superadmin can approve their own submitted revision and choose **Approve and publish** (**အတည်ပြုပြီး ထုတ်ဝေရန်**) to complete both actions together. To correct a live question, open a new draft. The current publication stays available until the replacement goes live. Use the revision history to compare the snapshots.
5. Archive to remove the question from new practice. Existing attempts and reports keep their exact revision.

On narrow screens, use the **Question queues** dropdown to switch queues. Open **More filters** for subject, topic, type, difficulty, and tags. The queue can load while subject and topic choices are still being fetched.

### Bulk question actions

| Queue | Action | Result |
| --- | --- | --- |
| **Draft** | **Submit for Review** (**စစ်ဆေးရန် ပို့ရန်**) | Sends ready drafts to review |
| **In Review** | **Allow selected** (**ရွေးထားသည်များ အတည်ပြုရန်**) | Approves the selected revisions for publication |
| **In Review** | **Approve and publish selected** (**ရွေးထားသည်များ အတည်ပြုပြီး ထုတ်ဝေရန်**) | A Superadmin approves and publishes the selected revisions together |
| **Approved** | **Publish selected** (**ရွေးထားသည်များ ထုတ်ဝေရန်**) | Publishes the approved revisions to their respective question banks |

Select individual rows or use **Select** to fill the selection from loaded eligible rows. Each batch can contain up to 20 questions. Check the count and confirm before approving or publishing. These actions require the respective approval and publication permissions. One stale or blocked revision rolls back the whole batch. After a version conflict, use **Refresh questions**, review the updated rows, and select again. Each successful transition adds its own audit entry, including a self-approval marker when applicable.

## Import from GitHub

1. Open **Questions → Import from GitHub** (**မေးခွန်းများ → GitHub မှ တင်သွင်းရန်**). The repository field starts with [Arkotthelegend/reference](https://github.com/Arkotthelegend/reference). Keep it or enter another public GitHub repository URL, then choose **Find source files**. The screen shows the default branch and the commit it found.
2. Choose the source grade, subject, chapter and subsection. Review the selected files. Use **Unrecognized files and study content** to inspect irregular paths and add them to the selection. Use **Confirm an irregular file mapping** to enter a source chapter that discovery could not identify. Files directly under quizzes can include shared content. Confirm their proposed grade against the repository.
3. Select the destination subject and topic or review the suggested names. For the first pilot, choose Grade 11, Chemistry, Chapter 3, subsection 3.1. The default Reed destination is **Grade 11 Chemistry → Chapter 3.1**. Use a grade-specific topic. Both staff roles can select an existing destination or confirm creation of a new subject or topic.
4. Choose **Preview questions** and check the commit, file counts, sample questions, answers, and item details. A failed download or malformed file has its own error and blocks confirmation of that selection. Fix the file in GitHub or deselect it and preview again. Use **Download source report** to retain pinned paths and item numbers for deferred content.
5. If the preview calls for new catalog entries, check the creation approval. Choose **Import drafts**. Check the receipt for created question links and counts. **Recent imports** shows the 20 most recent receipts for your account.
6. Use **Open draft queue**. Add explanations to drafts that need them and submit at most 20 ready drafts at a time. A Superadmin can choose **Approve and publish** for their own submissions. A regular Admin sends their drafts to another reviewer. Standard imports publish to the Android subject and chapter selector. Opening **Import from GitHub** from the competition desk (`?desk=questions&import=github&ranked=true`) targets the protected ranked bank.

For the Chapter 3.1 pilot, expect 25 multiple-choice questions and 30 true/false questions eligible for drafts, plus 19 deferred fill-in-the-blank items on an empty catalog. Start with subsections 3.1 through 3.5 for this chapter. A whole-chapter preview checks for duplicates across previously mapped subsections. Formula, definition, grammar rewrite, notes and other unsupported formats remain in the report. Review conflicting answers in the existing Reed question and use a new revision to correct published content. [Rollout and recovery](DEPLOYMENT.md#github-question-import-rollout)

## Explanation work

Open a draft and assign its revision to a user with the explanation permission. In **ရှင်းလင်းချက်များ**, the assignee can see the question and answer key, save a new explanation snapshot, preview it, and submit. The API rejects stem, option and grading key fields on the assignment route. The assignee can see review notes, address change requests, and resubmit. An Admin or Superadmin may cancel work that has yet to be submitted or was returned for changes.

## Reports

The learner can report the displayed question from Android using a reason and optional detail. The admin inbox shows assignment and status filters. Open **More filters** for reason, priority, subject and dates. Open the exact reported revision or the working editor. To see all reports for a question, use its related reports action. A manager can assign an open report to someone with resolution permission and adjust priority. The reviewer can resolve, reject, or mark it as a duplicate of a primary report for the same question, with a reason. The learner sees the outcome and resolution text in **My reports** (**သင့်တိုင်ကြားချက်များ**).

## Competition management

The `ADMIN` and `SUPER_ADMIN` roles can manage seasons and events and create protected drafts. The Competition desk supports multiple same-day **Scheduled competition** drafts, an optional Myanmar **Last entry at** cutoff time (`entryCloses`), participant capacity up to 1,000, prompt search across existing ranked questions, direct JSON upload, and a shortcut to **Import from GitHub repository** in ranked mode (`?ranked=true`). Expand the Elo or audit section for calculations, the event checksum, and past actions. [Competition administration](COMPETITIONS.md#administration)

### Daily ranked competition maker

1. From **Dashboard** or **Competitions**, click **Create daily ranked competition**. Enter a title, Myanmar date and opening time, duration per competitor, and maximum participants. The maker picks the Elo season covering the date. Create a season if needed. Expand **Scoring and entry rules** to change the defaults.
2. Choose a **Subject** and optionally a **Chapter or article** to filter ranked questions. Use **Add subject** or **Add chapter or article** to create a catalog entry if you have catalog write permission. Chapters and articles use the same topic catalog.
3. Use **Import from GitHub repository** to find files in a public repository, select a source chapter, and preview questions. Check one question, check several, or use **Select up to 250**. **Import drafts** saves the selected items to the displayed subject and chapter. **Back to competition** returns to the schedule you entered. For a local file, select a chapter or article and use **Upload JSON file**. [JSON formats and limits](COMPETITIONS.md#import-questions-from-github-or-json)
4. Submit the question drafts. If you are a Superadmin, choose **Approve and publish** for your own submitted questions. If you are an Admin, ask a separate reviewer to approve them and publish the approved questions. Return to the maker, use **Refresh ranked questions**, select and arrange the published questions, then choose **Save draft**. Use **Publish** when the saved event is ready.

## Support Desk

Open **Ticket inbox** to triage learner requests. Filter by ticket status and assignment, including **Assigned to me** and **Unassigned**. Each row shows the request preview, status, date and assignment. Open a row to read the complete request, see the learner context and review or send the staff reply. Payment-review (`REVIEW`) and Premium-access (`ACCESS`) tickets and learner payment context are restricted to Superadmin, while Admin handles non-payment tickets. Changing a filter replaces the results and announces loading and the displayed ticket count.

Use **Knowledge base** to manage published guidance and **AI settings** to inspect usage or change routing. [Customer support guidance](CUSTOMER_SUPPORT_AI.md)

## Premium packages

Open **Payments → Packages and recipients → New package**. Use a 7-, 30-, or 90-day template, choose **No expiry**, or enter a custom duration. **Use as template** copies an existing package into a hidden draft with a blank code. Set the price, access scope, and Myanmar and English descriptions.

Add an optional PNG, JPEG, or WebP cover up to 1 MiB. Use the learner preview to check the cover, price and terms. Select **Show to learners** to publish the package when saving. Android lists active full Premium packages. Subject and question-pack offers remain available on the payment site.

## Android KPay reference review

Open **Payments → Submission method → KPay reference from Android**. Claim the submission and verify its reference from the receiving account before approving the Premium grant. Rejected references can carry feedback that the learner can read in Android. [Reviewer guide](PAYMENT_VERIFICATION.md)

## Android KPay review


Open **Payments → Reviews**. Use **Status**, **Search**, and **Submission method** to find a payment. Expand **More filters** for account, reviewer, amount, reference, or date filters.

Open an Android KPay submission to see its expected amount, reference, and recipient. **Take ownership** appears when the payment is unassigned and you can review it. An explanation appears for your own submission or one assigned to someone else. A Superadmin can assign a different reviewer under **Submission details**. Expand **Review history** for prior decisions.

Compare the reference, amount and recipient with the receiving account’s official KPay history. If the transfer cannot be matched, choose **Put payment on hold**. When the transfer is verified, use **Verify transfer and grant Premium**. [Reviewer guide](PAYMENT_VERIFICATION.md)

## Curriculum mapping and filters

- **Catalog (`Catalog.tsx`):** Create and edit subjects with `schoolGrade` (`G10`, `G11`, `G12`), `curriculumSubject`, and derived `applicability` (`COMMON`, `BIO_ONLY`, `ECO_ONLY`). A grade-by-subject slot summary (`GET /v1/admin/catalog/summary`) highlights unmapped subjects and missing grade slots.
- **Question Register (`QuestionRegister.tsx`) & GitHub Import (`GitHubQuestionImport.tsx`):** Filter the question register by Grade, Combination, and Bank (`public` vs `ranked`), and optionally tag newly created subjects during GitHub import confirmation.

## Daily Exam automation

Open **Daily Exam** in the Competition workspace (`DailyExamAutomation.tsx`) to:

- Update the global Daily Exam schedule configuration (enabled switch, Myanmar `startTime`, `entryWindowMinutes`, `examDurationSeconds`, `questionsPerSubject`, scoring/Elo weights) with optimistic `version` locking and confirmation notes recorded in `AdminAuditLog`.
- Inspect per-grade/subject ranked MCQ readiness (`GET /v1/admin/daily-exam/readiness`), preview upcoming papers, view `SCHEDULED` / `UNAVAILABLE` / `CANCELLED` / `FINAL` occurrences, inspect participant results, retry `UNAVAILABLE` grade generation, cancel problematic occurrences, invalidate entries, view `DailyExamSchedulerRun` history, or trigger an immediate scheduler tick.

