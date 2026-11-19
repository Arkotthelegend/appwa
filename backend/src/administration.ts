import { BadRequestException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { audit } from './audit';
import { codesFor, requireCode } from './auth';
import { Database } from './database';
import { assignableRoles, permissions as p } from './permissions';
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
    const [totalUsers, totalAdmins, dailyOnlineUsers] = await this.db.$transaction([
      this.db.appUser.count(),
      this.db.appUser.count({ where: { roles: { some: {} } } }),
      this.db.appUser.count({ where: { lastActiveDay: new Date(day + 'T00:00:00Z') } }),
    ], { isolationLevel: 'RepeatableRead' });
    return { totalUsers, totalAdmins, dailyOnlineUsers, day };
  }

  async users(after?: string, adminsOnly = false) {
    const rows = await this.db.appUser.findMany({
      where: {
        ...(after ? { id: { gt: after } } : {}),
        ...(adminsOnly ? { roles: { some: {} } } : {}),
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
      orderBy: { id: 'asc' }, take: pageSize + 1, select: userSelect,
    });
    return userPage(rows);
  }

  changeRole(actorId: string, userId: string, roleCode: string, grant: boolean) {
    if (userId === actorId) throw new ForbiddenException('Another Super Admin must change your role');
    if (grant && !assignableRoles.some((role) => role === roleCode)) throw new BadRequestException('Choose a Phase 2 role');
    return this.db.serializable(async (tx) => {
      requireCode(await codesFor(tx, actorId), p.manageAdmin);
      // Only a Super Admin can delegate this privilege, even if DB policies are extended later.
      const actor = await tx.userRole.findUnique({ where: { userId_roleCode: { userId: actorId, roleCode: 'SUPER_ADMIN' } } });
      if (!actor) throw new ForbiddenException('Super Admin required');
      if (!(await tx.appUser.findUnique({ where: { id: userId }, select: { id: true } }))) throw new NotFoundException('User must sign in first');
      const data = { userId, roleCode };
      const changed = grant
        ? await tx.userRole.createMany({ data: [data], skipDuplicates: true })
        : await tx.userRole.deleteMany({ where: data });
      if (changed.count) await audit(tx, actorId, grant ? 'admin.role.grant' : 'admin.role.revoke', 'user', userId, { roleCode });
      return { userId, roles: await tx.userRole.findMany({ where: { userId }, select: { roleCode: true } }) };
    }, true);
  }

  async history(after?: string) {
    const rows = await this.db.adminAuditLog.findMany({
      ...(after ? { cursor: { id: after }, skip: 1 } : {}),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 51,
    });
    return { items: rows.slice(0, 50), next: rows.length > 50 ? rows[49]?.id : null };
  }
}
