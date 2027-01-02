import 'reflect-metadata';
import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { describe, expect, it, vi } from 'vitest';
import { Administration } from '../src/administration';
import { PermissionGuard } from '../src/auth';
import type { Database } from '../src/database';
import { GrammarNotesAdminController } from '../src/grammar-controller';
import { NotesController } from '../src/notes-controller';
import {
  assignableRoles,
  canApproveQuestion,
  canPublishQuestion,
  canSelfApprove,
  permissions as p,
  rankedBankAccess,
  rolePermissions,
  type RoleCode,
} from '../src/permissions';

function createContext(controllerClass: Function, handler: Function, role: RoleCode) {
  return {
    getHandler: () => handler,
    getClass: () => controllerClass,
    switchToHttp: () => ({
      getRequest: () => ({
        identity: {
          id: 'actor-1',
          permissions: rolePermissions[role],
          superadmin: role === 'SUPER_ADMIN',
        },
      }),
    }),
  } as unknown as ExecutionContext;
}

function createMultiRoleContext(controllerClass: Function, handler: Function, roles: RoleCode[]) {
  const perms = [...new Set(roles.flatMap((role) => rolePermissions[role]))];
  return {
    getHandler: () => handler,
    getClass: () => controllerClass,
    switchToHttp: () => ({
      getRequest: () => ({
        identity: {
          id: 'actor-1',
          permissions: perms,
          superadmin: roles.includes('SUPER_ADMIN'),
        },
      }),
    }),
  } as unknown as ExecutionContext;
}

function createRoleAdminHarness(initial: Record<string, RoleCode[]>) {
  const roleStore = new Map<string, Set<RoleCode>>(
    Object.entries(initial).map(([userId, roles]) => [userId, new Set(roles)]),
  );
  const auditLogs: { actorId: string; action: string; entity: string; entityId: string; data: unknown }[] = [];
  const getRoles = (userId: string) => [...(roleStore.get(userId) ?? new Set<RoleCode>())].sort((a, b) => a.localeCompare(b));

  const tx = {
    appUser: {
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => (roleStore.has(where.id) ? { id: where.id } : null)),
    },
    userRole: {
      findMany: vi.fn(async ({ where }: { where: { userId: string } }) =>
        getRoles(where.userId).map((roleCode) => ({
          roleCode,
          role: { permissions: rolePermissions[roleCode].map((permissionCode) => ({ permissionCode })) },
        })),
      ),
      findUnique: vi.fn(async ({ where }: { where: { userId_roleCode: { userId: string; roleCode: RoleCode } } }) => {
        const set = roleStore.get(where.userId_roleCode.userId);
        return set?.has(where.userId_roleCode.roleCode) ? { roleCode: where.userId_roleCode.roleCode } : null;
      }),
      deleteMany: vi.fn(async ({ where }: { where: { userId: string; roleCode?: { in: RoleCode[] } } }) => {
        const set = roleStore.get(where.userId) ?? new Set<RoleCode>();
        const targets = where.roleCode?.in ?? [...set];
        let count = 0;
        for (const code of targets) {
          if (set.delete(code)) count += 1;
        }
        roleStore.set(where.userId, set);
        return { count };
      }),
      delete: vi.fn(async ({ where }: { where: { userId_roleCode: { userId: string; roleCode: RoleCode } } }) => {
        const set = roleStore.get(where.userId_roleCode.userId) ?? new Set<RoleCode>();
        set.delete(where.userId_roleCode.roleCode);
        roleStore.set(where.userId_roleCode.userId, set);
        return { userId: where.userId_roleCode.userId, roleCode: where.userId_roleCode.roleCode };
      }),
      createMany: vi.fn(async ({ data }: { data: { userId: string; roleCode: RoleCode }[] }) => {
        let count = 0;
        for (const row of data) {
          const set = roleStore.get(row.userId) ?? new Set<RoleCode>();
          if (!set.has(row.roleCode)) {
            set.add(row.roleCode);
            count += 1;
          }
          roleStore.set(row.userId, set);
        }
        return { count };
      }),
    },
    adminAuditLog: {
      create: vi.fn(async ({ data }: { data: { actorId: string; action: string; entity: string; entityId: string; data: unknown } }) => {
        auditLogs.push(data);
        return data;
      }),
    },
  };

  const db = {
    serializable: async <T>(fn: (client: typeof tx) => Promise<T>) => fn(tx),
  } as unknown as Database;

  return { admin: new Administration(db), roleStore, getRoles, auditLogs };
}

