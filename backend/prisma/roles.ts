import type { PrismaClient } from '@prisma/client';
import { rolePermissions } from '../src/permissions';

export async function seedRoles(db: PrismaClient) {
  await db.$transaction(async (tx) => {
    for (const [roleCode, codes] of Object.entries(rolePermissions)) {
      await tx.adminRole.upsert({ where: { code: roleCode }, create: { code: roleCode }, update: {} });
      for (const code of codes) {
        await tx.permission.upsert({ where: { code }, create: { code }, update: {} });
      }
      await tx.rolePermission.deleteMany({
        where: { roleCode, permissionCode: { notIn: codes } },
      });
      await tx.rolePermission.createMany({
        data: codes.map((permissionCode) => ({ roleCode, permissionCode })), skipDuplicates: true,
      });
    }
  });
}
