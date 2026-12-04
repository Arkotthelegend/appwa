import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { audit } from '../src/audit';
import { seedRoles } from './roles';

const db = new PrismaClient();
const user = z.uuid().safeParse(process.argv[2]);
const role = process.argv[3] ?? 'ADMIN';

async function grant() {
  if (!user.success || role !== 'ADMIN') {
    console.error('Usage: npm run db:grant-admin -- <app account UUID from GET /v1/me> [ADMIN]');
    process.exitCode = 1;
    return;
  }
  const userId = user.data;
  const roleCode = role;
  await seedRoles(db);
  const granted = await db.$transaction(async (tx) => {
    if (!(await tx.appUser.findUnique({ where: { id: userId }, select: { id: true } }))) return 'missing';
    const changed = await tx.userRole.createMany({ data: [{ userId, roleCode }], skipDuplicates: true });
    if (changed.count) await audit(tx, userId, 'admin.role.bootstrap', 'user', userId, { roleCode, source: 'database_operator' });
    return changed.count ? 'assigned' : 'existing';
  });
  if (granted === 'missing') {
    console.error('The intended account must sign in once before granting a role.');
    process.exitCode = 1;
    return;
  }
  console.log(granted === 'assigned' ? 'Assigned ADMIN to the supplied app account.' : 'The supplied app account already has a staff role.');
}

grant().catch((error: unknown) => {
  console.error('Role grant failed:', error instanceof Error ? error.name : 'Unknown error');
  process.exitCode = 1;
}).finally(() => db.$disconnect());
