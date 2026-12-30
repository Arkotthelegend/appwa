import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import type { CurriculumApplicability, CurriculumSubject, QuestionType, SchoolGrade } from '@prisma/client';
import { applicabilityFor } from './curriculum';
import { blankAnswerNormalize, convertItem, effectiveType, FILL_BLANK_TAG, promptKey } from './github-import-content';
import { sourceLink } from './github-question-source';
import type { QuestionInput } from './workflow-contracts';

export const PINNED_SOURCE_COMMIT = 'b3cd3ec8f28058107e3bee1461865698016a550b';
export const PINNED_SOURCE_REPOSITORY = 'https://github.com/arkotthelegend/reference';

export type BankGradeKey = 'G10' | 'G11' | 'G12' | 'G12_OLD';

export type FileClassification =
  | {
      status: 'excluded';
      reason: 'miit' | 'en_grammar_current' | 'en_grammar_old' | 'mm_khetsit' | 'mm_alinkar' | 'mislabelled_mm_khetsit' | 'empty_or_unparseable';
      detail: string;
    }
  | {
      status: 'study_material';
      grade: SchoolGrade;
      isOld: boolean;
      subject: CurriculumSubject;
      kind: 'definition' | 'formula' | 'key_terms' | 'dialogue';
    }
  | {
      status: 'en_qa';
      grade: SchoolGrade;
      subject: 'ENGLISH';
    }
  | {
      status: 'quiz';
      grade: SchoolGrade;
      isOld: boolean;
      gradeKey: BankGradeKey;
      subject: CurriculumSubject;
      subjectName: string;
      topicName: string;
      chapterNumber: number | null;
      chapterKey: string;
      subsection: string | null;
      isWhole: boolean;
      isTypoAlias: boolean;
      notes?: string;
    };

export interface EligibleQuestion {
  gradeKey: BankGradeKey;
  schoolGrade: SchoolGrade;
  curriculumSubject: CurriculumSubject;
  applicability: CurriculumApplicability;
  subjectName: string;
  topicName: string;
  chapterNumber: number | null;
  sourcePath: string;
  sourceItemNumber: number;
  sourceUrl: string;
  isWholeSource: boolean;
  subsection: string | null;
  input: QuestionInput;
}

export interface DuplicateRecord {
  gradeKey: BankGradeKey;
  subject: CurriculumSubject;
  topicName: string;
  type: QuestionType | 'FILL_BLANK';
  prompt: string;
  sourcePath: string;
  sourceItemNumber: number;
  primarySourcePath: string;
  primaryItemNumber: number;
}

export interface ConflictEntry {
  sourcePath: string;
  sourceItemNumber: number;
  sourceUrl: string;
  answerText: string;
  isWholeSource: boolean;
}

export interface ConflictGroup {
  gradeKey: BankGradeKey;
  subject: CurriculumSubject;
  topicName: string;
  type: QuestionType | 'FILL_BLANK';
  prompt: string;
  entries: ConflictEntry[];
}

export interface InvalidRecord {
  gradeKey: BankGradeKey;
  subject: CurriculumSubject;
  topicName: string;
  sourcePath: string;
  sourceItemNumber: number;
  sourceUrl: string;
  rawType: string;
  isFillBlank?: boolean;
  reason: string;
  promptPreview: string;
}

export interface UnsupportedRecordSummary {
  format: 'math_show' | 'en_qa';
  gradeKey: BankGradeKey;
  subject: CurriculumSubject;
  topicName: string;
  sourcePath: string;
  count: number;
  requiredSupport: string;
}

export interface FileAuditSummary {
  path: string;
  status: string;
  reasonOrFormat: string;
  gradeKey: BankGradeKey | null;
  subject: CurriculumSubject | null;
  topicName: string | null;
  totalItems: number;
  eligible: number;
  duplicate: number;
  conflict: number;
  invalid: number;
  unsupported: number;
}

export interface WholeVsSubsectionComparison {
  gradeKey: BankGradeKey;
  subject: CurriculumSubject;
  topicName: string;
  subsectionItemsValid: number;
  wholeItemsValid: number;
  wholeMatchedSubsection: number;
  wholeOnlyAdded: number;
  conflictsInScope: number;
}

export interface MigrationManifest {
  generatedAt: string;
  sourceDirectory: string;
  sourceRepository: string;
  sourceCommit: string;
  pinnedCommitMatches: boolean;
  totals: {
    filesTotal: number;
    excludedFiles: number;
    studyMaterialFiles: number;
    studyMaterialItems: number;
    mcqTfSourceRows: number;
    mcqTfValidRows: number;
    mcqTfInvalidRows: number;
    mcqTfEligibleUnique: number;
    mcqTfDuplicatesCollapsed: number;
    mcqTfConflictGroups: number;
    mcqTfConflictRows: number;
    fillBlankSourceRows: number;
    fillBlankValidRows: number;
    fillBlankInvalidRows: number;
    fillBlankEligibleUnique: number;
    fillBlankDuplicatesCollapsed: number;
    fillBlankConflictGroups: number;
    fillBlankConflictRows: number;
    totalEligibleUnique: number;
    unsupportedMathShowRows: number;
    unsupportedEnQaRows: number;
  };
  byGrade: Record<
    BankGradeKey,
    {
      sourceMcqTf: number;
      validMcqTf: number;
      invalidMcqTf: number;
      eligibleUnique: number;
      eligibleMcq: number;
      eligibleTrueFalse: number;
      duplicatesCollapsed: number;
      conflictGroups: number;
      conflictRows: number;
      sourceFillBlank: number;
      validFillBlank: number;
      invalidFillBlank: number;
      eligibleFillBlank: number;
      fillBlankDuplicatesCollapsed: number;
      fillBlankConflictGroups: number;
      fillBlankConflictRows: number;
      mathShow: number;
      enQa: number;
    }
  >;
  byGradeSubject: Array<{
    gradeKey: BankGradeKey;
    schoolGrade: SchoolGrade;
    curriculumSubject: CurriculumSubject;
    subjectName: string;
    eligibleUnique: number;
    eligibleMcq: number;
    eligibleTrueFalse: number;
    eligibleFillBlank: number;
    duplicatesCollapsed: number;
    fillBlankDuplicatesCollapsed: number;
    conflictRows: number;
    fillBlankConflictRows: number;
    invalidRows: number;
    fillBlankInvalidRows: number;
    mathShow: number;
    enQa: number;
  }>;
  byTopic: Array<{
    gradeKey: BankGradeKey;
    schoolGrade: SchoolGrade;
    curriculumSubject: CurriculumSubject;
    subjectName: string;
    topicName: string;
    chapterNumber: number | null;
    eligibleUnique: number;
    eligibleMcq: number;
    eligibleTrueFalse: number;
    eligibleFillBlank: number;
    duplicatesCollapsed: number;
    fillBlankDuplicatesCollapsed: number;
    conflictRows: number;
    fillBlankConflictRows: number;
    invalidRows: number;
    fillBlankInvalidRows: number;
  }>;
  excludedFiles: Array<{ path: string; reason: string; detail: string; itemCount: number }>;
  studyMaterialFiles: Array<{ path: string; grade: SchoolGrade; subject: CurriculumSubject; kind: string; itemCount: number }>;
  unsupportedBreakdown: UnsupportedRecordSummary[];
  wholeVsSubsection: WholeVsSubsectionComparison[];
  conflicts: ConflictGroup[];
  invalidRecords: InvalidRecord[];
  files: FileAuditSummary[];
  eligibleQuestions: EligibleQuestion[];
}

