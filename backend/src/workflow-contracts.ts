import { z } from 'zod';
import {
  CurriculumSubject, Difficulty, QuestionType, ReportPriority, ReportReason, ReportStatus, RevisionStatus, SchoolGrade, SubjectCombination,
} from '@prisma/client';
import { assignableRoles } from './permissions';

export const id = z.uuid();
export const version = z.number().int().min(1).max(2_147_483_646);
export const contentText = (max: number) => z.string().trim().normalize().min(1).max(max)
  .refine((value) => !/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/u.test(value), 'Unsupported control character');
export const note = contentText(1000);
const options = z.array(z.strictObject({ text: contentText(400), isCorrect: z.boolean() })).min(2).max(8);
const reference = z.url({ protocol: /^https$/ }).max(1000).refine((value) => {
  const url = new URL(value);
  return !url.username && !url.password;
}, 'Use an HTTPS reference without credentials');
export const trueFalse = ['မှန်', 'မှား'] as const;
const questionFields = z.strictObject({
  topicId: id,
  prompt: contentText(3000),
  explanation: z.union([z.literal(''), contentText(8000)]).default(''),
  options,
  type: z.enum(QuestionType).default('SINGLE_CHOICE'),
  difficulty: z.enum(Difficulty).default('MEDIUM'),
  tags: z.array(contentText(45)).max(12).default([]),
  references: z.array(reference).max(10).default([]),
  imageId: id.nullable().default(null),
  explanationImageId: id.nullable().default(null),
  changeSummary: contentText(400).optional(),
});

export function choiceIssues(type: QuestionType, choices: { text: string; isCorrect: boolean }[]) {
  const count = choices.filter((option) => option.isCorrect).length;
  const errors: string[] = [];
  if (type === 'MULTIPLE_CHOICE' ? count < 2 : count !== 1) {
    errors.push(type === 'MULTIPLE_CHOICE' ? 'Choose at least two correct options' : 'Choose exactly one correct option');
  }
  if (new Set(choices.map((option) => option.text.toLowerCase())).size !== choices.length) errors.push('Answer choices must be distinct');
  if (type === 'TRUE_FALSE' && (choices.length !== 2 || choices.some((choice, i) => choice.text !== trueFalse[i]))) {
    errors.push('True/false options must be မှန် and မှား, in that order');
  }
  return errors;
}

