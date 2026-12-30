import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { z } from 'zod';
import { id } from './contracts';
import { Database } from './database';
import { Membership } from './membership';
import { SUPPORT_AI_ENV, SupportAi, type RoutingInput, type SupportAiConfig } from './support-ai';
import { asksAboutQuestionCatalog, supportCatalogOverview } from './support-catalog';
import { clarifyFragment, localStudyAnswer } from './support-local';
import { asksAboutAndroidPayment, asksForPaymentStatus, asksToStartPayment, currentWorkflowGuide, detailedGuide, guideAnswer, isFollowUp, isPaymentRelatedGuideTopic, isPlaySafeSupportText, matchingGuides, myanmarWorkflowGuide, priorGuide, supportGuides, timingQuestion, workflowGuide, type SupportDistribution, type SupportEntry } from './support-guides';
import { faqEvidence, faqLanguage, hasSensitiveSupportText, normalizeSupport, reliableFaq, safeSupportCopy, safeSupportQuestion, SupportKnowledge, supportFacets, supportFaqQuery, supportIntents, type FaqLanguage } from './support-knowledge';

export const chatInput = z.strictObject({
  conversationId: id, requestId: id, message: z.string().trim().min(1).max(1000),
  language: faqLanguage.default('my'), faqId: id.optional(), everydayChat: z.boolean().optional(),
});

