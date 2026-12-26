import 'reflect-metadata';
import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, Module, NotFoundException, Put } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { describe, expect, it, vi } from 'vitest';
import { configureApp } from '../src/app';
import { AppReleaseController } from '../src/app-release-controller';

const sampleSha = 'a'.repeat(64);
const sampleRow = {
  id: 'android-direct',
  versionCode: 2,
  versionName: '1.0.1',
  minVersionCode: 1,
  apkUrl: 'https://downloads.example.com/Reed-1.0.1.apk',
  sha256: sampleSha,
  notesEn: 'UI refresh',
  notesMy: 'UI အသစ်',
  version: 1,
  updatedById: 'super-1',
  updatedAt: new Date('2026-12-26T08:00:00Z'),
};

function makeDb(initial: typeof sampleRow | null = null) {
  let row = initial;
  const auditLogs: unknown[] = [];
  const tx = {
    appRelease: {
      findUnique: vi.fn(async () => row),
      upsert: vi.fn(async ({ create, update }: { create: typeof sampleRow; update: Partial<typeof sampleRow> }) => {
        row = row ? { ...row, ...update, updatedAt: new Date('2026-12-26T09:00:00Z') } : { ...create, updatedAt: new Date('2026-12-26T09:00:00Z') };
        return row;
      }),
      delete: vi.fn(async () => {
        row = null;
      }),
    },
    adminAuditLog: {
      create: vi.fn(async ({ data }: { data: unknown }) => {
        auditLogs.push(data);
        return data;
      }),
    },
  };
  return {
    db: {
      appRelease: tx.appRelease,
      serializable: vi.fn(async (fn: (client: typeof tx) => Promise<unknown>) => fn(tx)),
    },
    tx,
    auditLogs,
    getRow: () => row,
  };
}

describe('AppReleaseController', () => {
  const superadmin = { id: 'super-1', superadmin: true };
  const ordinaryAdmin = { id: 'admin-1', superadmin: false };

  it('returns unpublished when empty and 404 on download', async () => {
    const { db } = makeDb(null);
    const controller = new AppReleaseController(db as never);
    expect(await controller.latest()).toEqual({ published: false });
    const res = { redirect: vi.fn() };
    await expect(controller.download(res as never)).rejects.toBeInstanceOf(NotFoundException);
    expect(res.redirect).not.toHaveBeenCalled();
  });

  it('returns published metadata and redirects download to apkUrl', async () => {
    const { db } = makeDb(sampleRow);
    const controller = new AppReleaseController(db as never);
    const latest = await controller.latest();
    expect(latest).toEqual({
      published: true,
      versionCode: 2,
      versionName: '1.0.1',
      minVersionCode: 1,
      apkUrl: 'https://downloads.example.com/Reed-1.0.1.apk',
      sha256: sampleSha,
      notesEn: 'UI refresh',
      notesMy: 'UI အသစ်',
      updatedAt: '2026-12-26T08:00:00.000Z',
    });
    const res = { redirect: vi.fn() };
    await controller.download(res as never);
    expect(res.redirect).toHaveBeenCalledWith(302, 'https://downloads.example.com/Reed-1.0.1.apk');
  });

  it('blocks non-superadmin on all admin routes', async () => {
    const { db } = makeDb(sampleRow);
    const controller = new AppReleaseController(db as never);
    await expect(controller.adminGet(ordinaryAdmin as never)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(controller.adminSave(ordinaryAdmin as never, {})).rejects.toBeInstanceOf(ForbiddenException);
    await expect(controller.adminClear(ordinaryAdmin as never)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects invalid URL, bad SHA-256, and minVersionCode > versionCode', async () => {
    const { db } = makeDb(null);
    const controller = new AppReleaseController(db as never);
    const base = {
      version: 0,
      versionCode: 2,
      versionName: '1.0.1',
      minVersionCode: 1,
      apkUrl: 'https://downloads.example.com/Reed-1.0.1.apk',
      sha256: sampleSha,
      notesEn: '',
      notesMy: '',
    };
    await expect(controller.adminSave(superadmin as never, { ...base, apkUrl: 'http://insecure.example.com/app.apk' }))
      .rejects.toBeInstanceOf(BadRequestException);
    await expect(controller.adminSave(superadmin as never, { ...base, sha256: 'not-a-hash' }))
      .rejects.toBeInstanceOf(BadRequestException);
    await expect(controller.adminSave(superadmin as never, { ...base, minVersionCode: 5 }))
      .rejects.toBeInstanceOf(BadRequestException);
  });

  it('publishes with optimistic version check, writes audit logs, and clears release', async () => {
    const { db, auditLogs, getRow } = makeDb(null);
    const controller = new AppReleaseController(db as never);

    const saved = await controller.adminSave(superadmin as never, {
      version: 0,
      versionCode: 2,
      versionName: '1.0.1',
      minVersionCode: 1,
      apkUrl: 'https://downloads.example.com/Reed-1.0.1.apk',
      sha256: sampleSha.toUpperCase(),
      notesEn: 'UI refresh',
      notesMy: 'UI အသစ်',
    });
    expect(saved.version).toBe(1);
    expect(saved.release.sha256).toBe(sampleSha);
    expect(auditLogs).toHaveLength(1);

    await expect(controller.adminSave(superadmin as never, {
      version: 0,
      versionCode: 3,
      versionName: '1.0.2',
      minVersionCode: 1,
      apkUrl: 'https://downloads.example.com/Reed-1.0.2.apk',
      sha256: sampleSha,
    })).rejects.toBeInstanceOf(ConflictException);

    const cleared = await controller.adminClear(superadmin as never);
    expect(cleared).toEqual({ cleared: true });
    expect(getRow()).toBeNull();
    expect(auditLogs).toHaveLength(2);
  });

  it('parses JSON request bodies on non-scoped routes when configureApp is applied', async () => {
    @Controller('v1')
    class EchoController {
      @Put('admin/app-release')
      echo(@Body() body: unknown) {
        return { received: body };
      }
    }

    @Module({ controllers: [EchoController] })
    class EchoModule {}

    const app = await NestFactory.create(EchoModule, { logger: false });
    try {
      configureApp(app, { CORS_ORIGINS: [], ENABLE_SWAGGER: false } as never);
      await app.listen(0, '127.0.0.1');
      const address = app.getHttpServer().address();
      const port = typeof address === 'object' && address ? address.port : 0;
      const response = await fetch(`http://127.0.0.1:${port}/v1/admin/app-release`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ version: 0, versionCode: 1 }),
      });
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ received: { version: 0, versionCode: 1 } });
    } finally {
      await app.close();
    }
  });
});
