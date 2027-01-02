# Admin CMS

## Direct APK app updates & App settings

Open **Administration → App settings → App updates** (`?desk=app-settings&view=release`, or legacy `?desk=app-release`, Superadmin only) to publish or pause in-app OTA APK releases for direct-distribution Android builds (`org.reedlearning.app`). **App text (Advanced)** (`?desk=app-settings&view=text`, or legacy `?desk=app-text`, requires `admin.manage`) shares the same desk behind a caution banner so non-technical admins do not accidentally edit raw Android string keys.

1. Enter the new release's `versionCode` (higher than the previously distributed APK), `versionName` (e.g. `1.0.1`), and `minVersionCode` (devices below this code see a mandatory, non-dismissible update prompt).
2. Paste the direct HTTPS URL to the signed APK (e.g. GitHub Releases, Cloudflare R2, or static hosting) and its 64-character hexadecimal **SHA-256** checksum.
3. Add short English and Myanmar release notes, then click **Publish update**.
4. Copy the permanent landing-page link (`/v1/app-release/download`) or metadata JSON (`/v1/app-release`) for your website download button. Use **Pause / clear release** to stop update prompts without redeploying.
5. Before building a new direct-distribution APK, click **Download** on **Bundled Free Chapter 1 snapshot** (`GET /v1/admin/app-release/chapter1-bundle`) and place the downloaded file at `android-app/app/src/main/assets/chapter1_bundle.json` (or run `node scripts/export-chapter1-bundle.mjs` with `REED_ADMIN_TOKEN`).

## Learner notices

Open **Operations → Notices** (`?desk=announcements`, requires `admin.manage`) to publish, edit, hide, or delete bilingual **Update** and **Announcement** notices. Published notices appear in the Android app's **Notifications → Updates & Account** tab and increment learners' header bell unread count. Resolving a question report, reviewing an Android payment reference, or replying to a support ticket automatically notifies the affected learner without extra steps.

The Admin header also includes a live **Notifications bell** (`AdminNotificationCenter`) polling `/v1/admin/dashboard` every 60 seconds while the tab is visible, displaying urgent counts across open support tickets, open question reports, pending payments, and Daily Exam alerts, optional browser desktop alerts, arrival toasts, and live numeric pills in the sidebar navigation. **Overview** surfaces clickable KPI summary cards at the top with a manual **Refresh** button and a clickable **Total open reports** row (the orphaned Explanation Assignments row is no longer shown there; `?desk=explanations` remains reachable by URL if needed). **Support & Reports** keeps both the **Support inbox** and **Question reports** tabs mounted once visited, lifts staff/assignee lookups to the inbox level, skips catalog fetches on the Support inbox tab, and provides quick status/assignment chips, instant client-side search, split-pane triage with Previous/Next steppers, reporter identity (`report.user`) and KaTeX-rendered question prompts on reports, and bilingual quick reply/resolution template chips. **Knowledge base (FAQs)** filters the active 3-state workflow (`DRAFT`, `PUBLISHED`, `ARCHIVED`), renders the editor above the list with auto-focus and unsaved-changes warnings, and **AI settings** auto-loads provider status and usage stats on tab open.

## Payments, recipients, and access grants

In **Operations → Payments** (`?desk=payments`), reviewers with `payment.assign` and `payment.review` can open a submission and choose **Approve**, **Put on hold**, or **Reject** directly in one flow (automatically claiming ownership via `PATCH /v1/admin/payments/:id/assign` before recording the decision, while keeping an optional **Take ownership** button). Primary queue filters focus on **Status** and **Search**; the legacy **Submission method** (`ANDROID_REFERENCE` / `SCREENSHOT`) filter sits under **More filters**, screenshot buttons appear only when evidence exists, and screenshot purging is labeled **Legacy screenshot cleanup**. **Packages and recipients** defaults new packages to full Premium (`ALL`, showing the scope selector only when editing legacy `SUBJECT`/`PACK` rows) and adds **Activate / Deactivate** buttons (`PATCH /v1/admin/payment-recipients/:id`) on each saved KPay/Wave recipient. **Access grants** searches by learner name, email, or UUID (`q` parameter on `GET /v1/admin/entitlements`).

## Admin UI consistency, dialogs, and Daily Exam tabs

Destructive and reason-entry confirmations across **Payments**, **Competitions / Daily Exam Automation**, **Grammar notes**, **App updates**, and **Notices** use the shared accessible modal dialog (`AdminDialog.tsx`) instead of native `window.confirm` / `window.prompt`. **Competitions** (`?desk=competitions`) now provides three tabs: **Daily Exam Automation** (`Schedule & Readiness` with **Auto** even split or **Custom per subject** question allocation including `0` to skip a subject, `Occurrences & Results`, `Automation Logs`), **Custom Competitions** (Superadmin-only creation/editing/deletion of custom essay/letter/drawing competitions with single-day or date-range schedules and client-compressed optional WebP poster preview), and **Answer Sheets** (`?desk=competitions&view=submissions`, Superadmin-only inspection tab with summary counts, competition/status/rewarded/search filters, participant details, typed answer viewer, authenticated lazy-loaded photo gallery with zoom/rotate lightbox, `SUBMITTED`/`REVIEWED` status plus internal notes, and **Award Prize & Achievement** controls to grant/update/revoke **First**, **Second**, **Third**, or **Special** rewards with custom achievement labels and optional popup messages). The legacy **Special Events** UI has been removed. **Grammar notes** uses a responsive split-pane workspace (`.notes-columns`) matching **Notes**, with unsaved-changes discard dialogs and 20-item sentence pagination. **Questions** removes the duplicate header **GitHub Import** button (keeping the top desk tab) and uses semantic gold primary actions with complete dark-mode token mappings in `styles.css`.

