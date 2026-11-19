import { BadRequestException } from '@nestjs/common';
import { ApiBody, type ApiBodyOptions } from '@nestjs/swagger';
import { z } from 'zod';
export { id, questionInput, draftInput, transitionInput, answerInput, type QuestionInput } from './workflow-contracts';
import { id, contentText } from './workflow-contracts';

export const nameInput = z.strictObject({ name: contentText(120) });
const difficulty = z.enum(['EASY', 'MEDIUM', 'HARD']);
const uniqueList = <T extends z.ZodType>(type: T, max: number) => z.array(type).max(max)
  .refine((values) => new Set(values).size === values.length, 'Remove duplicate values');
const filters = {
  subjectId: id,
  topicIds: uniqueList(id, 50).optional(),
  difficulties: uniqueList(difficulty, 3).optional(),
};
const configuration = {
  ...filters, requestId: id, questionCount: z.number().int().min(1).max(50),
};
export const startInput = z.strictObject({
  ...configuration, questionCount: configuration.questionCount.optional(), allowMultiple: z.boolean().optional(),
  retrySessionId: id.optional(),
});
export const examInput = z.strictObject({ ...configuration, durationMinutes: z.number().int().min(1).max(120) });
export const collectionInput = z.strictObject({ ...configuration, questionId: id.optional() });
export const countQuery = z.strictObject({
  subjectId: id,
  topicIds: z.string().transform((value) => value.split(',')).pipe(uniqueList(id, 50)).optional(),
  difficulties: z.string().transform((value) => value.split(',')).pipe(uniqueList(difficulty, 3)).optional(),
});
export const examAnswerInput = z.strictObject({ optionIds: uniqueList(id, 8).optional(), marked: z.boolean().optional() });
export const collectionQuery = z.strictObject({ subjectId: id.optional(), topicId: id.optional(), after: id.optional() });
export const bookmarkInput = z.strictObject({ questionId: id });
export const activeQuery = z.strictObject({ mode: z.enum(['PRACTICE', 'EXAM']) });
export type LearningFilters = z.infer<typeof countQuery>;
export type LearningStart = z.infer<typeof startInput>;
export type CollectionStart = z.infer<typeof collectionInput>;
export const practiceSubjectQuery = z.strictObject({ multiple: z.enum(['true', 'false']).optional() });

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
export const BodyContract = (schema: z.ZodType) =>
  ApiBody({ schema: z.toJSONSchema(schema, { target: 'openapi-3.0', io: 'input', unrepresentable: 'any' }) as SwaggerSchema });
