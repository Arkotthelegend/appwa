# Reed Android usability and performance audit

## Beta 54 rollout, December 23, 2026

Windows built `Reed-0.1.53-beta-hosted.apk` from `4a372ff` for `org.myanmarpractice.app.beta`, version code 54, targeting https://reed-v0z7.onrender.com/. Verified beta package and version, Firebase and Google configuration, and APK v2 signature matching the archived beta 51 certificate. Size 15,959,817 bytes. SHA-256 `457a6caaaaf48f54f7b99d1c6101e478ed9821cae65fc4c7d041c11d66ba440f`. Both [hosted sync endpoints](PHASE_PROGRESS.md#beta-54-rollout-december-23-2026) returned 200 after migration. End-to-end sync on a signed device and physical upgrade testing remain pending.

## Subject notes and profile themes, December 23, 2026

Windows debug 0.1.0 (1), working tree based on `e4c281f`. Debug assembly and unit tests passed. A read-only Medium Phone API 37 emulator passed all 11 GrammarScreensTest cases, including Myanmar vocabulary, dialogue, formula and section search. StudyNotesTest verified a simulated publication, image decoding from disk, recovery after interrupted sync, unchanged versions and archive removal. Profile screenshot capture timed out on the first run. Both StudyNotesTest cases passed in a separate rerun, including pixel brightness checks for the Premium profile in both themes. A signed physical device against the hosted API remains unverified.

## Android app text, December 22, 2026

Windows working tree based on `e4c281f`, Android debug 0.1.0 (1). Debug assembly and unit tests passed. On a read-only Medium Phone API 37 emulator, installed debug and test APKs with adb and ran `AppTextUiTest`. A simulated publication followed by an I/O failure retained the stored English and Myanmar tab overrides across cache instances. Compose showed both languages and returned to the bundled Myanmar label on reset. No physical device or live API sync test.

## Beta 53 rollout, December 22, 2026

