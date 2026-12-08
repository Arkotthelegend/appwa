import { CurriculumSubject, SchoolGrade } from '@prisma/client';
import { z } from 'zod';
import { nameInput } from './contracts';
import { contentText, id } from './workflow-contracts';

const repoPattern = /^https:\/\/github\.com\/([a-z\d](?:[a-z\d-]{0,37}[a-z\d])?)\/([a-z\d_.-]{1,100})\/?$/i;
export const repository = z.string().trim().regex(repoPattern, 'Enter a public https://github.com/owner/repository URL')
  .refine((value) => !['.', '..'].includes(repoPattern.exec(value)?.[2] ?? ''), 'Enter a repository name')
  .transform((value) => value.replace(/\/$/, '').toLowerCase());

export const sha = z.string().regex(/^[a-f0-9]{40}$/);
export const sourceKind = z.enum(['mcq', 'true_false', 'fill_blank', 'grammar', 'formula', 'definition', 'notes', 'other']);
export type SourceKind = z.infer<typeof sourceKind>;
export const grade = z.enum(['10', '11', '12']);
export const sourceMapping = z.strictObject({
  grade, subject: contentText(60), chapter: contentText(45), subsection: contentText(45).nullable(),
});
export type SourceMapping = z.infer<typeof sourceMapping>;
export const sourcePath = z.string().min(1).max(330)
  .refine((path) => /^(quizzes|notes)\/.+\.json$/i.test(path) &&
    !/[\u0000-\u001F\\]/u.test(path) && !path.split('/').some((part) => ['', '.', '..'].includes(part)), 'Choose a source JSON file');

const newSubjectPart = z.strictObject({
  name: contentText(120),
  schoolGrade: z.enum(SchoolGrade).optional(),
  curriculumSubject: z.enum(CurriculumSubject).optional(),
}).refine(
  ({ schoolGrade, curriculumSubject }) =>
    (schoolGrade === undefined && curriculumSubject === undefined) ||
    (schoolGrade !== undefined && curriculumSubject !== undefined),
  'Provide both schoolGrade and curriculumSubject together, or leave both empty',
);
const destinationPart = z.union([z.strictObject({ id }), nameInput]);
const destinationSubjectPart = z.union([z.strictObject({ id }), newSubjectPart]);
export const discoverImport = z.strictObject({ repository });
export const previewImport = z.strictObject({
  discoveryId: id, mapping: sourceMapping,
  files: z.array(z.strictObject({ path: sourcePath, kind: sourceKind })).min(1).max(12)
    .refine((files) => new Set(files.map(({ path }) => path)).size === files.length, 'Select each source file only once'),
  destination: z.strictObject({ subject: destinationSubjectPart, topic: destinationPart }),
  rankedOnly: z.boolean().default(false),
  selectQuestions: z.literal(true).optional(),
}).refine(({ rankedOnly, selectQuestions }) => !selectQuestions || rankedOnly,
  'Question selection is available for ranked imports');
const position = z.strictObject({ path: sourcePath, number: z.number().int().min(1).max(500) });
export const confirmImport = z.strictObject({
  previewId: id, approveCatalog: z.boolean(),
  selectedQuestions: z.array(position).min(1).max(250)
    .refine((items) => new Set(items.map(({ path, number }) => path + '\0' + number)).size === items.length,
      'Choose each question once').optional(),
});
export type PreviewImport = z.infer<typeof previewImport>;
