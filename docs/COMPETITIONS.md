# Ranked competitions

An official daily event runs from 00:00 through the next midnight in Asia/Yangon. A verified Firebase account may enter one official sitting. The default sitting is 20 minutes. The admin can select the first 20 approved questions as a starting point or choose and order 1–50 explicitly. Capacity defaults to 100 with a configurable limit of 200. An event may require a minimum number of completed online practice sessions with at least one saved answer.

Publish a draft to freeze the ordered revision IDs and their SHA-256 checksum. All entrants receive the same revisions, order, time allowance and scoring rule. Independent CMS approval and publication are required. Future CMS revisions apply to future events. The same set of revision IDs cannot be used for two official events in the same Myanmar week, even if the order changes.

For the **Daily competition** template, registration closes one sitting before midnight so each learner receives the full allowance. For the **Scheduled competition** template, set the date, opening time and closing time in Myanmar time. Publish before the opening time. Entry is open from the opening time up to the closing time. A late entrant gets the shorter of the configured exam duration and the time left in the event. Free and Premium learners can join these scheduled events without spending their daily question allowance. An optional practice prerequisite and the event capacity still apply. Reed keeps one official event per Myanmar date across the two templates.

When a session expires, the server grades the last selections it saved. The learner can reenter an existing sitting to resume the same exam. An empty sitting may have a verified daily score but does not earn weekly participation, Elo, or achievements. Scores may be negative under a penalty rule.

Ordinary practice and Pressure Exam still update learning statistics. Competitive sittings have their own history and cannot create learning progress or offline packs. Ranked results always hide the answer key and explanations, including after the event.

## Administration

1. Create a season with nonoverlapping Myanmar dates. The end date is exclusive. Set starting Elo, K, and five ascending league thresholds.
2. In Questions, create a question with the Ranked checkbox enabled. Submit it to a different reviewer, approve it, and publish it. Use a dedicated protected question bank with material that has not circulated publicly.
3. Open Competitions and create a draft. Select the season, Myanmar date, template, subject, duration, capacity, eligibility and scoring. For a scheduled event, enter both times on the same Myanmar date. Search existing ranked questions by prompt, select the approved revisions, preview the exact order and publish.
4. Review participant scores and signals during the event. Invalidate a fraudulent verified result with a recorded reason before pairing. If a defective question affects the whole field, cancel the event before pairing. Cancellation voids all results and closes any remaining sessions. A cancelled day can be replaced only if the cancelled event had zero entries.
5. Use Reconcile once the event closes to process any expired sittings, lock the verified field, and apply Elo. Retry safely if a batch or connection stops. Pairing is the cutoff for invalidation and cancellation. Final scores and Elo history are immutable through the API.

Open a saved event and expand **Elo calculations** (**Elo တွက်ချက်မှု**) for rating changes. Expand the audit history (**စီမံမှု မှတ်တမ်း**) for the event checksum and administrative actions.

Staff with `competition.manage` can manage events. Creating protected drafts also requires question creation permission. Question review and publication follow the independent approval workflow. Sensitive admin writes record the actor and action in the append-only admin audit log.

### Import questions from GitHub

Keep competition questions in a private repository. On GitHub, open the JSON file at the intended commit and choose **Download raw file**. Alternatively, with GitHub CLI signed in, download the file with the repository contents API. [GitHub repository contents](https://docs.github.com/en/rest/repos/contents)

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

Registration and submission are atomic with creation and verification, so separate REGISTERED and SUBMITTED rows are unnecessary. The API exposes an effective status at the scheduled boundary. A persisted pairing time identifies the review cutoff and a match's processing time distinguishes paired from applied. Public competition requests reconcile the oldest eligible closed event in bounded batches, and the admin endpoint can explicitly reconcile an event. An idle instance needs a request to wake up and make progress.
