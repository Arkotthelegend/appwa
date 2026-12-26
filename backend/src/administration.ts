import { ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { audit } from './audit';
import { codesFor, requireCode } from './auth';
import { Database } from './database';
import { permissions as p, type RoleCode } from './permissions';
import { yangonDay } from './yangon-day';

const defaultPageSize = 50;
const minPageSize = 5;
const maxPageSize = 100;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const userSelect = { id: true, createdAt: true, roles: { select: { roleCode: true }, orderBy: { roleCode: 'asc' } } } as const;
const directorySelect = {
  ...userSelect,
  displayName: true,
  email: true,
  lastActiveDay: true,
  schoolGrade: true,
  subjectCombination: true,
} as const;

export type UsersPageOptions = {
  after?: string;
  page?: number;
  pageSize?: number;
  adminsOnly?: boolean;
  search?: string;
};

export type AuditHistoryOptions = {
  after?: string;
  page?: number;
  pageSize?: number;
  entity?: string;
  search?: string;
};

function clampPageSize(pageSize?: number): number {
  return Math.min(maxPageSize, Math.max(minPageSize, pageSize ?? defaultPageSize));
}

function escapeContains(value?: string): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed) return undefined;
  // PostgreSQL treats %, _ and backslash as pattern characters in contains filters.
  return trimmed.replace(/[\\%_]/g, '\\$&');
}

function userPage<T extends { id: string }>(rows: T[], limit = defaultPageSize) {
  return { items: rows.slice(0, limit), next: rows.length > limit ? rows[limit - 1]!.id : null };
}

@Injectable()
export class Administration {
  constructor(@Inject(Database) private readonly db: Database) {}

  async roles() {
    return this.db.adminRole.findMany({
      orderBy: { code: 'asc' }, include: { permissions: { select: { permissionCode: true }, orderBy: { permissionCode: 'asc' } } },
    });
  }

  async accountActivity() {
    const day = yangonDay(new Date());
    const [row] = await this.db.$queryRaw<{ totalUsers: number; totalAdmins: number; dailyOnlineUsers: number }[]>`
      SELECT
        (SELECT count(*)::int FROM "AppUser" WHERE "deletedAt" IS NULL) AS "totalUsers",
        (SELECT count(DISTINCT "userId")::int FROM "UserRole") AS "totalAdmins",
        (SELECT count(*)::int FROM "AppUser" WHERE "deletedAt" IS NULL AND "lastActiveDay" = ${day}::date) AS "dailyOnlineUsers"
    `;
    return {
      totalUsers: row?.totalUsers ?? 0,
      totalAdmins: row?.totalAdmins ?? 0,
      dailyOnlineUsers: row?.dailyOnlineUsers ?? 0,
      day,
    };
  }

  async users(options: UsersPageOptions = {}) {
    const limit = clampPageSize(options.pageSize);
    const term = escapeContains(options.search);
    const rawTerm = options.search?.trim();
    const isUuid = !!rawTerm && uuidPattern.test(rawTerm);
    const baseWhere: Prisma.AppUserWhereInput = {
      deletedAt: null,
      ...(options.adminsOnly ? { roles: { some: {} } } : {}),
      ...(term ? {
        OR: [
          { displayName: { contains: term, mode: 'insensitive' } },
          { email: { contains: term, mode: 'insensitive' } },
          ...(isUuid ? [{ id: rawTerm }] : []),
        ],
      } : {}),
    };

    // Legacy cursor mode stays intact when `after` is supplied without a numbered `page`.
    if (options.after && options.page === undefined) {
      const [total, rows] = await Promise.all([
        this.db.appUser.count({ where: baseWhere }),
        this.db.appUser.findMany({
          where: { ...baseWhere, id: { gt: options.after } },
          orderBy: { id: 'asc' },
          take: limit + 1,
          select: directorySelect,
        }),
      ]);
      const totalPages = Math.max(1, Math.ceil(total / limit));
      const legacy = userPage(rows, limit);
      return { ...legacy, total, page: 1, pageSize: limit, totalPages };
    }

    const orderBy: Prisma.AppUserOrderByWithRelationInput | Prisma.AppUserOrderByWithRelationInput[] =
      options.page !== undefined
        ? [{ createdAt: 'desc' }, { id: 'desc' }]
        : { id: 'asc' };

    if (options.page === undefined || options.page <= 1) {
      const [total, items] = await Promise.all([
        this.db.appUser.count({ where: baseWhere }),
        this.db.appUser.findMany({
          where: baseWhere,
          orderBy,
          skip: 0,
          take: limit,
          select: directorySelect,
        }),
      ]);
      const totalPages = Math.max(1, Math.ceil(total / limit));
      return {
        items,
        next: 1 < totalPages ? (items.at(-1)?.id ?? null) : null,
        total,
        page: 1,
        pageSize: limit,
        totalPages,
      };
    }

    const total = await this.db.appUser.count({ where: baseWhere });
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const safePage = Math.min(Math.max(1, options.page), totalPages);
    const skip = (safePage - 1) * limit;
    const items = await this.db.appUser.findMany({
      where: baseWhere,
      orderBy,
      skip,
      take: limit,
      select: directorySelect,
    });

    return {
      items,
      next: safePage < totalPages ? (items.at(-1)?.id ?? null) : null,
      total,
      page: safePage,
      pageSize: limit,
      totalPages,
    };
  }

