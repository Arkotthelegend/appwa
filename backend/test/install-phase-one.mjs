import { cpSync, mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const legacyMigration = '20261108000000_phase_one';
const loopback = new Set(['localhost', '127.0.0.1', '[::1]']);
function assertTestDatabase(name) {
  const value = process.env[name];
  if (!value || !loopback.has(new URL(value).hostname) || new URL(value).searchParams.get('schema') !== 'quiz') {
    throw new Error(name + ' must point to a disposable local PostgreSQL quiz schema.');
  }
}

if (process.env.RUN_UPGRADE_TEST !== '1') throw new Error('Set RUN_UPGRADE_TEST=1 for a disposable PostgreSQL database.');
assertTestDatabase('DATABASE_URL');
assertTestDatabase('DIRECT_URL');
const scratch = resolve(tmpdir());
const stage = mkdtempSync(join(scratch, 'myanmar-upgrade-'));
if (dirname(stage) !== scratch || !basename(stage).startsWith('myanmar-upgrade-')) {
  throw new Error('Unexpected upgrade scratch directory');
}
const prisma = resolve('node_modules/prisma/build/index.js');
const schema = join(stage, 'schema.prisma');

function run(...args) {
  const result = spawnSync(process.execPath, [prisma, ...args], { stdio: 'inherit' });
  if (result.status !== 0) throw result.error ?? new Error('Prisma command failed');
}

try {
  mkdirSync(join(stage, 'migrations'));
  cpSync('prisma/schema.prisma', schema);
  cpSync('prisma/migrations/migration_lock.toml', join(stage, 'migrations', 'migration_lock.toml'));
  cpSync(join('prisma', 'migrations', legacyMigration), join(stage, 'migrations', legacyMigration), { recursive: true });
  run('migrate', 'deploy', '--schema', schema);
  run('db', 'execute', '--schema', schema, '--file', 'test/phase-one-data.sql');
} finally {
  rmSync(stage, { recursive: true, force: true });
}