const SUBJECT_NAMES: Record<CurriculumSubject, string> = {
  MYANMAR: 'Myanmar',
  ENGLISH: 'English',
  MATHEMATICS: 'Mathematics',
  PHYSICS: 'Physics',
  CHEMISTRY: 'Chemistry',
  BIOLOGY: 'Biology',
  ECONOMICS: 'Economics',
};

const MYANMAR_CHAPTER_NUMBER: Record<string, number> = {
  'အပြော': 1,
  'စကားပြေ': 2,
  'ကဗျာ': 3,
  'ရေသည်': 4,
  'မဲဇာတောင်ခြေ': 4,
  'အရေး': 5,
  'အဖတ်': 6,
};

const ALL_GRADES: SchoolGrade[] = ['G10', 'G11', 'G12'];
const ALL_SUBJECTS: CurriculumSubject[] = [
  'MYANMAR',
  'ENGLISH',
  'MATHEMATICS',
  'PHYSICS',
  'CHEMISTRY',
  'BIOLOGY',
  'ECONOMICS',
];

export function subjectDisplayName(grade: SchoolGrade, subject: CurriculumSubject): string {
  return `Grade ${grade.slice(1)} ${SUBJECT_NAMES[subject]}`;
}

export function parseQuizJsonText(text: string): unknown {
  const clean = String(text || '').replace(/^\uFEFF/, '').trim();
  if (!clean) throw new Error('empty');
  try {
    return JSON.parse(clean);
  } catch {
    // Some source files include a heading line before the JSON payload.
  }
  const startArr = clean.indexOf('[');
  const startObj = clean.indexOf('{');
  let start = -1;
  if (startArr >= 0 && (startObj < 0 || startArr < startObj)) start = startArr;
  else if (startObj >= 0) start = startObj;
  if (start < 0) throw new Error('invalid json');
  return JSON.parse(clean.slice(start));
}

