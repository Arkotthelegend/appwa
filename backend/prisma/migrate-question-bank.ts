import 'dotenv/config';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { Prisma, PrismaClient, type QuestionType } from '@prisma/client';
import {
  ALL_GRADES,
  ALL_SUBJECTS,
  PINNED_SOURCE_COMMIT,
  buildDryRunManifest,
  renderManifestMarkdown,
  subjectDisplayName,
  type BankGradeKey,
  type EligibleQuestion,
  type MigrationManifest,
} from '../src/question-bank-migration';
import { applicabilityFor } from '../src/curriculum';
import { blankAnswerNormalize, effectiveType, FILL_BLANK_TAG } from '../src/github-import-content';

const DEFAULT_SOURCE_DIR = 'C:\\Users\\stephen\\Documents\\ChatGPT\\New project\\reference';

type CliArgs = {
  sourceDir: string;
  manifestPath?: string;
  dryRun: boolean;
  inspectDb: boolean;
  reset: boolean;
  confirmReset: boolean;
  apply: boolean;
  publish: boolean;
  onlyFillBlank: boolean;
  actorId?: string;
};

function parseArgs(argv: string[]): CliArgs {
  const args: CliArgs = {
    sourceDir: DEFAULT_SOURCE_DIR,
    dryRun: false,
    inspectDb: false,
    reset: false,
    confirmReset: false,
    apply: false,
    publish: false,
    onlyFillBlank: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i]!;
    if (token === '--source' && argv[i + 1]) args.sourceDir = argv[++i]!;
    else if (token === '--manifest' && argv[i + 1]) args.manifestPath = argv[++i]!;
    else if (token === '--actor-id' && argv[i + 1]) args.actorId = argv[++i]!;
    else if (token === '--dry-run') args.dryRun = true;
    else if (token === '--inspect-db') args.inspectDb = true;
    else if (token === '--reset') args.reset = true;
    else if (token === '--confirm-reset') args.confirmReset = true;
    else if (token === '--apply') args.apply = true;
    else if (token === '--publish') args.publish = true;
    else if (token === '--only-fill-blank') args.onlyFillBlank = true;
    else throw new Error(`Unknown or incomplete flag: ${token}`);
  }
  if (!args.reset && !args.apply) args.dryRun = true;
  if (args.dryRun && (args.reset || args.apply || args.publish || args.confirmReset)) {
    throw new Error('Dry runs cannot be combined with reset, apply or publish flags');
  }
  if (args.onlyFillBlank && args.reset) {
    throw new Error('--only-fill-blank cannot be combined with --reset');
  }
  if (args.reset && !args.confirmReset) {
    throw new Error('Refusing reset without both --reset and --confirm-reset');
  }
  if (args.reset && (!args.apply || !args.publish)) {
    throw new Error('Reset requires --apply and --publish to replace the cleared bank');
  }
  if (args.manifestPath && !/\.json$/i.test(args.manifestPath)) {
    throw new Error('--manifest requires a .json output path');
  }
  return args;
}

type DbSnapshot = {
  meta: { database: string; schema: string };
  questionDependent: Record<string, number>;
  preserved: Record<string, number>;
  scopedEntitlements: Array<{ id: string; scope: string; scopeKey: string | null; status: string }>;
};

async function identifyDatabase(db: PrismaClient): Promise<DbSnapshot['meta']> {
  const [metaRow] = await db.$queryRaw<Array<{ database: string; schema: string }>>`
    SELECT current_database() AS database, current_schema() AS schema
  `;
  if (metaRow?.schema !== 'quiz') throw new Error('The connected database is not using the quiz schema');
  return metaRow;
}

