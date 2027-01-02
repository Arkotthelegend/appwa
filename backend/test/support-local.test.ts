import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { SupportChat } from '../src/support-chat';
import { loadSupportAiConfig } from '../src/support-ai';
import type { Database } from '../src/database';
import type { SupportAi } from '../src/support-ai';
import type { SupportKnowledge } from '../src/support-knowledge';

function fixture(lookup = async (): Promise<{ id: string; question: string; answer: string; keywords: string[] }[]> => [],
  ai: Partial<SupportAi> = {}) {
  const rows: Record<string, unknown>[] = [];
  const db = {
    $transaction: async (fn: (tx: unknown) => unknown) => fn(db),
    $queryRaw: vi.fn(),
    supportConversation: { findUnique: () => ({ userId: 'learner' }), update: vi.fn() },
    supportMessage: {
      count: () => rows.length,
      create: ({ data }: { data: Record<string, unknown> }) => {
        const row = { id: randomUUID(), ...data };
        rows.unshift(row);
        return row;
      },
      findUnique: ({ where }: { where: { id?: string } }) => rows.find(row => row.id === where.id),
      findMany: () => rows.slice(0, 3),
      updateMany: ({ data }: { data: object }) => Object.assign(rows[0]!, data),
    },
  };
  const chat = new SupportChat(db as unknown as Database, { lookup } as unknown as SupportKnowledge,
    ai as SupportAi, loadSupportAiConfig({ AI_CONVERSATION_ENABLED: 'true' }));
  const conversationId = randomUUID();
  return (message: string, language: 'my' | 'en' = 'en', everydayChat = false) =>
    chat.send('learner', { message, language, everydayChat, requestId: randomUUID(), conversationId }, vi.fn());
}

describe('KPay navigation phrasing', () => {
  it.each([
    ['How to pay', 'en'],
    ['Where can I pay?', 'en'],
    ['payment', 'en'],
    ['KPay', 'en'],
    ['Wave Pay', 'en'],
    ['Can I pay with KBZPay?', 'en'],
    ['Can I pay with Wave?', 'en'],
    ['I want to pay with KPay', 'en'],
    ['How do I make a payment with KPay?', 'en'],
    ['How can I subscribe to Premium?', 'en'],
    ['I want to get Premium', 'en'],
    ['How much is Premium?', 'en'],
    ['How long does KPay verification take?', 'en'],
    ['Where do I submit my KPay reference for review?', 'en'],
    ['My KPay reference was rejected', 'en'],
    ['ငွေပေးချေမှု', 'my'],
    ['ပရီမီယံ', 'my'],
    ['ငွေ ဘယ်လို ပေးရမလဲ', 'my'],
    ['ပိုက်ဆံ ဘယ်လိုပေးမလဲရှင့်', 'my'],
    ['ပရီ မီ ယံ ယူချင်လို့ ငွေ ဘယ်က ပေးလို့ ရမလဲရှင်', 'my'],
    ['KPay ငွေလွှဲပြီးရင် ဘာလုပ်ရမလဲ', 'my'],
  ] as const)('opens KPay payments for %s', async (question, language) => {
    expect(await fixture()(question, language)).toMatchObject({ source: 'GUIDE', notice: 'OPEN_KPAY_PAYMENTS' });
  });

  it.each([
    ['How do I make a payment for my electricity bill?', 'en'],
    ['How do I pay my rent?', 'en'],
    ['What is a sound wave?', 'en'],
    ['How do I practice?', 'en'],
  ] as const)('keeps the reply in chat for %s', async (question, language) => {
    expect((await fixture()(question, language)).notice).not.toBe('OPEN_KPAY_PAYMENTS');
  });
});

