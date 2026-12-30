import { createHash } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Environment } from '../src/config';
import { discoverImport } from '../src/github-import-contracts';
import { classifyItems, convertItems, FILL_BLANK_TAG, promptKey, wrongChoiceForBlank } from '../src/github-import-content';
import { describeSource, GitHubQuestionSource } from '../src/github-question-source';

const repository = 'https://github.com/client/source';
const commit = '1'.repeat(40);
const tree = '2'.repeat(40);
const path = 'quizzes/G11/G11_chem_Chapter_3_3.1_MCQ.json';
const source = new GitHubQuestionSource({ GITHUB_IMPORT_TOKEN: 'server-fixture' } as Environment);
const convert = (records: unknown[], kind: 'mcq' | 'true_false' | 'fill_blank' = 'mcq') =>
  convertItems(path, repository + '/blob/' + commit + '/' + path, kind, records);

afterEach(() => vi.restoreAllMocks());

describe('GitHub question source', () => {
  it('accepts a repository root and recognizes numeric chapters and inferred grades', () => {
    expect(discoverImport.parse({ repository: 'https://github.com/Client/Source/' }).repository).toBe(repository);
    for (const url of ['http://github.com/client/source', 'https://other.example/client/source', repository + '/tree/main',
      repository + '?ref=other', 'https://github.com/client/..', 'https://user@github.com/client/source']) {
      expect(discoverImport.safeParse({ repository: url }).success).toBe(false);
    }
    expect(describeSource(path)).toEqual({
      kind: 'mcq', inferredGrade: false, mapping: { grade: '11', subject: 'Chemistry', chapter: '3', subsection: '3.1' },
    });
    expect(describeSource('quizzes/chem_Chapter_3_definition.json')).toMatchObject({ kind: 'definition', inferredGrade: true, mapping: { grade: '12' } });
    expect(describeSource('quizzes/G10/G11_chem_Chapter_3_MCQ.json').mapping).toBeNull();
    expect(describeSource('quizzes/G10/G10_chme_Chapter_3_MCQ.json')).toMatchObject({ mapping: null, kind: 'mcq' });
    expect(describeSource('quizzes/G10/G10_chme_Chapter_1_1.5_Blank.json')).toMatchObject({ mapping: null, kind: 'fill_blank' });
    expect(describeSource('quizzes/G11/G11_eng_Unit_7_Initial.json')).toMatchObject({ mapping: null, kind: 'fill_blank' });
    expect(describeSource('quizzes/en_unit10_initial_letter.json')).toMatchObject({ mapping: null, kind: 'fill_blank' });
    expect(describeSource('notes/grammar_active_passive_voice.json')).toMatchObject({ mapping: null, kind: 'notes' });
  });

  it('rejects truncated listings, missing repositories and GitHub rate limits', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch');
    fetch.mockResolvedValueOnce(Response.json({ private: false, default_branch: 'main' }))
      .mockResolvedValueOnce(Response.json({ sha: commit, commit: { tree: { sha: tree } } }))
      .mockResolvedValueOnce(Response.json({ truncated: true, tree: [] }));
    await expect(source.discover(repository)).rejects.toThrow('truncated');
    fetch.mockResolvedValueOnce(new Response(null, { status: 404 }));
    await expect(source.discover(repository)).rejects.toThrow('could not find');
    fetch.mockResolvedValueOnce(new Response(null, { status: 429 }));
    await expect(source.discover(repository)).rejects.toThrow('rate limiting');
    fetch.mockResolvedValueOnce(Response.json({ private: true, default_branch: 'main' }));
    await expect(source.discover(repository)).rejects.toThrow('public GitHub repository');
    expect(fetch.mock.calls[0]?.[1]).toMatchObject({ redirect: 'error', headers: { Authorization: 'Bearer server-fixture' } });
  });

  it('verifies raw bytes, bounds stream size and keeps credentials on the API origin', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch');
    const bytes = Buffer.from('[{"q":"မြန်မာ"}]');
    const blob = createHash('sha1').update('blob ' + bytes.length + '\0').update(bytes).digest('hex');
    fetch.mockResolvedValueOnce(new Response(bytes));
    await expect(source.download(repository, commit, { path, sha: blob })).resolves.toEqual([{ q: 'မြန်မာ' }]);
    expect(fetch).toHaveBeenCalledWith('https://raw.githubusercontent.com/client/source/' + commit + '/' + path,
      expect.objectContaining({ redirect: 'error', headers: { 'User-Agent': 'Reed-Question-Import' } }));
    fetch.mockResolvedValueOnce(new Response(bytes));
    await expect(source.download(repository, commit, { path, sha: tree })).rejects.toThrow('does not match');
    fetch.mockResolvedValueOnce(new Response(new Uint8Array(512 * 1024 + 1)));
    await expect(source.download(repository, commit, { path, sha: blob })).rejects.toThrow('size limit');
    fetch.mockRejectedValueOnce(new DOMException('Timed out', 'TimeoutError'));
    await expect(source.download(repository, commit, { path, sha: blob })).rejects.toThrow('request limits');
  });
});

