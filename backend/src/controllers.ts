import {
  Body, Controller, Delete, Get, Header, HttpException, Inject, Param, Patch, Post, Put, Query, ServiceUnavailableException,
  StreamableFile, UploadedFile, UseGuards, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { AccountDeletion } from './account-deletion';
import { Administration } from './administration';
import { Assets, imageUploadLimits, type UploadedImage } from './assets';
import { audit } from './audit';
import {
  Access, AuthGuard, BearerToken, codesFor, CurrentUser, DISPLAY_NAME_MAX_LENGTH, DISPLAY_NAME_MIN_LENGTH,
  FirebaseAuth, type Identity, normalizeDisplayName, PermissionGuard, requireCode, Requires, RequiresAny,
} from './auth';
import { BodyContract, topicInput, practiceSubjectQuery, read, startInput, subjectInput, subjectPatchInput } from './contracts';
import { applicabilityFor, Curriculum, curriculumInput } from './curriculum';
import { Database } from './database';
import { invalidateCatalogCache } from './catalog-cache';
import { Explanations } from './explanations';
import { permissions as p, rankedBankAccess } from './permissions';
import { Practice } from './practice';
import { classification } from './payment-contracts';
import { Questions } from './questions';
import { Reports } from './reports';
import { yangonDay } from './yangon-day';
import {
  answerInput, assigneeQuery, assignmentInput, assignmentQuery, assignReportInput, batchInput, bulkCreateInput,
  bulkDuplicateInput, contentText, decisionInput,
  duplicateInput, explanationInput, id, pageQuery, patchInput, putInput, questionInput, questionQuery,
  reportInput, reportQuery, resolveReportInput, roleInput, rolesInput, transitionInput, type QuestionAction,
} from './workflow-contracts';

@Controller()
export class HealthController {
  constructor(@Inject(Database) private readonly db: Database) {}

  @Get('health/live')
  live() { return { status: 'ok' }; }

  @Get(['health', 'health/ready'])
  async ready() {
    try {
      await this.db.$queryRaw`SELECT 1`;
      return { status: 'ok' };
    } catch {
      throw new ServiceUnavailableException('Database unavailable');
    }
  }
}

const deleteMeInput = z.strictObject({ confirm: z.literal(true) });
const displayNameInput = z.strictObject({
  displayName: z.string()
    .transform(normalizeDisplayName)
    .refine((value) => value.length >= DISPLAY_NAME_MIN_LENGTH, `Display name must be at least ${DISPLAY_NAME_MIN_LENGTH} characters`)
    .refine((value) => value.length <= DISPLAY_NAME_MAX_LENGTH, `Display name must be at most ${DISPLAY_NAME_MAX_LENGTH} characters`)
    .refine((value) => !value.includes('@'), 'Display name cannot contain @'),
});

@ApiTags('identity')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller('v1')
export class IdentityController {
  private nameRateMinute = 0;
  private readonly nameRateCounts = new Map<string, number>();

  constructor(
    @Inject(Access) private readonly access: Access,
    @Inject(Database) private readonly db: Database,
    @Inject(Curriculum) private readonly curriculum: Curriculum,
    @Inject(AccountDeletion) private readonly accountDeletion: AccountDeletion,
    @Inject(FirebaseAuth) private readonly firebaseAuth: FirebaseAuth,
  ) {}

  @Get('me')
  async me(@CurrentUser() user: Identity) {
    const [staff, profile] = await Promise.all([
      user.permissions !== undefined
        ? Promise.resolve({ permissions: user.permissions, superadmin: user.superadmin === true })
        : this.access.staff(user.id),
      this.curriculum.getProfile(this.db, user.id),
    ]);
    return { id: user.id, displayName: user.displayName ?? null, ...staff, ...profile };
  }

  @Patch('me')
  @BodyContract(displayNameInput)
  async updateMe(@CurrentUser() user: Identity, @BearerToken() token: string, @Body() body: unknown) {
    const minute = Math.floor(Date.now() / 60_000);
    if (minute !== this.nameRateMinute) {
      this.nameRateMinute = minute;
      this.nameRateCounts.clear();
    }
    const previous = this.nameRateCounts.get(user.id) ?? 0;
    if (previous >= 10 || (previous === 0 && this.nameRateCounts.size >= 4096)) {
      throw new HttpException('Too many display name updates. Retry shortly.', 429);
    }
    this.nameRateCounts.set(user.id, previous + 1);

    const { displayName } = read(displayNameInput, body);
    await this.firebaseAuth.updateDisplayName(token, displayName);
    await this.db.$transaction(async (tx) => {
      await tx.appUser.update({ where: { id: user.id }, data: { displayName } });
      await tx.userRating.updateMany({ where: { userId: user.id }, data: { displayName } });
    });
    const [staff, profile] = await Promise.all([
      user.permissions !== undefined
        ? Promise.resolve({ permissions: user.permissions, superadmin: user.superadmin === true })
        : this.access.staff(user.id),
      this.curriculum.getProfile(this.db, user.id),
    ]);
    return { id: user.id, displayName, ...staff, ...profile };
  }

  @Delete('me')
  @BodyContract(deleteMeInput)
  deleteMe(@CurrentUser() user: Identity, @BearerToken() token: string, @Body() body: unknown) {
    read(deleteMeInput, body);
    return this.accountDeletion.deleteLearnerAccount(user.id, token);
  }

  @Get('me/curriculum')
  curriculumProfile(@CurrentUser() user: Identity) {
    return this.curriculum.getProfile(this.db, user.id);
  }

  @Put('me/curriculum')
  @BodyContract(curriculumInput)
  updateCurriculum(@CurrentUser() user: Identity, @Body() body: unknown) {
    return this.curriculum.updateProfile(user.id, read(curriculumInput, body));
  }
}

const requestChanges = decisionInput.required({ note: true });
const uploadBody = z.strictObject({ alt: contentText(160) });
const pageNumber = z.string().regex(/^\d{1,5}$/).transform(Number).pipe(z.number().int().min(1).max(10_000)).optional();
const pageSizeNumber = z.string().regex(/^\d{1,3}$/).transform(Number).pipe(z.number().int().min(5).max(100)).optional();
const userDirectoryQuery = pageQuery.extend({
  admins: z.literal('true').optional(),
  q: z.string().trim().max(254).optional(),
  page: pageNumber,
  pageSize: pageSizeNumber,
});
const auditQuery = pageQuery.extend({
  entity: z.string().trim().max(40).optional(),
  q: z.string().trim().max(120).optional(),
  page: pageNumber,
  pageSize: pageSizeNumber,
});

function imageResponse(image: { bytes: Buffer; mime: string }) {
  return new StreamableFile(image.bytes, { type: image.mime, disposition: 'inline', length: image.bytes.length });
}

@ApiTags('admin')
@ApiBearerAuth()
@UseGuards(AuthGuard, PermissionGuard)
@Controller('v1/admin')
export class AdminController {
  constructor(
    @Inject(Database) private readonly db: Database,
    @Inject(Questions) private readonly questions: Questions,
    @Inject(Access) private readonly access: Access,
    @Inject(Administration) private readonly admin: Administration,
  ) {}

  @Get('dashboard')
  @Requires(p.read)
  async dashboard(@CurrentUser() user: Identity) {
    const codes = user.permissions ?? await this.access.codes(user.id);
    const canRead = codes.includes(p.questionRead);
    const showRanked = rankedBankAccess(codes);
    const canReviewAll = codes.includes(p.review);
    const canPublishAll = codes.includes(p.publish);
    const canPublishOwn = codes.includes(p.publishOwn);
    const canReadPayments = codes.includes(p.paymentRead);
    const bank = showRanked ? {} : { rankedOnly: false };
    const day = yangonDay(new Date());

    const [[content], [ops], recent] = await Promise.all([
      canRead ? this.db.$queryRaw<{
        subjects: number; questions: number; published: number; drafts: number; awaitingReview: number; approved: number;
      }[]>`
        SELECT
          (SELECT count(*)::int FROM "Subject") AS subjects,
          count(*)::int AS questions,
          count(*) FILTER (WHERE q."publishedRevisionId" IS NOT NULL)::int AS published,
          count(*) FILTER (WHERE r.status IN ('DRAFT', 'CHANGES_REQUESTED'))::int AS drafts,
          count(*) FILTER (WHERE (
            (${canReviewAll} AND (${showRanked} OR NOT q."rankedOnly"))
            OR (${canPublishOwn} AND NOT q."rankedOnly" AND q."creatorId" = ${user.id}::uuid)
          ) AND r.status = 'IN_REVIEW')::int AS "awaitingReview",
          count(*) FILTER (WHERE (
            (${canPublishAll} AND (${showRanked} OR NOT q."rankedOnly"))
            OR (${canPublishOwn} AND NOT q."rankedOnly" AND q."creatorId" = ${user.id}::uuid)
          ) AND r.status = 'APPROVED')::int AS approved
        FROM "Question" q
        LEFT JOIN "QuestionRevision" r ON r.id = q."headRevisionId"
      ` : Promise.resolve([undefined]),
      this.db.$queryRaw<{
        totalUsers: number; totalAdmins: number; dailyOnlineUsers: number;
        openReports: number; assignedReports: number; assignedExplanations: number;
        pendingPayments: number; openTickets: number; unavailableDailyExams: number;
      }[]>`
        SELECT
          (SELECT count(*)::int FROM "AppUser" WHERE "deletedAt" IS NULL) AS "totalUsers",
          (SELECT count(DISTINCT "userId")::int FROM "UserRole") AS "totalAdmins",
          (SELECT count(*)::int FROM "AppUser" WHERE "deletedAt" IS NULL AND "lastActiveDay" = ${day}::date) AS "dailyOnlineUsers",
          (SELECT count(*)::int FROM "QuestionReport" WHERE status = 'OPEN') AS "openReports",
          (SELECT count(*)::int FROM "QuestionReport" WHERE status = 'OPEN' AND "assigneeId" = ${user.id}::uuid) AS "assignedReports",
          (SELECT count(*)::int FROM "ExplanationAssignment" WHERE "assigneeId" = ${user.id}::uuid AND status IN ('ASSIGNED', 'CHANGES_REQUESTED', 'SUBMITTED')) AS "assignedExplanations",
          (SELECT count(*)::int FROM "PaymentSubmission" WHERE status IN ('SUBMITTED', 'UNDER_REVIEW', 'ON_HOLD')) AS "pendingPayments",
          (SELECT count(*)::int FROM "SupportTicket" WHERE status <> 'RESOLVED' AND (${canReadPayments} OR category NOT IN ('ACCESS', 'REVIEW'))) AS "openTickets",
          (SELECT count(*)::int FROM "DailyExamOccurrence" WHERE "eventDate" = ${day} AND status = 'UNAVAILABLE') AS "unavailableDailyExams"
      `,
      canRead ? this.db.questionRevision.findMany({
        where: { headOf: { isNot: null }, question: bank }, orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }], take: 8,
        select: { questionId: true, prompt: true, status: true, updatedAt: true },
      }) : Promise.resolve([]),
    ]);

    const subjects = canRead ? (content?.subjects ?? 0) : 0;
    const questions = canRead ? (content?.questions ?? 0) : 0;
    const published = canRead ? (content?.published ?? 0) : 0;
    const drafts = canRead ? (content?.drafts ?? 0) : 0;
    const awaitingReview = canRead ? (content?.awaitingReview ?? 0) : 0;
    const approved = canRead && (canPublishAll || canPublishOwn) ? (content?.approved ?? 0) : 0;
    const openReports = codes.includes(p.readReport) ? (ops?.openReports ?? 0) : null;
    const assignedExplanations = codes.includes(p.explanation) ? (ops?.assignedExplanations ?? 0) : 0;
    const assignedReports = codes.includes(p.readReport) ? (ops?.assignedReports ?? 0) : 0;
    const pendingPayments = canReadPayments ? (ops?.pendingPayments ?? 0) : null;
    const openTickets = codes.includes(p.support) ? (ops?.openTickets ?? 0) : null;
    const unavailableDailyExams = codes.includes(p.competition) ? (ops?.unavailableDailyExams ?? 0) : null;
    const accountActivity = {
      totalUsers: ops?.totalUsers ?? 0,
      totalAdmins: ops?.totalAdmins ?? 0,
      dailyOnlineUsers: ops?.dailyOnlineUsers ?? 0,
      day,
    };

    return {
      subjects, questions, published, drafts, awaitingReview, approved, openReports, recent, accountActivity,
      pendingPayments, openTickets, unavailableDailyExams,
      assigned: { explanations: assignedExplanations, reports: assignedReports },
      statuses: { DRAFT: drafts, IN_REVIEW: awaitingReview, PUBLISHED: published },
    };
  }

  @Get('catalog')
  @Requires(p.read)
  catalog(@CurrentUser() user: Identity) { return this.questions.catalog(user.id); }

  @Get('catalog/summary')
  @Requires(p.read)
  catalogSummary() { return this.questions.catalogSummary(); }

  @Post('subjects')
  @Requires(p.catalog)
  @BodyContract(subjectInput)
  createSubject(@CurrentUser() user: Identity, @Body() body: unknown) {
    const input = read(subjectInput, body);
    const data = {
      name: input.name,
      ...(input.sortOrder !== undefined && { sortOrder: input.sortOrder }),
      ...(input.schoolGrade && input.curriculumSubject ? {
        schoolGrade: input.schoolGrade,
        curriculumSubject: input.curriculumSubject,
        applicability: applicabilityFor(input.curriculumSubject),
      } : {}),
    };
    return this.catalogChange(user.id, 'subject', 'create', (tx) => tx.subject.create({ data }));
  }

  @Patch('subjects/:subjectId')
  @Requires(p.catalog)
  @BodyContract(subjectPatchInput)
  renameSubject(@CurrentUser() user: Identity, @Param('subjectId') subjectId: string, @Body() body: unknown) {
    const where = { id: read(id, subjectId) };
    const input = read(subjectPatchInput, body);
    const data: Prisma.SubjectUpdateInput = {
      ...(input.sortOrder !== undefined && { sortOrder: input.sortOrder }),
      ...(input.name !== undefined && { name: input.name }),
      ...(input.schoolGrade === null && input.curriculumSubject === null && {
        schoolGrade: null,
        curriculumSubject: null,
        applicability: null,
      }),
      ...(input.schoolGrade && input.curriculumSubject && {
        schoolGrade: input.schoolGrade,
        curriculumSubject: input.curriculumSubject,
        applicability: applicabilityFor(input.curriculumSubject),
      }),
    };
    return this.catalogChange(user.id, 'subject', 'rename', (tx) => tx.subject.update({ where, data }));
  }

  @Post('subjects/:subjectId/topics')
  @Requires(p.catalog)
  @BodyContract(topicInput)
  createTopic(@CurrentUser() user: Identity, @Param('subjectId') subjectId: string, @Body() body: unknown) {
    const data = { subjectId: read(id, subjectId), ...read(topicInput, body) };
    return this.catalogChange(user.id, 'topic', 'create', (tx) => tx.topic.create({ data }));
  }

  @Patch('topics/:topicId')
  @Requires(p.catalog)
  @BodyContract(topicInput)
  renameTopic(@CurrentUser() user: Identity, @Param('topicId') topicId: string, @Body() body: unknown) {
    const where = { id: read(id, topicId) };
    const data = read(topicInput, body);
    return this.catalogChange(user.id, 'topic', 'rename', (tx) => tx.topic.update({ where, data }));
  }

  private catalogChange<T extends { id: string }>(actorId: string, entity: string, action: string,
    work: (tx: Prisma.TransactionClient) => Promise<T>) {
    return this.db.serializable(async (tx) => {
      requireCode(await codesFor(tx, actorId), p.catalog);
      const result = await work(tx);
      await audit(tx, actorId, entity + '.' + action, entity, result.id);
      return result;
    }).then((result) => {
      invalidateCatalogCache();
      return result;
    });
  }

  @Get('questions')
  @Requires(p.questionRead)
  list(@CurrentUser() user: Identity, @Query() query: unknown) { return this.questions.list(read(questionQuery, query), user.id); }

  @Post('questions/duplicate-check')
  @Requires(p.questionRead)
  @BodyContract(duplicateInput)
  duplicates(@CurrentUser() user: Identity, @Body() body: unknown) {
    const { prompt, questionId } = read(duplicateInput, body);
    return this.questions.duplicates(prompt, user.id, questionId);
  }

  @Post('questions/batch-submit')
  @RequiresAny(p.editOwn, p.editAny)
  @BodyContract(batchInput)
  async batchSubmit(@CurrentUser() user: Identity, @Body() body: unknown) {
    return { submitted: await this.questions.batchTransition(read(batchInput, body).items, 'submit', user.id) };
  }

  @Post('questions/batch-approve')
  @RequiresAny(p.review, p.publishOwn)
  @BodyContract(batchInput)
  async batchApprove(@CurrentUser() user: Identity, @Body() body: unknown) {
    return { approved: await this.questions.batchTransition(read(batchInput, body).items, 'approve', user.id) };
  }

  @Post('questions/batch-approve-publish')
  @RequiresAny(p.publish, p.publishOwn)
  @BodyContract(batchInput)
  async batchApprovePublish(@CurrentUser() user: Identity, @Body() body: unknown) {
    return { published: await this.questions.batchTransition(read(batchInput, body).items, 'approve-publish', user.id) };
  }

  @Post('questions/batch-publish')
  @RequiresAny(p.publish, p.publishOwn)
  @BodyContract(batchInput)
  async batchPublish(@CurrentUser() user: Identity, @Body() body: unknown) {
    return { published: await this.questions.batchTransition(read(batchInput, body).items, 'publish', user.id) };
  }

  @Post('questions/bulk-duplicate-check')
  @Requires(p.questionRead)
  @BodyContract(bulkDuplicateInput)
  bulkDuplicates(@CurrentUser() user: Identity, @Body() body: unknown) {
    return this.questions.bulkDuplicates(read(bulkDuplicateInput, body), user.id);
  }

  @Post('questions/bulk')
  @Requires(p.create)
  @BodyContract(bulkCreateInput)
  bulkCreate(@CurrentUser() user: Identity, @Body() body: unknown) {
    return this.questions.bulkCreate(read(bulkCreateInput, body), user.id);
  }

  @Get('questions/:questionId')
  @Requires(p.questionRead)
  get(@CurrentUser() user: Identity, @Param('questionId') questionId: string) { return this.questions.get(read(id, questionId), user.id); }

  @Post('questions')
  @Requires(p.create)
  @BodyContract(questionInput)
  create(@CurrentUser() user: Identity, @Body() body: unknown) { return this.questions.create(read(questionInput, body), user.id); }

  @Post('questions/ranked')
  @Requires(p.create, p.competition)
  @BodyContract(questionInput)
  createRanked(@CurrentUser() user: Identity, @Body() body: unknown) {
    return this.questions.create(read(questionInput, body), user.id, true);
  }

  @Put('questions/:questionId')
  @RequiresAny(p.editOwn, p.editAny)
  @BodyContract(putInput)
  save(@CurrentUser() user: Identity, @Param('questionId') questionId: string, @Body() body: unknown) {
    return this.questions.save(read(id, questionId), read(putInput, body), user.id);
  }

  @Patch('questions/:questionId/access')
  @Requires(p.publish)
  @BodyContract(classification)
  classify(@CurrentUser() user: Identity, @Param('questionId') questionId: string, @Body() body: unknown) {
    return this.questions.classify(read(id, questionId), user.id, read(classification, body));
  }

  @Patch('questions/:questionId')
  @RequiresAny(p.editOwn, p.editAny)
  @BodyContract(patchInput)
  patch(@CurrentUser() user: Identity, @Param('questionId') questionId: string, @Body() body: unknown) {
    return this.questions.save(read(id, questionId), read(patchInput, body), user.id);
  }

  @Post('questions/:questionId/transitions')
  @Requires(p.questionRead)
  @BodyContract(transitionInput)
  legacyTransition(@CurrentUser() user: Identity, @Param('questionId') questionId: string, @Body() body: unknown) {
    const { version, action, note } = read(transitionInput, body);
    return this.questions.transition(read(id, questionId), version, action, user.id, note);
  }

  @Post('questions/:questionId/submit-review')
  @RequiresAny(p.editOwn, p.editAny)
  @BodyContract(decisionInput)
  submit(@CurrentUser() user: Identity, @Param('questionId') questionId: string, @Body() body: unknown) {
    return this.decision(user.id, questionId, 'submit', read(decisionInput, body));
  }

  @Post('questions/:questionId/approve')
  @RequiresAny(p.review, p.publishOwn)
  @BodyContract(decisionInput)
  approve(@CurrentUser() user: Identity, @Param('questionId') questionId: string, @Body() body: unknown) {
    return this.decision(user.id, questionId, 'approve', read(decisionInput, body));
  }

  @Post('questions/:questionId/approve-publish')
  @RequiresAny(p.publish, p.publishOwn)
  @BodyContract(decisionInput)
  approvePublish(@CurrentUser() user: Identity, @Param('questionId') questionId: string, @Body() body: unknown) {
    return this.decision(user.id, questionId, 'approve-publish', read(decisionInput, body));
  }

  @Post('questions/:questionId/request-changes')
  @Requires(p.review)
  @BodyContract(requestChanges)
  requestChanges(@CurrentUser() user: Identity, @Param('questionId') questionId: string, @Body() body: unknown) {
    return this.decision(user.id, questionId, 'return', read(requestChanges, body));
  }

  @Post('questions/:questionId/publish')
  @RequiresAny(p.publish, p.publishOwn)
  @BodyContract(decisionInput)
  publish(@CurrentUser() user: Identity, @Param('questionId') questionId: string, @Body() body: unknown) {
    return this.decision(user.id, questionId, 'publish', read(decisionInput, body));
  }

  @Post('questions/:questionId/archive')
  @Requires(p.archive)
  @BodyContract(decisionInput)
  archive(@CurrentUser() user: Identity, @Param('questionId') questionId: string, @Body() body: unknown) {
    return this.decision(user.id, questionId, 'archive', read(decisionInput, body));
  }

  @Get('questions/:questionId/revisions')
  @Requires(p.questionRead)
  history(@CurrentUser() user: Identity, @Param('questionId') questionId: string, @Query() query: unknown) {
    return this.questions.history(read(id, questionId), user.id, read(pageQuery, query).after);
  }

  @Get('questions/:questionId/revisions/:revisionId')
  @Requires(p.questionRead)
  revision(@CurrentUser() user: Identity, @Param('questionId') questionId: string, @Param('revisionId') revisionId: string) {
    return this.questions.revision(read(id, questionId), read(id, revisionId), user.id);
  }

  private decision(actorId: string, questionId: string, action: QuestionAction, input: { version: number; note?: string }) {
    return this.questions.transition(read(id, questionId), input.version, action, actorId, input.note);
  }
}

