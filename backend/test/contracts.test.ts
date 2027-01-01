import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { draftInput, questionInput } from '../src/contracts';
import { gradeChoices, gradeOption } from '../src/practice';
import { patchInput, questionQuery } from '../src/workflow-contracts';

const base = {
  topicId: randomUUID(),
  prompt: '  တစ်ဒါဇင်တွင် ဘယ်နှခု ပါသနည်း။  ',
  explanation: 'တစ်ဒါဇင်တွင် ၁၂ ခု ပါသည်။',
  options: [{ text: '၁၀ ခု', isCorrect: false }, { text: '၁၂ ခု', isCorrect: true }],
};

describe('question validation', () => {
  it('accepts and trims a Myanmar Unicode question', () => {
    expect(questionInput.parse(base).prompt).toBe(base.prompt.trim());
    expect(draftInput.parse({ ...base, version: 1 }).version).toBe(1);
  });
  it('rejects zero or multiple correct choices', () => {
    for (const isCorrect of [true, false]) {
      expect(questionInput.safeParse({ ...base, options: base.options.map((option) => ({ ...option, isCorrect })) }).success).toBe(false);
    }
  });
  it('rejects duplicate answers, empty explanations, and extra fields', () => {
    expect(questionInput.safeParse({ ...base, options: [base.options[0], { text: ' ၁၀ ခု ', isCorrect: true }] }).success).toBe(false);
    expect(questionInput.safeParse({ ...base, explanation: '   ' }).success).toBe(false);
    expect(questionInput.safeParse({ ...base, status: 'PUBLISHED' }).success).toBe(false);
  });
  it('validates multiple-choice and canonical true/false choices', () => {
    expect(questionInput.safeParse({ ...base, type: 'MULTIPLE_CHOICE' }).success).toBe(false);
    expect(questionInput.safeParse({
      ...base, type: 'MULTIPLE_CHOICE', options: base.options.map((choice) => ({ ...choice, isCorrect: true })),
    }).success).toBe(true);
    expect(questionInput.safeParse({ ...base, type: 'TRUE_FALSE' }).success).toBe(false);
    expect(questionInput.safeParse({ ...base, type: 'TRUE_FALSE',
      options: [{ text: 'မှန်', isCorrect: true }, { text: 'မှား', isCorrect: false }],
    }).success).toBe(true);
  });
  it('preserves unmentioned fields in partial edits', () => {
    expect(patchInput.parse({ version: 2, prompt: ' ပြင်ဆင်ပြီး ' })).toEqual({ version: 2, prompt: 'ပြင်ဆင်ပြီး' });
  });
});

describe('admin question query filters', () => {
  it('accepts FILL_BLANK type and subsection filter', () => {
    expect(questionQuery.parse({ type: 'FILL_BLANK', subsection: '1.2' })).toEqual({
      type: 'FILL_BLANK',
      subsection: '1.2',
    });
    expect(questionQuery.parse({ type: 'SINGLE_CHOICE' })).toEqual({ type: 'SINGLE_CHOICE' });
  });
  it('rejects overly long subsection filter values', () => {
    expect(questionQuery.safeParse({ subsection: 'x'.repeat(35) }).success).toBe(false);
  });
});

describe('server grading', () => {
  const options = [{ id: 'a', isCorrect: false }, { id: 'b', isCorrect: true }];
  it('grades by the canonical option', () => {
    expect(gradeOption(options, 'a')).toBe(false);
    expect(gradeOption(options, 'b')).toBe(true);
  });
  it('rejects options outside the revision', () => {
    expect(() => gradeOption(options, 'unrelated')).toThrow('does not belong');
  });
  it('grades the full correct set independent of selection order', () => {
    const multi = [...options, { id: 'c', isCorrect: true }];
    expect(gradeChoices(multi, ['c', 'b'], true)).toBe(true);
    expect(gradeChoices(multi, ['b'], true)).toBe(false);
    expect(gradeChoices(multi, ['a', 'b', 'c'], true)).toBe(false);
    expect(() => gradeChoices(multi, ['a', 'b'], false)).toThrow('Choose one option');
  });
});
