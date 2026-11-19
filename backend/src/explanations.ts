import { ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { audit } from './audit';
import { codesFor, requireCode } from './auth';
import { Database } from './database';
import { permissions as p } from './permissions';
import { activeAssignmentStates, Questions, revisionDetails } from './questions';
import type { AssignmentInput, ExplanationInput } from './workflow-contracts';

const include = {
  decisions: { orderBy: { createdAt: 'desc' as const }, take: 30 },
  workingRevision: { include: {
    ...revisionDetails, decisions: { orderBy: { createdAt: 'desc' as const }, take: 10 },
  } },
};

@Injectable()
export class Explanations {
  constructor(@Inject(Database) private readonly db: Database, @Inject(Questions) private readonly questions: Questions) {}

  async list(actorId: string, after?: string, mine = false) {
    const codes = await codesFor(this.db, actorId);
    const canManage = codes.includes(p.assignExplanation) || codes.includes(p.review);
    if (!canManage) requireCode(codes, p.explanation);
    const rows = await this.db.explanationAssignment.findMany({
      where: { assigneeId: !canManage || mine ? actorId : undefined,
        status: mine ? { in: activeAssignmentStates } : undefined, ...(after ? { id: { gt: after } } : {}) },
      orderBy: { id: 'asc' }, take: 21, include,
    });
    return { items: rows.slice(0, 20), next: rows.length > 20 ? rows[19]?.id : null };
  }

  assign(input: AssignmentInput, actorId: string) {
    return this.db.serializable(async (tx) => {
      requireCode(await codesFor(tx, actorId), p.assignExplanation);
      requireCode(await codesFor(tx, input.assigneeId), p.explanation);
      const latest = await this.questions.head(tx, input.questionId);
      if (latest.id !== input.revisionId || !['DRAFT', 'CHANGES_REQUESTED'].includes(latest.status)) {
        throw new ConflictException('Assign the current draft revision');
      }
      const active = await tx.explanationAssignment.findFirst({
        where: { questionId: input.questionId, status: { in: activeAssignmentStates } }, select: { id: true },
      });
      if (active) throw new ConflictException('This question already has an active assignment');
      const { revisionId, ...fields } = input;
      const task = await tx.explanationAssignment.create({
        data: { ...fields, sourceRevisionId: revisionId, workingRevisionId: revisionId, assignedById: actorId }, include,
      });
      await audit(tx, actorId, 'explanation.assign', 'assignment', task.id, {
        revisionId, questionId: input.questionId, assigneeId: input.assigneeId,
      });
      return task;
    });
  }

  change(taskId: string, input: ExplanationInput, actorId: string) {
    return this.db.serializable(async (tx) => {
      const codes = await codesFor(tx, actorId);
      requireCode(codes, input.action === 'cancel' ? p.assignExplanation : p.explanation);
      const task = await tx.explanationAssignment.findUnique({ where: { id: taskId } });
      if (!task || (input.action !== 'cancel' && task.assigneeId !== actorId)) throw new NotFoundException('Assignment not found');
      if (task.version !== input.version || !['ASSIGNED', 'CHANGES_REQUESTED'].includes(task.status)) {
        throw new ConflictException('The assignment changed or is no longer editable');
      }
      if (input.action === 'cancel') {
        await audit(tx, actorId, 'explanation.cancel', 'assignment', taskId, { note: input.note });
        return tx.explanationAssignment.update({
          where: { id: taskId }, data: { status: 'CANCELLED', version: { increment: 1 } }, include,
        });
      }
      const latest = await this.questions.head(tx, task.questionId);
      if (latest.id !== task.workingRevisionId) throw new ConflictException('The assigned draft changed');
      if (input.action === 'submit') {
        if (latest.explanationAuthorId !== actorId || latest.id === task.sourceRevisionId) {
          throw new ForbiddenException('Save your explanation before submitting');
        }
        await this.questions.transitionIn(tx, latest, 'submit', actorId, undefined, task.id);
        return tx.explanationAssignment.findUniqueOrThrow({ where: { id: taskId }, include });
      }
      const next = await this.questions.saveExplanation(tx, latest, actorId, input.explanation, input.explanationImageId, input.note);
      await audit(tx, actorId, 'explanation.save', 'assignment', taskId, { revisionId: next.id, previousRevisionId: latest.id });
      return tx.explanationAssignment.update({
        where: { id: taskId }, data: { workingRevisionId: next.id, status: 'ASSIGNED', version: { increment: 1 } }, include,
      });
    });
  }
}
