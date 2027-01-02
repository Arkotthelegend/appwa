import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import {
  buildDryRunManifest,
  classifySourceFile,
  loadGrammarTopicSets,
  PINNED_SOURCE_COMMIT,
} from '../src/question-bank-migration';

const LOCAL_SOURCE_DIR = 'C:\\Users\\stephen\\Documents\\ChatGPT\\New project\\reference';

function hasPinnedLocalClone(): boolean {
  if (!existsSync(LOCAL_SOURCE_DIR)) return false;
  const run = spawnSync('git', ['-C', LOCAL_SOURCE_DIR, 'rev-parse', 'HEAD'], { encoding: 'utf8' });
  return run.status === 0 && run.stdout.trim() === PINNED_SOURCE_COMMIT;
}

describe('question-bank migration CLI', () => {
  it.each([
    ['--dry-run --inspect-db --apply --publish', 'Dry runs cannot be combined'],
    ['--dry-run --inspect-db --reset --confirm-reset --apply --publish', 'Dry runs cannot be combined'],
    ['--reset --confirm-reset', 'Reset requires --apply and --publish'],
    ['--only-fill-blank --reset --confirm-reset --apply --publish', '--only-fill-blank cannot be combined with --reset'],
  ])('rejects unsafe flags before reading the source or connecting (%s)', (flags, message) => {
    const run = spawnSync(process.execPath, [
      '--import', 'tsx', 'prisma/migrate-question-bank.ts', '--source', 'missing-checkout', ...flags.split(' '),
    ], { encoding: 'utf8' });
    expect(run.status).toBe(1);
    expect(run.stderr).toContain(message);
  }, 15_000);
});