## Subject notes

Open **Content → Notes** (မှတ်စုများ, `?desk=notes`). The editor starts with 58 Myanmar topics and 140 Physics, Chemistry, Economics and English topics. Use **Grammar notes** for the separate Grammar library and its Premium self-checks. Question type filters apply to the question bank.

**မြန်မာခက်ဆစ် ပြင်ရန်** မှတ်စုများ → မြန်မာစာကို ရွေးပြီး အတန်း၊ ကဗျာ၊ စကားပြေ၊ ပြဇာတ် သို့မဟုတ် အလင်္ကာအလိုက် အခန်းရှာပါ။ အခြေအနေခလုတ်များဖြင့် ထုတ်ပြန်ပြီး၊ မူကြမ်း၊ သိမ်းထားသည်ကို စစ်ထုတ်နိုင်ပါသည်။ အခန်းထဲက စကားလုံးနဲ့ အဓိပ္ပာယ်ကို ပြင်ပါ။ ပုံကို ဆွဲချထည့်နိုင်ပြီး ပုံရှင်းလင်းချက်ပါ ရေးပါ။ မူကြမ်းသိမ်းပြီး (`Ctrl+S` / `Cmd+S`) သင်ယူသူ မြင်ကွင်း (ဖုန်းအကျယ် သို့မဟုတ် အပြည့်) ဖြင့် ကြိုကြည့်ပါ။ သင်ယူသူများ မြင်စေလိုတဲ့အခါ ထုတ်ပြန်ပါ။

1. Use the subject pills across the top to see topic counts and switch subjects (an amber dot highlights subjects with drafts). Deep links preserve `?desk=notes&subject=...&topic=...`. Narrow the topic catalog by search text, **Grade**, **Section** (when the subject has multiple sections), and status pills (**All**, **Published**, **Draft**, **Archived**), or use the refresh button to reload the list.
2. Select a topic or choose **New note**. Enter the title, grade and section. A summary strip displays reading line, image, and card counts, plus text size when approaching the 256 KiB limit. Below the metadata sits the **Full Block Editor** (`NoteBlockEditor.tsx`) combining **Text** and **Image** blocks in one visual stream (no manual `[image:N]` markers needed). Use the between-block **`+ Text`** / **`+ Image`** buttons to insert blocks anywhere, click **Insert image** inside a text block (or **Ctrl+V paste / drag-drop** a photo directly onto a text block) to split at your cursor, and reorder blocks via drag-and-drop or **↑** / **↓**. Text blocks and image captions containing LaTeX render a live KaTeX formula preview underneath. Removing an image between two text blocks automatically merges the prose back together.
3. Attach up to **6** static PNG, JPEG, or WebP images per topic (at most 1 MiB and 8 megapixels each) directly as visual Image blocks with **Replace** and required caption fields. Blocks positioned above the first text block are stored cleanly as top-of-note images; blocks after text serialize transparently as standalone `[image:N]` lines so Android requires zero app updates. Reed resizes to fit 1280 pixels and stores WebP up to 256 KiB per picture. Use a smaller file if processing fails.
4. Edit cards with contextual labels (Vocabulary, Definitions, Formulas, Figures of speech, or Q&A). Search inside long topics, choose 10, 20, or 50 cards per page, navigate with numbered pagination, and use the card action buttons to move cards up/down, insert a card below, or remove a card. Cards containing LaTeX (`$...$`, `\(...\)`, or `\[...\]`) display a live rendered math preview underneath. An incomplete-card badge jumps directly to the first missing prompt or answer.
5. Use the sticky action bar to switch between **Edit** and **Preview**. **Preview** matches the Android learner reader with **Full width** and **Phone width** toggles, dialogue bubbles, framed images, card search, and tap-to-reveal answers (**Show all answers** / **Hide all answers**).
6. **Save draft** (or `Ctrl+S` / `Cmd+S`) keeps the current learner version visible. **Discard** reverts unsaved changes to the last saved version. **Publish** opens a confirmation dialog and makes the note live after sync. **Archive topic** hides it after sync; select the archived topic and choose **Restore & publish** to restore it. If another editor saves a newer version first, use **Reload latest** in the conflict banner (copy unsaved work first). On phones and narrow screens (`<= 1050px`), selecting a topic opens the full-width editor with a **Back to {subject}** button to return to the catalog list.