describe('specialist admin roles and permissions', () => {
  it('defines exactly the four specialist roles and removes legacy ADMIN', () => {
    expect(assignableRoles).toEqual(['SUPER_ADMIN', 'QUESTION_EDITOR', 'QUESTION_AUTHOR', 'NOTES_ADMIN']);
    expect(Object.keys(rolePermissions).sort()).toEqual(
      ['NOTES_ADMIN', 'QUESTION_AUTHOR', 'QUESTION_EDITOR', 'SUPER_ADMIN'],
    );
    expect('ADMIN' in rolePermissions).toBe(false);
  });

  it('grants SUPER_ADMIN every permission code', () => {
    expect(new Set(rolePermissions.SUPER_ADMIN)).toEqual(new Set(Object.values(p)));
  });

  it('isolates NOTES_ADMIN strictly to note and grammar management', () => {
    expect(rolePermissions.NOTES_ADMIN).toEqual([p.read, p.noteRead, p.noteManage]);
    expect(rankedBankAccess(rolePermissions.NOTES_ADMIN)).toBe(false);
    for (const forbidden of [
      p.questionRead, p.create, p.editOwn, p.editAny, p.review, p.publish, p.selfApprove, p.publishOwn,
      p.archive, p.readReport, p.resolveReport, p.catalog, p.competition, p.support, p.manageAdmin,
      p.audit, p.paymentRead,
    ]) {
      expect(rolePermissions.NOTES_ADMIN).not.toContain(forbidden);
    }
  });

  it('scopes QUESTION_AUTHOR to creating and self-publishing own public questions', () => {
    expect(rolePermissions.QUESTION_AUTHOR).toEqual([p.read, p.questionRead, p.create, p.editOwn, p.publishOwn]);
    expect(rankedBankAccess(rolePermissions.QUESTION_AUTHOR)).toBe(false);
    for (const forbidden of [
      p.editAny, p.review, p.publish, p.archive, p.noteRead, p.noteManage, p.readReport, p.resolveReport,
      p.catalog, p.competition, p.support, p.manageAdmin, p.paymentRead,
    ]) {
      expect(rolePermissions.QUESTION_AUTHOR).not.toContain(forbidden);
    }
  });

  it('scopes QUESTION_EDITOR to fixing, self-publishing, archiving, and triaging reports', () => {
    expect(new Set(rolePermissions.QUESTION_EDITOR)).toEqual(new Set([
      p.read, p.questionRead, p.editOwn, p.editAny, p.explanation, p.assignExplanation,
      p.review, p.publish, p.selfApprove, p.archive, p.readReport, p.assignReport, p.resolveReport,
    ]));
    expect(rankedBankAccess(rolePermissions.QUESTION_EDITOR)).toBe(true);
    for (const forbidden of [
      p.create, p.noteRead, p.noteManage, p.catalog, p.competition, p.support, p.manageAdmin, p.audit, p.paymentRead,
    ]) {
      expect(rolePermissions.QUESTION_EDITOR).not.toContain(forbidden);
    }
  });

  it('evaluates self-approve, approve, and publish helpers accurately', () => {
    const editor = rolePermissions.QUESTION_EDITOR;
    const author = rolePermissions.QUESTION_AUTHOR;
    const notes = rolePermissions.NOTES_ADMIN;
    const superAdmin = rolePermissions.SUPER_ADMIN;
    const reviewerOnly: string[] = [p.read, p.questionRead, p.review, p.publish];

    expect(canSelfApprove(superAdmin, true)).toBe(true);
    expect(canSelfApprove(editor, false)).toBe(true);
    expect(canSelfApprove(author, false)).toBe(true);
    expect(canSelfApprove(notes, false)).toBe(false);
    expect(canSelfApprove(reviewerOnly, false)).toBe(false);

    // QUESTION_AUTHOR can approve/publish ONLY their own questions
    expect(canApproveQuestion(author, 'actor-1', 'actor-1')).toBe(true);
    expect(canPublishQuestion(author, 'actor-1', 'actor-1')).toBe(true);
    expect(canApproveQuestion(author, 'other-user', 'actor-1')).toBe(false);
    expect(canPublishQuestion(author, 'other-user', 'actor-1')).toBe(false);
    expect(canApproveQuestion(author, null, 'actor-1')).toBe(false);

    // QUESTION_EDITOR and SUPER_ADMIN can approve/publish any question
    expect(canApproveQuestion(editor, 'other-user', 'actor-1')).toBe(true);
    expect(canPublishQuestion(editor, 'other-user', 'actor-1')).toBe(true);
    expect(canApproveQuestion(superAdmin, 'other-user', 'actor-1')).toBe(true);
    expect(canPublishQuestion(superAdmin, 'other-user', 'actor-1')).toBe(true);

    // NOTES_ADMIN cannot approve or publish questions
    expect(canApproveQuestion(notes, 'actor-1', 'actor-1')).toBe(false);
    expect(canPublishQuestion(notes, 'actor-1', 'actor-1')).toBe(false);
  });

  it('guards NotesController and GrammarNotesAdminController with note permissions only', async () => {
    const guard = new PermissionGuard(new Reflector(), { codes: async () => [] });
    const noteEndpoints: [Function, Function][] = [
      [NotesController, NotesController.prototype.list],
      [NotesController, NotesController.prototype.detail],
      [NotesController, NotesController.prototype.save],
      [GrammarNotesAdminController, GrammarNotesAdminController.prototype.listTopics],
      [GrammarNotesAdminController, GrammarNotesAdminController.prototype.getTopic],
      [GrammarNotesAdminController, GrammarNotesAdminController.prototype.createTopic],
      [GrammarNotesAdminController, GrammarNotesAdminController.prototype.updateTopic],
      [GrammarNotesAdminController, GrammarNotesAdminController.prototype.deleteTopic],
      [GrammarNotesAdminController, GrammarNotesAdminController.prototype.addItem],
      [GrammarNotesAdminController, GrammarNotesAdminController.prototype.bulkImport],
      [GrammarNotesAdminController, GrammarNotesAdminController.prototype.updateItem],
      [GrammarNotesAdminController, GrammarNotesAdminController.prototype.deleteItem],
    ];

    for (const [cls, handler] of noteEndpoints) {
      await expect(guard.canActivate(createContext(cls, handler, 'SUPER_ADMIN'))).resolves.toBe(true);
      await expect(guard.canActivate(createContext(cls, handler, 'NOTES_ADMIN'))).resolves.toBe(true);
      await expect(guard.canActivate(createContext(cls, handler, 'QUESTION_EDITOR'))).rejects.toBeInstanceOf(ForbiddenException);
      await expect(guard.canActivate(createContext(cls, handler, 'QUESTION_AUTHOR'))).rejects.toBeInstanceOf(ForbiddenException);
    }
  });

  it('unions permissions across multiple specialist roles', async () => {
    const guard = new PermissionGuard(new Reflector(), { codes: async () => [] });
    const authorAndNotes = [...new Set([...rolePermissions.QUESTION_AUTHOR, ...rolePermissions.NOTES_ADMIN])];
    const allThree = [...new Set([
      ...rolePermissions.QUESTION_AUTHOR,
      ...rolePermissions.QUESTION_EDITOR,
      ...rolePermissions.NOTES_ADMIN,
    ])];

    expect(rankedBankAccess(authorAndNotes)).toBe(false);
    expect(canApproveQuestion(authorAndNotes, 'actor-1', 'actor-1')).toBe(true);
    expect(canApproveQuestion(authorAndNotes, 'other-user', 'actor-1')).toBe(false);
    expect(authorAndNotes).toContain(p.create);
    expect(authorAndNotes).toContain(p.noteManage);
    expect(authorAndNotes).not.toContain(p.manageAdmin);

    expect(rankedBankAccess(allThree)).toBe(true);
    expect(canSelfApprove(allThree, false)).toBe(true);
    expect(canApproveQuestion(allThree, 'other-user', 'actor-1')).toBe(true);
    expect(canPublishQuestion(allThree, 'other-user', 'actor-1')).toBe(true);
    expect(allThree).toContain(p.create);
    expect(allThree).toContain(p.resolveReport);
    expect(allThree).toContain(p.noteManage);
    expect(allThree).not.toContain(p.paymentRead);
    expect(allThree).not.toContain(p.manageAdmin);

    await expect(
      guard.canActivate(createMultiRoleContext(NotesController, NotesController.prototype.save, ['QUESTION_AUTHOR', 'NOTES_ADMIN'])),
    ).resolves.toBe(true);
    await expect(
      guard.canActivate(createMultiRoleContext(GrammarNotesAdminController, GrammarNotesAdminController.prototype.createTopic, ['QUESTION_EDITOR', 'NOTES_ADMIN'])),
    ).resolves.toBe(true);
  });
});

