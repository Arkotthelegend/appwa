# Android learning app

Reed uses a single unified app language managed from **Admin → App text**, so admins can mix English and Myanmar wording per label without maintaining two separate translations. There is no app-wide language switcher in Settings. Support chat keeps its own English / မြန်မာ reply selector. Reed checks for published wording updates on resume and every 15 minutes while active, keeps the last downloaded wording offline, and uses built-in English defaults before the first sync. On any main tab (**Today**, **Study**, **Old questions**, **Notes**, **Account**), pull down from the top to immediately refresh published app text, notes, Daily Exam, daily stats, Premium access, and notifications without reopening the app.

At the top of the main tabs, tap your photo or the person icon to open **Account → Profile**. Long names shorten to fit. The trophy shows your Elo rating when available. Beside the theme toggle sits the **Notifications** bell icon with a compact unread badge count (or a gold dot with a background cutout border when an app update is waiting); badge typography uses fixed compact metrics (`10.sp`, `includeFontPadding = false`) so Myanmar and English counts stay crisp without overlapping the bell icon. Tap it to open **Notifications** with two tabs: **Updates & Account** (app updates, admin notices, payment reviews, and support replies) and **My reports** (your submitted question reports and admin replies, highlighting unread replies). When notifications are allowed on Android, Reed also posts system alerts for new replies and updates; tapping an alert opens the matching tab directly. Use the far-right button to switch between light and dark mode.

From beta 50, clock times use Yangon time (UTC+06:30) and AM/PM regardless of phone settings. For example, midnight is 12:00 AM and noon is 12:00 PM. Exam countdowns still show time remaining.