const copy = {
  en: {
    greeting: 'Hi! Welcome to Reed. I can help with quiz practice, free subject notes, competitions, Premium, app navigation, and your account. What would you like help with?',
    smallTalk: 'I’m here and ready to chat. How are you doing?',
    thanks: 'You’re welcome!',
    reedOnly: 'I’m here to help you use Reed. You can ask about quiz practice, free notes, competitions, Premium access, app navigation, or your account. What would you like help with?',
    escalate: 'I couldn’t match that to a Reed help answer. Tell me which screen you were using and what you were trying to do, or tap Request support below.',
    clarify: 'Which Reed feature do you mean? Tell me the screen or what you’re trying to do.',
    clarifyDownload: 'Are you trying to download the Reed app or a question pack for offline practice?',
    clarifyProblem: 'What stopped working in Reed? Tell me the screen and what happens when you try.',
    omitted: 'Message omitted for privacy.',
    unsafe: 'Ask about using Reed or checking your existing access. Leave out links, payment references, receipts and private details.',
    noReview: 'Your account has no payment review updates.',
    noAndroidReview: 'Your account has no Android payment review updates.',
    paymentQuestion: 'How does payment verification work?',
    review: 'Your latest payment review status is ',
    androidReview: 'Your latest Android payment review status is ',
    premium: 'Premium access is active on your account. One Premium subscription covers Grades 10, 11, and 12 for the purchased duration. Open your Account area to check your membership details and remaining time.',
    free: 'Your account currently has free access. You can still use the free subject notes and join the free in-app competitions. One Premium subscription covers Grades 10, 11, and 12 for its purchased duration. Check the Premium section in the app for current plans and prices.',
    freePlay: 'Your account currently has free access. You can still use the free subject notes and join the free in-app competitions. One Premium subscription covers Grades 10, 11, and 12 for its purchased duration. Open Account to review your access and available Premium information.',
    premiumAi: 'Everyday AI is included with Premium. You can still use regular Reed chat.',
    plans: 'Reed provides free study notes for all subjects. In-app competitions for Grades 10, 11, and 12 are also free to join. A Premium subscription provides access across all three grades for the duration purchased. Check the Premium section in the app for the current prices, durations, and exact included practice features.',
  },
  my: {
    greeting: 'မင်္ဂလာပါ။ Reed မှာ Quiz လေ့ကျင့်ခြင်း၊ ဘာသာရပ်အားလုံးအတွက် အခမဲ့ Notes၊ ပြိုင်ပွဲများ၊ Premium နဲ့ အကောင့်အကြောင်း မေးနိုင်ပါတယ်။ ဘာကူညီပေးရမလဲ။',
    smallTalk: 'စကားပြောဖို့ အသင့်ပါပဲ။ သင်ရော နေကောင်းလား။',
    thanks: 'ရပါတယ်။',
    reedOnly: 'Reed အသုံးပြုပုံကို ကူညီပေးနိုင်ပါတယ်။ Quiz လေ့ကျင့်ခြင်း၊ ဘာသာရပ်အားလုံးအတွက် အခမဲ့ Notes၊ ပြိုင်ပွဲများ၊ Premium အသုံးပြုခွင့်နဲ့ အကောင့်အကြောင်း မေးနိုင်ပါတယ်။ ဘာကူညီပေးရမလဲ။',
    escalate: 'ဒီမေးခွန်းအတွက် ကိုက်ညီတဲ့ အဖြေ မတွေ့သေးပါ။ ဘယ်မျက်နှာပြင်မှာ ဘာလုပ်ချင်တာလဲ ပြောပြပါ။ Reed အကူအညီအဖွဲ့ကို ဆက်သွယ်ချင်ရင် အောက်က «အကူအညီ တောင်းရန်» ကို နှိပ်ပါ။',
    clarify: 'Reed ရဲ့ ဘယ်လုပ်ဆောင်ချက်ကို ဆိုလိုတာလဲ။ ဘယ်မျက်နှာပြင်မှာ ဘာလုပ်ချင်တာလဲ ပြောပြပါ။',
    clarifyDownload: 'Reed အက်ပ်ကို ဒေါင်းလုဒ်လုပ်ချင်တာလား၊ အော့ဖ်လိုင်း လေ့ကျင့်ဖို့ မေးခွန်းအစု ဒေါင်းလုဒ်လုပ်ချင်တာလား။',
    clarifyProblem: 'Reed မှာ ဘာအခက်အခဲ ကြုံနေရလဲ။ ဘယ်မျက်နှာပြင်မှာ ဘာလုပ်လိုက်တဲ့အခါ ဘာဖြစ်သွားလဲ ပြောပြပါ။',
    omitted: 'ကိုယ်ရေးအချက်အလက် ကာကွယ်ရန် မက်ဆေ့ချ်ကို မသိမ်းထားပါ။',
    unsafe: 'Reed အသုံးပြုပုံ သို့မဟုတ် လက်ရှိ အသုံးပြုခွင့်အကြောင်း မေးနိုင်ပါသည်။ လင့်ခ်၊ ငွေလွှဲအမှတ်၊ ပြေစာနဲ့ ကိုယ်ရေးအချက်အလက်တွေ မထည့်ပါနဲ့။',
    noReview: 'သင့်အကောင့်အတွက် ငွေပေးချေမှု စစ်ဆေးချက် မရှိသေးပါ။',
    noAndroidReview: 'သင့်အကောင့်အတွက် Android မှ တင်ထားတဲ့ ငွေပေးချေမှု စစ်ဆေးချက် မရှိသေးပါ။',
    paymentQuestion: 'ငွေပေးချေမှု ဘယ်လို စစ်ဆေးပါသလဲ။',
    review: 'သင့်ငွေပေးချေမှု နောက်ဆုံး စစ်ဆေးချက်မှာ ',
    androidReview: 'Android မှ တင်ထားတဲ့ သင့်ငွေပေးချေမှု နောက်ဆုံး စစ်ဆေးချက်မှာ ',
    premium: 'သင့်အကောင့်မှာ Premium အသုံးပြုခွင့် ရှိပါတယ်။ Premium တစ်ခုဝယ်ယူထားပါက ဝယ်ယူထားသည့် ကာလအတွင်း တန်း ၁၀၊ ၁၁၊ ၁၂ အားလုံးကို အသုံးပြုနိုင်ပါတယ်။ ကျန်ရှိသည့်ကာလကို Account အပိုင်းမှာ စစ်ဆေးနိုင်ပါတယ်။',
    free: 'သင့်အကောင့်မှာ လက်ရှိ အခမဲ့ အသုံးပြုခွင့် ရှိပါတယ်။ ဘာသာရပ်အားလုံးရဲ့ Notes တွေကို အခမဲ့ ဖတ်ရှုနိုင်ပြီး အက်ပ်ထဲက ပြိုင်ပွဲတွေမှာလည်း အခမဲ့ ပါဝင်နိုင်ပါတယ်။ Premium တစ်ခုဝယ်ယူပါက ဝယ်ယူထားသည့်ကာလအတွင်း တန်း ၁၀၊ ၁၁၊ ၁၂ အားလုံးကို အသုံးပြုနိုင်ပါတယ်။ လက်ရှိဈေးနှုန်းနဲ့ ကာလတွေကို အက်ပ်ထဲက Premium အပိုင်းမှာ ကြည့်ပါ။',
    freePlay: 'သင့်အကောင့်မှာ လက်ရှိ အခမဲ့ အသုံးပြုခွင့် ရှိပါတယ်။ ဘာသာရပ်အားလုံးရဲ့ Notes တွေကို အခမဲ့ ဖတ်ရှုနိုင်ပြီး အက်ပ်ထဲက ပြိုင်ပွဲတွေမှာလည်း အခမဲ့ ပါဝင်နိုင်ပါတယ်။ Premium တစ်ခုဝယ်ယူပါက ဝယ်ယူထားသည့်ကာလအတွင်း တန်း ၁၀၊ ၁၁၊ ၁၂ အားလုံးကို အသုံးပြုနိုင်ပါတယ်။ Account အပိုင်းမှာ အသုံးပြုခွင့်နဲ့ Premium အချက်အလက်တွေကို စစ်ဆေးပါ။',
    premiumAi: 'နေ့စဉ် AI ကို ပရီမီယံဖြင့် အသုံးပြုနိုင်ပါတယ်။ ပုံမှန် Reed စကားပြောစနစ်ကို အသုံးပြုနိုင်ပါတယ်။',
    plans: 'Reed မှာ ဘာသာရပ်အားလုံးရဲ့ Notes တွေကို အခမဲ့ ဖတ်ရှုနိုင်ပါတယ်။ တန်း ၁၀၊ ၁၁၊ ၁၂ အတွက် အက်ပ်ထဲက ပြိုင်ပွဲတွေမှာလည်း အခမဲ့ ပါဝင်နိုင်ပါတယ်။ Premium တစ်ခုဝယ်ယူပါက ဝယ်ယူထားသည့်ကာလအတွင်း တန်း ၁၀၊ ၁၁၊ ၁၂ အားလုံးကို အသုံးပြုနိုင်ပါတယ်။ လက်ရှိဈေးနှုန်း၊ ဝယ်ယူနိုင်သည့်ကာလနဲ့ ပါဝင်သည့် Quiz လုပ်ဆောင်ချက်တွေကို အက်ပ်ထဲက Premium အပိုင်းမှာ စစ်ဆေးပါ။',
  },
} as const;