@ApiTags('admin workflows')
@ApiBearerAuth()
@UseGuards(AuthGuard, PermissionGuard)
@Controller('v1/admin')
export class WorkflowController {
  constructor(
    @Inject(Explanations) private readonly explanations: Explanations,
    @Inject(Reports) private readonly reports: Reports,
    @Inject(Administration) private readonly admin: Administration,
    @Inject(Assets) private readonly assets: Assets,
  ) {}

  @Get('explanation-assignments')
  @RequiresAny(p.explanation, p.assignExplanation, p.review)
  tasks(@CurrentUser() user: Identity, @Query() query: unknown) {
    const { after, mine } = read(assignmentQuery, query);
    return this.explanations.list(user.id, after, mine === 'true');
  }

  @Post('explanation-assignments')
  @Requires(p.assignExplanation)
  @BodyContract(assignmentInput)
  assignExplanation(@CurrentUser() user: Identity, @Body() body: unknown) {
    return this.explanations.assign(read(assignmentInput, body), user.id);
  }

  @Patch('explanation-assignments/:taskId')
  @RequiresAny(p.explanation, p.assignExplanation)
  @BodyContract(explanationInput)
  changeExplanation(@CurrentUser() user: Identity, @Param('taskId') taskId: string, @Body() body: unknown) {
    return this.explanations.change(read(id, taskId), read(explanationInput, body), user.id);
  }

