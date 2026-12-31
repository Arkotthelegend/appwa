import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { activeGrant } from './entitlements';

type CacheEntry<V> = { value: V; expiresAt: number };

export class LruTtlCache<V> {
  private readonly map = new Map<string, CacheEntry<V>>();

  constructor(
    private readonly maxEntries: number,
    private readonly ttlMs: number,
  ) {}

  get(key: string): V | undefined {
    const entry = this.map.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= Date.now()) {
      this.map.delete(key);
      return undefined;
    }
    this.map.delete(key);
    this.map.set(key, entry);
    return entry.value;
  }

  set(key: string, value: V): void {
    if (this.map.has(key)) {
      this.map.delete(key);
    } else if (this.map.size >= this.maxEntries) {
      const oldest = this.map.keys().next().value;
      if (oldest !== undefined) this.map.delete(oldest);
    }
    this.map.set(key, { value, expiresAt: Date.now() + this.ttlMs });
  }

  clear(): void {
    this.map.clear();
  }

  get size(): number {
    return this.map.size;
  }
}

export type CachedAssetBytes = { bytes: Buffer; mime: string };
export type CachedAssetMeta = { id: string; bytes: number; checksum: string };

export class ByteLruCache<V extends { bytes: Buffer }> {
  private readonly map = new Map<string, CacheEntry<V>>();
  private totalBytes = 0;

  constructor(
    private readonly maxEntries: number,
    private readonly maxBytes: number,
    private readonly ttlMs: number,
  ) {}

  get(key: string): V | undefined {
    const entry = this.map.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= Date.now()) {
      this.totalBytes -= entry.value.bytes.length;
      this.map.delete(key);
      return undefined;
    }
    this.map.delete(key);
    this.map.set(key, entry);
    return entry.value;
  }

  set(key: string, value: V): void {
    const size = value.bytes.length;
    if (size > this.maxBytes) return;
    const prev = this.map.get(key);
    if (prev) {
      this.totalBytes -= prev.value.bytes.length;
      this.map.delete(key);
    }
    while (
      (this.map.size >= this.maxEntries || this.totalBytes + size > this.maxBytes) &&
      this.map.size > 0
    ) {
      const oldestKey = this.map.keys().next().value;
      if (oldestKey === undefined) break;
      const oldest = this.map.get(oldestKey);
      if (oldest) this.totalBytes -= oldest.value.bytes.length;
      this.map.delete(oldestKey);
    }
    this.map.set(key, { value, expiresAt: Date.now() + this.ttlMs });
    this.totalBytes += size;
  }

  clear(): void {
    this.map.clear();
    this.totalBytes = 0;
  }

  get size(): number {
    return this.map.size;
  }

  get byteSize(): number {
    return this.totalBytes;
  }
}

export type CachedSubjectRow = {
  id: string;
  name: string;
  schoolGrade: string | null;
  curriculumSubject: string | null;
  applicability: string | null;
};

export type CachedTopicListEntry = {
  id: string;
  name: string;
  chapterNumber: number | null;
  revisions: {
    id: string;
    updatedAt: Date;
    type: string;
    tags: string[];
    premiumPackCode: string | null;
  }[];
};

export type CachedTopicPoolSnapshot = {
  subject: { id: string; name: string };
  topic: { id: string; name: string; chapterNumber: number | null };
  revisions: {
    id: string;
    questionId: string;
    prompt: string;
    type: string;
    tags: string[];
    difficulty: string;
    explanation: string;
    updatedAt: Date;
    image: { id: string; alt: string } | null;
    explanationImage: { id: string; alt: string } | null;
    options: { id: string; text: string; isCorrect: boolean }[];
    premiumPackCode: string | null;
  }[];
};

export type EntitlementScopes = {
  all: boolean;
  subjects: Set<string>;
  packs: Set<string>;
};

export async function readEntitlementScopes(
  tx: Prisma.TransactionClient,
  userId: string,
): Promise<EntitlementScopes> {
  const rows = await tx.userEntitlement.findMany({
    where: { userId, ...activeGrant(new Date()) },
    distinct: ['scope', 'scopeKey'],
    select: { scope: true, scopeKey: true },
  });
  const all = rows.some((row) => row.scope === 'ALL');
  const subjects = new Set<string>();
  const packs = new Set<string>();
  for (const row of rows) {
    if (row.scope === 'SUBJECT' && row.scopeKey) subjects.add(row.scopeKey);
    if (row.scope === 'PACK' && row.scopeKey) packs.add(row.scopeKey);
  }
  return { all, subjects, packs };
}

export function isRevisionReadableByScopes(
  scopes: EntitlementScopes,
  chapterNumber: number | null,
  subjectId: string,
  premiumPackCode: string | null,
): boolean {
  if (scopes.all || chapterNumber === 1) return true;
  if (scopes.subjects.has(subjectId)) return true;
  if (premiumPackCode !== null && scopes.packs.has(premiumPackCode)) return true;
  return false;
}

export function isTopLevelDb(tx: unknown): boolean {
  return !!tx && typeof tx === 'object' && '$transaction' in tx;
}

@Injectable()
export class CatalogCache {
  readonly subjects = new LruTtlCache<CachedSubjectRow[]>(64, 5 * 60_000);
  readonly subjectTopics = new LruTtlCache<CachedTopicListEntry[]>(128, 5 * 60_000);
  readonly topicPools = new LruTtlCache<CachedTopicPoolSnapshot>(192, 5 * 60_000);
  readonly assetBytes = new ByteLruCache<CachedAssetBytes>(256, 24 * 1024 * 1024, 30 * 60_000);
  readonly assetMeta = new LruTtlCache<CachedAssetMeta>(512, 30 * 60_000);
}

export const sharedCatalogCache = new CatalogCache();

export function invalidateCatalogCache(): void {
  sharedCatalogCache.subjects.clear();
  sharedCatalogCache.subjectTopics.clear();
  sharedCatalogCache.topicPools.clear();
}

export function resetAllCachesForTests(): void {
  invalidateCatalogCache();
  sharedCatalogCache.assetBytes.clear();
  sharedCatalogCache.assetMeta.clear();
}