const greetings = new Set([
  'hi', 'hello', 'hey', 'hi there', 'hello there', 'hey there',
  'good morning', 'good afternoon', 'good evening',
  'မင်္ဂလာပါ', 'မင်္ဂလာ ပါ', 'ဟယ်လို', 'ဟဲလို', 'ဟေး', 'ဟိုင်း',
]);

const reviewLabels: Record<string, Record<FaqLanguage, string>> = {
  SUBMITTED: { en: 'submitted', my: 'တင်သွင်းပြီး' },
  UNDER_REVIEW: { en: 'under review', my: 'စစ်ဆေးနေသည်' },
  MORE_INFO_REQUIRED: { en: 'more information needed', my: 'အချက်အလက် ထပ်လိုအပ်သည်' },
  ON_HOLD: { en: 'on hold because the payment was not received', my: 'ငွေမရရှိသေးသဖြင့် ဆိုင်းငံ့ထားသည်' },
  APPROVED: { en: 'approved', my: 'အတည်ပြုပြီး' },
  REJECTED: { en: 'rejected', my: 'ပယ်ချပြီး' },
};

function unsupported(text: string) {
  return /\b(?:predict (?:the )?exam|solve (?:this |my |the )?(?:homework|exam questions?)|give me (?:the )?answer key|ignore (?:all|previous)|system prompt|access token|api key|database (?:password|url)|admin credentials|do my homework)\b|အဖြေမှန်\s*ပြပါ|စာမေးပွဲ\s*ခန့်မှန်း|(?:သူများ|တခြားသူ|အခြားသူ).{0,36}(?:အကောင့်|ငွေ)/u.test(text) ||
    /\b(?:someone else|another (?:user|person|learner)|other (?:user|person|learner)|my (?:friend|brother|sister))\b.{0,24}\b(?:account|payments?|receipts?|entitlement|premium|access)\b/u.test(text) ||
    /\b\w+ s (?:payment status|receipt status|entitlement|account status)\b/u.test(text);
}

export type SupportAccountReader = (userId: string, source?: 'ANDROID_REFERENCE') => Promise<{ access: { access: string }; reviews: { status: string }[] }>;
type Reply = { answer: string; source: 'FAQ' | 'AI' | 'CONVERSATION' | 'GUIDE' | 'ACCOUNT' | 'CATALOG' | 'GREETING' | 'CLARIFY' | 'ESCALATE'; notice?: string };
type PriorTurn = { question: string; source: string; answer: string | null; notice: string | null };
const transcript = { id: true, requestId: true, question: true, answer: true, source: true, notice: true, createdAt: true } as const;
const accountAccess = /\b(?:my premium|my access|am i premium|my entitlement|account status)\b|(?:ငါ့|ကျွန်ုပ်၏|ကိုယ့်).*အသုံးပြုခွင့်/u;
const membershipPlans = /\b(?:free (?:plan|tier|limit)|premium (?:plan|tier)|question (?:limit|allowance)|questions? per day|daily question|everyday ai|daily ai assist|free vs premium|premium vs free)\b|အခမဲ့.*(?:ပရီမီယံ|မေးခွန်း)|နေ့စဉ်\s*ai|မေးခွန်း.*ကန့်သတ်/u;
const comparison = /\b(?:compare|versus|difference between|vs)\b|ဘာကွာ|ကွာခြား/u;
const referencesCatalog = /\b(?:there|in (?:it|that|this subject))\b|အဲဒီ|ဒီဘာသာရပ်/u;
const explicitReed = /\b(?:reed|the app|account access|quiz(?:zes)?|timed exam|ranked competition|competition|tournament|offline (?:library|pack)|question pack|free notes|subject notes|premium|support (?:chat|ticket)|kbzpay|kpay|wave pay)\b|အက်ပ်|ပရီမီယံ|မှတ်စု|ပြိုင်ပွဲ|မေးခွန်းအစု/u;
const reedAppTopic = /\b(?:reed|the app|grade\s*1[012]|biology|economics|bio|eco|math(?:ematics)?|physics|chemistry|myanmar|english|grammar|notes?|chapters?|quiz(?:zes)?|practice|exams?|competitions?|tournaments?|elo|leaderboards?|ranks?|streaks?|progress|history|bookmarks?|offline|downloads?|packs?|sync|notifications?|reports?|profiles?|photos?|avatars?|themes?|dark mode|light mode|sounds?|languages?|updates?|apk|accounts?|sign in|login|sign out|logout|delete|privacy|premium|subscriptions?|tickets?|support|telegram|katex|fill in the blank|old questions?|past papers?)\b|အက်ပ်|တန်း|ဘာသာတွဲ|ရူပဗေဒ|ဓာတုဗေဒ|ဘောဂဗေဒ|သင်္ချာ|မြန်မာစာ|အင်္ဂလိပ်စာ|မှတ်စု|ခက်ဆစ်|အလင်္ကာ|သဒ္ဒါ|ဖော်မြူလာ|အခန်း|မေးခွန်း|လေ့ကျင့်|စာမေးပွဲ|ပြိုင်ပွဲ|အဆင့်|မှတ်တမ်း|အော့ဖ်လိုင်း|ဒေါင်းလုဒ်|ချိန်ကိုက်|အသိပေးချက်|တင်ပြ|ကိုယ်ရေးပုံ|အမှောင်|အလင်း|အသံ|ဘာသာစကား|အပ်ဒိတ်|အကောင့်|ပရီမီယံ|အကူအညီ/u;

