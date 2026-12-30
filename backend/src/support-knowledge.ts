import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, type SupportFaq } from '@prisma/client';
import { z } from 'zod';
import { audit } from './audit';
import { codesFor, requireCode } from './auth';
import { Database } from './database';
import { pages, ticket } from './payment-contracts';
import { permissions as p } from './permissions';

export const faqLanguage = z.enum(['en', 'my']);
export type FaqLanguage = z.infer<typeof faqLanguage>;
export const faqCategory = ticket.shape.category;
export const faqStatus = z.enum(['DRAFT', 'IN_REVIEW', 'APPROVED', 'PUBLISHED', 'ARCHIVED']);
const version = z.number().int().min(1).max(2_147_483_646);

export function normalizeSupport(value: string) {
  return value.normalize('NFKC').toLowerCase().replace(/[\p{Cf}]/gu, '').replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim()
    .replace(/\b(?:offine|ofline|off line)\b/g, 'offline')
    .replace(/\b(?:downlod|dwnload|downlaod|down load|downloads|downloading)\b/g, 'download')
    .replace(/\b(?:practce|practise|pratice|pracitce)\b/g, 'practice')
    .replace(/\b(?:pasword|passwrod)\b/g, 'password')
    .replace(/\b(?:langauge|languge)\b/g, 'language')
    .replace(/\b(?:acount|accnt)\b/g, 'account')
    .replace(/\bcant\b/g, 'cannot')
    .replace(/\b(?:pls|plz)\b/g, 'please')
    .replace(/\b(?:logn|loging|log in)\b/g, 'login')
    .replace(/\b(?:sig in|signin)\b/g, 'sign in')
    .replace(/\bpremuim\b/g, 'premium')
    .replace(/\b(k|kbz) pay\b/g, '$1pay')
    .replace(/\b(?:leadrboard|leader board)\b/g, 'leaderboard')
    .replace(/\b(?:grammer)\b/g, 'grammar')
    .replace(/\b(?:compettion|competiton)\b/g, 'competition')
    .replace(/\b(?:notificaton|notificatons)\b/g, 'notification')
    .replace(/\b(?:subcription|subcriptions)\b/g, 'subscription')
    .replace(/အော့\s*ဖ်\s*လိုင်း/gu, 'အော့ဖ်လိုင်း')
    .replace(/ဒေါင်း\s*လု(?:ဒ်|ပ်)|ဒေါင်း\s*လုပ်/gu, 'ဒေါင်းလုဒ်');
}

export function compactMyanmarSupport(normalized: string) {
  return normalized.replace(/(?<=\p{Script=Myanmar}) +(?=\p{Script=Myanmar})/gu, '');
}

export function hasSensitiveSupportText(value: string) {
  const normalized = value.normalize('NFKC').replace(/[\p{Cf}]/gu, '');
  const paymentReference = /(?:\b(?:reference|transaction (?:id|code)|payment code|voucher code)\b|ငွေလွှဲ\s*အမှတ်)(?:\s*[:=]\s*[a-z\d-]{4,}|(?:\s+is)?\s+(?=[a-z\d-]*\d)[a-z\d-]{4,})/iu;
  return /[\w%+.-]+@[\w.-]+\.[a-z]{2,}|\p{Nd}(?:[\p{Nd}\s-]*\p{Nd}){5}|\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]+|(?:password|token|otp|pin|စကားဝှက်)\s*[:=]/iu.test(normalized) ||
    paymentReference.test(normalized);
}

export function containsPurchaseDirections(value: string) {
  const text = value.normalize('NFKC').replace(/[\p{Cf}]/gu, '');
  return /(?:\b(?:https?|mailto|intent|kpay|kbzpay)\s*:|\bwww\s*\.|\b[\p{L}\p{N}-]+\.(?:com|net|org|app|io|me|co|mm|page|link)\b|\b(?:checkout|purchase link|payment link|payment qr|scan.{0,15}qr)\b|\b(?:buy|pay|transfer|purchase)\b.{0,60}\b(?:kpay|kbzpay|qr|wallet)\b|ငွေ\s*လွှဲ\s*ရန်)/iu.test(text);
}

