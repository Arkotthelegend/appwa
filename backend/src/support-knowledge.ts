import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { SupportFaq } from '@prisma/client';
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
  return value.normalize('NFKC').toLowerCase().replace(/[\p{Cf}]/gu, '').replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
}

export function hasSensitiveSupportText(value: string) {
  const normalized = value.normalize('NFKC').replace(/[\p{Cf}]/gu, '');
  return /[\w%+.-]+@[\w.-]+\.[a-z]{2,}|\p{Nd}(?:[\p{Nd}\s-]*\p{Nd}){5}|\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]+|(?:password|token|otp|pin|စကားဝှက်)\s*[:=]/iu.test(normalized);
}

export function containsPurchaseDirections(value: string) {
  const text = value.normalize('NFKC').replace(/[\p{Cf}]/gu, '');
  return /(?:\b(?:https?|mailto|intent|kpay|kbzpay)\s*:|\bwww\s*\.|\b[\p{L}\p{N}-]+\.(?:com|net|org|app|io|me|co|mm|page|link)\b|\b(?:checkout|purchase link|payment link|payment qr|scan.{0,15}qr)\b|\b(?:buy|pay|transfer|purchase)\b.{0,60}\b(?:kpay|kbzpay|qr|wallet)\b|ငွေ\s*လွှဲ\s*ရန်)/iu.test(text);
}

export function safeSupportCopy(value: string) {
  return !hasSensitiveSupportText(value) && !containsPurchaseDirections(value) &&
    !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(value);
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
  DRAFT: ['IN_REVIEW', 'ARCHIVED'], IN_REVIEW: ['DRAFT', 'APPROVED', 'ARCHIVED'],
  APPROVED: ['DRAFT', 'PUBLISHED', 'ARCHIVED'], PUBLISHED: ['ARCHIVED'], ARCHIVED: ['DRAFT'],
};

const publicView = { id: true, category: true, language: true, question: true, answer: true, priority: true, updatedAt: true } as const;
const isPublic = (row: { question: string; answer: string }) => safeSupportCopy(row.question) && safeSupportCopy(row.answer);
const sort = [{ priority: 'desc' }, { updatedAt: 'desc' }, { id: 'asc' }] as const;

export const intentWords = {
  signin: ['sign in', 'login', 'log in', 'register', 'account', 'password', 'အကောင့်', 'စကားဝှက်'],
  practice: ['practice', 'subject', 'topic', 'difficulty', 'လေ့ကျင့်', 'ဘာသာရပ်', 'ခက်ခဲ'],
  exams: ['exam', 'timed', 'timer', 'deadline', 'စာမေးပွဲ', 'အချိန်ကန့်သတ်'],
  downloads: ['offline', 'download', 'question pack', 'storage', 'အော့ဖ်လိုင်း', 'ဒေါင်းလုဒ်', 'မေးခွန်းအစု', 'နေရာလွတ်'],
  apk: ['apk', 'install', 'app version', 'app update', 'အက်ပ်တင်', 'အပ်ဒိတ်', 'ဗားရှင်း'],
  sync: ['sync', 'synchronization', 'progress', 'ချိန်ကိုက်', 'တိုးတက်မှု'],
  ranks: ['elo', 'leaderboard', 'rank', 'ranked', 'competition', 'အဆင့်ဇယား', 'ပြိုင်ပွဲ'],
  access: ['premium', 'access', 'entitlement', 'expiry', 'ပရီမီယံ', 'သက်တမ်း'],
  review: ['review status', 'payment review', 'payment status', 'receipt status', 'စစ်ဆေးမှု', 'ငွေပေးချေမှု'],
  progress: ['history', 'bookmark', 'bookmarks', 'progress', 'wrong answers', 'streak', 'မှတ်တမ်း', 'မှတ်သား', 'အဖြေမှား'],
  settings: ['language', 'theme', 'font', 'dark mode', 'settings', 'ဘာသာစကား', 'စာလုံး', 'အမှောင်'],
  support: ['support', 'ticket', 'chat', 'report', 'feedback', 'အကူအညီ', 'စကားပြော', 'တိုင်ကြား'],
  technical: ['slow', 'loading', 'connection', 'timeout', 'error', 'crash', 'လိုင်း', 'ချိတ်ဆက်မှု', 'ကြာ'],
} as const;
export type SupportIntent = keyof typeof intentWords;

function phrase(text: string, word: string) {
  return /\p{Script=Myanmar}/u.test(word) ? text.includes(word) : (' ' + text + ' ').includes(' ' + word + ' ');
}

export function supportIntents(text: string): SupportIntent[] {
  const query = normalizeSupport(text);
  return (Object.keys(intentWords) as SupportIntent[]).filter((topic) => intentWords[topic].some((word) => phrase(query, word)));
}