The initial catalogue comes from the Android assets `myanmar_notes.json` and `subject_notes.json`. Admin edits live in PostgreSQL. [Release instructions](DEPLOYMENT.md#subject-notes)

### Custom note subjects

Users with `note.manage` (`NOTES_ADMIN` and `SUPER_ADMIN`) can click **Add subject** (`ဘာသာရပ်အသစ်`) next to **New note** to create grade-scoped (`G10`, `G11`, `G12`) custom note subjects (for example Biology, History, or Geography) with 1–12 bilingual sections (such as Definitions, Formulas, Summaries, or Diagrams).

- Custom subjects appear as top subject pills after the 5 built-in subjects (`Myanmar`, `Physics`, `Chemistry`, `Economics`, `English`) and support URL deep links (`?desk=notes&subject=<key>&topic=<id>&grade=G10`).
- Click the settings icon beside the refresh button on a selected custom subject to edit its English/Myanmar title, optional subtitle, status (**Published**, **Draft**, **Archived**), sort order, or sections. Sections that still contain notes cannot be removed until those notes are moved or removed. Empty custom subjects can be deleted; subjects with notes should be set to **Archived** to hide them from learners.
- **Custom sections on built-in subjects & visual block placement:** On any subject (including **English**, **Myanmar**, **Physics**, **Chemistry**, and **Economics**), click **+ New section** next to the **Section** dropdown in the note editor to create custom sections such as **Poems**, **Essays**, or **Letters** (or click the settings icon in the sidebar header to rename, reorder, or remove unused custom sections). Each topic supports up to **6** images (`PNG`/`JPEG`/`WebP`, max `1 MiB` each) edited directly inside the **Full Block Editor** (backwards-compatible with `[image:N]` wire serialization for Android and `NotesPreview`).
- **Formula rendering parity:** Admin previews across **Question Editor** (prompts, MCQ choices, Fill-in-the-Blank answers, and explanations), **Revision History**, **GitHub Question Import**, **Workflow Panels**, and **Study Notes** share `MarkdownBody.tsx` + `formulaText.ts`, matching Android KaTeX support for `$...$`, `$$...$$`, `\(...\)`, `\[...\]`, Chemistry (`mhchem` `\ce{...}` / `\pu{...}`), legacy Physics `\vec{...}` / `\Delta ...` and `<div class="math-line">` / `<br>` tags, and `____` fill-blanks inside formulas (`maxExpand: 500`, `strict: 'ignore'`, `throwOnError: false`).

## Android app text

Open **Administration → App settings → App text (Advanced)** (`?desk=app-settings&view=text` or legacy `?desk=app-text`) with `admin.manage` (Superadmin only). Changes affect learners on all compatible builds using a single unified text per key (English, Myanmar, or mixed/hybrid wording). Never enter secrets or personal details.

1. Search by key, current text, or default English/Myanmar wording. The five bottom tabs appear first. Filter by **Bottom tabs**, **Customized** text, or key prefix.
2. Edit the single text box for each key in English, Myanmar, or a mix. Preserve format markers such as `%1$s`, `%1$d`, and `%%`. Keep tab labels short. Use **Use မြန်မာ** to copy the built-in Myanmar wording or **Default (EN)** to revert to the built-in English default (removing the override).
3. **Save draft** shares a working version with other admins. **Preview** compares the entire working version with the published text, including other saved edits. **Publish** confirms and releases all changes together (mirrored to both `en` and `my` slots so older APKs also show the unified wording). To cancel pending edits, restore the published version and save it as a draft.
4. **Restore version** loads a snapshot from the most recent 30 saves for review. Publish it to roll back. If another admin has saved, reload and reapply your changes. Export local edits first if needed.
5. **Excel ↓** exports the current working copy with columns `Key`, `Text`, `English default`, `မြန်မာ မူလ`, and `Version`. Edit the `Text` column, keeping the headers, keys, reference defaults, and version intact. Upload the `.xlsx` with the Excel upload button to preview before publishing. Use a fresh export after each save.

**အက်ပ်စာသားများ** မှာ key သို့မဟုတ် စာသားကို ရှာပြီး အကွက်တစ်ခုတည်းမှာ English၊ မြန်မာ သို့မဟုတ် ရောစပ်စာသားအဖြစ် ပြင်နိုင်ပါတယ်။ **မြန်မာ မူလ** နဲ့ **English မူလ** ခလုတ်တွေနဲ့ တစ်ချက်နှိပ်ရုံနဲ့ မူလစာကို ကူးထည့်နိုင်ပါတယ်။ **မူကြမ်းသိမ်းရန်** ကို နှိပ်ရင် သင်ယူသူတွေ မမြင်ရသေးပါ။ **ကြိုကြည့်ရန် → ထုတ်ပြန်ရန်** နှိပ်ပြီး အတည်ပြုမှ ဖုန်းတွေမှာ အင်တာနက်ရှိချိန် ပြောင်းသွားပါမယ်။

The catalogue covers 802 referenced Android string keys. Plural resources, launcher labels, hardcoded text, questions, lesson content, admin web copy and server replies have separate sources. Check English and Myanmar Help entries and FAQs after renaming navigation. [Rollout](DEPLOYMENT.md#android-app-text)

For Android submissions, check the provider shown beside the recipient. Match the transfer against that KPay or Wave account. Portal screenshots use KPay. [Recipient setup](PAYMENT_SYSTEM.md#android-reference-submissions)

## First Super Admin

Start the API and apply the database migrations as described in the [local setup](../README.md#local-setup). In the same Firebase project, create a separate user for the Super Admin. Register a Firebase Web app and copy its `projectId`, `apiKey`, and `appId` to the matching variables in `admin-web/.env` using `.env.example`. Use `http://localhost:3000` for `VITE_API_URL`.

From `admin-web/`, run `npm ci` and `npm run dev`. Open the [local admin](http://localhost:5173). In the browser's developer tools, open **Network**, then sign in with the intended account. The sign-in page supports both Email/Password and **Continue with Google** (account picker shown), and automatically signs out and blocks any account that does not hold an assigned admin role (`admin:read`). Select the `/v1/me` request and copy the `id` from the response. This is the PostgreSQL account UUID. Use a database-operator shell from `backend/` to run:

```sh
npm run db:bootstrap -- APP_ACCOUNT_UUID --confirm-first-super-admin
```

This command works only when the database has no Superadmin. Public sign-up creates a learner account. After bootstrap, use **Accounts** (**အကောင့်များ**) as a Superadmin to manage access for another account. A staff account can hold **1 to 3 specialist roles** (`QUESTION_EDITOR`, `QUESTION_AUTHOR`, `NOTES_ADMIN`) simultaneously—combining their permissions via union—or hold **Superadmin** (`SUPER_ADMIN`) exclusively (selecting `SUPER_ADMIN` automatically clears specialist roles because it already grants every permission). Superadmins can change or revoke roles at any time using checkboxes and **Save roles** (`PUT /v1/admin/users/:id/roles`). The API rechecks permissions on each privileged request and prevents self-service role changes.

| Role | Myanmar label | Capabilities |
| --- | --- | --- |
| **Superadmin** (`SUPER_ADMIN`) | အထက်အဆင့် စီမံသူ | Full access to every desk on the admin dashboard, including catalog editing, competitions/Daily Exam, payments/sales/Premium grants, support inbox/FAQs/AI, notices, app text/updates, accounts/role management, and audit logs. |
| **Question Editor** (`QUESTION_EDITOR`) | မေးခွန်းပြုပြင်သူ | View, fix, update, repair, self-approve, publish, and archive existing public and ranked questions; manage explanations; triage and resolve learner **Question reports**. Cannot create new questions, edit the catalog, manage notes, or access operations/admin desks. |
| **Question Author** (`QUESTION_AUTHOR`) | မေးခွန်းထည့်သူ | Create new public questions manually or via **GitHub Import** (into existing subjects/topics), edit and self-publish their own questions (single or batch). Cannot edit, approve, publish, or archive other staff members' questions, access the ranked bank, manage notes, or access reports/operations/admin desks. |
| **Notes Admin** (`NOTES_ADMIN`) | မှတ်စုစီမံသူ | Manage **Subject notes** (မှတ်စုများ) and **Grammar notes** (သဒ္ဒါ မှတ်စုများ), including drafting, editing, publishing, archiving, deleting, and bulk sentence import. Cannot access questions, reports, or operations/admin desks. |

Existing non-Superadmin staff assignments migrated to **Question Editor** (`QUESTION_EDITOR`) in `20261230000000_specialist_admin_roles`. Migration `20270102010000_multi_admin_roles` removes the single-role unique index so Superadmins can combine **Question Editor**, **Question Author**, and **Notes Admin** on one account, or switch an account to **Superadmin** exclusively, from **Accounts**. [Migration and rollout](DEPLOYMENT.md#specialist-admin-roles)

## Overview and queue links

When a connection or Dashboard request takes longer, Reed shows its current loading state and rotates Admin tips. Use **Pause tips** to keep one on screen. If the request fails, use **Retry**.

Admin uses Reed’s gold accents, slate dark surfaces, and light palette. It follows the device appearance until you use the sun or moon in the header. The browser remembers your choice.

Use **မြန်မာ** or **English** in the language selector. In Myanmar, question history shows each revision as **မူ** followed by its number. Use **စစ်ဆေးရန် ပို့ရန်** to submit a draft for review and **ထုတ်ဝေရန်** to publish an approved revision.

**Work queues** (**လုပ်ဆောင်ရန်**) links to pending payment reviews (Superadmin), open support tickets, unavailable Daily Exam grade alerts, questions awaiting review, approved questions ready to publish, and your assigned reports. The sidebar organizes the CMS into six focused workspaces (**Dashboard**, **Questions**, **Competitions**, **Payments**, **Support & Reports**, and **Accounts & Audit**) and shows the destinations available to your role. On a narrow screen, open the administration menu to see those groups.

The selector updates the sign-in screen and the labels, statuses, dates and buttons in the open workspace. Reed keeps the selection in this browser. You can switch languages while reviewing a payment or editing a competition draft and keep the current form values. User-entered questions, names, notes and FAQ content appear in their original language.

Copy the browser URL to reopen a desk later or share it with another authorized staff member. Question and report filters and their open records are included in the link, along with the support inbox view, filters and open ticket. Payment queue links include the status, product, page and open submission. The remaining payment filters stay local to the current queue session. An **Assigned to me** link uses the account of the person who opens it.

## Account activity and directory

On **Dashboard**, **Account activity** shows three counts. **Total accounts** includes all accounts registered with the Reed API. **Total administrators** counts each account with at least one staff role once. **Online today** counts each learner or staff account that made an authenticated request to Reed today, using Myanmar time. The count starts again at local midnight. Offline activity contributes when the app next connects and makes an authenticated request.

Superadmins can use **View accounts** or **Accounts & Audit** in the sidebar. **All accounts** lists registered learners and staff inside a unified ledger with monogram avatars, display names (falling back to the email local-part labeled **from email** when no display name is set), `@username` handles and email addresses, curriculum grade/combination badges, registration dates, Yangon-safe last-active status (**Active today** when active on the current Myanmar day), copyable account IDs, and all assigned role badges. Search by name, email, or account UUID. Choose **Staff only** to narrow the list, switch page size (`10` / `20` / `50` per page), see total matching counts, jump directly to any page number, or step through pages (`First` / `Previous` / `Next` / `Last`, synced with the URL). Reed records accounts when they first connect to its API and shows the name and email supplied by Firebase when available. A Firebase-only account appears after it connects to Reed. **Manage roles** opens an inline checkbox drawer to combine 1–3 specialist roles (`Question Editor`, `Question Author`, `Notes Admin`), switch to exclusive `Superadmin`, or remove all roles with confirmation dialogs (`AdminDialog`). **Audit** jumps directly to that account's audit trail, and Superadmins can open **Premium** directly on any row to inspect, extend, or revoke entitlements. The **Audit Log** tab filters across all administrative categories (including **App text**, **App updates**, **Subject notes**, **Explanations**, **Images & assets**, **Competition seasons**, **Daily Exam scheduler**, and **Support AI**), searches actions, entity IDs, actor names/emails, and actor UUIDs, shows human-readable bilingual action labels (`admin.role.grant`, `admin.role.update`, `admin.role.revoke`) with semantic status dots, resolves target user names/emails on account-role changes (clickable to jump to **Accounts**), displays structured detail chips from audit payloads (including joined role arrays), and uses the same numbered pagination bar (`10` / `20` / `50` per page, jump-to-page, and URL state).

## Questions and approvals

1. Pick a subject and topic, question type (**Multiple Choice (MCQ)**, **Fill in the Blank**, **True / False**, or **Multi-Select (2+)**), and optional **Subsection** (with autocomplete suggestions from the chapter). Add the Myanmar Unicode stem and answer choices. True/false choices are **မှန်** and **မှား**. Multiple-answer questions require at least two correct options. **Fill in the Blank (`ကွက်လပ်ဖြည့်`)** uses a single **Correct answer text** input (stored compatibly as `SINGLE_CHOICE` with the `fill-blank` tag and a placeholder distractor).
2. Expand **Optional details** for **Difficulty** (defaults to `MEDIUM`), extra **Tags**, **Change summary**, or HTTPS **References**, or attach diagrams as needed. Internal `fill-blank` and `subsection:*` tags are managed by their dedicated fields and hidden from raw tags. Preview Markdown and KaTeX math in the browser. Use `$x^2$` for inline math and `$$…$$` for display math. Android also recognizes `\(…\)` and `\[…\]` and supports chemistry such as `$\ce{2H2 + O2 -> 2H2O}$` offline. Keep delimiters in the published text. Repeated underscores inside formulas display as a blank. Provide a short alt description for each PNG, JPEG or WebP diagram.
3. Check for duplicate stems, preview, and save. Review submission and publication work with or without an explanation. You can assign a draft to an explanation writer when needed. The register supports instant text search, a hierarchical drill-down browser, and batch submission of up to 200 current drafts with version checks.
4. A reviewer can request changes with a note or approve and publish in one step (**Approve and publish** / **အတည်ပြုပြီး ထုတ်ဝေရန်**). **Superadmin** and **Question Editor** (`question.self_approve`) can approve and publish any revision, including their own edits. **Question Author** (`question.publish_own`) can save, approve, and publish their own created public questions directly without waiting for another reviewer, but cannot edit, approve, or publish other users' questions. To correct a live or archived question, click **Edit question (new draft)** at the top of the editor. The current publication stays available until the replacement goes live. Use the revision history to compare the snapshots.
5. Archive to remove the question from new practice. Existing attempts and reports keep their exact revision.

Use the **Hierarchical Browser** directly below Search to narrow questions in one click: **Subject → Grade → Chapter → Type → Subsection**. Live counts reflect non-archived head revisions visible to your role, and clicking **+ New Question** pre-fills the currently selected chapter, question type, and subsection. On narrow screens, use the **Question queues** dropdown to switch status queues. Unused **Difficulty**, **Tag**, **Combination**, and **Question Bank** dropdowns are removed from the default register (links carrying `?bank=RANKED` show a dismissible **Ranked bank** chip).

### Bulk question actions

| Queue | Action | Result |
| --- | --- | --- |
| **Draft** | **Submit for Review** (**စစ်ဆေးရန် ပို့ရန်**) | Sends ready drafts to review |
| **In Review** | **Allow selected** (**ရွေးထားသည်များ အတည်ပြုရန်**) | Approves the selected revisions for publication |
| **In Review** | **Approve and publish selected** (**ရွေးထားသည်များ အတည်ပြုပြီး ထုတ်ဝေရန်**) | Approves and publishes the selected revisions together (`SUPER_ADMIN` / `QUESTION_EDITOR` for any eligible revision, `QUESTION_AUTHOR` for their own public questions) |
| **Approved** | **Publish selected** (**ရွေးထားသည်များ ထုတ်ဝေရန်**) | Publishes the approved revisions to their respective question banks |

Select individual rows or use **Select** to fill the selection from loaded eligible rows. Each batch can contain up to 200 questions. Check the count and confirm before approving or publishing. These actions require the respective approval and publication permissions. One stale or blocked revision rolls back the whole batch. After a version conflict, use **Refresh questions**, review the updated rows, and select again. Each successful transition adds its own audit entry, including a self-approval marker when applicable.

### Bulk Add (Hybrid)

Staff with `question.create` can open **Questions → Bulk Add** (**မေးခွန်းများ → အများကြီးထည့်ရန်**, `?desk=questions&view=bulk`, or the **Bulk Add** button next to **+ New Question** in the register) to create up to **100** questions at once without preparing GitHub JSON files:

1. **Destination & defaults bar** — Pick the **Subject & Chapter** and default **Question type** using segmented pills (MCQ, Fill in the Blank, True/False, or Multi-Select). Click **More options** to set optional **Subsection**, **Difficulty**, **Common tags**, or the protected **Ranked Competition bank** (MCQ-only); active choices appear as summary chips when collapsed.
2. **Quick Paste (auto-parse or file import)** — Paste plain text or drag-and-drop / import a `.txt` or `.md` file (up to 512 KiB) using English or Myanmar numbering (`1.`, `၁။`, `Q1:`), choices (`A)`, `B)`, `က)`, `ခ)`, `*B)`, `- [x]`), `Answer:`/`အဖြေ:`, `Explanation:`/`ရှင်းလင်းချက်:`, optional metadata lines (`Difficulty:`, `Subsection:`, `Tags:`), or compact `prompt :: answer` / tab-separated lines for Fill-in-the-Blank and True/False. Expand **Format examples** for quick templates. Inline `\(...\)` and `\[...\]` LaTeX delimiters are normalized automatically to `$...$` and `$$...$$`. Choose **Create N cards →** (or **Add N cards** / **Replace all** when cards already exist), or click **Or type cards directly →** to start with blank cards. Incomplete blocks are kept as cards with warning badges instead of being silently dropped.
3. **Editable multi-card list** — Filter cards with **All**, **Needs fix**, and **Duplicates** pills, click large **A–H** letter badges to mark correct choices (pressing `Enter` in the last choice or `Ctrl+Enter`/`Cmd+Enter` anywhere adds the next card), and open compact inline **+ Explanation** (auto-opened when populated), **+ Images**, and **+ Settings** drawers per card. Untouched blank starter cards stay calm (`Blank`) rather than showing red errors before editing or saving. Reorder, duplicate, delete, or toggle live KaTeX **Preview** on any card.
4. **Automatic duplicate check & save** — Parsing text automatically runs `POST /v1/admin/questions/bulk-duplicate-check` against non-archived questions in the chosen chapter (keying `FILL_BLANK` separately from `SINGLE_CHOICE`); use **Check Duplicates** anytime after manual edits. Keep **Skip duplicates** checked to omit matches on save, then choose **Save Draft (N)**, **Submit for Review (N)** (when permitted to edit), or **Publish All (N)** (with confirmation dialog when permitted to self-approve and publish). The completion receipt lists created and skipped items with direct links to open or view the queue.

## Practice classification

Use the same chapter topic for its subsections. Enter the subsection label (for example `1.2` or `ကဗျာ`) in the dedicated **Subsection** field of the question editor; Reed stores it as `subsection:<value>` so it is available under both the section and the whole chapter. The importer includes the mapped subsection on new drafts when the complete tag fits the 45-character limit. Check longer labels manually. Existing revisions are unchanged.

For Grade 12 past papers, use a separate topic such as **Past Questions — Chapter 1** and the exact tag `past-question`. Preserve the chapter number for access control. The tag separates published past questions from current practice. A title alone does not classify new questions.

## Import from GitHub

1. Open **Questions → Import from GitHub** (**မေးခွန်းများ → GitHub မှ တင်သွင်းရန်**). The repository field starts with [Arkotthelegend/reference](https://github.com/Arkotthelegend/reference). Keep it or enter another public GitHub repository URL, then choose **Find source files**. The screen shows the default branch and the commit it found.
2. Choose the source grade, subject, chapter and subsection. Review the selected files. Use **Unrecognized files and study content** to inspect irregular paths and add them to the selection. Use **Confirm an irregular file mapping** to enter a source chapter that discovery could not identify. Files directly under quizzes can include shared content. Confirm their proposed grade against the repository.
3. Select the destination subject and topic or review the suggested names. For the first pilot, choose Grade 11, Chemistry, Chapter 3, subsection 3.1. The default Reed destination is **Grade 11 Chemistry → Chapter 3.1**. Use a grade-specific topic. Both staff roles can select an existing destination or confirm creation of a new subject or topic.
4. Choose **Preview questions** and check the commit, file counts, sample questions, answers, and item details. A failed download or malformed file has its own error and blocks confirmation of that selection. Fix the file in GitHub or deselect it and preview again. Use **Download source report** to retain pinned paths and item numbers for deferred content.
5. If the preview calls for new catalog entries, check the creation approval. Choose **Import drafts**. Check the receipt for created question links and counts. **Recent imports** shows the 20 most recent receipts for your account.
6. GitHub imports omit source explanations (`e`), normalize `\(...\)` / `\[...\]` math delimiters to `$...$` / `$$...$$`, and preserve full source file URLs as references. Fill-in-the-blank (`fill_blank`, including `_blank.json`, `_initial.json`, and `_initial_letter.json` files) is now imported as `SINGLE_CHOICE` tagged `fill-blank` (preserving any `subsection:...` tag) for typed learner practice. Use **Open draft queue** to submit ready drafts (with or without explanations; up to 200 per batch in the register). A Superadmin can choose **Approve and publish** for their own submissions. A regular Admin sends their drafts to another reviewer. Standard imports publish to the Android subject and chapter selector. Opening **Import from GitHub** from the competition desk (`?desk=questions&import=github&ranked=true`) targets the protected ranked bank and accepts MCQ (`mcq`) files only — true/false and fill-in-the-blank files are excluded/deferred because Competitions are MCQ-only. The importer opens in a separate tab so the schedule stays in place. Preview the source, select up to 250 eligible questions and import the selected drafts. At least one selection is required when choices are shown.

For the Chapter 3.1 pilot, expect 25 multiple-choice questions, 30 true/false questions, and 19 fill-in-the-blank questions (74 eligible drafts total) on an empty catalog. Start with subsections 3.1 through 3.5 for this chapter. A whole-chapter preview checks for duplicates across previously mapped subsections, keying fill-in-the-blank separately from MCQ even when prompt text matches. Formula, definition, grammar rewrite, notes and other unsupported formats remain in the report. Review conflicting answers in the existing Reed question and use a new revision to correct published content. [Rollout and recovery](DEPLOYMENT.md#github-question-import-rollout)

## Explanation work

Open a draft and assign its revision to a user with the explanation permission. In **ရှင်းလင်းချက်များ**, the assignee can see the question and answer key, save a new explanation snapshot, preview it, and submit. The API rejects stem, option and grading key fields on the assignment route. The assignee can see review notes, address change requests, and resubmit. An Admin or Superadmin may cancel work that has yet to be submitted or was returned for changes.

## Reports

The learner can report the displayed question from Android using a reason and optional detail. The report inbox is integrated under **Support & Reports → Question reports** (`?desk=support&view=reports` or `?desk=reports`), showing assignment and status filters. Open **More filters** for reason, priority, subject and dates. Open the exact reported revision or the working editor. To see all reports for a question, use its related reports action. A manager can claim an open report or assign it by staff name/email and adjust priority. The reviewer can resolve, reject, or mark it as a duplicate of a primary report for the same question, with a reason. The learner sees the outcome and resolution text in **My reports** (**သင့်တိုင်ကြားချက်များ**).

## Competition management

The **Competitions** desk opens directly into **Daily Exam Automation** (`DailyExamAutomation.tsx`), with a secondary **Special Events & Seasons** tab (`?desk=competitions&view=events`) for managing Elo seasons and custom scheduled competition windows.

The `ADMIN` and `SUPER_ADMIN` roles can manage seasons and events and create protected drafts. Scheduled competition drafts support multiple same-day windows, an optional Myanmar **Last entry at** cutoff time (`entryCloses`), participant capacity up to 1,000, prompt search across existing ranked questions, and links to create or GitHub-import ranked questions in the Question Bank. Expand the Elo or audit section for calculations, the event checksum, and past actions. [Competition administration](COMPETITIONS.md#administration)

## Support Desk

Open **Support & Reports → Ticket inbox** to triage learner requests. Filter by ticket status and assignment, including **Assigned to me** and **Unassigned**. Each row shows the request preview, learner name/email, status, date and assignment. Open a row to read the complete request, claim it in one click, see the learner context and review or send the staff reply. Payment-review (`REVIEW`) and Premium-access (`ACCESS`) tickets and learner payment context are restricted to Superadmin, while Admin handles non-payment tickets. Changing a filter replaces the results and announces loading and the displayed ticket count.

Use **Knowledge base** to create, edit in place (draft or published), and publish or unpublish FAQs directly, and **AI settings** to inspect usage or change routing. [Customer support guidance](CUSTOMER_SUPPORT_AI.md)

## Premium packages

Open **Payments → Packages and recipients → New package**. Use a 7-, 30-, or 90-day template, choose **No expiry**, or enter a custom duration. **Use as template** copies an existing package into a hidden draft with a blank code. Set the price, access scope, and Myanmar and English descriptions.

Add an optional PNG, JPEG, or WebP cover up to 1 MiB. Use **Display order** (`0–9999`, lower numbers appear first) or the **↑** / **↓** reorder buttons in the package list to control the exact display sequence in both Admin and Android/payment-web (avoiding alphabetical SKU order such as `1 Month`, `13 Months`, `3 Months`). Ties break by duration (ascending, no-expiry last), price, and SKU. Use the learner preview to check the cover, price and terms. Select **Show to learners** to publish the package when saving. Android lists active full Premium packages. Subject and question-pack offers remain available on the payment site.

## Android reference review

Open **Payments → Submission method → Reference from Android**. Claim the submission and verify its reference from the receiving account before approving the Premium grant. Rejected references can carry feedback that the learner can read in Android. [Reviewer guide](PAYMENT_VERIFICATION.md)

## Android review


Open **Payments → Reviews**. Use **Status**, **Search**, and **Submission method** to find a payment. Expand **More filters** for account, reviewer, amount, reference, or date filters.

Open an Android submission to see its expected amount, reference, and recipient. **Take ownership** appears when the payment is unassigned and you can review it. An explanation appears for your own submission or one assigned to someone else. A Superadmin can assign a different reviewer under **Submission details**. Expand **Review history** for prior decisions.

Compare the reference, amount and recipient with the receiving account’s official history. If the transfer cannot be matched, choose **Put payment on hold**. When the transfer is verified, confirm the pre-filled amount, timestamp, and reference with the single verification checkbox (notes are optional on clean matches) and use **Verify transfer and grant Premium**. [Reviewer guide](PAYMENT_VERIFICATION.md)

## Sales overview

Superadmins can open **Payments → Sales overview** (**အရောင်းခြုံငုံသုံးသပ်ချက်**) or follow **Sales this month** from the Dashboard. Choose **This month**, **Last month**, **All time**, or enter a custom start and end date. Dates use Myanmar time and include both selected dates.

**Verified sales** shows the gross MMK total for approved payments from both Android references and screenshot submissions. **Purchases** counts individual approved payments. **Unique buyers** counts each account once for the selected period. Sales are grouped by the verified transfer date recorded at approval. Older approvals without a verified transfer date appear as **Undated** in **All time**.

Use **Sales by plan** to see purchase counts and MMK totals. Select a plan to see its purchases, or choose **All purchases** for the full list. Select **Open review** for the original submission and return to the same sales filters and page with **Back to payments**.

## Curriculum mapping and filters

- **Catalog & Curriculum Matrix (`Questions → Catalog` / `Catalog.tsx`):** Integrated as a tab inside the Questions workspace (removing separate Catalog and Explanations sidebar items). Displays a 3×7 Grade × Subject coverage matrix with published public and ranked MCQ counts (`GET /v1/admin/catalog`) and 1-click subject filtering, alongside subject/topic CRUD and unmapped slot warnings.
- **Question Register (`QuestionRegister.tsx`), Hierarchical Browser (`QuestionHierarchyBrowser.tsx`) & GitHub Import (`GitHubQuestionImport.tsx`):** Drill down by **Subject → Grade → Chapter → Type → Subsection** with live per-topic counts (`GET /v1/admin/catalog`) and URL-synced state (`?curriculumSubject=...&schoolGrade=...&subjectId=...&topicId=...&type=...&subsection=...`). Clicking a subject cell in the curriculum coverage matrix opens Questions pre-drilled into that Subject and Grade. GitHub import confirmation optionally tags newly created subjects.

## Daily Exam automation

Open **Daily Exam** in the Competition workspace (`DailyExamAutomation.tsx`) to:

- Update the global Daily Exam schedule configuration (enabled switch, Myanmar `startTime`, `entryWindowMinutes`, `examDurationSeconds`, `questionsPerSubject`, scoring/Elo weights) with optimistic `version` locking and confirmation notes recorded in `AdminAuditLog`.
- Inspect per-grade/subject published MCQ readiness (`GET /v1/admin/daily-exam/readiness`), preview upcoming papers, view `SCHEDULED` / `UNAVAILABLE` / `CANCELLED` / `FINAL` occurrences, inspect participant results, retry `UNAVAILABLE` grade generation, cancel problematic occurrences, invalidate entries, view `DailyExamSchedulerRun` history, or trigger an immediate scheduler tick.

## Subject order and typed practice

In Catalog edit **Display order** for each subject and save. Lower numbers appear first in Android. Equal numbers sort by name. Existing subjects begin with Myanmar, English, Mathematics, Chemistry, Physics and the learner’s elective. New subjects default to 100.

For an English initial-letter or typed-answer question, the Admin Question Browser, Register badges, and Question Editor display **Initial Letter** automatically for English subjects (and **Fill in the Blank (`ကွက်လပ်ဖြည့်`)** for other subjects). Enter a prompt cue such as “The sky is b___.”, and type the complete expected word “blue” into the answer box. Reed stores it compatibly as `SINGLE_CHOICE` tagged `fill-blank` with a placeholder distractor for choice-based clients and exams. Publish through the usual review process. Practice shows a text field and checks the full word. GitHub import supports `_blank.json`, `_initial.json`, and `_initial_letter.json` files directly as typed drafts.

## Grammar notes

Open **Content → Grammar notes** (`GrammarDesk.tsx`) to manage the standalone offline-syncable Grammar categories, structured note blocks, and tap-to-reveal self-check sentences shown in Android's **Notes → Grammar** flow:

- Staff with `note.read` (**Notes Admin** and **Superadmin**) can browse and inspect topics filtered by group (`STANDARD` vs `PAST_EXAM`), status (`PUBLISHED`, `DRAFT`, `ARCHIVED`), or search query.
- Staff with `note.manage` (**Notes Admin** and **Superadmin**) can create new Grammar topics, edit title/rule/group/sort order/publication status, delete topics, edit and preview ordered note blocks (`heading`, `paragraph`, `example`, `bullet` with `**bold**` markers), add/edit/delete individual prompt-and-answer sentences, or bulk-import up to 500 JSON items (`{ q, a }` or `{ prompt, answer }`) with duplicate skipping.
- Only full Premium accounts receive exercises. Only `PUBLISHED` topics are served by `GET /v1/grammar-notes` for Android synchronization; drafts and archived topics remain hidden from learners.

## Chapter numbers

In **Catalog**, set the **Chapter number** on each topic. Use the same number for all topics in a single chapter. Free accounts can use Chapter 1, while other chapters require an active grant. Review unmatched topics after migration. Imports of newly created topics use the numeric chapter in the source mapping.
