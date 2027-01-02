import { compactMyanmarSupport, normalizeSupport, supportTopicText, type FaqLanguage } from './support-knowledge';

export type SupportEntry = 'account' | 'help';
export type SupportDistribution = 'play' | 'beta';

export function isPlaySafeSupportText(value: string): boolean {
  return !/\b(?:kpay|kbzpay|wave\s*pay|wave|buy\s+premium|private\s+android\s+beta|payment\s+portal)\b/iu.test(value);
}
type Localized = Record<FaqLanguage, string>;
type Guide = {
  screen: string;
  title: Localized;
  answer: Localized;
  feature: RegExp;
  related: readonly string[];
};

// Navigation from LearningScreens.kt, OfflineScreens.kt and SupportChatScreen.kt.
// Payment guidance from PAYMENT_SYSTEM.md and the Android learner guide.
export const supportGuides = {
  about: {
    screen: 'Today / Study / Notes / Account',
    title: { en: 'About Reed', my: 'Reed အကြောင်း' },
    feature: /\b(?:about reed|reed app|reed features)\b|reed\s*(?:အကြောင်း|ဆိုတာ)/u,
    answer: {
      en: 'Reed is an Android study app for learners in Myanmar. You can practise objective questions by subject and topic, take timed exams, download question packs for offline use, review your mistakes, and read offline Grammar, Myanmar, Physics, Chemistry, Economics, and English notes. On Today, tap Choose a subject to begin, or open Notes for free offline cards and reading notes.',
      my: 'Reed ဟာ မြန်မာနိုင်ငံက သင်ယူသူတွေအတွက် Android လေ့ကျင့်ရေးအက်ပ်ပါ။ ဘာသာရပ်နဲ့ အခန်းအလိုက် မေးခွန်းတွေကို လေ့ကျင့်နိုင်ပါတယ်။ အချိန်ကန့်သတ် စာမေးပွဲ ဖြေနိုင်သလို အင်တာနက်မရှိချိန် လေ့ကျင့်ဖို့ မေးခွန်းအစုတွေကို ဒေါင်းလုဒ်လုပ်ထားနိုင်ပါတယ်။ မှတ်စု (Notes) ထဲမှာ Grammar၊ မြန်မာစာ၊ ရူပဗေဒ၊ ဓာတုဗေဒ၊ ဘောဂဗေဒနဲ့ အင်္ဂလိပ်စာ မှတ်စုတွေကို အင်တာနက်မလိုဘဲ ဖတ်နိုင်ပါတယ်။',
    },
    related: ['practice', 'grammarNotes', 'offline'],
  },
  updates: {
    screen: 'Today / Study / Notes / Account',
    title: { en: 'What’s new in Reed', my: 'Reed ရဲ့ လုပ်ဆောင်ချက်အသစ်များ' },
    feature: /^(?:what s new|what is new|new features|recent changes)$|\b(?:what(?: s| is) new in (?:reed|the (?:reed )?app)|reed (?:new features|recent changes)|new reed features|what changed (?:in|on) (?:reed|the (?:reed )?app|(?:the )?today tab)|what(?: s| is) on (?:the )?today tab)\b|reed.{0,16}(?:ဘာအသစ်|ဘာတွေ\s*ပြောင်း|လုပ်ဆောင်ချက်\s*အသစ်)/u,
    answer: {
      en: 'On Today, the gold Daily Exam card shows the schedule and the action available now. Tap your photo at the top to open Profile. The trophy beside your name shows your Elo when available. Tap Today’s practice for daily statistics, Choose a subject directly below it, or Timed exam below. Find recent sessions in Study → History, and open Notes → Grammar for free notes and Premium self-checks. In Account → Profile, the calendar opens Daily Leaderboard and the trophy opens Leaderboard.',
      my: 'ယနေ့မှာ ရွှေရောင် နေ့စဉ် စာမေးပွဲကတ်က အချိန်ဇယားနဲ့ လက်ရှိ သုံးနိုင်တဲ့ ခလုတ်ကို ပြပါတယ်။ အပေါ်က ကိုယ်ရေးပုံကို နှိပ်ရင် Profile ပွင့်ပါတယ်။ Elo ရှိရင် နာမည်ဘေးက ဆုဖလားပုံနဲ့အတူ ပြပါတယ်။ ယနေ့ လေ့ကျင့်မှုမှာ စာရင်းအင်းကြည့်နိုင်ပြီး သူ့အောက်မှာ ဘာသာရပ် ရွေးပါ နဲ့ အချိန်ကန့်သတ် စာမေးပွဲ ဖြေနိုင်ပါတယ်။ အရင်လေ့ကျင့်မှုတွေကို လေ့လာရန် → မှတ်တမ်းမှာ ကြည့်ပါ။ မှတ်စု → Grammar မှာ မှတ်စုကို အခမဲ့ဖတ်နိုင်ပြီး ကိုယ်တိုင်ဖြေဆိုဖို့ Premium အပြည့်လိုပါတယ်။ အကောင့် → ကိုယ်ရေးအချက်အလက်မှာ ပြက္ခဒိန်ပုံက နေ့စဉ် အဆင့်ဇယားကို ဖွင့်ပြီး ဖလားပုံက အဆင့်စာရင်းကို ဖွင့်ပါတယ်။',
    },
    related: ['dailyExam', 'grammarNotes', 'learningProfile', 'practiceHistory'],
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
      en: 'On the Reed sign-in screen, use Continue with Google if it is available. To register with email, tap Create account, enter your email, then choose and confirm a password. If you already have a Reed account, use your original sign-in method to keep access to your synced progress.',
      my: 'Reed အကောင့်ဝင်တဲ့ မျက်နှာပြင်မှာ «Google ဖြင့် ဆက်လုပ်ရန်» ပေါ်ရင် နှိပ်နိုင်ပါတယ်။ အီးမေးလ်ဖြင့် စာရင်းသွင်းလိုရင် «အကောင့်ဖွင့်ရန်» ကို နှိပ်ပြီး အီးမေးလ် ထည့်ပါ။ စကားဝှက် သတ်မှတ်ပြီး အတည်ပြုပါ။ ချိန်ကိုက်ထားတဲ့ လေ့ကျင့်မှုတွေ ပြန်ကြည့်ဖို့ မူလ အကောင့်ဝင်နည်းကို သုံးပါ။',
    },
    related: ['signin', 'access', 'practice'],
  },
  practice: {
    screen: 'Today → Choose a subject → Chapter → Quiz type → Whole chapter or subsection → Setup',
    title: { en: 'Start a practice quiz', my: 'လေ့ကျင့်မှု စတင်ရန်' },
    feature: /\b(?:quiz|normal practice|regular practice|practice|practise)\b|ပုံမှန်\s*လေ့ကျင့်|စ\s*ဖြေ/u,
    answer: {
      en: '1. On Today, tap Choose a subject. To change grade or combination, tap your photo and open Learning Profile.\n2. Tap a card in the subject grid, choose one chapter and a quiz type, then choose Whole chapter or an available subsection.\n3. Mathematics skips the quiz type when only MCQ is available. Reed selects up to 50 questions. Tap Start practice. For Grade 12 past papers, start from Old questions. For Fill in the Blank, type the full word including any initial letter.',
      my: '၁။ ယနေ့မှာ ဘာသာရပ် ရွေးပါ ကို နှိပ်ပါ။ အတန်းနဲ့ ဘာသာတွဲပြောင်းဖို့ ကိုယ်ရေးပုံကိုနှိပ်ပြီး Learning Profile ကို ဖွင့်ပါ။\n၂။ ဘာသာရပ်ကတ်ကို နှိပ်ပြီး အခန်းတစ်ခန်းနဲ့ မေးခွန်းအမျိုးအစားကို ရွေးပါ။ အခန်းတစ်ခုလုံး သို့မဟုတ် ရနိုင်တဲ့ အခန်းခွဲကို ရွေးပါ။\n၃။ သင်္ချာမှာ MCQ တစ်မျိုးတည်းရှိရင် အလိုအလျောက်ရွေးပါတယ်။ မေးခွန်း ၅၀ အထိ အလိုအလျောက်ရွေးပေးပါတယ်။ လေ့ကျင့်မှု စတင်ရန် ကို နှိပ်ပါ။ Grade 12 စာမေးပွဲဟောင်းတွေအတွက် မေးခွန်းဟောင်း မှာ စတင်ပါ။ ကွက်လပ်ဖြည့်မှာ ပေးထားတဲ့ အစစာလုံးအပါအဝင် စကားလုံးအပြည့် ရေးပါ။',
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
      en: '1. While online, open Study → Offline library.\n2. Open Find packs and choose a subject. Tap Download all for the whole subject or pick one part. Confirm Download.\n3. While offline, open Offline library on Today and select the subject and pack in Downloaded, then tap Practice.',
      my: '၁။ အင်တာနက် ချိတ်ထားချိန်မှာ လေ့လာရန် → အော့ဖ်လိုင်း မေးခွန်းများကို ဖွင့်ပါ။\n၂။ မေးခွန်းအုပ် ရှာရန်မှာ ဘာသာရပ်ရွေးပြီး အားလုံး ဒေါင်းလုဒ်လုပ်ရန်ကို နှိပ်ပါ သို့မဟုတ် အစုတစ်ခုကို ရွေးပါ။ ပြီးရင် ဒေါင်းလုဒ်လုပ်ရန်ကို နှိပ်ပါ။\n၃။ အင်တာနက်မရှိချိန်မှာ ယနေ့က အော့ဖ်လိုင်း မေးခွန်းများကို ဖွင့်ပြီး ဒေါင်းလုဒ်များမှာ ဘာသာရပ်နဲ့ အစုကို ရွေးပြီး လေ့ကျင့်ရန်ကို နှိပ်ပါ။',
    },
    related: ['practice', 'progress'],
  },
  progress: {
    screen: 'Progress / History',
    title: { en: 'Your progress', my: 'လေ့ကျင့်မှု တိုးတက်ချက်' },
    feature: /\b(?:progress|practice history|past results)\b|တိုးတက်(?:မှု|ချက်)|လေ့ကျင့်မှု\s*မှတ်တမ်း/u,
    answer: {
      en: 'Open Study → Your progress for your overall progress. To open an individual result, use Study → History. Choose the session, then open Questions to review your answers.',
      my: 'လေ့ကျင့်မှု တိုးတက်ချက်ကို ကြည့်ဖို့ လေ့လာရန် → လေ့ကျင့်မှု တိုးတက်ချက်ကို ဖွင့်ပါ။ ရလဒ်တစ်ခုကို ကြည့်ဖို့ လေ့လာရန် → မှတ်တမ်းကို ဖွင့်ပါ။ လေ့ကျင့်မှုတစ်ခု ရွေးပြီး မေးခွန်းများမှာ ကိုယ်ဖြေထားတာကို ပြန်ကြည့်ပါ။',
    },
    related: ['practice', 'exam'],
  },
  practiceHistory: {
    screen: 'Study → History',
    title: { en: 'Recent practice and History', my: 'မကြာသေးမီ လေ့ကျင့်မှုများနှင့် မှတ်တမ်း' },
    feature: /\b(?:recent practice|history filters?|filter (?:my |the )?(?:practice )?history)\b|\b(?:history|practice (?:logs?|sessions?)|old results)\b.{0,48}\b(?:missing|disappear\w*|reset|deleted|still show\w*)\b|\b(?:missing|deleted|reset)\b.{0,48}\b(?:practice history|practice logs?|practice sessions?)\b|မကြာသေးမီ\s*လေ့ကျင့်မှု|မှတ်တမ်း.{0,24}(?:စစ်ထုတ်|ပျောက်|မပေါ်)/u,
    answer: {
      en: 'Open Study → History. Online history hides sessions whose question details were removed. Reopen Reed while connected to refresh the list. On builds with History filters, use All, Practice or Timed exam and swipe the date filters to change the time range. Sessions saved only on this phone are under Offline library → History.',
      my: 'လေ့လာရန် → မှတ်တမ်းကို ဖွင့်ပါ။ မေးခွန်းအသေးစိတ် ဖယ်ထားတဲ့ လေ့ကျင့်မှုတွေကို အွန်လိုင်း မှတ်တမ်းမှာ မပြတော့ပါ။ စာရင်းအသစ်ကြည့်ဖို့ အင်တာနက်ချိတ်ပြီး Reed ကို ပြန်ဖွင့်ပါ။ စစ်ထုတ်ခလုတ်တွေ ပါတဲ့ ဗားရှင်းမှာ အားလုံး၊ ပုံမှန် လေ့ကျင့်မှု သို့မဟုတ် အချိန်ကန့်သတ် စာမေးပွဲကို ရွေးပါ။ ရက်အပိုင်းအခြား ရွေးဖို့ ရက်စွဲခလုတ်တွေကို ဘေးတိုက်ဆွဲပါ။ ဒီဖုန်းထဲမှာပဲ သိမ်းထားတဲ့ လေ့ကျင့်မှုတွေကို အော့ဖ်လိုင်း မေးခွန်းများ → မှတ်တမ်းမှာ ကြည့်နိုင်ပါတယ်။',
    },
    related: ['progress', 'resultReview', 'offline'],
  },
  adminBatch: {
    screen: 'Admin → Questions → In Review / Approved',
    title: { en: 'Bulk Allow and Publish', my: 'မေးခွန်းများ အစုလိုက် အတည်ပြုခြင်းနှင့် ထုတ်ဝေခြင်း' },
    feature: /\b(?:bulk (?:question )?(?:allow|approv\w*|publish\w*)|batch (?:allow|approv\w*|publish\w*)|allow selected|publish selected|(?:approve|allow|publish).{0,20}(?:in bulk|multiple questions))\b|ရွေးထားသည်များ\s*(?:အတည်ပြု|ထုတ်ဝေ)|အစုလိုက်.{0,18}(?:အတည်ပြု|ထုတ်ဝေ)|(?:အတည်ပြု|ထုတ်ဝေ).{0,18}အစုလိုက်/u,
    answer: {
      en: 'In Admin → Questions, open In Review and choose Allow selected to approve a batch. Open Approved and choose Publish selected to publish it. Select up to 20 eligible questions, review the count and confirm. Each action requires its own permission. You can’t approve a revision you authored, edited or explained. If a revision changed, the entire batch stays unchanged. Use Refresh questions and select again.',
      my: 'Admin → မေးခွန်းများမှာ စစ်ဆေးနေတဲ့ စာရင်းကို ဖွင့်ပြီး ရွေးထားသည်များ အတည်ပြုရန်ကို သုံးပါ။ ထုတ်ဝေဖို့ အတည်ပြုပြီးသား စာရင်းမှာ ရွေးထားသည်များ ထုတ်ဝေရန်ကို သုံးပါ။ သတ်မှတ်ချက်ပြည့်မီတဲ့ မေးခွန်း ၂၀ အထိ ရွေးပြီး အရေအတွက်ကို စစ်ကာ အတည်ပြုပါ။ လုပ်ဆောင်ချက်တစ်ခုစီအတွက် သက်ဆိုင်ရာ ခွင့်ပြုချက် လိုပါတယ်။ ကိုယ်တိုင် ရေးသား၊ တည်းဖြတ် သို့မဟုတ် ရှင်းလင်းချက် ရေးထားတဲ့မူကို အတည်ပြုလို့ မရပါ။ မူတစ်ခု ပြောင်းသွားရင် အစုတစ်ခုလုံးကို မလုပ်ဆောင်ပါ။ မေးခွန်းစာရင်း ပြန်ဖွင့်ရန်ကို နှိပ်ပြီး ပြန်ရွေးပါ။',
    },
    related: ['adminDashboard', 'adminImport'],
  },
  adminImport: {
    screen: 'Admin → Questions → Import from GitHub',
    title: { en: 'Import questions from GitHub', my: 'GitHub မှ မေးခွန်းများ တင်သွင်းရန်' },
    feature: /\b(?:import\w*|reimport\w*|re import\w*).{0,50}\bgithub\b|\bgithub\b.{0,36}\b(?:import\w*|drafts?|question bank)\b|github.{0,26}(?:တင်သွင်း|ပြန်သွင်း)|(?:တင်သွင်း|ပြန်သွင်း).{0,26}github/u,
    answer: {
      en: 'In Admin → Questions → Import from GitHub, choose Find source files, select the source chapter and destination, then open Preview questions. Check the preview and choose Import drafts. Fix or deselect any file that blocks the preview. Add missing explanations in the Draft queue, then submit the drafts for review. Learners see them after publication. In the app, GitHub reimports create new questions and can’t restore earlier practice answers.',
      my: 'Admin → မေးခွန်းများ → GitHub မှ တင်သွင်းရန်ကို ဖွင့်ပါ။ မူရင်းဖိုင်တွေ ရှာပြီး အခန်းနဲ့ Reed ထဲက သွင်းမယ့်နေရာကို ရွေးပါ။ ကြိုကြည့်ပြီး စစ်ဆေးကာ မူကြမ်းအဖြစ် တင်သွင်းပါ။ ကြိုကြည့်လို့မရအောင် တားနေတဲ့ဖိုင်ကို ပြင်ပါ၊ ဒါမှမဟုတ် ရွေးထားမှုကို ဖယ်ပါ။ မူကြမ်းစာရင်းမှာ လိုတဲ့ ရှင်းလင်းချက်တွေ ထည့်ပြီး စစ်ဆေးရန် ပို့ပါ။ ထုတ်ဝေပြီးမှ သင်ယူသူတွေ မြင်ရပါမယ်။ GitHub ကနေ ပြန်သွင်းရင် မေးခွန်းအသစ်တွေ ဖန်တီးပေးပြီး အရင်ဖြေဆိုချက်တွေ ပြန်မရပါ။',
    },
    related: ['adminBatch', 'practiceHistory'],
  },
  adminDashboard: {
    screen: 'Admin → Dashboard / Questions',
    title: { en: 'Admin Dashboard and question queues', my: 'Admin ပင်မစာမျက်နှာနှင့် မေးခွန်းစာရင်းများ' },
    feature: /\b(?:admin (?:dashboard|cms|updates?|theme|loading|startup|sidebar|dropdown)|dashboard.{0,28}admin|question queues|admin.{0,45}(?:what.{0,4}new|what changed|loading|stuck|dark mode|liquid glass|theme|drop\s*downs?|more filters|work queues)|(?:what.{0,4}new|what changed|loading|dark mode|liquid glass|theme|drop\s*downs?).{0,38}admin|pause tips)\b|admin.{0,34}(?:ပင်မ|အသစ်|ပြောင်း|ဖွင့်|အကြံပြုချက်|မုဒ်|စစ်ထုတ်)|အခြေအနေအလိုက်\s*မေးခွန်းများ|အကြံပြုချက်များ\s*ခေတ္တရပ်ရန်/u,
    answer: {
      en: 'Use Work queues on the Admin Dashboard to jump to review and publishing. The sidebar groups desks by role. On a narrow screen, use Question queues to switch lists and More filters for subject or topic. Admin follows your device’s light or dark mode until you use the sun or moon in the header. During startup, Pause tips keeps one tip visible. If loading fails, choose Retry. Admin also supports Bulk Allow, Bulk Publish and GitHub draft imports.',
      my: 'Admin ပင်မစာမျက်နှာက လုပ်ဆောင်ရန်မှာ စစ်ဆေးမယ့်စာရင်းနဲ့ ထုတ်ဝေမယ့်စာရင်းကို တိုက်ရိုက်ဖွင့်နိုင်ပါတယ်။ ဘေးမီနူးမှာ သင့်တာဝန်နဲ့ သက်ဆိုင်တဲ့ အပိုင်းတွေ ပေါ်ပါမယ်။ မျက်နှာပြင်ကျဉ်းရင် အခြေအနေအလိုက် မေးခွန်းများနဲ့ စာရင်းပြောင်းပြီး နောက်ထပ် စစ်ထုတ်ရန်မှာ ဘာသာရပ် သို့မဟုတ် အခန်း ရွေးပါ။ Admin က စက်ရဲ့ အလင်း၊ အမှောင်မုဒ်အတိုင်း ပြပြီး အပေါ်ဘက်က နေ၊ လ ခလုတ်နဲ့ ပြောင်းနိုင်ပါတယ်။ ဖွင့်နေချိန် အကြံပြုချက်များ ခေတ္တရပ်ရန်ကို နှိပ်ရင် လက်ရှိအကြံပြုချက် ဆက်ပြပါမယ်။ ဖွင့်မရရင် ပြန်စမ်းပါ။ မေးခွန်းတွေကို အစုလိုက် အတည်ပြု၊ ထုတ်ဝေနိုင်ပြီး GitHub ကနေ မူကြမ်းတင်သွင်းနိုင်ပါတယ်။',
    },
    related: ['adminBatch', 'adminImport'],
  },
  dailyLeaderboard: {
    screen: 'Account → Profile → Daily Leaderboard',
    title: { en: 'Daily Leaderboard', my: 'နေ့စဉ် အဆင့်ဇယား' },
    feature: /\b(?:daily (?:exam )?(?:leaderboards?|standings|rankings?|rank|results?)|calendar (?:leaderboard|ranking) icon)\b|နေ့စဉ်\s*(?:စာမေးပွဲ\s*)?(?:အဆင့်ဇယား|အဆင့်စာရင်း|ရလဒ်)/u,
    answer: {
      en: 'Open Account → Profile → Daily Leaderboard using the calendar with a gold podium. It shows Daily Exam standings for the selected grade and exam date. Biology and Economics learners rank together within their grade. Today’s standings show as calculating until 9:00 PM Myanmar time, and the previous day’s published standings remain visible until the next Daily Exam starts. For weekly or Elo rankings, open Leaderboard using the trophy.',
      my: 'အကောင့် → ကိုယ်ရေးအချက်အလက် → နေ့စဉ် အဆင့်ဇယားကို နှိပ်ပါ။ ရွှေရောင် ဆုစင်ပါတဲ့ ပြက္ခဒိန်ပုံကို ရှာပါ။ ရွေးထားတဲ့ ရက်နဲ့ အတန်းအတွက် နေ့စဉ် စာမေးပွဲရလဒ်ကို ပြပါတယ်။ အတန်းတူရင် Bio တွဲနဲ့ Eco တွဲကို အတူ အဆင့်သတ်မှတ်ပါတယ်။ ယနေ့ အဆင့်ဇယားကို မြန်မာစံတော်ချိန် ည ၉:၀၀ နာရီအထိ တွက်ချက်နေကြောင်း ပြပြီး နောက်နေ့ နေ့စဉ် စာမေးပွဲ မစမီအထိ ယခင်ရက်က ထုတ်ပြန်ပြီးသား အဆင့်ဇယားကို ဆက်ပြထားပါမယ်။ အပတ်စဉ် ဒါမှမဟုတ် Elo အဆင့်တွေကို ဖလားပုံပါတဲ့ အဆင့်စာရင်းမှာ ကြည့်ပါ။',
    },
    related: ['dailyExam', 'leaderboard'],
  },
  leaderboard: {
    screen: 'Leaderboard',
    title: { en: 'Leaderboard', my: 'အဆင့်စာရင်း' },
    feature: /\b(?:leaderboard|standings)\b|အဆင့်စာရင်း|အဆင့်ဇယား/u,
    answer: {
      en: 'Open Account → Profile → Leaderboard using the trophy for weekly and Elo rankings. You can also find it under Study → Ranked competitions → Rankings.',
      my: 'အပတ်စဉ်နဲ့ Elo အဆင့်တွေကို အကောင့် → ကိုယ်ရေးအချက်အလက် → အဆင့်စာရင်းမှာ ဖလားပုံကို နှိပ်ပြီး ကြည့်ပါ။ လေ့လာရန် → အဆင့်သတ်မှတ် ပြိုင်ပွဲများ → အဆင့်များထဲကနေလည်း ဖွင့်နိုင်ပါတယ်။',
    },
    related: ['ranked'],
  },
  ranked: {
    screen: 'CompetitionHub',
    title: { en: 'Ranked competitions', my: 'အဆင့်သတ်မှတ် ပြိုင်ပွဲများ' },
    feature: /\b(?:ranked|competition|competitions)\b|ပြိုင်ပွဲ/u,
    answer: {
      en: 'Open Study → Ranked competitions while online. Choose an event to see the Myanmar opening and closing times and entry rules. Scheduled competitions are open to Free and Premium learners. A late start gives you only the remaining time.',
      my: 'အင်တာနက် ချိတ်ပြီး လေ့လာရန် → အဆင့်သတ်မှတ် ပြိုင်ပွဲများကို ဖွင့်ပါ။ ပြိုင်ပွဲတစ်ခုကို ရွေးပြီး မြန်မာစံတော်ချိန်ဖြင့် ဖွင့်ချိန်၊ ပိတ်ချိန်နှင့် ပါဝင်ရန် သတ်မှတ်ချက်များကို ကြည့်ပါ။ သတ်မှတ်ချိန်ပြိုင်ပွဲများကို Free နှင့် Premium နှစ်မျိုးလုံး ပါဝင်နိုင်ပါသည်။ နောက်ကျမှ စပါက ကျန်သည့်အချိန်အတွင်း ဖြေဆိုရပါမည်။',
    },
    related: ['dailyExam', 'leaderboard', 'exam'],
  },
  learningProfile: {
    screen: 'Account → Profile → Learning Profile',
    title: { en: 'Grade and Subject Combination', my: 'အတန်းနှင့် ဘာသာတွဲ' },
    feature: /\b(?:learning profile|subject combination|biology combination|economics combination|(?:choose|set|switch|change|select) (?:my |your |a )?grade)\b|အတန်း.{0,14}(?:ရွေး|ပြောင်း|သတ်မှတ်)|ဘာသာတွဲ|သင်ယူမှု\s*အချက်အလက်/u,
    answer: {
      en: 'Tap your photo at the top or open Account → Profile → Learning Profile. Select your grade (Grade 10, Grade 11, or Grade 12) and subject combination (Biology Combination or Economics Combination). Your selection syncs to your account across devices and filters subjects, practice, timed exams, Daily Exam, and offline packs. You cannot change your profile during an active exam.',
      my: 'အပေါ်က ကိုယ်ရေးပုံကို နှိပ်ပြီး Profile → Learning Profile မှာ သင်၏အတန်း (Grade 10, Grade 11, Grade 12) နှင့် ဘာသာတွဲ (Bio တွဲ သို့မဟုတ် Eco တွဲ) ကို ရွေးချယ်ပါ။ ရွေးချယ်မှုသည် စက်အားလုံးတွင် သင့်အကောင့်နှင့် ချိတ်ဆက်သိမ်းဆည်းပေးပြီး ဘာသာရပ်များ၊ လေ့ကျင့်မှု၊ အချိန်ကန့်သတ် စာမေးပွဲ၊ နေ့စဉ် စာမေးပွဲနှင့် အော့ဖ်လိုင်း မေးခွန်းများကို စစ်ထုတ်ပေးပါသည်။ စာမေးပွဲ ဖြေဆိုနေစဉ်အတွင်း ပြောင်းလဲ၍ မရပါ။',
    },
    related: ['dailyExam', 'practice', 'offline'],
  },
  dailyExam: {
    screen: 'Today / Study → Ranked competitions → Daily Exam',
    title: { en: 'Daily Exam', my: 'နေ့စဉ် စာမေးပွဲ' },
    feature: /\b(?:daily exam|gold exam card)\b|နေ့စဉ်\s*စာမေးပွဲ/u,
    answer: {
      en: 'On Today, open the gold Daily Exam card. Tap the card for details. Before entry, tap Remind me and allow notifications. Delivery needs a connection and may be delayed. Use Join Daily Exam during entry or Resume exam for an active sitting. By default, entry opens at 6:00 PM Myanmar time and closes at 6:05 PM. The default paper has 18 questions across six subjects in 60 seconds. Every admitted learner receives the full configured exam duration. Both Free and Premium learners get one attempt per Myanmar date. Your personal score appears immediately when you finish, while today’s grade-separated Daily Leaderboard updates at 9:00 PM Myanmar time and stays visible until the next day’s Daily Exam starts.',
      my: 'မစခင် သတိပေးရန် ကိုနှိပ်ပြီး အသိပေးချက် ခွင့်ပြုပါ။ အင်တာနက်လိုအပ်ပြီး နောက်ကျနိုင်ပါတယ်။ ယနေ့မှာ ရွှေရောင် နေ့စဉ် စာမေးပွဲကတ်က အသေးစိတ်ကြည့်ရန်ကို နှိပ်ပြီး အချိန်ဇယားနဲ့ စည်းမျဉ်းတွေကို ကြည့်ပါ။ ဝင်ခွင့်ဖွင့်ချိန်မှာ ဝင်ဖြေနိုင်ပြီး မပြီးသေးတဲ့ စာမေးပွဲကို ဆက်ဖြေနိုင်ပါတယ်။ ပုံမှန်အားဖြင့် နေ့စဉ် မြန်မာစံတော်ချိန် ညနေ ၆:၀၀ နာရီတွင် စတင်ဖွင့်လှစ်ပြီး ၆:၀၅ နာရီအထိ ဝင်ရောက်ဖြေဆိုနိုင်ပါသည် (ပုံသေ ၆ ဘာသာစလုံးမှ မေးခွန်း ၁၈ ပုဒ်၊ ဖြေဆိုချိန် စက္ကန့် ၆၀)။ ဝင်ရောက်ခွင့်ရသူတိုင်း သတ်မှတ်ထားတဲ့ ဖြေဆိုချိန်အပြည့် ရရှိပါမည်။ Free နှင့် Premium နှစ်မျိုးလုံး မြန်မာရက်စွဲတစ်ရက်လျှင် ၁ ကြိမ် ဖြေဆိုနိုင်ပါသည်။ ဖြေပြီးချိန်တွင် မိမိရမှတ်ကို ချက်ချင်းမြင်ရပြီး အတန်းအလိုက် နေ့စဉ် အဆင့်ဇယားကို ည ၉:၀၀ နာရီ (မြန်မာစံတော်ချိန်) တွင် ထုတ်ပြန်ပေးကာ နောက်နေ့ စာမေးပွဲ မစမီအထိ ပြသထားပါမည်။',
    },
    related: ['learningProfile', 'leaderboard', 'ranked'],
  },
  access: {
    screen: 'AccountAccess',
    title: { en: 'Subscriptions', my: 'စာရင်းသွင်းမှုများ' },
    feature: /\b(?:account access|premium access|subscriptions?|current plan|entitlement)\b|အကောင့်\s*အသုံးပြုခွင့်|ပရီမီယံ\s*အသုံးပြုခွင့်|စာရင်းသွင်းမှုများ|လက်ရှိအစီအစဉ်/u,
    answer: {
      en: 'Go to Account → Profile and select Buy Premium or View Premium plan. On the Subscriptions screen, check your plan details. If you see tabs, select Current plan.',
      my: 'အကောင့် → ကိုယ်ရေးအချက်အလက် → Premium ဝယ်ရန် သို့မဟုတ် Premium Plan ကြည့်ရန်မှတစ်ဆင့် စာရင်းသွင်းမှုများကို ဖွင့်ပါ။ တဘ်များရှိလျှင် လက်ရှိအစီအစဉ်ကို ရွေးပါ။',
    },
    related: ['payment', 'signin', 'support'],
  },
  signin: {
    screen: 'Login',
    title: { en: 'Sign in to Reed', my: 'Reed အကောင့်ဝင်ရန်' },
    feature: /\b(?:log in|sign in|login|signing in|continue with google)\b|အကောင့်\s*ဝင်|google\s*ဖြင့်\s*ဆက်လုပ်ရန်/iu,
    answer: {
      en: 'Check your internet connection. If you signed up with Google, tap Continue with Google and choose the same Google account. If you registered with email, enter your Reed email and password and tap Sign in. Contact the Reed team if you still cannot sign in. Keep your password and verification codes private.',
      my: 'အင်တာနက် ချိတ်ဆက်ထားကြောင်း စစ်ပါ။ Google ဖြင့် အကောင့်ဖွင့်ခဲ့ရင် «Google ဖြင့် ဆက်လုပ်ရန်» ကို နှိပ်ပြီး မူလ Google အကောင့်ကို ရွေးပါ။ အီးမေးလ်ဖြင့် စာရင်းသွင်းခဲ့ရင် Reed အီးမေးလ်နဲ့ စကားဝှက်ကို ထည့်ပြီး «အကောင့်ဝင်ရန်» ကို နှိပ်ပါ။ ဝင်မရသေးရင် Reed အဖွဲ့ကို ဆက်သွယ်ပါ။ စကားဝှက်နဲ့ အတည်ပြုကုဒ်တွေကို ဘယ်သူ့ကိုမှ မပေးပါနဲ့။',
    },
    related: ['access', 'support'],
  },
  payment: {
    screen: 'Account → Profile → Buy Premium or View Premium plan',
    title: { en: 'Payment review', my: 'ငွေပေးချေမှု စစ်ဆေးခြင်း' },
    feature: /\b(?:kpay|kbzpay|wave\s*(?:pay|money)|payments?|receipts?|vouchers?|transaction (?:reference|id)|no premium packages)\b|(?<!\b(?:sound|light|radio|water|electromagnetic|transverse|longitudinal|standing|sine|seismic|shock|heat|air|ocean|sea|micro)\s)\bwave\b(?!\s+(?:length|speed|frequency|equation|formula|motion|theory|nature|properties|interference|diffraction|reflection|refraction)\b)|ငွေပေးချေ|ငွေလွှဲ|ငွေ\s*စစ်ဆေး/u,
    answer: {
      en: 'Open Account → Profile → Buy Premium. If you have a plan, open View Premium plan → Payments. Choose a package and an available method (KPay or Wave). Tap Copy, paste the number into the selected wallet and check the name and amount before transferring. In Submit a payment, enter the voucher reference and tap Send for review. Staff verify the transfer. Check Payment history for updates. Payments are available in the private Android beta. If the tab is missing, use Help → New request. Never share a PIN or one-time code.',
      my: 'အကောင့် → ကိုယ်ရေးအချက်အလက် → Premium ဝယ်ရန် ကို နှိပ်ပါ။ ဝယ်ပြီးသားဆိုရင် Premium Plan ကြည့်ရန် → ငွေပေးချေမှု ကို ဖွင့်ပါ။ ပရီမီယံ အစီအစဉ်နဲ့ KPay သို့မဟုတ် Wave ကို ရွေးပါ။ ဖုန်းနံပါတ်ကို ကူးယူပြီး ရွေးထားတဲ့အက်ပ်မှာ ငွေလက်ခံသူအမည်နဲ့ ပမာဏကို စစ်ပြီးမှ လွှဲပါ။ ငွေပေးချေမှု တင်သွင်းရန်မှာ ပြေစာထဲက ငွေလွှဲအမှတ်ကို ထည့်ပြီး စစ်ဆေးရန် ပို့ရန် ကို နှိပ်ပါ။ ငွေပေးချေမှု မှတ်တမ်းမှာ အခြေအနေ ကြည့်ပါ။ သီးသန့် Android beta မှာသာ ရပါတယ်။ မပေါ်ရင် အကူအညီ → တောင်းဆိုမှုအသစ်ကို သုံးပါ။ PIN နဲ့ တစ်ကြိမ်သုံးကုဒ်ကို မပေးပါနဲ့။',
    },
    related: ['access', 'support'],
  },
  support: {
    screen: 'Support → SupportChat / Request support',
    title: { en: 'Help and support', my: 'အကူအညီ' },
    feature: /\b(?:help|support|support chat|support ticket|contact reed)\b|အကူအညီ|ဆက်သွယ်/u,
    answer: {
      en: 'In Support chat, tap Message staff & view replies above the text box. Send feedback or report an error, then check below the form for replies. You can also open Account → Support → Help → New request to message the Reed team. Open Requests to check replies.',
      my: 'အကူအညီ စကားပြောခန်းမှာ စာရေးကွက်အပေါ်က အဖွဲ့ထံ စာပို့ရန်နှင့် အကြောင်းပြန်ချက်များ ကြည့်ရန်ကို နှိပ်ပါ။ အကြံပြုချက် သို့မဟုတ် အမှားကို ပို့ပြီး ဖောင်အောက်မှာ အကြောင်းပြန်ချက်ကို ကြည့်ပါ။ အကောင့် → အကူအညီရယူရန် → အကူအညီ → တောင်းဆိုမှုအသစ်မှာလည်း Reed အဖွဲ့ထံ စာပို့နိုင်ပါတယ်။ အကြောင်းပြန်ချက်ကို တောင်းဆိုမှုများမှာ ကြည့်ပါ။',
    },
    related: ['signin', 'access'],
  },
  chapters: {
    screen: 'Today → Choose a chapter / Timed exam → Choose chapters',
    title: { en: 'Choosing chapters', my: 'အခန်းများ ရွေးချယ်ခြင်း' },
    feature: /\b(?:choose chapters|all chapters|leave (?:the )?chapters (?:unchecked|blank)|(?:chapter|chapters) (?:checkboxes|unchecked|selected))\b|အခန်း(?:များ)?\s*အားလုံး|အခန်း.{0,20}(?:မရွေး|မခြစ်)/u,
    answer: {
      en: 'For practice, choose one chapter, a quiz type and Whole chapter or a subsection. Tap a locked chapter to see the Premium upgrade. In Timed exam only, leave the boxes clear for All available chapters and tap Continue.',
      my: 'လေ့ကျင့်ဖို့ အခန်းတစ်ခန်း၊ မေးခွန်းအမျိုးအစားနဲ့ အခန်းတစ်ခုလုံး သို့မဟုတ် အခန်းခွဲကို ရွေးပါ။ ပိတ်ထားသော အခန်းကို နှိပ်ပြီး Premium သို့ အဆင့်မြှင့်နိုင်ပါတယ်။ အချိန်ကန့်သတ် စာမေးပွဲမှာသာ အသုံးပြုနိုင်သော အခန်းအားလုံး ပါစေချင်ရင် မခြစ်ဘဲ ဆက်ရန်ကို နှိပ်ပါ။',
    },
    related: ['practice', 'exam'],
  },
  missed: {
    screen: 'Practice result → Retry missed questions',
    title: { en: 'Retrying missed practice questions', my: 'မှားခဲ့တဲ့၊ မဖြေခဲ့တဲ့ မေးခွန်းများ ပြန်ဖြေရန်' },
    feature: /\b(?:retry (?:\d+ )?missed questions?|retry unanswered questions|retry (?:the )?(?:questions (?:i )?(?:missed|skipped)|skipped questions)|practi[cs]e (?:the )?questions i skipped)\b|လွတ်သွားသည့်\s*မေးခွန်း|မဖြေခဲ့တဲ့\s*မေးခွန်း.{0,18}ပြန်ဖြေ/u,
    answer: {
      en: 'On a completed practice result, open Summary and tap Retry missed questions. Reed starts a new session with available incorrect and unanswered questions from that result. For downloaded practice, Reed uses the eligible questions still on this device. The action appears when at least one question is available to retry.',
      my: 'လေ့ကျင့်မှုရလဒ်မှာ အနှစ်ချုပ်ကို ဖွင့်ပြီး “မှားခဲ့တဲ့၊ မဖြေခဲ့တဲ့ မေးခွန်း … ခု ပြန်ဖြေရန်” ကို နှိပ်ပါ။ Reed က ဖြေမှားခဲ့တဲ့ မေးခွန်းတွေနဲ့ မဖြေခဲ့တဲ့ မေးခွန်းတွေထဲက လက်ရှိ ပြန်ဖြေလို့ရတာတွေကို စုပြီး လေ့ကျင့်မှုအသစ် ဖွင့်ပေးပါတယ်။ အော့ဖ်လိုင်း လေ့ကျင့်မှုအတွက် ဒီဖုန်းထဲမှာ ရှိသေးတဲ့ မေးခွန်းတွေကို သုံးပါတယ်။ ပြန်ဖြေလို့ရတဲ့ မေးခွန်း အနည်းဆုံးတစ်ခုရှိရင် ခလုတ်ပေါ်ပါမယ်။',
    },
    related: ['improve', 'offline'],
  },
  resultReview: {
    screen: 'Study → History → Result → Questions',
    title: { en: 'Review a practice result', my: 'လေ့ကျင့်မှုရလဒ် ပြန်ကြည့်ရန်' },
    feature: /\b(?:review (?:my |a |the )?(?:(?:practice|quiz) )?results?|questions tab|result questions|(?:see|review|show).{0,24}(?:questions i got wrong|my (?:practice|quiz) answers)|(?:result|summary).{0,24}(?:question picker|question review))\b|(?:လေ့ကျင့်မှု|ဖြေခဲ့တဲ့).{0,16}ရလဒ်.{0,20}(?:ပြန်ကြည့်|မေးခွန်း)|ရလဒ်.{0,24}(?:မေးခွန်းများ|အဖြေပြန်ကြည့်)/u,
    answer: {
      en: 'Open Study → History and select a completed practice session. The result opens on Summary. Tap Questions and use Question list, Previous question or Next question to review one answer at a time. Turn on Show questions to practice again to see only incorrect and unanswered questions. If Questions is unavailable on your build, scroll down the result to review answers.',
      my: 'လေ့လာရန် → မှတ်တမ်းမှာ ပြီးဆုံးခဲ့တဲ့ လေ့ကျင့်မှုတစ်ခု ရွေးပါ။ ရလဒ်က အနှစ်ချုပ်မှာ စဖွင့်ပါမယ်။ မေးခွန်းများကို နှိပ်ပြီး မေးခွန်းစာရင်း၊ ရှေ့မေးခွန်း သို့မဟုတ် နောက်မေးခွန်းကို သုံးပြီး အဖြေတစ်ခုချင်း ပြန်ကြည့်ပါ။ မှားခဲ့တဲ့၊ မဖြေခဲ့တဲ့ မေးခွန်းတွေကိုပဲ ကြည့်ဖို့ ပြန်လေ့ကျင့်ရန် လိုသည့် မေးခွန်းများသာကို ဖွင့်ပါ။ မေးခွန်းများ အပိုင်း မပေါ်ရင် ရလဒ်အောက်ဘက်ကို ဆွဲပြီး အဖြေတွေကို ကြည့်ပါ။',
    },
    related: ['progress', 'missed'],
  },
  difficulty: {
    screen: 'Today → Practice or Timed exam → Setup',
    title: { en: 'Question selection in the current app', my: 'လက်ရှိအက်ပ်မှာ မေးခွန်း ရွေးချယ်ရန်' },
    feature: /\b(?:difficulty (?:filter|level|setting)|(?:question|practice|quiz|exam) difficulty|(?:choose|change|select|set|find).{0,20}difficulty|(?:easy|medium|hard) (?:mode|level|filter))\b|အခက်အခဲ\s*အဆင့်|အခက်အခဲ.{0,16}(?:ဘယ်မှာ|ရွေး|ပျောက်)/u,
    answer: {
      en: 'The difficulty filter was removed in newer builds. For practice, select a chapter, quiz type and Whole chapter or a subsection, then start with up to 50 questions. In Timed exam, leave the boxes clear for All available chapters.',
      my: 'ဗားရှင်းအသစ်မှာ အခက်အခဲအဆင့် ရွေးချယ်မှုကို ဖယ်ထားပါတယ်။ လေ့ကျင့်ဖို့ အခန်းတစ်ခန်း၊ မေးခွန်းအမျိုးအစား၊ အခန်းတစ်ခုလုံး သို့မဟုတ် အခန်းခွဲကို ရွေးပါ။ မေးခွန်း ၅၀ အထိ အလိုအလျောက် ရွေးပေးပါတယ်။ အချိန်ကန့်သတ် စာမေးပွဲမှာသာ အသုံးပြုနိုင်သော အခန်းအားလုံး ပါစေချင်ရင် မခြစ်ဘဲ ဆက်ရန်ကို နှိပ်ပါ။',
    },
    related: ['chapters', 'practice', 'exam'],
  },
  profilePhoto: {
    screen: 'Account → Profile',
    title: { en: 'Profile photo', my: 'ကိုယ်ရေးပုံ' },
    feature: /\b(?:profile (?:photo|picture|image|pic)|avatars?|leaderboard (?:photo|picture)|(?:photo|picture).{0,22}(?:leaderboards?|rankings))\b|ကိုယ်ရေး\s*(?:ပုံ|ဓာတ်ပုံ)|ပရိုဖိုင်\s*(?:ပုံ|ဓာတ်ပုံ)/u,
    answer: {
      en: 'While online, open Account → Profile and tap Add profile photo or Change profile photo. Choose an image, then drag, zoom, or rotate it 90° inside the circular cropper (or tap Reset) before tapping Save photo. New and replacement photos start with sharing off. There is no sharing switch in this build. To hide a previously shared photo from Daily, Weekly and Elo leaderboards, replace it or tap Remove photo and confirm. Rankings update on refresh.',
      my: 'အင်တာနက် ချိတ်ပြီး အကောင့် → ကိုယ်ရေးအချက်အလက်ကို ဖွင့်ပါ။ ကိုယ်ရေးပုံ ထည့်ရန် သို့မဟုတ် ကိုယ်ရေးပုံ ပြောင်းရန်ကို နှိပ်ပြီး ပုံရွေးပါ။ ပုံအချိုးအစား မပျက်စေဘဲ အဝိုင်းဘောင်ထဲတွင် ဆွဲရွှေ့ခြင်း၊ ချဲ့/ချုံ့ခြင်း သို့မဟုတ် ၉၀° လှည့်ခြင်း (သို့မဟုတ် မူလအတိုင်း ပြန်ထားခြင်း) ပြုလုပ်ပြီး ပုံသိမ်းမည် ကို နှိပ်ပါ။ ပုံအသစ်ထည့်တိုင်း မျှဝေမှု ပိတ်ထားပါတယ်။ ဒီဗားရှင်းမှာ မျှဝေဖို့ ခလုတ်မပါပါ။ အရင်မျှဝေထားတဲ့ပုံကို ဖျောက်ဖို့ Change profile photo နဲ့ ပုံပြောင်းပါ။ ဒါမှမဟုတ် Remove photo ကိုနှိပ်ပြီး အတည်ပြုပါ။ အဆင့်စာရင်း အသစ်ပြန်ဖွင့်တဲ့အခါ မူလပုံ ပြပါမယ်။',
    },
    related: ['access', 'support'],
  },
  theme: {
    screen: 'App header → Theme toggle',
    title: { en: 'Light and dark mode', my: 'အလင်းမုဒ်နှင့် အမှောင်မုဒ်' },
    feature: /\b(?:dark mode|light mode|theme toggle|(?:change|switch) (?:the )?(?:app )?theme)\b|အမှောင်\s*မုဒ်|အလင်း\s*မုဒ်/u,
    answer: {
      en: 'Use the theme toggle in the app header to switch between light and dark mode. Reed follows the phone’s theme until you choose a mode and saves your choice for next time.',
      my: 'အလင်းမုဒ်နဲ့ အမှောင်မုဒ် ပြောင်းဖို့ အက်ပ်အပေါ်ဘက်က မုဒ်ပြောင်းခလုတ်ကို နှိပ်ပါ။ မရွေးရသေးရင် ဖုန်းသတ်မှတ်ချက်အတိုင်း သုံးပါတယ်။ ရွေးထားတဲ့ မုဒ်ကို Reed က နောက်တစ်ခါအတွက် မှတ်ထားပေးပါတယ်။',
    },
    related: ['sounds'],
  },
  loading: {
    screen: 'Loading → Return to screen',
    title: { en: 'Study tips while loading', my: 'ဖွင့်နေချိန် လေ့လာမှု အကြံပြုချက်' },
    feature: /\b(?:a moment to grow|study encouragement|study tip.{0,24}loading|loading.{0,24}study tip|return to screen)\b|ပိုမိုတိုးတက်ဖို့\s*ခဏတာ|မျက်နှာပြင်သို့\s*ပြန်သွားမည်/u,
    answer: {
      en: 'After two seconds of continuous loading, Reed can show a short study tip. Newer builds can show a full-screen study break during an app-wide wait. Tap Return to screen to dismiss it while loading continues. It also closes when the request finishes.',
      my: 'နှစ်စက္ကန့် ဆက်တိုက် ဖွင့်နေရင် Reed က လေ့လာမှုအကြံပြုချက် အတိုလေး ပြနိုင်ပါတယ်။ ဗားရှင်းအသစ်တွေမှာ အက်ပ်တစ်ခုလုံး စောင့်နေရချိန် အကြံပြုချက်ကို မျက်နှာပြင်အပြည့် ပြနိုင်ပါတယ်။ ပိတ်ချင်ရင် မျက်နှာပြင်သို့ ပြန်သွားမည်ကို နှိပ်ပါ။ ဖွင့်နေတဲ့ အလုပ်က ဆက်လုပ်ပါမယ်။ ဖွင့်ပြီးရင်လည်း အလိုအလျောက် ပိတ်ပါတယ်။',
    },
    related: ['support'],
  },
  appLanguage: {
    screen: 'Support chat',
    title: { en: 'Change app language', my: 'အက်ပ်ဘာသာစကား ပြောင်းရန်' },
    feature: /\b(?:app language|change (?:the |my )?(?:interface |display )?language|switch (?:the )?app to (?:english|burmese|myanmar))\b|အက်ပ်.{0,15}ဘာသာစကား|ဘာသာစကား.{0,8}ပြောင်း/u,
    answer: {
      en: 'Reed uses a single unified app language managed by the Reed team, so there is no app-wide language toggle in Settings. For chat replies only, use the English or မြန်မာ buttons at the top of Support chat.',
      my: 'Reed အက်ပ်တစ်ခုလုံးရဲ့ စာသားတွေကို Reed အဖွဲ့က တစ်မျိုးတည်း သတ်မှတ်ထိန်းချုပ်ထားတာကြောင့် ဆက်တင်များမှာ အက်ပ်ဘာသာစကား ပြောင်းတဲ့ခလုတ် မရှိတော့ပါဘူး။ ချတ်အဖြေကိုပဲ ပြောင်းချင်ရင် Support chat ထိပ်က English သို့မဟုတ် မြန်မာကို ရွေးပါ။',
    },
    related: ['theme', 'support'],
  },
  sounds: {
    screen: 'Account → Settings → Practice sounds',
    title: { en: 'Practice sounds', my: 'လေ့ကျင့်မှု အသံများ' },
    feature: /\b(?:practice sounds?|quiz sounds?|no sound|mute practice|turn (?:on|off) (?:the )?sound)\b|လေ့ကျင့်မှု\s*အသံ|အသံမကြား/u,
    answer: {
      en: 'Open Account → Settings → Practice sounds. Turn it on for feedback during regular practice, including downloaded questions. If you still hear nothing, check that your phone is in normal sound mode.',
      my: 'အကောင့် → ဆက်တင်များ → လေ့ကျင့်မှု အသံများကို ဖွင့်ပါ။ ဒေါင်းလုဒ်လုပ်ထားတဲ့ မေးခွန်းတွေအပါအဝင် ပုံမှန်လေ့ကျင့်ချိန်မှာ အသံကြားရပါမယ်။ အသံမကြားသေးရင် ဖုန်းကို အသံတိတ်ထားသလား စစ်ကြည့်ပါ။',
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
  myanmarNotes: {
    screen: 'Notes → Myanmar → Grade → Category → Lesson',
    title: { en: 'Myanmar notes', my: 'မြန်မာစာမှတ်စုများ' },
    feature: /\b(?:myanmar (?:notes|vocabulary|glossary)|figures of speech)\b|မြန်မာစာ\s*မှတ်စု|ခက်[ဆစ]စ်|အလင်္ကာ/u,
    answer: {
      en: 'Open Notes → Myanmar. Your profile grade opens first. Choose Grade 10, 11 or 12 here without changing your profile. Pick Poetry or Prose for vocabulary, Drama in Grades 11 and 12, or Figures of speech in Grade 12. Search this section by lesson or word. Open a lesson and tap a card to reveal its meaning. Back keeps your grade and search. These cards are free and work offline. Open Reed online to receive updated lessons and illustrations.',
      my: 'မှတ်စု → မြန်မာစာ ကို ဖွင့်ပါ။ သင့်အတန်းကို အရင်ပြပါတယ်။ ကိုယ်ရေးအချက်အလက် မပြောင်းဘဲ Grade 10၊ 11၊ 12 ကို ပြောင်းဖတ်နိုင်ပါတယ်။ ခက်ဆစ်အတွက် ကဗျာ၊ စကားပြေကို ရွေးပါ။ Grade 11 နဲ့ 12 မှာ ပြဇာတ်၊ Grade 12 မှာ အလင်္ကာပါ ဖတ်နိုင်ပါတယ်။ ဤအပိုင်းတွင် ရှာရန် မှာ သင်ခန်းစာအမည် ဒါမှမဟုတ် စကားလုံး ရိုက်ရှာပါ။ သင်ခန်းစာရွေးပြီး အဓိပ္ပာယ်ကြည့်ဖို့ ကတ်ကို နှိပ်ပါ။ နောက်ပြန်သွားရင် အတန်းနဲ့ ရှာထားတာ မပျောက်ပါ။ အင်တာနက်မလိုဘဲ အခမဲ့ ဖတ်နိုင်ပါတယ်။ သင်ခန်းစာနဲ့ ပုံအသစ်တွေ ရဖို့ အင်တာနက်ချိတ်ပြီး Reed ကို ဖွင့်ပါ။',
    },
    related: ['grammarNotes', 'offline'],
  },
  subjectNotes: {
    screen: 'Notes → Physics / Chemistry / Economics / English Dialogues & Q&A',
    title: { en: 'Subject notes by grade', my: 'ဘာသာရပ်အလိုက် မှတ်စုများ' },
    feature: /\b(?:physics formulas?|chemistry definitions?|economics definitions?|english dialogues?|subject notes?|formulas? notes?)\b|(?:ရူပဗေဒ|ဓာတုဗေဒ|ဘောဂဗေဒ).{0,16}(?:မှတ်စု|ဖော်မြူလာ|အဓိပ္ပာယ်)|ဖော်မြူလာ\s*(?:မှတ်စု|ဘယ်မှာ)|(?:စကားပြောခန်း|dialogue)/u,
    answer: {
      en: 'Open Notes and choose Physics, Chemistry, Economics, or English Dialogues & Q&A. Your profile grade opens first when available, and you can switch between Grades 10–12 without changing your profile. Use Search this section to find a chapter, term, question or dialogue line. Physics includes definitions and KaTeX formulas (G10–12), Chemistry has definitions (G10–12), Economics has Grade 12 definitions, and English includes Dialogues (G10–12) plus Grade 12 Q&A. Everything is free and works offline. Open Reed online to receive updated lessons and illustrations.',
      my: 'မှတ်စု (Notes) ထဲက ရူပဗေဒ၊ ဓာတုဗေဒ၊ ဘောဂဗေဒ သို့မဟုတ် အင်္ဂလိပ်စာ ဖတ်စာနှင့် စကားပြောကို ရွေးပါ။ ဤအပိုင်းတွင် ရှာရန် မှာ အခန်း၊ ဝေါဟာရ၊ မေးခွန်း ဒါမှမဟုတ် စကားပြောစာကြောင်းကို ရှာနိုင်ပါတယ်။ ရူပဗေဒမှာ Grade 10–12 အဓိပ္ပာယ်ဖွင့်ဆိုချက်နဲ့ ဖော်မြူလာများ၊ ဓာတုဗေဒမှာ Grade 10–12 အဓိပ္ပာယ်ဖွင့်ဆိုချက်များ၊ ဘောဂဗေဒမှာ Grade 12 အဓိပ္ပာယ်ဖွင့်ဆိုချက်များနဲ့ အင်္ဂလိပ်စာမှာ Grade 10–12 Dialogues နဲ့ Grade 12 အမေးအဖြေများ ပါဝင်ပါတယ်။ အားလုံး အခမဲ့ဖြစ်ပြီး အင်တာနက်မလိုဘဲ ဖတ်နိုင်ပါတယ်။ သင်ခန်းစာနဲ့ ပုံအသစ်တွေ ရဖို့ အင်တာနက်ချိတ်ပြီး Reed ကို ဖွင့်ပါ။',
    },
    related: ['myanmarNotes', 'grammarNotes', 'offline'],
  },
  grammarNotes: {
    screen: 'Notes → Grammar',
    title: { en: 'Grammar notes', my: 'Grammar မှတ်စုများ' },
    feature: /\b(?:grammar notes?|notes tab|english grammar)\b|grammar\s*(?:မှတ်စု|သဒ္ဒါ)|မှတ်စု\s*(?:တဘ်|ကဏ္ဍ)/u,
    answer: {
      en: 'Open the Notes tab and choose Grammar. Self-check and Past Exam exercises require full Premium. Connect and refresh, choose a topic, then select Tap to view answer. Reading notes and rules is free offline. Show page reveals only the current page. The progress bar counts answers currently open.',
      my: 'မှတ်စု → Grammar မှာ မှတ်စုနဲ့ စည်းမျဉ်းတွေကို အင်တာနက်မလိုဘဲ အခမဲ့ ဖတ်နိုင်ပါတယ်။ ကိုယ်တိုင်ဖြေဆိုရန်နဲ့ မေးခွန်းဟောင်း လေ့ကျင့်ရန် Premium အပြည့် လိုပါတယ်။ အင်တာနက်ချိတ်ပြီး ပြန်လည်ရယူကာ ခေါင်းစဉ်ရွေးပြီး အဖြေကြည့်ရန် နှိပ်ပါ။ လက်ရှိစာမျက်နှာရဲ့ အဖြေတွေကို တစ်ခါတည်း ဖွင့်နိုင်ပြီး အဖြေဖွင့်ထားတဲ့ အရေအတွက်ကို ကြည့်နိုင်ပါတယ်။',
    },
    related: ['about', 'offline'],
  },
  oldQuestions: {
    screen: 'Old questions → Subject → Chapter → Quiz type',
    title: { en: 'Grade 12 Old questions', my: 'Grade 12 မေးခွန်းဟောင်းများ' },
    feature: /\b(?:old questions?|past (?:exam )?(?:questions?|papers?))\b|မေးခွန်းဟောင်း|စာမေးပွဲဟောင်း/u,
    answer: {
      en: 'Select Grade 12 in Account → Profile → Learning Profile to show the Old questions tab. Choose a subject, chapter or unit, and quiz type to practise published past papers. Chapters without published past questions are skipped automatically. For downloaded past papers, open Old questions → Offline practice.',
      my: 'မေးခွန်းဟောင်း တဘ် ပေါ်ရန် အကောင့် → ကိုယ်ရေးအချက်အလက် → Learning Profile မှာ Grade 12 ကို ရွေးပါ။ ဘာသာရပ်၊ အခန်း သို့မဟုတ် ယူနစ်နဲ့ မေးခွန်းအမျိုးအစားကို ရွေးပြီး ထုတ်ဝေထားတဲ့ မေးခွန်းဟောင်းတွေကို လေ့ကျင့်နိုင်ပါတယ်။ ထုတ်ဝေထားတဲ့ မေးခွန်းဟောင်း မရှိတဲ့ အခန်းတွေကို အလိုအလျောက် ကျော်ပြပါတယ်။ ဒေါင်းလုဒ်လုပ်ထားတဲ့ မေးခွန်းဟောင်းတွေအတွက် မေးခွန်းဟောင်း → အော့ဖ်လိုင်း လေ့ကျင့်ရန် ကို ဖွင့်ပါ။',
    },
    related: ['practice', 'learningProfile', 'offline'],
  },
  notifications: {
    screen: 'Header bell → Notifications',
    title: { en: 'Notifications', my: 'အသိပေးချက်များ' },
    feature: /\b(?:notifications?|bell icon|unread badge|updates (?:and|&) account)\b|အသိပေးချက်|ခေါင်းလောင်းပုံ/u,
    answer: {
      en: 'Tap the bell icon beside the theme toggle at the top of the main tabs to open Notifications. Use Updates & Account for app updates, admin notices, payment reviews, and support replies. Use My reports to check replies to your submitted question reports.',
      my: 'ပင်မတဘ်များ ထိပ်က အမှောင်/အလင်းမုဒ် ခလုတ်ဘေးရှိ ခေါင်းလောင်းပုံကို နှိပ်ပြီး အသိပေးချက်များ ကို ဖွင့်ပါ။ Updates & Account မှာ အက်ပ်အပ်ဒိတ်၊ အက်ဒမင် အသိပေးချက်၊ ငွေပေးချေမှု စစ်ဆေးချက်နဲ့ အကူအညီ ပြန်စာတွေကို ကြည့်နိုင်ပြီး My reports မှာ တင်ပြထားတဲ့ မေးခွန်းအမှား ပြန်စာတွေကို ကြည့်နိုင်ပါတယ်။',
    },
    related: ['questionReport', 'support', 'inAppUpdate'],
  },
  questionReport: {
    screen: 'Practice question → Report / Notifications → My reports',
    title: { en: 'Report a question and My reports', my: 'မေးခွန်းအမှား တိုင်ကြားခြင်းနှင့် ကျွန်ုပ်၏ တင်ပြချက်များ' },
    feature: /\b(?:report (?:a |an |this )?(?:wrong |bad )?questions?|question reports?|my reports)\b|မေးခွန်း(?:အမှား)?.{0,14}(?:တိုင်ကြား|တင်ပြ)|ကျွန်ုပ်၏\s*တင်ပြချက်/u,
    answer: {
      en: 'If you find a mistake in a question, tap Report on that practice question screen. To read staff replies later, tap the bell icon and open Notifications → My reports, or go to Account → Support → My reports.',
      my: 'မေးခွန်းမှာ အမှားတွေ့ရင် လေ့ကျင့်နေတဲ့ မေးခွန်းမျက်နှာပြင်ပေါ်က Report ခလုတ်ကို နှိပ်ပြီး တင်ပြနိုင်ပါတယ်။ အက်ဒမင်ရဲ့ အကြောင်းပြန်ချက်တွေကို ခေါင်းလောင်းပုံ → Notifications → My reports သို့မဟုတ် အကောင့် → အကူအညီရယူရန် → My reports မှာ ပြန်ကြည့်နိုင်ပါတယ်။',
    },
    related: ['notifications', 'support'],
  },
  inAppUpdate: {
    screen: 'Account → Settings → Check for updates',
    title: { en: 'Check for app updates', my: 'အက်ပ် အပ်ဒိတ် စစ်ဆေးရန်' },
    feature: /\b(?:check for updates|in app updates?|update now|install now)\b|အပ်ဒိတ်\s*စစ်ဆေး|ယခု\s*အပ်ဒိတ်လုပ်ရန်/u,
    answer: {
      en: 'Open Account → Settings → Check for updates while online. Reed also checks automatically when launched. If an update is available, tap Update now to download and verify the APK, allow Install unknown apps if prompted, then tap Install now. Download in browser is available as a fallback. Updating keeps your account and offline packs.',
      my: 'အင်တာနက်ချိတ်ပြီး အကောင့် → ဆက်တင်များ → အပ်ဒိတ် စစ်ဆေးရန် ကို ဖွင့်ပါ။ အက်ပ်ဖွင့်ချိန်မှာလည်း အလိုအလျောက် စစ်ဆေးပေးပါတယ်။ ဗားရှင်းအသစ်ရှိရင် ယခု အပ်ဒိတ်လုပ်ရန် ကို နှိပ်ပြီး ဒေါင်းလုဒ်ဆွဲကာ လိုအပ်ရင် Install unknown apps ခွင့်ပြုပြီး ယခု ထည့်သွင်းရန် ကို နှိပ်ပါ။ Download in browser ကိုလည်း သုံးနိုင်ပါတယ်။ အပ်ဒိတ်လုပ်ရင် အကောင့်နဲ့ အော့ဖ်လိုင်း မေးခွန်းအစုတွေ မပျောက်ပါ။',
    },
    related: ['notifications', 'offline'],
  },
  signOut: {
    screen: 'Account → Settings → Sign out',
    title: { en: 'Sign out of Reed', my: 'အကောင့်မှ ထွက်ရန်' },
    feature: /\b(?:sign out|log ?out)\b|အကောင့်(?:မှ|\s*ကနေ)?\s*ထွက်/u,
    answer: {
      en: 'Open Account → Settings → Sign out and confirm to leave your account. Tap Stay signed in to cancel and return to Account. Use your original sign-in method when you sign back in.',
      my: 'အကောင့်မှ ထွက်ရန် အကောင့် → ဆက်တင်များ → အကောင့်မှ ထွက်ရန် ကို နှိပ်ပြီး အတည်ပြုပါ။ ဆက်သုံးချင်ရင် အကောင့် ဆက်သုံးရန် ကို နှိပ်ပါ။ ပြန်ဝင်တဲ့အခါ မူလ အကောင့်ဝင်နည်းကိုပဲ သုံးပါ။',
    },
    related: ['signin', 'deleteAccount'],
  },
  deleteAccount: {
    screen: 'Account → Settings → Delete account',
    title: { en: 'Delete your Reed account', my: 'Reed အကောင့် ဖျက်ရန်' },
    feature: /\b(?:delete (?:my |your |the )?(?:reed )?account|remove (?:my |your )?account|delete permanently)\b|အကောင့်\s*ဖျက်|အပြီးတိုင်\s*ဖျက်ရန်/u,
    answer: {
      en: 'While online, open Account → Settings → Delete account, check the confirmation box, and tap Delete permanently. This deletes your sign-in account, profile photo, bookmarks, support history, learning profile, non-ranked practice history, and local offline data. If asked for a recent sign-in, sign out, sign back in, and retry. Staff accounts cannot be self-deleted here.',
      my: 'အင်တာနက်ချိတ်ပြီး အကောင့် → ဆက်တင်များ → အကောင့်ဖျက်ရန် ကို ဖွင့်ပါ။ အတည်ပြုချက် အကွက်ကို ခြစ်ပြီး အပြီးတိုင် ဖျက်ရန် ကို နှိပ်ပါ။ အကောင့်၊ ကိုယ်ရေးပုံ၊ မှတ်သားချက်၊ အကူအညီ မှတ်တမ်း၊ Learning Profile၊ ပုံမှန်လေ့ကျင့်မှု မှတ်တမ်းနဲ့ ဖုန်းထဲက အော့ဖ်လိုင်း ဒေတာတွေ ဖျက်သွားပါမယ်။ အကောင့်ပြန်ဝင်ခိုင်းရင် အကောင့်မှ ထွက်ပြီး ပြန်ဝင်ကာ ထပ်စမ်းပါ။',
    },
    related: ['signOut', 'privacyPolicy'],
  },
  privacyPolicy: {
    screen: 'Account → Settings → Privacy policy',
    title: { en: 'Privacy policy', my: 'ကိုယ်ရေးလုံခြုံမှု မူဝါဒ' },
    feature: /\bprivacy policy\b|ကိုယ်ရေးလုံခြုံမှု\s*မူဝါဒ/u,
    answer: {
      en: 'Open Account → Settings → Privacy policy, or tap the Privacy policy link on the sign-in screen, to read Reed’s English and Myanmar privacy policy in your browser.',
      my: 'Reed ရဲ့ အင်္ဂလိပ်နဲ့ မြန်မာ ကိုယ်ရေးလုံခြုံမှု မူဝါဒကို ဖတ်ရန် အကောင့် → ဆက်တင်များ → ကိုယ်ရေးလုံခြုံမှု မူဝါဒ သို့မဟုတ် အကောင့်ဝင် မျက်နှာပြင်က ကိုယ်ရေးလုံခြုံမှု မူဝါဒ လင့်ခ်ကို နှိပ်ပါ။',
    },
    related: ['deleteAccount', 'support'],
  },
  dailyStats: {
    screen: 'Today → Today’s practice → View daily statistics',
    title: { en: 'Daily statistics and study streak', my: 'နေ့စဉ် စာရင်းအင်းနှင့် ဆက်တိုက် လေ့ကျင့်မှု' },
    feature: /\b(?:daily statistics|view daily statistics|study streak|daily (?:practice )?goal)\b|နေ့စဉ်\s*စာရင်းအင်း|ဆက်တိုက်\s*လေ့ကျင့်မှု/u,
    answer: {
      en: 'On Today, tap Today’s practice or View daily statistics to see synced answers toward your daily goal of 10, correct and incorrect counts, accuracy, and study streak for the Myanmar day. Totals include timed exams.',
      my: 'ယနေ့မှာ ယနေ့ လေ့ကျင့်မှု သို့မဟုတ် View daily statistics ကို နှိပ်ပြီး မြန်မာရက်စွဲအလိုက် နေ့စဉ် ရည်မှန်းချက် ၁၀ ပုဒ်အပေါ် ဖြေဆိုပြီး အရေအတွက်၊ အမှန်/အမှား အရေအတွက်၊ အဖြေမှန်နှုန်းနဲ့ ဆက်တိုက် လေ့ကျင့်မှု ရက်တွေကို ကြည့်နိုင်ပါတယ်။ အချိန်ကန့်သတ် စာမေးပွဲတွေလည်း ပါဝင်ပါတယ်။',
    },
    related: ['progress', 'practiceHistory'],
  },
  eloRating: {
    screen: 'Today header / Study → Ranked competitions → Rankings',
    title: { en: 'Elo rating and leagues', my: 'Elo အမှတ်နှင့် အဆင့်သတ်မှတ်ချက်' },
    feature: /\b(?:what is elo|elo ratings?|how does elo work|ranked leagues?|around me|trophy (?:icon|beside))\b|elo\s*(?:အမှတ်|ဆိုတာ|ဘာလဲ)/u,
    answer: {
      en: 'Elo rating tracks your ranked competition performance and appears beside your name with the trophy icon when available. Open Study → Ranked competitions → Rankings to view league progress, achievements, and competition history. On Leaderboard, use Top ranks and Around me for Top 10, 50, 100, and nearby ranks.',
      my: 'Elo အမှတ်က အဆင့်သတ်မှတ် ပြိုင်ပွဲတွေရဲ့ စွမ်းဆောင်ရည်ကို တိုင်းတာပေးပြီး ရရှိထားရင် အပေါ်ဘက် နာမည်ဘေးက ဆုဖလားပုံမှာ ပြပါတယ်။ လေ့လာရန် → အဆင့်သတ်မှတ် ပြိုင်ပွဲများ → အဆင့်များမှာ လိဂ်တိုးတက်မှု၊ ဆုတံဆိပ်နဲ့ ပြိုင်ပွဲမှတ်တမ်းကို ကြည့်နိုင်ပါတယ်။ အဆင့်စာရင်းမှာ Top 10၊ 50၊ 100 နဲ့ Around me အနီးအနား အဆင့်တွေကို ကြည့်နိုင်ပါတယ်။',
    },
    related: ['leaderboard', 'ranked'],
  },
  formulasAndBlanks: {
    screen: 'Practice / Exams / Notes',
    title: { en: 'Formulas and Fill in the Blank', my: 'ဖော်မြူလာများနှင့် ကွက်လပ်ဖြည့် မေးခွန်းများ' },
    feature: /\b(?:fill in the blank|typed blanks?|katex|formulas? not (?:showing|rendering)|android system webview)\b|ကွက်လပ်\s*ဖြည့်/u,
    answer: {
      en: 'For Fill in the Blank questions, type the full word or phrase including any initial letter shown in the prompt. Mathematics, Physics, and Chemistry formulas render offline using bundled KaTeX. If formulas appear as source text, update or enable Android System WebView on your phone.',
      my: 'ကွက်လပ်ဖြည့် မေးခွန်းတွေမှာ မေးခွန်းထဲ ပေးထားတဲ့ အစစာလုံး အပါအဝင် စကားလုံး သို့မဟုတ် စာသားအပြည့်ကို ရိုက်ထည့်ပါ။ သင်္ချာ၊ ရူပဗေဒနဲ့ ဓာတုဗေဒ ဖော်မြူလာတွေကို အင်တာနက်မလိုဘဲ KaTeX နဲ့ ပြသပေးပါတယ်။ ဖော်မြူလာတွေ ကုဒ်စာသားလို ပေါ်နေရင် ဖုန်းထဲက Android System WebView ကို ဖွင့်ပါ သို့မဟုတ် အပ်ဒိတ်လုပ်ပါ။',
    },
    related: ['practice', 'subjectNotes'],
  },
  telegramMigration: {
    screen: 'Account → Profile → Buy Premium → Payments',
    title: { en: 'Telegram Mini App subscription', my: 'Telegram Mini App စာရင်းသွင်းမှု' },
    feature: /\btelegram (?:mini app|id|subscriptions?|premium)\b|telegram.{0,24}(?:ပရီမီယံ|စာရင်းသွင်း|သက်တမ်း)/u,
    answer: {
      en: 'If your Reed Telegram Mini App subscription is still active, open Account → Profile → Buy Premium → Payments, select a package, enter your numeric Telegram ID in Transfer reference or Telegram ID, and tap Send for review. Staff will check your subscription; no new payment is needed.',
      my: 'Reed Telegram Mini App မှာ စာရင်းသွင်းမှု သက်တမ်းရှိသေးရင် အကောင့် → ကိုယ်ရေးအချက်အလက် → Premium ဝယ်ရန် → ငွေပေးချေမှု ကို ဖွင့်ပြီး အစီအစဉ်တစ်ခု ရွေးပါ။ ငွေလွှဲအမှတ် သို့မဟုတ် Telegram ID နေရာမှာ ဂဏန်းနဲ့ Telegram ID ကို ထည့်ပြီး စစ်ဆေးရန် ပို့ရန် ကို နှိပ်ပါ။ အဖွဲ့က စစ်ဆေးပေးမှာဖြစ်ပြီး ငွေထပ်ပေးစရာ မလိုပါ။',
    },
    related: ['payment', 'access'],
  },
} satisfies Record<string, Guide>;

export type GuideId = keyof typeof supportGuides;
export const timingQuestion = /\b(?:how long|when (?:will|does)|how many (?:days|hours)|eta)\b|ဘယ်လောက်\s*ကြာ|ဘယ်တော့|ဘယ်နှစ်\s*ရက်/u;
const navigation = /\b(?:where|start|begin|navigate|how (?:do|can|to)|find)\b|ဘယ်မှာ|ဘယ်က|ဘယ်နေရာ|ဘယ်လို|စရမလဲ|စဖြေရမလဲ/u;
const unrelatedPayment = /\b(?:rent|electricity|water|utility|utilities|phone bill|internet bill|wifi bill|tax|taxes|loan|salary|tuition|grocery|groceries|restaurant|hotel|flight|parking)\b/u;
const purchase = /\b(?:buy|purchase|pay for|pay with)\b.{0,40}\b(?:reed|subject|premium|kpay|kbzpay|wave(?:pay| money)?)\b|(?:ဘာသာရပ်|ပရီမီယံ).{0,35}ဝယ်/u;
const paymentShortcut = /^(?:pay|payment|payments|kpay|kbzpay|wave|wavepay|wave money|wavemoney|how (?:to|(?:do|can) i) pay|ငွေပေးချေ(?:မှု)?|ငွေလွှဲ|ငွေ\s*ဘယ်လို\s*ပေးရမလဲ|ဘယ်လို\s*ငွေပေးချေရမလဲ)$/u;
const afterPayment = /\b(?:after (?:my |the )?(?:payment|transfer|paying|i pay|i paid)|i (?:ve )?(?:already )?paid)\b|ငွေ(?:လွှဲ|ပေး(?:ချေ)?).{0,24}ပြီး/u;
const paymentRequest = /^(?:please )?(?:(?:how|where) (?:to|(?:do|can|should) i)|(?:can|may) i|i (?:want|need) to|i d like to) /u;
const paymentStart = /^(?:pay|make (?:a |the )?(?:(?:k(?:bz)?pay|wave(?:pay| money)?) )?payment)(?:$| (?:please|now)$| (?:with|via|using|in|on) (?:the app|reed|k(?:bz)?pay|wave(?:pay| money)?)\b| for (?:a |the )?(?:reed|subject|premium)\b)/u;
const premiumPurchase = /^(?:(?:buy|purchase) (?:a |the )?(?:reed|subject|premium)\b|(?:get|subscribe to|upgrade to) (?:reed )?premium\b)/u;
const paymentDetails = /\b(?:reference|receipt|voucher|transaction id|refund|cancel|review|verification|status|price|cost|how much)\b|ငွေလွှဲအမှတ်|ပြေစာ|စစ်ဆေး|ငွေပြန်|ဘယ်လောက်|ဈေးနှုန်း|မပေးချင်|မဝယ်ချင်/u;
const process = /\b(?:kpay|kbzpay|wave(?:pay| money)?|transaction (?:reference|id)|payment (?:reference|code|process|work|verification)|(?:submit|enter|paste|upload).{0,24}(?:receipt|voucher))\b|ငွေလွှဲ.{0,30}(?:ပြီး|ဘယ်လို|ထည့်|တင်)|ငွေပေးချေ.{0,30}(?:ဘယ်လို|စစ်ဆေး)/u;
const directPaymentTopic = /\b(?:kpay|kbzpay|wavepay|wave money|wavemoney|pay|pays|paying|paid|payment|payments|billing|premium|premuim|subscribe|subscription|subscriptions|upgrade|upgrading|purchase|purchasing|buy|buying|receipt|receipts|voucher|vouchers|transaction (?:id|reference|code)|refund|telegram id)\b/u;
const contextualWaveTopic = /^wave$|\bwave\b.*\b(?:pay|pays|paying|paid|payment|payments|wallet|premium|premuim|transfer|buy|number|status|receipt|voucher|account|app|reed)\b|\b(?:pay|pays|paying|paid|payment|payments|wallet|premium|premuim|transfer|buy|number|status|receipt|voucher|account|app|reed)\b.*\bwave\b|\bwave\b.*(?:ငွေ|ပရီမီယ|ဝယ်|လွှဲ|ပြေစာ|ပိုက်ဆံ)|(?:ငွေ|ပရီမီယ|ဝယ်|လွှဲ|ပြေစာ|ပိုက်ဆံ).*\bwave\b/u;
const contextualTransferTopic = /\btransfer\b.*\b(?:payment|money|kpay|kbzpay|wave|premium|premuim|bank|voucher|receipt|reference|status|approved|rejected|reed|app)\b|\b(?:payment|money|kpay|kbzpay|wave|premium|premuim|bank|voucher|receipt|reference|status|approved|rejected|reed|app)\b.*\btransfer\b/u;
const contextualPriceTopic = /^(?:price|prices|pricing|how much(?: is it)?)$|\b(?:price|prices|pricing|cost|costs|how much)\b.*\b(?:reed|app|premium|premuim|plan|plans|package|packages|subject|subjects|subscription|pay|buy|month|monthly|week|weekly|year|yearly)\b|\b(?:reed|app|premium|premuim|plan|plans|package|packages|subject|subjects|subscription|pay|buy|month|monthly|week|weekly|year|yearly)\b.*\b(?:price|prices|pricing|cost|costs|how much)\b/u;
const myanmarPaymentTopic = /ငွေပေး|ငွေလွှဲ|ငွေချေ|ငွေသွင်း|ငွေပြန်|ပိုက်ဆံ|ပရီမီယ(?:ံ|မ်)|ဈေးနှုန်း|ဈေး|ပြေစာ|စာရင်းသွင်းမှု|ဘယ်လောက်(?:ကျ|လဲ|ပေး)|အခကြေးငွေ/u;
const missingPaymentForm = /\b(?:can t|cannot|unable to|don t) (?:find|see|open|submit)\b|\b(?:missing|unavailable|doesn t (?:appear|show)|not (?:showing|available)|no premium packages)\b|မတွေ့|မပေါ်|တင်လို့မရ|တင်မရ/u;
const rejectedPayment = /\b(?:reference|payment|receipt|voucher) (?:was |got |is |has been )?rejected\b|\b(?:correct|fix|mistyped|wrong|invalid|resubmit).{0,24}(?:reference|payment code|voucher)\b|ပယ်ချခံရ|ပယ်ချပြီး|ငွေလွှဲအမှတ်.{0,12}(?:မှား|ပြင်|ပြန်တင်)/u;
const paymentHistory = /\b(?:kpay|kbzpay|wave|payment|receipt|review) history\b|\b(?:where|how (?:do|can) i (?:see|find|open|check))\b.{0,45}\b(?:status|feedback|review (?:updates|result))\b|ငွေပေးချေမှု\s*မှတ်တမ်း|(?:အခြေအနေ|စစ်ဆေးချက်|မှတ်ချက်).{0,20}ဘယ်မှာ|ဘယ်မှာ.{0,20}(?:အခြေအနေ|စစ်ဆေးချက်)/u;
const paymentStatus = /\b(?:payment (?:review )?status|receipt status|(?:kpay|kbzpay|wave)(?: payment| reference)? status|transaction status)\b|\b(?:was|has|is|did|check) my (?:android )?(?:(?:kpay|kbzpay|wave) )?(?:payment|transaction|transfer|receipt|reference|voucher)\b|^my (?:android )?(?:(?:kpay|kbzpay|wave) )?(?:payment|receipt)$|ငွေပေးချေမှု.*အခြေအနေ|ငွေလွှဲ.*အခြေအနေ|ငွေလွှဲ.{0,25}အတည်ပြု.{0,12}(?:ပြီလား|ပြီးလား)/u;
const androidPayment = /\b(?:android|(?:in|on|through) (?:the )?(?:reed )?app)\b|အက်ပ်\s*ထဲ|reed\s*ထဲ/u;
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
  access: ['premium', 'reed premium', 'premium access', 'account access', 'subscriptions', 'current plan', 'စာရင်းသွင်းမှုများ', 'လက်ရှိအစီအစဉ်', 'is reed free', 'ပရီမီယံ', 'အကောင့် အသုံးပြုခွင့်'],
  register: ['register', 'sign up', 'create account', 'create an account', 'အကောင့်ဖွင့်', 'စာရင်းသွင်း'],
  signin: ['login', 'sign in', 'အကောင့်ဝင်'],
  support: ['help', 'support', 'help me', 'support chat', 'အကူအညီ', 'အကူအညီလိုတယ်'],
  myanmarNotes: ['myanmar notes', 'figures of speech', 'မြန်မာစာမှတ်စု', 'ခက်ဆစ်', 'အလင်္ကာ'],
  subjectNotes: ['physics formulas', 'chemistry definitions', 'economics definitions', 'english dialogues', 'subject notes', 'ရူပဗေဒ ဖော်မြူလာ', 'ဘာသာရပ်မှတ်စု'],
  grammarNotes: ['grammar', 'grammar notes', 'notes', 'မှတ်စု', 'grammar မှတ်စု'],
};