  @Get('reports')
  @Requires(p.readReport)
  listReports(@CurrentUser() user: Identity, @Query() query: unknown) { return this.reports.list(read(reportQuery, query), user.id); }

  @Get('reports/:reportId')
  @Requires(p.readReport)
  report(@Param('reportId') reportId: string) { return this.reports.get(read(id, reportId)); }

  @Patch('reports/:reportId')
  @Requires(p.assignReport)
  @BodyContract(assignReportInput)
  assignReport(@CurrentUser() user: Identity, @Param('reportId') reportId: string, @Body() body: unknown) {
    return this.reports.assign(read(id, reportId), read(assignReportInput, body), user.id);
  }

  @Post('reports/:reportId/resolve')
  @Requires(p.resolveReport)
  @BodyContract(resolveReportInput)
  resolveReport(@CurrentUser() user: Identity, @Param('reportId') reportId: string, @Body() body: unknown) {
    return this.reports.resolve(read(id, reportId), read(resolveReportInput, body), user.id);
  }

  @Get('users')
  @Requires(p.manageAdmin)
  users(@Query() query: unknown) {
    const { after, admins, q, page, pageSize } = read(userDirectoryQuery, query);
    return this.admin.users({ after, page, pageSize, adminsOnly: admins === 'true', search: q });
  }