async function collectDbSnapshot(db: PrismaClient): Promise<DbSnapshot> {
  const meta = await identifyDatabase(db);
  const [
    subjects, topics, questions, revisions, options, assets,
    practiceSessions, practiceItems, answers, answerSelections, examSelections, progression,
    questionBookmarks, bookmarkSyncStates, questionReports, reportEvents,
    explanationAssignments, reviewDecisions, questionImports, questionImportSessions,
    competitionEvents, competitionQuestions, competitionEntries, competitionSignals, ratedMatches, ratingEvents,
    dailyExamOccurrences, dailyExamPapers, dailyExamPaperItems, dailyExamEntries, dailyExamSchedulerRuns,
  ] = await Promise.all([
    db.subject.count(), db.topic.count(), db.question.count(), db.questionRevision.count(),
    db.questionOption.count(), db.questionAsset.count(),
    db.practiceSession.count(), db.practiceItem.count(), db.answer.count(),
    db.answerSelection.count(), db.examSelection.count(), db.progression.count(),
    db.questionBookmark.count(), db.bookmarkSyncState.count(), db.questionReport.count(), db.reportEvent.count(),
    db.explanationAssignment.count(), db.reviewDecision.count(), db.questionImport.count(), db.questionImportSession.count(),
    db.competitionEvent.count(), db.competitionQuestion.count(), db.competitionEntry.count(),
    db.competitionSignal.count(), db.ratedMatch.count(), db.ratingEvent.count(),
    db.dailyExamOccurrence.count(), db.dailyExamPaper.count(), db.dailyExamPaperItem.count(),
    db.dailyExamEntry.count(), db.dailyExamSchedulerRun.count(),
  ]);

  const [
    appUsers, profilePhotos, adminRoles, permissions, rolePermissions, userRoles,
    premiumProducts, premiumProductImages, paymentRecipients, paymentSubmissions,
    paymentEvidence, paymentReviewEvents, paymentNotices, userEntitlements, paymentAuditLogs,
    supportTickets, supportFaqs, supportConversations, supportMessages, supportAiUsages, supportAiConfigs,
    offlineSigningKeys, dailyExamConfigurations, adminAuditLogs,
  ] = await Promise.all([
    db.appUser.count(), db.profilePhoto.count(), db.adminRole.count(), db.permission.count(),
    db.rolePermission.count(), db.userRole.count(),
    db.premiumProduct.count(), db.premiumProductImage.count(), db.paymentRecipientAccount.count(),
    db.paymentSubmission.count(), db.paymentEvidence.count(), db.paymentReviewEvent.count(),
    db.paymentNotice.count(), db.userEntitlement.count(), db.paymentAuditLog.count(),
    db.supportTicket.count(), db.supportFaq.count(), db.supportConversation.count(),
    db.supportMessage.count(), db.supportAiUsage.count(), db.supportAiConfig.count(),
    db.offlineSigningKey.count(), db.dailyExamConfiguration.count(), db.adminAuditLog.count(),
  ]);

  const scopedEntitlements = await db.userEntitlement.findMany({
    where: { scope: { in: ['SUBJECT', 'PACK'] } },
    select: { id: true, scope: true, scopeKey: true, status: true },
  });

  return {
    meta,
    questionDependent: {
      subjects, topics, questions, revisions, options, assets,
      practiceSessions, practiceItems, answers, answerSelections, examSelections, progression,
      questionBookmarks, bookmarkSyncStates, questionReports, reportEvents,
      explanationAssignments, reviewDecisions, questionImports, questionImportSessions,
      competitionEvents, competitionQuestions, competitionEntries, competitionSignals, ratedMatches, ratingEvents,
      dailyExamOccurrences, dailyExamPapers, dailyExamPaperItems, dailyExamEntries, dailyExamSchedulerRuns,
    },
    preserved: {
      appUsers, profilePhotos, adminRoles, permissions, rolePermissions, userRoles,
      premiumProducts, premiumProductImages, paymentRecipients, paymentSubmissions,
      paymentEvidence, paymentReviewEvents, paymentNotices, userEntitlements, paymentAuditLogs,
      supportTickets, supportFaqs, supportConversations, supportMessages, supportAiUsages, supportAiConfigs,
      offlineSigningKeys, dailyExamConfigurations, adminAuditLogs,
    },
    scopedEntitlements,
  };
}