function shortGuide(text: string) {
  const subject = supportTopicText(text);
  return (Object.keys(shorts) as GuideId[]).find((id) => shorts[id]?.includes(subject));
}

export function asksAboutPayment(text: string) {
  return supportGuides.payment.feature.test(text) || purchase.test(text);
}

export function asksForPaymentStatus(text: string) {
  return paymentStatus.test(text);
}

export function isPaymentRelatedGuideTopic(text: string) {
  if (!text || unrelatedPayment.test(text)) return false;
  const compactMyanmar = compactMyanmarSupport(text);
  return asksToStartPayment(text) ||
    asksForPaymentStatus(text) ||
    paymentShortcut.test(text) ||
    directPaymentTopic.test(text) ||
    contextualWaveTopic.test(text) ||
    contextualTransferTopic.test(text) ||
    contextualPriceTopic.test(text) ||
    myanmarPaymentTopic.test(compactMyanmar);
}

export function asksToStartPayment(text: string) {
  if (unrelatedPayment.test(text) || asksForPaymentStatus(text) || afterPayment.test(text) || timingQuestion.test(text) || paymentHistory.test(text) ||
      missingPaymentForm.test(text) || rejectedPayment.test(text) || paymentDetails.test(text)) return false;
  const request = text.match(paymentRequest);
  if (myanmarWorkflowGuide(text) === 'payment') return true;
  if (!request) return /^pay (?:with|via|using) (?:k(?:bz)?pay|wave(?:pay| money)?)\b/u.test(text);
  const action = text.slice(request[0].length);
  return paymentStart.test(action) || premiumPurchase.test(action);
}

