# Android learning app

## Normal practice

From Home, choose a subject and one or more topics. Choose difficulty and a question count. Availability updates as difficulty changes. If fewer questions match, the setup shows the number that can be served.

Submit each answer to see feedback, the correct options, and any explanation or diagram. Select all applicable answers for multiple-choice questions. Bookmark or report a question from its screen. You can finish early and see which items were unanswered. If you leave a session active, Home offers a shortcut to resume it. History also opens active sessions or detailed completed results.

## Pressure exam

Choose the exam mode and set a duration. The palette shows five states with symbols and accessibility descriptions. Open a palette item or use Previous and Next. Selecting an answer, clearing it, or toggling a review mark saves that change to the server. Manual submission shows an answered, unanswered and marked count before confirmation.

The timer continues through interruptions. Android resynchronizes on foreground entry and checks the active exam periodically while visible. After reopening, an encrypted Firebase refresh token can restore sign-in, and the backend restores the exam and saved choices. The app returns to the saved item when Android restores the activity state. Otherwise it opens the first unvisited exam item. If sign-in expired, sign in again with the same account. The countdown uses elapsed device time anchored to the server's deadline and time. At zero, the app asks the server for the result.

## Progress and collections

- **Home** shows the learner's display name when available, today's answers toward a goal of 10, overall accuracy, study streak and recent sessions.
- **Progress** shows completed sessions, counts, unique questions, last practice, strongest and weakest subjects, and topics to revisit.
- **Bookmarks** follow the stable question across revisions. Archived questions remain removable and become available again if republished.
- **Wrong Answer Review** keeps questions answered incorrectly in the past. One subsequent correct grade marks the question mastered. A later incorrect grade returns it to the review queue. The list supports subject and topic filters, single retries and a batch of unresolved questions for a selected subject.
- **History** shows mode, subject, date, status, score and duration. Past results retain their original questions and answer keys.

## Connectivity and display

Online practice grading and timed exams use the server. Downloaded Normal Practice runs from Room. Saved exam choices are confirmed by the server and the deadline continues while disconnected. The app preserves previously saved choices when an update fails. On return, check the palette or open the result if time ran out.

The app follows the system's Light or Dark mode. Compose uses Android's system Myanmar font fallback and extra line height for combining marks. Question stems and explanations use native text and authenticated diagrams. Browser-side KaTeX typesetting remains available in the CMS.

The API 37 emulator smoke test captured the [learner dashboard](screenshots/phase3-home.png), [exam palette](screenshots/phase3-exam.png), and [expired result in Dark mode](screenshots/phase3-result-dark.png).

## Offline Library

Sign in while connected, then open **အော့ဖ်လိုင်း မေးခွန်းများ**. Search by subject or topic, choose a difficulty scope if desired, open a pack to see its size, and download it. The same screen shows progress, retries, installed packs, storage use, Wi-Fi-only settings, and synchronization status.

Choose **လေ့ကျင့်ရန်** on an installed pack. Pick a topic, difficulty and count. Answers receive immediate local feedback and are queued for the server. Open the library's history, bookmarks or wrong-answer review while disconnected. A finished result remains accessible after pack deletion. **ယခု ချိတ်ဆက်ရန်** schedules synchronization whenever a connection is available. [Offline behavior and account policy](OFFLINE_SYNC.md)

## Ranked competitions

Open **အဆင့်သတ်မှတ် ပြိုင်ပွဲများ** from Home for active and upcoming events, current league, participation status and rankings. Review the Myanmar times, eligibility and scoring rules before entering. Ranked exams use the existing timed screen, palette, review marks and submission confirmation.

Results show verified points, answer counts, time, rank and Elo status. The profile shows league progress, achievements and history. Boards support Top 10, 50 and 100, nearby rank, archived weeks and rating seasons. Visible boards refresh every 20 seconds while the activity is resumed. Ranked participation requires connectivity.

