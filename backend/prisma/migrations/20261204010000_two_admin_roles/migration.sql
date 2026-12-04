BEGIN;

LOCK TABLE "UserRole", "RolePermission", "AdminRole" IN SHARE ROW EXCLUSIVE MODE;

INSERT INTO "AdminRole" (code) VALUES ('ADMIN'), ('SUPER_ADMIN') ON CONFLICT DO NOTHING;

INSERT INTO "UserRole" ("userId", "roleCode")
SELECT DISTINCT assignment."userId", 'ADMIN'
FROM "UserRole" AS assignment
WHERE NOT EXISTS (
  SELECT 1 FROM "UserRole" AS elevated
  WHERE elevated."userId" = assignment."userId" AND elevated."roleCode" = 'SUPER_ADMIN'
)
ON CONFLICT DO NOTHING;

DELETE FROM "UserRole" AS assignment
WHERE assignment."roleCode" NOT IN ('ADMIN', 'SUPER_ADMIN')
   OR (assignment."roleCode" = 'ADMIN' AND EXISTS (
     SELECT 1 FROM "UserRole" AS elevated
     WHERE elevated."userId" = assignment."userId" AND elevated."roleCode" = 'SUPER_ADMIN'
   ));

DELETE FROM "AdminRole" WHERE code NOT IN ('ADMIN', 'SUPER_ADMIN');
DELETE FROM "RolePermission" WHERE "roleCode" = 'ADMIN';

INSERT INTO "RolePermission" ("roleCode", "permissionCode") VALUES
  ('ADMIN', 'admin:read'), ('ADMIN', 'catalog:write'), ('ADMIN', 'question:draft'),
  ('ADMIN', 'question:review'), ('ADMIN', 'question:publish'), ('ADMIN', 'question.read'),
  ('ADMIN', 'question.create'), ('ADMIN', 'question.edit_own'), ('ADMIN', 'question.edit_any'),
  ('ADMIN', 'question.explanation.edit'), ('ADMIN', 'question.explanation.assign'),
  ('ADMIN', 'question.review'), ('ADMIN', 'question.publish'), ('ADMIN', 'question.archive'),
  ('ADMIN', 'report.read'), ('ADMIN', 'report.assign'), ('ADMIN', 'report.resolve'),
  ('ADMIN', 'admin.manage'), ('ADMIN', 'audit.read'), ('ADMIN', 'competition.manage'), ('ADMIN', 'support.manage');

CREATE UNIQUE INDEX "UserRole_userId_key" ON "UserRole"("userId");

COMMIT;
