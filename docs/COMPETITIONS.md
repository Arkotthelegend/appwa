# Ranked competitions

An official daily event opens at the time set by staff and closes at the following midnight in Asia/Yangon. The API defaults to 00:00 when no opening time is supplied. A verified Firebase account may enter one official sitting per event. The default sitting is 20 minutes. The admin can select the first 20 approved questions on a page as a starting point or choose and order 1–50 explicitly. Capacity defaults to 100 with a configurable limit of 1,000 (`2–1000`). An event may require a minimum number of completed online practice sessions with at least one saved answer.

Publish an event draft to freeze the ordered revision IDs and their SHA-256 checksum. All entrants receive the same revisions, order, time allowance and scoring rule. Select approved and published questions from the ranked bank. Future CMS revisions apply to future events. The same set of revision IDs cannot be used for two official events in the same Myanmar week, even if the order changes.

For the **Daily competition** template, registration closes one sitting before midnight so each learner receives the full allowance, and Reed keeps at most one non-draft/non-cancelled **Daily** event per Myanmar calendar date. For the **Scheduled competition** template, set the date, opening time (`opens`), optional last entry time (`entryCloses`), and closing time (`closes`) in Myanmar time (`opens < entryCloses <= closes`). Multiple non-daily **Scheduled competition** events can run on the same Myanmar date (for example, morning and evening windows). Publish before the opening time. New entry stays open from the opening time until `entryCloses` (or `closes` when `entryCloses` is omitted), while existing entrants can continue answering and submit until `closes`. A late entrant gets the shorter of the configured exam duration and the time left until `closes`. Free and Premium learners can join these scheduled events. An optional practice prerequisite and the event capacity still apply.

When a session expires, the server grades the last selections it saved. The learner can reenter an existing sitting to resume the same exam. An empty sitting may have a verified daily score but does not earn weekly participation, Elo, or achievements. Scores may be negative under a penalty rule.

Ordinary practice and Pressure Exam still update learning statistics. Competitive sittings have their own history and cannot create learning progress or offline packs. Ranked results always hide the answer key and explanations, including after the event.

## Administration

