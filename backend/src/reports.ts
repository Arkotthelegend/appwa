import { BadRequestException, ConflictException, HttpException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { audit } from './audit';
import { codesFor, requireCode } from './auth';
import { Database } from './database';
import { readableRevision } from './entitlements';
import { createLearnerNotification } from './notifications';
import { permissions as p } from './permissions';
import type { ReportAssignment, ReportInput, ReportQuery, ReportResolution } from './workflow-contracts';

const link = {
  revision: { select: {
    questionId: true, prompt: true, number: true, topic: { select: { name: true, subject: { select: { id: true, name: true } } } },
  } },
  assignee: { select: { displayName: true, email: true } },
} satisfies Prisma.QuestionReportInclude;
const adminLink = {
  ...link,
  user: { select: { displayName: true, email: true } },
} satisfies Prisma.QuestionReportInclude;
const learnerSelect = {
  id: true, revisionId: true, reasonCode: true, reason: true, status: true,
  resolution: true, createdAt: true, updatedAt: true, closedAt: true, ...link,
} satisfies Prisma.QuestionReportSelect;

@Injectable()
export class Reports {
  constructor(@Inject(Database) private readonly db: Database) {}

  submit(userId: string, questionId: string, input: ReportInput) {
    return this.db.serializable(async (tx) => {
      const revision = await tx.questionRevision.findFirst({
        where: { id: input.revisionId, questionId, question: { rankedOnly: false }, AND: await readableRevision(tx, userId),
          practiceItems: { some: { session: { userId } } } },
        select: { id: true },
      });
      if (!revision) throw new NotFoundException('Question revision was not part of your practice');
      const duplicate = await tx.questionReport.findFirst({
        where: { userId, revisionId: revision.id, reasonCode: input.reason }, select: { id: true },
      });
      if (duplicate) throw new ConflictException('You already reported this issue for this revision');
      const hourAgo = new Date(Date.now() - 3600_000);
      if (await tx.questionReport.count({ where: { userId, createdAt: { gte: hourAgo } } }) >= 5) {
        throw new HttpException('You can submit up to five reports per hour', 429);
      }
      const report = await tx.questionReport.create({
        data: { userId, revisionId: revision.id, reasonCode: input.reason, reason: input.details ?? '',
          dedupeKey: [userId, revision.id, input.reason].join(':') },
        select: learnerSelect,
      });
      await tx.reportEvent.create({ data: { reportId: report.id, actorId: userId, action: 'SUBMITTED', detail: {} } });
      return report;
    }, true);
  }

  async mine(userId: string, after?: string) {
    if (after && !(await this.db.questionReport.findFirst({ where: { id: after, userId }, select: { id: true } }))) {
      throw new NotFoundException('Report not found');
    }
    const rows = await this.db.questionReport.findMany({
      where: { userId }, ...(after ? { cursor: { id: after }, skip: 1 } : {}),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 31, select: learnerSelect,
    });
    const readable = await readableRevision(this.db, userId);
    const allowed = readable.OR && new Set((await this.db.questionRevision.findMany({
      where: { id: { in: rows.map((row) => row.revisionId) }, AND: readable }, select: { id: true },
    })).map((row) => row.id));
    return this.page(rows.map((row) => allowed && !allowed.has(row.revisionId) ?
      { ...row, revision: { ...row.revision, prompt: 'Premium question' } } : row));
  }

  async list(query: ReportQuery, actorId: string) {
    const { after, status, reason, subjectId, questionId, priority, from, to, mine } = query;
    const rows = await this.db.questionReport.findMany({
      where: {
        status, reasonCode: reason, priority, assigneeId: mine ? actorId : undefined,
        ...(from || to ? { createdAt: { gte: from ? new Date(from) : undefined, lte: to ? new Date(to) : undefined } } : {}),
        ...(subjectId || questionId ? { revision: { questionId, ...(subjectId ? { topic: { subjectId } } : {}) } } : {}),
      },
      ...(after ? { cursor: { id: after }, skip: 1 } : {}),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 31, include: adminLink,
    });
    return this.page(rows);
  }

  async get(reportId: string) {
    const report = await this.db.questionReport.findUnique({
      where: { id: reportId }, include: {
        ...adminLink,
        events: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], include: { actor: { select: { displayName: true, email: true } } } },
        duplicateOf: { select: { id: true, status: true } },
      },
    });
    if (!report) throw new NotFoundException('Report not found');
    return report;
  }

  assign(reportId: string, input: ReportAssignment, actorId: string) {
    return this.db.serializable(async (tx) => {
      requireCode(await codesFor(tx, actorId), p.assignReport);
      await this.open(tx, reportId, input.version);
      if (input.assigneeId) requireCode(await codesFor(tx, input.assigneeId), p.resolveReport);
      const report = await tx.questionReport.update({
        where: { id: reportId }, data: { assigneeId: input.assigneeId, priority: input.priority, version: { increment: 1 } },
        include: link,
      });
      await this.record(tx, reportId, actorId, 'UPDATED', { assigneeId: report.assigneeId, priority: report.priority });
      return report;
    });
  }

  resolve(reportId: string, input: ReportResolution, actorId: string) {
    return this.db.serializable(async (tx) => {
      requireCode(await codesFor(tx, actorId), p.resolveReport);
      const current = await this.open(tx, reportId, input.version);
      if (input.duplicateOfId) {
        const canonical = input.duplicateOfId !== reportId && await tx.questionReport.findFirst({
          where: { id: input.duplicateOfId, revision: { questionId: current.revision.questionId }, duplicateOfId: null },
          select: { id: true },
        });
        if (!canonical) throw new BadRequestException('Choose another primary report for the same question');
        if (await tx.questionReport.count({ where: { duplicateOfId: reportId } })) {
          throw new ConflictException('A primary report with existing duplicates cannot be marked duplicate');
        }
      }
      const report = await tx.questionReport.update({
        where: { id: reportId }, data: {
          status: input.status, resolution: input.note, duplicateOfId: input.duplicateOfId,
          closedAt: new Date(), version: { increment: 1 },
        }, include: link,
      });
      await this.record(tx, reportId, actorId, input.status, { note: input.note, duplicateOfId: input.duplicateOfId ?? null });
      const titleEn = input.status === 'RESOLVED'
        ? 'Your report was resolved'
        : input.status === 'DUPLICATE'
          ? 'Your report was marked duplicate'
          : 'Update on your report';
      const titleMy = input.status === 'RESOLVED'
        ? 'သင့်တိုင်ကြားချက်ကို ဖြေရှင်းပြီးပါပြီ'
        : input.status === 'DUPLICATE'
          ? 'သင့်တိုင်ကြားချက်ကို ထပ်နေသည်ဟု မှတ်သားထားသည်'
          : 'သင့်တိုင်ကြားချက်အတွက် အကြောင်းပြန်ချက်';
      const trimmedNote = input.note.trim();
      const excerpt = current.revision.prompt.replace(/\s+/g, ' ').trim().slice(0, 120);
      await createLearnerNotification(tx, {
        userId: current.userId,
        category: 'REPORTS',
        kind: 'REPORT_REPLY',
        titleEn,
        titleMy,
        bodyEn: trimmedNote || (excerpt ? `Regarding: ${excerpt}` : 'An admin updated your question report.'),
        bodyMy: trimmedNote || (excerpt ? `မေးခွန်း: ${excerpt}` : 'အက်ဒမင်မှ သင့်တိုင်ကြားချက်ကို အကြောင်းပြန်ထားပါသည်။'),
        referenceId: report.id,
        metadata: { status: input.status, questionId: current.revision.questionId },
      });
      return report;
    });
  }

  private async open(tx: Prisma.TransactionClient, reportId: string, version: number) {
    const report = await tx.questionReport.findUnique({ where: { id: reportId }, include: link });
    if (!report) throw new NotFoundException('Report not found');
    if (report.version !== version || report.status !== 'OPEN') throw new ConflictException('Report changed or is closed');
    return report;
  }

  private async record(tx: Prisma.TransactionClient, reportId: string, actorId: string, action: string, detail: Prisma.InputJsonObject) {
    await tx.reportEvent.create({ data: { reportId, actorId, action, detail } });
    await audit(tx, actorId, 'report.' + action.toLowerCase(), 'report', reportId);
  }

  private page<T extends { id: string }>(rows: T[]) {
    return { items: rows.slice(0, 30), next: rows.length > 30 ? rows[29]?.id : null };
  }
}
