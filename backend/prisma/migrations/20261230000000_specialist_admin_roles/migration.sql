BEGIN;

LOCK TABLE "UserRole", "RolePermission", "AdminRole" IN SHARE ROW EXCLUSIVE MODE;

INSERT INTO "Permission" ("code") VALUES
  ('admin:read'),
  ('catalog:write'),
  ('question:draft'),
  ('question:review'),
  ('question:publish'),
  ('question.read'),
  ('question.create'),
  ('question.edit_own'),
  ('question.edit_any'),
  ('question.explanation.edit'),
  ('question.explanation.assign'),
  ('question.review'),
  ('question.publish'),
  ('question.self_approve'),
  ('question.publish_own'),
  ('question.archive'),
  ('note.read'),
  ('note.manage'),
  ('report.read'),
  ('report.assign'),
  ('report.resolve'),
  ('admin.manage'),
  ('audit.read'),
  ('competition.manage'),
  ('payment.read'),
  ('payment.review'),
  ('payment.approve'),
  ('payment.reject'),
  ('payment.assign'),
  ('payment.audit.read'),
  ('product.manage'),
  ('entitlement.read'),
  ('entitlement.revoke'),
  ('entitlement.extend'),
  ('support.manage')
ON CONFLICT DO NOTHING;

INSERT INTO "AdminRole" ("code") VALUES
  ('SUPER_ADMIN'),
  ('QUESTION_EDITOR'),
  ('QUESTION_AUTHOR'),
  ('NOTES_ADMIN')
ON CONFLICT DO NOTHING;

-- Migrate any legacy non-Superadmin staff assignments (including ADMIN) to QUESTION_EDITOR.
UPDATE "UserRole"
SET "roleCode" = 'QUESTION_EDITOR'
WHERE "roleCode" NOT IN ('SUPER_ADMIN', 'QUESTION_EDITOR', 'QUESTION_AUTHOR', 'NOTES_ADMIN');

DELETE FROM "AdminRole"
WHERE "code" NOT IN ('SUPER_ADMIN', 'QUESTION_EDITOR', 'QUESTION_AUTHOR', 'NOTES_ADMIN');

DELETE FROM "RolePermission"
WHERE "roleCode" IN ('SUPER_ADMIN', 'QUESTION_EDITOR', 'QUESTION_AUTHOR', 'NOTES_ADMIN');

INSERT INTO "RolePermission" ("roleCode", "permissionCode") VALUES
  -- SUPER_ADMIN (all permissions)
  ('SUPER_ADMIN', 'admin:read'),
  ('SUPER_ADMIN', 'catalog:write'),
  ('SUPER_ADMIN', 'question:draft'),
  ('SUPER_ADMIN', 'question:review'),
  ('SUPER_ADMIN', 'question:publish'),
  ('SUPER_ADMIN', 'question.read'),
  ('SUPER_ADMIN', 'question.create'),
  ('SUPER_ADMIN', 'question.edit_own'),
  ('SUPER_ADMIN', 'question.edit_any'),
  ('SUPER_ADMIN', 'question.explanation.edit'),
  ('SUPER_ADMIN', 'question.explanation.assign'),
  ('SUPER_ADMIN', 'question.review'),
  ('SUPER_ADMIN', 'question.publish'),
  ('SUPER_ADMIN', 'question.self_approve'),
  ('SUPER_ADMIN', 'question.publish_own'),
  ('SUPER_ADMIN', 'question.archive'),
  ('SUPER_ADMIN', 'note.read'),
  ('SUPER_ADMIN', 'note.manage'),
  ('SUPER_ADMIN', 'report.read'),
  ('SUPER_ADMIN', 'report.assign'),
  ('SUPER_ADMIN', 'report.resolve'),
  ('SUPER_ADMIN', 'admin.manage'),
  ('SUPER_ADMIN', 'audit.read'),
  ('SUPER_ADMIN', 'competition.manage'),
  ('SUPER_ADMIN', 'payment.read'),
  ('SUPER_ADMIN', 'payment.review'),
  ('SUPER_ADMIN', 'payment.approve'),
  ('SUPER_ADMIN', 'payment.reject'),
  ('SUPER_ADMIN', 'payment.assign'),
  ('SUPER_ADMIN', 'payment.audit.read'),
  ('SUPER_ADMIN', 'product.manage'),
  ('SUPER_ADMIN', 'entitlement.read'),
  ('SUPER_ADMIN', 'entitlement.revoke'),
  ('SUPER_ADMIN', 'entitlement.extend'),
  ('SUPER_ADMIN', 'support.manage'),

  -- QUESTION_EDITOR
  ('QUESTION_EDITOR', 'admin:read'),
  ('QUESTION_EDITOR', 'question.read'),
  ('QUESTION_EDITOR', 'question.edit_own'),
  ('QUESTION_EDITOR', 'question.edit_any'),
  ('QUESTION_EDITOR', 'question.explanation.edit'),
  ('QUESTION_EDITOR', 'question.explanation.assign'),
  ('QUESTION_EDITOR', 'question.review'),
  ('QUESTION_EDITOR', 'question.publish'),
  ('QUESTION_EDITOR', 'question.self_approve'),
  ('QUESTION_EDITOR', 'question.archive'),
  ('QUESTION_EDITOR', 'report.read'),
  ('QUESTION_EDITOR', 'report.assign'),
  ('QUESTION_EDITOR', 'report.resolve'),

  -- QUESTION_AUTHOR
  ('QUESTION_AUTHOR', 'admin:read'),
  ('QUESTION_AUTHOR', 'question.read'),
  ('QUESTION_AUTHOR', 'question.create'),
  ('QUESTION_AUTHOR', 'question.edit_own'),
  ('QUESTION_AUTHOR', 'question.publish_own'),

  -- NOTES_ADMIN
  ('NOTES_ADMIN', 'admin:read'),
  ('NOTES_ADMIN', 'note.read'),
  ('NOTES_ADMIN', 'note.manage');

COMMIT;
