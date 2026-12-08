import { Prisma, type CurriculumApplicability, type Difficulty, type QuestionType, type SchoolGrade } from '@prisma/client';
import type { Database } from './database';
import { readableSql } from './entitlements';
import { compactMyanmarSupport, normalizeSupport, safeSupportCopy, supportTopicText, type FaqLanguage } from './support-knowledge';

const copy = {
  en: {
    overview: 'Published practice questions available to your account',
    empty: 'No published practice questions are available to your account yet.',
    scopeMissing: 'I couldn’t find that subject or topic in the practice catalog available to your account. Open Today → Start practice to browse what you can use.',
    scopeAmbiguous: 'Several subjects or topics match. Include both the subject and topic names to narrow the results.',
    subjects: 'Subjects', topics: 'Topics', types: 'Question formats', levels: 'Difficulty',
    moreSubjects: 'On Today, tap Start practice to see all available subjects.',
    moreTopics: 'On Today, tap Start practice, then choose this subject to see all available topics.',
    grades: 'Grades with published practice for your account',
    gradesUnlabeled: 'Available subjects have no grade labels. Open Today → Start practice to see them.',
    gradeUnavailable: 'No published practice is listed for that grade on your account. Open Today → Start practice to see available subjects.',
    type: { SINGLE_CHOICE: 'Single choice', MULTIPLE_CHOICE: 'Multiple answers', TRUE_FALSE: 'True or false' },
    difficulty: { EASY: 'Easy', MEDIUM: 'Medium', HARD: 'Hard' },
  },
  my: {
    overview: 'သင့်အကောင့်နဲ့ လေ့ကျင့်နိုင်တဲ့ မေးခွန်းများ',
    empty: 'သင့်အကောင့်နဲ့ လေ့ကျင့်နိုင်တဲ့ မေးခွန်း မရှိသေးပါ။',
    scopeMissing: 'သင့်အကောင့်နဲ့ လေ့ကျင့်နိုင်တဲ့ စာရင်းမှာ အဲဒီဘာသာရပ် သို့မဟုတ် ခေါင်းစဉ်ကို မတွေ့ပါ။ ကြည့်ဖို့ ယနေ့ → ပုံမှန် လေ့ကျင့်ရန်ကို နှိပ်ပါ။',
    scopeAmbiguous: 'ကိုက်ညီတဲ့ ဘာသာရပ် သို့မဟုတ် ခေါင်းစဉ် အများကြီးရှိပါတယ်။ ဘာသာရပ်နာမည်နဲ့ ခေါင်းစဉ်နာမည် နှစ်ခုလုံး ထည့်မေးပါ။',
    subjects: 'ဘာသာရပ်များ', topics: 'ခေါင်းစဉ်များ', types: 'မေးခွန်းပုံစံ', levels: 'အခက်အခဲအဆင့်',
    moreSubjects: 'ဘာသာရပ်အားလုံးကို ကြည့်ဖို့ ယနေ့မှာ ပုံမှန် လေ့ကျင့်ရန်ကို နှိပ်ပါ။',
    moreTopics: 'ခေါင်းစဉ်အားလုံးကို ကြည့်ဖို့ ယနေ့မှာ ပုံမှန် လေ့ကျင့်ရန်ကို နှိပ်ပြီး ဒီဘာသာရပ်ကို ရွေးပါ။',
    grades: 'သင့်အကောင့်နဲ့ လေ့ကျင့်နိုင်တဲ့ အတန်းများ',
    gradesUnlabeled: 'ရနိုင်တဲ့ ဘာသာရပ်တွေမှာ အတန်းအမည် မဖော်ပြထားပါ။ ဘာသာရပ်တွေ ကြည့်ဖို့ ယနေ့ → ပုံမှန် လေ့ကျင့်ရန်ကို ဖွင့်ပါ။',
    gradeUnavailable: 'ဒီအတန်းအတွက် သင့်အကောင့်နဲ့ ဖြေလို့ရတဲ့ မေးခွန်း မတွေ့သေးပါ။ ရနိုင်တဲ့ ဘာသာရပ်တွေ ကြည့်ဖို့ ယနေ့ → ပုံမှန် လေ့ကျင့်ရန်ကို ဖွင့်ပါ။',
    type: { SINGLE_CHOICE: 'အဖြေတစ်ခုရွေး', MULTIPLE_CHOICE: 'အဖြေများစွာရွေး', TRUE_FALSE: 'မှန် / မှား' },
    difficulty: { EASY: 'လွယ်', MEDIUM: 'အလယ်အလတ်', HARD: 'ခက်' },
  },
} as const;

const namedAvailability = /\b(?:does reed have|do you have|are there) (?:any )?.{2,120}? (?:practice )?questions\b|\bhow many (?:practice )?questions (?:are (?:there )?)?(?:on|about|for) .{2}/u;

