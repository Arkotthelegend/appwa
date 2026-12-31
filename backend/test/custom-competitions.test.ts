import 'reflect-metadata';
import { BadRequestException, ConflictException, ForbiddenException, GoneException } from '@nestjs/common';
import sharp from 'sharp';
import { describe, expect, it, vi } from 'vitest';
import { CustomCompetitionAdminController, CustomCompetitionController } from '../src/custom-competition-controller';
import {
  CustomCompetitions,
  compressCompetitionImage,
  competitionPhase,
  customCompetitionInput,
  yangonRange,
} from '../src/custom-competitions';
import { permissions as p } from '../src/permissions';

async function makePng(width = 800, height = 600): Promise<Buffer> {
  return sharp({
    create: {
      width,
      height,
      channels: 4,
      background: { r: 240, g: 185, b: 11, alpha: 1 },
    },
  })
    .png()
    .toBuffer();
}

function makeMockDb(initialNow: Date) {
  const competitions = new Map<string, any>();
  const posters = new Map<string, any>();
  const submissions = new Map<string, any>();
  const images = new Map<string, any>();
  const rewards = new Map<string, any>();
  const notifications: any[] = [];
  const auditLogs: any[] = [];
  let idSeq = 1;
  const nextId = () => `00000000-0000-4000-8000-${String(idSeq++).padStart(12, '0')}`;

  const hydrateReward = (submissionId: string) => {
    const r = [...rewards.values()].find((item) => item.submissionId === submissionId);
    if (!r) return null;
    return {
      ...r,
      awardedBy: { id: r.awardedById, displayName: 'Super Admin', email: 'super@example.com' },
    };
  };

  const hydrateAdminSubmission = (s: any) => ({
    ...s,
    competition: competitions.get(s.competitionId),
    user: { id: s.userId, displayName: 'Aye Aye', email: 'aye@example.com' },
    reviewedBy: s.reviewedById ? { id: s.reviewedById, displayName: 'Admin', email: 'admin@example.com' } : null,
    images: [...images.values()].filter((i) => i.submissionId === s.id).sort((a, b) => a.position - b.position),
    reward: hydrateReward(s.id),
  });

  const tx: any = {
    userRole: {
      findMany: vi.fn(async ({ where }: any) =>
        where.userId === 'super-1'
          ? [{ role: { permissions: [{ permissionCode: p.competition }] } }]
          : [],
      ),
    },
    customCompetition: {
      findMany: vi.fn(async ({ where }: any = {}) => {
        const list = [...competitions.values()].filter((row) => !where?.status || row.status === where.status);
        return list.map((row) => ({
          ...row,
          poster: posters.has(row.id) ? posters.get(row.id) : null,
          submissions: [...submissions.values()]
            .filter((s) => s.competitionId === row.id)
            .map((s) => ({
              ...s,
              images: [...images.values()]
                .filter((i) => i.submissionId === s.id)
                .sort((a, b) => a.position - b.position),
            })),
          _count: {
            submissions: [...submissions.values()].filter((s) => s.competitionId === row.id).length,
          },
        }));
      }),
      findFirst: vi.fn(async ({ where }: any) => {
        const row = competitions.get(where.id);
        if (!row) return null;
        if (where.status && row.status !== where.status) return null;
        return {
          ...row,
          poster: posters.has(row.id) ? posters.get(row.id) : null,
          submissions: [...submissions.values()]
            .filter((s) => s.competitionId === row.id && (!where.submissions?.where?.userId || s.userId === where.submissions.where.userId))
            .map((s) => ({
              ...s,
              images: [...images.values()]
                .filter((i) => i.submissionId === s.id)
                .sort((a, b) => a.position - b.position),
            })),
        };
      }),
      findUnique: vi.fn(async ({ where }: any) => {
        const row = competitions.get(where.id);
        if (!row) return null;
        return {
          ...row,
          _count: {
            submissions: [...submissions.values()].filter((s) => s.competitionId === row.id).length,
          },
        };
      }),
      create: vi.fn(async ({ data }: any) => {
        const id = nextId();
        const now = new Date();
        const { poster, ...fields } = data;
        const row = { id, ...fields, version: 1, createdAt: now, updatedAt: now };
        competitions.set(id, row);
        if (poster?.create) {
          posters.set(id, { competitionId: id, ...poster.create, updatedAt: now });
        }
        return {
          ...row,
          poster: posters.get(id) ?? null,
          _count: { submissions: 0 },
        };
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const row = competitions.get(where.id);
        const updated = {
          ...row,
          ...data,
          version: data.version?.increment ? row.version + data.version.increment : row.version,
          updatedAt: new Date(),
        };
        competitions.set(where.id, updated);
        return {
          ...updated,
          _count: {
            submissions: [...submissions.values()].filter((s) => s.competitionId === where.id).length,
          },
        };
      }),
      delete: vi.fn(async ({ where }: any) => {
        competitions.delete(where.id);
        posters.delete(where.id);
      }),
    },
    customCompetitionPoster: {
      findFirst: vi.fn(async ({ where }: any) => {
        const comp = competitions.get(where.competitionId);
        if (!comp || (where.competition?.status && comp.status !== where.competition.status)) return null;
        return posters.get(where.competitionId) ?? null;
      }),
      findUnique: vi.fn(async ({ where }: any) => posters.get(where.competitionId) ?? null),
      upsert: vi.fn(async ({ where, create, update }: any) => {
        const value = posters.has(where.competitionId) ? { ...posters.get(where.competitionId), ...update } : create;
        posters.set(where.competitionId, value);
        return value;
      }),
      deleteMany: vi.fn(async ({ where }: any) => {
        posters.delete(where.competitionId);
      }),
    },
    customCompetitionSubmission: {
      findUnique: vi.fn(async ({ where }: any) => {
        if (where.id) {
          const row = submissions.get(where.id);
          return row ? { ...row, competition: competitions.get(row.competitionId), reward: hydrateReward(row.id) } : null;
        }
        if (where.competitionId_userId) {
          return (
            [...submissions.values()].find(
              (s) =>
                s.competitionId === where.competitionId_userId.competitionId &&
                s.userId === where.competitionId_userId.userId,
            ) ?? null
          );
        }
        return null;
      }),
      findUniqueOrThrow: vi.fn(async ({ where }: any) => {
        const row = submissions.get(where.id);
        if (!row) throw new Error('Not found');
        return hydrateAdminSubmission(row);
      }),
      create: vi.fn(async ({ data }: any) => {
        const id = nextId();
        const { images: imgSpec, ...fields } = data;
        const row = { id, ...fields, adminNote: null, reviewedAt: null, reviewedById: null, submittedAt: new Date(), updatedAt: new Date() };
        submissions.set(id, row);
        const createdImages: any[] = [];
        if (imgSpec?.create) {
          for (const img of imgSpec.create) {
            const imgId = nextId();
            const stored = { id: imgId, submissionId: id, ...img, createdAt: new Date() };
            images.set(imgId, stored);
            createdImages.push(stored);
          }
        }
        return { ...row, images: createdImages, reward: null };
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const existing = submissions.get(where.id);
        const updated = {
          ...existing,
          status: data.status ?? existing.status,
          adminNote: data.adminNote === undefined ? existing.adminNote : data.adminNote,
          reviewedAt: data.reviewedAt,
          reviewedById: data.reviewedById,
          updatedAt: new Date(),
        };
        submissions.set(where.id, updated);
        return hydrateAdminSubmission(updated);
      }),
      findMany: vi.fn(async ({ where }: any = {}) => {
        return [...submissions.values()]
          .filter((s) => (!where?.competitionId || s.competitionId === where.competitionId) && (!where?.status || s.status === where.status))
          .map(hydrateAdminSubmission);
      }),
      count: vi.fn(async ({ where }: any = {}) => {
        return [...submissions.values()].filter((s) => {
          if (where?.competitionId && s.competitionId !== where.competitionId) return false;
          if (where?.status && s.status !== where.status) return false;
          if (where?.reward?.isNot === null && !hydrateReward(s.id)) return false;
          if (where?.reward?.is === null && hydrateReward(s.id)) return false;
          return true;
        }).length;
      }),
      groupBy: vi.fn(async ({ where }: any) => {
        const map = new Map<string, number>();
        for (const s of submissions.values()) {
          if (where?.status && s.status !== where.status) continue;
          map.set(s.competitionId, (map.get(s.competitionId) ?? 0) + 1);
        }
        return [...map.entries()].map(([competitionId, count]) => ({ competitionId, _count: { _all: count } }));
      }),
    },
    customCompetitionReward: {
      findMany: vi.fn(async ({ where }: any = {}) => {
        return [...rewards.values()]
          .filter((r) => !where?.userId || r.userId === where.userId)
          .map((r) => ({ ...r, competition: competitions.get(r.competitionId) }));
      }),
      findFirst: vi.fn(async ({ where }: any) => {
        const r = rewards.get(where.id);
        if (!r) return null;
        if (where.userId && r.userId !== where.userId) return null;
        return r;
      }),
      create: vi.fn(async ({ data }: any) => {
        const id = nextId();
        const row = { id, ...data, updatedAt: new Date() };
        rewards.set(id, row);
        return row;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const r = rewards.get(where.id);
        const updated = { ...r, ...data, updatedAt: new Date() };
        rewards.set(where.id, updated);
        return updated;
      }),
      delete: vi.fn(async ({ where }: any) => {
        rewards.delete(where.id);
      }),
    },
    learnerNotification: {
      create: vi.fn(async ({ data }: any) => {
        notifications.push(data);
        return data;
      }),
    },
    customCompetitionSubmissionImage: {
      findFirst: vi.fn(async ({ where }: any) => {
        const img = images.get(where.id);
        if (!img) return null;
        const sub = submissions.get(img.submissionId);
        if (!sub) return null;
        if (where.submissionId && img.submissionId !== where.submissionId) return null;
        if (where.submission?.userId && sub.userId !== where.submission.userId) return null;
        if (where.submission?.competitionId && sub.competitionId !== where.submission.competitionId) return null;
        return img;
      }),
    },
    adminAuditLog: {
      create: vi.fn(async ({ data }: any) => {
        auditLogs.push(data);
        return data;
      }),
    },
  };

  let clockNow = initialNow;
  const clock = { now: vi.fn(async () => clockNow) };
  const db = {
    ...tx,
    serializable: vi.fn(async (fn: any) => fn(tx)),
  };
  return {
    db,
    clock,
    auditLogs,
    notifications,
    setNow: (next: Date) => {
      clockNow = next;
    },
  };
}

