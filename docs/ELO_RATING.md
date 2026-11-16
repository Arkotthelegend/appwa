# Elo, leagues and achievements

For player A with rating Ra against player B with rating Rb, expected score is `1 / (1 + 10 ** ((Rb - Ra) / 400))`. Actual score is 1 for a win, 0.5 for a draw and 0 for a loss. Change is `K * (actual - expected)`, rounded to the nearest integer with halves away from zero. A receives the rounded change and B receives its inverse. For two players at 1000 and K = 24, a decisive match produces 1012 and 988.

A rating season defaults to 1000 starting Elo, K = 24 and version 1. No display floor is applied. Cutoffs are configurable. Defaults are Bronze below 900, Silver at 900, Gold at 1100, Platinum at 1300, Diamond at 1500 and Master at 1700. Current tier and distance to the next threshold are derived from the authoritative rating. History preserves both ratings, delta, match, event, outcome, UTC time and calculation version. Admin views include both participant IDs. A learner receives their own outcome and change.

## Pairing and application

1. Close the Myanmar day and grade outstanding exams using their original deadlines.
2. Within the event's uniform cohort, keep verified entries with at least one answer. Sort by descending current season rating and then ascending stable user ID.
3. Take the first entrant and pair them with the first of the next four who has not faced them in the last seven event dates. If all candidates are repeats, use the nearest and record a signal. Leave an odd entrant unrated. Score, then correct-answer count, determines the winner. Equal scores and counts draw. Completion speed is only a daily leaderboard tie-breaker.
4. Persist ordered comparisons before applying Elo. Serialize updates within a season and process earlier event dates first. Both sides' rating changes, match processing, event finalization and achievements commit together. A subsequent request observes the processed result.

Pending results appear before finalization. A lone entrant or an invalidated result has no Elo change. Creating a normal practice or Pressure Exam attempt, online or offline, leaves competitive ratings untouched.

The server awards idempotent season achievements for first and third completed competitions, first peer win, seven consecutive Myanmar event dates, and reaching Gold, Diamond, or Master. A qualifying competition requires at least one saved answer. A seven-day streak can include the prior season. League progression can be reconstructed from the versioned rating history and each season's frozen thresholds.
