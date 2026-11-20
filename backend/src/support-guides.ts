import { normalizeSupport, supportTopicText, type FaqLanguage } from './support-knowledge';

export type SupportEntry = 'account' | 'help';
type Localized = Record<FaqLanguage, string>;
type Guide = {
  screen: string;
  title: Localized;
  answer: Localized;
  feature: RegExp;
  related: readonly string[];
};

// Navigation from LearningScreens.kt, OfflineScreens.kt and SupportChatScreen.kt.
// Payment guidance from PAYMENT_SYSTEM.md and the payment portal's learner history.
export const supportGuides = {
  about: {
    screen: 'Today / Study / Account',
    title: { en: 'About Reed', my: 'Reed အကြောင်း' },
    feature: /\b(?:about reed|reed app|reed features)\b|reed\s*(?:အကြောင်း|ဆိုတာ)/u,
    answer: {
      en: 'Reed is an Android study app for learners in Myanmar. You can practise objective questions by subject and topic, take timed exams, download question packs for offline use, and review your mistakes. Open Today → Start practice to begin, or ask “What questions are available?” to see what you can practise.',
      my: 'Reed ဟာ မြန်မာနိုင်ငံက သင်ယူသူတွေအတွက် Android လေ့ကျင့်ရေးအက်ပ်ပါ။ ဘာသာရပ်နဲ့ အခန်းအလိုက် မေးခွန်းတွေကို လေ့ကျင့်နိုင်ပါတယ်။ အချိန်ကန့်သတ် စာမေးပွဲ ဖြေနိုင်သလို အင်တာနက်မရှိချိန် လေ့ကျင့်ဖို့ မေးခွန်းအစုတွေကို ဒေါင်းလုဒ်လုပ်ထားနိုင်ပါတယ်။ ဖြေမှားခဲ့တဲ့ မေးခွန်းတွေကိုလည်း ပြန်လေ့ကျင့်နိုင်ပါတယ်။ စလေ့ကျင့်ဖို့ ယနေ့ → ပုံမှန် လေ့ကျင့်ရန်ကို နှိပ်ပါ။ ဘာတွေ လေ့ကျင့်လို့ရလဲ သိချင်ရင် «ဘယ်လို မေးခွန်းအမျိုးအစားတွေ ရှိလဲ» လို့ မေးပါ။',
    },
    related: ['practice', 'improve', 'offline'],
  },
  improve: {
    screen: 'Study → Your progress / Review wrong answers',
    title: { en: 'Improve your practice score', my: 'ရမှတ် တိုးတက်အောင် လေ့ကျင့်ရန်' },
    feature: /\b(?:improve (?:my )?(?:scores?|marks?|accuracy)|study tips)\b|ရမှတ်.*တိုးတက်|အမှတ်.*တိုးအောင်/u,
    answer: {
      en: '1. Open Study → Your progress and pick a topic to revisit.\n2. On a practice result, tap Retry missed questions if it appears. Use Study → Review wrong answers to revisit earlier mistakes.\n3. Practise that topic again. When you can answer it consistently, try a Timed exam to work on pacing.',
      my: '၁။ လေ့လာရန် → လေ့ကျင့်မှု တိုးတက်ချက်မှာ ပြန်လေ့ကျင့်သင့်တဲ့ ခေါင်းစဉ်တစ်ခု ရွေးပါ။\n၂။ လေ့ကျင့်မှုရလဒ်မှာ မှားခဲ့တဲ့၊ မဖြေခဲ့တဲ့ မေးခွန်းတွေ ပြန်ဖြေဖို့ ခလုတ်ပေါ်လာရင် နှိပ်ပါ။ အရင်က မှားခဲ့တာတွေကို လေ့လာရန် → အဖြေမှားများ ပြန်လေ့ကျင့်ရန်မှာ ပြန်ဖြေပါ။\n၃။ အဲဒီခေါင်းစဉ်ကို ထပ်လေ့ကျင့်ပါ။ မှန်မှန်ဖြေနိုင်လာရင် အချိန်မီ ဖြေတတ်အောင် အချိန်ကန့်သတ် စာမေးပွဲနဲ့ လေ့ကျင့်ပါ။',
    },
    related: ['progress', 'practice', 'exam'],
  },
  register: {
    screen: 'Sign in → Create account',
    title: { en: 'Create a Reed account', my: 'Reed အကောင့် ဖွင့်ရန်' },
    feature: /\b(?:sign up|register|create (?:a |an )?(?:reed )?account)\b|အကောင့်\s*ဖွင့်|စာရင်း\s*သွင်း/u,
    answer: {
      en: 'On the Reed sign-in screen, tap Create account. Enter your email and choose a password, confirm it, then submit the form. If you already have an account, sign in with the original email to keep access to your synced progress.',
      my: 'Reed အကောင့်ဝင်တဲ့ မျက်နှာပြင်မှာ အကောင့်ဖွင့်ရန်ကို နှိပ်ပါ။ အီးမေးလ်နဲ့ စကားဝှက် ထည့်၊ စကားဝှက်ကို အတည်ပြုပြီး စာရင်းသွင်းပါ။ အကောင့် ရှိပြီးသားဆိုရင် ချိန်ကိုက်ထားတဲ့ လေ့ကျင့်မှုတွေ ပြန်ကြည့်ဖို့ မူလ အီးမေးလ်နဲ့ ဝင်ပါ။',
    },
    related: ['signin', 'access', 'practice'],
  },
  practice: {
    screen: 'Subjects → Choose chapters → Setup',
    title: { en: 'Start a practice quiz', my: 'လေ့ကျင့်မှု စတင်ရန်' },
    feature: /\b(?:quiz|normal practice|regular practice|practice|practise)\b|ပုံမှန်\s*လေ့ကျင့်|စ\s*ဖြေ/u,
    answer: {
      en: '1. On Today, tap Start practice.\n2. Choose a grade or subject. On Choose chapters, select the chapters you want or leave them unchecked to include them all.\n3. Tap Continue, set up the session, then tap Start practice.',
      my: '၁။ ယနေ့မှာ «ပုံမှန် လေ့ကျင့်ရန်» ကို နှိပ်ပါ။\n၂။ အတန်း ဒါမှမဟုတ် ဘာသာရပ်ကို ရွေးပါ။ «အခန်းများ ရွေးပါ» မျက်နှာပြင်မှာ ဖြေချင်တဲ့ အခန်းတွေကို ရွေးပါ။ တစ်ခန်းမှ မရွေးရင် အခန်းအားလုံး ပါဝင်ပါမယ်။\n၃။ «ဆက်ရန်» ကို နှိပ်ပြီး လေ့ကျင့်မှုအတွက် သတ်မှတ်ချက်တွေ ရွေးပါ။ ပြီးရင် «လေ့ကျင့်မှု စတင်ရန်» ကို နှိပ်ပါ။',
    },
    related: ['exam', 'offline', 'progress'],
  },
  exam: {
    screen: 'Subjects → Choose chapters → Setup → Result',
    title: { en: 'Timed exam', my: 'အချိန်ကန့်သတ် စာမေးပွဲ' },
    feature: /\b(?:timed exam|exam|countdown)\b|စာမေးပွဲ|အချိန်ကန့်သတ်/u,
    answer: {
      en: '1. Connect to the internet. On Today, tap Timed exam.\n2. Choose a grade or subject and select chapters if you want to limit the exam. Tap Continue, set up the exam, then tap Start exam.\n3. Open the completed result after submitting or when time expires.',
      my: '၁။ အင်တာနက် ချိတ်ပြီး ယနေ့မှာ အချိန်ကန့်သတ် စာမေးပွဲကို နှိပ်ပါ။\n၂။ အတန်း သို့မဟုတ် ဘာသာရပ်ကို ရွေးပြီး ဖြေချင်တဲ့ အခန်းတွေ ရွေးနိုင်ပါတယ်။ ဆက်ရန်ကို နှိပ်ပြီး သတ်မှတ်ချက်တွေ ရွေးကာ စာမေးပွဲ စတင်ရန်ကို နှိပ်ပါ။\n၃။ စာမေးပွဲ အပ်ပြီးရင် ဒါမှမဟုတ် အချိန်ကုန်ရင် ရလဒ်ကို ဖွင့်ကြည့်ပါ။',
    },
    related: ['practice', 'progress'],
  },
  offline: {
    screen: 'OfflineLibrary',
    title: { en: 'Download offline questions', my: 'အော့ဖ်လိုင်း မေးခွန်းများ' },
    feature: /\b(?:download|offline|question pack)\b|အော့ဖ်လိုင်း|ဒေါင်းလုဒ်|မေးခွန်းအစု/u,
    answer: {
      en: '1. While online, open Study → Offline library.\n2. Under Available packs, open a question pack and tap Download.\n3. While offline, open Offline library on Today and select the pack under Downloaded packs. To continue an active offline session, tap Resume offline practice on Today.',
      my: '၁။ အင်တာနက် ချိတ်ထားချိန်မှာ လေ့လာရန် → အော့ဖ်လိုင်း မေးခွန်းများကို ဖွင့်ပါ။\n၂။ ဒေါင်းလုဒ်ရနိုင်သော အစုများထဲက အစုတစ်ခုကို ဖွင့်ပြီး ဒေါင်းလုဒ်လုပ်ရန်ကို နှိပ်ပါ။\n၃။ အင်တာနက်မရှိချိန်မှာ ယနေ့က အော့ဖ်လိုင်း မေးခွန်းများကို ဖွင့်ပြီး ဒေါင်းလုဒ်လုပ်ထားသော အစုများထဲက အစုကို ရွေးပါ။ မပြီးသေးတဲ့ လေ့ကျင့်မှုကို ဆက်လုပ်ဖို့ ယနေ့မှာ အော့ဖ်လိုင်း လေ့ကျင့်မှု ဆက်ရန်ကို နှိပ်ပါ။',
    },
    related: ['practice', 'progress'],
  },
  progress: {
    screen: 'Progress / History',
    title: { en: 'Your progress', my: 'လေ့ကျင့်မှု တိုးတက်ချက်' },
    feature: /\b(?:progress|practice history|past results)\b|တိုးတက်(?:မှု|ချက်)|လေ့ကျင့်မှု\s*မှတ်တမ်း/u,
    answer: {
      en: 'Open Study → Your progress. To open an individual practice result, go to Today, then tap View all in the recent practice section.',
      my: 'လေ့လာရန် → လေ့ကျင့်မှု တိုးတက်ချက်ကို ဖွင့်ပါ။ ဖြေခဲ့တဲ့ လေ့ကျင့်မှုတစ်ခုရဲ့ ရလဒ်ကို ကြည့်ချင်ရင် ယနေ့မှာ မကြာသေးခင် လေ့ကျင့်မှုအောက်က အားလုံးကြည့်ရန်ကို နှိပ်ပါ။',
    },
    related: ['practice', 'exam'],
  },
  leaderboard: {
    screen: 'Leaderboard',
    title: { en: 'Leaderboard', my: 'အဆင့်စာရင်း' },
    feature: /\b(?:leaderboard|standings)\b|အဆင့်စာရင်း|အဆင့်ဇယား/u,
    answer: {
      en: 'Open Account → Leaderboard. You can also open Leaderboard from Study → Ranked competitions.',
      my: 'အကောင့် → အဆင့်စာရင်းကို ဖွင့်ပါ။ လေ့လာရန် → အဆင့်သတ်မှတ် ပြိုင်ပွဲများထဲကနေလည်း အဆင့်စာရင်းကို ဖွင့်နိုင်ပါတယ်။',
    },
    related: ['ranked'],
  },
  ranked: {
    screen: 'CompetitionHub',
    title: { en: 'Ranked competitions', my: 'အဆင့်သတ်မှတ် ပြိုင်ပွဲများ' },
    feature: /\b(?:ranked|competition|competitions)\b|ပြိုင်ပွဲ/u,
    answer: {
      en: 'Open Study → Ranked competitions while connected to the internet. Choose a listed event to see its schedule and entry requirements.',
      my: 'အင်တာနက် ချိတ်ပြီး လေ့လာရန် → အဆင့်သတ်မှတ် ပြိုင်ပွဲများကို ဖွင့်ပါ။ စာရင်းထဲက ပြိုင်ပွဲတစ်ခုကို ရွေးပြီး အချိန်နဲ့ ပါဝင်နိုင်မယ့် သတ်မှတ်ချက်တွေကို ကြည့်ပါ။',
    },
    related: ['leaderboard', 'exam'],
  },
  access: {
    screen: 'AccountAccess',
    title: { en: 'Account access', my: 'အကောင့် အသုံးပြုခွင့်' },
    feature: /\b(?:account access|premium access|subscription|entitlement)\b|အကောင့်\s*အသုံးပြုခွင့်|ပရီမီယံ\s*အသုံးပြုခွင့်/u,
    answer: {
      en: 'Open Account → Account access to see your current access.',
      my: 'လက်ရှိ အသုံးပြုခွင့်ကို အကောင့် → အကောင့် အသုံးပြုခွင့်မှာ ကြည့်ပါ။',
    },
    related: ['payment', 'signin', 'support'],
  },
  signin: {
    screen: 'Login',
    title: { en: 'Sign in to Reed', my: 'Reed အကောင့်ဝင်ရန်' },
    feature: /\b(?:log in|sign in|login|signing in)\b|အကောင့်\s*ဝင်/u,
    answer: {
      en: 'Check the connection and use the email you registered with. Check your password, then try Sign in again. If you still cannot sign in, contact the Reed team for account recovery. Keep your password and verification codes private.',
      my: 'အင်တာနက် ချိတ်ဆက်ထားကြောင်း စစ်ပါ။ အကောင့်ဖွင့်ခဲ့တဲ့ အီးမေးလ်ကို သုံးပါ။ စကားဝှက် စစ်ပြီး «အကောင့်ဝင်ရန်» ကို ပြန်နှိပ်ပါ။ ဝင်မရသေးရင် အကောင့် ပြန်ရယူဖို့ Reed အဖွဲ့ကို ဆက်သွယ်ပါ။ စကားဝှက်နဲ့ အတည်ပြုကုဒ်တွေကို ဘယ်သူ့ကိုမှ မပေးပါနဲ့။',
    },
    related: ['access', 'support'],
  },
  payment: {
    screen: 'Payment portal → history',
    title: { en: 'KPay payment review', my: 'KPay ငွေပေးချေမှု စစ်ဆေးခြင်း' },
    feature: /\b(?:kpay|kbzpay|payment|receipt|verification)\b|ငွေပေးချေ|ငွေလွှဲ|ငွေ\s*စစ်ဆေး/u,
    answer: {
      en: 'Reed’s separate payment portal shows available packages under the same account you use in Reed. After a KPay transfer, the portal collects the amount, transfer time, reference if available, and a screenshot. A staff reviewer checks the transfer independently before activating access. You can see updates in the portal’s payment history (ငွေလွှဲမှတ်တမ်း).',
      my: 'Reed ရဲ့ ငွေပေးချေမှု ဝက်ဘ်ဆိုက်မှာ Reed အကောင့်နဲ့ ဝင်တဲ့အခါ ရနိုင်တဲ့ အစီအစဉ်တွေကို ကြည့်နိုင်ပါတယ်။ KPay နဲ့ လွှဲပြီးနောက် ပမာဏ၊ လွှဲခဲ့တဲ့အချိန်၊ ရှိရင် ငွေလွှဲအမှတ်နဲ့ screenshot ကို အဲဒီဝက်ဘ်ဆိုက်မှာ တင်ရပါတယ်။ တင်ပြီးရင် ငွေလွှဲမှတ်တမ်းမှာ အခြေအနေကြည့်နိုင်ပါတယ်။ တာဝန်ရှိသူက ငွေလွှဲဝင်တာကို သီးခြား စစ်ဆေးအတည်ပြုပြီးမှ အသုံးပြုခွင့် ရပါမယ်။',
    },
    related: ['access', 'support'],
  },
  support: {
    screen: 'Support → SupportChat / Request support',
    title: { en: 'Help and support', my: 'အကူအညီ' },
    feature: /\b(?:help|support|support chat|support ticket|contact reed)\b|အကူအညီ|ဆက်သွယ်/u,
    answer: {
      en: 'Open Account → Help. Use the Request support section to send the Reed team a message. If Request support appears below a chat reply, tap it to open Help.',
      my: 'အကောင့် → အကူအညီကို ဖွင့်ပါ။ အကူအညီ တောင်းရန် အပိုင်းမှာ Reed အဖွဲ့ထံ စာပို့နိုင်ပါတယ်။ စကားပြောခန်း အဖြေအောက်မှာ အကူအညီ တောင်းရန် ပေါ်လာရင် နှိပ်ပြီး အကူအညီ စာမျက်နှာကို ဖွင့်နိုင်ပါတယ်။',
    },
    related: ['signin', 'access'],
  },
  chapters: {
    screen: 'Today → Start practice / Timed exam → Choose chapters',
    title: { en: 'Choosing chapters and difficulty', my: 'အခန်းနှင့် အခက်အခဲအဆင့် ရွေးချယ်ခြင်း' },
    feature: /\b(?:choose chapters|all chapters|leave (?:the )?chapters (?:unchecked|blank)|(?:chapter|chapters) (?:checkboxes|unchecked|selected))\b|အခန်း(?:များ)?\s*အားလုံး|အခန်း.{0,20}(?:မရွေး|မခြစ်)/u,
    answer: {
      en: 'On Choose chapters, select the chapters you want, or leave all boxes clear to include All chapters. Tap Continue in the bottom bar. The next screen shows how many questions match your difficulty. If the count is too low, choose more chapters, allow more difficulty levels, or reduce your requested count.',
      my: 'အခန်းများ ရွေးပါ စာမျက်နှာမှာ လေ့ကျင့်ချင်တဲ့ အခန်းတွေကို ရွေးပါ။ အခန်းအားလုံး ပါစေချင်ရင် ဘာတစ်ခုမှ မခြစ်ဘဲ အောက်က ဆက်ရန်ကို နှိပ်ပါ။ နောက်စာမျက်နှာမှာ အခက်အခဲအဆင့်နဲ့ ကိုက်တဲ့ မေးခွန်းအရေအတွက်ကို တွေ့ရပါမယ်။ မေးခွန်းနည်းနေရင် အခန်း သို့မဟုတ် အခက်အခဲအဆင့် ပိုရွေးပါ၊ ဒါမှမဟုတ် ဖြေမယ့်အရေအတွက်ကို လျှော့ပါ။',
    },
    related: ['practice', 'exam'],
  },
  missed: {
    screen: 'Practice result → Retry missed questions',
    title: { en: 'Retrying missed practice questions', my: 'မှားခဲ့တဲ့၊ မဖြေခဲ့တဲ့ မေးခွန်းများ ပြန်ဖြေရန်' },
    feature: /\b(?:retry (?:\d+ )?missed questions?|retry unanswered questions|retry (?:the )?(?:questions (?:i )?(?:missed|skipped)|skipped questions)|practi[cs]e (?:the )?questions i skipped)\b|လွတ်သွားသည့်\s*မေးခွန်း|မဖြေခဲ့တဲ့\s*မေးခွန်း.{0,18}ပြန်ဖြေ/u,
    answer: {
      en: 'On a completed practice result, tap Retry missed questions below the score. Reed starts a new session with available incorrect and unanswered questions from that result. For downloaded practice, Reed uses the eligible questions still on this device. The action appears when at least one question is available to retry.',
      my: 'လေ့ကျင့်မှု ပြီးဆုံးတဲ့အခါ ရမှတ်အောက်က “မှားခဲ့တဲ့၊ မဖြေခဲ့တဲ့ မေးခွန်း … ခု ပြန်ဖြေရန်” ခလုတ်ကို နှိပ်ပါ။ Reed က ဖြေမှားခဲ့တဲ့ မေးခွန်းတွေနဲ့ မဖြေခဲ့တဲ့ မေးခွန်းတွေထဲက လက်ရှိ ပြန်ဖြေလို့ရတာတွေကို စုပြီး လေ့ကျင့်မှုအသစ် ဖွင့်ပေးပါတယ်။ အော့ဖ်လိုင်း လေ့ကျင့်မှုအတွက် ဒီဖုန်းထဲမှာ ရှိသေးတဲ့ မေးခွန်းတွေကို သုံးပါတယ်။ ပြန်ဖြေလို့ရတဲ့ မေးခွန်း အနည်းဆုံးတစ်ခုရှိရင် ခလုတ်ပေါ်ပါမယ်။',
    },
    related: ['improve', 'offline'],
  },
  sounds: {
    screen: 'Account → Account settings → Practice sounds',
    title: { en: 'Practice sounds', my: 'လေ့ကျင့်မှု အသံများ' },
    feature: /\b(?:practice sounds?|quiz sounds?|no sound|mute practice|turn (?:on|off) (?:the )?sound)\b|လေ့ကျင့်မှု\s*အသံ|အသံမကြား/u,
    answer: {
      en: 'Open Account → Account settings → Practice sounds. Turn it on for feedback during regular practice, including downloaded questions. If you still hear nothing, check that your phone is in normal sound mode.',
      my: 'အကောင့် → အကောင့် ဆက်တင်များ → လေ့ကျင့်မှု အသံများကို ဖွင့်ပါ။ ဒေါင်းလုဒ်လုပ်ထားတဲ့ မေးခွန်းတွေအပါအဝင် ပုံမှန်လေ့ကျင့်ချိန်မှာ အသံကြားရပါမယ်။ အသံမကြားသေးရင် ဖုန်းကို အသံတိတ်ထားသလား စစ်ကြည့်ပါ။',
    },
    related: ['practice', 'offline'],
  },
  syncReview: {
    screen: 'Offline practice result → Help',
    title: { en: 'Offline result sync status', my: 'အော့ဖ်လိုင်း ရလဒ် ချိန်ကိုက်မှု အခြေအနေ' },
    feature: /\b(?:sync needs review|waiting to sync|saved on this phone|offline (?:result|score) (?:didn t|won t|did not) sync)\b|ချိန်ကိုက်.{0,24}(?:စစ်ဆေး|စောင့်ဆိုင်း)|အကောင့်သို့\s*ပို့(?:ရန်\s*စောင့်|ရာတွင်\s*စစ်ဆေး)/u,
    answer: {
      en: 'Saved on this phone · Waiting to sync means Reed is waiting for the server to confirm the result. Reconnect to let it sync. If the result says Sync needs review, open Help on that result. When online, send a support request with the subject and approximate practice time. You can return to the local result with Back.',
      my: '“အကောင့်သို့ ပို့ရန် စောင့်နေသည်” လို့ ပြရင် ရလဒ်ကို ဆာဗာက အတည်ပြုဖို့ စောင့်နေတာပါ။ အင်တာနက် ပြန်ချိတ်ပါ။ “အကောင့်သို့ ပို့ရာတွင် စစ်ဆေးရန် လိုသည်” လို့ ပြရင် ရလဒ်ပေါ်က အကူအညီကို နှိပ်ပါ။ အင်တာနက်ချိတ်ပြီးတဲ့အခါ ဘာသာရပ်နဲ့ လေ့ကျင့်ခဲ့တဲ့ ခန့်မှန်းအချိန်ကို ဖော်ပြပြီး အကူအညီ တောင်းပါ။ “ပြန်သွားရန်” ကို နှိပ်ပြီး ရလဒ်ကို ပြန်ကြည့်နိုင်ပါတယ်။',
    },
    related: ['offline', 'support'],
  },
} satisfies Record<string, Guide>;

