import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { audit } from '../src/audit';
import { seedRoles } from './roles';

const db = new PrismaClient();
const cliRoles = z.enum(['QUESTION_EDITOR', 'QUESTION_AUTHOR', 'NOTES_ADMIN']);
const user = z.uuid().safeParse(process.argv[2]);
const role = cliRoles.safeParse(process.argv[3] ?? 'QUESTION_EDITOR');

async function grant() {
  if (!user.success || !role.success) {
    console.error('Usage: npm run db:grant-admin -- <app account UUID from GET /v1/me> [QUESTION_EDITOR|QUESTION_AUTHOR|NOTES_ADMIN]');
    process.exitCode = 1;
    return;
  }
  const userId = user.data;
  const roleCode = role.data;
  await seedRoles(db);
  const granted = await db.$transaction(async (tx) => {
    if (!(await tx.appUser.findUnique({ where: { id: userId }, select: { id: true } }))) return 'missing';
    const changed = await tx.userRole.createMany({ data: [{ userId, roleCode }], skipDuplicates: true });
    if (changed.count) await audit(tx, userId, 'admin.role.grant', 'user', userId, { roleCode, source: 'database_operator' });
    return changed.count ? 'assigned' : 'existing';
  });
  if (granted === 'missing') {
    console.error('The intended account must sign in once before granting a role.');
    process.exitCode = 1;
    return;
  }
  console.log(granted === 'assigned' ? `Assigned ${roleCode} to the supplied app account.` : 'The supplied app account already has a staff role.');
}

grant().catch((error: unknown) => {
  console.error('Role grant failed:', error instanceof Error ? error.name : 'Unknown error');
  process.exitCode = 1;
}).finally(() => db.$disconnect());