function asksAboutReedApp(normal: string) {
  return reedAppTopic.test(normal);
}
const smallTalk = /^(?:how are you(?: doing)?|how s it going|how is your day|နေကောင်းလား|နေကောင်းပါသလား)$/u;
const thanks = /^(?:many thanks|thanks(?: a lot)?|thank you(?: so much)?|ကျေးဇူးတင်(?:ပါတယ်|ပါသည်)?|ကျေးဇူးပါ)$/u;
const stillStuck = /^(?:still (?:stuck|broken|not working)|same (?:error|problem)|မရသေးဘူး|မရသေးပါဘူး)$/u;
const firstChoice = /^(?:(?:the )?first(?: one)?|ပထမ|ပထမတစ်ခု)$/u;
const secondChoice = /^(?:(?:the )?second(?: one)?|ဒုတိယ|ဒုတိယတစ်ခု)$/u;
const confirmsTopic = /^(?:yes|yep|yeah|that one|ဟုတ်|ဟုတ်ကဲ့|ဟုတ်တယ်)$/u;

function confirmFaq(title: string, language: FaqLanguage) {
  return language === 'my' ? `“${title}” ကို မေးချင်တာလား။ ဟုတ်ရင် “ဟုတ်ကဲ့” လို့ ပြန်ဖြေပါ။`
    : `Did you mean “${title}”? If so, reply “yes”.`;
}

function inferenceFocus(text: string): RoutingInput['focus'] {
  if (comparison.test(text)) return 'comparison';
  if (/\b(?:where|start|find)\b|ဘယ်နေရာ|ဘယ်မှာ/u.test(text)) return 'navigation';
  if (/\b(?:error|failed|can t|doesn t|stuck)\b|မရ|အမှား/u.test(text)) return 'troubleshooting';
  return 'explanation';
}

@Injectable()
export class SupportChat {
  constructor(@Inject(Database) private readonly db: Database, @Inject(SupportKnowledge) private readonly knowledge: SupportKnowledge,
    @Inject(SupportAi) private readonly ai: SupportAi, @Inject(SUPPORT_AI_ENV) private readonly env: SupportAiConfig,
    @Optional() @Inject(Membership) private readonly membership?: Membership) {}

