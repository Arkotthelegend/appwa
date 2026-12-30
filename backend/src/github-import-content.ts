import type { QuestionType } from '@prisma/client';
import type { SourceKind } from './github-import-contracts';
import { questionInput, trueFalse, type QuestionInput } from './workflow-contracts';

export const FILL_BLANK_TAG = 'fill-blank';
const previewTopic = '00000000-0000-4000-8000-000000000000';
const deferredKinds = new Set<SourceKind>(['grammar', 'formula', 'definition', 'notes', 'other']);
export type Position = { path: string; number: number };
export type ImportIssue = Position & {
  category: 'invalid' | 'deferred' | 'missingExplanation' | 'alreadyPresent' | 'conflict';
  reason: string;
  questionId?: string;
};
export type Candidate = Position & { input: QuestionInput };
export type SourceFileReport = { path: string; url: string; kind: SourceKind; blobSha: string; count: number | null; error?: string };
type Choice = { text: string; isCorrect: boolean };
type MatchContent = { prompt: string; type: QuestionType; tags?: string[]; options: Choice[] };
export type ExistingQuestion = MatchContent & { questionId: string };
export type Counts = {
  source: number; eligible: number; created: number; alreadyPresent: number; invalid: number;
  conflict: number; deferred: number; missingExplanation: number; fileErrors: number;
};

export function blankAnswerNormalize(text: string): string {
  return text.normalize().trim().toLowerCase().replace(/\s+/gu, ' ').replace(/[.!?]+$/u, '').trim();
}

export function wrongChoiceForBlank(answer: string): string {
  return answer.trim().toLowerCase() === '—' ? 'Incorrect answer' : '—';
}

export function effectiveType({ type, tags }: { type: QuestionType; tags?: string[] }): QuestionType | 'FILL_BLANK' {
  return type === 'SINGLE_CHOICE' && tags?.includes(FILL_BLANK_TAG) ? 'FILL_BLANK' : type;
}

export function convertItems(path: string, url: string, kind: SourceKind, items: unknown[], options?: { rankedOnly?: boolean }) {
  const candidates: Candidate[] = [];
  const issues: ImportIssue[] = [];
  for (const [index, record] of items.entries()) {
    const position = { path, number: index + 1 };
    if (options?.rankedOnly && kind !== 'mcq') {
      issues.push({ ...position, category: 'deferred', reason: 'Competitions only accept multiple-choice (MCQ) questions' });
      continue;
    }
    if (deferredKinds.has(kind)) {
      issues.push({ ...position, category: 'deferred', reason: 'This source format is deferred for a future import' });
      continue;
    }
    const result = convertItem(record, kind, url);
    if ('error' in result) issues.push({ ...position, category: 'invalid', reason: result.error });
    else candidates.push({ ...position, input: result.input });
  }
  return { candidates, issues };
}

/** Normalizes \(...\) and \[...\] math delimiters to $...$ and $$...$$ for Markdown/KaTeX rendering. */
export function normalizeMathDelimiters(text: string): string {
  return text
    .replace(/\\\[([\s\S]*?)\\\]/g, (_, inner: string) => `$$${inner.trim()}$$`)
    .replace(/\\\(([\s\S]*?)\\\)/g, (_, inner: string) => `$${inner.trim()}$`);
}

