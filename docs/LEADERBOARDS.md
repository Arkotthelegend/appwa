# Competition leaderboards

Daily, weekly, and seasonal Elo boards show different metrics.

| Board | Source and ordering |
| --- | --- |
| Daily | Verified entries in one event. Higher score, more correct answers, shorter server-measured duration, then ascending stable learner UUID. |
| Weekly | Sum of verified daily scores with at least one answer in the Myanmar week. Higher total, more qualifying days, then ascending stable learner UUID. |
| Elo | Current ratings of learners with at least one rated match in the selected season. Higher Elo, more rated matches, then ascending stable learner UUID. |

All boards use unique ordinal positions, including ties on visible metrics. The UUID is a private tie-breaker and is not returned in learner board rows. The display name is captured at entry from the learner's Firebase display name or a generated learner alias. Android highlights the signed-in learner and shows their rank, points or Elo, and league if available. On the first page of a Top view, the available top three ranks appear in a podium when space allows. Narrow screens and larger text use stacked rows. Nearby ranks and subsequent pages use the ordered list.

Weekly periods start Monday at 00:00 Asia/Yangon and use an exclusive end. A closed week is archived as a persisted period marker backed by immutable verified daily rows. Its final rank can be regenerated in the same order. An unresolved day keeps a closed week in FINALIZING. Next Monday starts a separate total. Daily and weekly live ranks can move while results are being verified or invalidated.

Clients may request 1–100 rows with bounded offset, an independent current-user row, and a near-me window. Android offers Top 10, 50 and 100, adjacent pages, manual refresh, historic weeks and season selection. Android fetches immediately when the board opens or returns to the foreground, when the board selection changes, or when the learner taps Reload. While the board stays open in the foreground, it refreshes once an hour. On failure it retries after one minute and then after two minutes before returning to the hourly schedule. Navigation and backgrounding cancel automatic refresh. A slow or sleeping server leaves the previous result visible and shows a reconnecting state.

Daily and weekly ranking work is bounded by event capacity. Elo paging uses the season ranking index and obtains the learner's own position by counting preceding ratings. Responses are private and use `Cache-Control: no-store`. For a larger service, measure rank queries and introduce versioned, season and period ranking snapshots with indexed cursors and cached public rows. A persistent worker can reconcile closed events independently of request traffic.

Android shows each learner's shared thumbnail in the podium and ordered list, with a default icon for other rows. The current Android build has no photo sharing switch. Previous choices persist. Replacing or removing a shared photo in **Account → Profile** clears it from subsequent responses, including archived boards. An open board updates the images on its next successful refresh. Photos are only shared with signed-in viewers who request the board. [Photo API](API.md#profile-photos)

## Autonomous Daily Exam standings

`GET /v1/daily-exam/leaderboard` serves grade-separated rankings (`G10`, `G11`, `G12`) where `BIO` and `ECO` learners compete together within their grade over their matching `COMMON` + elective paper:

- Ordering uses `score DESC`, `correctCount DESC`, server-measured `durationMs ASC`, `verifiedAt ASC`, and internal `entryId ASC`.
- Today’s standings remain withheld (`leaderboardReady: false`, empty `rows`, `rank: null`) while learners see a **Calculating** state until **9:00 PM (`21:00 Asia/Yangon`)** (or `endsAt + 45s` if an admin configures an event finishing after 9:00 PM). Personal `score` and breakdown remain visible immediately upon finishing.
- Once released at 9:00 PM, completed grade leaderboards are served from a bounded in-memory cache (`leaderboardCache`, invalidated on cancellation or entry invalidation) and stay visible as the default leaderboard until the next day’s Daily Exam starts. Invalidated entries are excluded from standings while keeping an audit trail.