export type GuideId = keyof typeof supportGuides;
export const timingQuestion = /\b(?:how long|when (?:will|does)|how many (?:days|hours)|eta)\b|ဘယ်လောက်\s*ကြာ|ဘယ်တော့|ဘယ်နှစ်\s*ရက်/u;
const navigation = /\b(?:where|start|begin|navigate|how (?:do|can|to)|find)\b|ဘယ်မှာ|ဘယ်က|ဘယ်နေရာ|ဘယ်လို|စရမလဲ|စဖြေရမလဲ/u;
const purchase = /\b(?:buy|purchase|pay for|pay with)\b.{0,40}\b(?:reed|subject|premium|kpay|kbzpay)\b|(?:ဘာသာရပ်|ပရီမီယံ).{0,35}ဝယ်/u;
const paymentShortcut = /^(?:pay|payment|kpay|kbzpay|how (?:to|(?:do|can) i) pay|ငွေပေးချေ(?:မှု)?|ငွေလွှဲ|ငွေ\s*ဘယ်လို\s*ပေးရမလဲ|ဘယ်လို\s*ငွေပေးချေရမလဲ)$/u;
const afterPayment = /\b(?:after (?:my |the )?(?:payment|transfer|i pay|i paid)|i (?:already )?paid)\b|ငွေ(?:လွှဲ|ပေးချေ).{0,24}ပြီး/u;
const process = /\b(?:kpay|kbzpay|verification|submit (?:a |my )?receipt|payment process|payment work|payment verification)\b|ငွေလွှဲ.{0,30}(?:ပြီး|ဘယ်လို)|ငွေပေးချေ.{0,30}(?:ဘယ်လို|စစ်ဆေး)/u;
const blockedAccess = /\b(?:locked|still can t access|not activated|no access)\b.*\b(?:approved|paid)\b|\b(?:approved|paid)\b.*\b(?:locked|still can t access|not activated|no access)\b|အတည်ပြု.*(?:ဖွင့်မရ|မရသေး)/u;
const loginProblem = /\b(?:can t|cannot|unable to|failed|won t|problem|trouble)\b|မရ|အမှား/u;
const shorts: Partial<Record<GuideId, readonly string[]>> = {
  about: ['reed', 'reed app', 'about reed', 'reed about', 'reed features', 'what can reed do', 'what does reed do', 'what can i do',
    'use reed', 'use the app', 'getting started',
    'reed အကြောင်း', 'reed ဆိုတာဘာလဲ', 'reed ဆိုတာ ဘာလဲ', 'reed ဘာလဲ', 'reed အသုံးပြုပုံ'],
  improve: ['improve', 'improve score', 'improve my score', 'improve my marks', 'improve my accuracy', 'get better', 'study tips',
    'တိုးတက်အောင် ဘယ်လိုလုပ်ရမလဲ', 'ရမှတ် တိုးတက်အောင်', 'အမှတ်တိုးချင်တယ်'],
  practice: ['practice', 'practise', 'quiz', 'quizzes', 'start', 'start practice', 'စဖြေ', 'လေ့ကျင့်', 'ပုံမှန် လေ့ကျင့်'],
  exam: ['exam', 'timed exam', 'စာမေးပွဲ', 'အချိန်ကန့်သတ် စာမေးပွဲ'],
  offline: ['offline', 'offline practice', 'offline library', 'question pack', 'question packs', 'practice without internet',
    'study without internet', 'practice without wifi', 'quiz no wifi', 'no internet quiz', 'အော့ဖ်လိုင်း', 'မေးခွန်းအစု',
    'လိုင်းမရှိဘဲ လေ့ကျင့်ချင်တယ်', 'လိုင်းမရှိဘဲ ဖြေလို့ရလား'],
  progress: ['progress', 'my progress', 'your progress', 'result', 'results', 'history', 'တိုးတက်မှု', 'လေ့ကျင့်မှု မှတ်တမ်း'],
  leaderboard: ['leaderboard', 'leaderboards', 'standings', 'အဆင့်စာရင်း', 'အဆင့်ဇယား'],
  ranked: ['ranked', 'competition', 'competitions', 'ranked competitions', 'ပြိုင်ပွဲ'],
  access: ['premium', 'reed premium', 'premium access', 'account access', 'is reed free', 'ပရီမီယံ', 'အကောင့် အသုံးပြုခွင့်'],
  register: ['register', 'sign up', 'create account', 'create an account', 'အကောင့်ဖွင့်', 'စာရင်းသွင်း'],
  signin: ['login', 'sign in', 'အကောင့်ဝင်'],
  support: ['help', 'support', 'help me', 'support chat', 'အကူအညီ', 'အကူအညီလိုတယ်'],
};