export function asksAboutAndroidPayment(text: string) {
  return androidPayment.test(text);
}

export function matchingGuides(text: string): GuideId[] {
  return (Object.keys(supportGuides) as GuideId[]).filter((id) => supportGuides[id].feature.test(text));
}

export function detailedGuide(text: string) {
  return (['updates', 'myanmarNotes', 'subjectNotes', 'grammarNotes', 'oldQuestions', 'notifications', 'questionReport', 'inAppUpdate', 'signOut', 'deleteAccount', 'privacyPolicy', 'dailyStats', 'eloRating', 'formulasAndBlanks', 'telegramMigration', 'difficulty', 'chapters', 'missed', 'syncReview', 'resultReview', 'appLanguage', 'sounds', 'profilePhoto', 'theme', 'loading', 'dailyLeaderboard', 'dailyExam', 'learningProfile'] as const)
    .find((id) => supportGuides[id].feature.test(text));
}

export function currentWorkflowGuide(text: string) {
  if (supportGuides.telegramMigration.feature.test(text)) return 'telegramMigration';
  if (/\b(?:choose|set|switch|change|select) (?:my |your |a )?grade\b|အတန်း.{0,14}(?:ရွေး|ပြောင်း|သတ်မှတ်)/u.test(text)) return 'learningProfile';
  if (/\b(?:choose|pick|select) (?:my |a |another )?subject\b(?! combination)|ဘာသာရပ်\s*ရွေး/u.test(text)) return 'practice';
  return (['adminBatch', 'adminImport', 'adminDashboard', 'practiceHistory'] as const)
    .find((id) => supportGuides[id].feature.test(text));
}

