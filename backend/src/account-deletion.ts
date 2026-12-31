import { ForbiddenException, Inject, Injectable } from '@nestjs/common';
import { FirebaseAuth } from './auth';
import { ENV, type Environment } from './config';
import { Database } from './database';

export const deleteAccountConfirmation = { confirm: true as const };

@Injectable()
export class AccountDeletion {
  constructor(
    @Inject(Database) private readonly db: Database,
    @Inject(FirebaseAuth) private readonly firebaseAuth: FirebaseAuth,
    @Inject(ENV) private readonly environment: Environment,
  ) {}

  async deleteLearnerAccount(userId: string, idToken: string): Promise<{ deleted: true }> {
    const existing = await this.db.appUser.findUnique({
      where: { id: userId },
      select: { deletedAt: true, roles: { select: { roleCode: true } } },
    });
    if (!existing) {
      await this.firebaseAuth.deleteAccount(idToken);
      return { deleted: true };
    }
    if (existing.roles.length > 0) {
      throw new ForbiddenException({
        code: 'STAFF_ACCOUNT_PROTECTED',
        message: 'Staff accounts cannot be self-deleted from the learner app.',
      });
    }
    if (existing.deletedAt) {
      return { deleted: true };
    }

    // Delete from Firebase first so REAUTH_REQUIRED or transient 503 leaves DB untouched.
    await this.firebaseAuth.deleteAccount(idToken);

    await this.db.$transaction(async (tx) => {
      await tx.profilePhoto.deleteMany({ where: { userId } });
      await tx.supportMessage.deleteMany({ where: { conversation: { userId } } });
      await tx.supportConversation.deleteMany({ where: { userId } });
      await tx.supportTicket.deleteMany({ where: { userId } });
      await tx.supportAiUsage.updateMany({ where: { userId }, data: { userId: null } });
      await tx.dailyQuestionAllowance.deleteMany({ where: { userId } });
      await tx.offlineQuestionPermit.deleteMany({ where: { userId } });
      await tx.paymentNotice.deleteMany({ where: { userId } });
      await tx.announcementRead.deleteMany({ where: { userId } });
      await tx.learnerNotification.deleteMany({ where: { userId } });
      await tx.customCompetitionReward.deleteMany({ where: { userId } });
      await tx.customCompetitionSubmission.deleteMany({ where: { userId } });
      await tx.syncEventReceipt.deleteMany({ where: { userId } });

      // Order matters: QuestionBookmark_sync trigger writes to BookmarkSyncState on delete.
      await tx.questionBookmark.deleteMany({ where: { userId } });
      await tx.bookmarkSyncState.deleteMany({ where: { userId } });
      await tx.progression.deleteMany({ where: { userId } });

      // Delete only non-ranked sessions; sessions referenced by CompetitionEntry or
      // DailyExamEntry are preserved to respect immutable triggers and onDelete: Restrict.
      const removableSessions = await tx.practiceSession.findMany({
        where: { userId, competitionEntry: null, dailyExamEntry: null },
        select: { id: true },
      });
      const sessionIds = removableSessions.map((row) => row.id);
      if (sessionIds.length > 0) {
        await tx.examSelection.deleteMany({ where: { item: { sessionId: { in: sessionIds } } } });
        await tx.answerSelection.deleteMany({ where: { answer: { item: { sessionId: { in: sessionIds } } } } });
        await tx.answer.deleteMany({ where: { item: { sessionId: { in: sessionIds } } } });
        await tx.practiceItem.deleteMany({ where: { sessionId: { in: sessionIds } } });
        await tx.practiceSession.deleteMany({ where: { id: { in: sessionIds } } });
      }

      await tx.userRating.updateMany({ where: { userId }, data: { displayName: 'Deleted learner' } });
      await tx.appUser.update({
        where: { id: userId },
        data: {
          firebaseProjectId: null,
          firebaseUid: null,
          displayName: null,
          email: null,
          lastActiveDay: null,
          schoolGrade: null,
          subjectCombination: null,
          curriculumUpdatedAt: null,
          deletedAt: new Date(),
        },
      });
    });

    return { deleted: true };
  }

  async deleteByCredentials(email: string, password: string): Promise<{ deleted: true }> {
    const { idToken, localId } = await this.firebaseAuth.signInWithPassword(email, password);
    const user = await this.db.appUser.findUnique({
      where: {
        firebaseProjectId_firebaseUid: {
          firebaseProjectId: this.environment.FIREBASE_PROJECT_ID,
          firebaseUid: localId,
        },
      },
      select: { id: true },
    });
    if (!user) {
      await this.firebaseAuth.deleteAccount(idToken);
      return { deleted: true };
    }
    return this.deleteLearnerAccount(user.id, idToken);
  }
}
