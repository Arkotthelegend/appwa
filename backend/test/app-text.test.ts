import 'reflect-metadata';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { AppTextController, applyEdits } from '../src/app-text-controller';
import type { Database } from '../src/database';
import defaults from '../src/app-text.json';

describe('Android app text', () => {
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
});