export function safeSupportCopy(value: string) {
  return !hasSensitiveSupportText(value) && !containsPurchaseDirections(value) &&
    !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(value);
}

export function safeSupportQuestion(value: string) {
  if (safeSupportCopy(value)) return true;
  return !hasSensitiveSupportText(value) &&
    !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(value) &&
    safeSupportCopy(
      value
        .replace(/\b(?:kbzpay|kpay|wave\s*pay|wallet)\b(?!\s*:)/giu, 'payment')
        .replace(/ငွေ\s*လွှဲ\s*ရန်/gu, 'ငွေပေးချေ'),
    );
}

const supportText = (max: number) => z.string().trim().min(1).max(max).refine(safeSupportCopy,
  'Use public support text without links, purchase instructions or private details');
const fields = {
  category: faqCategory, language: faqLanguage, question: supportText(200), answer: supportText(1000),
  keywords: z.array(supportText(48)).max(12).default([]), priority: z.number().int().min(0).max(100).default(0),
};
export const faqCreate = z.strictObject(fields);
export const faqChange = z.union([
  z.strictObject({ ...fields, version }),
  z.strictObject({ status: faqStatus, version }),
]);
export const faqAdminQuery = pages.extend({
  q: z.string().trim().max(200).optional(), language: faqLanguage.optional(), status: faqStatus.optional(),
});
export const faqPublicQuery = pages.extend({ language: faqLanguage.default('my'), q: z.string().trim().max(200).optional() });

const transitions: Record<string, string[]> = {
  DRAFT: ['PUBLISHED', 'IN_REVIEW', 'ARCHIVED'],
  IN_REVIEW: ['DRAFT', 'APPROVED', 'PUBLISHED', 'ARCHIVED'],
  APPROVED: ['DRAFT', 'PUBLISHED', 'ARCHIVED'],
  PUBLISHED: ['DRAFT', 'ARCHIVED'],
  ARCHIVED: ['DRAFT'],
};

const publicView = { id: true, category: true, language: true, question: true, answer: true, priority: true, updatedAt: true } as const;
const isPublic = (row: { question: string; answer: string }) => safeSupportCopy(row.question) && safeSupportCopy(row.answer);
const sort = [{ priority: 'desc' }, { updatedAt: 'desc' }, { id: 'asc' }] as const;