export function loadGrammarTopicSets(sourceDir: string): {
  currentGrammarIds: Set<string>;
  oldGrammarIds: Set<string>;
} {
  const gradesJs = readFileSync(join(sourceDir, 'grades.js'), 'utf8');
  const indexHtml = readFileSync(join(sourceDir, 'index.html'), 'utf8');

  const currentStart = gradesJs.indexOf('const EN_GRAMMAR_TOPICS');
  const currentEnd = gradesJs.indexOf('];', currentStart);
  const currentSection = currentStart >= 0 && currentEnd > currentStart ? gradesJs.slice(currentStart, currentEnd) : gradesJs;
  const currentGrammarIds = new Set(
    [...currentSection.matchAll(/\{\s*title:\s*"[^"]+",\s*id:\s*"([^"]+)"\s*\}/g)].map((m) => m[1]!),
  );

  const oldStart = indexHtml.indexOf('const oldENGrammarTopics');
  const oldEnd = indexHtml.indexOf('];', oldStart);
  const oldSection = oldStart >= 0 && oldEnd > oldStart ? indexHtml.slice(oldStart, oldEnd) : '';
  const oldGrammarIds = new Set(
    [...oldSection.matchAll(/\{\s*title:\s*"[^"]+",\s*id:\s*"([^"]+)"\s*\}/g)].map((m) => m[1]!),
  );

  return { currentGrammarIds, oldGrammarIds };
}

function walkQuizFiles(dir: string, sourceRoot: string): string[] {
  const out: string[] = [];
  for (const ent of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, ent.name);
    if (ent.isDirectory()) {
      out.push(...walkQuizFiles(full, sourceRoot));
    } else if (ent.name !== '.gitkeep') {
      out.push(relative(sourceRoot, full).replace(/\\/g, '/'));
    }
  }
  return out.sort();
}

export function classifySourceFile(
  relPath: string,
  data: unknown,
  grammar: { currentGrammarIds: Set<string>; oldGrammarIds: Set<string> },
): FileClassification {
  const fileName = relPath.split('/').at(-1)!;
  const inG10 = relPath.startsWith('quizzes/G10/');
  const inG11 = relPath.startsWith('quizzes/G11/');
  const stem = fileName.replace(/(\.json|\.jason|_json)$/i, '');
  const isOld = !inG10 && !inG11 && /^old_/i.test(stem);
  const noOld = isOld ? stem.slice(4) : stem;
  const noGrade = noOld
    .replace(/^(G10_|G11_|g10_|g11_|G10|G11|g10|g11)(?=[a-zA-Z_]|mm_)/, '')
    .replace(/^_/, '');

  if (/^miit_/i.test(noGrade)) {
    return { status: 'excluded', reason: 'miit', detail: 'MIIT practice is separate from the school bank' };
  }
  if (!inG10 && !inG11 && !isOld && grammar.currentGrammarIds.has(stem)) {
    return { status: 'excluded', reason: 'en_grammar_current', detail: 'Excluded English Grammar (current)' };
  }
  if (isOld && grammar.oldGrammarIds.has(noOld)) {
    return { status: 'excluded', reason: 'en_grammar_old', detail: 'Excluded English Grammar (old curriculum)' };
  }
  if (/ခက်ဆစ်|ခက်စစ်/.test(stem)) {
    return { status: 'excluded', reason: 'mm_khetsit', detail: 'Excluded Myanmar ခက်ဆစ် glossary' };
  }
  if (/အလင်္ကာ/.test(stem)) {
    return { status: 'excluded', reason: 'mm_alinkar', detail: 'Excluded Myanmar အလင်္ကာ' };
  }

  if (!Array.isArray(data)) {
    return { status: 'excluded', reason: 'empty_or_unparseable', detail: 'Expected JSON array payload' };
  }
  if (data.length === 0) {
    return { status: 'excluded', reason: 'empty_or_unparseable', detail: 'Empty quiz array' };
  }

  const first = data[0] as Record<string, unknown> | undefined;

  // Detect mislabelled Myanmar glossary files: { q, a } with no type and no c
  if (first && typeof first === 'object' && !('type' in first) && 'q' in first && typeof first.a === 'string') {
    return {
      status: 'excluded',
      reason: 'mislabelled_mm_khetsit',
      detail: 'File named true/false or quiz contains Myanmar glossary {q, a} entries',
    };
  }

  const grade: SchoolGrade = inG10 ? 'G10' : inG11 ? 'G11' : 'G12';
  const gradeKey: BankGradeKey = isOld ? 'G12_OLD' : grade;

  // Detect English Q&A nested unit list
  if (first && typeof first === 'object' && !('type' in first) && 'items' in first && 'title' in first) {
    return { status: 'en_qa', grade, subject: 'ENGLISH' };
  }

  let subject: CurriculumSubject | null = null;
  let chapterNum: number | null = null;
  let chapterKey = '';
  let subsection: string | null = null;
  let isWhole = true;
  let isTypoAlias = false;
  let notes: string | undefined;

  // Handle known typo file with missing chapter number
  if (relPath === 'quizzes/G10/G10_chem_Chaapter_MCQ.json') {
    subject = 'CHEMISTRY';
    chapterNum = 2;
    chapterKey = 'Chapter 2';
    isWhole = true;
    isTypoAlias = true;
    notes = 'Filename typo Chaapter missing chapter number; payload verified 100% G10 Chemistry Chapter 2';
  } else if (/^(?:C_)?(?:chem|chme|chne)_/i.test(noGrade)) {
    subject = 'CHEMISTRY';
    isTypoAlias = !/^chem_/i.test(noGrade) || /chaptr|charter/i.test(noGrade);
    const rest = noGrade.replace(/^(?:C_)?(?:chem|chme|chne)_/i, '');
    const cm = /^(?:chapte?r|chaptr|charter)[_\s-]*(\d+)(?:[_\s-]+(\d+\.\d+))?/i.exec(rest);
    const cm2 = /^(?:chapte?r|chaptr)[_\s-]*(\d+)\.(\d+)/i.exec(rest);
    if (cm) {
      chapterNum = Number(cm[1]);
      chapterKey = `Chapter ${chapterNum}`;
      subsection = cm[2] ?? null;
      isWhole = !subsection;
    } else if (cm2) {
      chapterNum = Number(cm2[1]);
      chapterKey = `Chapter ${chapterNum}`;
      subsection = `${cm2[1]}.${cm2[2]}`;
      isWhole = false;
    }
  } else if (/^phy_/i.test(noGrade)) {
    subject = 'PHYSICS';
    const rest = noGrade.slice(4);
    const cm = /^(?:chapte?r|chaptr)[_\s-]*(\d+)(?:[_\s-]+(\d+\.\d+))?/i.exec(rest);
    if (cm) {
      chapterNum = Number(cm[1]);
      chapterKey = `Chapter ${chapterNum}`;
      subsection = cm[2] ?? null;
      isWhole = !subsection;
    }
  } else if (/^bio_/i.test(noGrade)) {
    subject = 'BIOLOGY';
    isTypoAlias = /_json$/i.test(fileName);
    const rest = noGrade.slice(4);
    const cm = /^(?:chapte?r|chaptr)[_\s-]*(\d+)(?:[_\s-]+(\d+\.\d+))?/i.exec(rest);
    if (cm) {
      chapterNum = Number(cm[1]);
      chapterKey = `Chapter ${chapterNum}`;
      subsection = cm[2] ?? null;
      isWhole = !subsection;
    }
  } else if (/^eco_/i.test(noGrade)) {
    subject = 'ECONOMICS';
    const rest = noGrade.slice(4);
    const cm = /^(?:chapte?r|chaptr)[_\s-]*(\d+)/i.exec(rest);
    if (cm) {
      chapterNum = Number(cm[1]);
      chapterKey = `Chapter ${chapterNum}`;
      if (grade === 'G12' && !isOld && chapterNum === 6) {
        notes = 'Present in G12 source quizzes/ while ecoSkip=[6] in grades.js';
      }
    }
  } else if (/^math_/i.test(noGrade)) {
    subject = 'MATHEMATICS';
    isTypoAlias = /chaapter|chatper/i.test(noGrade);
    const rest = noGrade.slice(5);
    const cm = /^(?:chaa?pte?r|chaptr|chatper)[_\s-]*(\d+)/i.exec(rest);
    if (cm) {
      chapterNum = Number(cm[1]);
      chapterKey = `Chapter ${chapterNum}`;
    }
  } else if (/^(?:en|eng)_/i.test(noGrade)) {
    subject = 'ENGLISH';
    isTypoAlias = /^eng_/i.test(noGrade) || /\.jason$/i.test(fileName);
    const rest = noGrade.replace(/^(?:en|eng)_/i, '');
    const um = /^unit[_\s-]*(\d+)/i.exec(rest);
    if (um) {
      chapterNum = Number(um[1]);
      chapterKey = `Unit ${chapterNum}`;
    } else if (/^dialogues$/i.test(rest)) {
      return { status: 'study_material', grade, isOld, subject: 'ENGLISH', kind: 'dialogue' };
    }
  } else if (/^mm_/i.test(noGrade)) {
    subject = 'MYANMAR';
    const rest = noGrade.slice(3);
    const cleaned = rest.replace(/_(အမှန်ရွေး|မှား_မှန်|ကွက်လပ်ဖြည့်)$/, '');
    const parts = cleaned.split('_');
    const category = parts[0]!;
    const sub = parts.slice(1).join('_');
    chapterKey = category;
    subsection = !sub || sub === 'all' ? null : sub;
    isWhole = !subsection;
    chapterNum = MYANMAR_CHAPTER_NUMBER[category] ?? null;
  }

  // Detect study material (definitions, formulas, key terms, dialogues)
  if (first && typeof first === 'object' && !('type' in first) && 'content' in first && subject) {
    const kind = /key_terms/i.test(stem)
      ? 'key_terms'
      : /formula/i.test(stem)
        ? 'formula'
        : /dialogue/i.test(stem)
          ? 'dialogue'
          : 'definition';
    return { status: 'study_material', grade, isOld, subject, kind };
  }

  if (!subject || !chapterKey) {
    return { status: 'excluded', reason: 'empty_or_unparseable', detail: `Unmapped filename: ${relPath}` };
  }

  const subjectName = subjectDisplayName(grade, subject);
  const topicName = isOld ? `Past Questions — ${chapterKey}` : chapterKey;
  const effectiveChapterNumber = isOld ? null : chapterNum;

  return {
    status: 'quiz',
    grade,
    isOld,
    gradeKey,
    subject,
    subjectName,
    topicName,
    chapterNumber: effectiveChapterNumber,
    chapterKey,
    subsection,
    isWhole,
    isTypoAlias,
    notes,
  };
}

const canonical = (text: string) => text.normalize().replace(/\s+/gu, ' ').trim();
const answerKeyFor = (input: QuestionInput) => {
  const isBlank = effectiveType(input) === 'FILL_BLANK';
  return JSON.stringify(
    input.options
      .filter(({ isCorrect }) => isCorrect)
      .map(({ text }) => isBlank ? blankAnswerNormalize(text) : canonical(text))
      .sort(),
  );
};

function readGitCommit(sourceDir: string): string {
  try {
    return execFileSync('git', ['-C', sourceDir, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  } catch {
    return 'unknown';
  }
}

export function buildDryRunManifest(sourceDir: string): MigrationManifest {
  const sourceCommit = readGitCommit(sourceDir);
  const grammar = loadGrammarTopicSets(sourceDir);
  const quizFiles = walkQuizFiles(join(sourceDir, 'quizzes'), sourceDir);

  const emptyGradeStats = () => ({
    sourceMcqTf: 0, validMcqTf: 0, invalidMcqTf: 0, eligibleUnique: 0, eligibleMcq: 0,
    eligibleTrueFalse: 0, duplicatesCollapsed: 0, conflictGroups: 0, conflictRows: 0,
    sourceFillBlank: 0, validFillBlank: 0, invalidFillBlank: 0, eligibleFillBlank: 0,
    fillBlankDuplicatesCollapsed: 0, fillBlankConflictGroups: 0, fillBlankConflictRows: 0,
    mathShow: 0, enQa: 0,
  });
  const byGrade: MigrationManifest['byGrade'] = {
    G10: emptyGradeStats(),
    G11: emptyGradeStats(),
    G12: emptyGradeStats(),
    G12_OLD: emptyGradeStats(),
  };

  const excludedFiles: MigrationManifest['excludedFiles'] = [];
  const studyMaterialFiles: MigrationManifest['studyMaterialFiles'] = [];
  const unsupportedBreakdown: UnsupportedRecordSummary[] = [];
  const fileAuditMap = new Map<string, FileAuditSummary>();
  const invalidRecords: InvalidRecord[] = [];

  type LoadedQuiz = {
    relPath: string;
    classification: Extract<FileClassification, { status: 'quiz' }>;
    items: unknown[];
  };
  const quizFilesLoaded: LoadedQuiz[] = [];

  for (const relPath of quizFiles) {
    const fullPath = join(sourceDir, relPath);
    let parsed: unknown = null;
    let parseErr: string | null = null;
    try {
      const stat = statSync(fullPath);
      if (stat.size === 0) {
        parseErr = 'Empty 0-byte file';
      } else {
        parsed = parseQuizJsonText(readFileSync(fullPath, 'utf8'));
      }
    } catch (err) {
      parseErr = err instanceof Error ? err.message : 'JSON parse error';
    }

    if (parseErr !== null) {
      excludedFiles.push({ path: relPath, reason: 'empty_or_unparseable', detail: parseErr, itemCount: 0 });
      fileAuditMap.set(relPath, {
        path: relPath, status: 'excluded', reasonOrFormat: 'empty_or_unparseable',
        gradeKey: null, subject: null, topicName: null, totalItems: 0,
        eligible: 0, duplicate: 0, conflict: 0, invalid: 0, unsupported: 0,
      });
      continue;
    }

    const cls = classifySourceFile(relPath, parsed, grammar);
    const items = Array.isArray(parsed) ? parsed : [];

    if (cls.status === 'excluded') {
      excludedFiles.push({ path: relPath, reason: cls.reason, detail: cls.detail, itemCount: items.length });
      fileAuditMap.set(relPath, {
        path: relPath, status: 'excluded', reasonOrFormat: cls.reason,
        gradeKey: null, subject: null, topicName: null, totalItems: items.length,
        eligible: 0, duplicate: 0, conflict: 0, invalid: 0, unsupported: 0,
      });
      continue;
    }

    if (cls.status === 'study_material') {
      studyMaterialFiles.push({
        path: relPath, grade: cls.grade, subject: cls.subject, kind: cls.kind, itemCount: items.length,
      });
      fileAuditMap.set(relPath, {
        path: relPath, status: 'study_material', reasonOrFormat: cls.kind,
        gradeKey: cls.isOld ? 'G12_OLD' : cls.grade, subject: cls.subject, topicName: null,
        totalItems: items.length, eligible: 0, duplicate: 0, conflict: 0, invalid: 0, unsupported: 0,
      });
      continue;
    }

    if (cls.status === 'en_qa') {
      const qaCount = items.reduce((sum, unit) => {
        const list = (unit as { items?: unknown[] } | null)?.items;
        return sum + (Array.isArray(list) ? list.length : 0);
      }, 0);
      byGrade.G12.enQa += qaCount;
      unsupportedBreakdown.push({
        format: 'en_qa',
        gradeKey: 'G12',
        subject: 'ENGLISH',
        topicName: 'Q&A (16 units)',
        sourcePath: relPath,
        count: qaCount,
        requiredSupport: 'Open-ended Q&A reading/self-check card UI (16 nested unit objects)',
      });
      fileAuditMap.set(relPath, {
        path: relPath, status: 'unsupported_question_type', reasonOrFormat: 'en_qa',
        gradeKey: 'G12', subject: 'ENGLISH', topicName: 'Q&A',
        totalItems: qaCount, eligible: 0, duplicate: 0, conflict: 0, invalid: 0, unsupported: qaCount,
      });
      continue;
    }

    quizFilesLoaded.push({ relPath, classification: cls, items });
  }

  // Sort quiz files: subsection files BEFORE whole-chapter/_all files; non-typo filenames BEFORE typo aliases
  quizFilesLoaded.sort((a, b) => {
    if (a.classification.isWhole !== b.classification.isWhole) {
      return a.classification.isWhole ? 1 : -1;
    }
    if (a.classification.isTypoAlias !== b.classification.isTypoAlias) {
      return a.classification.isTypoAlias ? 1 : -1;
    }
    return a.relPath.localeCompare(b.relPath);
  });

  type CandidateEntry = {
    relPath: string;
    itemNumber: number;
    sourceUrl: string;
    classification: Extract<FileClassification, { status: 'quiz' }>;
    input: QuestionInput;
    answerText: string;
  };
  const promptGroups = new Map<string, CandidateEntry[]>();

  // Track whole vs subsection valid items per (gradeKey, subject, topicName)
  const scopeStats = new Map<string, {
    gradeKey: BankGradeKey;
    subject: CurriculumSubject;
    topicName: string;
    hasSub: boolean;
    hasWhole: boolean;
    subPrompts: Set<string>;
    subValid: number;
    wholeValid: number;
    wholePrompts: CandidateEntry[];
  }>();

  for (const { relPath, classification: cls, items } of quizFilesLoaded) {
    const url = sourceLink(PINNED_SOURCE_REPOSITORY, sourceCommit, relPath);
    const auditRow: FileAuditSummary = {
      path: relPath,
      status: 'quiz',
      reasonOrFormat: 'mixed',
      gradeKey: cls.gradeKey,
      subject: cls.subject,
      topicName: cls.topicName,
      totalItems: items.length,
      eligible: 0,
      duplicate: 0,
      conflict: 0,
      invalid: 0,
      unsupported: 0,
    };
    let mathShowCount = 0;
    const scopeKey = `${cls.gradeKey}|${cls.subject}|${cls.topicName}`;
    if (!scopeStats.has(scopeKey)) {
      scopeStats.set(scopeKey, {
        gradeKey: cls.gradeKey,
        subject: cls.subject,
        topicName: cls.topicName,
        hasSub: false,
        hasWhole: false,
        subPrompts: new Set(),
        subValid: 0,
        wholeValid: 0,
        wholePrompts: [],
      });
    }
    const sStat = scopeStats.get(scopeKey)!;
    if (cls.isWhole) sStat.hasWhole = true;
    else sStat.hasSub = true;

    for (let idx = 0; idx < items.length; idx++) {
      const raw = items[idx];
      const itemNumber = idx + 1;
      const obj = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : null;
      const rawType = typeof obj?.type === 'string' ? obj.type : '';

      if (rawType === 'math_show') {
        mathShowCount++;
        auditRow.unsupported++;
        byGrade[cls.gradeKey].mathShow++;
        continue;
      }

      const isBlank = rawType === 'blank' || (obj !== null && !('a' in obj) && rawType !== 'mcq' && rawType !== 'tf');
      if (isBlank) {
        byGrade[cls.gradeKey].sourceFillBlank++;
        const converted = convertItem(raw, 'fill_blank', url);
        if ('error' in converted) {
          byGrade[cls.gradeKey].invalidFillBlank++;
          auditRow.invalid++;
          invalidRecords.push({
            gradeKey: cls.gradeKey,
            subject: cls.subject,
            topicName: cls.topicName,
            sourcePath: relPath,
            sourceItemNumber: itemNumber,
            sourceUrl: url,
            rawType: rawType || 'blank',
            isFillBlank: true,
            reason: converted.error,
            promptPreview: typeof obj?.q === 'string' ? obj.q.slice(0, 120) : '',
          });
          continue;
        }
        byGrade[cls.gradeKey].validFillBlank++;
        const pKey = `${scopeKey}|${promptKey(converted.input)}`;
        const entry: CandidateEntry = {
          relPath,
          itemNumber,
          sourceUrl: url,
          classification: cls,
          input: converted.input,
          answerText: converted.input.options
            .filter((o) => o.isCorrect)
            .map((o) => blankAnswerNormalize(o.text))
            .sort()
            .join(' | '),
        };
        if (!promptGroups.has(pKey)) promptGroups.set(pKey, []);
        promptGroups.get(pKey)!.push(entry);

        if (cls.isWhole) {
          sStat.wholeValid++;
          sStat.wholePrompts.push(entry);
        } else {
          sStat.subValid++;
          sStat.subPrompts.add(promptKey(converted.input));
        }
        continue;
      }

      if (rawType !== 'mcq' && rawType !== 'tf') {
        byGrade[cls.gradeKey].sourceMcqTf++;
        byGrade[cls.gradeKey].invalidMcqTf++;
        auditRow.invalid++;
        invalidRecords.push({
          gradeKey: cls.gradeKey,
          subject: cls.subject,
          topicName: cls.topicName,
          sourcePath: relPath,
          sourceItemNumber: itemNumber,
          sourceUrl: url,
          rawType: rawType || 'unknown',
          reason: `Unexpected record type "${rawType}"`,
          promptPreview: typeof obj?.q === 'string' ? obj.q.slice(0, 120) : '',
        });
        continue;
      }

      byGrade[cls.gradeKey].sourceMcqTf++;
      const kind = rawType === 'mcq' ? 'mcq' : 'true_false';
      const converted = convertItem(raw, kind, url);
      if ('error' in converted) {
        byGrade[cls.gradeKey].invalidMcqTf++;
        auditRow.invalid++;
        invalidRecords.push({
          gradeKey: cls.gradeKey,
          subject: cls.subject,
          topicName: cls.topicName,
          sourcePath: relPath,
          sourceItemNumber: itemNumber,
          sourceUrl: url,
          rawType,
          reason: converted.error,
          promptPreview: typeof obj?.q === 'string' ? obj.q.slice(0, 120) : '',
        });
        continue;
      }

      byGrade[cls.gradeKey].validMcqTf++;
      const pKey = `${scopeKey}|${promptKey(converted.input)}`;
      const entry: CandidateEntry = {
        relPath,
        itemNumber,
        sourceUrl: url,
        classification: cls,
        input: converted.input,
        answerText: converted.input.options
          .filter((o) => o.isCorrect)
          .map((o) => canonical(o.text))
          .sort()
          .join(' | '),
      };
      if (!promptGroups.has(pKey)) promptGroups.set(pKey, []);
      promptGroups.get(pKey)!.push(entry);

      if (cls.isWhole) {
        sStat.wholeValid++;
        sStat.wholePrompts.push(entry);
      } else {
        sStat.subValid++;
        sStat.subPrompts.add(promptKey(converted.input));
      }
    }

    if (mathShowCount > 0) {
      unsupportedBreakdown.push({
        format: 'math_show',
        gradeKey: cls.gradeKey,
        subject: cls.subject,
        topicName: cls.topicName,
        sourcePath: relPath,
        count: mathShowCount,
        requiredSupport: 'Worked-math solution reveal UI preserving c (HTML/SVG/LaTeX); omit only e',
      });
    }

    fileAuditMap.set(relPath, auditRow);
  }

  // Deduplicate and quarantine conflicts
  const eligibleQuestions: EligibleQuestion[] = [];
  const conflicts: ConflictGroup[] = [];
  const topicStats = new Map<
    string,
    {
      gradeKey: BankGradeKey;
      schoolGrade: SchoolGrade;
      curriculumSubject: CurriculumSubject;
      subjectName: string;
      topicName: string;
      chapterNumber: number | null;
      eligibleUnique: number;
      eligibleMcq: number;
      eligibleTrueFalse: number;
      eligibleFillBlank: number;
      duplicatesCollapsed: number;
      fillBlankDuplicatesCollapsed: number;
      conflictRows: number;
      fillBlankConflictRows: number;
      invalidRows: number;
      fillBlankInvalidRows: number;
    }
  >();

  const ensureTopicStat = (cls: Extract<FileClassification, { status: 'quiz' }>) => {
    const key = `${cls.gradeKey}|${cls.subject}|${cls.topicName}`;
    if (!topicStats.has(key)) {
      topicStats.set(key, {
        gradeKey: cls.gradeKey,
        schoolGrade: cls.grade,
        curriculumSubject: cls.subject,
        subjectName: cls.subjectName,
        topicName: cls.topicName,
        chapterNumber: cls.chapterNumber,
        eligibleUnique: 0,
        eligibleMcq: 0,
        eligibleTrueFalse: 0,
        eligibleFillBlank: 0,
        duplicatesCollapsed: 0,
        fillBlankDuplicatesCollapsed: 0,
        conflictRows: 0,
        fillBlankConflictRows: 0,
        invalidRows: 0,
        fillBlankInvalidRows: 0,
      });
    }
    return topicStats.get(key)!;
  };

  for (const inv of invalidRecords) {
    const key = `${inv.gradeKey}|${inv.subject}|${inv.topicName}`;
    const existing = topicStats.get(key);
    if (existing) {
      if (inv.isFillBlank) existing.fillBlankInvalidRows++;
      else existing.invalidRows++;
    } else {
      const schoolGrade: SchoolGrade = inv.gradeKey === 'G12_OLD' ? 'G12' : inv.gradeKey;
      topicStats.set(key, {
        gradeKey: inv.gradeKey,
        schoolGrade,
        curriculumSubject: inv.subject,
        subjectName: subjectDisplayName(schoolGrade, inv.subject),
        topicName: inv.topicName,
        chapterNumber: null,
        eligibleUnique: 0,
        eligibleMcq: 0,
        eligibleTrueFalse: 0,
        eligibleFillBlank: 0,
        duplicatesCollapsed: 0,
        fillBlankDuplicatesCollapsed: 0,
        conflictRows: 0,
        fillBlankConflictRows: 0,
        invalidRows: inv.isFillBlank ? 0 : 1,
        fillBlankInvalidRows: inv.isFillBlank ? 1 : 0,
      });
    }
  }

  const conflictScopes = new Map<string, number>();

  for (const [, group] of promptGroups) {
    const primary = group[0]!;
    const cls = primary.classification;
    const tStat = ensureTopicStat(cls);
    const entryType = effectiveType(primary.input);
    const isBlank = entryType === 'FILL_BLANK';
    const distinctAnswers = new Set(group.map((g) => answerKeyFor(g.input)));

    if (distinctAnswers.size > 1) {
      if (isBlank) {
        byGrade[cls.gradeKey].fillBlankConflictGroups++;
        byGrade[cls.gradeKey].fillBlankConflictRows += group.length;
        tStat.fillBlankConflictRows += group.length;
      } else {
        byGrade[cls.gradeKey].conflictGroups++;
        byGrade[cls.gradeKey].conflictRows += group.length;
        tStat.conflictRows += group.length;
      }
      const scopeKey = `${cls.gradeKey}|${cls.subject}|${cls.topicName}`;
      conflictScopes.set(scopeKey, (conflictScopes.get(scopeKey) ?? 0) + 1);
      conflicts.push({
        gradeKey: cls.gradeKey,
        subject: cls.subject,
        topicName: cls.topicName,
        type: entryType,
        prompt: primary.input.prompt,
        entries: group.map((g) => ({
          sourcePath: g.relPath,
          sourceItemNumber: g.itemNumber,
          sourceUrl: g.sourceUrl,
          answerText: g.answerText,
          isWholeSource: g.classification.isWhole,
        })),
      });
      for (const g of group) {
        const fa = fileAuditMap.get(g.relPath);
        if (fa) fa.conflict++;
      }
      continue;
    }

    // Eligible primary
    const tags: string[] = [...primary.input.tags];
    if (cls.isOld) tags.push('past-question');
    if (cls.subsection && !cls.isWhole) {
      const subTag = `subsection:${cls.subsection}`;
      if (subTag.length <= 45) tags.push(subTag);
    }

    const finalInput: QuestionInput = {
      ...primary.input,
      tags,
      references: [primary.sourceUrl],
      explanation: '',
    };

    eligibleQuestions.push({
      gradeKey: cls.gradeKey,
      schoolGrade: cls.grade,
      curriculumSubject: cls.subject,
      applicability: applicabilityFor(cls.subject),
      subjectName: cls.subjectName,
      topicName: cls.topicName,
      chapterNumber: cls.chapterNumber,
      sourcePath: primary.relPath,
      sourceItemNumber: primary.itemNumber,
      sourceUrl: primary.sourceUrl,
      isWholeSource: cls.isWhole,
      subsection: cls.subsection,
      input: finalInput,
    });

    if (isBlank) {
      byGrade[cls.gradeKey].eligibleFillBlank++;
      tStat.eligibleFillBlank++;
    } else {
      byGrade[cls.gradeKey].eligibleUnique++;
      if (finalInput.type === 'SINGLE_CHOICE') byGrade[cls.gradeKey].eligibleMcq++;
      else byGrade[cls.gradeKey].eligibleTrueFalse++;
      tStat.eligibleUnique++;
      if (finalInput.type === 'SINGLE_CHOICE') tStat.eligibleMcq++;
      else tStat.eligibleTrueFalse++;
    }

    const primaryFa = fileAuditMap.get(primary.relPath);
    if (primaryFa) primaryFa.eligible++;

    for (let i = 1; i < group.length; i++) {
      const dup = group[i]!;
      if (isBlank) {
        byGrade[dup.classification.gradeKey].fillBlankDuplicatesCollapsed++;
        tStat.fillBlankDuplicatesCollapsed++;
      } else {
        byGrade[dup.classification.gradeKey].duplicatesCollapsed++;
        tStat.duplicatesCollapsed++;
      }
      const dupFa = fileAuditMap.get(dup.relPath);
      if (dupFa) dupFa.duplicate++;
    }
  }

  // Whole-chapter vs subsection comparison
  const wholeVsSubsection: WholeVsSubsectionComparison[] = [];
  for (const [scopeKey, s] of scopeStats) {
    if (!s.hasSub || !s.hasWhole) continue;
    let matched = 0;
    const wholeAddedSet = new Set<string>();
    for (const wp of s.wholePrompts) {
      const pk = promptKey(wp.input);
      if (s.subPrompts.has(pk)) matched++;
      else wholeAddedSet.add(pk);
    }
    wholeVsSubsection.push({
      gradeKey: s.gradeKey,
      subject: s.subject,
      topicName: s.topicName,
      subsectionItemsValid: s.subValid,
      wholeItemsValid: s.wholeValid,
      wholeMatchedSubsection: matched,
      wholeOnlyAdded: wholeAddedSet.size,
      conflictsInScope: conflictScopes.get(scopeKey) ?? 0,
    });
  }
  wholeVsSubsection.sort((a, b) =>
    `${a.gradeKey}|${a.subject}|${a.topicName}`.localeCompare(`${b.gradeKey}|${b.subject}|${b.topicName}`, 'en', { numeric: true }),
  );

  // Aggregate byGradeSubject
  const byGradeSubjectMap = new Map<string, MigrationManifest['byGradeSubject'][number]>();
  for (const gKey of ['G10', 'G11', 'G12', 'G12_OLD'] as BankGradeKey[]) {
    const schoolGrade: SchoolGrade = gKey === 'G12_OLD' ? 'G12' : gKey;
    for (const sub of ALL_SUBJECTS) {
      byGradeSubjectMap.set(`${gKey}|${sub}`, {
        gradeKey: gKey,
        schoolGrade,
        curriculumSubject: sub,
        subjectName: subjectDisplayName(schoolGrade, sub),
        eligibleUnique: 0,
        eligibleMcq: 0,
        eligibleTrueFalse: 0,
        eligibleFillBlank: 0,
        duplicatesCollapsed: 0,
        fillBlankDuplicatesCollapsed: 0,
        conflictRows: 0,
        fillBlankConflictRows: 0,
        invalidRows: 0,
        fillBlankInvalidRows: 0,
        mathShow: 0,
        enQa: 0,
      });
    }
  }
  for (const t of topicStats.values()) {
    const row = byGradeSubjectMap.get(`${t.gradeKey}|${t.curriculumSubject}`)!;
    row.eligibleUnique += t.eligibleUnique;
    row.eligibleMcq += t.eligibleMcq;
    row.eligibleTrueFalse += t.eligibleTrueFalse;
    row.eligibleFillBlank += t.eligibleFillBlank;
    row.duplicatesCollapsed += t.duplicatesCollapsed;
    row.fillBlankDuplicatesCollapsed += t.fillBlankDuplicatesCollapsed;
    row.conflictRows += t.conflictRows;
    row.fillBlankConflictRows += t.fillBlankConflictRows;
    row.invalidRows += t.invalidRows;
    row.fillBlankInvalidRows += t.fillBlankInvalidRows;
  }
  for (const u of unsupportedBreakdown) {
    const row = byGradeSubjectMap.get(`${u.gradeKey}|${u.subject}`)!;
    if (u.format === 'math_show') row.mathShow += u.count;
    else if (u.format === 'en_qa') row.enQa += u.count;
  }

  const gradeKeys: BankGradeKey[] = ['G10', 'G11', 'G12', 'G12_OLD'];
  const mcqTfEligibleUnique = gradeKeys.reduce((s, k) => s + byGrade[k].eligibleUnique, 0);
  const fillBlankEligibleUnique = gradeKeys.reduce((s, k) => s + byGrade[k].eligibleFillBlank, 0);
  const totals = {
    filesTotal: quizFiles.length,
    excludedFiles: excludedFiles.length,
    studyMaterialFiles: studyMaterialFiles.length,
    studyMaterialItems: studyMaterialFiles.reduce((s, x) => s + x.itemCount, 0),
    mcqTfSourceRows: gradeKeys.reduce((s, k) => s + byGrade[k].sourceMcqTf, 0),
    mcqTfValidRows: gradeKeys.reduce((s, k) => s + byGrade[k].validMcqTf, 0),
    mcqTfInvalidRows: gradeKeys.reduce((s, k) => s + byGrade[k].invalidMcqTf, 0),
    mcqTfEligibleUnique,
    mcqTfDuplicatesCollapsed: gradeKeys.reduce((s, k) => s + byGrade[k].duplicatesCollapsed, 0),
    mcqTfConflictGroups: gradeKeys.reduce((s, k) => s + byGrade[k].conflictGroups, 0),
    mcqTfConflictRows: gradeKeys.reduce((s, k) => s + byGrade[k].conflictRows, 0),
    fillBlankSourceRows: gradeKeys.reduce((s, k) => s + byGrade[k].sourceFillBlank, 0),
    fillBlankValidRows: gradeKeys.reduce((s, k) => s + byGrade[k].validFillBlank, 0),
    fillBlankInvalidRows: gradeKeys.reduce((s, k) => s + byGrade[k].invalidFillBlank, 0),
    fillBlankEligibleUnique,
    fillBlankDuplicatesCollapsed: gradeKeys.reduce((s, k) => s + byGrade[k].fillBlankDuplicatesCollapsed, 0),
    fillBlankConflictGroups: gradeKeys.reduce((s, k) => s + byGrade[k].fillBlankConflictGroups, 0),
    fillBlankConflictRows: gradeKeys.reduce((s, k) => s + byGrade[k].fillBlankConflictRows, 0),
    totalEligibleUnique: mcqTfEligibleUnique + fillBlankEligibleUnique,
    unsupportedMathShowRows: gradeKeys.reduce((s, k) => s + byGrade[k].mathShow, 0),
    unsupportedEnQaRows: gradeKeys.reduce((s, k) => s + byGrade[k].enQa, 0),
  };

  return {
    generatedAt: new Date().toISOString(),
    sourceDirectory: sourceDir,
    sourceRepository: PINNED_SOURCE_REPOSITORY,
    sourceCommit,
    pinnedCommitMatches: sourceCommit === PINNED_SOURCE_COMMIT,
    totals,
    byGrade,
    byGradeSubject: [...byGradeSubjectMap.values()],
    byTopic: [...topicStats.values()].sort((a, b) =>
      `${a.gradeKey}|${a.curriculumSubject}|${a.chapterNumber ?? 999}|${a.topicName}`.localeCompare(
        `${b.gradeKey}|${b.curriculumSubject}|${b.chapterNumber ?? 999}|${b.topicName}`,
        'en',
        { numeric: true },
      ),
    ),
    excludedFiles,
    studyMaterialFiles,
    unsupportedBreakdown,
    wholeVsSubsection,
    conflicts,
    invalidRecords,
    files: [...fileAuditMap.values()].sort((a, b) => a.path.localeCompare(b.path)),
    eligibleQuestions,
  };
}

export function renderManifestMarkdown(manifest: MigrationManifest): string {
  const { totals: t } = manifest;
  const lines: string[] = [
    '# Reed Question-Bank Dry-Run Manifest',
    '',
    `- **Generated at**: ${manifest.generatedAt}`,
    `- **Source repository**: ${manifest.sourceRepository}`,
    `- **Source commit**: \`${manifest.sourceCommit}\` (pinned match: ${manifest.pinnedCommitMatches})`,
    `- **Explanations**: Omitted (\`explanation: ""\`)`,
    '',
    '## Reconciliation Summary (MCQ + True/False)',
    '',
    '| Metric | Count |',
    '| --- | ---: |',
    `| Source MCQ + True/False rows | ${t.mcqTfSourceRows.toLocaleString('en-US')} |`,
    `| Passed Reed validator | ${t.mcqTfValidRows.toLocaleString('en-US')} |`,
    `| Invalid rows (quarantined) | ${t.mcqTfInvalidRows.toLocaleString('en-US')} |`,
    `| **Eligible unique questions** | **${t.mcqTfEligibleUnique.toLocaleString('en-US')}** |`,
    `| Exact duplicates collapsed | ${t.mcqTfDuplicatesCollapsed.toLocaleString('en-US')} |`,
    `| Conflicting answer rows quarantined (${t.mcqTfConflictGroups} groups) | ${t.mcqTfConflictRows.toLocaleString('en-US')} |`,
    '| Reconciliation check (`unique + dup + conflict + invalid`) | ' + `${(t.mcqTfEligibleUnique + t.mcqTfDuplicatesCollapsed + t.mcqTfConflictRows + t.mcqTfInvalidRows).toLocaleString('en-US')} |`,
    '',
    '## Reconciliation Summary (Fill-in-the-Blank)',
    '',
    '| Metric | Count |',
    '| --- | ---: |',
    `| Source Fill-in-the-Blank rows | ${t.fillBlankSourceRows.toLocaleString('en-US')} |`,
    `| Passed Reed validator | ${t.fillBlankValidRows.toLocaleString('en-US')} |`,
    `| Invalid rows (quarantined) | ${t.fillBlankInvalidRows.toLocaleString('en-US')} |`,
    `| **Eligible unique Fill-Blank questions** | **${t.fillBlankEligibleUnique.toLocaleString('en-US')}** |`,
    `| Exact duplicates collapsed | ${t.fillBlankDuplicatesCollapsed.toLocaleString('en-US')} |`,
    `| Conflicting answer rows quarantined (${t.fillBlankConflictGroups} groups) | ${t.fillBlankConflictRows.toLocaleString('en-US')} |`,
    '| Reconciliation check (`unique + dup + conflict + invalid`) | ' + `${(t.fillBlankEligibleUnique + t.fillBlankDuplicatesCollapsed + t.fillBlankConflictRows + t.fillBlankInvalidRows).toLocaleString('en-US')} |`,
    `| **Total eligible unique questions (MCQ/TF + Fill-Blank)** | **${t.totalEligibleUnique.toLocaleString('en-US')}** |`,
    '',
    '## By Grade',
    '',
    '| Grade | Source MCQ/TF | Eligible MCQ/TF | MCQ | True/False | MCQ/TF Dups | MCQ/TF Conflicts (Groups) | Source Fill-Blank | Eligible Fill-Blank | Fill-Blank Dups | Fill-Blank Conflicts (Groups) | Fill-Blank Invalid | Math Show (Unsupported) | EN Q&A (Unsupported) |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
  ];

  for (const g of ['G10', 'G11', 'G12', 'G12_OLD'] as BankGradeKey[]) {
    const r = manifest.byGrade[g];
    lines.push(
      `| ${g} | ${r.sourceMcqTf} | ${r.eligibleUnique} | ${r.eligibleMcq} | ${r.eligibleTrueFalse} | ${r.duplicatesCollapsed} | ${r.conflictRows} (${r.conflictGroups}) | ${r.sourceFillBlank} | ${r.eligibleFillBlank} | ${r.fillBlankDuplicatesCollapsed} | ${r.fillBlankConflictRows} (${r.fillBlankConflictGroups}) | ${r.invalidFillBlank} | ${r.mathShow} | ${r.enQa} |`,
    );
  }

  lines.push('', '## By Grade & Subject (Eligible Unique + Unsupported Counts)', '');
  lines.push('| Grade | Subject | Eligible MCQ/TF | MCQ | TF | Eligible Fill-Blank | MCQ/TF Dups | Fill-Blank Dups | Conflicts | Invalid | Math Show | EN Q&A |');
  lines.push('| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
  for (const row of manifest.byGradeSubject) {
    lines.push(
      `| ${row.gradeKey} | ${row.subjectName} | ${row.eligibleUnique} | ${row.eligibleMcq} | ${row.eligibleTrueFalse} | ${row.eligibleFillBlank} | ${row.duplicatesCollapsed} | ${row.fillBlankDuplicatesCollapsed} | ${row.conflictRows + row.fillBlankConflictRows} | ${row.invalidRows + row.fillBlankInvalidRows} | ${row.mathShow} | ${row.enQa} |`,
    );
  }

  lines.push('', `## Conflicting Answer Groups (${manifest.conflicts.length})`, '');
  for (const [index, c] of manifest.conflicts.entries()) {
    lines.push(`### Conflict ${index + 1}: ${c.gradeKey} ${c.subject} / ${c.topicName} (${c.type})`);
    lines.push(`- Prompt: ${c.prompt}`);
    for (const e of c.entries) {
      lines.push(`  - \`${e.sourcePath}#${e.sourceItemNumber}\` -> **${e.answerText}**`);
    }
    lines.push('');
  }

  lines.push('', `## Invalid MCQ/True-False Rows (${manifest.invalidRecords.length})`, '');
  lines.push('| Grade | File | Item # | Type | Reason | Prompt |');
  lines.push('| --- | --- | ---: | --- | --- | --- |');
  for (const inv of manifest.invalidRecords) {
    lines.push(`| ${inv.gradeKey} | \`${inv.sourcePath}\` | ${inv.sourceItemNumber} | ${inv.rawType} | ${inv.reason} | ${inv.promptPreview.replace(/\|/g, '\\|')} |`);
  }

  lines.push('', `## Excluded Files (${manifest.excludedFiles.length})`, '');
  const excludedByReason = new Map<string, { files: number; items: number }>();
  for (const ex of manifest.excludedFiles) {
    const prev = excludedByReason.get(ex.reason) ?? { files: 0, items: 0 };
    prev.files++;
    prev.items += ex.itemCount;
    excludedByReason.set(ex.reason, prev);
  }
  lines.push('| Reason | Files | Items |');
  lines.push('| --- | ---: | ---: |');
  for (const [reason, stats] of excludedByReason) {
    lines.push(`| ${reason} | ${stats.files} | ${stats.items} |`);
  }

  lines.push('', '## Unsupported Question Types (Deferred — Not Imported)', '');
  lines.push(`- **Worked Math (\`type: "math_show"\`)**: **${t.unsupportedMathShowRows.toLocaleString('en-US')}** rows. Needs worked-solution reveal UI supporting HTML, inline SVG diagrams, and LaTeX math stored in \`c\` (preserving \`c\` while omitting \`e\`).`);
  lines.push(`- **English Q&A (\`quizzes/en_qa.json\`)**: **${t.unsupportedEnQaRows.toLocaleString('en-US')}** questions inside 16 units. Needs open-response / model-answer reveal UI.`);
  lines.push(`- **Study Material (Definitions, Formulas, Key Terms, Dialogues)**: **${t.studyMaterialFiles}** files / **${t.studyMaterialItems.toLocaleString('en-US')}** items.`);

  lines.push('', `## Whole-Chapter vs Subsection Reconciliation (${manifest.wholeVsSubsection.length} scopes)`, '');
  lines.push('| Grade | Subject | Topic | Subsection Valid | Whole Valid | Whole Matched in Subsections | Whole-Only Added | Conflicts |');
  lines.push('| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |');
  for (const w of manifest.wholeVsSubsection) {
    lines.push(`| ${w.gradeKey} | ${w.subject} | ${w.topicName} | ${w.subsectionItemsValid} | ${w.wholeItemsValid} | ${w.wholeMatchedSubsection} | ${w.wholeOnlyAdded} | ${w.conflictsInScope} |`);
  }

  return lines.join('\n') + '\n';
}

export { ALL_GRADES, ALL_SUBJECTS };