type Match = Pick<SupportFaq, 'id' | 'question' | 'answer' | 'keywords' | 'category' | 'language'>;
export function reliableFaq(question: string, matches: Match[]) {
  const normalized = normalizeSupport(question);
  if (!normalized) return undefined;
  const exact = matches.filter((item) => normalizeSupport(item.question) === normalized);
  if (exact.length === 1) return exact[0];
  const alias = matches.filter((item) => item.keywords.includes(normalized));
  if (alias.length === 1) return alias[0];
  const ranked = matches.map((item) => {
    const hits = item.keywords.filter((word) => phrase(normalized, word));
    return {
      item,
      score: hits.reduce((score, word) => score + (word.includes(' ') ? 2 : 1), 0),
      specificity: Math.max(0, ...hits.filter((word) => word.includes(' ')).map((word) => word.length)),
    };
  }).sort((a, b) => b.score - a.score || b.specificity - a.specificity);
  const [top, runnerUp] = ranked;
  if (!top || top.score < 2) {
    const words = new Set(normalized.split(' '));
    const loose = matches.filter((item) => item.keywords.some((keyword) =>
      keyword.includes(' ') && keyword.split(' ').every((word) => words.has(word))));
    return loose.length === 1 ? loose[0] : undefined;
  }
  if (runnerUp && top.score === runnerUp.score && top.specificity === runnerUp.specificity) return undefined;
  return top.item;
}

@Injectable()
export class SupportKnowledge {
  constructor(@Inject(Database) private readonly db: Database) {}

  async learnerList(query: z.infer<typeof faqPublicQuery>) {
    if (query.q) {
      if (!safeSupportCopy(query.q)) return { items: [], next: null };
      const rows = await this.lookup(query.q, query.language, query.offset, 21);
      return { items: rows.slice(0, 20), next: rows.length > 20 ? query.offset + 20 : null };
    }
    const rows = await this.db.supportFaq.findMany({
      where: { language: query.language, status: 'PUBLISHED' }, orderBy: [...sort], skip: query.offset, take: 21, select: publicView,
    });
    return { items: rows.slice(0, 20).filter(isPublic), next: rows.length > 20 ? query.offset + 20 : null };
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
    const rows = await this.db.$queryRaw<Match[]>`
      SELECT f."id", f."category", f."language", f."question", f."answer", f."keywords"
      FROM "SupportFaq" f
      CROSS JOIN LATERAL (
        SELECT count(*) FILTER (WHERE strpos(' ' || ${query} || ' ', ' ' || k.word || ' ') > 0
                     OR (k.word ~ '[က-႟]' AND strpos(${query}, k.word) > 0)) AS phrases,
               count(*) FILTER (WHERE strpos(k.word, ' ') > 0
                     AND string_to_array(k.word, ' ') <@ string_to_array(${query}, ' ')) AS loose
        FROM unnest(f."keywords") AS k(word)
      ) hits
      WHERE f."status" = 'PUBLISHED' AND f."language" = ${language}
        AND (
          to_tsvector('simple', f."question" || ' ' || f."answer") @@ plainto_tsquery('simple', ${query})
          OR hits.phrases > 0 OR hits.loose > 0
        )
      ORDER BY hits.phrases DESC, hits.loose DESC,
        ts_rank(to_tsvector('simple', f."question" || ' ' || f."answer"), plainto_tsquery('simple', ${query})) DESC,
        f."priority" DESC, f."id"
      OFFSET ${offset} LIMIT ${limit}
    `;
    return rows.filter(isPublic);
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

  change(actor: string, id: string, input: z.infer<typeof faqChange>) {
    return this.db.serializable(async (tx) => {
      requireCode(await codesFor(tx, actor), p.support);
      const old = await tx.supportFaq.findUnique({ where: { id } });
      if (!old) throw new NotFoundException('FAQ not found');
      if (old.version !== input.version) throw new ConflictException('FAQ changed. Reload before saving.');
      if ('status' in input && !transitions[old.status]?.includes(input.status)) throw new ConflictException('Invalid FAQ status transition');
      if ('status' in input && input.status === 'PUBLISHED' && !isPublic(old)) throw new ConflictException('Update the FAQ before publishing');
      if (!('status' in input) && old.status !== 'DRAFT') throw new ConflictException('Move the FAQ to draft before editing');
      const { version: _, ...changes } = input;
      const data = 'status' in changes ? changes : { ...changes, keywords: normalizedKeywords(changes.keywords),
        legacyKey: changes.category === old.category && changes.language === old.language ? old.legacyKey : null };
      const faq = await tx.supportFaq.update({ where: { id }, data: { ...data, version: { increment: 1 } } });
      await audit(tx, actor, 'support.faq.change', 'support.faq', id, { status: faq.status, version: faq.version });
      return faq;
    });
  }
}

function normalizedKeywords(keywords: string[]) {
  return [...new Set(keywords.map(normalizeSupport).filter((word) => word.length >= 2))];
}