async function performScopedReset(db: PrismaClient) {
  const before = await collectDbSnapshot(db);
  if (before.scopedEntitlements.length > 0) {
    throw new Error(
      `Found ${before.scopedEntitlements.length} SUBJECT/PACK scoped UserEntitlement rows; preserve or remap their scope keys before replacement`,
    );
  }

  const resetTriggers: ReadonlyArray<[string, string]> = [
    ['DailyExamEntry', 'DailyExamEntry_protect'],
    ['DailyExamPaperItem', 'DailyExamPaperItem_immutable'],
    ['CompetitionQuestion', 'CompetitionQuestion_protect'],
    ['CompetitionEntry', 'CompetitionEntry_protect'],
    ['RatedMatch', 'RatedMatch_protect'],
    ['RatingEvent', 'RatingEvent_protect'],
    ['ReportEvent', 'ReportEvent_append_only'],
    ['ReviewDecision', 'Review_append_only'],
    ['QuestionBookmark', 'QuestionBookmark_sync'],
    ['QuestionOption', 'Choice_append_only'],
    ['QuestionRevision', 'Revision_content_immutable'],
  ];

  await db.$transaction(
    async (tx) => {
      // Transactional DDL: if any delete fails, PostgreSQL rolls back the trigger state automatically.
      for (const [table, trigger] of resetTriggers) {
        await tx.$executeRawUnsafe(`ALTER TABLE "${table}" DISABLE TRIGGER "${trigger}"`);
      }

      await tx.dailyExamEntry.deleteMany();
      await tx.competitionSignal.deleteMany();
      await tx.competitionEntry.deleteMany();
      await tx.ratingEvent.deleteMany();
      await tx.ratedMatch.deleteMany();

      await tx.answerSelection.deleteMany();
      await tx.answer.deleteMany();
      await tx.examSelection.deleteMany();
      await tx.practiceItem.deleteMany();
      await tx.practiceSession.deleteMany();

      await tx.dailyExamPaperItem.deleteMany();
      await tx.dailyExamPaper.deleteMany();
      await tx.dailyExamOccurrence.deleteMany();
      await tx.dailyExamSchedulerRun.deleteMany();

      await tx.competitionQuestion.deleteMany();
      await tx.competitionEvent.deleteMany();
      await tx.progression.deleteMany();

      await tx.reportEvent.deleteMany();
      await tx.questionReport.updateMany({ data: { duplicateOfId: null } });
      await tx.questionReport.deleteMany();

      await tx.reviewDecision.deleteMany();
      await tx.explanationAssignment.deleteMany();

      await tx.questionBookmark.deleteMany();
      await tx.bookmarkSyncState.deleteMany();

      await tx.questionImport.deleteMany();
      await tx.questionImportSession.deleteMany();

      await tx.question.updateMany({ data: { headRevisionId: null, publishedRevisionId: null } });
      await tx.questionOption.deleteMany();
      await tx.questionRevision.deleteMany();
      await tx.question.deleteMany();
      await tx.questionAsset.deleteMany();

      await tx.topic.deleteMany();
      await tx.subject.deleteMany();

      await tx.appUser.updateMany({ data: { bookmarkVersion: 0 } });

      for (const [table, trigger] of [...resetTriggers].reverse()) {
        await tx.$executeRawUnsafe(`ALTER TABLE "${table}" ENABLE TRIGGER "${trigger}"`);
      }
    },
    { timeout: 120_000, maxWait: 10_000 },
  );

  const after = await collectDbSnapshot(db);
  for (const [table, count] of Object.entries(after.questionDependent)) {
    if (count !== 0) {
      throw new Error(`Post-reset check failed: ${table} still has ${count} rows`);
    }
  }
  for (const [table, beforeCount] of Object.entries(before.preserved)) {
    const afterCount = after.preserved[table];
    if (afterCount !== beforeCount) {
      throw new Error(`Preserved table ${table} changed count (${beforeCount} -> ${afterCount})`);
    }
  }
  return { before, after };
}

const canonical = (text: string) => text.normalize().replace(/\s+/gu, ' ').trim();

