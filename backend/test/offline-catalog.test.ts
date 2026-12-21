import { Prisma } from '@prisma/client';
import { expect, it, vi } from 'vitest';
import type { Identity } from '../src/auth';
import type { Curriculum } from '../src/curriculum';
import type { Database } from '../src/database';
import type { LearningClock } from '../src/learning-clock';
import { OfflineController, OfflineRateLimit } from '../src/offline-controller';
import type { OfflineCursors } from '../src/offline-cursors';
import { OfflinePacks } from '../src/offline-packs';
import type { OfflineSync } from '../src/offline-sync';

it.each([[undefined, 20], ['100', 100], ['1000', 20]] as const)(
  'bounds the page for header %s and uses the last visible pack as cursor',
  async (header, size) => {
    const rows = Array.from({ length: size + 1 }, (_, index) => ({ id: String(index) }));
    const query = vi.fn().mockResolvedValueOnce(rows).mockResolvedValueOnce(rows.slice(1));
    const curriculum = { requireProfile: vi.fn(), subjectSqlFor: () => Prisma.sql`TRUE` };
    const packs = new OfflinePacks({ $queryRaw: query } as unknown as Database,
      {} as OfflineCursors, {} as LearningClock, curriculum as unknown as Curriculum);
    const controller = new OfflineController(packs, {} as OfflineSync, new OfflineRateLimit());
    const user = { id: 'learner' } as Identity;
    const first = await controller.catalog(user, {}, header);
    expect(query.mock.calls[0]?.at(-1)).toBe(size + 1);
    expect(first.items).toEqual(rows.slice(0, size));
    expect(first.next).toBe(String(size - 1));
    expect((await controller.catalog(user, {}, header)).next).toBeNull();
  },
);