export function convertItem(record: unknown, kind: SourceKind, url?: string): { input: QuestionInput } | { error: string } {
  if (!record || typeof record !== 'object' || Array.isArray(record)) return { error: 'Expected a question record' };
  const { q, a, c, type } = record as Record<string, unknown>;
  const expectedType = kind === 'mcq' ? 'mcq' : kind === 'fill_blank' ? 'blank' : 'tf';
  if (type !== undefined && type !== expectedType) {
    return { error: 'The record type does not match the selected file type' };
  }
  const prompt = typeof q === 'string' ? normalizeMathDelimiters(q) : q;
  let options: { text: unknown; isCorrect: boolean }[];
  let tags: string[] = [];
  if (kind === 'mcq') {
    if (!Array.isArray(a)) return { error: 'Expected an array of answer choices in a' };
    if (typeof c !== 'number' || !Number.isInteger(c) || c < 0 || c >= a.length) {
      return { error: 'Expected a valid zero-based correct option index in c' };
    }
    options = a.map((text, index) => ({
      text: typeof text === 'string' ? normalizeMathDelimiters(text) : text,
      isCorrect: index === c,
    }));
  } else if (kind === 'fill_blank') {
    const rawAnswer = typeof c === 'string' && c.trim().length > 0
      ? c
      : c === undefined && typeof a === 'string' && a.trim().length > 0
        ? a
        : null;
    if (rawAnswer === null) {
      return { error: 'Expected a non-empty answer string in c or a' };
    }
    const answer = normalizeMathDelimiters(rawAnswer);
    options = [
      { text: answer, isCorrect: true },
      { text: wrongChoiceForBlank(answer), isCorrect: false },
    ];
    tags = [FILL_BLANK_TAG];
  } else {
    if (![true, false, 'true', 'false'].includes(c as boolean | string)) {
      return { error: 'Expected true or false in c, as a boolean or lower-case string' };
    }
    const correct = c === true || c === 'true';
    options = trueFalse.map((text, index) => ({ text, isCorrect: (index === 0) === correct }));
  }
  const result = questionInput.safeParse({
    topicId: previewTopic, type: kind === 'true_false' ? 'TRUE_FALSE' : 'SINGLE_CHOICE',
    prompt, explanation: '', tags,
    options, references: url ? [url] : [], changeSummary: url ? 'Imported from GitHub' : 'Imported from JSON',
  });
  if (result.success) return { input: result.data };
  return { error: result.error.issues.map(({ path, message }) => path.join('.') + ' — ' + message).join('; ') };
}

const canonical = (text: string) => text.normalize().replace(/\s+/gu, ' ').trim();
export const promptKey = ({ type, tags, prompt }: Pick<MatchContent, 'type' | 'tags' | 'prompt'>) =>
  JSON.stringify([effectiveType({ type, tags }), canonical(prompt)]);
const answerKey = (item: MatchContent) => JSON.stringify(
  item.options
    .filter(({ isCorrect }) => isCorrect)
    .map(({ text }) => effectiveType(item) === 'FILL_BLANK' ? blankAnswerNormalize(text) : canonical(text))
    .sort(),
);

export function classifyItems(candidates: Candidate[], existing: ExistingQuestion[], initialIssues: ImportIssue[]) {
  const byPrompt = new Map<string, Candidate[]>();
  const existingByPrompt = new Map<string, ExistingQuestion[]>();
  for (const item of candidates) {
    const key = promptKey(item.input);
    const group = byPrompt.get(key) ?? [];
    group.push(item);
    byPrompt.set(key, group);
  }
  for (const item of existing) {
    const key = promptKey(item);
    if (!byPrompt.has(key)) continue;
    const group = existingByPrompt.get(key) ?? [];
    group.push(item);
    existingByPrompt.set(key, group);
  }

  const eligible: Candidate[] = [];
  const issues = [...initialIssues];
  for (const [key, group] of byPrompt) {
    const known = existingByPrompt.get(key) ?? [];
    const sourceConflict = new Set(group.map(({ input }) => answerKey(input))).size > 1;
    for (const [index, item] of group.entries()) {
      const { path, number, input } = item;
      const changed = known.find((other) => answerKey(other) !== answerKey(input));
      if (changed || sourceConflict) {
        issues.push({ path, number, category: 'conflict', questionId: changed?.questionId,
          reason: changed ? 'A question in this destination chapter family has the same prompt and a different answer. Open a revision to correct it.'
            : 'The selected files contain this prompt with different answers' });
      } else if (known.length || index > 0) {
        issues.push({ path, number, category: 'alreadyPresent', questionId: known[0]?.questionId,
          reason: known.length ? 'A matching question already exists in this destination chapter family'
            : 'A matching item appears earlier in this source selection' });
      } else {
        eligible.push(item);
      }
    }
  }
  return { eligible, issues };
}

export function importCounts(files: SourceFileReport[], issues: ImportIssue[], eligible: number, created = 0): Counts {
  const counts: Counts = {
    source: files.reduce((sum, file) => sum + (file.count ?? 0), 0),
    fileErrors: files.filter((file) => file.error).length,
    invalid: 0, alreadyPresent: 0, conflict: 0, deferred: 0, missingExplanation: 0, eligible, created,
  };
  for (const { category } of issues) counts[category]++;
  return counts;
}