  @Get('assignees')
  @RequiresAny(p.assignExplanation, p.assignReport)
  assignees(@CurrentUser() user: Identity, @Query() query: unknown) {
    const { kind, after } = read(assigneeQuery, query);
    return this.admin.assignees(user.id, kind, after);
  }

  @Get('roles')
  @Requires(p.manageAdmin)
  roles() { return this.admin.roles(); }

  @Put('users/:userId/roles')
  @Requires(p.manageAdmin)
  @BodyContract(rolesInput)
  setRoles(@CurrentUser() user: Identity, @Param('userId') userId: string, @Body() body: unknown) {
    return this.admin.setRoles(user.id, read(id, userId), read(rolesInput, body).roleCodes);
  }

  @Post('users/:userId/roles')
  @Requires(p.manageAdmin)
  @BodyContract(roleInput)
  grant(@CurrentUser() user: Identity, @Param('userId') userId: string, @Body() body: unknown) {
    return this.admin.changeRole(user.id, read(id, userId), read(roleInput, body).roleCode, true);
  }

  @Delete('users/:userId/roles/:roleId')
  @Requires(p.manageAdmin)
  revoke(@CurrentUser() user: Identity, @Param('userId') userId: string, @Param('roleId') roleId: string) {
    return this.admin.changeRole(user.id, read(id, userId), read(roleInput.shape.roleCode, roleId), false);
  }

