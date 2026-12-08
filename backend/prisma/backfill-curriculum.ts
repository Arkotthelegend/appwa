import 'dotenv/config';
import {
  CurriculumApplicability,
  CurriculumSubject,
  PrismaClient,
  SchoolGrade,
} from '@prisma/client';

export type BackfillClassification =
  | 'already_mapped'
  | 'mappable'
  | 'ambiguous'
  | 'conflict'
  | 'unmapped';

export interface SubjectBackfillItem {
  subjectId: string;
  name: string;
  classification: BackfillClassification;
  proposedGrade: SchoolGrade | null;
  proposedSubject: CurriculumSubject | null;
  proposedApplicability: CurriculumApplicability | null;
  reason: string;
}

export interface BackfillReport {
  mode: 'dry-run' | 'apply';
  totalSubjects: number;
  counts: Record<BackfillClassification, number>;
  appliedCount: number;
  items: SubjectBackfillItem[];
}

export function applicabilityForSubject(subject: CurriculumSubject): CurriculumApplicability {
  if (subject === 'BIOLOGY') return 'BIO';
  if (subject === 'ECONOMICS') return 'ECO';
  return 'COMMON';
}

export function inferGrade(raw: string): SchoolGrade | null {
  const normalized = raw.trim().toLowerCase();
  if (/\b(?:grade[\s_-]*10|g[\s_-]*10|10)\b/.test(normalized)) return 'G10';
  if (/\b(?:grade[\s_-]*11|g[\s_-]*11|11)\b/.test(normalized)) return 'G11';
  if (/\b(?:grade[\s_-]*12|g[\s_-]*12|12)\b/.test(normalized)) return 'G12';
  if (normalized.includes('၁၀')) return 'G10';
  if (normalized.includes('၁၁')) return 'G11';
  if (normalized.includes('၁၂')) return 'G12';
  return null;
}

export function inferCurriculumSubject(raw: string): CurriculumSubject | null {
  const normalized = raw.trim().toLowerCase();
  if (normalized.includes('myanmar') || normalized.includes('မြန်မာ')) return 'MYANMAR';
  if (normalized.includes('english') || normalized.includes('အင်္ဂလိပ်')) return 'ENGLISH';
  if (normalized.includes('math') || normalized.includes('သင်္ချာ')) return 'MATHEMATICS';
  if (normalized.includes('phys') || normalized.includes('ရူပ')) return 'PHYSICS';
  if (normalized.includes('chem') || normalized.includes('ဓာတု')) return 'CHEMISTRY';
  if (normalized.includes('bio') || normalized.includes('ဇီဝ')) return 'BIOLOGY';
  if (normalized.includes('econ') || normalized.includes('ဘောဂ')) return 'ECONOMICS';
  return null;
}

export async function runCurriculumBackfill(
  db: PrismaClient,
  apply: boolean,
): Promise<BackfillReport> {
  const subjects = await db.subject.findMany({
    orderBy: { name: 'asc' },
    include: {
      questionImports: {
        select: { grade: true, sourceSubject: true },
      },
    },
  });

  const claimedSlots = new Set<string>();
  for (const s of subjects) {
    if (s.schoolGrade && s.curriculumSubject) {
      claimedSlots.add(`${s.schoolGrade}:${s.curriculumSubject}`);
    }
  }

  const items: SubjectBackfillItem[] = [];
  const counts: Record<BackfillClassification, number> = {
    already_mapped: 0,
    mappable: 0,
    ambiguous: 0,
    conflict: 0,
    unmapped: 0,
  };
  let appliedCount = 0;

  for (const s of subjects) {
    if (s.schoolGrade && s.curriculumSubject && s.applicability) {
      counts.already_mapped += 1;
      items.push({
        subjectId: s.id,
        name: s.name,
        classification: 'already_mapped',
        proposedGrade: s.schoolGrade,
        proposedSubject: s.curriculumSubject,
        proposedApplicability: s.applicability,
        reason: 'Already mapped',
      });
      continue;
    }

    const gradeCandidates = new Set<SchoolGrade>();
    const subjectCandidates = new Set<CurriculumSubject>();

    const fromNameGrade = inferGrade(s.name);
    if (fromNameGrade) gradeCandidates.add(fromNameGrade);
    const fromNameSubject = inferCurriculumSubject(s.name);
    if (fromNameSubject) subjectCandidates.add(fromNameSubject);

    for (const imp of s.questionImports) {
      const g = inferGrade(imp.grade);
      if (g) gradeCandidates.add(g);
      const sub = inferCurriculumSubject(imp.sourceSubject);
      if (sub) subjectCandidates.add(sub);
    }

    if (gradeCandidates.size > 1 || subjectCandidates.size > 1) {
      counts.ambiguous += 1;
      items.push({
        subjectId: s.id,
        name: s.name,
        classification: 'ambiguous',
        proposedGrade: null,
        proposedSubject: null,
        proposedApplicability: null,
        reason: `Multiple candidates detected: grades=[${[...gradeCandidates].join(',')}], subjects=[${[...subjectCandidates].join(',')}]`,
      });
      continue;
    }

    if (gradeCandidates.size === 0 || subjectCandidates.size === 0) {
      counts.unmapped += 1;
      items.push({
        subjectId: s.id,
        name: s.name,
        classification: 'unmapped',
        proposedGrade: [...gradeCandidates][0] ?? null,
        proposedSubject: [...subjectCandidates][0] ?? null,
        proposedApplicability: null,
        reason: 'Insufficient metadata to infer both SchoolGrade and CurriculumSubject',
      });
      continue;
    }

    const proposedGrade = [...gradeCandidates][0]!;
    const proposedSubject = [...subjectCandidates][0]!;
    const proposedApplicability = applicabilityForSubject(proposedSubject);
    const slotKey = `${proposedGrade}:${proposedSubject}`;

    if (claimedSlots.has(slotKey)) {
      counts.conflict += 1;
      items.push({
        subjectId: s.id,
        name: s.name,
        classification: 'conflict',
        proposedGrade,
        proposedSubject,
        proposedApplicability,
        reason: `Target slot ${slotKey} is already assigned to another subject`,
      });
      continue;
    }

    claimedSlots.add(slotKey);
    counts.mappable += 1;

    if (apply) {
      await db.subject.update({
        where: { id: s.id },
        data: {
          schoolGrade: proposedGrade,
          curriculumSubject: proposedSubject,
          applicability: proposedApplicability,
        },
      });
      appliedCount += 1;
    }

    items.push({
      subjectId: s.id,
      name: s.name,
      classification: 'mappable',
      proposedGrade,
      proposedSubject,
      proposedApplicability,
      reason: apply ? 'Applied mapping' : 'Ready to apply',
    });
  }

  return {
    mode: apply ? 'apply' : 'dry-run',
    totalSubjects: subjects.length,
    counts,
    appliedCount,
    items,
  };
}

if (require.main === module) {
  const apply = process.argv.includes('--apply');
  const db = new PrismaClient();
  runCurriculumBackfill(db, apply)
    .then((report) => {
      console.log(JSON.stringify(report, null, 2));
    })
    .catch((error: unknown) => {
      console.error('Curriculum backfill failed:', error instanceof Error ? error.message : error);
      process.exitCode = 1;
    })
    .finally(() => db.$disconnect());
}