export const intentWords = {
  signin: ['sign in', 'login', 'log in', 'register', 'account', 'password', 'အကောင့်', 'စကားဝှက်'],
  practice: ['practice', 'quiz', 'subject', 'topic', 'chapter', 'old questions', 'past papers', 'fill in the blank', 'grade', 'combination', 'biology', 'economics', 'လေ့ကျင့်', 'ဘာသာရပ်', 'ခေါင်းစဉ်', 'မေးခွန်းဟောင်း', 'ကွက်လပ်ဖြည့်', 'အခန်း', 'အတန်း', 'ဘာသာတွဲ'],
  exams: ['exam', 'timed', 'timer', 'deadline', 'daily exam', 'စာမေးပွဲ', 'အချိန်ကန့်သတ်', 'နေ့စဉ် စာမေးပွဲ'],
  notes: ['notes', 'grammar', 'vocabulary', 'figures of speech', 'formula', 'formulas', 'dialogue', 'dialogues', 'မှတ်စု', 'ခက်ဆစ်', 'အလင်္ကာ', 'သဒ္ဒါ', 'ဖော်မြူလာ'],
  downloads: ['offline', 'download', 'question pack', 'storage', 'အော့ဖ်လိုင်း', 'ဒေါင်းလုဒ်', 'မေးခွန်းအစု', 'နေရာလွတ်'],
  apk: ['apk', 'install', 'app version', 'app update', 'အက်ပ်တင်', 'အပ်ဒိတ်', 'ဗားရှင်း'],
  sync: ['sync', 'synchronization', 'progress', 'ချိန်ကိုက်', 'တိုးတက်မှု'],
  ranks: ['elo', 'leaderboard', 'rank', 'ranked', 'competition', 'အဆင့်ဇယား', 'ပြိုင်ပွဲ'],
  access: ['premium', 'access', 'entitlement', 'expiry', 'ပရီမီယံ', 'သက်တမ်း'],
  review: ['review status', 'payment review', 'payment status', 'receipt status', 'payment', 'kpay', 'kbzpay', 'စစ်ဆေးမှု', 'ငွေပေးချေမှု', 'ငွေလွှဲ'],
  progress: ['history', 'bookmark', 'bookmarks', 'progress', 'wrong answers', 'streak', 'daily statistics', 'မှတ်တမ်း', 'မှတ်သား', 'အဖြေမှား', 'ဆက်တိုက်'],
  settings: ['language', 'theme', 'font', 'dark mode', 'settings', 'sound', 'sounds', 'notification', 'notifications', 'profile photo', 'sign out', 'logout', 'delete account', 'privacy policy', 'ဘာသာစကား', 'စာလုံး', 'အမှောင်', 'အသံ', 'အသိပေးချက်', 'ကိုယ်ရေးပုံ', 'အကောင့်ဖျက်'],
  support: ['support', 'ticket', 'chat', 'report', 'feedback', 'အကူအညီ', 'စကားပြော', 'တိုင်ကြား'],
  technical: ['slow', 'loading', 'connection', 'timeout', 'error', 'crash', 'လိုင်းမရ', 'ချိတ်ဆက်မှု', 'ဖွင့်မရ'],
} as const;
export type SupportIntent = keyof typeof intentWords;

const facets = {
  download: /\b(?:download|question pack|available packs)\b|ဒေါင်းလုဒ်|မေးခွန်းအစု/u,
  sync: /\b(?:sync|synchronization)\b|ချိန်ကိုက်/u,
  storage: /\b(?:storage|free space|remove pack)\b|နေရာလွတ်|ဖျက်/u,
  start: /\b(?:start|begin|set up|setup)\b|စတင်|စဖြေ/u,
  timer: /\b(?:timer|countdown|time limit|expires)\b|အချိန်ကန့်သတ်|အချိန်ကုန်/u,
  results: /\b(?:result|results|score|scores|history)\b|ရလဒ်|ရမှတ်|မှတ်တမ်း/u,
  recovery: /\b(?:password|reset|recover|recovery)\b|စကားဝှက်|ပြန်ရယူ/u,
  registration: /\b(?:register|registration|create an account)\b|စာရင်းသွင်း|အကောင့်ဖွင့်/u,
  expiry: /\b(?:expire|expiry|renew|renewal)\b|သက်တမ်း/u,
  install: /\b(?:install|installation|apk)\b|အက်ပ်တင်/u,
  update: /\b(?:update|upgrade|latest version)\b|အပ်ဒိတ်|ဗားရှင်း/u,
} as const;
export type SupportFacet = keyof typeof facets;

export function supportFacets(normalized: string): SupportFacet[] {
  return (Object.keys(facets) as SupportFacet[]).filter((facet) => facets[facet].test(normalized)).slice(0, 3);
}

function phrase(text: string, word: string) {
  return /\p{Script=Myanmar}/u.test(word)
    ? compactMyanmarSupport(text).includes(compactMyanmarSupport(word))
    : (' ' + text + ' ').includes(' ' + word + ' ');
}

export function supportIntents(text: string): SupportIntent[] {
  const query = normalizeSupport(text);
  return (Object.keys(intentWords) as SupportIntent[]).filter((topic) => intentWords[topic].some((word) => phrase(query, word)));
}

