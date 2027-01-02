import { ConflictException, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { AccountDeletion } from '../src/account-deletion';
import { LegalController } from '../src/legal-controller';
import { guideAnswer, isPlaySafeSupportText } from '../src/support-guides';
import { SupportChat } from '../src/support-chat';

function makeMockDb(overrides: Record<string, unknown> = {}) {
  const calls: string[] = [];
  const tx = {
    profilePhoto: { deleteMany: vi.fn(async () => { calls.push('profilePhoto.deleteMany'); }) },
    supportMessage: { deleteMany: vi.fn(async () => { calls.push('supportMessage.deleteMany'); }) },
    supportConversation: {
      deleteMany: vi.fn(async () => { calls.push('supportConversation.deleteMany'); }),
      findUnique: vi.fn(async () => null),
      count: vi.fn(async () => 0),
      createMany: vi.fn(async () => ({ count: 1 })),
      update: vi.fn(async () => ({})),
    },
    supportTicket: { deleteMany: vi.fn(async () => { calls.push('supportTicket.deleteMany'); }) },
    supportAiUsage: { updateMany: vi.fn(async () => { calls.push('supportAiUsage.updateMany'); }) },
    dailyQuestionAllowance: { deleteMany: vi.fn(async () => { calls.push('dailyQuestionAllowance.deleteMany'); }) },
    offlineQuestionPermit: { deleteMany: vi.fn(async () => { calls.push('offlineQuestionPermit.deleteMany'); }) },
    paymentNotice: { deleteMany: vi.fn(async () => { calls.push('paymentNotice.deleteMany'); }) },
    announcementRead: { deleteMany: vi.fn(async () => { calls.push('announcementRead.deleteMany'); }) },
    learnerNotification: { deleteMany: vi.fn(async () => { calls.push('learnerNotification.deleteMany'); }) },
    customCompetitionReward: { deleteMany: vi.fn(async () => { calls.push('customCompetitionReward.deleteMany'); }) },
    customCompetitionSubmission: { deleteMany: vi.fn(async () => { calls.push('customCompetitionSubmission.deleteMany'); }) },
    syncEventReceipt: { deleteMany: vi.fn(async () => { calls.push('syncEventReceipt.deleteMany'); }) },
    questionBookmark: { deleteMany: vi.fn(async () => { calls.push('questionBookmark.deleteMany'); }) },
    bookmarkSyncState: { deleteMany: vi.fn(async () => { calls.push('bookmarkSyncState.deleteMany'); }) },
    progression: { deleteMany: vi.fn(async () => { calls.push('progression.deleteMany'); }) },
    practiceSession: {
      findMany: vi.fn(async () => [{ id: 'sess-1' }]),
      deleteMany: vi.fn(async () => { calls.push('practiceSession.deleteMany'); }),
    },
    examSelection: { deleteMany: vi.fn(async () => { calls.push('examSelection.deleteMany'); }) },
    answerSelection: { deleteMany: vi.fn(async () => { calls.push('answerSelection.deleteMany'); }) },
    answer: { deleteMany: vi.fn(async () => { calls.push('answer.deleteMany'); }) },
    practiceItem: { deleteMany: vi.fn(async () => { calls.push('practiceItem.deleteMany'); }) },
    userRating: { updateMany: vi.fn(async () => { calls.push('userRating.updateMany'); }) },
    appUser: {
      update: vi.fn(async (args: unknown) => {
        calls.push('appUser.update');
        return args;
      }),
    },
    ...overrides,
  };
  const db = {
    appUser: {
      findUnique: vi.fn(async () => ({ deletedAt: null as Date | null, roles: [] as { roleCode: string }[] })),
    },
    $transaction: vi.fn(async (fn: (client: typeof tx) => Promise<unknown>) => fn(tx)),
  };
  return { db, tx, calls };
}

describe('AccountDeletion', () => {
  const env = { FIREBASE_PROJECT_ID: 'reed-test' } as never;

  it('blocks staff accounts before calling Firebase or touching DB', async () => {
    const { db } = makeMockDb();
    db.appUser.findUnique.mockResolvedValueOnce({ deletedAt: null, roles: [{ roleCode: 'QUESTION_EDITOR' }] });
    const firebaseAuth = { deleteAccount: vi.fn(), signInWithPassword: vi.fn() };
    const service = new AccountDeletion(db as never, firebaseAuth as never, env);

    await expect(service.deleteLearnerAccount('staff-id', 'tok')).rejects.toBeInstanceOf(ForbiddenException);
    expect(firebaseAuth.deleteAccount).not.toHaveBeenCalled();
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it('leaves DB untouched when Firebase returns REAUTH_REQUIRED', async () => {
    const { db } = makeMockDb();
    const firebaseAuth = {
      deleteAccount: vi.fn(async () => {
        throw new ConflictException({ code: 'REAUTH_REQUIRED', message: 'Reauth required' });
      }),
      signInWithPassword: vi.fn(),
    };
    const service = new AccountDeletion(db as never, firebaseAuth as never, env);

    await expect(service.deleteLearnerAccount('user-id', 'old-tok')).rejects.toBeInstanceOf(ConflictException);
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it('deletes bookmarks before sync state, purges non-ranked sessions, and anonymizes AppUser & UserRating', async () => {
    const { db, tx, calls } = makeMockDb();
    const firebaseAuth = { deleteAccount: vi.fn(async () => undefined), signInWithPassword: vi.fn() };
    const service = new AccountDeletion(db as never, firebaseAuth as never, env);

    const result = await service.deleteLearnerAccount('user-id', 'fresh-tok');
    expect(result).toEqual({ deleted: true });
    expect(firebaseAuth.deleteAccount).toHaveBeenCalledWith('fresh-tok');

    // QuestionBookmark MUST be deleted before BookmarkSyncState due to trigger.
    expect(calls.indexOf('announcementRead.deleteMany')).toBeGreaterThan(-1);
    expect(calls.indexOf('learnerNotification.deleteMany')).toBeGreaterThan(-1);
    expect(calls.indexOf('customCompetitionReward.deleteMany')).toBeGreaterThan(-1);
    expect(calls.indexOf('customCompetitionSubmission.deleteMany')).toBeGreaterThan(-1);
    expect(calls.indexOf('questionBookmark.deleteMany')).toBeGreaterThan(-1);
    expect(calls.indexOf('questionBookmark.deleteMany')).toBeLessThan(calls.indexOf('bookmarkSyncState.deleteMany'));

    // Non-ranked session filter
    expect(tx.practiceSession.findMany).toHaveBeenCalledWith({
      where: { userId: 'user-id', competitionEntry: null, dailyExamEntry: null },
      select: { id: true },
    });

    // Leaderboard anonymization & AppUser unlink
    expect(tx.userRating.updateMany).toHaveBeenCalledWith({
      where: { userId: 'user-id' },
      data: { displayName: 'Deleted learner' },
    });
    expect(tx.appUser.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'user-id' },
      data: expect.objectContaining({
        firebaseProjectId: null,
        firebaseUid: null,
        displayName: null,
        email: null,
        deletedAt: expect.any(Date),
      }),
    }));
  });
});

describe('LegalController', () => {
  function makeRes() {
    let statusCode = 0;
    let body = '';
    const res = {
      status(code: number) {
        statusCode = code;
        return res;
      },
      send(html: string) {
        body = html;
        return res;
      },
    };
    return { res, result: () => ({ statusCode, body }) };
  }

  it('serves bilingual privacy policy without inline scripts or payment-web links', () => {
    const controller = new LegalController({ deleteByCredentials: vi.fn() } as never);
    const { res, result } = makeRes();
    controller.privacy(res as never);
    const { statusCode, body } = result();
    expect(statusCode).toBe(200);
    expect(body).toContain('Reed Privacy Policy');
    expect(body).toContain('ကိုယ်ရေးလုံခြုံမှု မူဝါဒ');
    expect(body).toContain('/legal/delete-account');
    expect(body).not.toContain('<script');
    expect(body).not.toContain('payment-web');
  });

  it('validates web deletion form, handles invalid credentials, and rate limits repeated attempts', async () => {
    const deleteByCredentials = vi.fn(async () => {
      throw new UnauthorizedException('Invalid');
    });
    const controller = new LegalController({ deleteByCredentials } as never);
    const req = { ip: '198.51.100.1', socket: { remoteAddress: '198.51.100.1' } };

    const bad = makeRes();
    await controller.deleteAccountSubmit(req as never, {
      email: 'learner@example.com', password: 'pw', confirmText: 'NO', confirmCheck: 'yes',
    }, bad.res as never);
    expect(bad.result().statusCode).toBe(400);

    for (let i = 0; i < 4; i++) {
      const attempt = makeRes();
      await controller.deleteAccountSubmit(req as never, {
        email: 'learner@example.com', password: 'wrong', confirmText: 'DELETE', confirmCheck: 'yes',
      }, attempt.res as never);
      expect(attempt.result().statusCode).toBe(401);
    }

    const limited = makeRes();
    await controller.deleteAccountSubmit(req as never, {
      email: 'learner@example.com', password: 'wrong', confirmText: 'DELETE', confirmCheck: 'yes',
    }, limited.res as never);
    expect(limited.result().statusCode).toBe(429);
  });
});

describe('Google Play consumption-only support replies', () => {
  it('flags KPay, Wave, Buy Premium, and private beta wording', () => {
    expect(isPlaySafeSupportText('Open Subscriptions to check your status.')).toBe(true);
    expect(isPlaySafeSupportText('Pay using KPay or Wave.')).toBe(false);
    expect(isPlaySafeSupportText('Tap Buy Premium on your profile.')).toBe(false);
    expect(isPlaySafeSupportText('Available in the private Android beta.')).toBe(false);
  });

  it('returns neutral consumption-only guide answers in play distribution', () => {
    for (const lang of ['en', 'my'] as const) {
      const payment = guideAnswer('payment', lang, 'how to pay with kpay', 'help', 'play');
      const access = guideAnswer('access', lang, 'premium', 'help', 'play');
      const chapters = guideAnswer('chapters', lang, 'choose chapters', 'help', 'play');
      for (const text of [payment, access, chapters]) {
        expect(isPlaySafeSupportText(text)).toBe(true);
      }
    }
  });

  it('does not emit OPEN_KPAY_PAYMENTS when distribution is play', async () => {
    const savedMessages: Array<{ answer: string; source: string; notice?: string }> = [];
    const db = {
      $transaction: async (fn: (tx: unknown) => Promise<unknown>) => fn({
        $queryRaw: async () => [],
        supportConversation: {
          findUnique: async () => ({ userId: 'u1', deletedAt: null }),
          update: async () => ({}),
        },
        supportMessage: {
          findUnique: async () => null,
          count: async () => 0,
          findMany: async () => [],
          create: async () => ({ id: 'm1' }),
        },
      }),
      supportMessage: {
        updateMany: async ({ data }: { data: { answer: string; source: string; notice?: string } }) => {
          savedMessages.push(data);
        },
        findUnique: async () => ({
          id: 'm1', requestId: '00000000-0000-4000-8000-000000000001',
          question: 'How do I pay with KPay?', createdAt: new Date(),
          ...savedMessages[0],
        }),
      },
    };
    const knowledge = { lookup: async () => [], selected: async () => null };
    const ai = { route: async () => ({}), converse: async () => ({}) };
    const env = {
      SUPPORT_CHAT_MAX_INPUT: 1000,
      SUPPORT_CHAT_MAX_CONVERSATIONS: 10,
      SUPPORT_CHAT_MAX_TURNS: 50,
      AI_CONVERSATION_ENABLED: false,
    };
    const chat = new SupportChat(db as never, knowledge as never, ai as never, env as never);
    const result = await chat.send(
      'u1',
      {
        conversationId: '00000000-0000-4000-8000-000000000002',
        requestId: '00000000-0000-4000-8000-000000000001',
        language: 'en',
        message: 'How do I pay with KPay?',
      },
      async () => ({ access: { access: 'FREE' }, reviews: [] }),
      'account',
      'play',
    );
    expect(result.notice).toBeUndefined();
    expect(isPlaySafeSupportText(result.answer ?? '')).toBe(true);
  });
});
