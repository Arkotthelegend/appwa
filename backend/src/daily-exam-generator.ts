import { Inject, Injectable } from '@nestjs/common';
import { createHash, randomInt } from 'node:crypto';
import {
  CurriculumSubject,
  DailyExamOccurrenceStatus,
  Prisma,
  SchoolGrade,
} from '@prisma/client';
import { ALL_CURRICULUM_SUBJECTS, COMMON_CURRICULUM_SUBJECTS, SCHOOL_GRADES } from './curriculum';
import {
  gradeLabelEn,
  requiredPerCurriculumSubject,
  resolveSubjectAllocation,
  slotSequenceFromAllocation,
  yangonWindowForDate,
  type DailyExamSlot,
  type SubjectAllocationMap,
} from './daily-exam-rules';
import { Database } from './database';

type EligibleCandidateRow = {
  revisionId: string;
  questionId: string;
  curriculumSubject: CurriculumSubject;
  lastUsedAt: Date | null;
};

type EligibleCountRow = {
  schoolGrade: SchoolGrade;
  curriculumSubject: CurriculumSubject;
  available: number;
};

export type SubjectReadinessRow = {
  curriculumSubject: CurriculumSubject;
  available: number;
  required: number;
  missing: number;
};

export type GradeReadinessReport = {
  schoolGrade: SchoolGrade;
  ready: boolean;
  subjects: SubjectReadinessRow[];
  warnings: string[];
};

function cryptoShuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    const tmp = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = tmp;
  }
  return copy;
}

@Injectable()
export class DailyExamGenerator {
  constructor(@Inject(Database) private readonly db: Database) {}

  async eligibleByGrade(
    tx: Prisma.TransactionClient,
    schoolGrade: SchoolGrade,
  ): Promise<Map<CurriculumSubject, EligibleCandidateRow[]>> {
    const rows = await tx.$queryRaw<EligibleCandidateRow[]>`
      WITH usage AS (
        SELECT dpi."revisionId", max(p."generatedAt") AS "lastUsedAt"
        FROM "DailyExamPaperItem" dpi
        JOIN "DailyExamPaper" p ON p.id = dpi."paperId"
        GROUP BY dpi."revisionId"
      )
      SELECT
        r.id AS "revisionId",
        q.id AS "questionId",
        s."curriculumSubject" AS "curriculumSubject",
        u."lastUsedAt" AS "lastUsedAt"
      FROM "Question" q
      JOIN "QuestionRevision" r ON r.id = q."publishedRevisionId"
      JOIN "Topic" t ON t.id = r."topicId"
      JOIN "Subject" s ON s.id = t."subjectId"
      JOIN LATERAL (
        SELECT
          count(*)::int AS total_options,
          count(*) FILTER (WHERE o."isCorrect")::int AS correct_options
        FROM "QuestionOption" o
        WHERE o."revisionId" = r.id
      ) opt ON opt.total_options >= 2 AND opt.correct_options = 1
      LEFT JOIN usage u ON u."revisionId" = r.id
      WHERE q."rankedOnly" = false
        AND r.status = 'PUBLISHED'
        AND r."approvedAt" IS NOT NULL
        AND r."reviewerId" IS NOT NULL
        AND r.type = 'SINGLE_CHOICE'
        AND NOT ('fill-blank' = ANY(r.tags))
        AND s."schoolGrade" = ${schoolGrade}::"SchoolGrade"
        AND s."curriculumSubject" IS NOT NULL
    `;

    const grouped = new Map<CurriculumSubject, EligibleCandidateRow[]>();
    for (const sub of ALL_CURRICULUM_SUBJECTS) grouped.set(sub, []);
    for (const row of rows) {
      grouped.get(row.curriculumSubject)?.push(row);
    }
    return grouped;
  }

