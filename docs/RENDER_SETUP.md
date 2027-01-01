# Existing Render API

Use the existing Docker service and `backend/Dockerfile`, root `backend`, Node 22 and one instance. Match the existing service by its HTTPS URL when checking dashboard settings. The container binds the injected `PORT`. It starts the compiled API without running migrations. The blueprint sets `autoDeployTrigger: 'off'`. Verify the existing dashboard service is set to manual deploys, deploy from a tested commit and run reviewed migrations first. [Deployment order](DEPLOYMENT.md)

Keep both PostgreSQL URIs and storage credentials in Render environment settings. Set `CORS_ORIGINS=https://reed-774b9.web.app,https://reed-774b9-payment.web.app` if those are the only browser origins. Keep Swagger disabled for the beta. Use the existing Firebase project and public Authentication API key.

| Route | Successful result | Use |
| --- | --- | --- |
| `/health/live` | HTTP 200 | Node process probe |
| `/health/ready` | HTTP 200 after a PostgreSQL query | Readiness |
| `/health` | Same as readiness | Existing Render health check and older clients |

A database connectivity or pool timeout can produce HTTP 503. Log requests and support reports by the generated `X-Request-Id`. The API logs structured error codes and request identifiers. Avoid collecting bearer tokens, connection strings, financial details or screenshots in logs.

The blueprint sets `plan: starter` (always-on) and `DAILY_EXAM_IN_PROCESS_SCHEDULER=true`, so the API runs Daily Exam scheduling checkpoints internally inside `DailyExamScheduler` without relying on an external cron trigger or sleeping after idle time. For older Free-tier deployments, a Free instance sleeps after 15 minutes without incoming traffic and a cold request may take about a minute. Android account verification applies cancellable, bounded retries for temporary gateway failures. The web apps have finite request deadlines. Keep file storage in PostgreSQL or the private bucket. [Compute plans](https://render.com/docs/compute-plans) · [Free service behavior](https://render.com/docs/free)