function shortGuide(text: string) {
  const subject = supportTopicText(text);
  return (Object.keys(shorts) as GuideId[]).find((id) => shorts[id]?.includes(subject));
}

export function asksAboutPayment(text: string) {
  return supportGuides.payment.feature.test(text) || purchase.test(text);
}

export function matchingGuides(text: string): GuideId[] {
  return (Object.keys(supportGuides) as GuideId[]).filter((id) => supportGuides[id].feature.test(text));
}

export function detailedGuide(text: string) {
  return (['chapters', 'missed', 'syncReview', 'sounds'] as const).find((id) => supportGuides[id].feature.test(text));
}

export function workflowGuide(text: string): GuideId | undefined {
  if (blockedAccess.test(text)) return 'access';
  if (paymentShortcut.test(text) || purchase.test(text) || afterPayment.test(text) ||
      (asksAboutPayment(text) && (process.test(text) || timingQuestion.test(text)))) return 'payment';
  const shortcut = shortGuide(text);
  if (shortcut) return shortcut;
  const matches = matchingGuides(text);
  if (matches.includes('signin') && loginProblem.test(text)) return 'signin';
  if (matches.includes('improve')) return 'improve';
  if (!navigation.test(text) || /\b(?:why|remove|delete|reset|restore|apk|install|app update|answer keys|sync)\b|အပ်ဒိတ်|အဖြေမှား|ဘယ်နှစ်/u.test(text)) return undefined;
  return (['register', 'leaderboard', 'ranked', 'offline', 'progress', 'exam', 'access', 'support', 'practice'] as const)
    .find((id) => matches.includes(id));
}

