# Android learning app

| Tab | What you can open |
| --- | --- |
| **Today** (ယနေ့) | Start or resume practice, open offline practice when disconnected, start or resume a timed exam while connected, and open recent practice or the full history. |
| **Study** (လေ့လာရန်) | Your progress, bookmarked questions, wrong-answer review, the offline library, and ranked competitions. |
| **Account** (အကောင့်) | Your profile, Leaderboard, Account access, My reports (သင့်တိုင်ကြားချက်များ), Help, Support chat, and account settings. |

## Free and Premium

With the membership policy enabled, Free accounts share 10 new question attempts per Myanmar calendar day across practice, exam, ranked, offline, and collection starts. Session setup shows the balance. An open attempt can be resumed and past results can be reviewed. A ranked event needs enough questions left for its complete set. An active full Premium plan removes the question cap and makes Everyday AI available when enabled. Regular Reed chat is available to both plans.

Before going offline, use **Prepare offline questions** (အော့ဖ်လိုင်း မေးခွန်း ပြင်ဆင်ရန်) with a connection. A Free reservation sets aside your remaining questions for this device until midnight Myanmar time. Premium permits are valid for up to 24 hours. Reconnect after restarting the phone to validate the permit again. [Offline practice](OFFLINE_SYNC.md#offline-question-allowances)

## Normal practice

Open **Today → Start practice** and choose a grade or subject. On **Choose chapters**, tap one or more chapters or leave the list unchecked to include them all. The bottom bar shows **All chapters** or the selected count and keeps **Continue** visible as you scroll. Choose difficulty and a question count on the next screen. Availability updates as difficulty changes. If fewer questions match, setup shows the number that can be served.

Select an answer, then tap **Save answer** at the bottom. The question reveals its feedback and explanation, and the bottom button changes to **Next question** or **View result**. The progress strip shows how much of the session you have answered. Select all applicable answers for multiple-choice questions. Bookmark or report a question from its screen. You can finish early and see which items were unanswered. If you leave a session active, **Today** offers a shortcut to resume it. History also opens active sessions or detailed completed results. In Myanmar, results use **ရမှတ်** for the score and **အဖြေမှန်နှုန်း** for accuracy.

## Pressure exam

While connected, open **Today → Timed exam**. Choose a grade or subject and use **Choose chapters**. Tap **Continue**, set the duration, then tap **Start exam**. The palette shows five states with symbols and accessibility descriptions. Open a palette item or use Previous and Next. Selecting an answer, clearing it, or toggling a review mark saves that change to the server. Manual submission shows an answered, unanswered and marked count before confirmation.

The timer continues through interruptions. Android resynchronizes on foreground entry and checks the active exam periodically while visible. After reopening, an encrypted Firebase refresh token can restore sign-in, and the backend restores the exam and saved choices. The app returns to the saved item when Android restores the activity state. Otherwise it opens the first unvisited exam item. If sign-in expired, sign in again with the same account. The countdown uses elapsed device time anchored to the server's deadline and time. At zero, the app asks the server for the result.

## Progress and collections

- **Today** shows the learner's display name when available, today's answers toward a goal of 10, study streak and recent sessions.
- **Study → Your progress** shows completed sessions, counts, unique questions, last practice, strongest and weakest subjects, and topics to revisit.
- **Study → Bookmarked questions** follows the stable question across revisions. Archived questions remain removable and become available again if republished.
- **Study → Review wrong answers** keeps questions answered incorrectly in the past. One subsequent correct grade marks the question mastered. A later incorrect grade returns it to the review queue. The list supports subject and topic filters, single retries and a batch of unresolved questions for a selected subject.
- Tap **Retry missed questions** below a completed practice score to start a fresh session with the available incorrect and unanswered questions. Offline results use eligible downloaded questions. The button appears when at least one question can be retried.
- In **Today**, tap **View all** under recent practice to see mode, subject, date, status, score and duration. Online history shows sessions with at least one question. Available past results retain their original questions and answer keys.

## Connectivity and display

Online practice grading and timed exams use the server. Downloaded Normal Practice runs from Room. Saved exam choices are confirmed by the server and the deadline continues while disconnected. The app preserves previously saved choices when an update fails. On return, check the palette or open the result if time ran out.

The app follows the system theme until you choose light or dark mode with the header toggle. Reed saves your choice. Compose uses Android's system Myanmar font fallback and extra line height for combining marks. Question stems and explanations use native text and authenticated diagrams. Browser-side KaTeX typesetting remains available in the CMS.

Reed uses the Education Academic palette, with Blue 800 for primary actions, slate and white surfaces, and amber highlights. Text and symbols identify answer states in both themes. In Light Mode, cards, choice tiles, and action docks adopt an iOS-inspired Liquid Glass aesthetic featuring a soothing eye-comfortable tinted slate canvas backdrop, thick diffused slate-navy drop shadows (eliminating flat glare), crystalline specular edge highlights, and translucent frosted body layers across all overview pages and deep quiz/setup/history/chat layers, while Dark Mode strictly preserves its original high-contrast slate surfaces. [Education Academic palette](https://tailwindcolor.tools/color-schemes/education-academic)

**Account → Account settings → Practice sounds** (လေ့ကျင့်မှု အသံများ) is off by default. Turn it on for short sounds after a correct or incorrect answer is saved and when you finish regular practice. Downloaded practice uses the same sounds. The device must be in its normal sound mode. Feedback stays visible either way, and timed exams use the on-screen timer and palette.

The API 37 emulator smoke test captured the [learner dashboard](screenshots/phase3-home.png), [exam palette](screenshots/phase3-exam.png), and [expired result in Dark mode](screenshots/phase3-result-dark.png).

## Offline Library

Sign in while connected, then open **Study → Offline library**. Search by subject or topic, choose a difficulty scope if desired, and open a pack under **Available packs** to see its size and download it. The same screen shows progress, retries, downloaded packs, storage use, Wi-Fi-only settings, and synchronization status.

While offline, the main action on **Today** is **Resume offline practice** if an offline session is active. Otherwise it opens **Offline library** (အော့ဖ်လိုင်း မေးခွန်းများ). An existing exam stays visible with **Connection required** and can be opened after reconnecting. Its server deadline continues to run.

Choose **လေ့ကျင့်ရန်** on an installed pack. Pick a topic, difficulty and count. Answers receive immediate local feedback and are queued for the server. Open the library's history, bookmarks or wrong-answer review while disconnected. A finished result remains accessible after pack deletion. **ယခု ချိတ်ဆက်ရန်** schedules synchronization whenever a connection is available. [Offline behavior and account policy](OFFLINE_SYNC.md)

An offline result shows **Saved on this phone · Waiting to sync** until Reed confirms that session's upload. The label updates to **Synced to your account** after confirmation. If it shows **Saved on this phone · Sync needs review**, open **Help** on the result. When online, send a support request with the subject and approximate practice time. Use Back in Help to return to the result.

## Ranked competitions

Open **Study → Ranked competitions** for active and upcoming events, current league, participation status and rankings. Review the Myanmar times, eligibility and scoring rules before entering. Ranked exams use the timed screen, palette, review marks and submission confirmation.

Results show verified points, answer counts, time, rank and Elo status. The ranked profile shows league progress, achievements and history. Open **Account → Leaderboard** or the leaderboard in **Ranked competitions** for Top 10, 50 and 100, nearby rank, archived weeks and rating seasons. An open board refreshes hourly in the foreground. Ranked participation requires connectivity. [Refresh and retry behavior](LEADERBOARDS.md)

The leaderboard puts your rank and score together. On the first page, **Top ranks** shows up to three ranked learners on a podium. At larger text sizes the podium becomes a stacked list. **Around me** shows nearby ranks in order.

## KPay references in the private build

After paying in KPay, open **Account → Profile → Account access**, choose **Submit a KPay payment**, and send the transaction reference from your voucher for review. **Check access again** refreshes the review history and account access. In Support chat, ask where to submit a reference, what to do if it was rejected, or “What’s new in Reed?”. [Payment flow](PAYMENT_SYSTEM.md)

## Profile photo

Open **Account → Profile → Add profile photo** (အကောင့် → ကိုယ်ရေးအချက်အလက် → ကိုယ်ရေးပုံ ထည့်ရန်) and pick an image. Reed saves a centered square crop to your account. Tap the profile picture to see a larger view of the saved photo. Tap **Close** (ပိတ်ရန်) or use Android Back to return to your profile. A photo already displayed on the profile can also be viewed offline. Use **Change profile photo** (ကိုယ်ရေးပုံ ပြောင်းရန်) to replace it or **Remove photo** (ပုံ ဖယ်ရန်) and confirm to restore the default icon. Connect to the internet to load or update the photo.

Turn on **Show my photo in rankings** (အဆင့်စာရင်းမှာ ကိုယ်ရေးပုံ ပြရန်) to let other signed-in learners see your photo beside your name wherever you appear on the Daily, Weekly, or Elo leaderboards. The switch starts off for each new or replacement photo. When you turn it off or remove the photo, refreshed rankings show the default icon. [Leaderboard refresh behavior](LEADERBOARDS.md)

## KPay payments

Open **Account → Profile → Account access → KPay payments** (အကောင့် → ကိုယ်ရေးအချက်အလက် → အကောင့် အသုံးပြုခွင့် → KPay ငွေပေးချေမှု). Select a package and confirm the KPay recipient name, transfer number and amount. After paying in KPay, enter the reference from the voucher and tap **Send for review** (စစ်ဆေးရန် ပို့ရန်). Use **Check access again** to refresh the payment and access status. Keep your PIN and one-time verification codes private.

If review places the payment on hold, Reed displays **Payment not received** (ငွေပေးချေမှု မရရှိသေးပါ) and any instructions from staff. When staff approve the payment, Reed refreshes access and displays **You’re now a Premium user** (သင် ပရီမီယံ အသုံးပြုသူ ဖြစ်ပါပြီ). Acknowledged decisions are available in KPay payment history. [Payment workflow](PAYMENT_SYSTEM.md#android-reference-submissions)

## Choosing a Premium package

In Android 0.1.26, open **Account → Profile → Account access → KPay payments**. Under **Choose a Premium package** (Premium အစီအစဉ် ရွေးရန်), swipe across the cards to compare prices and durations. Tap a card to read the description and see its payment instructions.

A plan you already bought appears grey with **You already purchased this plan** (ဒီအစီအစဉ်ကို ဝယ်ထားပြီးပါပြီ) while access is active. Tap it to read the details. A fixed-duration plan becomes available again after expiry and refresh. A no-expiry plan stays locked while the access remains active. Other packages are individually selectable.

Tap a package's cover to view the whole image in color, including on an owned plan. Use **Close** (ပိတ်ရန်) or Back to return to the list. To select a plan for checkout or read its details, tap the package name below the cover.

## Account access and support

Open **Account → Account access** to see current access. Use **Account → Help** to browse FAQs or request support and check for staff replies. Help also includes FAQs that work offline. For an online conversation, open **Support chat** from Account or Help. [Customer support](CUSTOMER_SUPPORT_AI.md) · [Premium entitlements](PREMIUM_ENTITLEMENTS.md)

Ask Support chat how to use Reed or which subjects and chapters are available to you. Tap **Turn on Reed AI help → Turn on** when available to help Reed match unclear questions to its approved answers. Reed may share your current question and help topic titles with its AI provider. Leave out private details. You can ask a follow-up about a Reed feature in the same chat. [Customer support](CUSTOMER_SUPPORT_AI.md)

In **Your support requests**, each request shows its topic, date, and current status above the original message. Staff responses appear below the message under **Support reply**. Tap **Reload status** by the section heading to check for updates, or **More requests** below the list to see older requests.

To sign out, open **Account → Account settings → Sign out** and confirm. Choose **Stay signed in** to return to Account.

