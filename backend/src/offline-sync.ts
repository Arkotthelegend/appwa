import { ConflictException, HttpException, Inject, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Database } from './database';
import { LearningProgress } from './learning-progress';
import { LearningClock } from './learning-sessions';
import { OfflineCursors, sha256 } from './offline-cursors';
import { eventInput, type SyncEvent } from './offline-contracts';
import { gradeChoices, updateProgress } from './practice';
import { readableRevision } from './entitlements';
import { Membership } from './membership';

class EventConflict extends Error {
  constructor(readonly code: string, readonly retryable = false) { super(code); }
}

type Ack = { eventId: string | null; status: 'ACCEPTED' | 'REJECTED' | 'RETRY'; code?: string };
const eventTime = (reported: string, now: Date, earliest?: Date) =>
  new Date(Math.max(earliest?.getTime() ?? 0, Math.min(now.getTime(), Date.parse(reported))));

@Injectable()
export class OfflineSync {
  constructor(
    @Inject(Database) private readonly db: Database,
    @Inject(LearningClock) private readonly clock: LearningClock,
    @Inject(OfflineCursors) private readonly cursors: OfflineCursors,
    @Inject(LearningProgress) private readonly progress: LearningProgress,
    @Inject(Membership) private readonly membership: Membership,
  ) {}

  async ingest(owner: string, input: Record<string, unknown>[]) {
    const results: Ack[] = [];
    const blocked = new Set<string>();
    for (const candidate of input) {
      const event = eventInput.safeParse(candidate);
      if (!event.success) {
        if (typeof candidate.sessionId === 'string') blocked.add(candidate.sessionId);
        results.push({ eventId: typeof candidate.eventId === 'string' ? candidate.eventId.slice(0, 36) : null,
          status: 'REJECTED', code: 'INVALID_EVENT' });
        continue;
      }
      const data = event.data;
      const aggregate = 'sessionId' in data ? data.sessionId : null;
      if (aggregate && blocked.has(aggregate)) {
        results.push({ eventId: data.eventId, status: 'RETRY', code: 'EARLIER_EVENT_FAILED' });
        continue;
      }
      try {
        await this.accept(owner, data);
        results.push({ eventId: data.eventId, status: 'ACCEPTED' });
      } catch (error) {
        if (aggregate) blocked.add(aggregate);
        if (error instanceof EventConflict) {
          results.push({ eventId: data.eventId, status: error.retryable ? 'RETRY' : 'REJECTED', code: error.code });
        } else if (error instanceof ConflictException || (error instanceof Prisma.PrismaClientKnownRequestError &&
          ['P1001', 'P1002', 'P1008', 'P2024', 'P2028'].includes(error.code))) {
          results.push({ eventId: data.eventId, status: 'RETRY', code: 'TEMPORARY_FAILURE' });
        } else {
          // Previously committed events still have receipts if the entire response is lost.
          throw error;
        }
      }
    }
    return { results };
  }

  private accept(owner: string, event: SyncEvent) {
    const fingerprint = sha256(JSON.stringify(event));
    return this.db.serializable(async (tx) => {
      const key = { userId: owner, eventId: event.eventId };
      const receipt = await tx.syncEventReceipt.findUnique({ where: { userId_eventId: key } });
      if (receipt) {
        if (receipt.fingerprint !== fingerprint) throw new EventConflict('EVENT_ID_REUSED');
        return;
      }
      await this.apply(tx, owner, event);
      await tx.syncEventReceipt.create({ data: { ...key, fingerprint } });
    }, true);
  }