type Match = Pick<SupportFaq, 'id' | 'question' | 'answer' | 'keywords' | 'category' | 'language'>;

// Strip common conversational framing only for matching approved help topics.
export function supportTopicText(normalized: string) {
  return normalized
    .replace(/^(?:(?:hi|hey|hello) )?(?:please )?/u, '')
    .replace(/^(?:tell me about|can you explain|explain|what (?:is|are)|whats|what s|how (?:do i|can i|to)) /u, '')
    .replace(/ (?:in reed|on reed|in the reed app|on the reed app|please)$/u, '');
}

const faqShortcuts = new Map([
  ['apk', 'download apk'], ['app', 'download apk'], ['download the app', 'download apk'], ['download reed', 'download apk'],
  ['install', 'install apk'], ['update', 'update apk'], ['upgrade', 'update apk'], ['version', 'app version'],
  ['language', 'change language'], ['lang', 'change language'], ['change to english', 'change language'],
  ['sync', 'sync now'], ['reset my password', 'forgot my password'],
  ['အက်ပ်', 'download apk'], ['အက်ပ်တင်', 'install apk'], ['အပ်ဒိတ်', 'update apk'], ['ဗားရှင်း', 'app version'],
  ['ဘာသာစကား', 'change language'], ['ချိန်ကိုက်', 'sync now'],
]);

export function supportFaqQuery(normalized: string) {
  return faqShortcuts.get(supportTopicText(normalized)) ?? normalized;
}

export function faqEvidence(normalizedQuery: string, item: Match) {
  const hits = [...new Set(item.keywords.map(normalizeSupport))].filter((word) => phrase(normalizedQuery, word));
  return {
    score: hits.reduce((score, word) => score + (word.includes(' ') ? 2 : 1), 0),
    specificity: Math.max(0, ...hits.filter((word) => word.includes(' ')).map((word) => word.length)),
  };
}

export function reliableFaq(question: string, matches: Match[]) {
  const normalized = normalizeSupport(question);
  if (!normalized) return undefined;
  const exact = matches.filter((item) => normalizeSupport(item.question) === normalized);
  if (exact.length === 1) return exact[0];
  const topic = supportTopicText(normalized);
  for (const query of new Set([normalized, topic])) {
    if (!query) continue;
    const alias = matches.filter((item) => item.keywords.some((keyword) => normalizeSupport(keyword) === query));
    if (alias.length === 1) return alias[0];
  }
  const ranked = matches.map((item) => ({ item, ...faqEvidence(normalized, item) }))
    .sort((a, b) => b.score - a.score || b.specificity - a.specificity);
  const [top, runnerUp] = ranked;
  if (!top || top.score < 2) {
    const words = new Set(normalized.split(' '));
    const loose = matches.filter((item) => item.keywords.map(normalizeSupport).some((keyword) =>
      keyword.includes(' ') && keyword.split(' ').every((word) => words.has(word))));
    return loose.length === 1 ? loose[0] : undefined;
  }
  if (runnerUp && top.score === runnerUp.score && top.specificity === runnerUp.specificity) return undefined;
  return top.item;
}

type PublicFaq = Pick<SupportFaq, keyof typeof publicView>;
type FaqPage = { items: PublicFaq[]; next: number | null };

@Injectable()
export class SupportKnowledge {
  private readonly frontPages = new Map<FaqLanguage, { expiresAt: number; page: FaqPage }>();
  private publicationVersion = 0;

  constructor(@Inject(Database) private readonly db: Database) {}

