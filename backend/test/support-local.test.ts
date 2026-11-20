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
  return (message: string, language: 'my' | 'en' = 'en', everydayChat = false) => chat.send('learner',
    { message, language, everydayChat, requestId: randomUUID(), conversationId }, vi.fn());
}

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
    expect(await send('offline', 'en', true)).toMatchObject({ source: 'GUIDE', answer: expect.stringContaining('Available packs') });
    expect(await send('still stuck', 'en', true)).toMatchObject({ source: 'CLARIFY', answer: expect.stringContaining('which button') });
    expect(converse).not.toHaveBeenCalled();
  });
});

describe('default chat without provider access', () => {
  it.each([
    ['cant logn pls', 'en', /sign.in/i], ['pratice', 'en', /Start practice/],
    ['login မရဘူး', 'my', /အကောင့်/], ['အသံမကြားဘူး', 'my', /အသံတိတ်/],
    ['quiz no wifi', 'en', /Available packs/], ['လိုင်းမရှိဘဲ ဖြေလို့ရလား', 'my', /အော့ဖ်လိုင်း/],
    ['What is spaced repetition?', 'en', /three days/], ['စာကျက်ချိန်ဇယား', 'my', /မိနစ်/],
    ['၁၂ × ၃', 'my', /၃၆/], ['1 / 3', 'en', /≈ 0.333333/], ['8 / 0', 'en', /undefined/],
    ['???', 'en', /word or two/], ['asdfghjkl', 'my', /ထပ်ပြော/],
  ] as const)('responds to %s', async (message, language, answer) => {
    expect((await fixture()(message, language))?.answer).toMatch(answer);
  });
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
});
