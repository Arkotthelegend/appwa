# Free-tier infrastructure limits

| Service | Responsibility | Beta watch points |
| --- | --- | --- |
| Render Free | One API container with 0.1 CPU and 512 MB RAM | Sleeps after 15 minutes idle. Watch cold-start duration, warm request latency, restarts, HTTP 503 and pool timeouts. [Free services](https://render.com/docs/free) · [Compute](https://render.com/docs/compute-plans) |
| Supabase Free | PostgreSQL and private payment evidence | Monitor database size, pool waits, storage and egress in the provider dashboard. Database backups are the operator’s responsibility. [Current plan limits](https://supabase.com/pricing) · [Database backups](https://supabase.com/docs/guides/platform/backups) |
| Firebase Hosting | Two sites in one project | Shared project storage and transfer quotas. Watch both site usage and retained releases. [Hosting quotas](https://firebase.google.com/docs/hosting/usage-quotas-pricing) |
| Firebase Auth | Password accounts and ID tokens | Monitor sign-in, new account and account lookup failures and project quotas. [Auth limits](https://firebase.google.com/docs/auth/limits) |
| Analytics and Crashlytics | Optional Android beta diagnostics | Match Firebase registration to the APK package. Verify collection with opt-in test devices and check the console for available history. |

## Storage layout and capacity

| Location | Data | Operational impact |
| --- | --- | --- |
| Supabase PostgreSQL, private `quiz` schema | Internal accounts, roles, linked learning records, ranked events, support, entitlements, payment metadata, question diagrams and profile photos | The same Prisma schema runs on local PostgreSQL 17. Monitor database disk, backups and connection pool usage. |
| Supabase Storage, private `payment-evidence` bucket | Validated payment screenshots | Object storage and egress have independent limits. The API mediates uploads and reads. Object recovery requires a separate inventory or export. |
| Android app-private storage | Room holds offline packs and sync queues, app files hold downloaded diagrams, and encrypted storage holds sign-in credentials | Pack storage grows on each device. Profile photos load on demand and stay in memory for the active account. |
| Render Docker API and static web hosting | Render runs API requests and builds the Admin mirror. Firebase Hosting serves Admin and Payment static assets. | The API can cold start after idle time. Render's free web service filesystem is ephemeral. Web hosting release and bandwidth limits are independent of the database. |

One 64 KiB photo per account adds at most 31.25 MiB of image payload for 500 accounts, before PostgreSQL row overhead, indexes, row versioning and backups. The private beta uses PostgreSQL for atomic replacement and removal, and local testing uses the same path. Supabase advertises 500 MB of database size and 1 GB of file storage on Free. Actual Reed usage and headroom require the project dashboard. If photo data becomes a significant part of database or backup growth, measure the impact and evaluate a dedicated private bucket. [Supabase limits](https://supabase.com/pricing) · [Render free service behavior](https://render.com/docs/free)

Opt-in ranking thumbnails add at most 8 KiB per sharing account, or about 3.9 MiB for 500 accounts. A leaderboard page with 100 shared thumbnails plus the learner's separate rank can add about 1.05 MiB before response compression at the size cap. Clients request thumbnails with the board and use the same refresh schedule. [Leaderboard behavior](LEADERBOARDS.md)

An install does not hold a backend connection. 500 installs spread across a day are different from 500 active users or 500 entrants to one event. Reed caps a ranked event at 200 entrants. The Android leaderboard polls hourly when open, with immediate user-driven reads. Run a disposable or designated staging load test with the expected mix of login, answer saves, submissions and leaderboard reads before adopting a concurrent-user target.

Compare warm API p95 duration, failures, database wait and storage usage before paying for capacity. If cold starts or API CPU dominate, evaluate the existing Render service’s compute tier first. If database connections, query time or storage dominate, tune the pool and queries before considering Supabase capacity. If Firebase Hosting approaches project limits, review asset sizes, cache behavior and retained releases. Keep one API instance until shared rate limiting and peak-load behavior have been validated.

The database operator owns scheduled exports, the object-store operator owns evidence retention and recovery, and the release operator tracks service status, migrations and package versions. [Recovery runbook](BACKUP_RECOVERY.md)