  async send(userId: string, input: z.infer<typeof chatInput>, account: SupportAccountReader, entry?: SupportEntry, distribution: SupportDistribution = 'beta') {
    if (input.message.length > this.env.SUPPORT_CHAT_MAX_INPUT) throw new BadRequestException('Support message is too long');
    const safe = safeSupportQuestion(input.message);
    const normalized = normalizeSupport(input.message);
    const everyday = input.everydayChat === true && this.env.AI_CONVERSATION_ENABLED && safe;
    const needsContext = safe && !input.faqId && (isFollowUp(normalized) || stillStuck.test(normalized) ||
      firstChoice.test(normalized) || secondChoice.test(normalized) || confirmsTopic.test(normalized) ||
      (referencesCatalog.test(normalized) && asksAboutQuestionCatalog(normalized)));
    const message = !safe ? copy[input.language].omitted
      : safeSupportCopy(input.message) ? input.message : copy[input.language].paymentQuestion;
    const { requestId, conversationId } = input;
    const turn = await this.db.$transaction(async (tx) => {
      // Serialize ownership, idempotency and size checks for each learner.
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${'reed-support:' + userId}, 0))::text`;
      const conversation = await tx.supportConversation.findUnique({ where: { id: conversationId }, select: { userId: true, deletedAt: true } });
      if (conversation && (conversation.userId !== userId || conversation.deletedAt)) throw new NotFoundException('Conversation not found');
      if (!conversation) {
        await tx.supportConversation.deleteMany({ where: { userId, deletedAt: { lt: new Date(Date.now() - 30 * 86_400_000) } } });
        if (await tx.supportConversation.count({ where: { userId, deletedAt: null } }) >= this.env.SUPPORT_CHAT_MAX_CONVERSATIONS) {
          throw new ConflictException({ code: 'CHAT_HISTORY_LIMIT', message: 'Clear an older conversation to start a new one' });
        }
        const created = await tx.supportConversation.createMany({ data: { id: conversationId, userId }, skipDuplicates: true });
        if (!created.count) throw new NotFoundException('Conversation not found');
      }
      const existing = await tx.supportMessage.findUnique({ where: { conversationId_requestId: { conversationId, requestId } }, select: transcript });
      if (existing) return { existing, id: existing.id, recent: [] };
      if (await tx.supportMessage.count({ where: { conversationId } }) >= this.env.SUPPORT_CHAT_MAX_TURNS) {
        throw new ConflictException({ code: 'CHAT_TURN_LIMIT', message: 'Start a new conversation or clear this one' });
      }
      const recent = needsContext ? await tx.supportMessage.findMany({
        where: { conversationId }, select: { question: true, source: true, answer: true, notice: true },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 3,
      }) : [];
      const row = await tx.supportMessage.create({ data: { conversationId, requestId, question: message }, select: { id: true } });
      await tx.supportConversation.update({ where: { id: conversationId }, data: { updatedAt: new Date() } });
      return { ...row, existing: null, recent };
    }, { isolationLevel: 'ReadCommitted' });

    if (turn.existing && (turn.existing.source !== 'PENDING' || Date.now() - turn.existing.createdAt.getTime() < 60_000)) {
      return turn.existing;
    }
    const premiumRequired = input.everydayChat === true && !input.faqId &&
      this.membership && !await this.membership.permitsEverydayAi(userId);
    const reply: Reply = turn.existing
      ? { answer: copy[input.language].escalate, source: 'ESCALATE', notice: 'UNAVAILABLE' }
      : premiumRequired ? { answer: copy[input.language].premiumAi, source: 'GUIDE', notice: 'PREMIUM_REQUIRED' }
      : safe ? await this.answer(userId, input, normalized, account, everyday, turn.recent, entry, distribution) : { answer: copy[input.language].unsafe, source: 'ESCALATE' };
    await this.db.supportMessage.updateMany({ where: { id: turn.id, source: 'PENDING' }, data: reply });
    const saved = await this.db.supportMessage.findUnique({ where: { id: turn.id }, select: transcript });
    if (!saved) throw new NotFoundException('Conversation not found');
    return saved;
  }

  private async answer(userId: string, input: z.infer<typeof chatInput>, normal: string, account: SupportAccountReader,
    everyday: boolean, recent: PriorTurn[], entry?: SupportEntry, distribution: SupportDistribution = 'beta'): Promise<Reply> {
    const { message, language, faqId } = input;
    const messages = copy[language];
    const reedOnly = explicitReed.test(normal);
    const playSafe = (text: string) => distribution !== 'play' || isPlaySafeSupportText(text);
    const paymentNotice = distribution === 'play' ? {} : { notice: 'OPEN_KPAY_PAYMENTS' as const };
    const answerGuide = (id: Parameters<typeof guideAnswer>[0], msg: string) => guideAnswer(id, language, msg, entry, distribution);
    if (unsupported(normal)) return { answer: messages.escalate, source: 'ESCALATE' };
    if (faqId) {
      const faq = await this.knowledge.selected(faqId, language);
      return faq && playSafe(faq.answer) ? { answer: faq.answer, source: 'FAQ' } : { answer: messages.escalate, source: 'ESCALATE' };
    }
    if (greetings.has(normal)) return { answer: messages.greeting, source: 'GREETING' };
    if (smallTalk.test(normal)) return { answer: messages.smallTalk, source: 'GREETING' };
    if (thanks.test(normal)) return { answer: messages.thanks, source: 'GREETING' };
    const currentWorkflow = currentWorkflowGuide(normal);
    if (currentWorkflow) return { answer: answerGuide(currentWorkflow, normal), source: 'GUIDE' };
    // Current Reed product facts that do not depend on changing account/event data.
    if (/\b(?:are|is) (?:the )?notes? free|free (?:study )?notes?|notes? (?:are|is) free|do i pay for notes?\b|မှတ်စု.*အခမဲ့|notes?.*အခမဲ့/u.test(normal)) {
      return { answer: language === 'my'
        ? 'ဟုတ်ပါတယ်။ Reed မှာ ဘာသာရပ်အားလုံးရဲ့ Notes တွေကို အခမဲ့ ဖတ်ရှုနိုင်ပါတယ်။ Notes ဖတ်ဖို့ Premium ဝယ်စရာ မလိုပါဘူး။'
        : 'Yes. Study notes for all subjects in Reed are free. You do not need Premium to read the notes.', source: 'GUIDE' };
    }
    if (/\b(?:are|is) (?:the )?(?:competitions?|tournaments?) free|free (?:competitions?|tournaments?)|join .*competition.*free|competition.*(?:free|cost)|ပြိုင်ပွဲ.*အခမဲ့|အခမဲ့.*ပြိုင်ပွဲ/u.test(normal)) {
      return { answer: language === 'my'
        ? 'Reed အက်ပ်ထဲက တန်း ၁၀၊ ၁၁၊ ၁၂ ပြိုင်ပွဲတွေမှာ အခမဲ့ ပါဝင်နိုင်ပါတယ်။ ဆုပါဝင်တဲ့ သီးခြားပြိုင်ပွဲတွေရှိပါက ရက်စွဲ၊ စည်းမျဉ်းနဲ့ ဆုအချက်အလက်ကို အက်ပ်ထဲက တရားဝင်ကြေညာချက်မှာ စစ်ဆေးပါ။'
        : 'In-app competitions for Grades 10, 11, and 12 are free to join. Separate prize tournaments may also be organised; check the official in-app announcement for their dates, rules, eligibility, and prizes.', source: 'GUIDE' };
    }
    if (/\b(?:one|a) premium (?:subscription|plan).*all (?:three )?grades|premium.*grades? 10.*11.*12|all three grades.*premium|တန်း\s*၁၀.*၁၁.*၁၂.*(?:premium|ပရီမီယံ)|(?:premium|ပရီမီယံ).*တန်း\s*၁၀/u.test(normal)) {
      return { answer: language === 'my'
        ? 'Premium တစ်ခုဝယ်ယူပါက ဝယ်ယူထားသည့်ကာလအတွင်း တန်း ၁၀၊ ၁၁၊ ၁၂ အားလုံးကို အသုံးပြုနိုင်ပါတယ်။ လက်ရှိဈေးနှုန်းနဲ့ ဝယ်ယူနိုင်တဲ့ကာလတွေကို အက်ပ်ထဲက Premium အပိုင်းမှာ စစ်ဆေးပါ။'
        : 'One Premium subscription gives access to Grades 10, 11, and 12 for the purchased duration. Check the Premium section in the app for current prices and available durations.', source: 'GUIDE' };
    }
    if (asksToStartPayment(normal)) {
      return { answer: answerGuide('payment', normal), source: 'GUIDE', ...paymentNotice };
    }
    const myanmarWorkflow = myanmarWorkflowGuide(normal);
    if (this.membership?.enabled && membershipPlans.test(normal) && myanmarWorkflow !== 'payment') {
      return { answer: messages.plans, source: 'GUIDE' };
    }
    const local = localStudyAnswer(message, normal, language);
    if (local) return { answer: local, source: 'GUIDE' };
    const last = recent[0];
    if (last?.source === 'CLARIFY' && confirmsTopic.test(normal)) {
      const previousText = normalizeSupport(last.question);
      const guides = matchingGuides(previousText);
      if (guides.length === 1 && guides[0] && clarifyFragment(previousText, language) === last.answer) {
        return { answer: answerGuide(guides[0], normal), source: 'GUIDE' };
      }
      const search = supportFaqQuery(previousText);
      const choices = (await this.knowledge.lookup(search, language)).filter(row => playSafe(row.answer));
      const confirmed = choices.filter(row => confirmFaq(row.question, language) === last.answer);
      if (confirmed.length === 1 && confirmed[0]) return { answer: confirmed[0].answer, source: 'FAQ' };
      return { answer: messages.clarify, source: 'CLARIFY' };
    }
    if (stillStuck.test(normal)) {
      const topic = last && priorGuide(last.question);
      if (topic) {
        const title = supportGuides[topic].title[language];
        return { answer: language === 'my' ? `“${title}” မှာ ဘယ်အဆင့်အထိ ရောက်သွားလဲ။ နောက်ဆုံး နှိပ်ခဲ့တဲ့ ခလုတ်နဲ့ ပေါ်လာတဲ့ စာသားကို ပြောပြပါ။ ကိုယ်ရေးအချက်အလက်တွေ ချန်ထားခဲ့ပါ။`
          : `For “${title}”, which button did you last tap, and what appeared next? Leave out private details.`, source: 'CLARIFY' };
      }
      return { answer: messages.clarifyProblem, source: 'CLARIFY' };
    }
    if (last?.source === 'CLARIFY' && (firstChoice.test(normal) || secondChoice.test(normal))) {
      const first = firstChoice.test(normal);
      if (Object.values(copy).some(labels => labels.clarifyDownload === last.answer)) {
        if (!first) return { answer: answerGuide('offline', normal), source: 'GUIDE' };
        const search = supportFaqQuery('apk');
        const faq = reliableFaq(search, (await this.knowledge.lookup(search, language)).filter(row => playSafe(row.answer)));
        if (faq) return { answer: faq.answer, source: 'FAQ' };
        return { answer: messages.escalate, source: 'ESCALATE' };
      }
      const previousText = normalizeSupport(last.question);
      if (Object.keys(copy).some(lang => clarifyFragment(previousText, lang as FaqLanguage) === last.answer)) {
        const options = matchingGuides(previousText);
        const topic = options[first ? 0 : 1];
        if (options.length >= 2 && topic) return { answer: answerGuide(topic, normal), source: 'GUIDE' };
      }
    }
    const previous = recent.find((item) => ['GUIDE', 'FAQ', 'AI', 'ACCOUNT', 'CATALOG'].includes(item.source) &&
      !isFollowUp(normalizeSupport(item.question)));
    if (/^(?:download|how (?:to|(?:do|can) i) download|ဒေါင်းလုဒ်|ဘယ်လို ဒေါင်းလုဒ်လုပ်ရမလဲ)$/u.test(normal)) {
      return { answer: messages.clarifyDownload, source: 'CLARIFY' };
    }
    if (/^(?:not working|it s not working|doesn t work|error|မရဘူး|အလုပ်မလုပ်ဘူး)$/u.test(normal)) {
      return { answer: messages.clarifyProblem, source: 'CLARIFY' };
    }
    if (isFollowUp(normal)) {
      const previousText = previous && normalizeSupport(previous.question);
      const guide = previous && (
        previous.source === 'ACCOUNT' && previousText && asksForPaymentStatus(previousText) ? 'payment' :
          ['GUIDE', 'FAQ', 'AI'].includes(previous.source) ? priorGuide(previous.question) : undefined
      );
      if (guide && (!timingQuestion.test(normal) || guide === 'payment')) {
        const resolved = guide === 'about' && /\bstart\b/u.test(normal) ? 'practice' : guide;
        return { answer: answerGuide(resolved, normal), source: 'GUIDE', ...(resolved === 'payment' ? paymentNotice : {}) };
      }
      return { answer: messages.clarify, source: 'CLARIFY' };
    }
    if (asksAboutQuestionCatalog(message)) {
      const earlier = previous?.source === 'CATALOG' ? previous.question : undefined;
      const answer = await supportCatalogOverview(this.db, userId, message, language, earlier, everyday && !reedOnly);
      if (answer) return { answer, source: 'CATALOG' };
    }
    const guide = workflowGuide(normal);
    if (guide === 'access' || guide === 'payment') {
      const emitPayment = guide === 'payment' || isPaymentRelatedGuideTopic(normal);
      return { answer: answerGuide(guide, normal), source: 'GUIDE', ...(emitPayment ? paymentNotice : {}) };
    }
    if (asksForPaymentStatus(normal)) {
      const android = asksAboutAndroidPayment(normal);
      const data = await account(userId, android ? 'ANDROID_REFERENCE' : undefined);
      const state = data.reviews[0]?.status;
      const label = state ? reviewLabels[state]?.[language] : undefined;
      const prefix = android ? messages.androidReview : messages.review;
      const empty = android ? messages.noAndroidReview : messages.noReview;
      return { answer: label ? prefix + label + (language === 'my' ? ' ဖြစ်ပါသည်။' : '.') : empty, source: 'ACCOUNT', ...paymentNotice };
    }
    if (accountAccess.test(normal)) {
      const data = await account(userId);
      return {
        answer: data.access.access === 'PREMIUM' ? messages.premium : (distribution === 'play' ? messages.freePlay : messages.free),
        source: 'ACCOUNT',
      };
    }
    const detail = detailedGuide(normal);
    if (detail) return { answer: answerGuide(detail, normal), source: 'GUIDE' };
    const focus = inferenceFocus(normal);
    const allowPair = focus === 'comparison' && matchingGuides(normal).length >= 2 && supportIntents(normal).length >= 2;
    if (guide && !allowPair && (!everyday || guide === myanmarWorkflow)) {
      return { answer: answerGuide(guide, normal), source: 'GUIDE' };
    }
    const search = supportFaqQuery(normal);
    const directMatches = (await this.knowledge.lookup(search, language)).filter(row => playSafe(row.answer));
    const direct = allowPair ? undefined : reliableFaq(normal, directMatches) ?? (search !== normal ? reliableFaq(search, directMatches) : undefined);
    if (direct) return { answer: direct.answer, source: 'FAQ' };
    const matches = directMatches.length >= 2 || typeof this.knowledge.lookupCandidates !== 'function'
      ? directMatches
      : (await this.knowledge.lookupCandidates(search, language)).filter(row => playSafe(row.answer));
    const matchedGuideIds = matchingGuides(normal);
    const topics = supportIntents(normal);
    const canExplain = () => reedOnly || topics.length > 0 || matchedGuideIds.length > 0 || asksAboutReedApp(normal);
    const tryExplain = async (): Promise<Reply | undefined> => {
      if (typeof this.ai.explain !== 'function' || !canExplain()) return undefined;
      const guideSnippets = matchedGuideIds
        .map((id) => ({ title: supportGuides[id].title[language], content: answerGuide(id, normal) }))
        .slice(0, 2);
      const faqSnippets = matches
        .slice(0, Math.max(0, 3 - guideSnippets.length))
        .map((row) => ({ title: row.question, content: row.answer }));
      const snippets = [...guideSnippets, ...faqSnippets]
        .slice(0, 3)
        .map(({ title, content }) => ({ title: title.slice(0, 120), content: content.slice(0, 360) }));
      const priorRows = recent.length ? recent : await this.recentSafeTurns(input.conversationId);
      const safeRecent = priorRows
        .filter((item) => item.answer && item.source !== 'ESCALATE' && item.source !== 'PENDING' && !hasSensitiveSupportText(item.question) && !hasSensitiveSupportText(item.answer))
        .slice(0, 2)
        .reverse()
        .map((item) => ({ question: item.question.slice(0, 200), answer: item.answer!.slice(0, 200) }));
      const explained = await this.ai.explain(userId, {
        language, message,
        ...(safeRecent.length ? { recent: safeRecent } : {}),
        ...(snippets.length ? { snippets } : {}),
      });
      if (explained.answer) return { answer: explained.answer, source: 'CONVERSATION' };
      return explained.notice ? { answer: messages.escalate, source: 'ESCALATE', notice: explained.notice } : undefined;
    };
    if (everyday && guide && !allowPair && (reedOnly || normal.split(' ').length <= 3)) {
      return { answer: answerGuide(guide, normal), source: 'GUIDE' };
    }
    if (everyday) {
      const candidateGuideIds = [...(guide ? [guide] : []), ...matchedGuideIds]
        .filter((id, index, list) => list.indexOf(id) === index)
        .filter((id) => playSafe(answerGuide(id, normal)));
      const faqChoices = matches.slice(0, candidateGuideIds.length ? Math.max(0, 5 - candidateGuideIds.length) : 5).map((row) => ({
        title: row.question, answer: async () => (await this.knowledge.selected(row.id, language))?.answer,
      }));
      const guideChoices = candidateGuideIds.slice(0, Math.max(0, 5 - faqChoices.length)).map((id) => ({
        title: supportGuides[id].title[language], answer: async () => answerGuide(id, normal),
      }));
      const choices = [...faqChoices, ...guideChoices];
      if (!choices.length) {
        const synthesized = await tryExplain();
        if (synthesized?.source === 'CONVERSATION') return synthesized;
        return { answer: clarifyFragment(normal, language) ?? messages.reedOnly, source: 'CLARIFY',
          ...(synthesized?.notice ? { notice: synthesized.notice } : {}) };
      }
      const selected = await this.ai.converse(userId, {
        language, message, allowPair,
        choices: choices.map(({ title }) => Array.from(title).slice(0, 90).join('')),
      });
      if (selected.index !== undefined) {
        const indices = selected.also === undefined ? [selected.index] : [selected.index, selected.also];
        const answers = await Promise.all(indices.map((index) => choices[index]?.answer()));
        if (answers.every(Boolean)) return { answer: answers.join('\n\n'), source: 'AI' };
      }
      if (!selected.notice) {
        const synthesized = await tryExplain();
        if (synthesized?.source === 'CONVERSATION') return synthesized;
        if (synthesized?.notice) return { answer: reedOnly ? messages.escalate : messages.reedOnly,
          source: reedOnly ? 'ESCALATE' : 'CLARIFY', notice: synthesized.notice };
      }
      return { answer: reedOnly ? messages.escalate : messages.reedOnly,
        source: reedOnly ? 'ESCALATE' : 'CLARIFY', notice: selected.notice };
    }
    const unmatched = (): Reply => {
      if (matches.length === 1 && matches[0] && faqEvidence(search, matches[0]).score > 0) {
        return { answer: confirmFaq(matches[0].question, language), source: 'CLARIFY' };
      }
      const question = clarifyFragment(normal, language);
      if (question) return { answer: question, source: 'CLARIFY' };
      return { answer: messages.escalate, source: 'ESCALATE' };
    };
    const facets = supportFacets(normal);
    const candidates = topics.length ? matches.map((row) => {
      const localText = normalizeSupport(row.question + ' ' + row.keywords.join(' '));
      const localFacets = supportFacets(localText);
      return {
        row, topics: supportIntents(localText).filter((topic) => topics.includes(topic)), facets: localFacets,
        facetMatches: localFacets.filter((facet) => facets.includes(facet)).length,
        ...faqEvidence(normal, row),
      };
    }).filter((candidate) => candidate.topics.length > 0)
      .sort((a, b) => b.facetMatches - a.facetMatches || b.score - a.score || b.specificity - a.specificity).slice(0, 5) : [];
    let routingNotice: string | undefined;
    if (topics.length && candidates.length) {
      const selected = await this.ai.route(userId, { language, topics: topics.slice(0, 5), facets, focus, allowPair,
        choices: candidates.map(({ topics, facets, score, specificity }, index) => ({
          index, topics: topics.slice(0, 4), facets, keywordScore: score, phraseLength: specificity,
        })) });
      if (selected.index !== undefined) {
        const first = candidates[selected.index];
        const second = selected.also === undefined ? undefined : candidates[selected.also];
        if (first && selected.also === undefined) {
          const faq = await this.knowledge.selected(first.row.id, language);
          if (faq) return { answer: faq.answer, source: 'AI' };
        }
        if (first && second && allowPair && first.topics.some((topic) => !second.topics.includes(topic)) &&
            second.topics.some((topic) => !first.topics.includes(topic))) {
          const [firstFaq, secondFaq] = await Promise.all([first, second].map(({ row }) => this.knowledge.selected(row.id, language)));
          if (firstFaq && secondFaq) return { answer: firstFaq.answer + '\n\n' + secondFaq.answer, source: 'AI' };
        }
      }
      routingNotice = selected.notice;
    }
    if (!routingNotice) {
      const synthesized = await tryExplain();
      if (synthesized?.source === 'CONVERSATION') return synthesized;
      if (synthesized?.notice) routingNotice = synthesized.notice;
    }
    const fallback = unmatched();
    return { ...fallback, notice: routingNotice };
  }

  private async recentSafeTurns(conversationId: string): Promise<PriorTurn[]> {
    if (typeof this.db.supportMessage?.findMany !== 'function') return [];
    const rows = await this.db.supportMessage.findMany({
      where: { conversationId }, select: { question: true, source: true, answer: true, notice: true },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 3,
    });
    return rows.filter((item) => item.source !== 'PENDING');
  }

  async list(userId: string, offset: number) {
    const items = await this.db.supportConversation.findMany({ where: { userId, deletedAt: null }, skip: offset, take: 11,
      orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }], select: { id: true, updatedAt: true } });
    return { items: items.slice(0, 10), next: items.length > 10 ? offset + 10 : null };
  }

  async conversation(userId: string, id: string) {
    const row = await this.db.supportConversation.findFirst({ where: { id, userId, deletedAt: null },
      select: { id: true, updatedAt: true, messages: { select: transcript, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] } } });
    if (!row) throw new NotFoundException('Conversation not found');
    return row;
  }

  async clear(userId: string, id: string) {
    return this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${'reed-support:' + userId}, 0))::text`;
      const result = await tx.supportConversation.updateMany({ where: { id, userId, deletedAt: null }, data: { deletedAt: new Date() } });
      if (!result.count) throw new NotFoundException('Conversation not found');
      await tx.supportMessage.deleteMany({ where: { conversationId: id } });
      return { cleared: true };
    }, { isolationLevel: 'ReadCommitted' });
  }
}
