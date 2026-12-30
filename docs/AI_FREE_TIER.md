# Optional AI assistance on Groq’s free tier

Groq lists `qwen/qwen3.8-27b` as a preview model with JSON Object Mode and lists it under **Free Plan Limits** as of 2026-11-18. The published baseline is 30 requests per minute, 1,000 requests per day, 8,000 tokens per minute and 200,000 tokens per day. The provider account’s limits apply across its organization. Confirm that the project and model are available in that account before enabling live inference. [Groq model](https://console.groq.com/docs/model/qwen/qwen3.8-27b) · [Free plan rate limits](https://console.groq.com/docs/rate-limits)

## Render configuration

In the existing Render API service, open **Environment**. Set the following variables after reviewing the test results and approving the deploy. Add the Groq key as the secret value of `AI_API_KEY` directly in the Render dashboard. Never put it in Android BuildConfig, a Vite variable, a git file, a ticket or a log.

~~~dotenv
AI_PROVIDER=groq
AI_BASE_URL=https://api.groq.com/openai/v1
AI_MODEL=qwen/qwen3.8-27b
AI_ENABLED=true
AI_FALLBACK_ENABLED=true
AI_CONVERSATION_ENABLED=true
AI_DAILY_USER_LIMIT=10
AI_GLOBAL_DAILY_LIMIT=150
AI_GLOBAL_MINUTE_LIMIT=10
AI_MAX_OUTPUT_TOKENS=64
AI_CONVERSATION_OUTPUT_TOKENS=220
AI_GLOBAL_MINUTE_TOKEN_BUDGET=7000
AI_GLOBAL_DAILY_TOKEN_BUDGET=170000
AI_SYNTHESIS_OUTPUT_TOKENS=320
AI_TIMEOUT_MS=10000
AI_MAX_RETRIES=0
AI_RETRY_DELAY_MS=250
AI_RATE_LIMIT_COOLDOWN_SECONDS=900
SUPPORT_CHAT_MAX_INPUT=500
SUPPORT_CHAT_MAX_TURNS=24
SUPPORT_CHAT_MAX_CONVERSATIONS=5
~~~

The three enable flags default to false. Set `AI_CONVERSATION_ENABLED=false` to disable Reed AI help and keep regular FAQ routing available. The database-backed switch in **Support Desk → AI settings** controls both modes for subsequent requests. Learners opt in before Reed AI help can share eligible question text with the provider.

Verified workflow guides, strong published FAQ matches, live catalog summaries and own-account reads use zero Groq tokens. Regular FAQ selection uses the 64-token output cap. Reed AI help uses the separate 220-token cap for title selection and sends the current question and up to five public help titles. Both routes accept only valid candidate indices. Compare attempts, timeout and 429 counts in **Support Desk → AI settings** after a staged rollout.

Reed reserves each provider attempt atomically in PostgreSQL against rolling-minute and UTC-day request and estimated-token budgets shared by both modes. Defaults are 10 attempts and 7,000 estimated tokens per minute, 150 attempts and 170,000 estimated tokens per UTC day, and 10 attempts per learner per UTC day. The reservation uses the UTF-8 byte size of the prompt and payload, framing allowance and maximum output as a conservative estimate. Other applications in the Groq organization can also consume its quota. Use the organization’s [Groq Limits page](https://console.groq.com/settings/limits) to select suitable budgets.

The adapter has a deadline and retries are off by default. If enabled, each retry consumes a reservation. HTTP 429 records a shared cooldown based on Retry-After or the configured fallback. Support staff see outcome counts and cooldown time. On the first successful reservation of a UTC day, Reed prunes events older than 30 days. An event contains internal quota attribution, estimated token cost, outcome code and timestamp.

Use `AI_PROVIDER=mock` outside production for tests that consume no inference quota. The `openai-compatible` adapter accepts a different operator-configured HTTPS base URL and compatible model. Verify its free quota, JSON object mode and OpenAI-style chat completion support before switching. Android is independent of the provider. There is no automatic key rotation, paid fallback or billing upgrade. Authorized live smoke testing is an explicit operator step.

## OpenAI configuration on Render

When using an OpenAI API key instead of Groq, set `AI_PROVIDER=openai-compatible` (keeping `groq` rejects the OpenAI base URL) and `AI_API_KEY` as a Render secret only:

~~~dotenv
AI_PROVIDER=openai-compatible
AI_BASE_URL=https://api.openai.com/v1
AI_MODEL=gpt-4o-mini
AI_ENABLED=true
AI_FALLBACK_ENABLED=true
AI_CONVERSATION_ENABLED=true
AI_GLOBAL_MINUTE_TOKEN_BUDGET=20000
AI_GLOBAL_DAILY_TOKEN_BUDGET=300000
~~~

Use a non-reasoning chat model that supports `temperature: 0`, `response_format: { type: "json_object" }`, and short `max_completion_tokens` caps (for example `gpt-4o-mini` or `gpt-4.1-mini`). Grounded app-knowledge synthesis (`CONVERSATION`) uses `AI_SYNTHESIS_OUTPUT_TOKENS` (default `320`, range `120–600`) and `AI_TIMEOUT_MS` (default `10000`, max `15000`) to avoid premature timeouts on Burmese Unicode replies. Do not commit `AI_API_KEY` to git, Android `BuildConfig`, or frontend env files.