Use **Create daily ranked competition** on the Admin Dashboard or Competition desk for a daily draft with a configurable opening time, chapter or article filter, and ranked import. [Daily maker guide](ADMIN_CMS.md#daily-ranked-competition-maker)

1. Create a season with nonoverlapping Myanmar dates. The end date is exclusive. Set starting Elo, K, and five ascending league thresholds.
2. In Questions, create and submit a question with the Ranked checkbox enabled. As a Superadmin, choose **Approve and publish** to complete your own submission. As an Admin, have a different reviewer approve your submission before publication. Use a dedicated protected question bank with material that has not circulated publicly.
3. Open Competitions and create a draft. Select the season, Myanmar date, template, subject, duration, capacity (`2–1000`), eligibility and scoring. For a scheduled event, enter opening and closing times on the same Myanmar date and, optionally, an earlier entry cutoff time. Search existing ranked questions by prompt, select the approved revisions, preview the exact order and publish.
4. Review participant scores and signals during the event. Invalidate a fraudulent verified result with a recorded reason before pairing. If a defective question affects the whole field, cancel the event before pairing. Cancellation voids all results and closes any remaining sessions. A cancelled day can be replaced only if the cancelled event had zero entries.
5. Use Reconcile once the event closes to process any expired sittings, lock the verified field, and apply Elo. Retry safely if a batch or connection stops. Pairing is the cutoff for invalidation and cancellation. Final scores and Elo history are immutable through the API.

Open a saved event and expand **Elo calculations** (**Elo တွက်ချက်မှု**) for rating changes. Expand the audit history (**စီမံမှု မှတ်တမ်း**) for the event checksum and administrative actions.

Staff with `competition.manage` can manage events. Creating protected drafts also requires question creation permission. The append-only admin audit log records the actor and action for approval and publication, including Superadmin self-approval. [Question review](ADMIN_CMS.md#questions-and-approvals)

### Import questions from GitHub or JSON

You can bulk-import questions into the protected ranked bank either directly from a public GitHub repository URL or by uploading a private repository JSON file:

In the daily maker, a GitHub preview lets you select individual questions or select up to 250 eligible items for a batch. To import a local JSON file, pick a destination chapter or article first. The maker accepts a single object or an array of 1–20 objects up to 90 KiB. Use Reed question fields such as `prompt`, `explanation`, and `options`, or repository-style `q`, `a`, `c`, and `e` fields for multiple choice and true/false. The selected chapter supplies the topic ID.

1. **Direct GitHub repository import**: From the competition draft editor, choose **Import from GitHub repository** (`?desk=questions&import=github&ranked=true`). Discover files from the repository URL, choose the chapter/subsection and destination subject/topic, preview, and confirm with `rankedOnly: true`. Imported drafts enter the protected ranked question bank directly without appearing in normal learner practice.
2. **Private JSON upload**: Keep private competition questions in a private repository. On GitHub, open the JSON file at the intended commit and choose **Download raw file**. Alternatively, with GitHub CLI signed in, download the file with the repository contents API. [GitHub repository contents](https://docs.github.com/en/rest/repos/contents)

```sh
gh api --method GET -H "Accept: application/vnd.github.raw+json" "repos/OWNER/REPO/contents/PATH/questions.json" -f ref=COMMIT_SHA > questions.json
```

In the CMS competition draft, select a subject and choose **Upload a JSON question file from GitHub**. The file must contain 1–20 question objects and fit within 90 KiB. Use the Reed topic UUID for each question. This example uses the default single-choice type.

```json
[
  {
    "topicId": "e84ecd43-60b1-461d-9788-0dd5b87cd315",
    "prompt": "Which of these numbers is prime?",
    "explanation": "Eleven is divisible only by one and itself.",
    "options": [
      { "text": "11", "isCorrect": true },
      { "text": "12", "isCorrect": false }
    ]
  }
]
```

An invalid row rolls back the batch. An existing ranked question with the same topic and case-insensitive current prompt is skipped. Imported questions open as protected drafts. Submit them, have a different staff member approve them, and publish them before selection. Use **Write a ranked question** to open the regular editor for a single question in another tab. Refresh the competition’s list after publication.

## Event lifecycle

```mermaid
flowchart LR
    D[Draft] --> S[Scheduled]
    S --> A[Active]
    A --> F[Finalizing]
    S --> F
    F --> P[Paired]
    P --> E[Finalized]
    S --> X[Cancelled]
    A --> X
    F --> X
```

Registration and submission are atomic with creation and verification, so separate REGISTERED and SUBMITTED rows are unnecessary. The API exposes an effective status at the scheduled boundary. A persisted pairing time identifies the review cutoff and a match's processing time distinguishes paired from applied. Public competition requests reconcile the oldest eligible closed event in bounded batches with a 5-second idle check throttle, and the admin endpoint can explicitly reconcile an event immediately. An idle instance needs a request to wake up and make progress.

To sustain high-concurrency scheduled starts (up to 1,000 entrants), scheduled competition entry serializes capacity admission in-process per event alongside a PostgreSQL transaction advisory lock and read-committed `FOR SHARE` event lock so answer saves run concurrently without pool starvation, skips redundant public entitlement queries for competition sessions, caches verified Firebase tokens for 30 seconds on `/v1/exams/*` and `/v1/competitions/*`, and guards rate-limit tracking up to 16,384 per-minute keys.

## Autonomous Daily Ranked Exam

Daily Exam adds an autonomous, grade-aware competition track alongside manual `DAILY` and `SCHEDULED_WINDOW` events:

- **Schedule & Window:** Runs daily in `Asia/Yangon` from database-backed `DailyExamConfiguration` (default `18:00` start, `18:05` exclusive entry cutoff, `60s` full individual exam duration granted on join even near cutoff, no capacity cap). Configuration updates are versioned (`optimistic version`) and take effect for upcoming/non-live occurrences without mutating already active papers.
- **Fair Dual-Combination Paper:** Per grade (`G10`, `G11`, `G12`), `DailyExamGenerator` draws random least-recently-used `SINGLE_CHOICE` MCQs from the published grade/subject public question bank (`rankedOnly=false`). By default (**Auto** mode) it splits `questionCount` evenly across the 6 slots (e.g., `3` per subject for `18` questions); in **Custom per subject** mode, Superadmin sets exact counts (`0–50` per slot, summing to `6–50`, stored in `DailyExamConfiguration.subjectAllocation`) so any subject can be weighted or skipped (`0`). All `COMMON` items (Myanmar, English, Mathematics, Physics, Chemistry) use identical question revisions and ordinal positions for `BIO` and `ECO`, while `ELECTIVE` slots hold `BIOLOGY` or `ECONOMICS` MCQs with SHA-256 paper checksums. Insufficient pools mark only the affected grade `UNAVAILABLE` with explicit per-subject readiness details.
- **Entry & Scoring:** Both Free and Premium learners receive 1 attempt per Myanmar calendar day with zero deduction from daily Free practice allowance. Concurrent ordinary timed exam sittings block entry (`ACTIVE_EXAM_EXISTS`). During the sitting, updated Android builds keep answers locally in `DailyExamDraftStore` and send a single batch `POST /v1/exams/:id/submit` (`{ answers }`) on finish or jittered expiry (legacy per-question `PUT` saves remain supported for older clients). Daily Exam grants a **45-second post-deadline transit grace** for batch submission while clamping `completedAt` to `deadline`. Scoring marks entries `VERIFIED` immediately with answers hidden (`reveal=false`) and returns personal score immediately.
- **Finalization & 9:00 PM Standings Release:** `DailyExamScheduler` runs built-in in-process checkpoints on the always-on Render Starter API (`DAILY_EXAM_IN_PROCESS_SCHEDULER=true`, default outside tests): a startup sweep plus `00:05`, `T-20m` prewarm, `T-5m` retry, `endsAt + 60s` finalize (strictly past the 45-second grace window), and `21:00 Asia/Yangon` leaderboard release (dynamically rescheduled when config changes). It uses `pg_try_advisory_xact_lock`, logs `DailyExamSchedulerRun` records, pre-generates today and next-day papers, invalidates `DailyExamService` caches on mutating ticks, and finalizes expired/unsubmitted entries in bounded 50-entry batches. Optional external `POST /v1/internal/daily-exam/tick` (when `DAILY_EXAM_SCHEDULER_SECRET` is configured) and overdue-only `maybeRecover` remain available as backups. Today’s Daily Leaderboard displays as calculating until **9:00 PM (`21:00 Asia/Yangon`)** and keeps the previous day’s published standings visible until the next day’s Daily Exam starts. [Daily Exam API](API.md#learning-profile-and-daily-exam) · [Leaderboard rules](LEADERBOARDS.md)

## Android Daily Exam reminder

A learner can opt in on Today before entry. WorkManager schedules one local reminder per account on that device. Android 13 and later require notification permission. At delivery Reed checks the signed-in account, start time and live entry eligibility online. OS delays or loss of connectivity may prevent delivery. Tapping a notification does not enter an exam automatically.

## Custom competitions

Superadmin can create **Custom competitions** (for example essay, letter writing, or drawing contests) directly from **Admin Dashboard → Competitions → Custom Competitions**. The old **Special Events** UI has been removed from both Admin Dashboard and the Android app's **Ranked competitions** screen while keeping legacy `CompetitionEvent`, Elo, and leaderboard tables intact.

- **Schedule:** Each custom competition uses either a **Single day** (`SINGLE_DAY`) or an inclusive **Date range** (`DATE_RANGE`) in `Asia/Yangon`.
- **Optional poster:** Posters uploaded from Admin are compressed client-side (canvas WebP, max 1280px, ~350 KB target) and re-encoded server-side with `sharp` (static WebP, max 1280px, target 320 KB).
- **Pre-event visibility & reminders:** Published custom competitions appear in Android **Study → Ranked competitions → Events** before their start date with an **Upcoming** badge. Learners can opt in to a local `WorkManager` reminder scheduled for `08:00 AM Asia/Yangon` on the competition start date.
- **Answer sheet submission:** Once the competition window is **Active**, learners can type their answer (up to 20,000 characters), take a photo with the camera or upload up to 5 gallery photos (automatically compressed on-device preserving full aspect ratio, then re-compressed server-side to WebP via `sharp`), and enter **Participant name**, **Current Grade**, and **Phone number** before submitting once.
- **Admin review:** Superadmin inspects submitted answer sheets in **Admin Dashboard → Competitions → Answer Sheets** (`?desk=competitions&view=submissions`), with filters by competition, review status (`SUBMITTED` / `REVIEWED` / rewarded), and search, full text view, zoom/rotate photo lightbox, and internal review notes.
- **Reward system & achievements:** From the Answer Sheet Inspector, Superadmin can grant **First**, **Second**, **Third**, or **Special** prizes with any custom achievement label (for example `"December စာစီစာကုံး ပထမဆုရှင်"`) and optional congratulatory message. Granting a reward auto-marks the submission `REVIEWED`, creates a `COMPETITION_REWARD` notification, displays a one-time celebration pop-up on Android (acknowledged via `POST /v1/custom-competitions/rewards/:id/seen`), and adds the badge permanently to the learner's **Account → Profile**, **Competition Profile**, **Competition History**, and submitted answer sheet view. [API contract](API.md#custom-competitions) · [Database schema](DATABASE.md#custom-competitions)
