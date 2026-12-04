import 'dotenv/config';
import { audit } from '../src/audit';
import { Database } from '../src/database';
import { id } from '../src/workflow-contracts';

const db = new Database();

async function main() {
  const user = id.safeParse(process.argv[2]);
  if (!user.success || process.argv[3] !== '--confirm-first-super-admin' || process.argv.length !== 4) {
    throw new Error('Usage: npm run db:bootstrap -- <app account UUID from GET /v1/me> --confirm-first-super-admin');
  }
  const userId = user.data;
  await db.serializable(async (tx) => {
    if (await tx.userRole.count({ where: { roleCode: 'SUPER_ADMIN' } })) {
      throw new Error('A Super Admin already exists. Delegate access from the admin workspace.');
    }
    if (!(await tx.appUser.findUnique({ where: { id: userId }, select: { id: true } }))) {
      throw new Error('The intended account must sign in once before bootstrap.');
    }
    await tx.userRole.upsert({ where: { userId }, create: { userId, roleCode: 'SUPER_ADMIN' },
      update: { roleCode: 'SUPER_ADMIN' } });
    await audit(tx, userId, 'admin.role.bootstrap', 'user', userId, { roleCode: 'SUPER_ADMIN', source: 'database_operator' });
  });
  console.log('First Super Admin assigned.');
}

main().catch((error: unknown) => {
  const message = error instanceof Error && /^(Usage:|A Super Admin|The intended account)/.test(error.message)
    ? error.message : 'Bootstrap failed. Check migration and database access.';
  console.error(message);
  process.exitCode = 1;
}).finally(() => db.$disconnect());
