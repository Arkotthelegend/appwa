import { describe, expect, it } from 'vitest';
import { loadSupportAiConfig, MockSupportAi, OpenAiSupportAdapter, type AppSynthesisInput, type ConversationInput, type RoutingInput } from '../src/support-ai';
import { detailedGuide, workflowGuide } from '../src/support-guides';
import { normalizeSupport, reliableFaq, safeSupportCopy, safeSupportQuestion, supportIntents } from '../src/support-knowledge';

const input: RoutingInput = { language: 'my', topics: ['downloads'], choices: [{ index: 0, topics: ['downloads', 'practice'] }] };
const config = loadSupportAiConfig({ AI_API_KEY: 'test-fixture', AI_TIMEOUT_MS: 100 });

describe('support knowledge matching', () => {
  const downloads = { id: 'download', question: 'How do I download for offline practice?', category: 'APP', language: 'en',
    answer: 'Open Offline Library.', keywords: ['offline', 'download'] };
  const sync = { ...downloads, id: 'sync', question: 'When does offline progress sync?', keywords: ['offline', 'sync'] };

  it('matches specific questions and avoids guessing on ambiguous keywords', () => {
    expect(reliableFaq('How do I download for OFFLINE practice?', [downloads, sync])?.id).toBe('download');
    expect(reliableFaq('offline sync', [downloads, sync])?.id).toBe('sync');
    expect(reliableFaq('offline', [downloads, sync])).toBeUndefined();
    expect(supportIntents('အော့ဖ်လိုင်း လေ့ကျင့်ချင်ပါတယ်')).toContain('downloads');
    expect(normalizeSupport('Elo ＆ Leaderboard?')).toBe('elo leaderboard');
  });

  it.each(['pay', 'PAY!', 'payment', 'how to pay', 'How do I pay?', 'KPay', 'ငွေပေးချေမှု', 'ငွေလွှဲ'])(
    'routes short payment questions (%s) to the payment guide', (message) => {
      expect(workflowGuide(normalizeSupport(message))).toBe('payment');
    },
  );

  it('leaves a personal payment status question for the account lookup', () => {
    expect(workflowGuide(normalizeSupport('What is my payment status?'))).toBeUndefined();
  });

  it('recognizes the Myanmar practice suggestion and retry label from the Android app', () => {
    expect(workflowGuide(normalizeSupport('ပုံမှန် လေ့ကျင့်မှုကို ဘယ်ကနေ စရမလဲ။'))).toBe('practice');
    expect(detailedGuide(normalizeSupport('မှားခဲ့တဲ့၊ မဖြေခဲ့တဲ့ မေးခွန်း ၂ ခု ပြန်ဖြေရန်'))).toBe('missed');
  });

  it('rejects checkout directions, receipt references and secrets from chat copy', () => {
    expect(safeSupportCopy('Open Help for your payment review status.')).toBe(true);
    for (const value of ['Go to HTTPS://example.org', 'Pay 5000 using KPay', 'Scan the QR', 'OTP: 123456', 'လွှဲနံပါတ် ၁၂၃၄၅၆']) {
      expect(safeSupportCopy(value)).toBe(false);
    }
    expect(safeSupportQuestion('How do I pay with KPay?')).toBe(true);
    expect(safeSupportQuestion('I want to pay with KPay')).toBe(true);
    expect(safeSupportQuestion('Pay with Wave')).toBe(true);
    expect(safeSupportQuestion('KPay ငွေလွှဲရန်')).toBe(true);
    expect(safeSupportQuestion('How do I pay with KPay: example?')).toBe(false);
    expect(safeSupportQuestion('How do I pay with KPay? My reference is 123456.')).toBe(false);
  });
});

