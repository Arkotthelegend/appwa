import { Prisma, type Difficulty, type QuestionType } from '@prisma/client';
import type { Database } from './database';
import { readableSql } from './entitlements';
import { normalizeSupport, safeSupportCopy, supportTopicText, type FaqLanguage } from './support-knowledge';

const copy = {
  en: {
    overview: 'Published practice questions available to your account',
    empty: 'No published practice questions are available to your account yet.',
    subjects: 'Subjects', topics: 'Topics', types: 'Question formats', levels: 'Difficulty',
    moreSubjects: 'On Today, tap Start practice to see all available subjects.',
    moreTopics: 'On Today, tap Start practice, then choose this subject to see all available topics.',
    type: { SINGLE_CHOICE: 'Single choice', MULTIPLE_CHOICE: 'Multiple answers', TRUE_FALSE: 'True or false' },
    difficulty: { EASY: 'Easy', MEDIUM: 'Medium', HARD: 'Hard' },
  },
  my: {
    overview: 'သင့်အကောင့်နဲ့ လေ့ကျင့်နိုင်တဲ့ ထုတ်ဝေပြီး မေးခွန်းများ',
    empty: 'သင့်အကောင့်နဲ့ လေ့ကျင့်နိုင်တဲ့ ထုတ်ဝေပြီး မေးခွန်း မရှိသေးပါ။',
    subjects: 'ဘာသာရပ်များ', topics: 'ခေါင်းစဉ်များ', types: 'မေးခွန်းပုံစံ', levels: 'အခက်အခဲအဆင့်',
    moreSubjects: 'ဘာသာရပ်အားလုံးကို ကြည့်ဖို့ ယနေ့မှာ ပုံမှန် လေ့ကျင့်ရန်ကို နှိပ်ပါ။',
    moreTopics: 'ခေါင်းစဉ်အားလုံးကို ကြည့်ဖို့ ယနေ့မှာ ပုံမှန် လေ့ကျင့်ရန်ကို နှိပ်ပြီး ဒီဘာသာရပ်ကို ရွေးပါ။',
    type: { SINGLE_CHOICE: 'အဖြေတစ်ခုရွေး', MULTIPLE_CHOICE: 'အဖြေများစွာရွေး', TRUE_FALSE: 'မှန် / မှား' },
    difficulty: { EASY: 'လွယ်', MEDIUM: 'အလယ်အလတ်', HARD: 'ခက်' },
  },
} as const;

export function asksAboutQuestionCatalog(text: string) {
  const query = normalizeSupport(text);
  if (/\b(?:ranked|competition)\b|ပြိုင်ပွဲ/u.test(query)) return false;
  if (/^(?:(?:the |practice |available )?(?:questions?|subjects|topics|chapters)|what can i study|what can i practi[cs]e|မေးခွန်း(?:တွေ|များ)?|ဘာသာရပ်(?:တွေ|များ)?|ခေါင်းစဉ်(?:တွေ|များ)?)$/u
    .test(supportTopicText(query))) return true;
  return /\b(?:question (?:bank|catalog(?:ue)?|overview|types?|formats?|categories)|(?:types?|categories|overview) of (?:the )?questions?|what kind of questions|what questions (?:are|can)|(?:what|which|list|available) (?:(?:are |the |practice )+)?(?:subjects|topics|chapters)|(?:subjects|topics|chapters|difficulty levels) (?:are available|overview|list)|how many\b.{0,80}\bquestions? (?:are available|are there|are in|do you have|in reed))\b/u.test(query) ||
    /^(?:how many questions)$|မေးခွန်း.*(?:အမျိုးအစား|ပုံစံ.*ဘာ|စုစုပေါင်း.*ရှိ|ဘယ်နှ.*ရှိ|overview|စာရင်း|(?:တွေ|များ)\s*(?:ဘာ.*)?ရှိ)|(?:ဘာသာရပ်|ခေါင်းစဉ်|အခန်း).*(?:ဘာတွေ|ဘယ်.*ရှိ|စာရင်း|overview)/u.test(query);
}

type CatalogRow = {
  name: string | null;
  type: QuestionType | null;
  difficulty: Difficulty | null;
  count: number;
};

function counts(db: Database, userId: string, subject?: string) {
  const name = subject ? Prisma.sql`t.name` : Prisma.sql`s.name`;
  return db.$queryRaw<CatalogRow[]>`
    SELECT ${name} AS name, r.type, r.difficulty, count(*)::int AS count
    FROM "Question" q
    JOIN "QuestionRevision" r ON q."publishedRevisionId" = r.id
    JOIN "Topic" t ON r."topicId" = t.id
    JOIN "Subject" s ON t."subjectId" = s.id
    WHERE r.status = 'PUBLISHED' AND NOT q."rankedOnly"
      AND ${readableSql(userId, Prisma.sql`q`, Prisma.sql`s.id`)}
      ${subject ? Prisma.sql`AND s.name = ${subject}` : Prisma.empty}
    GROUP BY GROUPING SETS ((), (${name}), (r.type), (r.difficulty))
    ORDER BY count DESC, name ASC, r.type, r.difficulty
  `;
}

export async function supportCatalogOverview(db: Database, userId: string, text: string, language: FaqLanguage, earlier?: string) {
  const labels = copy[language];
  const all = await counts(db, userId);
  const subjects = all.flatMap((row) => row.name && safeSupportCopy(row.name) ? [row.name] : []);
  const findSubjects = (normalized: string) => {
    const mentions = (part: string) => part.length > 1 && (/\p{Script=Myanmar}/u.test(part)
      ? normalized.includes(part) : (' ' + normalized + ' ').includes(' ' + part + ' '));
    const exact = subjects.filter((name) => mentions(normalizeSupport(name)));
    if (exact.length) return exact;
    return subjects.filter((name) => name.split(/[·()（）]/u).map(normalizeSupport)
      .some((part) => !/^grade \d+$/u.test(part) && mentions(part)));
  };
  const current = findSubjects(normalizeSupport(text));
  const matching = current.length || !earlier ? current : findSubjects(normalizeSupport(earlier));
  const subject = matching.length === 1 ? matching[0] : undefined;
  const rows = subject ? await counts(db, userId, subject) : all;
  const total = rows.find((row) => row.name === null && row.type === null && row.difficulty === null)?.count ?? 0;
  if (!total) return labels.empty;

  const format = new Intl.NumberFormat(language);
  const numeric = (label: string, count: number) => `${label} (${format.format(count)})`;
  const sections = [`${subject ? subject + ' · ' : ''}${labels.overview}: ${format.format(total)}`];
  const names = rows.flatMap((row) => row.name && safeSupportCopy(row.name) ? [numeric(row.name, row.count)] : []);
  if (names.length) sections.push(`${subject ? labels.topics : labels.subjects}: ${names.slice(0, 8).join(' · ')}`);
  sections.push(
    `${labels.types}: ${rows.flatMap((row) => row.type ? [numeric(labels.type[row.type], row.count)] : []).join(' · ')}`,
    `${labels.levels}: ${rows.flatMap((row) => row.difficulty ? [numeric(labels.difficulty[row.difficulty], row.count)] : []).join(' · ')}`,
  );
  if (names.length > 8) sections.push(subject ? labels.moreTopics : labels.moreSubjects);
  return sections.join('\n');
}
