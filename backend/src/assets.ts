import { BadRequestException, ForbiddenException, HttpException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import sharp from 'sharp';
import { audit } from './audit';
import { codesFor } from './auth';
import { Curriculum } from './curriculum';
import { Database } from './database';
import { sharedCatalogCache } from './catalog-cache';
import { readableRevision } from './entitlements';
import { permissions as p, rankedBankAccess } from './permissions';

export type UploadedImage = { buffer: Buffer; mimetype: string; size: number };
const maxUpload = 1_048_576;
export const imageUploadLimits = { fileSize: maxUpload, files: 1, fields: 1, parts: 3, fieldSize: 2000 };
const formats: Record<string, string> = { 'image/jpeg': 'jpeg', 'image/png': 'png', 'image/webp': 'webp' };

export async function safeImage(file: UploadedImage | undefined, { size = 1280, maxBytes = 262144, square = false } = {}) {
  if (!file?.buffer.length || file.buffer.length > maxUpload || !Object.hasOwn(formats, file.mimetype)) {
    throw new BadRequestException('Choose a PNG, JPEG, or WebP image under 1 MiB');
  }
  try {
    const decoder = sharp(file.buffer, { limitInputPixels: 8_000_000, failOn: 'warning' });
    const metadata = await decoder.metadata();
    if (metadata.format !== formats[file.mimetype] || (metadata.pages ?? 1) !== 1) throw new Error();
    if (square) decoder.flatten({ background: '#eeeeee' });
    const bytes = await decoder.rotate().resize({
      width: size, height: size, fit: square ? 'cover' : 'inside', withoutEnlargement: !square,
    })
      .webp({ quality: 76 }).toBuffer();
    if (!bytes.length || bytes.length > maxBytes) throw new Error();
    return bytes;
  } catch {
    throw new BadRequestException(`Choose a valid static image. The processed image must fit within ${maxBytes / 1024} KiB.`);
  }
}

@Injectable()
export class Assets {
  constructor(
    @Inject(Database) private readonly db: Database,
    @Inject(Curriculum) private readonly curriculum: Curriculum,
  ) {}

  async upload(actorId: string, file: UploadedImage | undefined, alt: string) {
    this.requireUpload(await codesFor(this.db, actorId));
    const bytes = await safeImage(file);
    return this.db.serializable(async (tx) => {
      this.requireUpload(await codesFor(tx, actorId));
      const hourAgo = new Date(Date.now() - 3600_000);
      if (await tx.questionAsset.count({ where: { ownerId: actorId, createdAt: { gte: hourAgo } } }) >= 10) {
        throw new HttpException('You can upload up to ten images per hour', 429);
      }
      if (await tx.questionAsset.count() >= 256) throw new HttpException('This project has reached its image quota', 409);
      const image = await tx.questionAsset.create({
        data: { ownerId: actorId, mime: 'image/webp', bytes: new Uint8Array(bytes), alt },
        select: { id: true, mime: true, alt: true },
      });
      await audit(tx, actorId, 'asset.upload', 'asset', image.id);
      return image;
    });
  }

  async adminRead(actorId: string, assetId: string) {
    const codes = await codesFor(this.db, actorId);
    const assigned = { OR: [
      { workingAssignments: { some: { assigneeId: actorId } } },
      { sourceAssignments: { some: { assigneeId: actorId } } },
    ] } satisfies Prisma.QuestionRevisionWhereInput;
    const scopes: Prisma.QuestionAssetWhereInput[] = [{ ownerId: actorId }];
    const visible = rankedBankAccess(codes) ? {} : { question: { rankedOnly: false } };
    if (codes.includes(p.questionRead)) scopes.push({ stems: { some: visible } }, { explanations: { some: visible } });
    if (codes.includes(p.explanation)) scopes.push({ stems: { some: assigned } }, { explanations: { some: assigned } });
    return this.asset({ id: assetId, OR: scopes });
  }

  async practiceRead(actorId: string, sessionId: string, itemId: string, assetId: string) {
    const item = await this.db.practiceItem.findFirst({
      where: { id: itemId, sessionId, session: { userId: actorId }, AND: [{ OR: [
          { session: { competitionEventId: { not: null } } },
          { session: { dailyExamPaperId: { not: null } } },
          { revision: await readableRevision(this.db, actorId) },
        ] }],
        OR: [
          { revision: { imageId: assetId } },
          { session: { mode: 'PRACTICE' }, answer: { isNot: null }, revision: { explanationImageId: assetId } },
          { session: { completedAt: { not: null }, competitionEventId: null, dailyExamPaperId: null }, revision: { explanationImageId: assetId } },
        ],
      },
      select: {
        id: true,
        session: { select: { completedAt: true, subjectId: true, competitionEventId: true, dailyExamPaperId: true } },
      },
    });
    if (!item) throw new NotFoundException('Image not found');
    // Allow completed historical sessions even after curriculum changes, while enforcing curriculum on active public sessions.
    if (!item.session.completedAt && !item.session.competitionEventId && !item.session.dailyExamPaperId && item.session.subjectId) {
      await this.curriculum.assertSubjectEligible(this.db, actorId, item.session.subjectId);
    }
    return this.cachedAssetById(assetId);
  }

  async revisionRead(actorId: string, revisionId: string, assetId: string) {
    const rev = await this.db.questionRevision.findFirst({
      where: {
        id: revisionId, publishedAt: { not: null },
        status: { in: ['PUBLISHED', 'ARCHIVED'] },
        question: { rankedOnly: false },
        AND: [await readableRevision(this.db, actorId)],
        OR: [{ imageId: assetId }, { explanationImageId: assetId }],
      },
      select: { topic: { select: { subjectId: true } } },
    });
    if (!rev) throw new NotFoundException('Image not found');
    await this.curriculum.assertSubjectEligible(this.db, actorId, rev.topic.subjectId);
    return this.cachedAssetById(assetId);
  }

  private async cachedAssetById(assetId: string) {
    const cached = sharedCatalogCache.assetBytes.get(assetId);
    if (cached) return cached;
    const loaded = await this.asset({ id: assetId });
    sharedCatalogCache.assetBytes.set(assetId, loaded);
    return loaded;
  }

  private requireUpload(codes: string[]) {
    if (![p.create, p.editAny, p.editOwn, p.explanation].some((code) => codes.includes(code))) {
      throw new ForbiddenException('Image upload permission required');
    }
  }

  private async asset(where: Prisma.QuestionAssetWhereInput) {
    const image = await this.db.questionAsset.findFirst({ where, select: { bytes: true, mime: true } });
    if (!image) throw new NotFoundException('Image not found');
    return { bytes: Buffer.from(image.bytes), mime: image.mime };
  }
}