  @Get('audit-logs')
  @Requires(p.audit)
  auditLog(@Query() query: unknown) {
    const { after, entity, q, page, pageSize } = read(auditQuery, query);
    return this.admin.history({ after, page, pageSize, entity, search: q });
  }

  @Post('assets')
  @RequiresAny(p.create, p.editOwn, p.editAny, p.explanation)
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('image', { limits: imageUploadLimits }))
  upload(@CurrentUser() user: Identity, @UploadedFile() file: UploadedImage | undefined, @Body() body: unknown) {
    return this.assets.upload(user.id, file, read(uploadBody, body).alt);
  }

  @Get('assets/:assetId')
  @RequiresAny(p.questionRead, p.explanation)
  @Header('Cache-Control', 'private, max-age=86400, immutable')
  async asset(@CurrentUser() user: Identity, @Param('assetId') assetId: string) {
    return imageResponse(await this.assets.adminRead(user.id, read(id, assetId)));
  }
}

@ApiTags('practice')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller('v1')
export class PracticeController {
  constructor(
    @Inject(Practice) private readonly practice: Practice,
    @Inject(Reports) private readonly reports: Reports,
    @Inject(Assets) private readonly assets: Assets,
    @Inject(Questions) private readonly questions: Questions,
  ) {}

  @Get('subjects')
  subjects(@CurrentUser() user: Identity, @Query() query: unknown) {
    const input = read(practiceSubjectQuery, query);
    return this.practice.subjects(user.id, input.multiple === 'true', input.bank);
  }