describe('CustomCompetitions', () => {
  const superadmin = { id: 'super-1', superadmin: true, permissions: [p.competition] };
  const regularAdmin = { id: 'admin-1', superadmin: false, permissions: [p.competition] };
  const learner = { id: 'learner-1', superadmin: false, permissions: [] };

  it('validates single-day and date-range inputs and computes Yangon windows', () => {
    const single = customCompetitionInput.parse({
      title: 'စာစီစာကုံးပြိုင်ပွဲ',
      dateMode: 'SINGLE_DAY',
      startDate: '2027-01-15',
    });
    expect(single.endDate).toBe('2027-01-15');

    const { startsAt, endsAt } = yangonRange(single.startDate, single.endDate);
    expect(startsAt.toISOString()).toBe('2027-01-14T17:30:00.000Z');
    expect(endsAt.toISOString()).toBe('2027-01-15T17:30:00.000Z');
    expect(competitionPhase(startsAt, endsAt, new Date('2027-01-14T17:29:59.000Z'))).toBe('UPCOMING');
    expect(competitionPhase(startsAt, endsAt, new Date('2027-01-14T17:30:00.000Z'))).toBe('ACTIVE');
    expect(competitionPhase(startsAt, endsAt, new Date('2027-01-15T17:30:00.000Z'))).toBe('ENDED');

    expect(() =>
      customCompetitionInput.parse({
        title: 'Bad range',
        dateMode: 'DATE_RANGE',
        startDate: '2027-01-20',
        endDate: '2027-01-15',
      }),
    ).toThrow();

    expect(() =>
      customCompetitionInput.parse({
        title: 'Bad date',
        dateMode: 'SINGLE_DAY',
        startDate: '2027-02-30',
      }),
    ).toThrow();
  });

  it('compresses valid images to WebP and rejects invalid buffers', async () => {
    const png = await makePng(1400, 900);
    const compressed = await compressCompetitionImage({ buffer: png, mimetype: 'image/png', size: png.length }, 'poster');
    expect(compressed.mime).toBe('image/webp');
    expect(compressed.width).toBe(1280);
    expect(compressed.sizeBytes).toBeGreaterThan(0);
    expect(compressed.sizeBytes).toBeLessThanOrEqual(320 * 1024);

    await expect(
      compressCompetitionImage({ buffer: Buffer.from('not-an-image'), mimetype: 'image/png', size: 12 }, 'poster'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('blocks non-superadmin users from all admin custom competition endpoints', async () => {
    const { db, clock } = makeMockDb(new Date('2027-01-10T00:00:00Z'));
    const service = new CustomCompetitions(db as never, clock as never);
    const rate = { check: vi.fn() };
    const controller = new CustomCompetitionAdminController(service, rate as never);

    expect(() => controller.list(regularAdmin as never)).toThrow(ForbiddenException);
    expect(() => controller.submissions(regularAdmin as never, {})).toThrow(ForbiddenException);
    expect(() =>
      controller.create(regularAdmin as never, { title: 'Test', dateMode: 'SINGLE_DAY', startDate: '2027-01-15' }),
    ).toThrow(ForbiddenException);
    expect(() =>
      controller.reviewSubmission(regularAdmin as never, '00000000-0000-4000-8000-000000000001', { status: 'REVIEWED' }),
    ).toThrow(ForbiddenException);
  });

  it('handles full lifecycle: upcoming visibility, active submission, duplicate guard, ended guard, and admin review', async () => {
    const { db, clock, setNow } = makeMockDb(new Date('2027-01-10T03:00:00Z'));
    const service = new CustomCompetitions(db as never, clock as never);
    const rate = { check: vi.fn() };
    const adminCtrl = new CustomCompetitionAdminController(service, rate as never);
    const learnerCtrl = new CustomCompetitionController(service, rate as never);

    const png = await makePng(1000, 1400);
    const created = await adminCtrl.create(
      superadmin as never,
      {
        title: 'Letter Essay Competition',
        description: 'Write a formal letter in English.',
        dateMode: 'DATE_RANGE',
        startDate: '2027-01-15',
        endDate: '2027-01-17',
        status: 'PUBLISHED',
      },
      { buffer: png, mimetype: 'image/png', size: png.length },
    );
    expect(created.phase).toBe('UPCOMING');
    expect(created.hasPoster).toBe(true);

    // Learner sees UPCOMING competition ahead of time, cannot submit yet.
    const upcomingList = await learnerCtrl.list(learner as never);
    expect(upcomingList.items).toHaveLength(1);
    expect(upcomingList.items[0]?.phase).toBe('UPCOMING');

    await expect(
      learnerCtrl.submit(learner as never, created.id, {
        participantName: 'Maung Maung',
        currentGrade: 'Grade 11',
        phoneNumber: '09123456789',
        answerText: 'Dear Sir...',
      }),
    ).rejects.toBeInstanceOf(ConflictException);

    // Move clock to active date window.
    setNow(new Date('2027-01-16T06:00:00Z'));

    // Reject empty answer (no text & no image).
    await expect(
      learnerCtrl.submit(learner as never, created.id, {
        participantName: 'Maung Maung',
        currentGrade: 'Grade 11',
        phoneNumber: '09123456789',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    // Valid text + photo submission succeeds.
    const submission = await learnerCtrl.submit(
      learner as never,
      created.id,
      {
        participantName: 'Maung Maung',
        currentGrade: 'Grade 11',
        phoneNumber: '09123456789',
        answerText: 'Dear Sir, I am writing to apply...',
      },
      [{ buffer: png, mimetype: 'image/png', size: png.length }],
    );
    expect(submission.participantName).toBe('Maung Maung');
    expect(submission.images).toHaveLength(1);

    // Duplicate submission rejected.
    await expect(
      learnerCtrl.submit(learner as never, created.id, {
        participantName: 'Maung Maung',
        currentGrade: 'Grade 11',
        phoneNumber: '09123456789',
        answerText: 'Second attempt',
      }),
    ).rejects.toBeInstanceOf(ConflictException);

    // Admin inspects & marks reviewed.
    const subList = await adminCtrl.submissions(superadmin as never, { competitionId: created.id });
    expect(subList.items).toHaveLength(1);
    expect(subList.counts).toEqual({ total: 1, submitted: 1, reviewed: 0, rewarded: 0 });

    const reviewed = await adminCtrl.reviewSubmission(superadmin as never, submission.id, {
      status: 'REVIEWED',
      adminNote: 'Very well written essay.',
    });
    expect(reviewed.status).toBe('REVIEWED');
    expect(reviewed.adminNote).toBe('Very well written essay.');

    // Move clock past end date — new learner gets 410 Gone.
    setNow(new Date('2027-01-18T00:00:00Z'));
    await expect(
      service.submit('learner-2', created.id, {
        participantName: 'Su Su',
        currentGrade: 'Grade 12',
        phoneNumber: '09987654321',
        answerText: 'Late entry',
      }),
    ).rejects.toBeInstanceOf(GoneException);
  });

  it('grants, displays unseen popup once, updates without re-popping, and revokes rewards', async () => {
    const { db, clock, notifications } = makeMockDb(new Date('2027-01-16T06:00:00Z'));
    const service = new CustomCompetitions(db as never, clock as never);
    const rate = { check: vi.fn() };
    const adminCtrl = new CustomCompetitionAdminController(service, rate as never);
    const learnerCtrl = new CustomCompetitionController(service, rate as never);

    const comp = await adminCtrl.create(superadmin as never, {
      title: 'December စာစီစာကုံး',
      dateMode: 'SINGLE_DAY',
      startDate: '2027-01-16',
      status: 'PUBLISHED',
    });
    const submission = await learnerCtrl.submit(learner as never, comp.id, {
      participantName: 'Su Su',
      currentGrade: 'Grade 12',
      phoneNumber: '09111222333',
      answerText: 'စာစီစာကုံး အဖြေလွှာ',
    });

    expect(() =>
      adminCtrl.grantReward(regularAdmin as never, submission.id, {
        tier: 'FIRST',
        achievementLabel: 'December စာစီစာကုံး ပထမဆုရှင်',
      }),
    ).toThrow(ForbiddenException);

    const awardedRow = await adminCtrl.grantReward(superadmin as never, submission.id, {
      tier: 'FIRST',
      achievementLabel: 'December စာစီစာကုံး ပထမဆုရှင်',
      message: 'အထူး ဂုဏ်ယူပါသည်!',
    });
    expect(awardedRow.status).toBe('REVIEWED');
    expect(awardedRow.reward?.tier).toBe('FIRST');
    expect(awardedRow.reward?.achievementLabel).toBe('December စာစီစာကုံး ပထမဆုရှင်');
    expect(awardedRow.reward?.popupSeenAt).toBeNull();
    expect(notifications).toHaveLength(1);
    expect(notifications[0].kind).toBe('COMPETITION_REWARD');

    const firstFetch = await learnerCtrl.myRewards(learner as never);
    expect(firstFetch.items).toHaveLength(1);
    expect(firstFetch.unseen).toHaveLength(1);

    const rewardId = firstFetch.unseen[0]!.id;
    const seenRes = await learnerCtrl.markRewardSeen(learner as never, rewardId);
    expect(seenRes.popupSeenAt).toBeTruthy();

    // Repeat seen call is idempotent; unseen is now empty while achievement stays in items.
    await learnerCtrl.markRewardSeen(learner as never, rewardId);
    const afterSeen = await learnerCtrl.myRewards(learner as never);
    expect(afterSeen.items).toHaveLength(1);
    expect(afterSeen.unseen).toHaveLength(0);

    // Updating label preserves popupSeenAt (no duplicate popup).
    const updatedRow = await adminCtrl.grantReward(superadmin as never, submission.id, {
      tier: 'FIRST',
      achievementLabel: 'December စာစီစာကုံး ပထမဆုရှင် (Top 1)',
    });
    expect(updatedRow.reward?.popupSeenAt).toBeTruthy();
    expect(updatedRow.reward?.achievementLabel).toBe('December စာစီစာကုံး ပထမဆုရှင် (Top 1)');

    // Revoke removes reward cleanly.
    expect(() => adminCtrl.revokeReward(regularAdmin as never, submission.id)).toThrow(ForbiddenException);
    const revokedRow = await adminCtrl.revokeReward(superadmin as never, submission.id);
    expect(revokedRow.reward).toBeNull();
    expect((await learnerCtrl.myRewards(learner as never)).items).toHaveLength(0);
  });
});