  private async apply(tx: Prisma.TransactionClient, owner: string, event: SyncEvent) {
    if (event.type === 'BOOKMARK_SET') {
      if (event.bookmarked) {
        const question = await tx.question.findFirst({
          where: { id: event.questionId, rankedOnly: false, revisions: { some: {
            publishedAt: { not: null }, AND: await readableRevision(tx, owner),
          } } }, select: { id: true },
        });
        if (!question) throw new EventConflict('QUESTION_UNAVAILABLE');
        await tx.questionBookmark.createMany({ data: { userId: owner, questionId: event.questionId }, skipDuplicates: true });
      } else {
        await tx.questionBookmark.deleteMany({ where: { userId: owner, questionId: event.questionId } });
      }
      return;
    }
    if (event.type === 'PRACTICE_START') {
      const claimed = await tx.practiceSession.findUnique({ where: { id: event.sessionId }, select: { id: true } });
      if (claimed) throw new EventConflict('SESSION_ID_IN_USE');
      const now = await this.clock.now(tx);
      let granted: string[] = [];
      if (event.accessToken) {
        const permit = await this.cursors.verify(event.accessToken, owner, 'offline-premium').catch(() => null);
        const started = Date.parse(event.startedAt);
        if (!permit?.issuedAt || !permit.expiresAt || permit.value !== event.subjectId || started < permit.issuedAt ||
          started > now.getTime() + 30_000 ||
          started >= permit.expiresAt || now.getTime() - permit.expiresAt > 30 * 86_400_000) {
          throw new EventConflict('PREMIUM_OFFLINE_AUTHORIZATION_INVALID');
        }
        granted = permit.revisions ?? [];
      }
      const revisions = await tx.questionRevision.findMany({ where: {
        id: { in: event.items.map(({ revisionId }) => revisionId) }, publishedAt: { not: null },
        status: { in: ['PUBLISHED', 'ARCHIVED'] }, topic: { subjectId: event.subjectId }, question: { rankedOnly: false },
        OR: [{ question: { isPremium: false } }, { id: { in: granted } }],
      }, select: { id: true, questionId: true } });
      if (revisions.length !== event.items.length || new Set(revisions.map(({ questionId }) => questionId)).size !== revisions.length) {
        throw new EventConflict('REVISION_UNAVAILABLE');
      }
      if (await tx.practiceItem.count({ where: { id: { in: event.items.map(({ itemId }) => itemId) } } })) {
        throw new EventConflict('ITEM_ID_IN_USE');
      }
      if (!await this.membership.consumeOffline(tx, owner, event.questionPermit, Date.parse(event.startedAt), now, event.items.length)) {
        throw new EventConflict('OFFLINE_QUESTION_ALLOWANCE_INVALID');
      }
      await tx.practiceSession.create({ data: {
        id: event.sessionId, userId: owner, subjectId: event.subjectId, source: 'OFFLINE',
        createdAt: eventTime(event.startedAt, now),
        items: { create: event.items.map(({ itemId, revisionId }, position) => ({ id: itemId, revisionId, position })) },
      } });
      return;
    }
    const session = await tx.practiceSession.findFirst({
      where: { id: event.sessionId, userId: owner, mode: 'PRACTICE', source: 'OFFLINE' },
      select: { id: true, subjectId: true, createdAt: true, completedAt: true },
    });
    if (!session) {
      if (await tx.practiceSession.count({ where: { id: event.sessionId } })) throw new EventConflict('SESSION_UNAVAILABLE');
      throw new EventConflict('SESSION_PENDING', true);
    }
    if (event.type === 'PRACTICE_COMPLETE') {
      if (session.completedAt) return;
      const last = await tx.answer.aggregate({ where: { item: { sessionId: session.id } }, _max: { answeredAt: true } });
      const completedAt = eventTime(event.completedAt, await this.clock.now(tx), last._max.answeredAt ?? session.createdAt);
      await tx.practiceSession.update({ where: { id: session.id }, data: { completedAt } });
      return;
    }
    if (session.completedAt) throw new EventConflict('SESSION_COMPLETE');
    const item = await tx.practiceItem.findFirst({
      where: { id: event.itemId, sessionId: session.id },
      select: { revisionId: true, answer: { select: { itemId: true } },
        revision: { select: { type: true, options: { select: { id: true, isCorrect: true } } } } },
    });
    if (!item) throw new EventConflict('ITEM_UNAVAILABLE');
    if (item.answer) throw new EventConflict('ANSWER_ALREADY_SAVED');
    let isCorrect: boolean;
    try {
      isCorrect = gradeChoices(item.revision.options, event.optionIds, item.revision.type === 'MULTIPLE_CHOICE');
    } catch (error) {
      if (error instanceof HttpException && error.getStatus() === 400) throw new EventConflict('INVALID_SELECTION');
      throw error;
    }
    const answeredAt = eventTime(event.answeredAt, await this.clock.now(tx), session.createdAt);
    const { itemId, optionIds } = event;
    await tx.answer.create({ data: { itemId, revisionId: item.revisionId, optionId: optionIds[0]!, isCorrect, answeredAt } });
    await tx.answerSelection.createMany({ data: optionIds.map((optionId) => ({ itemId, revisionId: item.revisionId, optionId })) });
    if (session.subjectId) await updateProgress(tx, owner, session.subjectId, 1, Number(isCorrect));
  }

  async status(owner: string) {
    const last = await this.db.syncEventReceipt.findFirst({
      where: { userId: owner }, orderBy: { receivedAt: 'desc' }, select: { receivedAt: true },
    });
    return { lastAcceptedAt: last?.receivedAt ?? null };
  }

  async progressPage(owner: string, token?: string) {
    const previous = token ? BigInt((await this.cursors.verify(token, owner, 'progress')).value) : 0n;
    const rows = await this.db.bookmarkSyncState.findMany({
      where: { userId: owner, version: { gt: previous } }, orderBy: { version: 'asc' }, take: 101,
      select: { questionId: true, bookmarked: true, version: true },
    });
    const items = rows.slice(0, 100);
    const version = items.at(-1)?.version ?? previous;
    return {
      bookmarks: items.map(({ version: _version, ...item }) => item),
      cursor: await this.cursors.sign({ owner, scope: 'progress', value: version.toString() }),
      more: rows.length > 100,
      summary: token && rows.length > 100 ? null : await this.progress.summary(owner),
    };
  }
}
