# Optional free AI routing

Groq lists `qwen/qwen3.8-27b` as a preview model with JSON Object Mode and lists it under **Free Plan Limits** as of 2026-11-18. The published baseline is 30 requests per minute, 1,000 requests per day, 8,000 tokens per minute and 200,000 tokens per day. The provider account’s limits apply across its organization. Confirm that the project and model are available in that account before enabling live inference. [Groq model](https://console.groq.com/docs/model/qwen/qwen3.8-27b) · [Free plan rate limits](https://console.groq.com/docs/rate-limits)

## Render configuration

In the existing Render API service, open **Environment**. Set the following variables after reviewing the test results and approving the deploy. Add the Groq key as the secret value of `AI_API_KEY` directly in the Render dashboard. Never put it in Android BuildConfig, a Vite variable, a git file, a ticket or a log.

~~~dotenv
AI_PROVIDER=groq
AI_BASE_URL=https://api.groq.com/openai/v1
AI_MODEL=qwen/qwen3.8-27b
AI_ENABLED=true
AI_FALLBACK_ENABLED=true
AI_DAILY_USER_LIMIT=10
AI_GLOBAL_DAILY_LIMIT=150
AI_GLOBAL_MINUTE_LIMIT=10
AI_MAX_OUTPUT_TOKENS=64
AI_TIMEOUT_MS=3500
AI_MAX_RETRIES=0
AI_RETRY_DELAY_MS=250
AI_RATE_LIMIT_COOLDOWN_SECONDS=900
SUPPORT_CHAT_MAX_INPUT=500
SUPPORT_CHAT_MAX_TURNS=24
SUPPORT_CHAT_MAX_CONVERSATIONS=5
~~~

Both enable flags default to false in code. The support dashboard has an additional database-backed switch. It can disable routing immediately for subsequent requests and cannot bypass a disabled environment flag or supply missing credentials.

Verified workflow guides, strong published FAQ matches, live catalog summaries and own-account reads use zero Groq tokens. The routing request contains up to five FAQ candidates with finite topic/facet codes and numeric scores. The reply is short JSON with up to two selected indices. Keep the 64-token output cap and retries disabled for the free-tier setup unless measured behavior justifies a change. Compare attempts, timeout and 429 counts in **Support Desk → AI routing and usage** after a staged rollout.

Reed reserves each provider attempt atomically in PostgreSQL against the shared rolling minute budget and the per-user and global UTC-day budgets. The default is 10 attempts per minute, 150 attempts per day across Reed, and 10 per learner per day. The adapter has a deadline and retries are off by default. If enabled, a retry also consumes a reservation. An HTTP 429 records a shared cooldown based on Retry-After or the configured fallback. FAQs and tickets remain available through quota and provider failures. Support staff see the outcome counts and cooldown time. On the first successful reservation of a UTC day, Reed prunes events older than the 30-day window. An event contains only internal quota attribution, an outcome code and a timestamp.

Use `AI_PROVIDER=mock` outside production for tests that consume no inference quota. The `openai-compatible` adapter accepts a different operator-configured HTTPS base URL and compatible model. Verify its free quota, JSON object mode and OpenAI-style chat completion support before switching. Android is independent of the provider. There is no automatic key rotation, paid fallback or billing upgrade. Authorized live smoke testing is an explicit operator step.