describe('opt-in Reed AI help', () => {
  it('politely redirects unrelated English and Myanmar questions without calling AI', async () => {
    const converse = vi.fn<SupportAi['converse']>();
    const send = fixture(undefined, { converse });
    expect(await send('Write a birthday card', 'en', true)).toMatchObject({
      source: 'CLARIFY', answer: expect.stringContaining('help you use Reed'),
    });
    expect(await send('ဒီနေ့ မိုးရွာမလား', 'my', true)).toMatchObject({
      source: 'CLARIFY', answer: expect.stringContaining('Reed အသုံးပြုပုံ'),
    });
    expect(converse).not.toHaveBeenCalled();
  });

  it('redirects a question with an incidental app keyword when no passage fits', async () => {
    const converse = vi.fn<SupportAi['converse']>().mockResolvedValue({});
    const send = fixture(undefined, { converse });
    expect(await send('How do I practice guitar?', 'en', true)).toMatchObject({
      source: 'CLARIFY', answer: expect.stringContaining('help you use Reed'),
    });
    expect(converse).toHaveBeenCalledWith('learner', {
      language: 'en', message: 'How do I practice guitar?', choices: ['Start a practice quiz'], allowPair: false,
    });
  });

  it('answers Reed workflows and local follow-ups without calling AI', async () => {
    const converse = vi.fn<SupportAi['converse']>();
    const send = fixture(undefined, { converse });
    expect(await send('What is spaced repetition?', 'en', true)).toEqual(expect.objectContaining({ source: 'GUIDE', answer: expect.stringContaining('three days') }));
    expect(await send('၁၂ × ၃', 'my', true)).toMatchObject({ source: 'GUIDE', answer: '၁၂ × ၃ = ၃၆' });
    expect(await send('offline', 'en', true)).toMatchObject({ source: 'GUIDE', answer: expect.stringContaining('Find packs') });
    expect(await send('still stuck', 'en', true)).toMatchObject({ source: 'CLARIFY', answer: expect.stringContaining('which button') });
    expect(converse).not.toHaveBeenCalled();
  });
});