  async learnerList(query: z.infer<typeof faqPublicQuery>) {
    if (query.q) {
      if (!safeSupportCopy(query.q)) return { items: [], next: null };
      const rows = await this.lookup(query.q, query.language, query.offset, 21);
      return { items: rows.slice(0, 20), next: rows.length > 20 ? query.offset + 20 : null };
    }
    const cached = query.offset === 0 ? this.frontPages.get(query.language) : undefined;
    if (cached && cached.expiresAt > Date.now()) return cached.page;
    const publicationVersion = this.publicationVersion;
    const rows = await this.db.supportFaq.findMany({
      where: { language: query.language, status: 'PUBLISHED' }, orderBy: [...sort], skip: query.offset, take: 21, select: publicView,
    });
    const page = { items: rows.slice(0, 20).filter(isPublic), next: rows.length > 20 ? query.offset + 20 : null };
    if (query.offset === 0 && publicationVersion === this.publicationVersion) {
      this.frontPages.set(query.language, { page, expiresAt: Date.now() + 30_000 });
    }
    return page;
  }

  async legacyList() {
    const rows = await this.db.supportFaq.findMany({
      where: { status: 'PUBLISHED', legacyKey: { not: null } }, orderBy: [{ category: 'asc' }, { language: 'asc' }],
      select: { ...publicView, version: true },
    });
    return rows.filter(isPublic).map(({ category, language, answer, version }) => ({ category, language, answer, version }));
  }

  async selected(id: string, language: FaqLanguage) {
    const row = await this.db.supportFaq.findFirst({ where: { id, language, status: 'PUBLISHED' }, select: publicView });
    return row && isPublic(row) ? row : undefined;
  }

  async lookup(text: string, language: FaqLanguage, offset = 0, limit = 8): Promise<Match[]> {
    const query = normalizeSupport(text);
    if (!query) return [];
    const topic = supportTopicText(query);
    const compactMyanmar = compactMyanmarSupport(query);
    const rows = await this.db.$queryRaw<Match[]>`
      SELECT f."id", f."category", f."language", f."question", f."answer", f."keywords"
      FROM "SupportFaq" f
      CROSS JOIN LATERAL (
        SELECT count(*) FILTER (WHERE strpos(' ' || ${query} || ' ', ' ' || k.word || ' ') > 0
                     OR (k.word ~ '[က-႟]' AND strpos(${query}, k.word) > 0)
                     OR (k.word ~ '^[က-႟ ]+$' AND k.word ~ '[က-႟]'
                         AND strpos(${compactMyanmar}, replace(k.word, ' ', '')) > 0)) AS phrases,
               count(*) FILTER (WHERE strpos(k.word, ' ') > 0
                     AND string_to_array(k.word, ' ') <@ string_to_array(${query}, ' ')) AS loose
        FROM unnest(f."keywords") AS kw(word)
        CROSS JOIN LATERAL (SELECT CASE kw.word WHEN 'log in' THEN 'login' ELSE kw.word END AS word) k
      ) hits
      WHERE f."status" = 'PUBLISHED' AND f."language" = ${language}
        AND (
          to_tsvector('simple', f."question" || ' ' || f."answer") @@ plainto_tsquery('simple', ${query})
          OR to_tsvector('simple', f."question") @@ plainto_tsquery('simple', ${topic})
          OR hits.phrases > 0 OR hits.loose > 0
        )
      ORDER BY hits.phrases DESC, hits.loose DESC,
        ts_rank(to_tsvector('simple', f."question" || ' ' || f."answer"), plainto_tsquery('simple', ${query})) DESC,
        f."priority" DESC, f."id"
      OFFSET ${offset} LIMIT ${limit}
    `;
    return rows.filter(isPublic);
  }

