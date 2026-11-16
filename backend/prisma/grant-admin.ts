import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { audit } from '../src/audit';
import { seedRoles } from './roles';

const db = new PrismaClient();
const user = z.uuid().safeParse(process.argv[2]);
const role = process.argv[3] ?? 'ADMIN';

async function grant() {
  if (!user.success || !['ADMIN', 'EDITOR', 'REVIEWER'].includes(role)) {
    console.error('Usage: npm run db:grant-admin -- <app account UUID from GET /v1/me> [ADMIN|EDITOR|REVIEWER]');
    process.exitCode = 1;
    return;
  }
  const userId = user.data;
  const roleCode = role;
  await seedRoles(db);
  const granted = await db.$transaction(async (tx) => {
    if (!(await tx.appUser.findUnique({ where: { id: userId }, select: { id: true } }))) return false;
    const changed = await tx.userRole.createMany({ data: [{ userId, roleCode }], skipDuplicates: true });
    if (changed.count) await audit(tx, userId, 'admin.role.bootstrap_legacy', 'user', userId, { roleCode, source: 'database_operator' });
    return true;
  });
  if (!granted) {
    console.error('The intended account must sign in once before granting a role.');
    process.exitCode = 1;
    return;
  }
  console.log('Assigned ' + roleCode + ' to the supplied app account.');
}

grant().catch((error: unknown) => {
  console.error('Role grant failed:', error instanceof Error ? error.name : 'Unknown error');
  process.exitCode = 1;
}).finally(() => db.$disconnect());