export function isFollowUp(text: string) {
  return /^(?:(?:and|so) )?(?:how long(?: does (?:it|approval|review) take| (?:before|until) approval)?|when will it (?:be ready|finish|be approved)|where(?: is it| (?:do|can) i (?:find|open|check) it)|how (?:do|can) i (?:start|do|open|check) (?:it|that)|what (?:is next|next|do i do next)|(?:အတည်ပြု.{0,14})?ဘယ်လောက်\s*ကြာ(?:မလဲ|လဲ)?|ဘယ်မှာ(?:\s*ကြည့်ရမလဲ)?|ဘာဆက်လုပ်ရမလဲ)$/u.test(text);
}

export function guideAnswer(id: GuideId, language: FaqLanguage, message: string, entry?: SupportEntry) {
  if (id === 'access' && /^(?:(?:reed )?premium|is reed free|ပရီမီယံ)$/u.test(supportTopicText(message))) return language === 'my'
    ? 'Reed မှာ အခမဲ့ လေ့ကျင့်နိုင်တဲ့ မေးခွန်းတွေနဲ့ ပရီမီယံ အသုံးပြုခွင့် လိုတဲ့ အကြောင်းအရာတွေ ရှိပါတယ်။ သင့်အကောင့်နဲ့ ဘာတွေသုံးနိုင်လဲ သိဖို့ အကောင့် → အကောင့် အသုံးပြုခွင့်ကို ကြည့်ပါ။'
    : 'Reed offers free practice questions. Some content requires Premium access. Open Account → Account access to see what your account can use.';
  if (id === 'access' && blockedAccess.test(message)) return language === 'my'
    ? 'အင်တာနက် ပြန်ချိတ်ပြီး ငွေပေးချေမှု ဝက်ဘ်ဆိုက်မှာ သုံးခဲ့တဲ့ Reed အကောင့်နဲ့ပဲ ဝင်ထားတာ သေချာပါစေ။ လက်ရှိ အသုံးပြုခွင့်ကို အကောင့် → အကောင့် အသုံးပြုခွင့်မှာ ကြည့်ပါ။'
    : 'Reconnect and check you are signed in with the same Reed account used in the payment portal. Open Account → Account access to see your current access.';
  if (id === 'payment' && timingQuestion.test(message)) return language === 'my'
    ? 'Reed မှာ ငွေပေးချေမှု စစ်ဆေးကြာချိန်ကို ထုတ်ပြန်ထားတာ မရှိသေးပါ။ တာဝန်ရှိသူက ငွေလွှဲဝင်တာကို စစ်ဆေးပါတယ်။ လက်ရှိ အခြေအနေကို ငွေပေးချေမှု ဝက်ဘ်ဆိုက်ရဲ့ ငွေလွှဲမှတ်တမ်းမှာ ကြည့်ပါ။'
    : 'Reed has no published review time. A staff reviewer checks the transfer. See the latest status in the payment portal’s payment history (ငွေလွှဲမှတ်တမ်း).';
  if (id === 'payment' && afterPayment.test(message)) return language === 'my'
    ? 'ငွေပေးချေမှု ဝက်ဘ်ဆိုက်မှာ ပမာဏ၊ လွှဲခဲ့တဲ့အချိန်၊ ရှိရင် ငွေလွှဲအမှတ်နဲ့ screenshot ကို တင်ပါ။ တင်ပြီးရင် ငွေလွှဲမှတ်တမ်းမှာ အခြေအနေကြည့်ပါ။ တာဝန်ရှိသူက ငွေလွှဲဝင်တာကို သီးခြား စစ်ဆေးပါတယ်။ အချက်အလက် ထပ်လိုရင် ငွေလွှဲမှတ်တမ်းမှာ တောင်းထားတာကို ဖြည့်ပေးပါ။'
    : 'In the payment portal, submit the transfer amount, time, reference if available, and a screenshot. A staff reviewer checks that the money arrived. Open payment history (ငွေလွှဲမှတ်တမ်း) to see the status and provide more information if requested.';
  if (id === 'payment' && /\bwhere\b|ဘယ်မှာ/u.test(message) && isFollowUp(message)) return language === 'my'
    ? 'Reed အကောင့်နဲ့ ငွေပေးချေမှု ဝက်ဘ်ဆိုက်မှာ ဝင်ပြီး ငွေလွှဲမှတ်တမ်းကို ဖွင့်ပါ။ အဲဒီမှာ လက်ရှိ စစ်ဆေးမှု အခြေအနေကို ကြည့်နိုင်ပါတယ်။'
    : 'Sign in to the payment portal with your Reed account. Open payment history (ငွေလွှဲမှတ်တမ်း) to see the review status.';
  if (id === 'support' && entry === 'help') return language === 'my'
    ? 'အကူအညီ စာမျက်နှာရဲ့ အကူအညီ တောင်းရန် အပိုင်းမှာ Reed အဖွဲ့ထံ စာပို့နိုင်ပါတယ်။'
    : 'On Help, use the Request support section to send the Reed team a message.';
  return supportGuides[id].answer[language];
}

export function priorGuide(question: string): GuideId | undefined {
  const text = normalizeSupport(question);
  const matches = matchingGuides(text);
  return detailedGuide(text) ?? workflowGuide(text) ?? (matches.length === 1 ? matches[0] : undefined);
}
