# Phase 1 implementation and verification

## Implemented

- **Backend**. NestJS environment validation, CORS allowlist, database health probe, OpenAPI JSON, structured errors, and Supabase user-token verification through the Auth service. Administrative permissions live in PostgreSQL.
- **Content workflow**. Admin sign-in and dashboard, subject and topic creation and renaming, question drafting, review, publishing, and revision replacement. The SQL migration adds foreign keys, indexes, and constraints for one published revision per question and at most one correct choice per revision.
- **Practice**. Android sign-in, home and progress, subject selection, question practice, feedback, and saved results. The API freezes question revisions per session, grades on the server, and makes repeated submissions safe. The Room cache stores learner-visible question data. WorkManager expires old entries and the outbox schema is ready for later synchronization.
- **Test infrastructure**. Three original Myanmar Unicode development questions, a role assignment command, a Render Dockerfile and Blueprint, Cloudflare Pages build settings, an Android Gradle wrapper, and GitHub Actions for the three applications.

## Verified locally

| Check | Result |
| --- | --- |
| Backend build and TypeScript check | Passed |
| PostgreSQL migration and seed | Applied to a temporary PostgreSQL 18.6 instance. The seed ran successfully twice. |
| Backend unit and HTTP integration tests | 11 passed. The suite used real PostgreSQL and a simulated Supabase Auth endpoint. It covered draft visibility, publishing permissions, stale edits, revision snapshots, server scoring, concurrent retries, and saved progress. |
| Admin production build and browser smoke test | Passed. Signed in with a synthetic account, created a Burmese subject and topic, and published a question through the editor. |
| Android debug build, unit tests, and lint | APK built and both practice-state unit tests passed. Lint reported zero errors and 16 warnings, mainly version suggestions and a dependency lint check that could not load. |
| Browser-to-Android smoke test | Passed on the API 37.0 emulator. The learner signed in, opened the question published through the browser, submitted the correct answer, saw feedback, and received a saved 1/1 result. The Room database was created. This test used the local Auth fixture and PostgreSQL. |

## Still open

- Hosted Supabase Auth and PostgreSQL, Render, and Cloudflare Pages require your provider accounts and environment values. No cloud deployment or Play release was performed. Docker and GitHub Actions runs are pending.
- Android sign-in is kept in memory. Full session restoration, offline practice and synchronization, reports UI and routing, diagram uploads, timed exams, Elo, AI, and payments are later work. Phase 1 creates the report and outbox tables without processing their records.