export function myanmarWorkflowGuide(text: string): 'payment' | 'support' | 'practice' | undefined {
  if (!/\p{Script=Myanmar}/u.test(text)) return undefined;
  const compact = compactMyanmarSupport(text);
  const request = /ဘယ်(?:လို|မှာ|က|နည်း)|(?:ချင်|ရ|လို့ရ|မယ်)(?:ပါ)?(?:တယ်|လဲ|လား|သလဲ|ရမလဲ)|နည်းလမ်း|နည်းလေး/u.test(compact);
  const paymentSubject = /\b(?:premium|kpay|kbzpay|wave)\b|ပရီမီယ(?:ံ|မ်)|ငွေပေး|ငွေလွှဲ|ပိုက်ဆံ|^ငွေ/u.test(compact);
  const purchaseAction = /ဝယ်|ယူချင်|သွင်း|ပေး(?:ချေ|ရ|လို့|မလဲ|လဲ)|လွှဲ|\bupgrade\b/u;
  if (paymentSubject && purchaseAction.test(compact) && (request || /ဝယ်|ချင်/u.test(compact))) return 'payment';

  const contact = /ဆက်သွယ်|စာ(?:ပို့|ပေး|ရေး)|ပြော(?:ချင်|လို့|ရ)/u.test(compact);
  if (/အကူအညီ.{0,20}(?:တောင်း|ရယူ|ရချင်|လို)|တောင်းဆိုမှုအသစ်/u.test(compact) ||
      (contact && /\b(?:admin|reed|support|staff)\b|အက်မင်|အက်ဒမင်|တာဝန်ရှိသူ|အဖွဲ့|အကူအညီ/u.test(compact))) return 'support';

  if ((request || /စလေ့ကျင့်|စဖြေ/u.test(compact)) &&
      /မေးခွန်း|\b(?:quiz|reed|practice)\b|ပုံမှန်|လေ့ကျင့်မှု/u.test(compact) &&
      /လေ့ကျင့်|ဖြေ|\b(?:quiz|practice)\b/u.test(compact)) return 'practice';
  return undefined;
}