function gradeLabel(text: string) {
  const numeric = compactMyanmarSupport(text).replace(/[၀-၉]/gu, digit => String(digit.charCodeAt(0) - 0x1040));
  const grade = /\bgrade\s*(\d{1,2})\b|အတန်း\s*(\d{1,2})(?!\d)|(?<!\d)(\d{1,2})\s*(?:တန်း|တန်းမြောက်)/u.exec(numeric);
  return grade ? Number(grade[1] ?? grade[2] ?? grade[3]) : undefined;
}

function requestedGrade(query: string): number | 'all' | undefined {
  const compact = compactMyanmarSupport(query);
  const grade = gradeLabel(compact);
  if (grade !== undefined && /ရှိ|အတွက်|ဖြေလို့ရ|ရမလား|\bavailable\b/u.test(compact)) return grade;
  if (/ဘယ်(?:နှစ်)?အ?တန်း|အတန်းဘယ်|အတန်း(?:တွေ|များ|အားလုံး).{0,30}(?:ရှိ|အတွက်|ရလဲ|ရလား)|\b(?:which grades?|what grades)\b|\bgrades? (?:available|supported)\b/u.test(compact)) {
    return 'all';
  }
  return undefined;
}

export function asksAboutQuestionCatalog(text: string) {
  const query = normalizeSupport(text);
  if (/\b(?:ranked|competition)\b|ပြိုင်ပွဲ/u.test(query)) return false;
  if (requestedGrade(query) !== undefined) return true;
  if (/^(?:(?:the |practice |available )?(?:questions?|subjects|topics|chapters)|what can i study|what can i practi[cs]e|မေးခွန်း(?:တွေ|များ)?|ဘာသာရပ်(?:တွေ|များ)?|ခေါင်းစဉ်(?:တွေ|များ)?)$/u
    .test(supportTopicText(query))) return true;
  if (namedAvailability.test(query)) return true;
  return /\b(?:question (?:bank|catalog(?:ue)?|overview|types?|formats?|categories)|(?:types?|categories|overview) of (?:the )?questions?|what kind of questions|what questions (?:are|can)|(?:what|which|list|available) (?:(?:are |the |practice )+)?(?:subjects|topics|chapters)|(?:subjects|topics|chapters|difficulty levels) (?:are available|overview|list)|how many\b.{0,80}\bquestions? (?:are available|are there|are in|do you have|in reed))\b/u.test(query) ||
    /^(?:how many questions)$|မေးခွန်း.*(?:အမျိုးအစား|ပုံစံ.*ဘာ|စုစုပေါင်း.*ရှိ|ဘယ်နှ.*ရှိ|overview|စာရင်း|(?:တွေ|များ)\s*(?:ဘာ.*)?ရှိ)|(?:ဘာသာရပ်|ခေါင်းစဉ်|အခန်း).*(?:ဘာတွေ|ဘယ်.*ရှိ|စာရင်း|overview)/u.test(query);
}

type CatalogRow = {
  name: string | null;
  type: QuestionType | null;
  difficulty: Difficulty | null;
  count: number;
};

function readableCatalog(
  userId: string,
  subject?: string,
  profile?: { schoolGrade: SchoolGrade; subjectCombination: 'BIO' | 'ECO' } | null,
) {
  const allowed: CurriculumApplicability[] = profile ? ['COMMON', profile.subjectCombination] : [];
  return Prisma.sql`
    FROM "Question" q
    JOIN "QuestionRevision" r ON q."publishedRevisionId" = r.id
    JOIN "Topic" t ON r."topicId" = t.id
    JOIN "Subject" s ON t."subjectId" = s.id
    WHERE r.status = 'PUBLISHED' AND NOT q."rankedOnly"
      AND ${readableSql(userId, Prisma.sql`q`, Prisma.sql`s.id`)}
      ${profile ? Prisma.sql`AND s."schoolGrade" = ${profile.schoolGrade}::"SchoolGrade" AND s."applicability" IN (${Prisma.join(allowed.map((a) => Prisma.sql`${a}::"CurriculumApplicability"`))})` : Prisma.empty}
      ${subject ? Prisma.sql`AND s.name = ${subject}` : Prisma.empty}
  `;
}

function counts(
  db: Database,
  userId: string,
  subject?: string,
  topic?: string,
  profile?: { schoolGrade: SchoolGrade; subjectCombination: 'BIO' | 'ECO' } | null,
) {
  const name = subject ? Prisma.sql`t.name` : Prisma.sql`s.name`;
  return db.$queryRaw<CatalogRow[]>`
    SELECT ${name} AS name, r.type, r.difficulty, count(*)::int AS count
    ${readableCatalog(userId, subject, profile)}
    ${topic ? Prisma.sql`AND t.name = ${topic}` : Prisma.empty}
    GROUP BY GROUPING SETS ((), (${name}), (r.type), (r.difficulty))
    ORDER BY count DESC, name ASC, r.type, r.difficulty
  `;
}

