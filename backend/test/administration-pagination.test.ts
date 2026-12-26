import { describe, expect, it, vi } from 'vitest';
import { Administration } from '../src/administration';
import type { Database } from '../src/database';

function createMockDb() {
  const db = {
    appUser: {
      count: vi.fn(),
      findMany: vi.fn(),
    },
    adminAuditLog: {
      count: vi.fn(),
      findMany: vi.fn(),
    },
  };
  return db as unknown as Database & typeof db;
}

describe('Administration numbered and cursor pagination', () => {
  it('paginates users with page, pageSize, total, totalPages, and clamps out-of-range pages', async () => {
    const db = createMockDb();
    db.appUser.count.mockResolvedValue(45);
    db.appUser.findMany.mockResolvedValue([
      { id: 'u-1', createdAt: new Date('2026-12-13T10:00:00Z'), displayName: 'Aye Aye', email: 'aye@example.com', roles: [] },
    ]);

    const admin = new Administration(db);
    const result = await admin.users({ page: 9, pageSize: 20, adminsOnly: true, search: '100%_real\\user' });

    expect(db.appUser.count).toHaveBeenCalledWith({
      where: {
        deletedAt: null,
        roles: { some: {} },
        OR: [
          { displayName: { contains: '100\\%\\_real\\\\user', mode: 'insensitive' } },
          { email: { contains: '100\\%\\_real\\\\user', mode: 'insensitive' } },
        ],
      },
    });
    expect(db.appUser.findMany).toHaveBeenCalledWith(expect.objectContaining({
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: 40, // clamped to page 3 of 3
      take: 20,
    }));
    expect(result).toEqual({
      items: expect.arrayContaining([expect.objectContaining({ id: 'u-1' })]),
      next: null,
      total: 45,
      page: 3,
      pageSize: 20,
      totalPages: 3,
    });
  });

  it('keeps legacy after-cursor mode for users and adds total/totalPages metadata', async () => {
    const db = createMockDb();
    db.appUser.count.mockResolvedValue(30);
    db.appUser.findMany.mockResolvedValue(
      Array.from({ length: 11 }, (_, idx) => ({
        id: `user-${idx + 1}`,
        createdAt: new Date('2026-12-13T10:00:00Z'),
        displayName: `User ${idx + 1}`,
        email: null,
        roles: [],
      })),
    );

    const admin = new Administration(db);
    const result = await admin.users({ after: 'user-0', pageSize: 10 });

    expect(db.appUser.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { deletedAt: null, id: { gt: 'user-0' } },
      orderBy: { id: 'asc' },
      take: 11,
    }));
    expect(result.items).toHaveLength(10);
    expect(result.next).toBe('user-10');
    expect(result.total).toBe(30);
    expect(result.totalPages).toBe(3);
  });

  it('paginates audit logs with entity + search filters and numbered pages', async () => {
    const db = createMockDb();
    db.adminAuditLog.count.mockResolvedValue(55);
    db.adminAuditLog.findMany.mockResolvedValue([
      {
        id: 'log-1',
        actorId: 'actor-1',
        action: 'daily_exam.config.update',
        entity: 'daily_exam_config',
        entityId: 'default',
        createdAt: new Date('2026-12-13T10:00:00Z'),
        actor: { displayName: 'Admin', email: 'admin@example.com' },
      },
    ]);

    const admin = new Administration(db);
    const result = await admin.history({ page: 2, pageSize: 20, entity: 'daily_exam_config', search: 'config' });

    expect(db.adminAuditLog.count).toHaveBeenCalledWith({
      where: {
        entity: 'daily_exam_config',
        OR: [
          { action: { contains: 'config', mode: 'insensitive' } },
          { entity: { contains: 'config', mode: 'insensitive' } },
          { entityId: { contains: 'config', mode: 'insensitive' } },
          { actor: { displayName: { contains: 'config', mode: 'insensitive' } } },
          { actor: { email: { contains: 'config', mode: 'insensitive' } } },
        ],
      },
    });
    expect(db.adminAuditLog.findMany).toHaveBeenCalledWith(expect.objectContaining({
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: 20,
      take: 20,
    }));
    expect(result.page).toBe(2);
    expect(result.pageSize).toBe(20);
    expect(result.totalPages).toBe(3);
    expect(result.next).toBe('log-1');
  });

  it('preserves cursor-based history navigation when after is passed without page', async () => {
    const db = createMockDb();
    db.adminAuditLog.count.mockResolvedValue(12);
    db.adminAuditLog.findMany.mockResolvedValue(
      Array.from({ length: 6 }, (_, idx) => ({
        id: `log-${idx}`,
        actorId: 'actor-1',
        action: 'question.publish',
        entity: 'question',
        entityId: `q-${idx}`,
        createdAt: new Date('2026-12-13T10:00:00Z'),
        actor: null,
      })),
    );

    const admin = new Administration(db);
    const result = await admin.history({ after: 'log-prev', pageSize: 5 });

    expect(db.adminAuditLog.findMany).toHaveBeenCalledWith(expect.objectContaining({
      cursor: { id: 'log-prev' },
      skip: 1,
      take: 6,
    }));
    expect(result.items).toHaveLength(5);
    expect(result.next).toBe('log-4');
    expect(result.total).toBe(12);
    expect(db.appUser.findMany).not.toHaveBeenCalled();
  });

  it('supports UUID search on users, parallelizes page-1 queries, and returns activity/grade fields', async () => {
    const db = createMockDb();
    const userId = '11111111-2222-3333-4444-555555555555';
    db.appUser.count.mockResolvedValue(1);
    db.appUser.findMany.mockResolvedValue([
      {
        id: userId,
        createdAt: new Date('2026-12-13T10:00:00Z'),
        displayName: null,
        email: 'student.mg@example.com',
        lastActiveDay: new Date('2026-12-26T00:00:00Z'),
        schoolGrade: 'G12',
        subjectCombination: 'BIO',
        roles: [],
      },
    ]);

    const admin = new Administration(db);
    const result = await admin.users({ page: 1, pageSize: 20, search: userId });

    expect(db.appUser.count).toHaveBeenCalledWith({
      where: {
        deletedAt: null,
        OR: [
          { displayName: { contains: userId, mode: 'insensitive' } },
          { email: { contains: userId, mode: 'insensitive' } },
          { id: userId },
        ],
      },
    });
    expect(db.appUser.findMany).toHaveBeenCalledWith(expect.objectContaining({
      select: expect.objectContaining({
        lastActiveDay: true,
        schoolGrade: true,
        subjectCombination: true,
      }),
      skip: 0,
      take: 20,
    }));
    expect(result.items[0]).toMatchObject({
      id: userId,
      schoolGrade: 'G12',
      subjectCombination: 'BIO',
    });
  });

  it('batches targetUser lookup for user audit rows and supports actorId UUID search', async () => {
    const db = createMockDb();
    const targetA = 'aaaaaaaa-1111-2222-3333-444444444444';
    const targetMissing = 'bbbbbbbb-1111-2222-3333-444444444444';
    const actorUuid = 'cccccccc-1111-2222-3333-444444444444';
    db.adminAuditLog.count.mockResolvedValue(3);
    db.adminAuditLog.findMany.mockResolvedValue([
      {
        id: 'log-1',
        actorId: actorUuid,
        action: 'admin.role.grant',
        entity: 'user',
        entityId: targetA,
        createdAt: new Date('2026-12-26T10:00:00Z'),
        actor: { displayName: 'Super', email: 'super@example.com' },
      },
      {
        id: 'log-2',
        actorId: actorUuid,
        action: 'admin.role.revoke',
        entity: 'user',
        entityId: targetA,
        createdAt: new Date('2026-12-26T09:00:00Z'),
        actor: { displayName: 'Super', email: 'super@example.com' },
      },
      {
        id: 'log-3',
        actorId: actorUuid,
        action: 'admin.role.grant',
        entity: 'user',
        entityId: targetMissing,
        createdAt: new Date('2026-12-26T08:00:00Z'),
        actor: { displayName: 'Super', email: 'super@example.com' },
      },
    ]);
    db.appUser.findMany.mockResolvedValue([
      { id: targetA, displayName: 'Su Su', email: 'susu@example.com' },
    ]);

    const admin = new Administration(db);
    const result = await admin.history({ page: 1, pageSize: 20, search: actorUuid });

    expect(db.adminAuditLog.count).toHaveBeenCalledWith({
      where: {
        OR: [
          { action: { contains: actorUuid, mode: 'insensitive' } },
          { entity: { contains: actorUuid, mode: 'insensitive' } },
          { entityId: { contains: actorUuid, mode: 'insensitive' } },
          { actor: { displayName: { contains: actorUuid, mode: 'insensitive' } } },
          { actor: { email: { contains: actorUuid, mode: 'insensitive' } } },
          { actorId: actorUuid },
        ],
      },
    });
    expect(db.appUser.findMany).toHaveBeenCalledTimes(1);
    expect(db.appUser.findMany).toHaveBeenCalledWith({
      where: { id: { in: [targetA, targetMissing] } },
      select: { id: true, displayName: true, email: true },
    });
    expect((result.items[0] as { targetUser?: unknown }).targetUser).toEqual({
      id: targetA,
      displayName: 'Su Su',
      email: 'susu@example.com',
    });
    expect((result.items[1] as { targetUser?: unknown }).targetUser).toEqual({
      id: targetA,
      displayName: 'Su Su',
      email: 'susu@example.com',
    });
    expect((result.items[2] as { targetUser?: unknown }).targetUser).toBeNull();
  });
});