describe('multi-role administration service', () => {
  const superId = '00000000-0000-4000-8000-000000000001';
  const nonSuperId = '00000000-0000-4000-8000-000000000002';
  const targetId = '00000000-0000-4000-8000-000000000003';

  it('assigns 2 and 3 specialist roles atomically and skips no-op updates', async () => {
    const { admin, getRoles, auditLogs } = createRoleAdminHarness({
      [superId]: ['SUPER_ADMIN'],
      [targetId]: [],
    });

    await expect(admin.setRoles(superId, targetId, ['NOTES_ADMIN', 'QUESTION_AUTHOR'])).resolves.toEqual({
      userId: targetId,
      roles: [{ roleCode: 'NOTES_ADMIN' }, { roleCode: 'QUESTION_AUTHOR' }],
    });
    expect(auditLogs).toHaveLength(1);
    expect(auditLogs[0]).toMatchObject({
      action: 'admin.role.grant',
      entityId: targetId,
      data: {
        added: ['NOTES_ADMIN', 'QUESTION_AUTHOR'],
        removed: [],
        previousRoles: [],
        roles: ['NOTES_ADMIN', 'QUESTION_AUTHOR'],
      },
    });

    // No-op update writes no audit row.
    await expect(admin.setRoles(superId, targetId, ['QUESTION_AUTHOR', 'NOTES_ADMIN', 'NOTES_ADMIN'])).resolves.toEqual({
      userId: targetId,
      roles: [{ roleCode: 'NOTES_ADMIN' }, { roleCode: 'QUESTION_AUTHOR' }],
    });
    expect(auditLogs).toHaveLength(1);

    // Updating to 3 specialist roles records admin.role.update.
    await expect(admin.setRoles(superId, targetId, ['QUESTION_EDITOR', 'QUESTION_AUTHOR', 'NOTES_ADMIN'])).resolves.toEqual({
      userId: targetId,
      roles: [{ roleCode: 'NOTES_ADMIN' }, { roleCode: 'QUESTION_AUTHOR' }, { roleCode: 'QUESTION_EDITOR' }],
    });
    expect(getRoles(targetId)).toEqual(['NOTES_ADMIN', 'QUESTION_AUTHOR', 'QUESTION_EDITOR']);
    expect(auditLogs[1]).toMatchObject({
      action: 'admin.role.update',
      data: {
        added: ['QUESTION_EDITOR'],
        removed: [],
        previousRoles: ['NOTES_ADMIN', 'QUESTION_AUTHOR'],
        roles: ['NOTES_ADMIN', 'QUESTION_AUTHOR', 'QUESTION_EDITOR'],
      },
    });
  });

  it('supports cumulative changeRole grants and single-role revokes preserving remaining roles', async () => {
    const { admin, auditLogs } = createRoleAdminHarness({
      [superId]: ['SUPER_ADMIN'],
      [targetId]: [],
    });

    await expect(admin.changeRole(superId, targetId, 'QUESTION_AUTHOR', true)).resolves.toEqual({
      userId: targetId,
      roles: [{ roleCode: 'QUESTION_AUTHOR' }],
    });
    await expect(admin.changeRole(superId, targetId, 'NOTES_ADMIN', true)).resolves.toEqual({
      userId: targetId,
      roles: [{ roleCode: 'NOTES_ADMIN' }, { roleCode: 'QUESTION_AUTHOR' }],
    });
    await expect(admin.changeRole(superId, targetId, 'QUESTION_AUTHOR', false)).resolves.toEqual({
      userId: targetId,
      roles: [{ roleCode: 'NOTES_ADMIN' }],
    });
    expect(auditLogs.map((entry) => entry.action)).toEqual(['admin.role.grant', 'admin.role.grant', 'admin.role.revoke']);
  });

  it('enforces Option A exclusivity for SUPER_ADMIN', async () => {
    const { admin, getRoles } = createRoleAdminHarness({
      [superId]: ['SUPER_ADMIN'],
      [targetId]: ['NOTES_ADMIN', 'QUESTION_AUTHOR'],
    });

    // Assigning SUPER_ADMIN together with specialist roles normalizes to SUPER_ADMIN only.
    await expect(admin.setRoles(superId, targetId, ['SUPER_ADMIN', 'NOTES_ADMIN'])).resolves.toEqual({
      userId: targetId,
      roles: [{ roleCode: 'SUPER_ADMIN' }],
    });
    expect(getRoles(targetId)).toEqual(['SUPER_ADMIN']);

    // Granting a specialist role to a SUPER_ADMIN replaces SUPER_ADMIN.
    await expect(admin.changeRole(superId, targetId, 'QUESTION_EDITOR', true)).resolves.toEqual({
      userId: targetId,
      roles: [{ roleCode: 'QUESTION_EDITOR' }],
    });
    expect(getRoles(targetId)).toEqual(['QUESTION_EDITOR']);

    // Granting SUPER_ADMIN to a specialist replaces existing specialist roles.
    await expect(admin.changeRole(superId, targetId, 'SUPER_ADMIN', true)).resolves.toEqual({
      userId: targetId,
      roles: [{ roleCode: 'SUPER_ADMIN' }],
    });
    expect(getRoles(targetId)).toEqual(['SUPER_ADMIN']);
  });

  it('clears all roles with admin.role.revoke audit entry', async () => {
    const { admin, getRoles, auditLogs } = createRoleAdminHarness({
      [superId]: ['SUPER_ADMIN'],
      [targetId]: ['NOTES_ADMIN', 'QUESTION_AUTHOR'],
    });

    await expect(admin.setRoles(superId, targetId, [])).resolves.toEqual({ userId: targetId, roles: [] });
    expect(getRoles(targetId)).toEqual([]);
    expect(auditLogs[0]).toMatchObject({
      action: 'admin.role.revoke',
      data: {
        added: [],
        removed: ['NOTES_ADMIN', 'QUESTION_AUTHOR'],
        previousRoles: ['NOTES_ADMIN', 'QUESTION_AUTHOR'],
        roles: [],
      },
    });
  });

  it('blocks self-changes and non-Superadmin changes to SUPER_ADMIN', async () => {
    const { admin } = createRoleAdminHarness({
      [superId]: ['SUPER_ADMIN'],
      [nonSuperId]: ['QUESTION_EDITOR'],
      [targetId]: ['SUPER_ADMIN'],
    });

    expect(() => admin.setRoles(superId, superId, ['QUESTION_EDITOR'])).toThrow(ForbiddenException);
    expect(() => admin.changeRole(superId, superId, 'QUESTION_EDITOR', true)).toThrow(ForbiddenException);
    await expect(admin.setRoles(nonSuperId, targetId, ['NOTES_ADMIN'])).rejects.toBeInstanceOf(ForbiddenException);
    await expect(admin.changeRole(nonSuperId, targetId, 'SUPER_ADMIN', false)).rejects.toBeInstanceOf(ForbiddenException);
  });
});