Reverified the beta 53 APK for `d5dbf9d` with Android Build Tools 36.0.0 on Windows. The v2 signature passed and the delivery copy matched the SHA-256 in [phase progress](PHASE_PROGRESS.md#notes-redesign-december-22-2026). Phone checks below preceded the API rollout. Post-deploy checks covered public health endpoints, authentication boundaries and web assets.

## Notes redesign, December 22, 2026

On the Infinix X678B (API 34), signed beta 53 upgraded beta 52 in place. Reviewed the English UI in dark and light modes and restored dark mode. Checked the six-subject menu, Past Simple note and locked Direct Indirect exercise, Grade 11 Myanmar Drama answer, English dialogue turns and Grade 12 Q&A, Physics chapter previews and five revealed formulas, Chemistry definition and Grade 12 Economics definition in Myanmar script. No practice or exam entries were created by these checks.

The phone review and screenshots used the initial signed code 53 build before the plural resource and state type cleanup. See the [phase record](PHASE_PROGRESS.md#notes-redesign-december-22-2026) for the final APK.

Windows, working tree based on `9393cd3`. The beta 52 reader showed a chapter number without subject or grade, repeated reveal icons, and a page bar that started partly filled before any answers were opened. The new reader scrolls the complete heading with the content, keeps the page controls at the bottom and counts open answers. English dialogues separate speaker turns. Myanmar drama answers omit export markers at display time. The bundled sources are unchanged.

The catalog check covered 86 Grammar topics, 58 Myanmar lessons and 140 topics across English, Physics, Chemistry and Economics. Each catalog had unique IDs and no empty topic without exercises. The Myanmar data contained 49 answers with export markers.

On a read-only API 37 Medium Phone emulator, 11 distinct Compose checks passed across runs. The first run passed ten. The narrow menu test flagged a title on the remaining check. The final change gave the title the available row width and checked every painted line and last visible character at 320 dp with 130% text in English and Myanmar. Targeted reruns also passed Grammar paging, formula rendering with network access blocked and English dialogue reading. Other checks covered a long Myanmar answer at 150% text, restoring a Chemistry search after opening a later-page match, Premium exercise restrictions, and page-level reveal and hide. The title test and targeted reruns used successive debug builds.

## Beta 52 audit follow-up, December 22, 2026

Signed hosted 0.1.51-beta (52), Infinix X678B, Android 14 (API 34). The in-place update from beta 49 retained the signed-in account and existing practice session. Initial cold activity launch took 1,116 ms. Three subsequent cold launches via `am start -S -W` took 507, 399 and 455 ms, median 455 ms. These measure activity launch, not when the network cards became usable.

Today showed the active practice and Daily Exam schedule. Find packs listed subjects, offered Download all after loading and marked English Unit 1 part 1 downloaded (60 questions, 38 KB). Timed exam setup showed 120 available questions for Unit 1. One authorized unranked test switched answers immediately before submission. Confirmation showed one answered and zero unanswered. Result and History both showed 1/1 in 23 seconds. Returned to Today. The test result and downloaded pack remain on the account and phone respectively.

Subscriptions displayed packages, KPay and Wave controls, and disabled submission for an empty reference. No transfer or payment request was made. No ranked entry, deliberate network throttling or full connected debug rerun on beta 52. [Build record](PHASE_PROGRESS.md#beta-52-audit-follow-up-december-22-2026).

## Beta 51 audit, December 22, 2026

Windows, `9393cd3`, read-only Medium Phone API 37 emulator. The signed beta 51 MainActivity launched cold in 4,821, 4,130 and 3,161 ms under concurrent load. All 49 debug unit tests passed. The [audit](REED_AUDIT_9393cd3.md#android) describes the installation issue, emulator conditions and remaining physical-device checks.

Across AndroidJUnitRunner runs, 77 distinct debug checks passed. Three learner-dependent flows were skipped. A WebView update interrupted the initial run. Login rotation and recipient number copying passed together after dismissing a System UI timeout dialog that held focus.

## Android beta 51, December 22, 2026

Windows, API 37 Medium Phone read-only emulator, beta 51 sources. Reviewed the English dark and light Today previews. The default schedule now opens details from the card without a duplicate button. Daily Exam shares the Ranked competitions header and uses the calendar artwork. Today’s practice keeps daily statistics separate from the resume action. The green Timed exam control uses the stopwatch and opens setup.

Eight connected debug checks passed for Today actions and theme switching, offline resume priority, Ranked competitions navigation, competition scheduling, practice history, Grammar topic and exercise pagination and the large-text bilingual pagination regression. No physical phone, signed-in live exam or live reminder was tested. [Build record](PHASE_PROGRESS.md#android-beta-51-december-22-2026).

## Android beta 50, December 22, 2026

Windows, read-only Medium Phone API 37 emulator, beta 50 sources based on `459f63b`. The Today test now renders the real subject-first action order. Reviewed light and dark captures with a gold calendar, schedule row and green timer dial. The timed action opened exam mode. The Grammar topic and self-check tests passed. At 320 dp, 150% text and 120 pages, English and Myanmar navigation labels fit one line with every character visible. The selected page scrolled into view while both buttons remained reachable. The test measures the rendered line because Compose can report a paragraph spanning the whole available width.

Competition and history checks also passed. No physical-device or signed-in production session was used. [Build record](PHASE_PROGRESS.md#android-beta-50-december-22-2026).

## Beta 49 production rollout, December 21, 2026

The [production API and both Admin sites](PHASE_PROGRESS.md#beta-49-production-rollout-december-21-2026) are live on the beta 49 release sources. The Downloads APK still matches the [verified signed build](#hosted-beta-49-december-21-2026). No rebuild or Play Store release. Earlier isolated checks are recorded [below](#production-subject-order-december-21-2026).

Verify signed-in Free and Premium chapter access, Grammar notes and self-checks, Today, automatic practice sizing, Mathematics MCQ routing, chapter exclusions, Daily Exam reminders and compact layout, and an Admin order change on a physical device. Typed English practice needs published fill-blank content. No live scored exams were submitted.

## Production subject order, December 21, 2026

Rechecked both copies of signed beta 49 against the [recorded APK and certificate hashes](#hosted-beta-49-december-21-2026). No Android changes or new build. With the migrated disposable restore and API from `a4d9676`, Grade 12 Economics-combination subjects appeared in curriculum order. A local display-order change reached the learner subject list. Free Chapter 1 and later chapter restrictions, full-grant access and the Grade 12 Mathematics Chapter 2 and Economics Chapter 6 exclusions passed. The Free Grammar catalog had no exercise payloads. The Premium catalog had 2,527 exercises. The snapshot contained no published revisions tagged `fill-blank`.

These were isolated service checks. Live signed-in Free and Premium sessions, Admin-to-device ordering, typed content, Daily Exam reminders and physical-device checks remain open. [Production migration](PHASE_PROGRESS.md#production-subject-order-december-21-2026).

## Hosted beta 49, December 21, 2026

Windows build from the client practice changes based on `0938ffc`. [Reed 0.1.48-beta](../android-app/app/build/outputs/apk/beta/Reed-0.1.48-beta-hosted.apk) uses package `org.myanmarpractice.app.beta`, version code 49 and `https://reed-v0z7.onrender.com/`. Firebase, Google sign-in and payment reference submission were configured. APK SHA-256 `bf44ea0e0d98c665f008c6017372dee18eacf223644d6616dff38107011a86cf`. The v2 signature verified against the existing beta certificate `cfe2faa045282d4af4ce6be83b2e1f71da0247a05e66f4652998bae2538df5a0`.

The read-only Medium Phone API 37 emulator upgraded from beta code 40 to 49 in place and launched MainActivity cold in 3,697 ms. No live learner session or physical device was tested. [Production status](PHASE_PROGRESS.md#hosted-beta-49-december-21-2026).

## Client practice audit, December 21, 2026

On Windows, the working tree based on `0938ffc` produced debug 0.1.0 (code 1) and its test APK. SHA-256 for the app was `92B288BD163EFACF2827E94BB09A5FE2D3ADC4D4E10A611C63301D96AB7AC4E5`. All 47 JVM tests passed, including practice sizing, Mathematics selection, blank normalization and cache redaction. Android lint reported 0 errors, 74 warnings and 1 hint.

A temporary read-only API 37 emulator already contained debug code 40. After installing the matching APKs with debug downgrade enabled, an instrumentation launch timed out during startup. A repeat passed six Compose tests covering the Today actions and statistics, subject cards, chapter and type filtering, practice grading controls, Premium self-check pagination and the Free Grammar lock. A separate cold launch reached MainActivity in 6,929 ms. These are component checks and one emulator launch.

Physical phone testing, full signed-in navigation, offline resumption of a typed question, delivery under battery restrictions and denial of notification permission remain open. No signed beta or production rollout was performed.

## Compact home beta 48, December 18, 2026

Signed hosted [0.1.47-beta (48)](../android-app/app/build/outputs/apk/beta/Reed-0.1.47-beta-hosted.apk) from the Windows working tree based on fc9103c. APK SHA-256 7350BD758F8388186A9C44AD1B1837978BD7553FC7C505D09C9DE51386BCCCF7. The v2 signature verified and the certificate matched beta 47. Package org.myanmarpractice.app.beta uses https://reed-v0z7.onrender.com/ with Firebase, Google sign-in and payment references configured. Verified version 47 before installation, 48 after an in-place update, and a successful cold launch on the API 37 emulator. No live account or physical phone was tested.

## Compact home, December 17, 2026

Android 0.1.0 debug on Medium Phone API 37, Windows working tree based on fc9103c. Compose fixtures verified the avatar callback, Elo, theme switching, practice and exam actions, offline priority, navigation and photo controls without a sharing switch. At 320 dp a long mixed-script name left room for the score and toggle. [Light preview](evidence/2026-12-17/reed-light-today.png) · [Dark preview](evidence/2026-12-17/reed-dark-today.png). The name and score are sample data. A signed-in physical-device check of live photo and Elo loading and switching from Account Settings to Profile remains open.

## Exam submission, December 16, 2026

The original review of `4f125a5` found a possible race between rapid changes, refreshes and voluntary submission. Beta 47 serializes writes per question, retains the newest edit and waits for pending writes on Finish. It retries failed writes and reconciles mismatches with the API. The timer continues and only server-saved answers count at expiry. The queue is in memory and cannot recover unsent changes after process death.

Source [ffa24a9](https://github.com/AungPhyoeNaing/reed/commit/ffa24a97b67fc60537f9a7954b254928049f0f0f). Signed hosted [0.1.46-beta (47)](../android-app/app/build/outputs/apk/beta/Reed-0.1.46-beta-hosted.apk), 16,016,871 bytes, APK SHA-256 `EE94A27476FB13FEB7032192313A443CF49D5092C16DCD6AA005DEA0BCF576F3`. Signature scheme v2 verified against the beta 46 signer. Package `org.myanmarpractice.app.beta` targets `https://reed-v0z7.onrender.com/` with Firebase, Google sign-in configuration and payment reference submission enabled. Debug lint completed with 68 warnings and no errors.

Windows debug unit tests passed 43/43. Four new tests cover a blocked first save and independent question, retries and explicit clearing, reconciliation with reordered option lists, and switching sessions. [PostgreSQL and release checks](PHASE_PROGRESS.md#exam-submission-december-16-2026). Verify rapid changes followed by immediate submission on a physical phone with a slow connection. The separate dependency and performance findings remain open.

## Staff replies, December 15, 2026

Windows verification of [build 46](PHASE_PROGRESS.md#staff-messages-december-15-2026) from `44ba2ff` confirmed package `org.myanmarpractice.app.beta`, version `0.1.45-beta`, API `https://reed-v0z7.onrender.com/`, Firebase and Google sign-in settings present, payment submissions enabled and APK Signature Scheme v2 verified. The certificate SHA-256 matches build 45 (`cfe2faa045282d4af4ce6be83b2e1f71da0247a05e66f4652998bae2538df5a0`).

On a temporary API 37 Medium Phone emulator, an in-place install of signed beta 46 over a signed rebuild of beta 45 succeeded. Package Manager reported version code 46 and MainActivity resumed. Gradle cleared previous APK copies in the build output folder. The build 44 copy was restored with its original hash. The [build 45 rebuild](../android-app/app/build/outputs/apk/beta/Reed-0.1.44-beta-hosted-rebuilt.apk) from `466a6cd` has a different SHA-256 (`1DD67E215E5CD03EDD22003FE35F020B94D9B60D01C908F34F60E628BA5B2A66`) from the original recorded in the phase history.

Local Android debug 0.1.0 (1), working tree based on `3a9ca4c`, Medium Phone API 37 emulator. All eight SupportChatUiTest checks passed, including form retry, draft retention after reopening, reply refresh and large Myanmar text. Six of seven PaymentReferencesUiTest checks passed together, including labeled replies and hidden blank feedback. Android denied clipboard access while a System UI dialog held focus. After dismissing the dialog, the clipboard check passed in isolation.

Physical device checks remain open. Sign in, send a ticket, answer it in Admin and reopen the panel. Check the green and red reply panels in Payment history and My reports in both themes and languages.

## Premium and competitions, December 15, 2026

Windows release verification for `466a6cd` confirmed `org.myanmarpractice.app.beta`, version `0.1.44-beta`, code 45, hosted API `https://reed-v0z7.onrender.com/` and enabled payment submissions. APK Signature Scheme v2 passed with the same certificate as build 44 (`cfe2faa045282d4af4ce6be83b2e1f71da0247a05e66f4652998bae2538df5a0`). Physical-device upgrade and signed-in checks remain open. [Release record](PHASE_PROGRESS.md#premium-and-wallets-december-15-2026)

Debug working tree based on `3a8f732`, Android 17 API 37 emulator `emulator-5588`. Direct AndroidJUnitRunner execution passed all 13 tests in `PaymentReferencesUiTest` and `HomeNavigationTest`, including the Wave recipient and quote, copying the number, reference retry and tapping the Study competition card. These checks used fixtures.

Before rollout, check the signed-in Profile card on free, time-limited and unlimited accounts in both languages. Check each wallet against a verified recipient. Confirm a method change clears the previous reference and the CMS shows the matching provider. The Study card should open the existing hub with Daily Exam, rankings and additional scheduled events.

## Practice regression checks, December 15, 2026

The client screenshot shows Grade 12 Mathematics chapters 10 and 11 immediately after 1. The old-question import leaves chapter numbers unset for access control. Android now uses the displayed number for ordering while keeping each topic's lock status.

Device checks pending on the patched build

1. Open **Old questions → Grade 12 Mathematics** online and in a downloaded pack. With the reported catalog, verify 1, 3 through 9, 10, 11 and unchanged locks.
2. Pause an online Premium-only practice session, revoke access on a test account and resume from **Today**. Verify that the access screen opens and Back returns home. Resume from history and end the session. Verify that results open even when no question is readable.

## Notes menu icons and card wrapping, December 14, 2026

Updated `NoteSubjectCard` (`GrammarScreens.kt`) to wrap long titles and the `Offline · Free` (`အော့ဖ်လိုင်း · အခမဲ့`) badge using `FlowRow`, and added six dedicated gold-and-charcoal 3D WebP icons (`reed_3d_note_*.webp`) for Grammar, Myanmar, English Dialogues & Q&A, Physics, Chemistry, and Economics. All `33/33` Android JVM unit tests, `:app:lintDebug`, and `7/7` `GrammarScreensTest` tests on `emulator-5588` passed, including `notesMenuKeepsLongTitlesAndOfflineTagsReadableAtNarrowWidth` at `320.dp` width and `1.3f` font scale in both English and Myanmar. Built signed hosted Private Beta [Reed-0.1.43-beta-hosted.apk](../android-app/app/build/outputs/apk/beta/Reed-0.1.43-beta-hosted.apk) (`org.myanmarpractice.app.beta`, `0.1.43-beta (44)`, `15,707,391` bytes, APK SHA-256 `6DEE117C6DDCB00791D15AC3D50B8DAE628587AF01D4FA4528A403D81A41CDD7`, `apksigner` v2 verified `CN=Reed Private Beta, O=Reed` cert SHA-256 `cfe2faa045282d4af4ce6be83b2e1f71da0247a05e66f4652998bae2538df5a0`, `API_URL = https://reed-v0z7.onrender.com/`).

## Subject notes, December 13, 2026

Windows working tree based on `3d3de66` / commit `38cf493`, built as signed hosted Private Beta [Reed-0.1.42-beta-hosted.apk](../android-app/app/build/outputs/apk/beta/Reed-0.1.42-beta-hosted.apk) (`org.myanmarpractice.app.beta`, `0.1.42-beta (43)`, `15,604,877` bytes, APK SHA-256 `7933EFC858E5DF0B293397E7A9E68D0737D5319C9791CC68F5E9F8E43BE51D2E`, `apksigner` v2 verified `CN=Reed Private Beta, O=Reed` cert SHA-256 `cfe2faa045282d4af4ce6be83b2e1f71da0247a05e66f4652998bae2538df5a0`, `API_URL = https://reed-v0z7.onrender.com/`) and hosted debug `0.1.42 (43)` (`Reed-0.1.42-debug-hosted.apk`, SHA-256 `D9A5103CCFFFF7FCDE4115BFCC56AC8D7FAEAAB61470E97E48A4A6B6C2414E4D`). All `33/33` Android JVM unit tests and `15/15` targeted instrumentation tests passed on `emulator-5588` (`Medium_Phone_API_37.0`), including `GrammarScreensTest#subjectNotesSupportGradeSwitchingKaTeXFormulasEconomicsAndDialogues` verifying NotesMenu cards, Physics G11→G10 grade/section switching and offline KaTeX formula rendering, Economics G12 fallback, and English Dialogue reading without an empty Self-check tab. Physical phone install and live hosted sign-in check remain pending phone reconnection.

## LaTeX formula rendering, December 13, 2026

Windows working tree based on `3d3de66`, verified on read-only `emulator-5588` (`Medium_Phone_API_37.0`, Android 17) and prepared as hosted debug `0.1.42 (43)` (`Reed-0.1.42-debug-hosted.apk`, API origin `https://reed-v0z7.onrender.com/`, SHA-256 `B8573DD97C7C6A7FE80CE70A9ED45AC69AEF3B89E9995D672517EFB5554A635A`). All `32/32` Android JVM unit tests across 9 suites and `:app:lintDebug` passed, and `:app:assembleBeta` (`0.1.42-beta (43)`, unsigned) passed `lintVitalBeta`.

All `14/14` targeted instrumentation tests passed on `emulator-5588`: `LearningScreensTest#offlineMathPhysicsAndChemistryRenderAndAllowAnswerTaps`, `LearningScreensTest#formulaRendererHandlesMatricesMyanmarDisplayMathLongEquationsThemeFallbackAndReuse`, `OfflineRoomTest#chapterOnePracticeHasNoOfflineQuotaAndLegacyPacksAreLocked`, `5/5` `GrammarScreensTest`, and `6/6` `HomeNavigationTest`. Verified checks include offline KaTeX font loading (`blockNetworkLoads = true`), Math fractions/roots/trigonometry/display matrices, Physics vectors/deltas, Chemistry `mhchem` equations, `_{2,}` answer blanks, mixed Myanmar+English multi-formula sentences, narrow-screen (`260.dp`) width scaling without clipping, dark-to-light theme text color updates, `FormulaViewPool` height shrinking on reuse, malformed LaTeX `.katex-error` fallback alongside valid sibling formulas, and clickable answer rows. Physical phone installation, live hosted sign-in after deploying the Render API, and signed beta distribution remain unverified.

## Myanmar notes, December 13, 2026

Windows local working tree based on `3d3de66`, debug 0.1.0 (1), APK SHA-256 `A769D72FDD20AF82F4F11FEC826F7A64569C48D8F01E5B19E0EC51FD1B115907`. All 28 JVM tests passed. The complete five-test `GrammarScreensTest` suite passed on a read-only API 37 Medium Phone emulator after correcting two test assumptions about Myanmar numerals and scrolling to the fifth card in a lazy list.

Checks covered both Notes entry cards, English Grammar search and pagination, Grade 11 default selection, switching grades without profile writes, category visibility, revealing a real bundled definition, restoring the list, Grade 12 figures of speech and the Myanmar ရေသည် card count. The local build uses the loopback API. Hosted sign-in, physical devices and release packaging remain unverified.

## Chapter practice, December 13, 2026

Windows working tree based on `3d3de66`, debug 0.1.0 (1), local API origin `http://127.0.0.1:3000/`. APK SHA-256 `BA9CD496EAF28269AA1000EB7039835C83D15D17F34D540CADC1C9AD859F4110`. Debug app and instrumentation APK assembly passed, along with 27 JVM tests including offline bank, topic, type and subsection matching.

Four targeted instrumentation tests passed on a read-only Medium Phone API 37 emulator. They covered showing and hiding the Old questions navigation item, selecting Chapter 1 and Single choice, checking the disabled typed blank option, selecting 1.1, 1.2 and Whole chapter while excluding a true/false-only subsection, preserving the multi-chapter exam footer, and offline Chapter 1 access with legacy pack protection. The UI tests used fixtures. Hosted sign-in, live profile changes, Myanmar layout on a physical device and refreshed production downloads remain unverified.

## Practice grade shortcuts, December 11, 2026

The API 37 Medium Phone emulator verified the three grade buttons, theme switching, offline resume priority, and that the subject cards share rows and open the tapped subject. [Today preview](images/practice-grid-2026-12-11/today.png) · [Subject cards preview](images/practice-grid-2026-12-11/subjects.png)

## Today tab, December 9, 2026

The Daily Exam card refresh uses a gold header with a larger stopwatch. The schedule and action sit below on the theme’s reading surface. An English fixture on the API 37 Medium Phone emulator showed the card in both themes. [Updated light preview](images/today-2026-12-09/daily-exam-light.png) · [Updated dark preview](images/today-2026-12-09/daily-exam-dark.png)

The API 37 Medium Phone emulator displayed the Daily Exam card and practice controls in both themes. The preview used an English fixture with six of ten daily questions answered. [Light preview](images/today-2026-12-09/light.png) · [Dark preview](images/today-2026-12-09/dark.png)

## Interactive image previews

The profile photo and Premium cover open fitted to their preview. Learners can use pinch, double-tap or the labeled zoom buttons and drag an enlarged image. Reopening a preview restores its initial fit. [Verification](PHASE_PROGRESS.md#android-chat-language-and-image-zoom)

## Profile photo preview

On December 3, 2026, Android added a preview action to the saved picture in Account → Profile. The modal fits the saved image within the screen and can be closed from the preview. The avatar action has an English and Myanmar accessibility label. The local check covered the saved photo online and offline, the default profile state, and the separate editing controls. [Verification](PHASE_PROGRESS.md#android-profile-photo-preview)

On the signed-in Infinix X678B, build 0.1.27 displayed the saved picture at 816 pixels high from a 222-pixel avatar. The Myanmar Close button and Android Back both returned to the profile. The same build opened a Premium package cover and disabled the send control for an active, owned plan. [Production verification](PHASE_PROGRESS.md#android-image-previews-and-purchase-lock-production-rollout)

## Looping study loading

On December 2, 2026, the full-screen wait shifted to a repeating hover and tilt with three orbiting lights. The animation shares a single phase so its motion repeats smoothly. The remaining text gives encouragement and shows loading status. Android’s animation setting controls whether the illustration moves. [Verification](PHASE_PROGRESS.md#looping-study-loading)

## Full-screen study break

On December 1, 2026, the app-wide wait replaced its small dialog with a full-screen scene. The study bot floats and tilts above a recall challenge with an optional hint. The learner can return to the previous screen, and a completed or failed request closes the study break immediately. The scene uses the existing two-second threshold and keeps the bot still when Android animations are disabled. [Learner guide](ANDROID_APP.md#longer-loading-waits) · [Verification](PHASE_PROGRESS.md#full-screen-study-break)

The Android API 37 emulator captures show the screen extending behind the system bars in both languages. The progress status uses a polite accessibility announcement, with the challenge and hint available as interactive text. [Original-palette emulator captures](screenshots/2026-12-01-full-screen-study-break.jpg)

The theme follow-up uses Reed’s shared canvas, panel and text colors. The dialog also switches its system-bar icon appearance with the app theme. [Theme verification](PHASE_PROGRESS.md#study-break-theme)

## History navigation

On November 29, 2026, History moved session type into a horizontal tab row and added a horizontal time filter row. The results list scrolls independently beneath them. Offline practice history uses the same time controls for saved sessions. A focused test exercised the online layout with fixture sessions on the Infinix X678B. [Learner guide](ANDROID_APP.md) · [Build and verification](PHASE_PROGRESS.md#android-history-filters)

## Question setup without difficulty

On November 28, 2026, practice and timed exam setup dropped the difficulty controls. Learners choose a subject and chapters, then set the question count or exam duration as applicable. Offline pack search uses the subject or topic. Offline practice setup uses topic and question count. [Learner guide](ANDROID_APP.md) · [Verification](PHASE_PROGRESS.md#question-difficulty-removal)

## Focused mobile navigation

November 28, 2026. The screen review traced entry points, the first visible action, related content, and where Back leads across Today, Study, Account, sign-in, practice and timed exams, results, history and collections, offline practice, rankings, and support.

| Area | What made the screen work harder | Navigation change |
| --- | --- | --- |
| Today and Study | Recent sessions competed with the next study action. Study used large cards for links with similar importance. | Today previews one recent session and links to full history. Study shows a compact menu with a direct History entry. |
| Account | Profile stats, chat, account actions, and settings all shared one scroll position. | Profile, Settings, and Support are separate tabs. Access and Leaderboard appear above the profile statistics. |
| Offline library | Learners had to scroll past installed packs and transfers to find search, then past search results to reach sync or Wi-Fi controls. | Downloaded, Find packs, and Manage each have a stable tab. Basic offline practice shortcuts remain on Downloaded. |
| Progress and results | Summary numbers, topic breakdowns, recent results, and expanded question details were stacked together. | Progress has Summary, Topics, and Results. A completed session opens on Summary. In Questions, a picker and Previous and Next move through one answer at a time. Back from a past result returns to the list that opened it. |
| Competitions | Event entry, standings and league information competed for attention. | Events and Rankings have separate tabs. Opening a detail and returning restores the hub section. |
| Help | FAQs, the ticket form, and staff replies shared one long screen. | Topics, New request, and Requests are independent tabs. Request support from a chat reply opens the form directly. |

Section tabs stay visible while their content scrolls, and each tab keeps its own position and inputs when switching. Chat, history, question collections, standings, chapter lists, and long question content still use scrolling where it serves a single task. Review of those screens covered their existing filters, paging, or fixed actions. [Learner guide](ANDROID_APP.md) · [Support guidance](CUSTOMER_SUPPORT_AI.md)

The local API 37 emulator verified that the result’s Questions tab remains visible while its contents scroll, that the missed-question filter survives switching tabs, and that Previous and Next select a single answer to review. The capture uses sample content. [Question review capture](screenshots/2026-11-28-question-review-tabs.png) · [Build and verification](PHASE_PROGRESS.md#focused-android-navigation)

## Delayed study encouragement

Hosted debug 0.1.16 shows an encouragement and a short recall prompt in the learner’s selected language after a two-second wait. The app-wide prompt can be dismissed during loading. Inline prompts for downloads and answer sync leave their status and controls on screen. The November 28 device run exercised the prompt timing and dismissal on Android 14. [Verification](PHASE_PROGRESS.md#delayed-study-encouragement)

## November 20 audit baseline

November 20, 2026 · Android debug 0.1.9 (10), Windows working tree based on `8b447bc`. This review covers the learner APK. Observations about task complexity are an engineering walkthrough. Representative learner completion rates still need a usability study.

## Where learners spend effort

| Component | What the learner encounters | Priority and proposed change |
|---|---|---|
| Launch and welcome | A fresh Activity with system animations enabled waits 940 ms for the illustrated introduction. Disabled animations skip it. This delay precedes interaction even on a fast device. | **High for frequent users.** Show the introduction once per installation or allow interaction as soon as the login/home state is ready. Measure time to the first usable control. |
| Login and registration | One scrollable form supports both modes. Sign-up adds password confirmation. The email keyboard, Next action, password visibility and retained draft help on rotation. A large banner and keyboard compete for the same vertical space. | Keep registration secondary. Test a first-time Myanmar reader finding Submit with the keyboard open and a password manager filling the form. |
| Today | Start practice is prominent and recent sessions are capped at three. An active exam, active practice and downloaded session can bring several resume/start actions onto one screen. An active exam takes precedence when connected. | Keep the primary resume action. Group alternate starts under one secondary action when a session is active. Keep the subject name visible so learners recognize their work. |
| Navigation, header and Back | Today, Study and Account give the app three stable destinations. The navigation rail appears in short landscape windows. Secondary routes are rebuilt from screen state. Several Back paths go directly home, and the handler declines Back while the app is busy. | **High.** Preserve the entry screen and scroll position on drill-downs. Allow leaving read-only loads while retaining protective confirmation for an active exam or an unsaved action. |
| Subject, chapter and setup | An ordinary practice start passes through subject, chapters, then setup. An empty chapter selection already includes all chapters. The pinned Continue action helps on long lists. Number selection introduces a modal wheel and a second confirmation. | **High for new learners.** Offer one-tap practice with sensible defaults after subject selection. Keep chapter, count and difficulty available as customization. Show the effective chapter scope in plain language. |
| Practice question and diagrams | Answer choices, save, grading feedback, explanation, bookmark, report and pause serve different jobs on one screen. A pinned Save/Next action helps prevent accidental grading. Online and offline image decoding runs on IO. | Keep the question, choices and primary action together. De-emphasize report/bookmark visually while preserving their accessible labels. Exercise missing images, slow images and long Myanmar explanations. |
| Timed and ranked exam | Selection saves a server response. During a pending save, the shared busy flag prevents another choice and Back. The timer, question palette, mark action and submission add genuine exam complexity. | **High on slow connections.** Show a per-answer saving state. A future change allowing continued input needs ordered writes and safe handling of expiry. Keep timed exams quiet. |
| Results and review | Score, counts, retry missed questions, filters and expandable answer details support review. The result screen creates every visible-filter match in a scrolling Column even when details are closed. | Keep the score and retry action at the top. Use a lazy list with stable item IDs for long reviews. Compare time to first score and scroll frame times with long, image-rich sessions. |
| Progress, history, bookmarks and wrong answers | Today’s three recent entries lead naturally to full history. Study groups the review tools. Separate offline collections have similar labels, and paginated collections append to eagerly composed lists. | Preserve the short Today preview. Label device-only collections close to their titles. Virtualize accumulated history and collection rows. |
| Offline library, downloads and sync | The library combines installed packs, active transfers, search and filters, downloadable packs, history, bookmarks, review and sync. A returning learner may need only one installed pack. Progress, cancel/retry and local-result sync labels are valuable. | **Highest information density.** Lead with resume/installed packs. Separate browsing available packs from using downloads. Keep failed transfers and actionable sync conflicts visible without opening a settings section. |
| Competitions, rules, leaderboard and ratings | The hub branches into event details, rules, profile, history, ratings and the board. A podium repeats the top ranks conceptually, but the remaining rows exclude those displayed in the podium. | Keep event entry and rules together. Make profile/history secondary. Keep the distinct Account shortcut only if leaderboard use warrants it. The board composes all loaded rows. |
| Account, profile, access and settings | Profile, daily progress, leaderboard, access, reports, support chat, Help, settings and sign-out share a tab. Daily goal information also appears on Today. Access and payment reviews describe different stages of the learner’s entitlement. | Keep progress on Today and account identity/access on Account. Keep staff payment review distinct from active access. Retain the sign-out confirmation. |
| Reports, staffed help and tickets | Learners can report a question, request support, open chat and inspect existing tickets. “My reports” and support requests both sound like places to look for a reply. | Use task-specific labels at the entry points, such as “Report this question” and “Get help with my account”. Show where the reply will appear immediately after submission. Keep Help reachable offline. |
| Support chat | The conversation uses a lazy list, a fixed composer and accessible send control. The empty view offers suggestions. Daily AI Assist has a separate opt-in with a regular-chat-first reminder, a credit balance and a blue active state. In a very short window with the keyboard open, the toolbar and switch disappear. The input label identifies AI Assist while it is active. | Keep direct Account and Help entrances. Avoid adding a third entrance. Test discovering history and changing mode after dismissing the keyboard. Preserve the draft during recoverable failures. |
| Shared controls, theme and accessibility | Headings, live error announcements, labelled controls, minimum-height action rows, wrapping groups and responsive gutters help. Picker labels can ellipsize after two lines. The numerical wheel adapts to text height, but exposes only three rows inside a dialog. | Check full TalkBack traversal and switch access, particularly the wheel, palette and modal dismissal. Check selected/focused/disabled states in both themes. Text and icons should continue to convey every audio event. |

## Compatibility and performance boundaries

### Three examples of avoidable repetition

1. **Practice or exam is chosen twice.** Today has separate practice and timed-exam actions. Session setup shows a mode selector again. Keep the initial choice visible as a summary with an optional Change action. Preserve a deliberate way to switch modes.
2. **Daily goal appears on Today and Account.** It helps answer “What should I do next?” on Today. On Account it pushes Help, access and settings farther down. Test replacing the second card with a link to Progress.
3. **History, bookmarks and wrong answers exist at two scopes.** The installed-pack versions operate on local data and matter when disconnected. Use “On this phone” next to those headings and keep that distinction when returning from a result. Removing all duplicate entry points would make recovery harder.

### Error handling and readability

The global error mapper groups HTTP 400 and 401 under invalid selection, most 403 responses under competition eligibility and 410 under expired exam. A learner receiving one of those statuses outside the corresponding flow can act on the wrong advice. Map errors to the current operation or structured server code, particularly in chat, access and practice setup. Preserve the inline error and retry controls already present.

Diagrams have an accessible description, fall back to the diagram’s alternative text when loading fails, and render with a 300 dp height cap. Check a dense diagram on a small phone: useful alternative text and the ability to inspect small labels matter more than a larger decorative header. The login banner hides below 400 dp available height. Login clears the password immediately after submitting, which increases the effort of recovering from a transient failure. The report dialog has a scrollable body, labelled radio rows with a 48 dp minimum and an inline error. Include it in keyboard and large-text checks.

The build supports Android API 26 and above. Resource sets cover Myanmar and English. Orientation changes and short landscape layouts have explicit handling. Home content is capped at 880 dp and secondary screens at 680 dp. Wide tablets gain margins but most tasks remain single-column. OS eligibility alone cannot establish usability for most learners.

The most important network delay is interaction blocking. Dashboard loading checks the active exam first, then waits for concurrent practice, summary and history requests before presenting their combined update. A slow request can hold back faster results. This is independent of drawing speed. The main scrolling wrapper eagerly composes its children. Offline packs, leaderboard pages, collections and result reviews are the strongest candidates for frame profiling as data grows. Chat already uses lazy composition.

For release acceptance, prioritize a low-memory physical phone near the minimum supported OS, a current mid-range phone, and a tablet or split-screen window. Exercise large text and display scaling together, both languages, TalkBack, slow or interrupted connections, and an image-heavy completed session. Ask first-time learners to start practice, resume offline, find a wrong answer and locate a staff reply without guidance. Record completion, wrong turns and time to recover.

## Measurements on build 0.1.9

The debug APK targets API 36, sets API 26 as the minimum, and packages native libraries for arm64-v8a, armeabi-v7a, x86 and x86_64. The English and Myanmar string files each contain the same 469 resource identifiers. This checks resource availability. Glyph shaping, truncation, translations and interactions still need review in context.

The API 37 Medium Phone emulator ran at 1080 × 2400, 420 dpi, 2 GB configured RAM and four virtual cores. With Gradle finished, three force-stop launches measured 7.403 s, 7.397 s and 6.940 s using Android Activity Manager. Median launch was 7.397 s. This measures Activity launch on this machine, not time until the learner can start practice. The fixed welcome delay is a separate source-code observation.

After resetting Android frame statistics, three cycles of opening and dismissing the keyboard on the login form produced 51 app frames. Android flagged all 51 as janky, with a median of 250 ms and a 95th percentile of 450 ms. This is a reproducible concern on this emulator run. Debug code, emulated graphics, keyboard transitions and host scheduling all contribute. A separate swipe-only sample produced just one frame and is too small to interpret. No instrumented trace attributes the stalls to a specific composable. A physical-device profile of a release-like build is the next performance check.

The Android build passed all 14 unit tests, including contrast checks for the palette, status tones and exam timer. Lint completed with 25 warnings. Selected UI tests exercise 320–360 dp components, both languages, font scales up to 1.6 for selected components, home rail and bottom navigation, multiple-choice semantics, picker confirmation, offline controls, chat and ticket history. These fixtures do not constitute a complete end-to-end hosted session.

### Sign-in checks

**Rotation finding.** Of 28 selected instrumentation tests, 27 passed. The remaining test timed out waiting for the software keyboard after tapping the password field following rotation. It failed again at 160% system text with the software keyboard explicitly enabled. A separate landscape check on the running login screen found both fields and successfully opened the keyboard on the email field. The issue is narrower than a general landscape keyboard failure. Reproduce rotation while continuing an already-started password and capture focus/insets transitions on a physical device before signing off.

**Portrait visual check.** The Myanmar sign-in screen on the medium emulator showed the email field, password field, submit and create-account controls together with the keyboard closed. The brand banner occupies roughly one sixth of the display height. The disabled submit label is visually subdued. This capture establishes the resting portrait layout only.

### Practice audio verification

Build 0.1.9 adds three packaged PCM cues: regular practice start from setup (217 ms), bookmark saved (144 ms) and bookmark removed (136 ms). The existing correct, incorrect and completion cues remain available. The player preloads samples, respects the Practice sounds preference and normal ringer mode, and collects events only while resumed. Each new cue follows a successful action. The emulator ran without audio output, so speaker loudness, timbre and balance with TalkBack still need a listening check.

## Premium Gold

The November 27, 2026 pass gives the daily goal and the primary practice action one shared surface. Other session actions form a list, and the current Elo rating retains its own line when available. Subject and chapter selection retain their published-content and entitlement rules. The catalog's subject and chapter records provide names and IDs. Learners can see measured accuracy by subject and chapter in Progress.

Timed exams show the countdown, answered count and question list together. That area stays above the scroll on taller displays at standard font sizes. It joins the scroll on shorter displays and at larger font sizes. Regular practice keeps its fixed bottom action and announces grading with text and symbols. The results summary pairs the existing score, accuracy and time with an accuracy ring when there is room.

Shared Compose styles cover light and dark themes, offline fonts, forms, progress indicators, dialogs, and error panels. Account access groups active grants by entitlement. The leaderboard uses a gold, silver and bronze podium with divider-separated standings. Chat retains labelled bubbles, a keyboard-aware composer and its existing pending, error and offline states. Payment plan selection and manual receipt submission live in the separate payment portal. [Learner guide](ANDROID_APP.md) · [Font packaging](ANDROID_BUILD.md#bundled-fonts) · [Payment flow](PAYMENT_SYSTEM.md)

The revised local debug build passed 33 API 37 emulator tests, including touch-driven sign-in rotation and the exam header at 160% text size. Three seeded API flows skipped. Visual review covered the running Myanmar sign-in screen in dark mode and a light-mode result fixture with a Myanmar question. The screenshots show the reviewed layouts. [Myanmar sign-in](screenshots/2026-11-27-premium-gold-sign-in.png) · [Practice result fixture](screenshots/2026-11-27-premium-gold-result.png) · [Build and test record](PHASE_PROGRESS.md#premium-gold-android-presentation)

## Dark mode refresh

The November 28 follow-up uses Binance-inspired yellow actions and neutral charcoal surfaces throughout Android. Hosted debug 0.1.15 passed all 15 unit tests and was visually reviewed on the authenticated Today screen after an in-place update on the Infinix X678B. [Palette verification](PHASE_PROGRESS.md#binance-inspired-android-palette)

On November 28, 2026, the Android dark theme adopted a slate palette and a softer gold for actions and selected states. Solid surfaces carry questions and lists. The Today practice card, prominent banners and learner navigation use translucent gradients with edge highlights. The theme toggle has a recessed treatment within its existing touch target. [Learner guide](ANDROID_APP.md) · [Build and test record](PHASE_PROGRESS.md#premium-gold-dark-mode-refresh)

The local preview passed 19 UI tests on the Infinix X678B running Android 14. Visual review covered the running Myanmar sign-in screen and an English Today fixture with sample progress. The Today fixture also exercises the practice action in dark and light mode. Signed-beta acceptance remains open. [Today capture](screenshots/2026-11-28-premium-gold-dark-today.png) · [Build and test record](PHASE_PROGRESS.md#premium-gold-dark-mode-refresh)

Hosted debug 0.1.14 (15) upgraded the existing hosted debug app in place on the same phone and cold-launched successfully. [Hosted build record](PHASE_PROGRESS.md#premium-gold-dark-mode-refresh)

## Source trail

[Theme tokens](../android-app/app/src/main/java/org/myanmarpractice/app/PracticeTheme.kt) · [English and Myanmar typography](../android-app/app/src/main/java/org/myanmarpractice/app/PracticeTypography.kt) · [Shared buttons, panels, progress and dialogs](../android-app/app/src/main/java/org/myanmarpractice/app/StudySurfaces.kt)

[Navigation and startup](../android-app/app/src/main/java/org/myanmarpractice/app/MainActivity.kt) · [Practice, setup and results](../android-app/app/src/main/java/org/myanmarpractice/app/LearningScreens.kt) · [Network and input state](../android-app/app/src/main/java/org/myanmarpractice/app/PracticeViewModel.kt) · [Offline library](../android-app/app/src/main/java/org/myanmarpractice/app/OfflineScreens.kt) · [Ranked play](../android-app/app/src/main/java/org/myanmarpractice/app/CompetitionScreens.kt) · [Chat](../android-app/app/src/main/java/org/myanmarpractice/app/SupportChatScreen.kt) · [Help and access](../android-app/app/src/main/java/org/myanmarpractice/app/AccountAccess.kt) · [Shared controls](../android-app/app/src/main/java/org/myanmarpractice/app/SelectionControls.kt)
