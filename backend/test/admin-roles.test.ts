import 'reflect-metadata';
import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { describe, expect, it } from 'vitest';
import { PermissionGuard } from '../src/auth';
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
});