  async assignees(actorId: string, kind: 'explanation' | 'report', after?: string) {
    requireCode(await codesFor(this.db, actorId), kind === 'explanation' ? p.assignExplanation : p.assignReport);
    const eligible = kind === 'explanation' ? p.explanation : p.resolveReport;
    const rows = await this.db.appUser.findMany({
      where: {
        ...(after ? { id: { gt: after } } : {}),
        roles: { some: { role: { permissions: { some: { permissionCode: eligible } } } } },
      },
      orderBy: { id: 'asc' }, take: defaultPageSize + 1, select: { ...userSelect, displayName: true, email: true },
    });
    return userPage(rows);
  }

  changeRole(actorId: string, userId: string, roleCode: RoleCode, grant: boolean) {
    if (userId === actorId) throw new ForbiddenException('Another administrator must change your role');
    return this.db.serializable(async (tx) => {
      requireCode(await codesFor(tx, actorId), p.manageAdmin);
      if (!(await tx.appUser.findUnique({ where: { id: userId }, select: { id: true } }))) throw new NotFoundException('User must sign in first');
      const previous = await tx.userRole.findUnique({ where: { userId }, select: { roleCode: true } });
      if (roleCode === 'SUPER_ADMIN' || previous?.roleCode === 'SUPER_ADMIN') {
        const actor = await tx.userRole.findUnique({ where: { userId: actorId }, select: { roleCode: true } });
        if (actor?.roleCode !== 'SUPER_ADMIN') throw new ForbiddenException('Superadmin required');
      }
      if (grant && previous?.roleCode !== roleCode) {
        await tx.userRole.upsert({ where: { userId }, create: { userId, roleCode }, update: { roleCode } });
        await audit(tx, actorId, 'admin.role.grant', 'user', userId, { roleCode, previousRole: previous?.roleCode ?? null });
        return { userId, roles: [{ roleCode }] };
      }
      if (!grant && previous?.roleCode === roleCode) {
        await tx.userRole.delete({ where: { userId } });
        await audit(tx, actorId, 'admin.role.revoke', 'user', userId, { roleCode });
        return { userId, roles: [] };
      }
      return { userId, roles: previous ? [previous] : [] };
    }, true);
  }

  private async attachTargetUsers<T extends { entity: string; entityId: string }>(
    items: T[],
  ): Promise<(T & { targetUser?: { id: string; displayName: string | null; email: string | null } | null })[]> {
    const targetIds = [...new Set(
      items
        .filter((item) => item.entity === 'user' && uuidPattern.test(item.entityId))
        .map((item) => item.entityId),
    )];
    if (!targetIds.length) return items;
    const rows = await this.db.appUser.findMany({
      where: { id: { in: targetIds } },
      select: { id: true, displayName: true, email: true },
    });
    const byId = new Map(rows.map((row) => [row.id, row]));
    return items.map((item) => item.entity === 'user'
      ? { ...item, targetUser: byId.get(item.entityId) ?? null }
      : item);
  }

  async history(options: AuditHistoryOptions = {}) {
    const limit = clampPageSize(options.pageSize);
    const term = escapeContains(options.search);
    const rawTerm = options.search?.trim();
    const isUuid = !!rawTerm && uuidPattern.test(rawTerm);
    const baseWhere: Prisma.AdminAuditLogWhereInput = {
      ...(options.entity ? { entity: options.entity } : {}),
      ...(term ? {
        OR: [
          { action: { contains: term, mode: 'insensitive' } },
          { entity: { contains: term, mode: 'insensitive' } },
          { entityId: { contains: term, mode: 'insensitive' } },
          { actor: { displayName: { contains: term, mode: 'insensitive' } } },
          { actor: { email: { contains: term, mode: 'insensitive' } } },
          ...(isUuid ? [{ actorId: rawTerm }] : []),
        ],
      } : {}),
    };

    const include = { actor: { select: { displayName: true, email: true } } } as const;
    const orderBy: Prisma.AdminAuditLogOrderByWithRelationInput[] = [{ createdAt: 'desc' }, { id: 'desc' }];

    if (options.after && options.page === undefined) {
      const [total, rows] = await Promise.all([
        this.db.adminAuditLog.count({ where: baseWhere }),
        this.db.adminAuditLog.findMany({
          where: baseWhere,
          cursor: { id: options.after },
          skip: 1,
          orderBy,
          take: limit + 1,
          include,
        }),
      ]);
      const totalPages = Math.max(1, Math.ceil(total / limit));
      const items = await this.attachTargetUsers(rows.slice(0, limit));
      return {
        items,
        next: rows.length > limit ? rows[limit - 1]?.id ?? null : null,
        total,
        page: 1,
        pageSize: limit,
        totalPages,
      };
    }

    if (options.page === undefined || options.page <= 1) {
      const [total, rows] = await Promise.all([
        this.db.adminAuditLog.count({ where: baseWhere }),
        this.db.adminAuditLog.findMany({
          where: baseWhere,
          orderBy,
          skip: 0,
          take: limit,
          include,
        }),
      ]);
      const totalPages = Math.max(1, Math.ceil(total / limit));
      const items = await this.attachTargetUsers(rows);
      return {
        items,
        next: 1 < totalPages ? (items.at(-1)?.id ?? null) : null,
        total,
        page: 1,
        pageSize: limit,
        totalPages,
      };
    }

    const total = await this.db.adminAuditLog.count({ where: baseWhere });
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const safePage = Math.min(Math.max(1, options.page), totalPages);
    const skip = (safePage - 1) * limit;
    const rows = await this.db.adminAuditLog.findMany({
      where: baseWhere,
      orderBy,
      skip,
      take: limit,
      include,
    });
    const items = await this.attachTargetUsers(rows);

    return {
      items,
      next: safePage < totalPages ? (items.at(-1)?.id ?? null) : null,
      total,
      page: safePage,
      pageSize: limit,
      totalPages,
    };
  }
}
