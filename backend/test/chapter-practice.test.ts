import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { PrismaClient, type QuestionType } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { blankChoice } from '../src/practice';
import { blankAnswerNormalize } from '../src/github-import-content';
import { countQuery, startInput, subjectPatchInput } from '../src/contracts';
import { available, chooseRevisions, practiceOptions, topics } from '../src/learning-catalog';

describe('chapter practice', () => {
  it('groups distinct subsections per format and sorts numbers naturally', () => {
    expect(practiceOptions([
      { type: 'SINGLE_CHOICE', tags: ['subsection:1.10', 'subsection:1.2'] },
      { type: 'SINGLE_CHOICE', tags: ['subsection:1.2', 'other'] },
      { type: 'TRUE_FALSE', tags: ['subsection:ကဗျာ'] },
      { type: 'MULTIPLE_CHOICE', tags: [] },
    ])).toEqual([
      { type: 'SINGLE_CHOICE', subsections: ['1.2', '1.10'] },
      { type: 'TRUE_FALSE', subsections: ['ကဗျာ'] },
      { type: 'MULTIPLE_CHOICE', subsections: [] },
    ]);
  });

  it('validates selection on count and start and retains older clients', () => {
    const ids = { subjectId: randomUUID(), requestId: randomUUID() };
    expect(startInput.parse(ids)).toEqual(ids);
    expect(startInput.parse({ ...ids, quizType: 'FILL_BLANK' }).quizType).toBe('FILL_BLANK');
    expect(countQuery.parse({ subjectId: ids.subjectId, quizType: 'FILL_BLANK' }).quizType).toBe('FILL_BLANK');
    for (const fields of [{ quizType: 'ESSAY' }, { bank: 'ANY' }, { subsection: ' ' }]) {
      expect(startInput.safeParse({ ...ids, ...fields }).success).toBe(false);
      expect(countQuery.safeParse({ subjectId: ids.subjectId, ...fields }).success).toBe(false);
    }
  });

  it('keeps typed blanks separate and grades the complete word', () => {
    expect(practiceOptions([{ type: 'SINGLE_CHOICE', tags: ['fill-blank', 'subsection:A'] }]))
      .toEqual([{ type: 'FILL_BLANK', subsections: ['A'] }]);
    const options = [{ id: 'yes', text: 'Blue sky', isCorrect: true }, { id: 'no', text: 'Green', isCorrect: false }];
    expect(blankChoice(options, '  BLUE  sky! ')).toBe('yes');
    expect(blankChoice(options, 'sky')).toBe('no');
    expect(blankAnswerNormalize('  BLUE  sky! ')).toBe(blankAnswerNormalize('blue sky'));
    expect(subjectPatchInput.parse({ sortOrder: 0 })).toEqual({ sortOrder: 0 });
    expect(subjectPatchInput.safeParse({ sortOrder: -1 }).success).toBe(false);
  });

  it.skipIf(process.env.RUN_DB_TESTS !== '1')('keeps chapter options, counts and session selection aligned', async () => {
    const db = new PrismaClient();
    const rollback = new Error('rollback test');
    try {
      await db.$transaction(async (tx) => {
        const user = randomUUID();
        const slot = { schoolGrade: 'G12', curriculumSubject: 'PHYSICS' } as const;
        const { id: subjectId } = await tx.subject.findFirst({ where: slot })
          ?? await tx.subject.create({ data: { name: randomUUID(), ...slot, applicability: 'COMMON' } });
        const chapter = (chapterNumber: number) => tx.topic.create({ data: { subjectId, name: randomUUID(), chapterNumber } });
        const { id } = await chapter(1);
        const locked = await chapter(2);
        const add = async (type: QuestionType, tags: string[], topicId = id, rankedOnly = false) => {
          const q = await tx.question.create({ data: { topicId, rankedOnly } });
          const rev = await tx.questionRevision.create({ data: { topicId, questionId: q.id, type, tags,
            number: 1, prompt: randomUUID(), explanation: '', status: 'PUBLISHED', approvedAt: new Date(), publishedAt: new Date() } });
          await tx.question.update({ where: { id: q.id }, data: { publishedRevisionId: rev.id } });
          return rev.id;
        };
        const a = await add('SINGLE_CHOICE', ['subsection:1.1']);
        const b = await add('SINGLE_CHOICE', []);
        const blank = await add('SINGLE_CHOICE', ['fill-blank']);
        const c = await add('TRUE_FALSE', ['subsection:1.2']);
        const past = await add('TRUE_FALSE', ['past-question']);
        await add('TRUE_FALSE', ['subsection:2.1'], locked.id);
        await add('SINGLE_CHOICE', ['subsection:1.3'], id, true);
        const current = await topics(tx, user, subjectId, undefined, 'CURRENT');
        expect(current.find(topic => topic.id === id)).toMatchObject({ locked: false, practiceOptions: expect.arrayContaining([
          { type: 'SINGLE_CHOICE', subsections: ['1.1'] }, { type: 'TRUE_FALSE', subsections: ['1.2'] },
        ]) });
        expect(current.find(topic => topic.id === locked.id)).toMatchObject({ locked: true, practiceOptions: [] });
        expect((await topics(tx, user, subjectId, undefined, 'PAST')).filter(topic => topic.id === id || topic.id === locked.id)).toMatchObject([
          { id, practiceOptions: [{ type: 'TRUE_FALSE', subsections: [] }] },
        ]);
        for (const [query, expected] of [
          [{}, [a, b, c, past, blank]],
          [{ bank: 'CURRENT', quizType: 'FILL_BLANK' }, [blank]],
          [{ bank: 'CURRENT', quizType: 'SINGLE_CHOICE' }, [a, b]],
          [{ bank: 'CURRENT', quizType: 'SINGLE_CHOICE', subsection: '1.1' }, [a]],
          [{ bank: 'CURRENT', quizType: 'TRUE_FALSE' }, [c]],
          [{ bank: 'PAST', quizType: 'TRUE_FALSE' }, [past]],
        ] as const) {
          const filters = { subjectId, topicIds: [id], ...query };
          expect(await available(tx, user, filters)).toBe(expected.length);
          expect((await chooseRevisions(tx, user, filters, 50)).map(r => r.id).sort()).toEqual([...expected].sort());
        }
        for (const [curriculumSubject, chapterNumber] of [['MATHEMATICS', 2], ['ECONOMICS', 6]] as const) {
          const s = await tx.subject.findFirst({ where: { schoolGrade: 'G12', curriculumSubject } })
            ?? await tx.subject.create({ data: { schoolGrade: 'G12', curriculumSubject, name: randomUUID() } });
          const topic = await tx.topic.create({ data: { subjectId: s.id, name: randomUUID(), chapterNumber } });
          await add('SINGLE_CHOICE', [], topic.id);
          await add('SINGLE_CHOICE', ['past-question'], topic.id);
          expect((await topics(tx, user, s.id, undefined, 'CURRENT')).some(row => row.id === topic.id)).toBe(false);
          expect((await topics(tx, user, s.id, undefined, 'PAST')).some(row => row.id === topic.id)).toBe(true);
        }
        throw rollback;
      }, { timeout: 15000 });
    } catch (e) {
      if (e !== rollback) throw e;
    } finally {
      await db.$disconnect();
    }
  }, 20000);
});