async function applyReplacement(
  db: PrismaClient,
  manifest: MigrationManifest,
  publish: boolean,
  actorId?: string,
  onlyFillBlank = false,
) {
  // Resolve actorId if provided or look up an existing Super Admin/Admin (optional)
  let resolvedActorId = actorId ?? null;
  if (!resolvedActorId) {
    const staff = await db.userRole.findFirst({
      orderBy: { roleCode: 'desc' },
      select: { userId: true },
    });
    resolvedActorId = staff?.userId ?? null;
  }

  // 1. Ensure all 21 curriculum subjects exist
  const subjectIds = new Map<string, string>();
  for (const grade of ALL_GRADES) {
    for (const curriculumSubject of ALL_SUBJECTS) {
      const name = subjectDisplayName(grade, curriculumSubject);
      const applicability = applicabilityFor(curriculumSubject);
      const existing =
        (await db.subject.findFirst({ where: { schoolGrade: grade, curriculumSubject }, select: { id: true, name: true } })) ??
        (await db.subject.findUnique({ where: { name }, select: { id: true, name: true } }));

      if (existing) {
        const updated = await db.subject.update({
          where: { id: existing.id },
          data: { name, schoolGrade: grade, curriculumSubject, applicability },
          select: { id: true },
        });
        subjectIds.set(`${grade}|${curriculumSubject}`, updated.id);
      } else {
        const created = await db.subject.create({
          data: { name, schoolGrade: grade, curriculumSubject, applicability },
          select: { id: true },
        });
        subjectIds.set(`${grade}|${curriculumSubject}`, created.id);
      }
    }
  }

  const selectedQuestions = onlyFillBlank
    ? manifest.eligibleQuestions.filter((q) => q.input.tags.includes(FILL_BLANK_TAG))
    : manifest.eligibleQuestions;

  // 2. Ensure all topics exist for eligible questions
  const topicIds = new Map<string, string>();
  const uniqueTopics = new Map<string, { schoolGrade: EligibleQuestion['schoolGrade']; curriculumSubject: EligibleQuestion['curriculumSubject']; topicName: string; chapterNumber: number | null }>();
  for (const q of selectedQuestions) {
    const key = `${q.schoolGrade}|${q.curriculumSubject}|${q.topicName}`;
    if (!uniqueTopics.has(key)) {
      uniqueTopics.set(key, {
        schoolGrade: q.schoolGrade,
        curriculumSubject: q.curriculumSubject,
        topicName: q.topicName,
        chapterNumber: q.chapterNumber,
      });
    }
  }

  for (const [key, t] of uniqueTopics) {
    const subjectId = subjectIds.get(`${t.schoolGrade}|${t.curriculumSubject}`)!;
    const row = await db.topic.upsert({
      where: { subjectId_name: { subjectId, name: t.topicName } },
      create: { subjectId, name: t.topicName, chapterNumber: t.chapterNumber },
      update: { chapterNumber: t.chapterNumber },
      select: { id: true },
    });
    topicIds.set(key, row.id);
  }

  // 3. Load existing questions per topic in a single SQL query (avoids Prisma's 32,767 IN-clause bind limit)
  const existingRows = await db.$queryRaw<
    Array<{
      topicId: string;
      type: QuestionType;
      tags: string[];
      prompt: string;
      correctTexts: string[];
    }>
  >`
    SELECT
      r."topicId",
      r.type,
      r.tags,
      r.prompt,
      coalesce(array_agg(o.text ORDER BY o.position) FILTER (WHERE o."isCorrect"), ARRAY[]::text[]) AS "correctTexts"
    FROM "QuestionRevision" r
    JOIN "Question" q ON q.id = r."questionId"
    LEFT JOIN "QuestionOption" o ON o."revisionId" = r.id AND o."isCorrect" = true
    WHERE q."rankedOnly" = false
      AND r.status <> 'ARCHIVED'
      ${onlyFillBlank ? Prisma.sql`AND 'fill-blank' = ANY(r.tags)` : Prisma.empty}
    GROUP BY r.id, r."topicId", r.type, r.tags, r.prompt
  `;

  const existingByKey = new Map<string, string>();
  for (const rev of existingRows) {
    const revType = effectiveType({ type: rev.type, tags: rev.tags });
    const norm = revType === 'FILL_BLANK' ? blankAnswerNormalize : canonical;
    const pKey = JSON.stringify([rev.topicId, revType, canonical(rev.prompt)]);
    const aKey = JSON.stringify(rev.correctTexts.map((text) => norm(text)).sort());
    existingByKey.set(pKey, aKey);
  }

  type PendingInsert = {
    questionId: string;
    revisionId: string;
    topicId: string;
    gradeKey: BankGradeKey;
    question: EligibleQuestion;
  };
  const pending: PendingInsert[] = [];
  let alreadyPresent = 0;
  let dbConflict = 0;

  for (const eq of selectedQuestions) {
    const topicId = topicIds.get(`${eq.schoolGrade}|${eq.curriculumSubject}|${eq.topicName}`)!;
    const eqType = effectiveType(eq.input);
    const norm = eqType === 'FILL_BLANK' ? blankAnswerNormalize : canonical;
    const pKey = JSON.stringify([topicId, eqType, canonical(eq.input.prompt)]);
    const aKey = JSON.stringify(
      eq.input.options
        .filter((o) => o.isCorrect)
        .map((o) => norm(o.text))
        .sort(),
    );
    const existingAnswer = existingByKey.get(pKey);
    if (existingAnswer !== undefined) {
      if (existingAnswer === aKey) alreadyPresent++;
      else dbConflict++;
      continue;
    }
    existingByKey.set(pKey, aKey);
    pending.push({
      questionId: randomUUID(),
      revisionId: randomUUID(),
      topicId,
      gradeKey: eq.gradeKey,
      question: eq,
    });
  }

  // 4. Batch insert in chunks of 250 questions per transaction
  const BATCH_SIZE = 250;
  const now = new Date();
  const createdByGrade: Record<BankGradeKey, { total: number; mcq: number; tf: number; fillBlank: number }> = {
    G10: { total: 0, mcq: 0, tf: 0, fillBlank: 0 },
    G11: { total: 0, mcq: 0, tf: 0, fillBlank: 0 },
    G12: { total: 0, mcq: 0, tf: 0, fillBlank: 0 },
    G12_OLD: { total: 0, mcq: 0, tf: 0, fillBlank: 0 },
  };

  for (let offset = 0; offset < pending.length; offset += BATCH_SIZE) {
    const batch = pending.slice(offset, offset + BATCH_SIZE);
    await db.$transaction(
      async (tx) => {
        await tx.question.createMany({
          data: batch.map((b) => ({
            id: b.questionId,
            topicId: b.topicId,
            creatorId: resolvedActorId,
            rankedOnly: false,
          })),
        });

        await tx.questionRevision.createMany({
          data: batch.map((b) => ({
            id: b.revisionId,
            questionId: b.questionId,
            topicId: b.topicId,
            number: 1,
            version: publish ? 3 : 1,
            status: publish ? 'PUBLISHED' : 'DRAFT',
            prompt: b.question.input.prompt,
            explanation: '',
            type: b.question.input.type,
            difficulty: b.question.input.difficulty,
            tags: b.question.input.tags,
            references: b.question.input.references,
            changeSummary: 'Imported from Arkotthelegend/reference',
            authorId: resolvedActorId,
            editorId: resolvedActorId,
            reviewerId: publish ? resolvedActorId : null,
            publisherId: publish ? resolvedActorId : null,
            approvedAt: publish ? now : null,
            publishedAt: publish ? now : null,
          })),
        });

        const optionRows: Prisma.QuestionOptionCreateManyInput[] = [];
        for (const b of batch) {
          b.question.input.options.forEach((opt, position) => {
            optionRows.push({
              revisionId: b.revisionId,
              position,
              text: opt.text,
              isCorrect: opt.isCorrect,
            });
          });
        }
        await tx.questionOption.createMany({ data: optionRows });

        const qIds = batch.map((b) => b.questionId);
        const rIds = batch.map((b) => b.revisionId);
        if (publish) {
          await tx.$executeRaw`
            UPDATE "Question" AS q
            SET "headRevisionId" = m.rev_id, "publishedRevisionId" = m.rev_id
            FROM unnest(${qIds}::uuid[], ${rIds}::uuid[]) AS m(q_id, rev_id)
            WHERE q.id = m.q_id
          `;
        } else {
          await tx.$executeRaw`
            UPDATE "Question" AS q
            SET "headRevisionId" = m.rev_id
            FROM unnest(${qIds}::uuid[], ${rIds}::uuid[]) AS m(q_id, rev_id)
            WHERE q.id = m.q_id
          `;
        }
      },
      { timeout: 60_000, maxWait: 10_000 },
    );

    for (const b of batch) {
      createdByGrade[b.gradeKey].total++;
      const t = effectiveType(b.question.input);
      if (t === 'FILL_BLANK') createdByGrade[b.gradeKey].fillBlank++;
      else if (t === 'SINGLE_CHOICE') createdByGrade[b.gradeKey].mcq++;
      else createdByGrade[b.gradeKey].tf++;
    }
  }

  if (resolvedActorId && pending.length > 0) {
    await db.adminAuditLog.create({
      data: {
        actorId: resolvedActorId,
        action: onlyFillBlank
          ? (publish ? 'question.import.add_fill_blank_publish' : 'question.import.add_fill_blank_draft')
          : (publish ? 'question.import.replace_publish' : 'question.import.replace_draft'),
        entity: 'question-bank',
        entityId: manifest.sourceCommit,
        data: {
          sourceRepository: manifest.sourceRepository,
          sourceCommit: manifest.sourceCommit,
          onlyFillBlank,
          created: pending.length,
          alreadyPresent,
          dbConflict,
          published: publish,
          createdByGrade,
        },
      },
    });
  }

  return {
    created: pending.length,
    alreadyPresent,
    dbConflict,
    published: publish,
    createdByGrade,
  };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.dryRun) {
    const git = (...params: string[]) => execFileSync('git', ['-C', args.sourceDir, ...params], { encoding: 'utf8' }).trim();
    if (git('rev-parse', 'HEAD') !== PINNED_SOURCE_COMMIT || git('status', '--porcelain', '--untracked-files=all')) {
      throw new Error(`Apply requires a clean source checkout at ${PINNED_SOURCE_COMMIT}`);
    }
  }
  const manifest = buildDryRunManifest(args.sourceDir);
  if (
    !args.dryRun &&
    (!manifest.pinnedCommitMatches ||
      manifest.totals.mcqTfEligibleUnique !== 30_039 ||
      manifest.totals.fillBlankEligibleUnique !== 14_553)
  ) {
    throw new Error('Apply requires the verified 30,039 MCQ/TF + 14,553 Fill-Blank manifest');
  }

  if (args.manifestPath) {
    mkdirSync(dirname(args.manifestPath), { recursive: true });
    writeFileSync(args.manifestPath, JSON.stringify(manifest, null, 2), 'utf8');
    const mdPath = args.manifestPath.replace(/\.json$/i, '.md');
    writeFileSync(mdPath, renderManifestMarkdown(manifest), 'utf8');
  }

  const summary: Record<string, unknown> = {
    mode: args.dryRun ? 'dry-run' : args.reset ? 'reset+apply' : 'apply',
    sourceCommit: manifest.sourceCommit,
    pinnedCommitMatches: manifest.pinnedCommitMatches,
    totals: manifest.totals,
    byGrade: manifest.byGrade,
    manifestWrittenTo: args.manifestPath ?? null,
  };

  if (args.dryRun && !args.inspectDb) {
    console.log(JSON.stringify(summary, null, 2));
    return;
  }

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl || new URL(databaseUrl).searchParams.get('schema') !== 'quiz') {
    throw new Error('Set DATABASE_URL to the intended PostgreSQL target with schema=quiz');
  }
  const db = new PrismaClient();
  try {
    if (!args.dryRun) await identifyDatabase(db);
    if (args.inspectDb) {
      summary.dbBefore = await collectDbSnapshot(db);
    }
    if (args.reset) {
      summary.resetResult = await performScopedReset(db);
    }
    if (args.apply) {
      summary.applyResult = await applyReplacement(db, manifest, args.publish, args.actorId, args.onlyFillBlank);
      summary.dbAfter = await collectDbSnapshot(db);
    }
    console.log(JSON.stringify(summary, null, 2));
  } finally {
    await db.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error('Migration failed:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
