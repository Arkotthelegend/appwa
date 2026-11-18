# Reed chatbot architecture audit

This records the existing design before the support overhaul.

| Layer | Existing implementation |
| --- | --- |
| Android | Account and Help both open the Compose support chat. `PracticeViewModel` loads FAQ suggestions, usage and conversation history. It creates UUIDs for the conversation and request and retains a pending message for retry. `PracticeRepository` uses the authenticated session wrapper and Retrofit `Network` routes. |
| API | `SupportController` validates the request, requires Firebase identity via `AuthGuard`, and applies `PaymentRateLimit`. `SupportChat` checks conversation ownership and deduplicates requests in PostgreSQL before acquiring an answer. |
| Knowledge | `SupportKnowledge` searches published `SupportFaq` rows by simple PostgreSQL full-text search, normalized phrases and unordered keyword tokens. Direct matches bypass Groq. A catalog path joins published question revisions to their topics and subjects, reusing the practice API’s entitlement rules and excluding ranked-only questions. |
| Accounts | Payment review and account access use `Support.context` with the verified user ID. The separate payment portal collects KBZPay evidence. Authorized reviewers verify the transfer and the payment service grants access. |
| Groq | `SupportAi` sends the language, broad topic codes and candidate numbers to the configured OpenAI-compatible adapter. Groq returns one candidate or no match. The API rechecks publication before returning the approved answer. The raw message, history, FAQ copy and user data stay on Reed’s backend. |
| Persistence | Supabase PostgreSQL hosts `SupportFaq`, `SupportConversation`, `SupportMessage`, `SupportAiUsage`, `SupportAiConfig` and `SupportTicket`. Ownership, row locks, per-request uniqueness, conversation deletion and bounded turns already exist. |
| Staff tools | The Firebase-hosted Support Desk already supports bilingual keyword entry, search, drafts, review, approval, publishing, archiving and ticket replies. The backend requires the support permission and uses optimistic version checks. |

The answer path is Android → Firebase-authenticated Retrofit request → support controller → owner-scoped chat service → FAQ, catalog or account lookup → optional Groq adapter → persisted reply → Android. The UI already supports Myanmar and English, saved conversations, pending messages, retries and staffed escalation.

| Finding | Impact and implementation priority |
| --- | --- |
| Each question routes in isolation | A follow-up such as “How long does approval take?” lacks the payment reference from the preceding turn. Use bounded, owner-scoped context for explicit follow-ups first. |
| Some common phrasings miss retrieval | Myanmar Unicode and bilingual phrases exist, but spacing variants and misspelled English feature names miss both search and topic routing. Add bounded normalization and measure against real examples. |
| The model sees very similar candidates | A topic code such as “downloads” can describe both downloading a pack and syncing progress. Give Groq the locally calculated goal and match evidence. Accept only approved answer selections and support a short ordered answer for compound questions. |
| Navigation and payment coverage varies | Existing FAQ answers differ in how precisely they name actual controls. Checkout-like language is intentionally blocked. Add verified navigation and descriptive review guidance while keeping prices, payment collection, approval and recipient details in their existing workflows. |
| Catalog answers are already live | Preserve the existing publication and entitlement query. Extend phrase coverage and keep account-specific answers out of caching and inference. |
| Quotas and outages are already handled | Reuse database-backed daily and rolling limits, one provider deadline per attempt, 429 cooldown and mocked tests. A TTL cache for the public default FAQ feed can cut reload traffic. |

The upgrade must preserve strict identity and ownership, the distinction between public support copy and private account facts, the existing Android retry contract, and compatibility with current FAQ rows. Provider output and user-supplied context must never authorize reads or writes. The existing provider advertises the configured model publicly. Org-specific model access requires credentials and a live smoke test. [Groq model documentation](https://console.groq.com/docs/model/qwen/qwen3.8-27b)
