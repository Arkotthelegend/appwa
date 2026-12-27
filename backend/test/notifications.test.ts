import 'reflect-metadata';
import { UnauthorizedException, type ExecutionContext } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { describe, expect, it, vi } from 'vitest';
import { configureApp } from '../src/app';
import { Access, AuthGuard, FirebaseAuth, PermissionGuard } from '../src/auth';
import { Database } from '../src/database';
import {
  AnnouncementsAdminController,
  Notifications,
  NotificationsController,
} from '../src/notifications';
import { permissions } from '../src/permissions';
import { Reports } from '../src/reports';

type AnnouncementRow = {
  id: string;
  kind: string;
  titleEn: string;
  titleMy: string;
  bodyEn: string;
  bodyMy: string;
  published: boolean;
  createdById: string | null;
  createdAt: Date;
  updatedAt: Date;
};

type NotificationRow = {
  id: string;
  userId: string;
  category: string;
  kind: string;
  titleEn: string;
  titleMy: string;
  bodyEn: string;
  bodyMy: string;
  referenceId: string | null;
  metadata?: unknown;
  createdAt: Date;
  readAt: Date | null;
};

describe('Learner notifications & admin announcements', () => {
  it('enforces auth, counts both tabs independently, supports mark-read and admin CRUD over HTTP', async () => {
    const announcements: AnnouncementRow[] = [];
    const announcementReads: { userId: string; announcementId: string; readAt: Date }[] = [];
    const learnerNotifications: NotificationRow[] = [
      {
        id: '11111111-1111-4111-8111-111111111111',
        userId: 'learner-1',
        category: 'REPORTS',
        kind: 'REPORT_REPLY',
        titleEn: 'Your report was resolved',
        titleMy: 'သင့်တိုင်ကြားချက်ကို ဖြေရှင်းပြီးပါပြီ',
        bodyEn: 'Fixed the answer key.',
        bodyMy: 'အဖြေမှန်ကို ပြင်ဆင်ပြီးပါပြီ။',
        referenceId: '22222222-2222-4222-8222-222222222222',
        createdAt: new Date('2026-12-27T04:00:00.000Z'),
        readAt: null,
      },
      {
        id: '33333333-3333-4333-8333-333333333333',
        userId: 'learner-1',
        category: 'UPDATES',
        kind: 'SUPPORT_REPLY',
        titleEn: 'Admin replied to your support request',
        titleMy: 'အကူအညီတောင်းဆိုချက်ကို အက်ဒမင်မှ အကြောင်းပြန်ထားပါသည်',
        bodyEn: 'Thanks for reaching out.',
        bodyMy: 'ဆက်သွယ်ပေးတဲ့အတွက် ကျေးဇူးတင်ပါတယ်။',
        referenceId: '44444444-4444-4444-8444-444444444444',
        createdAt: new Date('2026-12-27T03:00:00.000Z'),
        readAt: null,
      },
    ];
    const auditLogs: unknown[] = [];
    let counter = 0;

    const tx = {
      appAnnouncement: {
        findMany: vi.fn(async ({ where }: { where?: { published?: boolean } } = {}) =>
          announcements
            .filter((row) => where?.published === undefined || row.published === where.published)
            .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()),
        ),
        findFirst: vi.fn(async ({ where }: { where: { id: string; published?: boolean } }) =>
          announcements.find(
            (row) => row.id === where.id && (where.published === undefined || row.published === where.published),
          ) ?? null,
        ),
        findUnique: vi.fn(async ({ where }: { where: { id: string } }) =>
          announcements.find((row) => row.id === where.id) ?? null,
        ),
        create: vi.fn(async ({ data }: { data: Omit<AnnouncementRow, 'id' | 'createdAt' | 'updatedAt'> }) => {
          counter += 1;
          const now = new Date(`2026-12-27T05:0${counter}:00.000Z`);
          const row: AnnouncementRow = {
            ...data,
            id: `aaaaaaaa-aaaa-4aaa-8aaa-00000000000${counter}`,
            createdAt: now,
            updatedAt: now,
          };
          announcements.push(row);
          return row;
        }),
        update: vi.fn(async ({ where, data }: { where: { id: string }; data: Partial<AnnouncementRow> }) => {
          const row = announcements.find((item) => item.id === where.id);
          if (!row) throw new Error('missing');
          Object.assign(row, data, { updatedAt: new Date('2026-12-27T06:00:00.000Z') });
          return row;
        }),
        delete: vi.fn(async ({ where }: { where: { id: string } }) => {
          const idx = announcements.findIndex((item) => item.id === where.id);
          if (idx >= 0) announcements.splice(idx, 1);
          return {};
        }),
      },
      announcementRead: {
        findMany: vi.fn(async ({ where }: { where: { userId: string } }) =>
          announcementReads.filter((row) => row.userId === where.userId),
        ),
        upsert: vi.fn(async ({ create }: { create: { userId: string; announcementId: string; readAt: Date } }) => {
          const existing = announcementReads.find(
            (r) => r.userId === create.userId && r.announcementId === create.announcementId,
          );
          if (existing) return existing;
          announcementReads.push(create);
          return create;
        }),
        createMany: vi.fn(async ({ data }: { data: { userId: string; announcementId: string; readAt: Date }[] }) => {
          for (const item of data) {
            if (!announcementReads.some((r) => r.userId === item.userId && r.announcementId === item.announcementId)) {
              announcementReads.push(item);
            }
          }
          return { count: data.length };
        }),
      },
      learnerNotification: {
        count: vi.fn(async ({ where }: { where: { userId: string; category?: string; readAt?: null } }) =>
          learnerNotifications.filter(
            (row) =>
              row.userId === where.userId &&
              (where.category === undefined || row.category === where.category) &&
              (where.readAt === undefined || row.readAt === where.readAt),
          ).length,
        ),
        findFirst: vi.fn(async ({ where }: { where: { userId: string; readAt?: null } }) =>
          learnerNotifications
            .filter((row) => row.userId === where.userId && (where.readAt === undefined || row.readAt === where.readAt))
            .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0] ?? null,
        ),
        findMany: vi.fn(async ({ where }: { where: { userId: string; category?: string; readAt?: null } }) =>
          learnerNotifications
            .filter(
              (row) =>
                row.userId === where.userId &&
                (where.category === undefined || row.category === where.category) &&
                (where.readAt === undefined || row.readAt === where.readAt),
            )
            .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()),
        ),
        updateMany: vi.fn(
          async ({
            where,
            data,
          }: {
            where: { id?: string; userId: string; category?: string; readAt?: null };
            data: { readAt: Date };
          }) => {
            let count = 0;
            for (const row of learnerNotifications) {
              if (
                row.userId === where.userId &&
                (where.id === undefined || row.id === where.id) &&
                (where.category === undefined || row.category === where.category) &&
                (where.readAt === undefined || row.readAt === where.readAt)
              ) {
                row.readAt = data.readAt;
                count += 1;
              }
            }
            return { count };
          },
        ),
      },
      adminAuditLog: {
        create: vi.fn(async ({ data }: { data: unknown }) => {
          auditLogs.push(data);
          return data;
        }),
      },
    };
    const fakeDb = { ...tx, serializable: (run: (client: typeof tx) => unknown) => run(tx) };

    const moduleRef = await Test.createTestingModule({
      controllers: [NotificationsController, AnnouncementsAdminController],
      providers: [
        Notifications,
        PermissionGuard,
        { provide: Database, useValue: fakeDb },
        { provide: Access, useValue: { codes: async () => [] } },
        { provide: FirebaseAuth, useValue: {} },
      ],
    })
      .overrideGuard(AuthGuard)
      .useValue({
        canActivate(context: ExecutionContext) {
          const req = context.switchToHttp().getRequest<{ headers: Record<string, string | undefined>; identity?: object }>();
          const auth = req.headers.authorization;
          if (!auth) throw new UnauthorizedException();
          if (auth === 'Bearer admin') req.identity = { id: 'admin-1', permissions: [permissions.manageAdmin] };
          else if (auth === 'Bearer learner') req.identity = { id: 'learner-1', permissions: [] };
          else throw new UnauthorizedException();
          return true;
        },
      })
      .compile();

    const app = moduleRef.createNestApplication();
    try {
      configureApp(app, { CORS_ORIGINS: [], ENABLE_SWAGGER: false } as never);
      await app.listen(0, '127.0.0.1');
      const address = app.getHttpServer().address();
      const port = typeof address === 'object' && address ? address.port : 0;
      const base = `http://127.0.0.1:${port}`;

      // Auth & permission enforcement
      expect((await fetch(`${base}/v1/me/notifications/summary`)).status).toBe(401);
      expect((await fetch(`${base}/v1/admin/announcements`)).status).toBe(401);
      expect((await fetch(`${base}/v1/admin/announcements`, { headers: { Authorization: 'Bearer learner' } })).status).toBe(403);

      // Validation error on blank announcement
      const badCreate = await fetch(`${base}/v1/admin/announcements`, {
        method: 'POST',
        headers: { Authorization: 'Bearer admin', 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'UPDATE', titleEn: '   ', titleMy: 'ခေါင်းစဉ်', bodyEn: 'Body', bodyMy: 'စာ' }),
      });
      expect(badCreate.status).toBe(400);

      // Create published announcement
      const createRes = await fetch(`${base}/v1/admin/announcements`, {
        method: 'POST',
        headers: { Authorization: 'Bearer admin', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'UPDATE',
          titleEn: 'New practice update',
          titleMy: 'လေ့ကျင့်မှု အပ်ဒိတ်အသစ်',
          bodyEn: 'Check out faster quizzes!',
          bodyMy: 'ပိုမြန်ဆန်သော လေ့ကျင့်မှုကို စမ်းကြည့်ပါ။',
          published: true,
        }),
      });
      expect(createRes.status).toBe(201);
      const created = (await createRes.json()) as AnnouncementRow;
      expect(created.kind).toBe('UPDATE');
      expect(auditLogs).toHaveLength(1);

      // Learner summary counts 1 personal update + 1 announcement = 2 updates, 1 report = 3 total
      const summaryRes = await fetch(`${base}/v1/me/notifications/summary`, {
        headers: { Authorization: 'Bearer learner' },
      });
      expect(summaryRes.status).toBe(200);
      const summary = await summaryRes.json();
      expect(summary).toMatchObject({
        unreadTotal: 3,
        unreadUpdates: 2,
        unreadReports: 1,
        latestId: created.id,
        latestCategory: 'UPDATES',
        latestKind: 'UPDATE',
      });

      // Feed includes unreadReportIds for Reports tab highlighting
      const feedRes = await fetch(`${base}/v1/me/notifications`, {
        headers: { Authorization: 'Bearer learner' },
      });
      expect(feedRes.status).toBe(200);
      const feed = await feedRes.json();
      expect(feed.unreadReportIds).toEqual(['22222222-2222-4222-8222-222222222222']);
      expect(feed.updates).toHaveLength(2);
      expect(feed.updates[0].id).toBe(created.id);

      // Marking UPDATES read clears only UPDATES, leaves REPORTS unread
      const markUpdatesRes = await fetch(`${base}/v1/me/notifications/read`, {
        method: 'POST',
        headers: { Authorization: 'Bearer learner', 'Content-Type': 'application/json' },
        body: JSON.stringify({ category: 'UPDATES' }),
      });
      expect(markUpdatesRes.status).toBe(201);
      expect(await markUpdatesRes.json()).toEqual({ unreadTotal: 1, unreadUpdates: 0, unreadReports: 1 });

      // Marking REPORTS read clears remaining unread
      const markReportsRes = await fetch(`${base}/v1/me/notifications/read`, {
        method: 'POST',
        headers: { Authorization: 'Bearer learner', 'Content-Type': 'application/json' },
        body: JSON.stringify({ category: 'REPORTS' }),
      });
      expect(markReportsRes.status).toBe(201);
      expect(await markReportsRes.json()).toEqual({ unreadTotal: 0, unreadUpdates: 0, unreadReports: 0 });

      // Admin update & delete
      const patchRes = await fetch(`${base}/v1/admin/announcements/${created.id}`, {
        method: 'PATCH',
        headers: { Authorization: 'Bearer admin', 'Content-Type': 'application/json' },
        body: JSON.stringify({ published: false }),
      });
      expect(patchRes.status).toBe(200);
      expect(((await patchRes.json()) as AnnouncementRow).published).toBe(false);

      const deleteRes = await fetch(`${base}/v1/admin/announcements/${created.id}`, {
        method: 'DELETE',
        headers: { Authorization: 'Bearer admin' },
      });
      expect(deleteRes.status).toBe(200);
      expect(await deleteRes.json()).toEqual({ deleted: true });
      expect(auditLogs).toHaveLength(3);
    } finally {
      await app.close();
    }
  });

  it('creates a REPORTS notification when an admin resolves a question report', async () => {
    const createdNotifications: unknown[] = [];
    const tx = {
      userRole: {
        findMany: vi.fn(async () => [{ role: { permissions: [{ permissionCode: permissions.resolveReport }] } }]),
      },
      questionReport: {
        findUnique: vi.fn(async () => ({
          id: 'rep-1',
          userId: 'learner-9',
          status: 'OPEN',
          version: 1,
          revision: { questionId: 'q-1', prompt: 'What is 2 + 2?' },
        })),
        update: vi.fn(async () => ({
          id: 'rep-1',
          userId: 'learner-9',
          status: 'RESOLVED',
          resolution: 'Updated option B to 4.',
          version: 2,
          revision: { questionId: 'q-1', prompt: 'What is 2 + 2?' },
        })),
      },
      reportEvent: { create: vi.fn(async () => ({})) },
      adminAuditLog: { create: vi.fn(async () => ({})) },
      learnerNotification: {
        create: vi.fn(async ({ data }: { data: unknown }) => {
          createdNotifications.push(data);
          return data;
        }),
      },
    };
    const reports = new Reports({ serializable: (run: (client: typeof tx) => unknown) => run(tx) } as unknown as Database);
    await reports.resolve('rep-1', { status: 'RESOLVED', note: 'Updated option B to 4.', version: 1 }, 'admin-1');

    expect(createdNotifications).toHaveLength(1);
    expect(createdNotifications[0]).toMatchObject({
      userId: 'learner-9',
      category: 'REPORTS',
      kind: 'REPORT_REPLY',
      referenceId: 'rep-1',
      bodyEn: 'Updated option B to 4.',
      bodyMy: 'Updated option B to 4.',
    });
  });
});