export const questionInput = questionFields.superRefine(({ type, options, tags }, context) => {
  if (tags.includes('fill-blank') && type !== 'SINGLE_CHOICE') {
    context.addIssue({ code: 'custom', path: ['tags'], message: 'Fill in the blank requires one correct answer' });
  }
  for (const message of choiceIssues(type, options)) context.addIssue({ code: 'custom', path: ['options'], message });
  if (new Set(tags.map((tag) => tag.toLowerCase())).size !== tags.length) {
    context.addIssue({ code: 'custom', path: ['tags'], message: 'Tags must be distinct' });
  }
});
export const draftInput = questionInput.safeExtend({ version });
export const patchInput = z.strictObject({
  version, topicId: questionFields.shape.topicId.optional(), prompt: questionFields.shape.prompt.optional(),
  explanation: questionFields.shape.explanation.removeDefault().optional(), options: options.optional(),
  type: questionFields.shape.type.removeDefault().optional(), difficulty: questionFields.shape.difficulty.removeDefault().optional(),
  tags: questionFields.shape.tags.removeDefault().optional(), references: questionFields.shape.references.removeDefault().optional(),
  imageId: questionFields.shape.imageId.removeDefault().optional(),
  explanationImageId: questionFields.shape.explanationImageId.removeDefault().optional(), changeSummary: questionFields.shape.changeSummary,
});
export const putInput = patchInput.required({ topicId: true, prompt: true, explanation: true, options: true });
export const transitionInput = z.strictObject({
  action: z.enum(['submit', 'return', 'publish', 'revise', 'approve', 'approve-publish', 'archive']), version, note: note.optional(),
});
export const decisionInput = z.strictObject({ version, note: note.optional() });
export const batchInput = z.strictObject({
  items: z.array(z.strictObject({ questionId: id, version })).min(1).max(200)
    .refine((items) => new Set(items.map((item) => item.questionId)).size === items.length, 'Select each question only once'),
});
const adminQuestionType = z.enum(['SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'TRUE_FALSE', 'FILL_BLANK']);
export const bulkCreateInput = z.strictObject({
  items: z.array(questionInput).min(1).max(100),
  rankedOnly: z.boolean().default(false),
  mode: z.enum(['DRAFT', 'SUBMIT_REVIEW', 'PUBLISH']).default('DRAFT'),
  skipDuplicates: z.boolean().default(false),
});
export const bulkDuplicateInput = z.strictObject({
  topicId: id,
  rankedOnly: z.boolean().default(false),
  items: z.array(z.strictObject({
    prompt: contentText(3000),
    effectiveType: adminQuestionType.default('SINGLE_CHOICE'),
  })).min(1).max(100),
});
export const questionQuery = z.strictObject({
  after: id.optional(), q: contentText(120).optional(), topicId: id.optional(), subjectId: id.optional(),
  status: z.enum(RevisionStatus).optional(), type: adminQuestionType.optional(), difficulty: z.enum(Difficulty).optional(),
  tag: contentText(45).optional(),
  subsection: contentText(34).optional(),
  readiness: z.enum(['ready', 'needs_explanation', 'assigned']).optional(),
  schoolGrade: z.enum(SchoolGrade).optional(),
  curriculumSubject: z.enum(CurriculumSubject).optional(),
  combination: z.enum(SubjectCombination).optional(),
  bank: z.enum(['PUBLIC', 'RANKED']).optional(),
}).refine(({ status, readiness }) => !readiness || status === 'DRAFT', 'Draft readiness requires draft status');
export const pageQuery = z.strictObject({ after: id.optional() });
export const assignmentQuery = pageQuery.extend({ mine: z.literal('true').optional() });
export const duplicateInput = z.strictObject({ prompt: contentText(3000), questionId: id.optional() });
export const reportInput = z.strictObject({
  revisionId: id, reason: z.enum(ReportReason), details: note.optional(),
});
export const reportQuery = pageQuery.extend({
  status: z.enum(ReportStatus).optional(), reason: z.enum(ReportReason).optional(),
  priority: z.enum(ReportPriority).optional(), subjectId: id.optional(), questionId: id.optional(), mine: z.literal('true').optional(),
  from: z.iso.datetime({ offset: true }).optional(), to: z.iso.datetime({ offset: true }).optional(),
}).refine(({ from, to }) => !from || !to || Date.parse(from) <= Date.parse(to), 'Date range is reversed');
export const assignReportInput = z.strictObject({
  version, assigneeId: id.nullable().optional(), priority: z.enum(ReportPriority).optional(),
}).refine(({ assigneeId, priority }) => assigneeId !== undefined || priority !== undefined, 'Choose an assignee or priority');
export const resolveReportInput = z.strictObject({
  version, status: z.enum(['RESOLVED', 'REJECTED', 'DUPLICATE']), note, duplicateOfId: id.optional(),
}).refine(({ status, duplicateOfId }) => (status === 'DUPLICATE') === Boolean(duplicateOfId), 'Supply a related report only for duplicates');
export const assignmentInput = z.strictObject({ questionId: id, revisionId: id, assigneeId: id, note });
export const explanationInput = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('save'), version, explanation: contentText(8000), explanationImageId: id.nullable().optional(), note: note.optional() }),
  z.strictObject({ action: z.literal('submit'), version }),
  z.strictObject({ action: z.literal('cancel'), version, note }),
]);
export const roleInput = z.strictObject({ roleCode: z.enum(assignableRoles) });
export const rolesInput = z.strictObject({
  roleCodes: z.array(z.enum(assignableRoles)).max(assignableRoles.length),
});
export const assigneeQuery = z.strictObject({ kind: z.enum(['explanation', 'report']), after: id.optional() });
export const answerInput = z.union([
  z.strictObject({ text: contentText(400) }),
  z.strictObject({ optionId: id }),
  z.strictObject({ optionIds: z.array(id).min(1).max(8).refine((choices) => new Set(choices).size === choices.length, 'Do not repeat choices') }),
]);

export type QuestionInput = z.infer<typeof questionInput>;
export type BulkCreateInput = z.infer<typeof bulkCreateInput>;
export type BulkDuplicateInput = z.infer<typeof bulkDuplicateInput>;
export type QuestionQuery = z.infer<typeof questionQuery>;
export type QuestionPatch = z.infer<typeof patchInput>;
export type QuestionAction = z.infer<typeof transitionInput>['action'];
export type ReportInput = z.infer<typeof reportInput>;
export type ReportQuery = z.infer<typeof reportQuery>;
export type ReportAssignment = z.infer<typeof assignReportInput>;
export type ReportResolution = z.infer<typeof resolveReportInput>;
export type AssignmentInput = z.infer<typeof assignmentInput>;
export type ExplanationInput = z.infer<typeof explanationInput>;