function matchingNames(normalized: string, names: string[]) {
  const mentions = (part: string) => part.length > 1 && (/\p{Script=Myanmar}/u.test(part)
    ? normalized.includes(part) : (' ' + normalized + ' ').includes(' ' + part + ' '));
  const exact = names.filter((name) => mentions(normalizeSupport(name)));
  if (exact.length) {
    const longest = Math.max(...exact.map((name) => normalizeSupport(name).length));
    return exact.filter((name) => normalizeSupport(name).length === longest);
  }
  return names.filter((name) => name.split(/[·()（）]/u).map(normalizeSupport)
    .some((part) => !/^grade \d+$/u.test(part) && mentions(part)));
}

export async function supportCatalogOverview(db: Database, userId: string, text: string, language: FaqLanguage,
  earlier?: string, allowEverydayFallback = false) {
  const labels = copy[language];
  const user = await db.appUser.findUnique({
    where: { id: userId },
    select: { schoolGrade: true, subjectCombination: true },
  });
  const profile = user?.schoolGrade && user?.subjectCombination
    ? { schoolGrade: user.schoolGrade, subjectCombination: user.subjectCombination }
    : null;
  const all = await counts(db, userId, undefined, undefined, profile);
  const subjects = all.flatMap((row) => row.name && safeSupportCopy(row.name) ? [row.name] : []);
  const normal = normalizeSupport(text);
  const grade = requestedGrade(normal);
  if (grade === 'all') {
    const grades = [...new Set(subjects.map(name => gradeLabel(normalizeSupport(name))).filter(value => value !== undefined))].sort((a, b) => a - b);
    const format = new Intl.NumberFormat(language);
    if (!grades.length) return subjects.length ? labels.gradesUnlabeled : labels.empty;
    return [labels.grades, grades.map(value => language === 'my' ? format.format(value) + ' တန်း' : 'Grade ' + format.format(value)).join(' · '),
      labels.moreSubjects].join('\n');
  }
  if (grade !== undefined) {
    const available = subjects.filter(name => gradeLabel(normalizeSupport(name)) === grade);
    if (!available.length) return labels.gradeUnavailable;
    return [labels.subjects, available.slice(0, 8).join(' · '), labels.moreSubjects].join('\n');
  }
  const current = matchingNames(normal, subjects);
  const matching = current.length || !earlier ? current : matchingNames(normalizeSupport(earlier), subjects);
  const subject = matching.length === 1 ? matching[0] : undefined;
  const named = namedAvailability.test(normal);
  const scoped = named || /\b(?:in|for|about|on)\b|ထဲ|အကြောင်း|ခေါင်းစဉ်/u.test(normal);
  let topicMatch: { subject: string; topic: string } | undefined;
  if (scoped) {
    const topics = (await db.$queryRaw<{ subject: string; topic: string }[]>`
      SELECT DISTINCT s.name AS subject, t.name AS topic ${readableCatalog(userId, subject, profile)}
    `).filter((row) => safeSupportCopy(row.subject) && safeSupportCopy(row.topic) &&
      normalizeSupport(row.subject) !== normalizeSupport(row.topic));
    const names = matchingNames(normal, [...new Set(topics.map((row) => row.topic))]);
    const topicMatches = topics.filter((row) => names.includes(row.topic));
    if (topicMatches.length > 1) return labels.scopeAmbiguous;
    topicMatch = topicMatches[0];
  }
  if (!topicMatch && matching.length > 1) return labels.scopeAmbiguous;
  if (allowEverydayFallback && !subject && !topicMatch &&
    !/\b(?:available|practice|catalog(?:ue)?|question bank|question formats?)\b|လေ့ကျင့်|(?:ဘာသာရပ်|အခန်း).{0,15}(?:ရှိ|စာရင်း)/u.test(normal) &&
    normal.split(' ').length > 4) return undefined;
  if (named && !subject && !topicMatch) return labels.scopeMissing;
  const scopeSubject = topicMatch?.subject ?? subject;
  const rows = scopeSubject ? await counts(db, userId, scopeSubject, topicMatch?.topic, profile) : all;
  const total = rows.find((row) => row.name === null && row.type === null && row.difficulty === null)?.count ?? 0;
  if (!total) return labels.empty;

  const format = new Intl.NumberFormat(language);
  const numeric = (label: string, count: number) => `${label} (${format.format(count)})`;
  const scope = [scopeSubject, topicMatch?.topic].filter(Boolean);
  const sections = [[...scope, labels.overview + ': ' + format.format(total)].join(' · ')];
  const names = rows.flatMap((row) => row.name && safeSupportCopy(row.name) ? [numeric(row.name, row.count)] : []);
  if (names.length && !topicMatch) sections.push(`${scopeSubject ? labels.topics : labels.subjects}: ${names.slice(0, 8).join(' · ')}`);
  sections.push(
    `${labels.types}: ${rows.flatMap((row) => row.type ? [numeric(labels.type[row.type], row.count)] : []).join(' · ')}`,
    `${labels.levels}: ${rows.flatMap((row) => row.difficulty ? [numeric(labels.difficulty[row.difficulty], row.count)] : []).join(' · ')}`,
  );
  if (names.length > 8) sections.push(scopeSubject ? labels.moreTopics : labels.moreSubjects);
  return sections.join('\n');
}
