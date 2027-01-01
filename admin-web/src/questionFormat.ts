import type { CurriculumSubject, QuestionType } from './api';

export const FILL_BLANK_TAG = 'fill-blank';
export const SUBSECTION_PREFIX = 'subsection:';

export type EffectiveQuestionType = 'SINGLE_CHOICE' | 'FILL_BLANK' | 'TRUE_FALSE' | 'MULTIPLE_CHOICE';

export const EFFECTIVE_TYPE_ORDER: readonly EffectiveQuestionType[] = [
  'SINGLE_CHOICE',
  'FILL_BLANK',
  'TRUE_FALSE',
  'MULTIPLE_CHOICE',
] as const;

export const CURRICULUM_SUBJECT_ORDER: readonly CurriculumSubject[] = [
  'MYANMAR',
  'ENGLISH',
  'MATHEMATICS',
  'PHYSICS',
  'CHEMISTRY',
  'BIOLOGY',
  'ECONOMICS',
] as const;

export const CURRICULUM_SUBJECT_LABELS: Record<CurriculumSubject, { en: string; my: string }> = {
  MYANMAR: { en: 'Myanmar', my: 'မြန်မာစာ' },
  ENGLISH: { en: 'English', my: 'အင်္ဂလိပ်စာ' },
  MATHEMATICS: { en: 'Mathematics', my: 'သင်္ချာ' },
  PHYSICS: { en: 'Physics', my: 'ရူပဗေဒ' },
  CHEMISTRY: { en: 'Chemistry', my: 'ဓာတုဗေဒ' },
  BIOLOGY: { en: 'Biology', my: 'ဇီဝဗေဒ' },
  ECONOMICS: { en: 'Economics', my: 'ဘောဂဗေဒ' },
};

export function effectiveQuestionType(type: QuestionType, tags: string[]): EffectiveQuestionType {
  return type === 'SINGLE_CHOICE' && tags.includes(FILL_BLANK_TAG) ? 'FILL_BLANK' : type;
}

export function extractSubsection(tags: string[]): string {
  for (const tag of tags) {
    if (tag.startsWith(SUBSECTION_PREFIX)) {
      const value = tag.slice(SUBSECTION_PREFIX.length).trim();
      if (value) return value;
    }
  }
  return '';
}

export function userVisibleTags(tags: string[]): string[] {
  return tags.filter((tag) => tag !== FILL_BLANK_TAG && !tag.startsWith(SUBSECTION_PREFIX));
}

export function composeQuestionTags(
  manualTags: string[],
  effectiveType: EffectiveQuestionType,
  subsection: string,
): string[] {
  const candidates: string[] = [];
  if (effectiveType === 'FILL_BLANK') candidates.push(FILL_BLANK_TAG);
  const trimmedSub = subsection.trim();
  if (trimmedSub) candidates.push(SUBSECTION_PREFIX + trimmedSub);
  for (const raw of manualTags) {
    const tag = raw.trim();
    if (!tag || tag === FILL_BLANK_TAG || tag.startsWith(SUBSECTION_PREFIX)) continue;
    candidates.push(tag);
  }
  const seen = new Set<string>();
  const result: string[] = [];
  for (const tag of candidates) {
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(tag);
  }
  return result;
}

export function wrongChoiceForBlank(answer: string): string {
  return answer.trim().toLowerCase() === '—' ? 'Incorrect answer' : '—';
}

export function sortNatural(values: string[]): string[] {
  return [...values].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
}

export function isEnglishSubject(
  subject?: { curriculumSubject?: CurriculumSubject | null; name?: string | null } | null,
): boolean {
  if (!subject) return false;
  return subject.curriculumSubject === 'ENGLISH' || /\benglish\b/i.test(subject.name ?? '');
}