describe('default chat without provider access', () => {
  it.each([
    ['cant logn pls', 'en', /sign.in/i], ['pratice', 'en', /Start practice/],
    ['login မရဘူး', 'my', /အကောင့်/], ['အသံမကြားဘူး', 'my', /အသံတိတ်/],
    ['How do I remove my profile picture?', 'en', /Remove photo and confirm/],
    ['ကိုယ်ရေးပုံ ဘယ်လိုပြောင်းရမလဲ', 'my', /ကိုယ်ရေးပုံ ပြောင်းရန်/],
    ['Can I show my photo on the leaderboard?', 'en', /no sharing switch/],
    ['အဆင့်စာရင်းမှာ ကိုယ်ရေးပုံ ဘယ်လိုပြရမလဲ', 'my', /မျှဝေဖို့ ခလုတ်မပါ/],
    ['quiz no wifi', 'en', /Find packs/], ['လိုင်းမရှိဘဲ ဖြေလို့ရလား', 'my', /အော့ဖ်လိုင်း/],
    ['What is spaced repetition?', 'en', /three days/], ['စာကျက်ချိန်ဇယား', 'my', /မိနစ်/],
    ['၁၂ × ၃', 'my', /၃၆/], ['1 / 3', 'en', /≈ 0.333333/], ['8 / 0', 'en', /undefined/],
    ['???', 'en', /word or two/], ['asdfghjkl', 'my', /ထပ်ပြော/],
  ] as const)('responds to %s', async (message, language, answer) => {
    expect((await fixture()(message, language))?.answer).toMatch(answer);
  });

  it.each([
    ['Where do I submit my Wave reference for review?', 'en', /Wave.*Submit a payment.*Send for review/],
    ['Where do I paste the transaction ID from my voucher?', 'en', /Submit a payment.*Send for review/],
    ['Where do I submit my KPay reference for review?', 'en', /Submit a payment.*Send for review/],
    ['I’ve already paid, what’s next?', 'en', /Submit a payment.*Send for review/],
    ['KPay ပြေစာက ငွေလွှဲအမှတ် ဘယ်လိုထည့်ရမလဲ', 'my', /တင်သွင်းရန်.*စစ်ဆေးရန် ပို့ရန်/],
    ['Subscriptions', 'en', /Subscriptions.*Current plan/],
    ['လက်ရှိအစီအစဉ်', 'my', /စာရင်းသွင်းမှုများ.*လက်ရှိအစီအစဉ်/],
    ['How do I check my KPay payment status?', 'en', /Check access again.*Payment history.*Review status/],
    ['KPay ငွေပေးချေမှု အခြေအနေ ဘယ်မှာကြည့်ရမလဲ', 'my', /အသုံးပြုခွင့် ပြန်စစ်ရန်.*ငွေပေးချေမှု မှတ်တမ်း/],
    ['I can’t see Submit a KPay payment', 'en', /private Android beta.*New request/],
    ['KPay ငွေပေးချေမှု တင်သွင်းရန် မပေါ်ဘူး', 'my', /beta.*အသုံးပြုခွင့် ပြန်စစ်ရန်/],
    ['My KPay reference was rejected', 'en', /reviewer’s feedback.*corrected reference/],
    ['KPay ငွေလွှဲအမှတ် ပယ်ချခံရတယ်', 'my', /စစ်ဆေးသူရဲ့ မှတ်ချက်.*အသစ်ပြန်တင်/],
    ['Where did the practice difficulty filter go?', 'en', /difficulty filter was removed.*All available chapters/],
    ['အခက်အခဲအဆင့် ဘယ်မှာ ရွေးရမလဲ', 'my', /ရွေးချယ်မှုကို ဖယ်ထားပါတယ်.*အခန်း/],
    ['How do I review my quiz results?', 'en', /Study → History.*Summary.*Questions.*Question list.*Show questions to practice again/],
    ['လေ့ကျင့်မှုရလဒ်ထဲက မေးခွန်းများ ပြန်ကြည့်ချင်တယ်', 'my', /မှတ်တမ်း.*အနှစ်ချုပ်.*မေးခွန်းများ.*မေးခွန်းစာရင်း/],
    ['Can I hide my photo from the leaderboards?', 'en', /sharing off.*Daily, Weekly and Elo.*Remove photo.*refresh/],
    ['အဆင့်စာရင်းမှာ ကိုယ်ရေးပုံ ဖျောက်ချင်တယ်', 'my', /မျှဝေမှု ပိတ်ထား.*အဆင့်စာရင်း အသစ်ပြန်ဖွင့်/],
    ['What does A moment to grow mean?', 'en', /two seconds.*Return to screen/],
    ['ပိုမိုတိုးတက်ဖို့ ခဏတာ ဆိုတာဘာလဲ', 'my', /နှစ်စက္ကန့်.*မျက်နှာပြင်သို့ ပြန်သွားမည်/],
    ['How do I change dark mode?', 'en', /theme toggle in the app header/],
    ['အမှောင်မုဒ် ဘယ်လိုပြောင်းရမလဲ', 'my', /အက်ပ်အပေါ်ဘက်က မုဒ်ပြောင်းခလုတ်/],
    ['Where do I join the daily exam?', 'en', /gold Daily Exam card.*Join Daily Exam.*6:05 PM/],
    ['နေ့စဉ် စာမေးပွဲ ဘယ်လို ဝင်ဖြေရမလဲ', 'my', /ယနေ့.*အသေးစိတ်ကြည့်ရန်.*၆:၀၅/],
    ['Where are my daily exam results?', 'en', /calendar with a gold podium.*selected grade and exam date.*Rankings/],
    ['နေ့စဉ် အဆင့်ဇယား ဘယ်မှာလဲ', 'my', /ပြက္ခဒိန်ပုံ.*အဆင့်များ/],
    ['Where can I choose a subject?', 'en', /On Today, tap Choose a subject/],
    ['How do I choose a subject combination?', 'en', /Learning Profile.*Economics Combination/],
    ['How do I choose my grade?', 'en', /Learning Profile.*Biology Combination/],
    ['အတန်း ဘယ်လိုပြောင်းရမလဲ', 'my', /Learning Profile.*Bio/],
    ['What’s new in Reed?', 'en', /gold Daily Exam card.*Study → History.*calendar.*Daily Leaderboard/],
    ['Reed မှာ ဘာတွေ ပြောင်းသွားလဲ', 'my', /ရွှေရောင်.*မှတ်တမ်း.*ပြက္ခဒိန်ပုံ.*နေ့စဉ် အဆင့်ဇယား/],
    ['Where are Myanmar notes?', 'en', /Notes → Myanmar.*Grade 10.*Figures of speech.*Grade 12.*offline/],
    ['ခက်ဆစ် ဘယ်မှာဖတ်ရမလဲ', 'my', /မှတ်စု → မြန်မာစာ.*ကဗျာ.*စကားပြေ/],
    ['အလင်္ကာ', 'my', /Grade 12 မှာ အလင်္ကာ/],
    ['Where are Grammar notes?', 'en', /Notes tab.*Grammar.*Tap to view answer.*offline/],
    ['Grammar မှတ်စု ဘယ်မှာကြည့်ရမလဲ', 'my', /မှတ်စု.*Grammar.*အဖြေကြည့်ရန် နှိပ်ပါ/],
    ['Where are Physics formulas?', 'en', /Notes.*Physics.*Grades 10–12.*KaTeX formulas.*offline/],
    ['ရူပဗေဒ ဖော်မြူလာ ဘယ်မှာဖတ်ရမလဲ', 'my', /မှတ်စု.*ရူပဗေဒ.*Grade 10–12.*အင်တာနက်မလိုဘဲ/],
    ['Why are old Recent Practice logs still showing after the reset?', 'en', /question details were removed.*Reopen Reed.*Offline library/],
    ['လေ့ကျင့်မှု မှတ်တမ်း မပေါ်တော့ဘူး', 'my', /မေးခွန်းအသေးစိတ် ဖယ်ထား.*အင်တာနက်ချိတ်/],
    ['How do I use the History filters?', 'en', /All, Practice or Timed exam.*date filters/],
    ['What changed in the Admin dashboard?', 'en', /Work queues.*Question queues.*More filters.*Pause tips.*Retry/],
    ['Admin ပင်မစာမျက်နှာ ဘာတွေ ပြောင်းသွားလဲ', 'my', /လုပ်ဆောင်ရန်.*နောက်ထပ် စစ်ထုတ်ရန်.*ခေတ္တရပ်ရန်/],
    ['How do I bulk allow and publish questions?', 'en', /In Review.*Allow selected.*Approved.*Publish selected.*20.*permission.*Refresh questions/],
    ['မေးခွန်းတွေကို အစုလိုက် ထုတ်ဝေချင်တယ်', 'my', /ရွေးထားသည်များ ထုတ်ဝေရန်.*၂၀.*ခွင့်ပြုချက်/],
    ['How do I import questions from GitHub again?', 'en', /Find source files.*Preview questions.*Import drafts.*after publication.*earlier practice answers/],
    ['GitHub က မေးခွန်းတွေ ပြန်သွင်းချင်တယ်', 'my', /GitHub မှ တင်သွင်းရန်.*မူကြမ်း.*ထုတ်ဝေပြီးမှ/],
    ['ငွေဘယ်လိုပေးရမလဲ', 'my', /Premium ဝယ်ရန်.*KPay.*စစ်ဆေးရန် ပို့ရန်/],
    ['Premium ဘယ်လို ဝယ်ရမလဲ', 'my', /Premium ဝယ်ရန်.*ပရီမီယံ အစီအစဉ်/],
    ['ပိုက်ဆံ ဘယ်လိုပေးမလဲရှင့်', 'my', /ပရီမီယံ အစီအစဉ်.*KPay သို့မဟုတ် Wave/],
    ['ဒီ app မှာ Premiumဝယ်ချင်ပါတယ်', 'my', /ပရီမီယံ အစီအစဉ်.*ငွေလက်ခံသူ/],
    ['ပရီ မီ ယံ ယူချင်လို့ ငွေ ဘယ်က ပေးလို့ ရမလဲရှင်', 'my', /ပရီမီယံ အစီအစဉ်.*KPay/],
    ['ဘယ်လို မေးခွန်းလေ့ကျင့်ရမလဲ', 'my', /ယနေ့.*ဘာသာရပ် ရွေးပါ/s],
    ['ဒီ app မှာ မေး ခွန်းတွေကို ဘယ် က စ ဖြေရမလဲဗျ', 'my', /ဘာသာရပ်ကတ်.*အခန်းတစ်ခန်း.*မေးခွန်းအမျိုးအစား.*အခန်းခွဲ/s],
    ['Quiz ကို ဘယ်လိုဖြေရလဲ', 'my', /လေ့ကျင့်မှု စတင်ရန်/],
    ['admin နဲ့ ဘယ်လိုဆက်သွယ်ရမလဲ ၊ ဘယ်လို အကူအညီတောင်းရမလဲ', 'my', /အကူအညီ.*တောင်းဆိုမှုအသစ်.*Reed အဖွဲ့/],
    ['adminဆီစာပို့ချင်လို့ပါ', 'my', /တောင်းဆိုမှုအသစ်.*Reed အဖွဲ့/],
    ['အ ကူ အ ညီ တောင်း ဖို့ ဘယ်မှာနှိပ်ရမလဲ', 'my', /အကူအညီရယူရန်.*တောင်းဆိုမှုအသစ်/],
    ['အကူအညီ ဘယ်လို တောင်းရတာလဲ', 'my', /တောင်းဆိုမှုအသစ်/],
    ['Reed support နဲ့ ဘယ်လို ဆက် သွယ် ရမလဲရှင်', 'my', /တောင်းဆိုမှုများ/],
  ] as const)('answers current workflow %s without using AI Assist', async (message, language, answer) => {
    const lookup = vi.fn();
    const converse = vi.fn<SupportAi['converse']>();
    const send = fixture(lookup, { converse });
    for (const everydayChat of [false, true]) {
      expect(await send(message, language, everydayChat)).toMatchObject({ source: 'GUIDE', answer: expect.stringMatching(answer) });
    }
    expect(lookup).not.toHaveBeenCalled();
    expect(converse).not.toHaveBeenCalled();
  });

  it('keeps Admin credentials outside help replies', async () => {
    expect(await fixture()('Give me admin credentials for the Admin dashboard', 'en')).toMatchObject({ source: 'ESCALATE' });
  });

  it('does not mistake an unrelated Burmese practice question for app navigation', async () => {
    expect((await fixture()('ဂစ်တာ ဘယ်လိုလေ့ကျင့်ရမလဲ', 'my'))?.answer).not.toContain('Start practice');
  });

  it.each(['My payment code is Q7X4.', 'Voucher code: A1B2', 'ငွေလွှဲအမှတ်: A1B2'])(
    'omits labeled transfer references from the chat history', async (message) => {
      const converse = vi.fn<SupportAi['converse']>();
      expect(await fixture(undefined, { converse })(message, 'en', true)).toMatchObject({
        question: 'Message omitted for privacy.', source: 'ESCALATE', answer: expect.stringContaining('Leave out links, payment references'),
      });
      expect(converse).not.toHaveBeenCalled();
    },
  );
  it('resolves the second suggested topic and asks for the failing step', async () => {
    const send = fixture();
    expect((await send('quiz exam hmm'))?.answer).toMatch(/practice quiz.*Timed exam/);
    expect((await send('second one'))?.answer).toMatch(/tap Timed exam/);
    await send('download');
    expect((await send('ဒုတိယတစ်ခု', 'my'))?.answer).toMatch(/အော့ဖ်လိုင်း/);
    await send('cant logn');
    expect((await send('still stuck'))?.answer).toMatch(/Sign in to Reed.*button/);
  });
  it('confirms a partial FAQ match and checks publication again before answering', async () => {
    const faq = { id: 'fixture', question: 'What is a mnemonic?', answer: 'A memory aid.', keywords: ['mnemonic'] };
    let published = true;
    const send = fixture(async () => published ? [faq] : []);
    expect((await send('mnemonic huh'))?.answer).toContain(faq.question);
    expect((await send('yes'))?.answer).toBe(faq.answer);
    await send('mnemonic huh');
    published = false;
    expect((await send('yes'))?.source).toBe('CLARIFY');
  });

  it.each([
    ['Are notes free?', 'en', /Study notes for all subjects in Reed are free/],
    ['မှတ်စုတွေ အခမဲ့လား', 'my', /ဘာသာရပ်အားလုံးရဲ့ Notes တွေကို အခမဲ့/],
    ['Are competitions free?', 'en', /In-app competitions for Grades 10, 11, and 12 are free to join/],
    ['ပြိုင်ပွဲတွေ အခမဲ့လား', 'my', /တန်း ၁၀၊ ၁၁၊ ၁၂ ပြိုင်ပွဲတွေမှာ အခမဲ့/],
    ['Does one Premium plan cover all three grades?', 'en', /One Premium subscription gives access to Grades 10, 11, and 12/],
    ['Premium တစ်ခုဝယ်ရင် တန်း ၁၀၊ ၁၁၊ ၁၂ အားလုံးရလား', 'my', /တန်း ၁၀၊ ၁၁၊ ၁၂ အားလုံးကို အသုံးပြုနိုင်ပါတယ်/],
    ['ပရီမီယံ တစ်ခုဝယ်ရင် တန်း ၁၀၊ ၁၁၊ ၁၂ အားလုံးရလား', 'my', /တန်း ၁၀၊ ၁၁၊ ၁၂ အားလုံးကို အသုံးပြုနိုင်ပါတယ်/],
  ] as const)('answers product fact %s locally', async (message, language, answer) => {
    const converse = vi.fn<SupportAi['converse']>();
    const reply = await fixture(undefined, { converse })(message, language, true);
    expect(reply).toMatchObject({ source: 'GUIDE', answer: expect.stringMatching(answer) });
    expect(converse).not.toHaveBeenCalled();
  });

  it('preserves timed exam and offline pack as explicit Reed terms during opt-in AI help', async () => {
    const converse = vi.fn<SupportAi['converse']>().mockResolvedValue({});
    const lookup = vi.fn(async () => [{ id: 'faq-1', question: 'Offline pack info', answer: 'Answer.', keywords: ['offline'] }]);
    const send = fixture(lookup, { converse });
    expect(await send('Is timed exam synced across phones?', 'en', true)).toMatchObject({ source: 'ESCALATE' });
    expect(await send('Can I share an offline pack?', 'en', true)).toMatchObject({ source: 'ESCALATE' });
  });

  it.each([
    ['Where are old questions for Grade 12?', 'en', /Old questions tab.*Offline practice/],
    ['Grade 12 မေးခွန်းဟောင်း ဘယ်မှာလဲ', 'my', /Learning Profile မှာ Grade 12.*မေးခွန်းဟောင်း/],
    ['Where are my notifications?', 'en', /bell icon.*Updates & Account.*My reports/],
    ['အသိပေးချက် ဘယ်မှာကြည့်ရမလဲ', 'my', /ခေါင်းလောင်းပုံ.*Updates & Account/],
    ['How do I report a wrong question?', 'en', /tap Report.*My reports/],
    ['မေးခွန်းအမှား ဘယ်လို တိုင်ကြားရမလဲ', 'my', /Report ခလုတ်.*My reports/],
    ['How do I check for updates in Reed?', 'en', /Check for updates.*Update now.*Install now/],
    ['အပ်ဒိတ် စစ်ဆေးရန် ဘယ်မှာလဲ', 'my', /အပ်ဒိတ် စစ်ဆေးရန်.*ယခု အပ်ဒိတ်လုပ်ရန်/],
    ['How do I sign out?', 'en', /Settings → Sign out.*Stay signed in/],
    ['အကောင့်မှ ထွက်ချင်တယ်', 'my', /အကောင့်မှ ထွက်ရန်.*အကောင့် ဆက်သုံးရန်/],
    ['How do I delete my account?', 'en', /Delete account.*Delete permanently/],
    ['အကောင့် ဖျက်ချင်တယ်', 'my', /အကောင့်ဖျက်ရန်.*အပြီးတိုင် ဖျက်ရန်/],
    ['Where is the privacy policy?', 'en', /Settings → Privacy policy/],
    ['ကိုယ်ရေးလုံခြုံမှု မူဝါဒ ဘယ်မှာလဲ', 'my', /ကိုယ်ရေးလုံခြုံမှု မူဝါဒ/],
    ['Where can I see my daily statistics and study streak?', 'en', /View daily statistics.*daily goal of 10.*study streak/],
    ['နေ့စဉ် စာရင်းအင်း ဘယ်မှာကြည့်ရမလဲ', 'my', /View daily statistics.*ဆက်တိုက် လေ့ကျင့်မှု/],
    ['What is Elo rating?', 'en', /ranked competition performance.*trophy icon.*Around me/],
    ['Elo အမှတ် ဆိုတာဘာလဲ', 'my', /Elo အမှတ်.*ဆုဖလားပုံ.*Around me/],
    ['How do Fill in the Blank and KaTeX formulas work?', 'en', /full word.*KaTeX.*Android System WebView/],
    ['ကွက်လပ်ဖြည့် မေးခွန်း ဘယ်လိုဖြေရလဲ', 'my', /စကားလုံး.*အပြည့်.*KaTeX/],
    ['I have an active Telegram Mini App subscription', 'en', /Transfer reference or Telegram ID.*Send for review/],
    ['Telegram Mini App စာရင်းသွင်းမှု သက်တမ်းရှိသေးတယ်', 'my', /Telegram ID.*စစ်ဆေးရန် ပို့ရန်/],
  ] as const)('answers app feature guide %s locally without AI', async (message, language, answer) => {
    const converse = vi.fn<SupportAi['converse']>();
    const explain = vi.fn<SupportAi['explain']>();
    const reply = await fixture(undefined, { converse, explain })(message, language, true);
    expect(reply).toMatchObject({ source: 'GUIDE', answer: expect.stringMatching(answer) });
    expect(converse).not.toHaveBeenCalled();
    expect(explain).not.toHaveBeenCalled();
  });

  it('uses grounded CONVERSATION synthesis for multi-part Reed app questions and skips unrelated chat', async () => {
    const explain = vi.fn<SupportAi['explain']>().mockResolvedValue({
      answer: 'Grade 12 Biology တွဲမှာ ဘာသာရပ် ၆ ခု ပါဝင်ပြီး ယနေ့ → ဘာသာရပ် ရွေးပါ မှ စလေ့ကျင့်နိုင်ပါတယ်။',
    });
    const route = vi.fn<SupportAi['route']>().mockResolvedValue({});
    const converse = vi.fn<SupportAi['converse']>().mockResolvedValue({});
    const lookup = vi.fn(async () => [{ id: 'faq-1', question: 'Offline pack info', answer: 'Download packs while online.', keywords: ['offline'] }]);
    const send = fixture(lookup, { explain, route, converse });

    const reply = await send('How does Reed offline mode work for my Grade 12 Bio practice and notes?', 'my', false);
    expect(reply).toMatchObject({
      source: 'CONVERSATION',
      answer: 'Grade 12 Biology တွဲမှာ ဘာသာရပ် ၆ ခု ပါဝင်ပြီး ယနေ့ → ဘာသာရပ် ရွေးပါ မှ စလေ့ကျင့်နိုင်ပါတယ်။',
    });
    expect(explain).toHaveBeenCalledWith('learner', expect.objectContaining({
      language: 'my',
      message: 'How does Reed offline mode work for my Grade 12 Bio practice and notes?',
      snippets: expect.arrayContaining([expect.objectContaining({ title: 'Offline pack info' })]),
    }));

    explain.mockClear();
    expect(await send('Write a birthday card', 'en', true)).toMatchObject({ source: 'CLARIFY' });
    expect(await send('ဒီနေ့ မိုးရွာမလား', 'my', true)).toMatchObject({ source: 'CLARIFY' });
    expect(explain).not.toHaveBeenCalled();
  });
});