describe('question-bank migration classifier', () => {
  const grammar = {
    currentGrammarIds: new Set(['past_simple', 'active_passive_voice']),
    oldGrammarIds: new Set(['din', 'passive']),
  };

  it('excludes MIIT, current/old English grammar, ခက်ဆစ်/ခက်စစ်, အလင်္ကာ, and mislabelled glossary files', () => {
    expect(classifySourceFile('quizzes/miit_en_mcq.json', [{ type: 'mcq', q: 'q', a: ['A', 'B'], c: 0 }], grammar)).toMatchObject({
      status: 'excluded', reason: 'miit',
    });
    expect(classifySourceFile('quizzes/past_simple.json', [{ q: 'a', a: 'b' }], grammar)).toMatchObject({
      status: 'excluded', reason: 'en_grammar_current',
    });
    expect(classifySourceFile('quizzes/old_din.json', [{ q: 'a', a: 'b' }], grammar)).toMatchObject({
      status: 'excluded', reason: 'en_grammar_old',
    });
    expect(classifySourceFile('quizzes/G11/G11_mm_ကဗျာ_ခက်ဆစ်.json', [{ q: 'a', a: 'b' }], grammar)).toMatchObject({
      status: 'excluded', reason: 'mm_khetsit',
    });
    expect(classifySourceFile('quizzes/G11/G11_mm_ကဗျာ_ခက်စစ်.json', [{ q: 'a', a: 'b' }], grammar)).toMatchObject({
      status: 'excluded', reason: 'mm_khetsit',
    });
    expect(classifySourceFile('quizzes/mm_ဥပမာအလင်္ကာ.json', [{ q: 'a', a: 'b' }], grammar)).toMatchObject({
      status: 'excluded', reason: 'mm_alinkar',
    });
    expect(
      classifySourceFile(
        'quizzes/G11/mm_ကဗျာ_မပန်ရလည်းမပန်ချင်_မှား_မှန်.json',
        [{ q: 'ခဲတင်ထွေယူ', a: 'အလွန်ခဲယဉ်းသည်' }],
        grammar,
      ),
    ).toMatchObject({ status: 'excluded', reason: 'mislabelled_mm_khetsit' });
  });

  it('handles grade prefixes, past questions, and known filename typos', () => {
    expect(classifySourceFile('quizzes/G10/G10_chem_Chaapter_MCQ.json', [{ type: 'mcq', q: 'q', a: ['A', 'B'], c: 0 }], grammar)).toMatchObject({
      status: 'quiz', gradeKey: 'G10', subject: 'CHEMISTRY', topicName: 'Chapter 2', chapterNumber: 2,
    });
    expect(classifySourceFile('quizzes/math_Chatper_7_1_Mark.json', [{ type: 'mcq', q: 'q', a: ['A', 'B'], c: 0 }], grammar)).toMatchObject({
      status: 'quiz', gradeKey: 'G12', subject: 'MATHEMATICS', topicName: 'Chapter 7', chapterNumber: 7,
    });
    expect(classifySourceFile('quizzes/old_phy_Chapter_3_MCQ.json', [{ type: 'mcq', q: 'q', a: ['A', 'B'], c: 0 }], grammar)).toMatchObject({
      status: 'quiz', gradeKey: 'G12_OLD', grade: 'G12', isOld: true, subject: 'PHYSICS',
      topicName: 'Past Questions — Chapter 3', chapterNumber: null,
    });
    expect(classifySourceFile('quizzes/G10/G10_bio_Chapter_1_1.1_MCQ_json', [{ type: 'mcq', q: 'q', a: ['A', 'B'], c: 0 }], grammar)).toMatchObject({
      status: 'quiz', gradeKey: 'G10', subject: 'BIOLOGY', topicName: 'Chapter 1', subsection: '1.1', isWhole: false,
    });
    expect(classifySourceFile('quizzes/G11/G11_eng_Unit_7_Initial.jason', [{ type: 'blank', q: 'q', a: 'ans' }], grammar)).toMatchObject({
      status: 'quiz', gradeKey: 'G11', subject: 'ENGLISH', topicName: 'Unit 7', chapterNumber: 7,
    });
  });

  it('separates study material and en_qa from quiz questions', () => {
    expect(classifySourceFile('quizzes/chem_charter_6 _definition.json', [{ title: 'T', content: 'C' }], grammar)).toMatchObject({
      status: 'study_material', grade: 'G12', subject: 'CHEMISTRY', kind: 'definition',
    });
    expect(classifySourceFile('quizzes/G10/G11_chem_Chapter_1_Key_Terms.json', [{ title: 'T', content: 'C' }], grammar)).toMatchObject({
      status: 'study_material', grade: 'G10', subject: 'CHEMISTRY', kind: 'key_terms',
    });
    expect(classifySourceFile('quizzes/en_qa.json', [{ title: 'Unit 1', items: [{ q: 'Q', a: 'A' }] }], grammar)).toMatchObject({
      status: 'en_qa', grade: 'G12', subject: 'ENGLISH',
    });
  });

  it.skipIf(!hasPinnedLocalClone())('produces an exact, deterministic dry-run manifest against the pinned local clone', () => {
    const sets = loadGrammarTopicSets(LOCAL_SOURCE_DIR);
    expect(sets.currentGrammarIds.size).toBe(55);
    expect(sets.oldGrammarIds.size).toBe(31);

    const manifest = buildDryRunManifest(LOCAL_SOURCE_DIR);
    expect(manifest.sourceCommit).toBe(PINNED_SOURCE_COMMIT);
    expect(manifest.pinnedCommitMatches).toBe(true);
    expect(manifest.totals).toMatchObject({
      mcqTfSourceRows: 48010,
      mcqTfValidRows: 47941,
      mcqTfInvalidRows: 69,
      mcqTfEligibleUnique: 30039,
      mcqTfDuplicatesCollapsed: 17864,
      mcqTfConflictGroups: 14,
      mcqTfConflictRows: 38,
      fillBlankSourceRows: 24252,
      fillBlankValidRows: 24113,
      fillBlankInvalidRows: 139,
      fillBlankEligibleUnique: 14553,
      fillBlankDuplicatesCollapsed: 9529,
      fillBlankConflictGroups: 13,
      fillBlankConflictRows: 31,
      totalEligibleUnique: 44592,
      unsupportedMathShowRows: 6570,
      unsupportedEnQaRows: 154,
    });
    expect(
      manifest.totals.mcqTfEligibleUnique +
        manifest.totals.mcqTfDuplicatesCollapsed +
        manifest.totals.mcqTfConflictRows +
        manifest.totals.mcqTfInvalidRows,
    ).toBe(manifest.totals.mcqTfSourceRows);
    expect(
      manifest.totals.fillBlankEligibleUnique +
        manifest.totals.fillBlankDuplicatesCollapsed +
        manifest.totals.fillBlankConflictRows +
        manifest.totals.fillBlankInvalidRows,
    ).toBe(manifest.totals.fillBlankSourceRows);
    expect(manifest.eligibleQuestions.filter((q) => q.input.tags.includes('fill-blank'))).toHaveLength(14553);
    expect(manifest.eligibleQuestions.every((q) => q.input.explanation === '')).toBe(true);
    expect(manifest.eligibleQuestions.every((q) => !/\\\(/.test(q.input.prompt))).toBe(true);
    expect(manifest.eligibleQuestions.every((q) => q.input.options.every((o) => !/\\\(/.test(o.text)))).toBe(true);
  }, 30_000);
});