  private async eligibleCountsByGrade(
    tx: Prisma.TransactionClient,
  ): Promise<Map<SchoolGrade, Map<CurriculumSubject, number>>> {
    const rows = await tx.$queryRaw<EligibleCountRow[]>`
      SELECT
        s."schoolGrade" AS "schoolGrade",
        s."curriculumSubject" AS "curriculumSubject",
        count(*)::int AS "available"
      FROM "Question" q
      JOIN "QuestionRevision" r ON r.id = q."publishedRevisionId"
      JOIN "Topic" t ON t.id = r."topicId"
      JOIN "Subject" s ON s.id = t."subjectId"
      JOIN LATERAL (
        SELECT
          count(*)::int AS total_options,
          count(*) FILTER (WHERE o."isCorrect")::int AS correct_options
        FROM "QuestionOption" o
        WHERE o."revisionId" = r.id
      ) opt ON opt.total_options >= 2 AND opt.correct_options = 1
      WHERE q."rankedOnly" = false
        AND r.status = 'PUBLISHED'
        AND r."approvedAt" IS NOT NULL
        AND r."reviewerId" IS NOT NULL
        AND r.type = 'SINGLE_CHOICE'
        AND NOT ('fill-blank' = ANY(r.tags))
        AND s."schoolGrade" IS NOT NULL
        AND s."curriculumSubject" IS NOT NULL
      GROUP BY s."schoolGrade", s."curriculumSubject"
    `;

    const countsByGrade = new Map<SchoolGrade, Map<CurriculumSubject, number>>();
    for (const grade of SCHOOL_GRADES) {
      countsByGrade.set(grade, new Map());
    }
    for (const row of rows) {
      countsByGrade.get(row.schoolGrade)?.set(row.curriculumSubject, row.available);
    }
    return countsByGrade;
  }

  async checkReadiness(
    tx: Prisma.TransactionClient,
    questionCount: number,
    eventDate: string,
    customAllocation?: unknown,
  ): Promise<{ eventDate: string; questionCount: number; allocation: SubjectAllocationMap; grades: GradeReadinessReport[] }> {
    const allocation = resolveSubjectAllocation(questionCount, eventDate, customAllocation);
    const required = requiredPerCurriculumSubject(allocation);
    const countsByGrade = await this.eligibleCountsByGrade(tx);
    const grades: GradeReadinessReport[] = [];

    for (const schoolGrade of SCHOOL_GRADES) {
      const grouped = countsByGrade.get(schoolGrade);
      const subjects: SubjectReadinessRow[] = ALL_CURRICULUM_SUBJECTS.map((sub) => {
        const available = grouped?.get(sub) ?? 0;
        const req = required[sub];
        return {
          curriculumSubject: sub,
          available,
          required: req,
          missing: Math.max(0, req - available),
        };
      });
      const warnings = subjects
        .filter((row) => row.missing > 0)
        .map(
          (row) =>
            `${gradeLabelEn(schoolGrade)} ${row.curriculumSubject} requires ${row.missing} additional eligible MCQ${row.missing === 1 ? '' : 's'}.`,
        );
      grades.push({
        schoolGrade,
        ready: warnings.length === 0,
        subjects,
        warnings,
      });
    }

    return { eventDate, questionCount, allocation, grades };
  }

