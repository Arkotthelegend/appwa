# Competition leaderboards

Daily, weekly, and seasonal Elo boards show different metrics.

| Board | Source and ordering |
| --- | --- |
| Daily | Verified entries in one event. Higher score, more correct answers, shorter server-measured duration, then ascending stable learner UUID. |
| Weekly | Sum of verified daily scores with at least one answer in the Myanmar week. Higher total, more qualifying days, then ascending stable learner UUID. |
| Elo | Current ratings of learners with at least one rated match in the selected season. Higher Elo, more rated matches, then ascending stable learner UUID. |

All boards use unique ordinal positions, including ties on visible metrics. The UUID is a private tie-breaker and is not returned in learner board rows. The display name is captured at entry from the learner's Firebase display name or a generated learner alias. Android generates a profile icon from that name and highlights the signed-in learner.

Weekly periods start Monday at 00:00 Asia/Yangon and use an exclusive end. A closed week is archived as a persisted period marker backed by immutable verified daily rows. Its final rank can be regenerated in the same order. An unresolved day keeps a closed week in FINALIZING. Next Monday starts a separate total. Daily and weekly live ranks can move while results are being verified or invalidated.

Clients may request 1–100 rows with bounded offset, an independent current-user row, and a near-me window. Android offers Top 10, 50 and 100, adjacent pages, manual refresh, historic weeks and season selection. The board polls every 20 seconds while visible and resumed, using the same request abstraction for all boards. Navigation and backgrounding cancel the polling coroutine. A slow or sleeping server leaves the previous result visible and shows a reconnecting state.

Daily and weekly ranking work is bounded by event capacity. Elo paging uses the season ranking index and obtains the learner's own position by counting preceding ratings. Responses are private and use `Cache-Control: no-store`. For a larger service, measure rank queries and introduce versioned, season and period ranking snapshots with indexed cursors and cached public rows. A persistent worker can reconcile closed events independently of request traffic.
