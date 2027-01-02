import 'reflect-metadata';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { BadRequestException, ConflictException, UnauthorizedException, type ExecutionContext } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { describe, expect, it, vi } from 'vitest';
import { configureApp } from '../src/app';
import { AppTextController, applyEdits } from '../src/app-text-controller';
import { Access, AuthGuard, FirebaseAuth, PermissionGuard } from '../src/auth';
import { Database } from '../src/database';
import { permissions } from '../src/permissions';
import defaults from '../src/app-text.json';

function collectFiles(dir: string, ext: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) results.push(...collectFiles(full, ext));
    else if (entry.name.endsWith(ext)) results.push(full);
  }
  return results;
}

function readXmlStringKeys(dir: string, used: Set<string>): Set<string> {
  const keys = new Set<string>();
  const stringTag = /<string\b[^>]*\bname="([^"]+)"[^>]*>[\s\S]*?<\/string>/g;
  for (const file of readdirSync(dir).filter(name => name.endsWith('.xml'))) {
    const content = readFileSync(join(dir, file), 'utf8');
    for (const match of content.matchAll(stringTag)) {
      if (used.has(match[1]!)) keys.add(match[1]!);
    }
  }
  return keys;
}

describe('Android app text', () => {
  it('stays in sync with referenced paired Android string resources', () => {
    const catalogKeys = Object.keys(defaults).sort();
    expect(catalogKeys).toHaveLength(816);
    expect('language' in defaults).toBe(false);
    expect('app_update_available_title' in defaults).toBe(true);
    expect('delete_account' in defaults).toBe(true);
    expect('privacy_policy' in defaults).toBe(true);
    expect('resume_offline_practice' in defaults).toBe(false);
    expect('resume_practice_subject' in defaults).toBe(false);
    expect('resume_saved_practice' in defaults).toBe(false);

    const androidMain = resolve(process.cwd(), '../android-app/app/src/main');
    if (existsSync(androidMain)) {
      const used = new Set<string>();
      for (const file of collectFiles(join(androidMain, 'java'), '.kt')) {
        const content = readFileSync(file, 'utf8');
        for (const match of content.matchAll(/R\.string\.(\w+)/g)) used.add(match[1]!);
      }
      const enKeys = [...readXmlStringKeys(join(androidMain, 'res/values-en'), used)].sort();
      const myKeys = [...readXmlStringKeys(join(androidMain, 'res/values'), used)].sort();
      expect(enKeys).toEqual(myKeys);
      expect(catalogKeys).toEqual(enKeys);
    }
  });

  it('preserves placeholders and rejects unknown keys', () => {
    for (const [key, pair] of Object.entries(defaults)) {
      for (const language of ['en', 'my'] as const) {
        expect(applyEdits({}, [{ key, language, text: pair[language] }])).toEqual({});
      }
    }
    for (const text of ['%1$s', '%1$d %1$d', '%1$d %', '']) {
      expect(() => applyEdits({}, [{ key: 'practice_size', language: 'en', text }])).toThrow(BadRequestException);
    }
    expect(() => applyEdits({}, [{ key: '__proto__', language: 'my', text: 'x' }])).toThrow(BadRequestException);
    expect(applyEdits({}, [{ key: 'home_tab_today', text: 'ယနေ့ / Today' }])).toEqual({
      home_tab_today: { en: 'ယနေ့ / Today', my: 'ယနေ့ / Today' },
    });
    expect(applyEdits({ home_tab_today: { en: 'Custom', my: 'Custom' } }, [{ key: 'home_tab_today', text: defaults.home_tab_today.en }])).toEqual({});
    expect(() => applyEdits({}, [{ key: 'practice_size', text: 'No placeholder' }])).toThrow(BadRequestException);
  });

  it('keeps drafts private, checks the base version and resets one language independently', async () => {
    type Row = { published: boolean; version: number; overrides: object };
    const rows: Row[] = [];
    const tx = {
      appTextRevision: {
        create: ({ data }: { data: Row }) => rows.unshift(data),
        findFirst: ({ where }: { where?: object }) => rows.find(row => !where || row.published),
        findUniqueOrThrow: ({ where }: { where: { version: number } }) => rows.find(r => r.version === where.version),
      },
      adminAuditLog: { create: vi.fn() },
    };
    const api = new AppTextController({ ...tx, serializable: (run: Function) => run(tx) } as unknown as Database);
    const user = { id: 'editor' };
    const key = 'home_tab_today';
    const changes = [{ key, language: 'en', text: 'Start' }, { key, language: 'my', text: 'ပင်မ' }];
    await api.write(user, { version: 0, publish: false, changes });
    expect(await api.published()).toEqual({ version: 0, overrides: {} });
    await expect(api.write(user, { version: 0, publish: true, changes })).rejects.toThrow(ConflictException);
    await api.write(user, { version: 1, publish: true, changes: [] });
    expect(await api.published('2')).toEqual({ version: 2 });
    const reset = [{ key, language: 'my', text: defaults.home_tab_today.my }];
    await api.write(user, { version: 2, publish: false, changes: reset });
    expect(await api.published()).toEqual({ version: 2, overrides: { [key]: { en: 'Start', my: 'ပင်မ' } } });
    await api.write(user, { version: 3, publish: true, changes: [] });
    expect(await api.published()).toEqual({ version: 4, overrides: { [key]: { en: 'Start' } } });
    expect(tx.adminAuditLog.create).toHaveBeenCalledTimes(4);
  });

  it('enforces auth, permissions, body parsing, draft isolation, validation and publish over HTTP', async () => {
    type Row = { version: number; published: boolean; overrides: object; actorId: string; createdAt: Date };
    const rows: Row[] = [];
    const auditLogs: unknown[] = [];
    const tx = {
      appTextRevision: {
        findMany: vi.fn(async ({ take }: { take?: number }) =>
          rows.slice(0, take ?? rows.length).map(({ version, createdAt, published }) => ({ version, createdAt, published })),
        ),
        findFirst: vi.fn(async ({ where }: { where?: { published?: boolean } }) =>
          rows.find(row => !where?.published || row.published) ?? null,
        ),
        findUnique: vi.fn(async ({ where }: { where: { version: number } }) =>
          rows.find(row => row.version === where.version) ?? null,
        ),
        findUniqueOrThrow: vi.fn(async ({ where }: { where: { version: number } }) => {
          const found = rows.find(row => row.version === where.version);
          if (!found) throw new Error('Revision not found');
          return found;
        }),
        create: vi.fn(async ({ data }: { data: Omit<Row, 'createdAt'> }) => {
          const row: Row = { ...data, createdAt: new Date('2026-12-26T10:00:00.000Z') };
          rows.unshift(row);
          return row;
        }),
      },
      adminAuditLog: {
        create: vi.fn(async ({ data }: { data: unknown }) => {
          auditLogs.push(data);
          return data;
        }),
      },
    };
    const fakeDb = { ...tx, serializable: (run: (client: typeof tx) => unknown) => run(tx) };

    const moduleRef = await Test.createTestingModule({
      controllers: [AppTextController],
      providers: [
        PermissionGuard,
        { provide: Database, useValue: fakeDb },
        { provide: Access, useValue: { codes: async () => [] } },
        { provide: FirebaseAuth, useValue: {} },
      ],
    })
      .overrideGuard(AuthGuard)
      .useValue({
        canActivate(context: ExecutionContext) {
          const req = context.switchToHttp().getRequest<{ headers: Record<string, string | undefined>; identity?: object }>();
          const auth = req.headers.authorization;
          if (!auth) throw new UnauthorizedException();
          if (auth === 'Bearer admin') req.identity = { id: 'editor', permissions: [permissions.manageAdmin] };
          else if (auth === 'Bearer learner') req.identity = { id: 'learner', permissions: [] };
          else throw new UnauthorizedException();
          return true;
        },
      })
      .compile();

    const app = moduleRef.createNestApplication();
    try {
      configureApp(app, { CORS_ORIGINS: [], ENABLE_SWAGGER: false } as never);
      await app.listen(0, '127.0.0.1');
      const address = app.getHttpServer().address();
      const port = typeof address === 'object' && address ? address.port : 0;
      const base = `http://127.0.0.1:${port}`;

      const anonPublic = await fetch(`${base}/v1/app-text`);
      expect(anonPublic.status).toBe(200);
      expect(await anonPublic.json()).toEqual({ version: 0, overrides: {} });

      expect((await fetch(`${base}/v1/admin/app-text`)).status).toBe(401);
      expect((await fetch(`${base}/v1/admin/app-text`, { headers: { Authorization: 'Bearer learner' } })).status).toBe(403);

      const adminWorkspace = await fetch(`${base}/v1/admin/app-text`, { headers: { Authorization: 'Bearer admin' } });
      expect(adminWorkspace.status).toBe(200);
      const workspace = await adminWorkspace.json() as { defaults: Record<string, unknown>; version: number; liveVersion: number; history: unknown[] };
      expect(workspace.version).toBe(0);
      expect(workspace.liveVersion).toBe(0);
      expect(workspace.history).toEqual([]);
      expect('app_update_available_title' in workspace.defaults).toBe(true);
      expect('delete_account' in workspace.defaults).toBe(true);

      const saveDraft = await fetch(`${base}/v1/admin/app-text`, {
        method: 'POST',
        headers: { Authorization: 'Bearer admin', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          version: 0,
          publish: false,
          changes: [{ key: 'app_update_available_title', language: 'en', text: 'New version (%1$s)' }],
        }),
      });
      expect(saveDraft.status).toBe(201);
      expect(await saveDraft.json()).toEqual({ version: 1 });

      const stillEmpty = await fetch(`${base}/v1/app-text`);
      expect(stillEmpty.status).toBe(200);
      expect(await stillEmpty.json()).toEqual({ version: 0, overrides: {} });

      const revisionOne = await fetch(`${base}/v1/admin/app-text/1`, { headers: { Authorization: 'Bearer admin' } });
      expect(revisionOne.status).toBe(200);
      expect(await revisionOne.json()).toEqual({ app_update_available_title: { en: 'New version (%1$s)' } });

      expect((await fetch(`${base}/v1/admin/app-text/99`, { headers: { Authorization: 'Bearer admin' } })).status).toBe(404);

      const staleWrite = await fetch(`${base}/v1/admin/app-text`, {
        method: 'POST',
        headers: { Authorization: 'Bearer admin', 'Content-Type': 'application/json' },
        body: JSON.stringify({ version: 0, publish: false, changes: [] }),
      });
      expect(staleWrite.status).toBe(409);

      const badPlaceholder = await fetch(`${base}/v1/admin/app-text`, {
        method: 'POST',
        headers: { Authorization: 'Bearer admin', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          version: 1,
          publish: false,
          changes: [{ key: 'app_update_available_title', language: 'en', text: 'No placeholder' }],
        }),
      });
      expect(badPlaceholder.status).toBe(400);

      const publish = await fetch(`${base}/v1/admin/app-text`, {
        method: 'POST',
        headers: { Authorization: 'Bearer admin', 'Content-Type': 'application/json' },
        body: JSON.stringify({ version: 1, publish: true, changes: [] }),
      });
      expect(publish.status).toBe(201);
      expect(await publish.json()).toEqual({ version: 2 });

      const live = await fetch(`${base}/v1/app-text`);
      expect(live.status).toBe(200);
      expect(await live.json()).toEqual({ version: 2, overrides: { app_update_available_title: { en: 'New version (%1$s)' } } });

      const unchanged = await fetch(`${base}/v1/app-text?version=2`);
      expect(unchanged.status).toBe(200);
      expect(await unchanged.json()).toEqual({ version: 2 });

      const unifiedPublish = await fetch(`${base}/v1/admin/app-text`, {
        method: 'POST',
        headers: { Authorization: 'Bearer admin', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          version: 2,
          publish: true,
          changes: [{ key: 'home_tab_today', text: 'ယနေ့' }],
        }),
      });
      expect(unifiedPublish.status).toBe(201);
      expect(await unifiedPublish.json()).toEqual({ version: 3 });

      const unifiedLive = await fetch(`${base}/v1/app-text`);
      expect(unifiedLive.status).toBe(200);
      expect(await unifiedLive.json()).toEqual({
        version: 3,
        overrides: {
          app_update_available_title: { en: 'New version (%1$s)' },
          home_tab_today: { en: 'ယနေ့', my: 'ယနေ့' },
        },
      });
      expect(auditLogs).toHaveLength(3);
    } finally {
      await app.close();
    }
  });
});