  async prepareGradeOccurrence(
    tx: Prisma.TransactionClient,
    eventDate: string,
    schoolGrade: SchoolGrade,
    config: {
      version: number;
      timezone: string;
      startMinuteOfDay: number;
      entryWindowSeconds: number;
      durationSeconds: number;
      questionCount: number;
      subjectAllocation?: unknown;
      correctPoints: number;
      incorrectPoints: number;
      unansweredPoints: number;
    },
    now: Date,
    forceRetry = false,
  ) {
    const existing = await tx.dailyExamOccurrence.findUnique({
      where: { eventDate_schoolGrade: { eventDate, schoolGrade } },
      include: { papers: true },
    });

    if (
      existing &&
      (existing.status === 'SCHEDULED' ||
        existing.status === 'OPEN' ||
        existing.status === 'ENTRY_CLOSED' ||
        existing.status === 'FINALIZING' ||
        existing.status === 'COMPLETED' ||
        existing.status === 'CANCELLED')
    ) {
      return existing;
    }

    const window = yangonWindowForDate(
      eventDate,
      config.startMinuteOfDay,
      config.entryWindowSeconds,
      config.durationSeconds,
    );

    if (existing && existing.status === 'UNAVAILABLE' && !forceRetry && now.getTime() >= window.startsAt.getTime()) {
      return existing;
    }

    const allocation = resolveSubjectAllocation(config.questionCount, eventDate, config.subjectAllocation);
    const required = requiredPerCurriculumSubject(allocation);
    const scoring = {
      correct: config.correctPoints,
      incorrect: config.incorrectPoints,
      unanswered: config.unansweredPoints,
    };

    const grouped = await this.eligibleByGrade(tx, schoolGrade);
    const missingWarnings: string[] = [];
    for (const sub of ALL_CURRICULUM_SUBJECTS) {
      const avail = grouped.get(sub)?.length ?? 0;
      const req = required[sub];
      if (avail < req) {
        const diff = req - avail;
        missingWarnings.push(
          `${gradeLabelEn(schoolGrade)} ${sub} requires ${diff} additional eligible MCQ${diff === 1 ? '' : 's'}.`,
        );
      }
    }

    if (missingWarnings.length > 0) {
      const unavailableData = {
        status: DailyExamOccurrenceStatus.UNAVAILABLE,
        configVersion: config.version,
        timezone: config.timezone,
        startsAt: window.startsAt,
        entryClosesAt: window.entryClosesAt,
        endsAt: window.endsAt,
        durationSeconds: config.durationSeconds,
        questionCount: config.questionCount,
        scoring: scoring as Prisma.InputJsonValue,
        subjectAllocation: allocation as Prisma.InputJsonValue,
        unavailableReason: missingWarnings.join(' '),
      };
      if (existing) {
        return tx.dailyExamOccurrence.update({
          where: { id: existing.id },
          data: unavailableData,
          include: { papers: true },
        });
      }
      return tx.dailyExamOccurrence.create({
        data: { eventDate, schoolGrade, ...unavailableData },
        include: { papers: true },
      });
    }

    // Select least-recently-used revisions per subject, randomized among equal recency via cryptoShuffle.
    const selectedBySubject = new Map<CurriculumSubject, EligibleCandidateRow[]>();
    for (const sub of ALL_CURRICULUM_SUBJECTS) {
      const pool = cryptoShuffle(grouped.get(sub) ?? []);
      pool.sort((a, b) => {
        const at = a.lastUsedAt?.getTime() ?? 0;
        const bt = b.lastUsedAt?.getTime() ?? 0;
        return at - bt;
      });
      selectedBySubject.set(sub, pool.slice(0, required[sub]));
    }

    // Shuffle the 6-subject slot sequence once for this grade & date so BIO & ECO share identical positions.
    const slotOrder = cryptoShuffle(slotSequenceFromAllocation(allocation));
    const commonCursors: Record<string, number> = {};
    for (const sub of COMMON_CURRICULUM_SUBJECTS) commonCursors[sub] = 0;
    let electiveIndex = 0;

    const bioItems: { position: number; revisionId: string; curriculumSubject: CurriculumSubject }[] = [];
    const ecoItems: { position: number; revisionId: string; curriculumSubject: CurriculumSubject }[] = [];

    slotOrder.forEach((slot: DailyExamSlot, position: number) => {
      if (slot === 'ELECTIVE') {
        const bioCandidate = selectedBySubject.get('BIOLOGY')![electiveIndex]!;
        const ecoCandidate = selectedBySubject.get('ECONOMICS')![electiveIndex]!;
        electiveIndex += 1;
        bioItems.push({ position, revisionId: bioCandidate.revisionId, curriculumSubject: 'BIOLOGY' });
        ecoItems.push({ position, revisionId: ecoCandidate.revisionId, curriculumSubject: 'ECONOMICS' });
      } else {
        const idx = commonCursors[slot]!;
        commonCursors[slot] = idx + 1;
        const sharedCandidate = selectedBySubject.get(slot)![idx]!;
        bioItems.push({ position, revisionId: sharedCandidate.revisionId, curriculumSubject: slot });
        ecoItems.push({ position, revisionId: sharedCandidate.revisionId, curriculumSubject: slot });
      }
    });

    const paperChecksum = (items: typeof bioItems) =>
      createHash('sha256')
        .update(JSON.stringify(items.map((item) => [item.position, item.revisionId, item.curriculumSubject])))
        .digest('hex');

    const occurrenceData = {
      status: DailyExamOccurrenceStatus.SCHEDULED,
      configVersion: config.version,
      timezone: config.timezone,
      startsAt: window.startsAt,
      entryClosesAt: window.entryClosesAt,
      endsAt: window.endsAt,
      durationSeconds: config.durationSeconds,
      questionCount: config.questionCount,
      scoring: scoring as Prisma.InputJsonValue,
      subjectAllocation: allocation as Prisma.InputJsonValue,
      unavailableReason: null,
    };

    const occurrence = existing
      ? await tx.dailyExamOccurrence.update({ where: { id: existing.id }, data: occurrenceData })
      : await tx.dailyExamOccurrence.create({ data: { eventDate, schoolGrade, ...occurrenceData } });

    await tx.dailyExamPaper.create({
      data: {
        occurrenceId: occurrence.id,
        schoolGrade,
        subjectCombination: 'BIO',
        checksum: paperChecksum(bioItems),
        generatedAt: now,
        items: { create: bioItems },
      },
    });
    await tx.dailyExamPaper.create({
      data: {
        occurrenceId: occurrence.id,
        schoolGrade,
        subjectCombination: 'ECO',
        checksum: paperChecksum(ecoItems),
        generatedAt: now,
        items: { create: ecoItems },
      },
    });

    return tx.dailyExamOccurrence.findUniqueOrThrow({
      where: { id: occurrence.id },
      include: { papers: true },
    });
  }
}