On a configured Android build, choose **Continue with Google** and select your Google account. Returning learners should use the original sign-in method to reopen their existing progress. [Google sign-in setup](FIREBASE_SETUP.md#android-google-sign-in)


Under **Study → Ranked competitions**, open a scheduled event to see the Myanmar opening time, optional last entry time, and closing time across any same-day competitions returned in the schedule. Free and Premium learners can join scheduled events without spending daily questions. Starting late can shorten the timer to the time remaining until closing.

| Tab | What you can open |
| --- | --- |
| **Today** (ယနေ့) | Start practice, open offline practice when disconnected, start or resume a timed exam while connected, and choose a subject for your saved grade. |
| **Study** (လေ့လာရန်) | A compact menu for wrong-answer review, bookmarks, progress, history, the offline library, and ranked competitions. |
| **Old questions** (မေးခွန်းဟောင်း) | Grade 12 only. Practise past papers by subject, chapter or unit, and quiz type. |
| **Notes** (မှတ်စု) | Free offline **Grammar** notes and full Premium self-check cards, **Myanmar** vocabulary and figures of speech by grade, **Physics**, **Chemistry**, **Economics**, and **English Dialogues & Q&A** notes by grade, custom sections added to built-in subjects (e.g., English **Poems**, **Essays**, **Letters**), plus any published **Custom note subjects** (grade-scoped `G10–G12` with multi-section chips, cached offline alongside note updates). Reading blocks, dialogue turns, and image captions render LaTeX math formulas (`$...$`, `$$...$$`, `\(...\)`, `\[...\]`) offline via KaTeX, and note images support inline `[image:N]` placement and tap-to-zoom preview. |
| **Account** (အကောင့်) | **Profile** shows your photo and opens Buy Premium or View Premium plan (or Subscriptions in Play builds) and Daily Leaderboard. **Settings** contains practice sounds, Check for updates, Privacy policy, sign-out and Delete account. **Support** opens Support chat, Help, and My reports (which opens the **My reports** tab inside **Notifications**). |

## Free and Premium

Free learners can practise Chapter 1 of every subject in Grades 10, 11, and 12 without a daily question limit. Choose the relevant grade and subject combination in **Learning Profile**. Later chapters appear greyed out in the chapter list. Tap a locked chapter, then **Upgrade to Premium** to see the available packages. Premium unlocks all published chapters. Both plans can enter Daily Exam and ranked events under their usual entry rules.

Download Chapter 1 packs for unlimited offline practice. Later chapters require an active grant and a time-limited offline authorization. Reconnect after restarting the phone to validate that authorization. Download packs again after updating to this release. [Offline chapter access](OFFLINE_SYNC.md#offline-chapter-access)

## Normal practice

Reed checks for an active exam first. Practice, statistics, history and Daily Exam can then appear separately as each response arrives.

On **Today**, directly below the **Today’s practice** card, tap **Choose a subject** to see subjects for your saved grade and combination. To change either, tap your photo and open **Learning Profile → Change**. Complete setup if prompted on first use.

1. Choose a subject, then tap one chapter or unit. Grade 12 current practice omits Mathematics Chapter 2 and Economics Chapter 6. Past questions and earlier results remain available.
2. Select **Multiple Choice (MCQ)**, **True / False**, **Select multiple answers**, **Initial Letter** (for English typed prompts), or **Fill in the Blank** (for other subjects) where available. Mathematics skips this step when only MCQ is available. For typed blanks / Initial Letter items, enter the complete expected word or phrase.
3. Choose **Whole chapter** or one listed subsection such as **1.1**, **1.2** or a named Myanmar lesson. Only sections containing accessible questions of the chosen type appear. Whole chapter includes questions without a subsection too.
4. Check the session size and tap **Start practice**. Reed uses the available questions up to 50 per session. Back lets you revise one step at a time.

With Grade 12 selected, open **Old questions** in the main navigation for published past questions. The same selection steps, subject combination and chapter access apply. Today’s normal practice excludes these questions. For downloaded past questions use **Old questions → Offline practice** and choose a pack containing past questions. Refresh older packs online to see subsection choices.

Select or type an answer, then tap **Save answer** at the bottom. The question reveals its feedback and explanation, and the bottom button changes to **Next question** or **View result**. The progress strip shows how much of the session you have answered. Select all applicable answers for multiple-choice questions. Bookmark or report a question from its screen. You can finish early and see which items were unanswered. Practice sessions cannot be resumed after leaving. If you leave after answering at least one question, Reed saves and completes the partial session in History. If you leave before answering any question, Reed exits without saving an empty session. In Myanmar, results use **ရမှတ်** for the score and **အဖြေမှန်နှုန်း** for accuracy.

**Old questions** lists available chapters in numerical order. If a chapter has no published past questions, the list skips its number.

If Premium ends during practice and all questions are locked, the access screen opens. Choose **View subscriptions** to check your plan or **End current practice** to finish the session.

## Pressure exam

In beta 51, the **Timed exam** card uses the gold stopwatch and play icon on the theme's card surface. While connected, open **Today → Timed exam**. Choose a grade or subject and use **Choose chapters**. Select one or more chapters or leave all boxes clear for all accessible chapters. Tap **Continue**, set the duration, then tap **Start exam**. The palette shows five states with symbols and accessibility descriptions. Open a palette item or use Previous and Next. Selecting an answer, clearing it, or toggling a review mark saves that change to the server. Manual submission shows an answered, unanswered and marked count before confirmation.

In beta 47 and later, changing an answer quickly keeps your latest choice visible. When you submit a timed exam, Daily Exam or ranked event, Reed waits for outstanding saves and retries failed changes. If you see an unsaved-answer warning, reconnect and retry before the deadline. Stay in the app until you see the result. At expiry the server scores only the answers it received in time.

The timer continues through interruptions. Android resynchronizes on foreground entry and checks the active exam periodically while visible. After reopening, an encrypted Firebase refresh token can restore sign-in, and the backend restores the exam and saved choices. The app returns to the saved item when Android restores the activity state. Otherwise it opens the first unvisited exam item. If sign-in expired, sign in again with the same account. The countdown uses elapsed device time anchored to the server's deadline and time. At zero, the app asks the server for the result.

## Progress and collections

- **Today** shows the learner's display name when available, today's answers toward a goal of 10, study streak and one recent session.
- **Study → Your progress** has **Summary**, **Topics** and **Results** tabs. Summary shows practice counts and completed sessions. Topics shows subject strengths and topics to revisit. Results opens recent scores or the full history.
- **Study → Bookmarked questions** follows the stable question across revisions. Archived questions remain removable and become available again if republished.
- **Study → Review wrong answers** keeps questions answered incorrectly in the past. One subsequent correct grade marks the question mastered. A later incorrect grade returns it to the review queue. The list supports subject and topic filters, single retries and a batch of unresolved questions for a selected subject.
- Tap **Retry missed questions** on the **Summary** tab of a completed practice result to start a fresh session with the available incorrect and unanswered questions. Offline results use eligible downloaded questions. The button appears when at least one question can be retried.
- Open **Study → History** to review recent practice. Use the **All**, **Practice**, or **Timed exam** tab to narrow the list by session type. Swipe the time filters sideways to choose **All time**, **Today**, **Last 7 days**, **Last 30 days**, or **Last 90 days**. Time filters use Myanmar calendar dates and include today. Tap **Load older sessions** when available to look farther back within the selected range. Offline practice history offers the same time filters for sessions saved on the device. Online history shows sessions with at least one question. Open a result to see its **Summary** or use **Questions** to review one answer at a time.

## Connectivity and display

Online practice grading and timed exams use the server. When practising a single chapter, quiz type, and scope (whole chapter or a specific subsection), Reed downloads and caches only that selected slice in Room (with its server `contentVersion`). For **Free Chapter 1** topics, Reed first checks an optional bundled text snapshot (`assets/chapter1_bundle.json`) and serves it locally with zero `/v1/practice/pool` request whenever its `topicVersion` matches the server's `contentVersion` (automatically falling back to the server if an admin edits Chapter 1 after the APK build; diagrams remain lazy-loaded and disk-cached). Re-practising the same slice skips re-downloading whenever the chapter version is unchanged, grades answers and shows explanations instantaneously on-device, fetches images on demand (cached on disk), and saves the completed or partial session to the server in one batch request on finish or leave (retrying automatically on reconnect or next launch if a transient error occurs). Downloaded Normal Practice runs from Room. Saved exam choices are confirmed by the server and the deadline continues while disconnected. The app preserves previously saved choices when an update fails. On return, check the palette or open the result if time ran out.

The app follows the system theme until you choose light or dark mode with the header toggle. Reed saves your choice. The Profile card and its statistics follow the selected light or dark theme. Inter and Noto Sans Myanmar are bundled for offline reading. Myanmar uses extra line height for combining marks. In practice, exams and review, Reed displays formulas in prompts, choices and explanations using bundled KaTeX. This works offline with downloaded questions, including Mathematics fractions, Physics vectors and Chemistry equations. Tap the answer row as usual. Plain text and diagrams keep their native display. If Android System WebView is unavailable, formulas appear as source text.

Reed requests a 90 Hz refresh rate on displays with a 90 Hz mode at the current resolution. Other displays use Android's default refresh-rate selection. Android and the phone's display and battery settings determine the active rate.

Reed uses a Binance-inspired yellow and charcoal palette across its Android screens. Dark mode uses neutral charcoal reading surfaces and translucent featured panels and navigation. Primary actions use bright yellow with dark text in both themes. The theme toggle has a subtly recessed icon. On **Today**, the **Daily Exam** card has a gold header like **Ranked competitions**. Tap the calendar or schedule to open details. Tap the welcoming mascot or **View daily statistics** in **Today’s practice** to see synced answers for the Myanmar day, correct and incorrect counts, accuracy and streak. Totals include timed exams. Directly below **Today’s practice**, **Choose a subject** uses the same card layout with a stronger gold border, gradient wash, books illustration, and gold **Practice** pill so it stands out as the main practice action. **Timed exam** uses the same themed card surface with a gold accent and stopwatch icon and keeps the question count and duration controls. A selected answer has a gold outline. After grading, symbols and text identify correct answers and incorrect selections. The timed exam keeps its countdown, answered count, and question list above the scrolling question on taller displays at standard text sizes. On shorter displays and at larger text sizes, those controls scroll with the question. The timer highlights the final minute in orange. The light theme uses white and neutral-gray surfaces, with a darker gold for text links and outlined controls. Hero banners across Login, Subjects, Setup, Past questions, Daily Exam, Competitions, Grammar, Offline Library, and Review/Bookmarks adapt to the active theme with white-to-warm-gold or white-to-soft-gray cards and dark readable text in light mode.

**Account → Settings → Practice sounds** (လေ့ကျင့်မှု အသံများ) is off by default. Turn it on to hear a short cue when you start regular practice from setup, add or remove a bookmark on a practice question, save a graded answer, or finish practice. Downloaded practice uses the same cues. The phone must be in normal sound mode. Feedback also appears on screen. Timed exams use the on-screen timer and palette.

The API 37 emulator smoke test captured the [learner dashboard](screenshots/phase3-home.png), [exam palette](screenshots/phase3-exam.png), and [expired result in Dark mode](screenshots/phase3-result-dark.png).

## Offline Library

Sign in while connected, then open **Study → Offline library**. Open **Find packs** (မေးခွန်းအုပ် ရှာရန်) to browse subjects or search by subject or topic. You can browse while the progress bar is visible. Wait for it to finish for complete search results and **Download all**. Select a subject, then use **Chapter packs** (အခန်းအလိုက်) for a specific chapter or **Subject packs** (ဘာသာရပ်အလိုက်) for the same questions grouped across chapters. Clear a topic search to see both options. Each page shows up to five choices. Use **Next** and **Prev** to move between pages, or **Change** to choose another subject.

Tap a pack to check its question count and download size, then tap **Download**. Large collections have numbered parts of up to 60 questions each. To save the subject in one go, select **Download all** (အားလုံး ဒေါင်းလုဒ်လုပ်ရန်), check the pack and question counts, then confirm **Download**. This covers the whole subject even during a chapter search. Reed queues chapter parts and skips installed parts that are current and still authorized, plus active transfers. If the catalog is incomplete, use **Try again** first. **Refresh** checks for newly published packs. **Try again** continues an interrupted catalog load. Find packs includes published practice questions available to your grade, subject combination and plan. Ranked-only questions stay online.

In **Downloaded** (ဒေါင်းလုဒ်များ), choose a subject and open a chapter or subject pack to practice, check for updates or delete it. Search and paging work offline. **View transfers** shows queued and unfinished downloads. Stop or retry any part there. **Manage** (စီမံရန်) holds answer sync, storage use and the Wi-Fi-only setting.

While offline, the main action on **Today** opens **Offline library** (အော့ဖ်လိုင်း မေးခွန်းများ). An existing exam stays visible with **Connection required** and can be opened after reconnecting. Its server deadline continues to run.

Tap an installed part and choose **Practice** (လေ့ကျင့်ရန်). Choose a chapter, format if prompted and scope. Sessions use up to 50 questions in that part. Refresh existing packs for updated chapters and typed blanks. Answers receive immediate local feedback and are queued for the server. Open the library's history, bookmarks or wrong-answer review while disconnected. A finished result remains accessible after pack deletion. In **Manage**, **ယခု ချိတ်ဆက်ရန်** schedules synchronization whenever a connection is available. [Offline behavior and account policy](OFFLINE_SYNC.md)

An offline result shows **Saved on this phone · Waiting to sync** until Reed confirms that session's upload. The label updates to **Synced to your account** after confirmation. If it shows **Saved on this phone · Sync needs review**, open **Help** on the result. When online, send a support request with the subject and approximate practice time. Use Back in Help to return to the result.

## Ranked competitions

Open **Study → Ranked competitions** and use **Events** for **Daily Exam** and **Custom Competitions** (`GET /v1/custom-competitions`), or **Rankings** for your current **Daily Exam** score/rank summary, **Daily Leaderboard**, earned **Custom Competition** achievement badges, and **Competition history** (powered by `GET /v1/daily-exam/history`). The legacy **Special Events** schedule panels and empty legacy Weekly/Elo/Season screens have been removed from the learner navigation.

Published **Custom Competitions** (for example essay, letter writing, or drawing competitions) appear before their start date with an optional poster, competition dates (single day or date range in `Asia/Yangon`), and a **Remind me** toggle (`WorkManager` local alert at 8:00 AM Myanmar time on the start date; requires notification permission on Android 13+). When the competition opens, tap **Enter & Submit Answer** to type your answer and/or attach up to 5 photos using the camera or gallery (automatically compressed client-side while preserving full aspect ratio), fill in **Participant name**, **Current Grade**, and **Phone number**, and submit once. Submitted sheets show a read-only confirmation view with zoomable photo previews. When a Superadmin grants a prize (**First**, **Second**, **Third**, or **Special**), Reed shows a one-time celebration pop-up box on app open and permanently displays the custom achievement badge on **Account → Profile**, **Rankings**, **Competition History**, and the submitted answer sheet.

Open **Account → Profile → Daily Leaderboard** or **Study → Ranked competitions → Rankings → Daily Leaderboard** for Grade 10–12 Daily Exam standings (Top 10, 50 and 100, plus nearby rank). Open **Study → Ranked competitions → Rankings → Competition history** to view past Daily Exam attempts and tap any scored attempt to reopen its result; Back returns to **Competition history**. Ranked participation requires connectivity. [Refresh and retry behavior](LEADERBOARDS.md)

The leaderboard puts your rank and score together. On the first page, **Top ranks** shows up to three ranked learners on a podium. At larger text sizes the podium becomes a stacked list. **Around me** shows nearby ranks in order.

## Account access and support

On the Payments tab, the wallet card shows the selected recipient’s name above the recipient number. Verify both before transferring. **Copy** copies only the number.

Open **Account → Profile → Add profile photo** (အကောင့် → ကိုယ်ရေးအချက်အလက် → ကိုယ်ရေးပုံ ထည့်ရန်) and pick an image. The circular cropper preserves the original aspect ratio for portrait, landscape, and square photos. Drag to position, pinch, double-tap, slide, or tap **+** / **−** to zoom (`1×–5×`), tap **Rotate 90°** (၉၀° လှည့်ရန်) to turn the photo, or tap **Reset** (မူလအတိုင်း) to recenter. Tap **Save photo** (ပုံသိမ်းမည်) to upload your square crop; if an upload fails or you go offline, the cropper stays open so you can retry without losing your framing. Transparent images are flattened onto a neutral light background before upload. Tap the profile picture to open it. Pinch or use **+** and **−** to zoom, and drag to move around the enlarged photo. Double-tap to zoom in or return to the full image. Tap **Close** (ပိတ်ရန်) or use Android Back to return to your profile. A photo already displayed on the profile can also be viewed offline. Use **Change profile photo** (ကိုယ်ရေးပုံ ပြောင်းရန်) to replace it or **Remove photo** (ပုံ ဖယ်ရန်) and confirm to restore the default icon. Connect to the internet to load or update the photo.

Use **Change display name** (အမည်ပြောင်းရန်) on the Profile card while online to update your learner name (**2 to 30 characters**, no `@`). The updated name syncs to Firebase Auth and `UserRating` standings; finalized immutable Daily Exam entries keep the name recorded at exam time.

New and replacement photos are private. This build has no ranking photo switch. If a photo was already shared, replace or remove it to hide it when rankings refresh. [Leaderboard refresh behavior](LEADERBOARDS.md)

You can ask Support chat in short phrases such as “quiz no wifi” or “login မရဘူး”. If Reed offers two topics, reply “first” or “second” (“ပထမ” or “ဒုတိယ”). For a study break, try “study plan” or “၁၂ × ၃”.

A gold crown on your profile photo and a **Premium member** (Premium အဖွဲ့ဝင်) badge identify active Premium membership. The crown on the **Buy Premium** card illustrates the offer.

Open **Account → Profile → Buy Premium** (Premium ဝယ်ရန်) for packages in the private build. With active access, **View Premium plan** (Premium Plan ကြည့်ရန်) opens your grants. Remaining days are measured from the last server check, rounding partial days up. Select **Check access again** to refresh. Offline or in builds without purchasing, **Subscriptions** (စာရင်းသွင်းမှုများ) can appear instead. On the Subscriptions screen, **Current plan** (လက်ရှိအစီအစဉ်) shows your grants in builds with a Payments tab.

At the bottom of **Study**, the **Ranked competitions** card with the trophy opens Daily Exam, Custom Competitions, Daily Leaderboard, and Daily Exam history. Use **Account → Support → Support chat** for an online conversation, or **Account → Support → Help** for FAQs (**Topics**), messaging staff (**New request** / တောင်းဆိုမှုအသစ်), and checking replies (**Requests** / တောင်းဆိုမှုများ). Help also includes FAQs that work offline. [Customer support](CUSTOMER_SUPPORT_AI.md) · [Premium entitlements](PREMIUM_ENTITLEMENTS.md)

Tap **English** or **မြန်မာ** at the top of Support chat to choose the language of your next reply. You can switch mid-conversation and keep your draft and chat history. Ask Support chat “What’s new in Reed?”, how to submit or check a KPay payment, how to hide your photo from rankings, or how to review a result. Keep your transaction reference out of chat. Tap **Turn on Daily AI Assist → Turn on** when available to help Reed match unclear questions to its approved answers. Reed may share your current question and help topic titles with its AI provider. Leave out private details. You can ask a follow-up about a Reed feature in the same chat. [Customer support](CUSTOMER_SUPPORT_AI.md)

Try regular chat first. Turn on Daily AI Assist only if your question is still unanswered. The switch reads **Daily AI Assist is on · Turn off** after confirmation. The control shows your remaining and total daily AI credits. The allowance resets at midnight UTC (6:30 a.m. in Myanmar). A matching FAQ, guide or built-in study answer costs zero credits. Each provider attempt uses one credit, including retries.

### Message the Reed team

In **Support chat**, tap **Message staff & view replies** above the chat box to open **Help → New request** directly (preserving your chat conversation on Back). Choose a category, describe the error or suggestion and tap **Send request**. Open the **Requests** tab to read **Support reply** panels and check status updates.

In **Payment history** and **My reports**, look for the **Support reply** panel below the details. Green marks an approval or resolution. Red marks a rejection or dismissal. The status text also identifies the outcome.

In Help’s **Requests** tab, each request shows its topic, date, and current status above the original message. Staff responses appear below the message under **Support reply**. Tap **Reload status** by the section heading to check for updates, or **More requests** below the list to see older requests.

To sign out, open **Account → Settings → Sign out** and confirm. Choose **Stay signed in** to return to Account.

Open **Account → Settings → Check for updates** (အပ်ဒိတ် စစ်ဆေးရန်) to check for a newer direct APK release manually. Reed also checks automatically on launch when online. When an update is available, tap **Update now** (ယခု အပ်ဒိတ်လုပ်ရန်) to download and SHA-256 verify the APK in-app, grant **Install unknown apps** if prompted, and tap **Install now** (ယခု ထည့်သွင်းရန်) to upgrade in place while keeping your account and offline packs. If the update is required, the dialog stays visible until installed. **Download in browser** is available as a fallback.

Open **Account → Settings → Privacy policy** (ကိုယ်ရေးလုံခြုံမှု မူဝါဒ) or the **Privacy policy** link on the sign-in screen to read Reed’s bilingual privacy policy in the browser.

To permanently delete your account while online, open **Account → Settings → Delete account** (အကောင့်ဖျက်ရန်), check the confirmation box, and tap **Delete permanently** (အပြီးတိုင် ဖျက်ရန်). This removes your Firebase sign-in account, profile photo, bookmarks, support tickets, support chat history, learning profile, non-ranked practice history, and local offline data. Anonymized finalized competition records (*Deleted learner*) and required payment audit ledgers remain retained. If Firebase requires a recent sign-in, sign out, sign back in, and retry. Staff accounts cannot be self-deleted from the learner app.


## Payments

Ask Support chat anything about payments, KPay/Wave, Premium purchase, pricing, status, vouchers, or related topics (for example “How do I pay?”, “KPay”, “Wave Pay”, “How much is Premium?”, “ငွေပေးချေမှု”, or “ငွေဘယ်လိုပေးရမလဲ”) to automatically open **Payments** (ငွေပေးချေမှု) in payment-enabled builds. Use Back to return to the same conversation and read the reply. Unrelated bill questions, academic terms (such as sound wave, heat transfer, or price elasticity), and Play consumption-only builds stay in chat.

Open **Buy Premium** or **View Premium plan → Payments**. Under **Choose a Premium package** (Premium အစီအစဉ် ရွေးရန်), swipe sideways to compare packages by price and duration. Tap a package cover image to open it and zoom. Pinch, double-tap, or use **+** and **−**, then drag to see more of the enlarged image. Tap the package card to select it, read its details and choose KPay or Wave. Only configured methods are enabled. Tap **Copy** (ကူးယူရန်) below the recipient number and paste it into the selected wallet. Check the recipient name, transfer number and amount before transferring. After paying, enter the reference from the voucher and tap **Send for review** (စစ်ဆေးရန် ပို့ရန်). Use **Check access again** to refresh the payment and access status. Keep your PIN and one-time verification codes private.

If your subscription in the Reed Telegram Mini App is still active, select a package to open the form, paste your numeric Telegram ID into **Transfer reference or Telegram ID** (ငွေလွှဲအမှတ် သို့မဟုတ် Telegram ID), and tap **Send for review**. Staff will check your subscription. No new payment is needed.

If review places the payment on hold, Reed displays **Payment not received** (ငွေပေးချေမှု မရရှိသေးပါ) and any instructions from staff. When staff approve the payment, Reed refreshes access and displays **You’re now a Premium user** (သင် ပရီမီယံ အသုံးပြုသူ ဖြစ်ပါပြီ). Acknowledged decisions are available in Payment history. [Payment workflow](PAYMENT_SYSTEM.md#android-reference-submissions)

A plan you already bought appears grey with **You already purchased this plan** (ဒီအစီအစဉ်ကို ဝယ်ထားပြီးပါပြီ) while access is active. Tap it to read the details. A fixed-duration plan becomes available again after expiry and refresh. A no-expiry plan stays locked while the access remains active. Other packages are individually selectable.

Tap a package's cover to view the whole image in color, including on an owned plan. Use **Close** (ပိတ်ရန်) or Back to return to the list. To select a plan for checkout or read its details, tap the package name below the cover.

## Finding and reading notes

**Notes** groups six subjects. The offline label applies to free reading material. Grammar exercises and Past Exam require full Premium. On a wider screen, the library uses two columns.

In Myanmar, English, Physics, Chemistry and Economics, published lessons and captioned pictures update when you reopen Reed online and about once per minute while it stays active. A picture appears below the lesson heading. Reading text and cards can share a topic. Use the note and self-check tabs to switch between them. Downloaded updates stay available offline. The tables below describe the original bundled lessons. Published selections can change.

For Myanmar, English, Physics, Chemistry and Economics, choose a grade and section, then use **Search this section** (ဤအပိုင်းတွင် ရှာရန်). Search matches lesson titles, terms, questions and dialogue lines. It leaves hidden answers out of the results. Open a result to go to the first matching card or line. **Back** keeps the search and section. **Clear** restores the list. Changing grade or section clears the search.

Each card reader shows the subject, grade, section and lesson. Tap a card to reveal its answer or hide it again. **Show page** and **Hide page** affect only the visible page. The bar counts currently open answers across pages, not correct responses. English dialogues show the speaker with each turn. The page controls remain at the bottom while the heading and cards scroll.

## Myanmar notes by grade

Open **Notes → Myanmar** (မှတ်စု → မြန်မာစာ). The grade shown first comes from your Learning Profile, or Grade 10 if none is set. Tap another grade to browse its notes without changing your profile or practice subjects. English Grammar stays in its own section.

| Grade | Vocabulary (ခက်ဆစ်) | Figures of speech (အလင်္ကာ) | Cards |
| --- | --- | --- | ---: |
| 10 | Poetry, Prose | — | 183 |
| 11 | Poetry, Prose, Drama (မဲဇာတောင်ခြေ) | — | 249 |
| 12 | Poetry, Prose, Drama (ရေသည်) | Five categories | 619 |

Choose a category and lesson. Tap a card to reveal its meaning and tap again to hide it. **Show page** and **Hide page** work on the five cards on the current page. Back returns to your chosen grade and category. These cards are available offline for free and do not affect scores.

## Subject notes by grade

Open **Notes** and choose **English Dialogues & Q&A** (အင်္ဂလိပ်စာ ဖတ်စာနှင့် စကားပြော), **Physics** (ရူပဗေဒ), **Chemistry** (ဓာတုဗေဒ), or **Economics** (ဘောဂဗေဒ). Available grades appear automatically (defaulting to your Learning Profile grade when present), and you can switch grades without changing your profile. Physics formulas render offline with bundled KaTeX.

| Subject | Sections | Grade 10 | Grade 11 | Grade 12 |
| --- | --- | --- | --- | --- |
| **Physics** | Definitions / Formulas | 11 ch (62 / 78) | 12 ch (61 / 118) | 13 ch (204 / 89) |
| **Chemistry** | Definitions | 8 ch (47) | 8 ch (60) | 8 ch (124) |
| **Economics** | Definitions | — | — | 7 ch (116) |
| **English** | Dialogues / Q&A | 6 dialogues | 7 dialogues | 8 dialogues · 16 Q&A (154) |

## Notes and Grammar

Open **Notes → Grammar** (မှတ်စု → Grammar) to browse English grammar notes offline and free of charge, independent of practice quota, exams, or leaderboards. Switch between **Grammar Topics** (55 categories, 53 with structured notes and 2,295 distinct seeded rewrite items) and **Past Exam** (31 categories, 232 items), filter by topic title or rule, and step through categories **8 per page** with **Prev / Next** or numbered page pills. In beta 50, swipe the page numbers sideways when there are more than fit. **Prev** and **Next** stay at the edges in both the topic list and self-checks.

The exercises require an active full Premium grant. Connect and refresh to load them each time you open Grammar. Inside a category with a note, use the **Note** and **Self-check** controls to switch cleanly between reading the structured note (or tapping **Start self-check**) and checking sentences **5 per page**. On **Self-check**, think of the answer mentally and tap **Tap to view answer** (အဖြေကြည့်ရန် နှိပ်ပါ) on any line to reveal or hide its answer—or use **Show page** / **Hide page** and bottom pagination controls.

When signed in and online, opening **Notes → Grammar** (or tapping **Refresh**) syncs public notes from `GET /v1/grammar-notes` into local device storage (`grammar_notes_cache.json`). While offline or if the backend has no seeded Grammar topics yet, Android keeps using the bundled `assets/grammar_notes.json` catalog.

## Longer loading waits

After two seconds of continuous app-wide loading, Reed opens a full-screen study break with a looping bot animation and encouragement in English. Choose **Return to screen** to dismiss the study break while the request continues. The screen follows Reed’s light or dark theme and closes as soon as the request finishes. The illustration stays still when Android animations are disabled. Downloads, answer sync, question diagrams and competition results show encouragement in their loading area.

## Learning Profile and grade filtering

Under **Account → Profile**, use the books card to configure **Learning Profile** by selecting one school grade (**Grade 10**, **Grade 11**, or **Grade 12**) and one subject combination (**Biology Combination** or **Economics Combination**). Saving persists to your authenticated account across reinstalls and devices. Changing an existing selection asks for confirmation and is blocked while an active timed exam or Daily Exam sitting is in progress. Learners without a configured profile are prompted once when starting Practice, Timed Exam, Daily Exam, Ranked Competitions, or Offline Library and automatically continue to the selected destination after saving.

## Daily Exam

Before entry, tap **Remind me** on Today and allow notifications if prompted. **Cancel reminder** turns it off. The reminder applies only to that exam on this device. Android may delay it. Reed checks online that entry is still open before notifying you. Tap the card for details and confirm entry to join. An active attempt offers Resume, and the leaderboard is available after entry closes.

Open **Account → Profile → Daily Leaderboard** (**နေ့စဉ် အဆင့်ဇယား**) using the yellow and charcoal calendar icon to see your grade’s Daily Exam standings. The gold trophy opens **Leaderboard** (**အဆင့်စာရင်း**).

From **Today** or **Study → Ranked competitions**, open the autonomous **Daily Exam** card (**နေ့စဉ် စာမေးပွဲ**):

- **Schedule & Window:** Opens at the server-configured Myanmar time (default `18:00`) with a 5-minute exclusive entry window (`18:05` cutoff) and a full `60s` sitting once joined.
- **Fair Grade-Based Papers:** Answers cover your 6 grade subjects (`18` single-choice MCQs), keeping your grade's `BIO` and `ECO` learners aligned on common subjects while separating Biology and Economics electives. Both Free and Premium learners join once per Myanmar day without consuming daily Free practice questions.
- **Local-First Daily Exam Runner & 9:00 PM Standings:** Selecting an answer or review flag during a Daily Exam updates the palette immediately and persists locally in `DailyExamDraftStore` with zero mid-exam network writes. Finishing or timer expiry (with `0.15–2s` random jitter) sends all answers in one batch submission (`POST /v1/exams/:id/submit` with `{ answers }`). Your personal score appears immediately upon completion, while today’s grade leaderboard shows **Calculating** (**တွက်ချက်နေသည်**) until **9:00 PM Myanmar time** (no continuous 15s polling). The previous day’s published leaderboard stays visible until the next day’s Daily Exam begins. Ordinary timed exams and scheduled competitions keep background answer persistence and safety checks for unacknowledged saves.

