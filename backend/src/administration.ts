import { ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { audit } from './audit';
import { codesFor, requireCode } from './auth';
import { Database } from './database';
import { permissions as p, type RoleCode } from './permissions';
import { yangonDay } from './yangon-day';

const pageSize = 50;
const userSelect = { id: true, createdAt: true, roles: { select: { roleCode: true }, orderBy: { roleCode: 'asc' } } } as const;

function userPage<T extends { id: string }>(rows: T[]) {
  return { items: rows.slice(0, pageSize), next: rows.length > pageSize ? rows[pageSize - 1]!.id : null };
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
        (SELECT count(*)::int FROM "AppUser") AS "totalUsers",
        (SELECT count(DISTINCT "userId")::int FROM "UserRole") AS "totalAdmins",
        (SELECT count(*)::int FROM "AppUser" WHERE "lastActiveDay" = ${day}::date) AS "dailyOnlineUsers"
    `;
    return {
      totalUsers: row?.totalUsers ?? 0,
      totalAdmins: row?.totalAdmins ?? 0,
      dailyOnlineUsers: row?.dailyOnlineUsers ?? 0,
      day,
    };
  }

  async users(after?: string, adminsOnly = false, search?: string) {
    // PostgreSQL treats %, _ and backslash as pattern characters in contains filters.
    const term = search?.replace(/[\\%_]/g, '\\$&');
    const rows = await this.db.appUser.findMany({
      where: {
        ...(after ? { id: { gt: after } } : {}),
        ...(adminsOnly ? { roles: { some: {} } } : {}),
        ...(term ? { OR: [
          { displayName: { contains: term, mode: 'insensitive' } },
          { email: { contains: term, mode: 'insensitive' } },
        ] } : {}),
      },
      orderBy: { id: 'asc' }, take: pageSize + 1,
      select: { ...userSelect, displayName: true, email: true },
    });
    return userPage(rows);
  }

  async assignees(actorId: string, kind: 'explanation' | 'report', after?: string) {
    requireCode(await codesFor(this.db, actorId), kind === 'explanation' ? p.assignExplanation : p.assignReport);
    const eligible = kind === 'explanation' ? p.explanation : p.resolveReport;
    const rows = await this.db.appUser.findMany({
      where: {
        ...(after ? { id: { gt: after } } : {}),
        roles: { some: { role: { permissions: { some: { permissionCode: eligible } } } } },
      },
      orderBy: { id: 'asc' }, take: pageSize + 1, select: { ...userSelect, displayName: true, email: true },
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

  async history(after?: string, entity?: string) {
    const rows = await this.db.adminAuditLog.findMany({
      ...(entity ? { where: { entity } } : {}),
      ...(after ? { cursor: { id: after }, skip: 1 } : {}),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 51,
      include: { actor: { select: { displayName: true, email: true } } },
    });
    return { items: rows.slice(0, 50), next: rows.length > 50 ? rows[49]?.id : null };
  }
}