describe('legacy item conversion', () => {
  it('preserves choice order, Unicode and math, omits source explanations, and diagnoses malformed records', () => {
    const longMyanmarUrl = repository + '/blob/' + commit + '/quizzes/G10/' + encodeURIComponent('G10_mm_စကားပြေ_ဗိုလ်ချုပ်အောင်ဆန်း၏ကျောင်းသားဘဝနှင့်ပညာရေးအမြင်_အမှန်ရွေး.json');
    expect(longMyanmarUrl.length).toBeGreaterThan(500);
    const result = convertItems(path, longMyanmarUrl, 'mcq', [
      { q: 'မြန်မာ \\( x^2 \\)', a: ['ဖြေ', '$y$'], c: 0, e: 'Source explanation to omit' },
      { q: 'No key', a: ['A', 'B'] }, { q: 'Wrong key', a: ['A', 'B'], c: 2 },
      { q: 'String index', a: ['A', 'B'], c: '0' }, { q: 'Repeated choice', a: ['A', ' a '], c: 0 },
    ]);
    expect(result.candidates).toMatchObject([{ number: 1, input: { prompt: 'မြန်မာ $x^2$', explanation: '',
      difficulty: 'MEDIUM', options: [{ text: 'ဖြေ', isCorrect: true }, { text: '$y$', isCorrect: false }],
      references: [longMyanmarUrl] } }]);
    expect(result.issues.map(({ number, path: file, reason }) => [number, file, reason])).toEqual([
      [2, path, expect.stringContaining('zero-based')], [3, path, expect.stringContaining('zero-based')],
      [4, path, expect.stringContaining('zero-based')], [5, path, expect.stringContaining('distinct')],
    ]);
    expect(classifyItems(result.candidates, [], result.issues).issues.some(({ category }) => category === 'missingExplanation')).toBe(false);
  });

  it('accepts only the recognized true/false key representations', () => {
    const values = [true, false, 'true', 'false', 'False', 1, null, undefined];
    const result = convert(values.map((c, index) => ({ q: 'Statement ' + index, c })), 'true_false');
    expect(result.candidates.map(({ input }) => input.options)).toEqual([true, false, true, false].map((value) => [
      { text: 'မှန်', isCorrect: value }, { text: 'မှား', isCorrect: !value },
    ]));
    expect(result.issues.map(({ number }) => number)).toEqual([5, 6, 7, 8]);
  });

  it('blocks conflicting source rows and matches by question type and correct answer text', () => {
    const { candidates } = convert([
      { q: 'One prompt', a: ['A', 'B'], c: 0 }, { q: 'One  prompt', a: ['B', 'A'], c: 1 },
      { q: 'Two prompts', a: ['A', 'B'], c: 0 }, { q: 'Two prompts', a: ['A', 'B'], c: 1 },
    ]);
    const result = classifyItems(candidates, [{ questionId: 'other', prompt: 'One prompt', type: 'TRUE_FALSE', options: [] }], []);
    expect(result.eligible.map(({ number }) => number)).toEqual([1]);
    expect(result.issues.map(({ number, category }) => [number, category])).toEqual([
      [2, 'alreadyPresent'], [3, 'conflict'], [4, 'conflict'],
    ]);
  });

  it('converts fill-in-the-blank and initial-letter items, separates keys from MCQs, and enforces MCQ-only ranked imports', () => {
    const result = convert([
      { type: 'blank', q: 'The value is \\(x\\).', c: ' \\(2x\\) ', e: 'Omit me' },
      { type: 'blank', q: 'It is c_____ to check.', a: 'crucial', e: 'Initial letter' },
      { type: 'blank', q: 'Dash answer ____.', c: '—' },
      { type: 'blank', q: 'Missing answer ____.' },
      { type: 'blank', q: 'Bad control \\u0007', c: 'ok\u0007' },
      { type: 'mcq', q: 'Wrong record type', c: 'ok' },
    ], 'fill_blank');

    expect(result.candidates).toHaveLength(3);
    expect(result.candidates[0]!.input).toMatchObject({
      type: 'SINGLE_CHOICE',
      tags: [FILL_BLANK_TAG],
      prompt: 'The value is $x$.',
      explanation: '',
      options: [{ text: '$2x$', isCorrect: true }, { text: '—', isCorrect: false }],
    });
    expect(result.candidates[1]!.input).toMatchObject({
      type: 'SINGLE_CHOICE',
      tags: [FILL_BLANK_TAG],
      options: [{ text: 'crucial', isCorrect: true }, { text: '—', isCorrect: false }],
    });
    expect(result.candidates[2]!.input.options).toEqual([
      { text: '—', isCorrect: true },
      { text: wrongChoiceForBlank('—'), isCorrect: false },
    ]);
    expect(result.issues.map(({ number, category }) => [number, category])).toEqual([
      [4, 'invalid'], [5, 'invalid'], [6, 'invalid'],
    ]);

    const samePromptMcq = {
      questionId: 'mcq-1',
      prompt: 'It is c_____ to check.',
      type: 'SINGLE_CHOICE' as const,
      tags: [],
      options: [{ text: 'crucial', isCorrect: true }, { text: 'other', isCorrect: false }],
    };
    expect(promptKey(samePromptMcq)).not.toBe(promptKey(result.candidates[1]!.input));
    const classified = classifyItems([result.candidates[1]!], [samePromptMcq], []);
    expect(classified.eligible).toHaveLength(1);
    expect(classified.issues).toEqual([]);

    const rankedTf = convertItems(path, repository + '/blob/' + commit + '/' + path, 'true_false', [{ q: 'T/F', c: true }], { rankedOnly: true });
    const rankedBlank = convertItems(path, repository + '/blob/' + commit + '/' + path, 'fill_blank', [{ type: 'blank', q: 'B', c: 'ans' }], { rankedOnly: true });
    expect(rankedTf.candidates).toHaveLength(0);
    expect(rankedTf.issues).toMatchObject([{ category: 'deferred', reason: expect.stringContaining('MCQ') }]);
    expect(rankedBlank.candidates).toHaveLength(0);
    expect(rankedBlank.issues).toMatchObject([{ category: 'deferred', reason: expect.stringContaining('MCQ') }]);
  });
});