describe('OpenAI-compatible support routing', () => {
  it('sends only a routing envelope and accepts a listed choice', async () => {
    const adapter = new OpenAiSupportAdapter(config, async (_url, options) => {
      const body = JSON.parse(String(options?.body));
      expect(body.messages[0].content).toMatch(/\bjson\b/i);
      expect(body.messages[0].content).toContain('Main tabs: Today, Study, Notes, Account.');
      expect(body.messages[0].content).not.toContain('Daily, Study, Notes, Account');
      expect(JSON.parse(body.messages[1].content)).toEqual(input);
      expect(body.max_completion_tokens).toBe(64);
      expect(body.reasoning_effort).toBe('none');
      expect(options?.redirect).toBe('error');
      return Response.json({ choices: [{ message: { content: '{"choice":0}' } }] });
    });
    await expect(adapter.choose(input)).resolves.toEqual({ outcome: 'OK', index: 0 });
    await expect(new MockSupportAi().choose(input)).resolves.toEqual({ outcome: 'OK', index: 0 });
  });

  it('classifies cancellation and provider rate limits without retrying 429', async () => {
    const timeout = new OpenAiSupportAdapter(config, async (_url, options) => {
      await new Promise<void>((_, reject) => options!.signal!.addEventListener('abort', () => reject(options!.signal!.reason), { once: true }));
      throw new Error('unreachable');
    });
    const rateLimit = new OpenAiSupportAdapter(config, async () => new Response(null, { status: 429, headers: { 'retry-after': '45' } }));
    await expect(timeout.choose(input)).resolves.toEqual({ outcome: 'TIMEOUT' });
    await expect(rateLimit.choose(input)).resolves.toEqual({ outcome: 'RATE_LIMIT', retryAfter: 45 });
  });

  it('rejects fabricated answers and arbitrary choices', async () => {
    for (const content of ['{"choice":12}', '{"choice":0,"answer":"https://checkout.example.org"}', 'Use this checkout link']) {
      const adapter = new OpenAiSupportAdapter(config, async () => Response.json({ choices: [{ message: { content } }] }));
      await expect(adapter.choose(input)).resolves.toEqual({ outcome: 'BAD_RESPONSE' });
    }
    expect(() => loadSupportAiConfig({ NODE_ENV: 'production', AI_PROVIDER: 'mock' })).toThrow('AI_PROVIDER');
  });

  it('allows two distinct listed passages only for an approved comparison', async () => {
    const pair: RoutingInput = {
      ...input, focus: 'comparison', allowPair: true, facets: ['start', 'timer'],
      choices: [{ index: 0, topics: ['practice'], facets: ['start'] }, { index: 1, topics: ['exams'], facets: ['timer'] }],
    };
    const respond = (content: string) => new OpenAiSupportAdapter(config, async (_url, options) => {
      const { messages } = JSON.parse(String(options?.body));
      expect(messages.map((message: { content: string }) => message.content).join('').length).toBeLessThan(2000);
      return Response.json({ choices: [{ message: { content } }] });
    });
    await expect(respond('{"choices":[1,0]}').choose(pair)).resolves.toEqual({ outcome: 'OK', index: 1, also: 0 });
    await expect(respond('{"choices":[0,1]}').choose(input)).resolves.toEqual({ outcome: 'BAD_RESPONSE' });
    await expect(respond('{"choices":[0,0]}').choose(pair)).resolves.toEqual({ outcome: 'BAD_RESPONSE' });
    await expect(respond('{"choices":[0,7]}').choose(pair)).resolves.toEqual({ outcome: 'BAD_RESPONSE' });
  });

  it('accepts only listed Reed passages and rejects free-form provider replies', async () => {
    const everyday: ConversationInput = {
      language: 'my', message: 'ပျော်စရာအကြောင်းလေး ပြောပါ', choices: ['Reed အကြောင်း'], allowPair: false,
    };
    const respond = (content: object) => new OpenAiSupportAdapter(config, async (_url, options) => {
      const body = JSON.parse(String(options?.body));
      expect(body.messages[0].content).toMatch(/\bjson\b/i);
      expect(body.messages[0].content).toContain('Main tabs: Today, Study, Notes, Account.');
      expect(body.messages[0].content).not.toContain('Daily, Study, Notes, Account');
      expect(body.max_completion_tokens).toBe(220);
      expect(JSON.parse(body.messages[1].content)).toEqual(everyday);
      return Response.json({ choices: [{ message: { content: JSON.stringify(content) } }] });
    });
    await expect(respond({ answer: 'ပျော်စရာ စကားပြောကြရအောင်။' }).converse(everyday))
      .resolves.toEqual({ outcome: 'BAD_RESPONSE' });
    await expect(respond({ answer: 'Go to https://example.org' }).converse(everyday)).resolves.toEqual({ outcome: 'BAD_RESPONSE' });
    await expect(respond({ answer: 'Reed offers free video lessons.' }).converse(everyday)).resolves.toEqual({ outcome: 'BAD_RESPONSE' });
    await expect(respond({ choice: 1 }).converse(everyday)).resolves.toEqual({ outcome: 'BAD_RESPONSE' });
    await expect(respond({ choice: null }).converse(everyday)).resolves.toEqual({ outcome: 'NO_MATCH' });
    await expect(respond({ choice: 0 }).converse(everyday)).resolves.toEqual({ outcome: 'OK', index: 0 });
  });

  it('synthesizes grounded Reed app answers including payments while blocking URLs and private numbers', async () => {
    const synthesis: AppSynthesisInput = {
      language: 'my',
      message: 'Premium ဝယ်ဖို့ KPay နဲ့ ဘယ်လိုလွှဲရမလဲ',
      snippets: [{ title: 'Payment review', content: 'Open Account → Profile → Buy Premium.' }],
    };
    const respond = (content: object) => new OpenAiSupportAdapter(config, async (_url, options) => {
      const body = JSON.parse(String(options?.body));
      expect(body.messages[0].content).toMatch(/\bjson\b/i);
      expect(body.max_completion_tokens).toBe(320);
      expect(body.messages[0].content).toContain('Account → Profile → Buy Premium');
      expect(body.messages[0].content).not.toContain('Play build: NEVER mention KPay');
      expect(JSON.parse(body.messages[1].content)).toEqual(synthesis);
      return Response.json({ choices: [{ message: { content: JSON.stringify(content) } }] });
    });

    await expect(respond({ relevant: true, answer: 'အကောင့် → ကိုယ်ရေးအချက်အလက် → Premium ဝယ်ရန် မှာ KPay သို့မဟုတ် Wave နဲ့ ငွေလွှဲရန် ရွေးပြီး ငွေလွှဲအမှတ်ကို စစ်ဆေးရန် ပို့ပါ။' }).explain(synthesis))
      .resolves.toEqual({ outcome: 'OK', answer: 'အကောင့် → ကိုယ်ရေးအချက်အလက် → Premium ဝယ်ရန် မှာ KPay သို့မဟုတ် Wave နဲ့ ငွေလွှဲရန် ရွေးပြီး ငွေလွှဲအမှတ်ကို စစ်ဆေးရန် ပို့ပါ။' });
    await expect(respond({ relevant: false, answer: null }).explain(synthesis))
      .resolves.toEqual({ outcome: 'NO_MATCH' });
    await expect(respond({ relevant: true, answer: 'Open https://example.org for details.' }).explain(synthesis))
      .resolves.toEqual({ outcome: 'BAD_RESPONSE' });
    await expect(respond({ relevant: true, answer: 'Call 09123456789 for help.' }).explain(synthesis))
      .resolves.toEqual({ outcome: 'BAD_RESPONSE' });
  });
});
