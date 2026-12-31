import {
  Body,
  Controller,
  Delete,
  Get,
  HttpException,
  Inject,
  Injectable,
  NotFoundException,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { audit } from './audit';
import { AuthGuard, CurrentUser, type Identity, PermissionGuard, Requires } from './auth';
import { BodyContract, id, read } from './contracts';
import { Database } from './database';
import { permissions } from './permissions';

export type NotificationCategory = 'UPDATES' | 'REPORTS';

export interface CreateLearnerNotificationInput {
  userId: string;
  category: NotificationCategory;
  kind: 'REPORT_REPLY' | 'PAYMENT_REVIEW' | 'SUPPORT_REPLY' | 'COMPETITION_REWARD';
  titleEn: string;
  titleMy: string;
  bodyEn: string;
  bodyMy: string;
  referenceId?: string | null;
  metadata?: Prisma.InputJsonObject;
}

export async function createLearnerNotification(
  tx: Prisma.TransactionClient,
  input: CreateLearnerNotificationInput,
) {
  return tx.learnerNotification.create({
    data: {
      userId: input.userId,
      category: input.category,
      kind: input.kind,
      titleEn: input.titleEn.slice(0, 160),
      titleMy: input.titleMy.slice(0, 160),
      bodyEn: input.bodyEn.slice(0, 2000),
      bodyMy: input.bodyMy.slice(0, 2000),
      referenceId: input.referenceId ?? null,
      metadata: input.metadata,
    },
  });
}

export const markReadInput = z.strictObject({
  category: z.enum(['UPDATES', 'REPORTS', 'ALL']).optional(),
  id: id.optional(),
  source: z.enum(['ANNOUNCEMENT', 'PERSONAL']).optional(),
});

export const createAnnouncementInput = z.strictObject({
  kind: z.enum(['UPDATE', 'ANNOUNCEMENT']).default('ANNOUNCEMENT'),
  titleEn: z.string().trim().min(1).max(160),
  titleMy: z.string().trim().min(1).max(160),
  bodyEn: z.string().trim().min(1).max(2000),
  bodyMy: z.string().trim().min(1).max(2000),
  published: z.boolean().default(true),
});

export const updateAnnouncementInput = z
  .strictObject({
    kind: z.enum(['UPDATE', 'ANNOUNCEMENT']).optional(),
    titleEn: z.string().trim().min(1).max(160).optional(),
    titleMy: z.string().trim().min(1).max(160).optional(),
    bodyEn: z.string().trim().min(1).max(2000).optional(),
    bodyMy: z.string().trim().min(1).max(2000).optional(),
    published: z.boolean().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: 'Provide at least one field to update' });

interface LatestCandidate {
  id: string;
  category: NotificationCategory;
  kind: string;
  titleEn: string;
  titleMy: string;
  bodyEn: string;
  bodyMy: string;
  createdAt: Date;
}

@Injectable()
export class Notifications {
  private announcementsCache: {
    rows: {
      id: string;
      kind: string;
      titleEn: string;
      titleMy: string;
      bodyEn: string;
      bodyMy: string;
      createdAt: Date;
    }[];
    expiresAt: number;
  } | null = null;

  constructor(@Inject(Database) private readonly db: Database) {}

  private async publishedAnnouncements() {
    const now = Date.now();
    if (this.announcementsCache && this.announcementsCache.expiresAt > now) {
      return this.announcementsCache.rows;
    }
    const rows = await this.db.appAnnouncement.findMany({
      where: { published: true },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 50,
      select: {
        id: true,
        kind: true,
        titleEn: true,
        titleMy: true,
        bodyEn: true,
        bodyMy: true,
        createdAt: true,
      },
    });
    this.announcementsCache = { rows, expiresAt: now + 30_000 };
    return rows;
  }

  async summary(userId: string) {
    const [
      unreadPersonalUpdates,
      unreadReports,
      latestPersonal,
      announcements,
      readAnnouncementRows,
    ] = await Promise.all([
      this.db.learnerNotification.count({
        where: { userId, category: 'UPDATES', readAt: null },
      }),
      this.db.learnerNotification.count({
        where: { userId, category: 'REPORTS', readAt: null },
      }),
      this.db.learnerNotification.findFirst({
        where: { userId, readAt: null },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        select: {
          id: true,
          category: true,
          kind: true,
          titleEn: true,
          titleMy: true,
          bodyEn: true,
          bodyMy: true,
          createdAt: true,
        },
      }),
      this.publishedAnnouncements(),
      this.db.announcementRead.findMany({
        where: { userId },
        select: { announcementId: true },
      }),
    ]);

    const readIds = new Set(readAnnouncementRows.map((row) => row.announcementId));
    const unreadAnnouncements = announcements.filter((row) => !readIds.has(row.id));
    const unreadUpdates = unreadPersonalUpdates + unreadAnnouncements.length;
    const unreadTotal = unreadUpdates + unreadReports;

    const candidates: LatestCandidate[] = [];
    if (latestPersonal) {
      candidates.push({
        id: latestPersonal.id,
        category: latestPersonal.category === 'REPORTS' ? 'REPORTS' : 'UPDATES',
        kind: latestPersonal.kind,
        titleEn: latestPersonal.titleEn,
        titleMy: latestPersonal.titleMy,
        bodyEn: latestPersonal.bodyEn,
        bodyMy: latestPersonal.bodyMy,
        createdAt: latestPersonal.createdAt,
      });
    }
    const newestAnnouncement = unreadAnnouncements[0];
    if (newestAnnouncement) {
      candidates.push({
        id: newestAnnouncement.id,
        category: 'UPDATES',
        kind: newestAnnouncement.kind,
        titleEn: newestAnnouncement.titleEn,
        titleMy: newestAnnouncement.titleMy,
        bodyEn: newestAnnouncement.bodyEn,
        bodyMy: newestAnnouncement.bodyMy,
        createdAt: newestAnnouncement.createdAt,
      });
    }
    candidates.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    const latest = candidates[0] ?? null;

    return {
      unreadTotal,
      unreadUpdates,
      unreadReports,
      latestId: latest?.id ?? null,
      latestCategory: latest?.category ?? null,
      latestKind: latest?.kind ?? null,
      latestTitleEn: latest?.titleEn ?? null,
      latestTitleMy: latest?.titleMy ?? null,
      latestBodyEn: latest?.bodyEn ?? null,
      latestBodyMy: latest?.bodyMy ?? null,
      latestCreatedAt: latest?.createdAt.toISOString() ?? null,
    };
  }

  async feed(userId: string) {
    const [allAnnouncements, readAnnouncementRows, personalUpdates, unreadReportRows] = await Promise.all([
      this.publishedAnnouncements(),
      this.db.announcementRead.findMany({
        where: { userId },
        select: { announcementId: true },
      }),
      this.db.learnerNotification.findMany({
        where: { userId, category: 'UPDATES' },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: 40,
      }),
      this.db.learnerNotification.findMany({
        where: { userId, category: 'REPORTS', readAt: null },
        select: { id: true, referenceId: true },
      }),
    ]);
    const announcements = allAnnouncements.slice(0, 40);

    const readIds = new Set(readAnnouncementRows.map((row) => row.announcementId));
    const announcementItems = announcements.map((row) => ({
      id: row.id,
      source: 'ANNOUNCEMENT' as const,
      kind: row.kind,
      titleEn: row.titleEn,
      titleMy: row.titleMy,
      bodyEn: row.bodyEn,
      bodyMy: row.bodyMy,
      referenceId: null as string | null,
      read: readIds.has(row.id),
      createdAt: row.createdAt.toISOString(),
      _sortAt: row.createdAt.getTime(),
    }));
    const personalItems = personalUpdates.map((row) => ({
      id: row.id,
      source: 'PERSONAL' as const,
      kind: row.kind,
      titleEn: row.titleEn,
      titleMy: row.titleMy,
      bodyEn: row.bodyEn,
      bodyMy: row.bodyMy,
      referenceId: row.referenceId,
      read: row.readAt !== null,
      createdAt: row.createdAt.toISOString(),
      _sortAt: row.createdAt.getTime(),
    }));

    const updates = [...announcementItems, ...personalItems]
      .sort((a, b) => b._sortAt - a._sortAt)
      .slice(0, 50)
      .map(({ _sortAt: _, ...rest }) => rest);

    const unreadUpdates =
      personalUpdates.filter((row) => row.readAt === null).length +
      announcements.filter((row) => !readIds.has(row.id)).length;
    const unreadReports = unreadReportRows.length;
    const unreadReportIds = unreadReportRows
      .map((row) => row.referenceId)
      .filter((value): value is string => typeof value === 'string' && value.length > 0);

    return {
      unreadTotal: unreadUpdates + unreadReports,
      unreadUpdates,
      unreadReports,
      unreadReportIds,
      updates,
    };
  }

  async markRead(userId: string, input: z.infer<typeof markReadInput>) {
    const now = new Date();
    if (input.id) {
      if (input.source === 'ANNOUNCEMENT') {
        const announcement = await this.db.appAnnouncement.findFirst({
          where: { id: input.id, published: true },
          select: { id: true },
        });
        if (!announcement) throw new NotFoundException('Announcement not found');
        await this.db.announcementRead.upsert({
          where: { userId_announcementId: { userId, announcementId: announcement.id } },
          create: { userId, announcementId: announcement.id, readAt: now },
          update: {},
        });
      } else {
        await this.db.learnerNotification.updateMany({
          where: { id: input.id, userId, readAt: null },
          data: { readAt: now },
        });
      }
    } else {
      const category = input.category ?? 'ALL';
      if (category === 'REPORTS' || category === 'ALL') {
        await this.db.learnerNotification.updateMany({
          where: { userId, category: 'REPORTS', readAt: null },
          data: { readAt: now },
        });
      }
      if (category === 'UPDATES' || category === 'ALL') {
        const [_, announcements] = await Promise.all([
          this.db.learnerNotification.updateMany({
            where: { userId, category: 'UPDATES', readAt: null },
            data: { readAt: now },
          }),
          this.db.appAnnouncement.findMany({
            where: { published: true },
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            take: 50,
            select: { id: true },
          }),
        ]);
        if (announcements.length > 0) {
          await this.db.announcementRead.createMany({
            data: announcements.map((row) => ({ userId, announcementId: row.id, readAt: now })),
            skipDuplicates: true,
          });
        }
      }
    }
    const fresh = await this.summary(userId);
    return {
      unreadTotal: fresh.unreadTotal,
      unreadUpdates: fresh.unreadUpdates,
      unreadReports: fresh.unreadReports,
    };
  }

  adminList() {
    return this.db.appAnnouncement.findMany({
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 100,
    });
  }

  adminCreate(actorId: string, input: z.infer<typeof createAnnouncementInput>) {
    return this.db.serializable(async (tx) => {
      const row = await tx.appAnnouncement.create({
        data: {
          kind: input.kind,
          titleEn: input.titleEn,
          titleMy: input.titleMy,
          bodyEn: input.bodyEn,
          bodyMy: input.bodyMy,
          published: input.published,
          createdById: actorId,
        },
      });
      await audit(tx, actorId, 'announcement.create', 'AppAnnouncement', row.id, {
        kind: row.kind,
        published: row.published,
      });
      this.announcementsCache = null;
      return row;
    });
  }

  adminUpdate(actorId: string, announcementId: string, input: z.infer<typeof updateAnnouncementInput>) {
    return this.db.serializable(async (tx) => {
      const existing = await tx.appAnnouncement.findUnique({ where: { id: announcementId }, select: { id: true } });
      if (!existing) throw new NotFoundException('Announcement not found');
      const row = await tx.appAnnouncement.update({
        where: { id: announcementId },
        data: {
          ...(input.kind !== undefined && { kind: input.kind }),
          ...(input.titleEn !== undefined && { titleEn: input.titleEn }),
          ...(input.titleMy !== undefined && { titleMy: input.titleMy }),
          ...(input.bodyEn !== undefined && { bodyEn: input.bodyEn }),
          ...(input.bodyMy !== undefined && { bodyMy: input.bodyMy }),
          ...(input.published !== undefined && { published: input.published }),
        },
      });
      await audit(tx, actorId, 'announcement.update', 'AppAnnouncement', row.id, {
        kind: row.kind,
        published: row.published,
      });
      this.announcementsCache = null;
      return row;
    });
  }

  adminDelete(actorId: string, announcementId: string) {
    return this.db.serializable(async (tx) => {
      const existing = await tx.appAnnouncement.findUnique({ where: { id: announcementId }, select: { id: true } });
      if (!existing) throw new NotFoundException('Announcement not found');
      await tx.appAnnouncement.delete({ where: { id: announcementId } });
      await audit(tx, actorId, 'announcement.delete', 'AppAnnouncement', announcementId, {});
      this.announcementsCache = null;
      return { deleted: true };
    });
  }
}

@ApiTags('notifications')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller('v1/me/notifications')
export class NotificationsController {
  private minute = 0;
  private readonly counts = new Map<string, number>();

  constructor(@Inject(Notifications) private readonly notifications: Notifications) {}

  private checkLimit(userId: string, write = false) {
    const minute = Math.floor(Date.now() / 60_000);
    if (minute !== this.minute) {
      this.minute = minute;
      this.counts.clear();
    }
    const key = (write ? 'w:' : 'r:') + userId;
    const count = this.counts.get(key) ?? 0;
    if (count >= (write ? 30 : 60) || (count === 0 && this.counts.size >= 8192)) {
      throw new HttpException('Too many requests. Retry shortly.', 429);
    }
    this.counts.set(key, count + 1);
  }

  @Get('summary')
  summary(@CurrentUser() user: Identity) {
    this.checkLimit(user.id);
    return this.notifications.summary(user.id);
  }

  @Get()
  feed(@CurrentUser() user: Identity) {
    this.checkLimit(user.id);
    return this.notifications.feed(user.id);
  }

  @Post('read')
  @BodyContract(markReadInput)
  markRead(@CurrentUser() user: Identity, @Body() body: unknown) {
    this.checkLimit(user.id, true);
    return this.notifications.markRead(user.id, read(markReadInput, body));
  }
}

@ApiTags('admin announcements')
@ApiBearerAuth()
@UseGuards(AuthGuard, PermissionGuard)
@Requires(permissions.manageAdmin)
@Controller('v1/admin/announcements')
export class AnnouncementsAdminController {
  constructor(@Inject(Notifications) private readonly notifications: Notifications) {}

  @Get()
  list() {
    return this.notifications.adminList();
  }

  @Post()
  @BodyContract(createAnnouncementInput)
  create(@CurrentUser() user: Identity, @Body() body: unknown) {
    return this.notifications.adminCreate(user.id, read(createAnnouncementInput, body));
  }

  @Patch(':id')
  @BodyContract(updateAnnouncementInput)
  update(@CurrentUser() user: Identity, @Param('id') announcementId: string, @Body() body: unknown) {
    return this.notifications.adminUpdate(user.id, read(id, announcementId), read(updateAnnouncementInput, body));
  }

  @Delete(':id')
  remove(@CurrentUser() user: Identity, @Param('id') announcementId: string) {
    return this.notifications.adminDelete(user.id, read(id, announcementId));
  }
}
