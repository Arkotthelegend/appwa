# Reed documentation

Reed is an Android learning app with a shared API, a staff CMS and manual KPay and Wave payment review. The private Android build accepts references from completed transfers, and a separate portal handles screenshot submissions. Start with Windows setup and the Android guide. [Local setup](LOCAL_SETUP.md) · [Android learner guide](ANDROID_APP.md) · [Development roadmap](ROADMAP.md)

## မြန်မာလို Client အစည်းအဝေး လမ်းညွှန်

၂၀၂၆ နိုဝင်ဘာ ၂၁ ရက် အစည်းအဝေးအတွက် လက်ရှိစနစ်ကို အခြေခံမှ စဖတ်နိုင်ပါတယ်။ အချိန်တိုရင် အပိုင်း ၄ ရဲ့ သရုပ်ပြအစဉ်နဲ့ build အလိုက် စမ်းသပ်မှတ်တမ်းကို အရင်ဖတ်ပါ။

1. [Implementation၊ tech stack နဲ့ architecture](client-brief-mm/01-implementation.md)
2. [Android၊ Admin CMS နဲ့ ငွေပေးချေမှုမျက်နှာပြင်များ](client-brief-mm/02-interfaces.md)
3. [Database၊ migrations၊ backend၊ hosting နဲ့ plans](client-brief-mm/03-data-and-operations.md)
4. [Client သရုပ်ပြအစဉ်၊ စမ်းသပ်မှတ်တမ်း၊ မေးခွန်းများနဲ့ ဝေါဟာရ](client-brief-mm/04-client-meeting.md)

## Workflows

| If you need to | Read |
| --- | --- |
| Practice, take a timed exam, or review results | [Android learner guide](ANDROID_APP.md) · [Offline packs and sync](OFFLINE_SYNC.md) |
| Review Android usability, repetition, device coverage and rendering measurements | [Android UX audit](ANDROID_UX_AUDIT.md) |
| Review beta 51 dependencies, performance and cross-app acceptance | [December 22 app audit](REED_AUDIT_9393cd3.md) |
| View account activity, author questions, review revisions, or handle reports | [Admin CMS](ADMIN_CMS.md) |
| Schedule events or investigate rankings | [Competitions](COMPETITIONS.md) · [Leaderboards](LEADERBOARDS.md) · [Elo and leagues](ELO_RATING.md) |
| Submit a transfer, review it, or diagnose Premium access | [Payment flow](PAYMENT_SYSTEM.md) · [Reviewer guide](PAYMENT_VERIFICATION.md) · [Premium entitlements](PREMIUM_ENTITLEMENTS.md) |
| Publish FAQs, handle tickets, or configure optional AI routing | [Customer support](CUSTOMER_SUPPORT_AI.md) · [AI provider configuration](AI_FREE_TIER.md) |

## Engineering and operations

| If you need to | Read |
| --- | --- |
| Understand how the components fit together | [Architecture](ARCHITECTURE.md) |
| Change an endpoint, role, or data model | [API contract](API.md) · [Authentication and authorization](AUTHENTICATION.md) · [Database and migrations](DATABASE.md) · [Security](SECURITY.md) |
| Run regressions or build an APK | [Testing](TESTING.md) · [Android builds](ANDROID_BUILD.md) |
| Deploy or roll back a release | [Deployment](DEPLOYMENT.md) · [Firebase](FIREBASE_SETUP.md) · [Render](RENDER_SETUP.md) · [Supabase](SUPABASE_SETUP.md) |
| Rehearse recovery or evaluate capacity | [Backup and recovery](BACKUP_RECOVERY.md) · [Infrastructure limits](INFRASTRUCTURE_LIMITS.md) |
| Prepare a private beta build | [Beta testing](BETA_TESTING.md) · [Phase 8 readiness audit](PHASE8_AUDIT.md) · [Google Play distribution assumptions](GOOGLE_PLAY_COMPLIANCE.md) |
| Check project progress or reproduce a prior evaluation | [Development roadmap](ROADMAP.md) · [Phase history](PHASE_PROGRESS.md) · [Support evaluation](chatbot-implementation-report.md) |

## Keeping docs current

Update the guide that corresponds to the change before merging. Use the same names people see in the app, API or configuration.

| When you change | Update |
| --- | --- |
| Learner navigation, labels or workflows | The [Android learner guide](ANDROID_APP.md) and affected [support guidance](CUSTOMER_SUPPORT_AI.md). Check the English and Myanmar strings and the support guides and stock FAQs that name those screens. |
| Endpoints, payloads, permission checks or data | The [API contract](API.md), [authorization guide](AUTHENTICATION.md) and [database guide](DATABASE.md) as applicable. Include client compatibility and upgrade behavior when they change. |
| Environment settings, builds or release steps | The applicable `.env.example` or Gradle example, [local setup](LOCAL_SETUP.md), and the relevant [deployment](DEPLOYMENT.md) or [Android build](ANDROID_BUILD.md) guide. |
| A milestone, release gate or verification result | The [roadmap](ROADMAP.md) and the relevant test or release record. Include the date, environment, build or commit when available, result, and any remaining checks. |

Run the checks for the affected behavior and follow any changed instructions against the intended environment. Check relative links and anchors. Link to new verification evidence so earlier results remain tied to the builds that produced them.