  @Get('subjects/premium-access')
  premiumAccess(@CurrentUser() user: Identity) { return this.questions.accessCatalog(user.id); }

  @Post('practice/sessions')
  @BodyContract(startInput)
  start(@CurrentUser() user: Identity, @Body() body: unknown) {
    const input = read(startInput, body);
    if (input.bank || input.quizType || input.subsection || input.retrySessionId || input.questionCount !== undefined || input.topicIds !== undefined || input.difficulties !== undefined) {
      return this.practice.startConfigured(user.id, input);
    }
    return this.practice.start(user.id, input.subjectId, input.requestId, input.allowMultiple);
  }

  @Put('practice/sessions/:sessionId/items/:itemId/answer')
  @BodyContract(answerInput)
  answer(
    @CurrentUser() user: Identity, @Param('sessionId') sessionId: string,
    @Param('itemId') itemId: string, @Body() body: unknown,
  ) {
    const input = read(answerInput, body);
    return this.practice.answer(user.id, read(id, sessionId), read(id, itemId),
      'text' in input ? input.text : 'optionIds' in input ? input.optionIds : [input.optionId]);
  }

  @Get('practice/sessions/:sessionId/items/:itemId/assets/:assetId')
  @Header('Cache-Control', 'private, max-age=86400, immutable')
  async asset(@CurrentUser() user: Identity, @Param('sessionId') sessionId: string, @Param('itemId') itemId: string,
    @Param('assetId') assetId: string) {
    return imageResponse(await this.assets.practiceRead(user.id, read(id, sessionId), read(id, itemId), read(id, assetId)));
  }

  @Get('practice/revisions/:revisionId/assets/:assetId')
  @Header('Cache-Control', 'private, max-age=86400, immutable')
  async revisionAsset(@CurrentUser() user: Identity, @Param('revisionId') revisionId: string, @Param('assetId') assetId: string) {
    return imageResponse(await this.assets.revisionRead(user.id, read(id, revisionId), read(id, assetId)));
  }

  @Get('practice/sessions/:sessionId')
  result(@CurrentUser() user: Identity, @Param('sessionId') sessionId: string) {
    return this.practice.result(user.id, read(id, sessionId));
  }

  @Get('progress')
  progress(@CurrentUser() user: Identity) { return this.practice.progress(user.id); }

  @Post('questions/:questionId/reports')
  @BodyContract(reportInput)
  report(@CurrentUser() user: Identity, @Param('questionId') questionId: string, @Body() body: unknown) {
    return this.reports.submit(user.id, read(id, questionId), read(reportInput, body));
  }

  @Get('me/question-reports')
  myReports(@CurrentUser() user: Identity, @Query() query: unknown) {
    return this.reports.mine(user.id, read(pageQuery, query).after);
  }
}