  async lookupCandidates(text: string, language: FaqLanguage, limit = 5): Promise<Match[]> {
    const primary = await this.lookup(text, language, 0, limit);
    if (primary.length >= 2) return primary;
    const tokens = [...new Set(normalizeSupport(text).split(' ').filter((token) => token.length >= 3))].slice(0, 8);
    if (tokens.length < 2) return primary;
    const remaining = limit - primary.length;
    if (remaining <= 0) return primary;
    const excludeIds = primary.map((item) => item.id);
    const matchCount = tokens.map((token) => Prisma.sql`(CASE WHEN strpos(lower(f."question"), ${token}) > 0 OR exists(SELECT 1 FROM unnest(f."keywords") AS kw(word) WHERE strpos(lower(kw.word), ${token}) > 0) THEN 1 ELSE 0 END)`);
    const sumExpr = matchCount.reduce((acc, part) => Prisma.sql`${acc} + ${part}`);
    const extra = await this.db.$queryRaw<Match[]>`
      SELECT f."id", f."category", f."language", f."question", f."answer", f."keywords"
      FROM "SupportFaq" f
      WHERE f."status" = 'PUBLISHED' AND f."language" = ${language}
        ${excludeIds.length ? Prisma.sql`AND f."id" NOT IN (${Prisma.join(excludeIds)})` : Prisma.empty}
        AND (${sumExpr}) > 0
      ORDER BY (${sumExpr}) DESC, f."priority" DESC, f."id"
      LIMIT ${remaining}
    `;
    return [...primary, ...extra.filter(isPublic)];
  }

  async adminList(query: z.infer<typeof faqAdminQuery>) {
    const q = query.q;
    const rows = await this.db.supportFaq.findMany({
      where: { language: query.language, status: query.status,
        OR: q ? [{ question: { contains: q, mode: 'insensitive' } }, { answer: { contains: q, mode: 'insensitive' } },
          { keywords: { has: normalizeSupport(q) } }] : undefined },
      orderBy: [...sort], skip: query.offset, take: 21,
    });
    return { items: rows.slice(0, 20), next: rows.length > 20 ? query.offset + 20 : null };
  }

  create(actor: string, input: z.infer<typeof faqCreate>) {
    return this.db.serializable(async (tx) => {
      requireCode(await codesFor(tx, actor), p.support);
      const faq = await tx.supportFaq.create({ data: { ...input, keywords: normalizedKeywords(input.keywords) } });
      await audit(tx, actor, 'support.faq.create', 'support.faq', faq.id);
      return faq;
    });
  }

  async change(actor: string, id: string, input: z.infer<typeof faqChange>) {
    const saved = await this.db.serializable(async (tx) => {
      requireCode(await codesFor(tx, actor), p.support);
      const old = await tx.supportFaq.findUnique({ where: { id } });
      if (!old) throw new NotFoundException('FAQ not found');
      if (old.version !== input.version) throw new ConflictException('FAQ changed. Reload before saving.');
      if ('status' in input && !transitions[old.status]?.includes(input.status)) throw new ConflictException('Invalid FAQ status transition');
      if ('status' in input && input.status === 'PUBLISHED' && !isPublic(old)) throw new ConflictException('Update the FAQ before publishing');
      if (!('status' in input) && !['DRAFT', 'PUBLISHED'].includes(old.status)) throw new ConflictException('Move the FAQ to draft before editing');
      const { version: _, ...changes } = input;
      const data = 'status' in changes ? changes : { ...changes, keywords: normalizedKeywords(changes.keywords),
        legacyKey: changes.category === old.category && changes.language === old.language ? old.legacyKey : null };
      const faq = await tx.supportFaq.update({ where: { id }, data: { ...data, version: { increment: 1 } } });
      await audit(tx, actor, 'support.faq.change', 'support.faq', id, { status: faq.status, version: faq.version });
      return faq;
    });
    if (saved.status === 'PUBLISHED' || ('status' in input && ['PUBLISHED', 'ARCHIVED', 'DRAFT'].includes(input.status))) {
      this.publicationVersion++;
      this.frontPages.clear();
    }
    return saved;
  }
}

function normalizedKeywords(keywords: string[]) {
  return [...new Set(keywords.map(normalizeSupport).filter((word) => word.length >= 2))];
}
