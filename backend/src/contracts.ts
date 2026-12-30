import { CurriculumSubject, SchoolGrade } from '@prisma/client';
import { BadRequestException } from '@nestjs/common';
import { ApiBody, type ApiBodyOptions } from '@nestjs/swagger';
import { z } from 'zod';
export { id, questionInput, draftInput, transitionInput, answerInput, type QuestionInput } from './workflow-contracts';
import { id, contentText } from './workflow-contracts';

export const nameInput = z.strictObject({ name: contentText(120) });
export const topicInput = nameInput.extend({ chapterNumber: z.number().int().min(1).max(999).nullable().optional() });
export const subjectInput = z.strictObject({
  sortOrder: z.number().int().min(0).max(9999).optional(),
  name: contentText(120),
  schoolGrade: z.enum(SchoolGrade).nullable().optional(),
  curriculumSubject: z.enum(CurriculumSubject).nullable().optional(),
}).refine(
  ({ schoolGrade, curriculumSubject }) =>
    (schoolGrade === undefined && curriculumSubject === undefined) ||
    (schoolGrade === null && curriculumSubject === null) ||
    (schoolGrade != null && curriculumSubject != null),
  'Provide both schoolGrade and curriculumSubject together, or leave both empty',
);
export const subjectPatchInput = z.strictObject({
  sortOrder: z.number().int().min(0).max(9999).optional(),
  name: contentText(120).optional(),
  schoolGrade: z.enum(SchoolGrade).nullable().optional(),
  curriculumSubject: z.enum(CurriculumSubject).nullable().optional(),
}).refine(
  ({ name, schoolGrade, curriculumSubject, sortOrder }) =>
    sortOrder !== undefined || name !== undefined || schoolGrade !== undefined || curriculumSubject !== undefined,
  'Provide at least one field to update',
).refine(
  ({ schoolGrade, curriculumSubject }) =>
    (schoolGrade === undefined && curriculumSubject === undefined) ||
    (schoolGrade === null && curriculumSubject === null) ||
    (schoolGrade != null && curriculumSubject != null),
  'Provide both schoolGrade and curriculumSubject together, or clear both together',
);
const difficulty = z.enum(['EASY', 'MEDIUM', 'HARD']);
const uniqueList = <T extends z.ZodType>(type: T, max: number) => z.array(type).max(max)
  .refine((values) => new Set(values).size === values.length, 'Remove duplicate values');
const bank = z.enum(['CURRENT', 'PAST']).optional();
export const topicQuery = z.strictObject({ bank });
const practiceFilters = {
  bank,
  quizType: z.enum(['SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'TRUE_FALSE', 'FILL_BLANK']).optional(),
  subsection: z.string().trim().min(1).max(200).optional(),
};
const filters = {
  subjectId: id,
  topicIds: uniqueList(id, 50).optional(),
  difficulties: uniqueList(difficulty, 3).optional(),
};
const configuration = {
  ...filters, requestId: id, questionCount: z.number().int().min(1).max(50),
};
export const startInput = z.strictObject({
  ...configuration, ...practiceFilters, questionCount: configuration.questionCount.optional(), allowMultiple: z.boolean().optional(),
  retrySessionId: id.optional(),
});
export const examInput = z.strictObject({ ...configuration, durationMinutes: z.number().int().min(1).max(120) });
export const collectionInput = z.strictObject({ ...configuration, questionId: id.optional() });
export const countQuery = z.strictObject({
  ...practiceFilters,
  subjectId: id,
  topicIds: z.string().transform((value) => value.split(',')).pipe(uniqueList(id, 50)).optional(),
  difficulties: z.string().transform((value) => value.split(',')).pipe(uniqueList(difficulty, 3)).optional(),
});
export const practicePoolQuery = z.strictObject({
  ...practiceFilters,
  subjectId: id,
  topicId: id,
  knownVersion: z.string().trim().min(1).max(64).optional(),
});
export const practiceCommitItem = z.strictObject({
  itemId: id,
  revisionId: id,
  optionIds: uniqueList(id, 8).optional(),
  text: z.string().trim().min(1).max(400).optional(),
  answeredAt: z.iso.datetime({ offset: true }).optional(),
}).refine(
  ({ optionIds, text }) => !(optionIds !== undefined && text !== undefined),
  'Provide either optionIds or text, not both',
);
export const practiceCommitInput = z.strictObject({
  sessionId: id,
  subjectId: id,
  startedAt: z.iso.datetime({ offset: true }),
  completedAt: z.iso.datetime({ offset: true }).optional(),
  items: z.array(practiceCommitItem).min(1).max(50),
}).refine(
  ({ items }) => new Set(items.map((item) => item.itemId)).size === items.length,
  'Duplicate practice item',
).refine(
  ({ items }) => new Set(items.map((item) => item.revisionId)).size === items.length,
  'Duplicate practice revision',
);
export const examAnswerInput = z.strictObject({ optionIds: uniqueList(id, 8).optional(), marked: z.boolean().optional() });
const submittedAnswerList = z.array(z.strictObject({ itemId: id, optionIds: uniqueList(id, 8) })).max(200)
  .refine(rows => new Set(rows.map(row => row.itemId)).size === rows.length, 'Duplicate exam item');
export const examSubmitInput = z.strictObject({
  expectedAnswers: submittedAnswerList.optional(),
  answers: submittedAnswerList.optional(),
});
export const collectionQuery = z.strictObject({ subjectId: id.optional(), topicId: id.optional(), after: id.optional() });
export const bookmarkInput = z.strictObject({ questionId: id });
export const activeQuery = z.strictObject({ mode: z.enum(['PRACTICE', 'EXAM']) });
export type LearningFilters = z.infer<typeof countQuery>;
export type LearningStart = z.infer<typeof startInput>;
export type CollectionStart = z.infer<typeof collectionInput>;
export type PracticePoolQuery = z.infer<typeof practicePoolQuery>;
export type PracticeCommitInput = z.infer<typeof practiceCommitInput>;
export const practiceSubjectQuery = z.strictObject({ bank, multiple: z.enum(['true', 'false']).optional() });

export function read<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new BadRequestException({
      code: 'INVALID_INPUT',
      message: 'Check the submitted fields',
      details: result.error.issues.map(({ path, message }) => ({ path: path.join('.'), message })),
    });
  }
  return result.data;
}

type SwaggerSchema = Extract<ApiBodyOptions, { schema: unknown }>['schema'];
export const BodyContract = (schema: z.ZodType, required = true) =>
  ApiBody({ required, schema: z.toJSONSchema(schema, { target: 'openapi-3.0', io: 'input', unrepresentable: 'any' }) as SwaggerSchema });