export function workflowGuide(text: string): GuideId | undefined {
  if (blockedAccess.test(text)) return 'access';
  if (unrelatedPayment.test(text)) return undefined;
  if (asksAboutPayment(text) && (timingQuestion.test(text) || paymentHistory.test(text) || missingPaymentForm.test(text) || rejectedPayment.test(text))) return 'payment';
  if (asksForPaymentStatus(text)) return undefined;
  if (paymentShortcut.test(text) || purchase.test(text) || afterPayment.test(text) ||
      (asksAboutPayment(text) && process.test(text))) return 'payment';
  const myanmar = myanmarWorkflowGuide(text);
  if (myanmar) return myanmar;
  const shortcut = shortGuide(text);
  if (shortcut) return shortcut;
  if (isPaymentRelatedGuideTopic(text)) return 'payment';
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

export function guideAnswer(
  id: GuideId,
  language: FaqLanguage,
  message: string,
  entry?: SupportEntry,
  distribution: SupportDistribution = 'beta',
) {
  if (distribution === 'play') {
    if (id === 'payment') {
      return language === 'my'
        ? 'ဤဗားရှင်းတွင် အက်ပ်အတွင်း ဝယ်ယူမှုများ မပါဝင်ပါ။ သင့်အကောင့်တွင် ရှိပြီးသား အသုံးပြုခွင့်ကို အကောင့် → ကိုယ်ရေးအချက်အလက် → စာရင်းသွင်းမှုများ → အသုံးပြုခွင့် ပြန်စစ်ရန် မှာ ကြည့်ရှုနိုင်ပါသည်။ အကူအညီလိုပါက အကူအညီ → တောင်းဆိုမှုအသစ် မှ ဆက်သွယ်ပါ။'
        : 'In-app purchases are not available in this version of Reed. To check your existing access status, open Account → Profile → Subscriptions and tap Check access again. For account help, open Help → New request.';
    }
    if (id === 'access') {
      if (blockedAccess.test(message)) {
        return language === 'my'
          ? 'အင်တာနက် ပြန်ချိတ်ပြီး သက်ဆိုင်ရာ Reed အကောင့်ဖြင့် ဝင်ပါ။ အကောင့် → ကိုယ်ရေးအချက်အလက် → စာရင်းသွင်းမှုများမှာ အသုံးပြုခွင့် ပြန်စစ်ရန်ကို နှိပ်ပါ။ မရသေးပါက အကူအညီ → တောင်းဆိုမှုအသစ် မှ ဆက်သွယ်ပါ။'
          : 'Reconnect and sign in with the same Reed account. Open Account → Profile → Subscriptions and tap Check access again. Check that your existing access covers the subject or pack and is still active. If it is still locked, use Help → New request.';
      }
      if (/^(?:(?:reed )?premium|is reed free|ပရီမီယံ)$/u.test(supportTopicText(message))) {
        return language === 'my'
          ? 'အခမဲ့ အကောင့်ဖြင့် ဘာသာရပ်တိုင်း၏ အခန်း ၁ ကို နေ့စဉ် ကန့်သတ်ချက်မရှိ လေ့ကျင့်နိုင်ပါတယ်။ Premium အသုံးပြုခွင့်ရှိသူများသည် အခန်းအားလုံးကို အသုံးပြုနိုင်ပါတယ်။ သင့်အကောင့်၏ လက်ရှိအခြေအနေကို အကောင့် → ကိုယ်ရေးအချက်အလက် → စာရင်းသွင်းမှုများ မှာ ကြည့်ရှုနိုင်ပါတယ်။'
          : 'Free learners can practise Chapter 1 in every subject without a daily question limit. Accounts with active Premium access can open every chapter. Open Account → Profile → Subscriptions to check what your account can use.';
      }
      return language === 'my'
        ? 'အကောင့် → ကိုယ်ရေးအချက်အလက် → စာရင်းသွင်းမှုများ ကို ဖွင့်ပြီး သင့်အကောင့်၏ လက်ရှိအခြေအနေနှင့် အသုံးပြုနိုင်သည့် အကြောင်းအရာများကို ကြည့်ရှုနိုင်ပါတယ်။'
        : 'Go to Account → Profile → Subscriptions to check your current access status and available content.';
    }
    if (id === 'chapters') {
      return language === 'my'
        ? 'လေ့ကျင့်ဖို့ အခန်းတစ်ခန်း၊ မေးခွန်းအမျိုးအစားနဲ့ အခန်းတစ်ခုလုံး သို့မဟုတ် အခန်းခွဲကို ရွေးပါ။ ပိတ်ထားသော အခန်းများသည် လက်ရှိအသုံးပြုခွင့်ဖြင့် မဖွင့်နိုင်သေးပါ။ အချိန်ကန့်သတ် စာမေးပွဲမှာသာ အသုံးပြုနိုင်သော အခန်းအားလုံး ပါစေချင်ရင် မခြစ်ဘဲ ဆက်ရန်ကို နှိပ်ပါ။'
        : 'For practice, choose one chapter, a quiz type and Whole chapter or a subsection. Locked chapters require active access on your account. In Timed exam only, leave the boxes clear for All available chapters and tap Continue.';
    }
  }
  if (id === 'access' && /^(?:(?:reed )?premium|is reed free|ပရီမီယံ)$/u.test(supportTopicText(message))) return language === 'my'
    ? 'အခမဲ့ အကောင့်ဖြင့် ဘာသာရပ်တိုင်း၏ အခန်း ၁ ကို နေ့စဉ် ကန့်သတ်ချက်မရှိ လေ့ကျင့်နိုင်ပါတယ်။ Premium ဖြင့် အခန်းအားလုံးကို ဖွင့်နိုင်ပါတယ်။ သင့်အကောင့်နဲ့ ဘာတွေသုံးနိုင်လဲ သိဖို့ အကောင့် → ကိုယ်ရေးအချက်အလက် → Premium ဝယ်ရန် သို့မဟုတ် Premium Plan ကြည့်ရန်ကို ကြည့်ပါ။'
    : 'Free learners can practise Chapter 1 in every subject without a daily question limit. Premium unlocks every chapter. Tap a locked chapter to upgrade. Open Account → Profile → Buy Premium or View Premium plan to see what your account can use.';
  if (id === 'access' && blockedAccess.test(message)) return language === 'my'
    ? 'အင်တာနက် ပြန်ချိတ်ပြီး ငွေပေးချေမှု တင်ခဲ့တဲ့ Reed အကောင့်နဲ့ ဝင်ပါ။ အကောင့် → ကိုယ်ရေးအချက်အလက် → Premium ဝယ်ရန် သို့မဟုတ် Premium Plan ကြည့်ရန်မှာ အသုံးပြုခွင့် ပြန်စစ်ရန်ကို နှိပ်ပါ။ ဖွင့်ချင်တဲ့ ဘာသာရပ် သို့မဟုတ် မေးခွန်းအစု အကျုံးဝင်လား၊ သက်တမ်းရှိသေးလား ကြည့်ပါ။ မရသေးရင် ပိတ်နေတဲ့ အကြောင်းအရာကို ဖော်ပြပြီး အကူအညီ တောင်းပါ။'
    : 'Reconnect and sign in with the same Reed account you used to submit the payment. Open Account → Profile → Buy Premium or View Premium plan and tap Check access again. Check that the grant covers the subject or pack and is still active. If it is still locked, use Request support and name the content.';
  if (id === 'payment' && timingQuestion.test(message)) return language === 'my'
    ? 'Reed မှာ ငွေပေးချေမှု စစ်ဆေးကြာချိန်ကို ထုတ်ပြန်ထားတာ မရှိသေးပါ။ တာဝန်ရှိသူက ငွေလွှဲဝင်တာကို စစ်ဆေးပါတယ်။ လက်ရှိ အခြေအနေကို အကူအညီထဲက ငွေပေးချေမှု စစ်ဆေးချက်မှာ ကြည့်ပါ။'
    : 'Reed has no published review time. A staff reviewer checks the transfer. Open Review status in Help for the latest update.';
  if (id === 'payment' && rejectedPayment.test(message)) return language === 'my'
    ? 'အကောင့် → ကိုယ်ရေးအချက်အလက် → Premium ဝယ်ရန် သို့မဟုတ် Premium Plan ကြည့်ရန်ထဲက ငွေပေးချေမှု မှတ်တမ်းမှာ စစ်ဆေးသူရဲ့ မှတ်ချက်ကို ဖတ်ပါ။ ငွေလွှဲအမှတ် မှားရင် မူလပြေစာထဲက မှန်ကန်တဲ့ အမှတ်ကို သုံးပြီး အသစ်ပြန်တင်ပါ။ ငွေထပ်လွှဲစရာ မလိုပါ။ မရှင်းလင်းရင် အကူအညီ တောင်းပါ။'
    : 'Open Account → Profile → Buy Premium or View Premium plan → Payment history and read the reviewer’s feedback. If the reference was mistyped, submit the corrected reference from the original voucher as a new request. There’s no need to pay again to correct a typo. If the feedback is unclear, use Request support.';
  if (id === 'payment' && (paymentHistory.test(message) || (/\bwhere\b|ဘယ်မှာ/u.test(message) && isFollowUp(message)))) return language === 'my'
    ? 'အကောင့် → ကိုယ်ရေးအချက်အလက် → Premium ဝယ်ရန် သို့မဟုတ် Premium Plan ကြည့်ရန်မှာ အသုံးပြုခွင့် ပြန်စစ်ရန်ကို နှိပ်ပြီး ငွေပေးချေမှု မှတ်တမ်းကို ကြည့်ပါ။ မှတ်တမ်းအပိုင်း မပေါ်ရင် အကောင့် → အကူအညီရယူရန် → အကူအညီ → အကြောင်းအရာများထဲက ငွေပေးချေမှု စစ်ဆေးချက်ကို ဖွင့်ပါ။'
    : 'Open Account → Profile → Buy Premium or View Premium plan, tap Check access again, then look under Payment history. If that section is unavailable, go to Account → Support → Help → Topics and open Review status.';
  if (id === 'payment' && missingPaymentForm.test(message)) return language === 'my'
    ? 'ငွေပေးချေမှု တင်သွင်းရန် ခလုတ်က သီးသန့် Android beta မှာ ရနိုင်ပါတယ်။ အင်တာနက်ချိတ်ပြီး စာရင်းသွင်းမှုများမှာ အသုံးပြုခွင့် ပြန်စစ်ရန်ကို နှိပ်ပါ။ ပုံစံ သို့မဟုတ် ပရီမီယံ အစီအစဉ် မပေါ်သေးရင် အကူအညီထဲက တောင်းဆိုမှုအသစ်ကနေ Reed အဖွဲ့ကို မေးပါ။'
    : 'Submit a payment is available in the private Android beta. Go online and tap Check access again in Subscriptions. If the form or your Premium package still does not appear, open Help → New request and tell Reed support what you see.';
  if (id === 'support' && entry === 'help') return language === 'my'
    ? 'အကူအညီ စာမျက်နှာရဲ့ အကူအညီ တောင်းရန် အပိုင်းမှာ Reed အဖွဲ့ထံ စာပို့နိုင်ပါတယ်။'
    : 'On Help, use the Request support section to send the Reed team a message.';
  return supportGuides[id].answer[language];
}

export function priorGuide(question: string): GuideId | undefined {
  const text = normalizeSupport(question);
  const matches = matchingGuides(text);
  return currentWorkflowGuide(text) ?? detailedGuide(text) ?? workflowGuide(text) ?? (matches.length === 1 ? matches[0] : undefined);
}
