import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  GoneException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { CustomCompetitionDateMode, CustomCompetitionRewardTier, CustomCompetitionStatus, Prisma } from '@prisma/client';
import sharp from 'sharp';
import { z } from 'zod';
import { audit } from './audit';
import { codesFor, requireCode, type Identity } from './auth';
import type { UploadedImage } from './assets';
import { id as uuidId } from './contracts';
import { Database } from './database';
import { LearningClock } from './learning-sessions';
import { createLearnerNotification } from './notifications';
import { permissions as p } from './permissions';

const dayMs = 86_400_000;
const thirtyDaysMs = 30 * dayMs;
export const customImageMaxUploadBytes = 6 * 1024 * 1024;
export const customSubmissionMaxImages = 5;
const allowedMimeFormats: Record<string, string> = {
  'image/jpeg': 'jpeg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const dayRegex = /^\d{4}-\d{2}-\d{2}$/;
export const dayString = z
  .string()
  .trim()
  .regex(dayRegex, 'Use YYYY-MM-DD date format')
  .refine((value) => {
    const [year, month, day] = value.split('-').map(Number);
    if (!year || !month || !day) return false;
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  }, 'Enter a valid calendar date');

export const customCompetitionInput = z
  .strictObject({
    title: z.string().trim().min(1, 'Enter a competition title').max(140),
    description: z.string().trim().max(4000).default(''),
    dateMode: z.enum(['SINGLE_DAY', 'DATE_RANGE']),
    startDate: dayString,
    endDate: dayString.optional(),
    status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']).default('PUBLISHED'),
    removePoster: z.boolean().optional(),
    version: z.number().int().min(1).optional(),
  })
  .superRefine((value, ctx) => {
    if (value.dateMode === 'DATE_RANGE') {
      if (!value.endDate) {
        ctx.addIssue({ code: 'custom', path: ['endDate'], message: 'Choose an end date for a date range' });
      } else if (value.endDate < value.startDate) {
        ctx.addIssue({ code: 'custom', path: ['endDate'], message: 'End date cannot be earlier than start date' });
      }
    }
  })
  .transform((value) => ({
    ...value,
    endDate: value.dateMode === 'SINGLE_DAY' ? value.startDate : value.endDate!,
  }));

export const customSubmissionInput = z.strictObject({
  participantName: z.string().trim().min(1, 'Enter participant name').max(120),
  currentGrade: z.string().trim().min(1, 'Enter current grade').max(60),
  phoneNumber: z.string().trim().min(6, 'Enter a valid phone number').max(30),
  answerText: z
    .string()
    .trim()
    .max(20_000, 'Answer text must be 20,000 characters or fewer')
    .optional(),
});

export const submissionReviewInput = z.strictObject({
  status: z.enum(['SUBMITTED', 'REVIEWED']),
  adminNote: z
    .string()
    .trim()
    .max(2000)
    .nullable()
    .optional(),
});

export const rewardTierEnum = z.enum(['FIRST', 'SECOND', 'THIRD', 'SPECIAL']);

export const grantRewardInput = z.strictObject({
  tier: rewardTierEnum,
  achievementLabel: z.string().trim().min(1, 'Enter an achievement label').max(160),
  message: z.string().trim().max(1000).nullable().optional(),
});

export const submissionListQuery = z.strictObject({
  competitionId: uuidId.optional(),
  status: z.enum(['SUBMITTED', 'REVIEWED']).optional(),
  rewarded: z.enum(['true', 'false']).optional(),
  rewardTier: rewardTierEnum.optional(),
  q: z.string().trim().max(120).optional(),
  offset: z.coerce.number().int().min(0).max(5000).default(0),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

export type CustomCompetitionInput = z.infer<typeof customCompetitionInput>;
export type CustomSubmissionInput = z.infer<typeof customSubmissionInput>;
export type SubmissionReviewInput = z.infer<typeof submissionReviewInput>;
export type GrantRewardInput = z.infer<typeof grantRewardInput>;
export type SubmissionListQuery = z.infer<typeof submissionListQuery>;
export type CustomCompetitionPhase = 'UPCOMING' | 'ACTIVE' | 'ENDED';

export function yangonRange(startDate: string, endDate: string): { startsAt: Date; endsAt: Date } {
  const startsAt = new Date(`${startDate}T00:00:00+06:30`);
  const endStart = new Date(`${endDate}T00:00:00+06:30`);
  const endsAt = new Date(endStart.getTime() + dayMs);
  return { startsAt, endsAt };
}

export function competitionPhase(startsAt: Date, endsAt: Date, now: Date): CustomCompetitionPhase {
  if (now < startsAt) return 'UPCOMING';
  if (now >= startsAt && now < endsAt) return 'ACTIVE';
  return 'ENDED';
}

export type CompressedCompetitionImage = {
  bytes: Buffer;
  mime: 'image/webp';
  width: number | null;
  height: number | null;
  sizeBytes: number;
};

export async function compressCompetitionImage(
  file: UploadedImage | undefined,
  preset: 'poster' | 'answer',
): Promise<CompressedCompetitionImage> {
  if (!file?.buffer?.length || file.buffer.length > customImageMaxUploadBytes || !Object.hasOwn(allowedMimeFormats, file.mimetype)) {
    throw new BadRequestException('Choose a PNG, JPEG, or WebP image under 6 MiB');
  }
  const config =
    preset === 'poster'
      ? { maxDim: 1280, targetBytes: 320 * 1024, qualities: [78, 68, 58, 48], fallbackDim: 960, fallbackQuality: 60 }
      : { maxDim: 1600, targetBytes: 380 * 1024, qualities: [76, 66, 56, 46], fallbackDim: 1280, fallbackQuality: 56 };
  try {
    const probe = sharp(file.buffer, { limitInputPixels: 25_000_000, failOn: 'warning' });
    const metadata = await probe.metadata();
    if (metadata.format !== allowedMimeFormats[file.mimetype] || (metadata.pages ?? 1) !== 1) {
      throw new Error('Unsupported format or animated image');
    }

    let best: { data: Buffer; info: sharp.OutputInfo } | null = null;
    for (const quality of config.qualities) {
      const result = await sharp(file.buffer, { limitInputPixels: 25_000_000, failOn: 'warning' })
        .rotate()
        .resize({
          width: config.maxDim,
          height: config.maxDim,
          fit: 'inside',
          withoutEnlargement: true,
        })
        .webp({ quality, effort: 4 })
        .toBuffer({ resolveWithObject: true });
      best = result;
      if (result.data.length > 0 && result.data.length <= config.targetBytes) {
        return {
          bytes: result.data,
          mime: 'image/webp',
          width: result.info.width ?? null,
          height: result.info.height ?? null,
          sizeBytes: result.data.length,
        };
      }
    }

    const fallback = await sharp(file.buffer, { limitInputPixels: 25_000_000, failOn: 'warning' })
      .rotate()
      .resize({
        width: config.fallbackDim,
        height: config.fallbackDim,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .webp({ quality: config.fallbackQuality, effort: 5 })
      .toBuffer({ resolveWithObject: true });

    const chosen = fallback.data.length <= (best?.data.length ?? Number.MAX_SAFE_INTEGER) ? fallback : best!;
    const hardCap = config.targetBytes * 2;
    if (!chosen.data.length || chosen.data.length > hardCap) {
      throw new Error('Image exceeds maximum compressed size');
    }
    return {
      bytes: chosen.data,
      mime: 'image/webp',
      width: chosen.info.width ?? null,
      height: chosen.info.height ?? null,
      sizeBytes: chosen.data.length,
    };
  } catch {
    throw new BadRequestException(
      `Choose a valid static image. The compressed image must fit within ${Math.round((config.targetBytes * 2) / 1024)} KiB.`,
    );
  }
}

const submissionSelect = {
  id: true,
  participantName: true,
  currentGrade: true,
  phoneNumber: true,
  answerText: true,
  status: true,
  submittedAt: true,
  images: {
    orderBy: { position: 'asc' },
    select: { id: true, position: true, width: true, height: true, sizeBytes: true },
  },
  reward: {
    select: { id: true, tier: true, achievementLabel: true, message: true, awardedAt: true },
  },
} satisfies Prisma.CustomCompetitionSubmissionSelect;

const adminSubmissionInclude = {
  competition: {
    select: { id: true, title: true, dateMode: true, startDate: true, endDate: true },
  },
  user: { select: { id: true, displayName: true, email: true } },
  reviewedBy: { select: { id: true, displayName: true, email: true } },
  images: {
    orderBy: { position: 'asc' },
    select: { id: true, position: true, width: true, height: true, sizeBytes: true },
  },
  reward: {
    select: {
      id: true,
      tier: true,
      achievementLabel: true,
      message: true,
      awardedAt: true,
      popupSeenAt: true,
      awardedBy: { select: { id: true, displayName: true, email: true } },
    },
  },
} satisfies Prisma.CustomCompetitionSubmissionInclude;

type LearnerSubmissionRow = Prisma.CustomCompetitionSubmissionGetPayload<{ select: typeof submissionSelect }>;
type AdminSubmissionRow = Prisma.CustomCompetitionSubmissionGetPayload<{ include: typeof adminSubmissionInclude }>;

function serializeSubmission(row: LearnerSubmissionRow | null) {
  if (!row) return null;
  return {
    id: row.id,
    participantName: row.participantName,
    currentGrade: row.currentGrade,
    phoneNumber: row.phoneNumber,
    answerText: row.answerText,
    status: row.status,
    submittedAt: row.submittedAt.toISOString(),
    images: row.images,
    reward: row.reward
      ? {
          id: row.reward.id,
          tier: row.reward.tier,
          achievementLabel: row.reward.achievementLabel,
          message: row.reward.message,
          awardedAt: row.reward.awardedAt.toISOString(),
        }
      : null,
  };
}

function serializeAdminSubmission(row: AdminSubmissionRow) {
  return {
    id: row.id,
    competitionId: row.competitionId,
    competition: row.competition,
    user: row.user,
    participantName: row.participantName,
    currentGrade: row.currentGrade,
    phoneNumber: row.phoneNumber,
    answerText: row.answerText,
    status: row.status,
    adminNote: row.adminNote,
    reviewedAt: row.reviewedAt ? row.reviewedAt.toISOString() : null,
    reviewedBy: row.reviewedBy,
    submittedAt: row.submittedAt.toISOString(),
    images: row.images,
    reward: row.reward
      ? {
          id: row.reward.id,
          tier: row.reward.tier,
          achievementLabel: row.reward.achievementLabel,
          message: row.reward.message,
          awardedAt: row.reward.awardedAt.toISOString(),
          popupSeenAt: row.reward.popupSeenAt ? row.reward.popupSeenAt.toISOString() : null,
          awardedBy: row.reward.awardedBy,
        }
      : null,
  };
}

const rewardTierLabels: Record<CustomCompetitionRewardTier, { en: string; my: string }> = {
  FIRST: { en: 'First Prize', my: 'ပထမဆု' },
  SECOND: { en: 'Second Prize', my: 'ဒုတိယဆု' },
  THIRD: { en: 'Third Prize', my: 'တတိယဆု' },
  SPECIAL: { en: 'Special Award', my: 'အထူးဆု' },
};

function assertSuperadmin(actor: Identity) {
  if (!actor.superadmin) {
    throw new ForbiddenException('Superadmin access required');
  }
}

@Injectable()
export class CustomCompetitions {
  constructor(
    @Inject(Database) private readonly db: Database,
    @Inject(LearningClock) private readonly clock: LearningClock,
  ) {}

  async listForLearner(userId: string) {
    const now = await this.clock.now(this.db);
    const rows = await this.db.customCompetition.findMany({
      where: { status: 'PUBLISHED' },
      include: {
        poster: { select: { sizeBytes: true } },
        submissions: {
          where: { userId },
          take: 1,
          select: submissionSelect,
        },
      },
    });

    const mapped = rows
      .map((row) => {
        const phase = competitionPhase(row.startsAt, row.endsAt, now);
        const mySubmission = serializeSubmission(row.submissions[0] ?? null);
        return {
          id: row.id,
          title: row.title,
          description: row.description,
          dateMode: row.dateMode,
          startDate: row.startDate,
          endDate: row.endDate,
          startsAt: row.startsAt.toISOString(),
          endsAt: row.endsAt.toISOString(),
          phase,
          hasPoster: row.poster !== null,
          version: row.version,
          mySubmission,
          _endsMs: row.endsAt.getTime(),
        };
      })
      .filter((item) => {
        if (item.phase !== 'ENDED') return true;
        return item.mySubmission !== null || now.getTime() - item._endsMs <= thirtyDaysMs;
      });

    const active = mapped
      .filter((item) => item.phase === 'ACTIVE')
      .sort((a, b) => a.endDate.localeCompare(b.endDate) || a.title.localeCompare(b.title));
    const upcoming = mapped
      .filter((item) => item.phase === 'UPCOMING')
      .sort((a, b) => a.startDate.localeCompare(b.startDate) || a.title.localeCompare(b.title));
    const ended = mapped
      .filter((item) => item.phase === 'ENDED')
      .sort((a, b) => b.endDate.localeCompare(a.endDate) || a.title.localeCompare(b.title));

    return {
      serverNow: now.toISOString(),
      items: [...active, ...upcoming, ...ended].map(({ _endsMs: _, ...rest }) => rest),
    };
  }

  async detailForLearner(userId: string, competitionId: string) {
    const now = await this.clock.now(this.db);
    const row = await this.db.customCompetition.findFirst({
      where: { id: competitionId, status: 'PUBLISHED' },
      include: {
        poster: { select: { sizeBytes: true } },
        submissions: {
          where: { userId },
          take: 1,
          select: submissionSelect,
        },
      },
    });
    if (!row) throw new NotFoundException('Competition not found');
    return {
      serverNow: now.toISOString(),
      id: row.id,
      title: row.title,
      description: row.description,
      dateMode: row.dateMode,
      startDate: row.startDate,
      endDate: row.endDate,
      startsAt: row.startsAt.toISOString(),
      endsAt: row.endsAt.toISOString(),
      phase: competitionPhase(row.startsAt, row.endsAt, now),
      hasPoster: row.poster !== null,
      version: row.version,
      mySubmission: serializeSubmission(row.submissions[0] ?? null),
    };
  }

  async learnerPoster(competitionId: string) {
    const poster = await this.db.customCompetitionPoster.findFirst({
      where: { competitionId, competition: { status: 'PUBLISHED' } },
      select: { bytes: true, mime: true },
    });
    if (!poster) throw new NotFoundException('Poster not found');
    return { bytes: Buffer.from(poster.bytes), mime: poster.mime };
  }

  async submit(
    userId: string,
    competitionId: string,
    input: CustomSubmissionInput,
    files: UploadedImage[] = [],
  ) {
    const answerText = input.answerText?.trim() || null;
    if (files.length > customSubmissionMaxImages) {
      throw new BadRequestException(`Upload up to ${customSubmissionMaxImages} images per submission`);
    }
    if (!answerText && files.length === 0) {
      throw new BadRequestException('Write an answer or upload at least one image');
    }

    // Compress images before starting the DB transaction so sharp never holds DB locks.
    const compressedImages = await Promise.all(
      files.map((file) => compressCompetitionImage(file, 'answer')),
    );

    const created = await this.db.serializable(async (tx) => {
      const competition = await tx.customCompetition.findFirst({
        where: { id: competitionId, status: 'PUBLISHED' },
        select: { id: true, startsAt: true, endsAt: true },
      });
      if (!competition) throw new NotFoundException('Competition not found');

      const now = await this.clock.now(tx);
      const phase = competitionPhase(competition.startsAt, competition.endsAt, now);
      if (phase === 'UPCOMING') {
        throw new ConflictException('Competition has not started yet');
      }
      if (phase === 'ENDED') {
        throw new GoneException('Competition has ended');
      }

      const existing = await tx.customCompetitionSubmission.findUnique({
        where: { competitionId_userId: { competitionId, userId } },
        select: { id: true },
      });
      if (existing) {
        throw new ConflictException('You have already submitted an answer sheet for this competition');
      }

      return tx.customCompetitionSubmission.create({
        data: {
          competitionId,
          userId,
          participantName: input.participantName,
          currentGrade: input.currentGrade,
          phoneNumber: input.phoneNumber,
          answerText,
          status: 'SUBMITTED',
          images: compressedImages.length
            ? {
                create: compressedImages.map((img, position) => ({
                  position,
                  mime: img.mime,
                  bytes: new Uint8Array(img.bytes),
                  width: img.width,
                  height: img.height,
                  sizeBytes: img.sizeBytes,
                })),
              }
            : undefined,
        },
        select: submissionSelect,
      });
    });

    return serializeSubmission(created)!;
  }

  async learnerSubmissionImage(userId: string, competitionId: string, imageId: string) {
    const image = await this.db.customCompetitionSubmissionImage.findFirst({
      where: {
        id: imageId,
        submission: { userId, competitionId },
      },
      select: { bytes: true, mime: true },
    });
    if (!image) throw new NotFoundException('Image not found');
    return { bytes: Buffer.from(image.bytes), mime: image.mime };
  }

  async learnerRewards(userId: string) {
    const rows = await this.db.customCompetitionReward.findMany({
      where: { userId },
      orderBy: [{ awardedAt: 'desc' }, { id: 'asc' }],
      include: {
        competition: {
          select: { id: true, title: true, startDate: true, endDate: true, dateMode: true },
        },
      },
    });
    const items = rows.map((row) => ({
      id: row.id,
      submissionId: row.submissionId,
      competitionId: row.competitionId,
      competitionTitle: row.competition.title,
      tier: row.tier,
      achievementLabel: row.achievementLabel,
      message: row.message,
      awardedAt: row.awardedAt.toISOString(),
      popupSeenAt: row.popupSeenAt ? row.popupSeenAt.toISOString() : null,
    }));
    return {
      items,
      unseen: items.filter((item) => item.popupSeenAt === null),
    };
  }

  async markRewardPopupSeen(userId: string, rewardId: string) {
    const existing = await this.db.customCompetitionReward.findFirst({
      where: { id: rewardId, userId },
      select: { id: true, popupSeenAt: true },
    });
    if (!existing) throw new NotFoundException('Reward not found');
    if (existing.popupSeenAt) {
      return { id: existing.id, popupSeenAt: existing.popupSeenAt.toISOString() };
    }
    const now = new Date();
    const updated = await this.db.customCompetitionReward.update({
      where: { id: existing.id },
      data: { popupSeenAt: now },
      select: { id: true, popupSeenAt: true },
    });
    return { id: updated.id, popupSeenAt: (updated.popupSeenAt ?? now).toISOString() };
  }

  async adminList(actor: Identity) {
    assertSuperadmin(actor);
    const now = await this.clock.now(this.db);
    const [rows, pendingCounts] = await Promise.all([
      this.db.customCompetition.findMany({
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        include: {
          poster: { select: { sizeBytes: true } },
          _count: { select: { submissions: true } },
        },
      }),
      this.db.customCompetitionSubmission.groupBy({
        by: ['competitionId'],
        where: { status: 'SUBMITTED' },
        _count: { _all: true },
      }),
    ]);
    const pendingMap = new Map(pendingCounts.map((entry) => [entry.competitionId, entry._count._all]));

    return {
      serverNow: now.toISOString(),
      items: rows.map((row) => ({
        id: row.id,
        title: row.title,
        description: row.description,
        dateMode: row.dateMode,
        startDate: row.startDate,
        endDate: row.endDate,
        startsAt: row.startsAt.toISOString(),
        endsAt: row.endsAt.toISOString(),
        status: row.status,
        phase: competitionPhase(row.startsAt, row.endsAt, now),
        version: row.version,
        hasPoster: row.poster !== null,
        posterSizeBytes: row.poster?.sizeBytes ?? null,
        submissionCount: row._count.submissions,
        pendingReviewCount: pendingMap.get(row.id) ?? 0,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      })),
    };
  }

  async adminCreate(actor: Identity, input: CustomCompetitionInput, posterFile?: UploadedImage) {
    assertSuperadmin(actor);
    const poster = posterFile ? await compressCompetitionImage(posterFile, 'poster') : null;
    const { startsAt, endsAt } = yangonRange(input.startDate, input.endDate);

    return this.db.serializable(async (tx) => {
      requireCode(await codesFor(tx, actor.id), p.competition);
      const created = await tx.customCompetition.create({
        data: {
          title: input.title,
          description: input.description,
          dateMode: input.dateMode as CustomCompetitionDateMode,
          startDate: input.startDate,
          endDate: input.endDate,
          startsAt,
          endsAt,
          status: input.status as CustomCompetitionStatus,
          createdById: actor.id,
          poster: poster
            ? {
                create: {
                  mime: poster.mime,
                  bytes: new Uint8Array(poster.bytes),
                  width: poster.width,
                  height: poster.height,
                  sizeBytes: poster.sizeBytes,
                },
              }
            : undefined,
        },
        include: {
          poster: { select: { sizeBytes: true } },
          _count: { select: { submissions: true } },
        },
      });
      await audit(tx, actor.id, 'CUSTOM_COMPETITION_CREATE', 'custom-competition', created.id, {
        title: created.title,
        dateMode: created.dateMode,
        startDate: created.startDate,
        endDate: created.endDate,
        status: created.status,
        hasPoster: poster !== null,
      });
      const now = await this.clock.now(tx);
      return {
        id: created.id,
        title: created.title,
        description: created.description,
        dateMode: created.dateMode,
        startDate: created.startDate,
        endDate: created.endDate,
        startsAt: created.startsAt.toISOString(),
        endsAt: created.endsAt.toISOString(),
        status: created.status,
        phase: competitionPhase(created.startsAt, created.endsAt, now),
        version: created.version,
        hasPoster: created.poster !== null,
        posterSizeBytes: created.poster?.sizeBytes ?? null,
        submissionCount: created._count.submissions,
        pendingReviewCount: 0,
        createdAt: created.createdAt.toISOString(),
        updatedAt: created.updatedAt.toISOString(),
      };
    });
  }

  async adminUpdate(actor: Identity, competitionId: string, input: CustomCompetitionInput, posterFile?: UploadedImage) {
    assertSuperadmin(actor);
    if (posterFile && input.removePoster) {
      throw new BadRequestException('Choose whether to replace or remove the poster image');
    }
    const poster = posterFile ? await compressCompetitionImage(posterFile, 'poster') : null;
    const { startsAt, endsAt } = yangonRange(input.startDate, input.endDate);

    return this.db.serializable(async (tx) => {
      requireCode(await codesFor(tx, actor.id), p.competition);
      const existing = await tx.customCompetition.findUnique({
        where: { id: competitionId },
        select: { id: true, version: true },
      });
      if (!existing) throw new NotFoundException('Competition not found');
      if (input.version !== undefined && existing.version !== input.version) {
        throw new ConflictException('Competition changed. Reload before editing.');
      }

      const updated = await tx.customCompetition.update({
        where: { id: competitionId },
        data: {
          title: input.title,
          description: input.description,
          dateMode: input.dateMode as CustomCompetitionDateMode,
          startDate: input.startDate,
          endDate: input.endDate,
          startsAt,
          endsAt,
          status: input.status as CustomCompetitionStatus,
          version: { increment: 1 },
        },
        include: { _count: { select: { submissions: true } } },
      });

      if (poster) {
        await tx.customCompetitionPoster.upsert({
          where: { competitionId },
          create: {
            competitionId,
            mime: poster.mime,
            bytes: new Uint8Array(poster.bytes),
            width: poster.width,
            height: poster.height,
            sizeBytes: poster.sizeBytes,
          },
          update: {
            mime: poster.mime,
            bytes: new Uint8Array(poster.bytes),
            width: poster.width,
            height: poster.height,
            sizeBytes: poster.sizeBytes,
          },
        });
      } else if (input.removePoster) {
        await tx.customCompetitionPoster.deleteMany({ where: { competitionId } });
      }

      const posterMeta = await tx.customCompetitionPoster.findUnique({
        where: { competitionId },
        select: { sizeBytes: true },
      });
      const pendingReviewCount = await tx.customCompetitionSubmission.count({
        where: { competitionId, status: 'SUBMITTED' },
      });

      await audit(tx, actor.id, 'CUSTOM_COMPETITION_UPDATE', 'custom-competition', competitionId, {
        title: updated.title,
        dateMode: updated.dateMode,
        startDate: updated.startDate,
        endDate: updated.endDate,
        status: updated.status,
        version: updated.version,
        hasPoster: posterMeta !== null,
      });

      const now = await this.clock.now(tx);
      return {
        id: updated.id,
        title: updated.title,
        description: updated.description,
        dateMode: updated.dateMode,
        startDate: updated.startDate,
        endDate: updated.endDate,
        startsAt: updated.startsAt.toISOString(),
        endsAt: updated.endsAt.toISOString(),
        status: updated.status,
        phase: competitionPhase(updated.startsAt, updated.endsAt, now),
        version: updated.version,
        hasPoster: posterMeta !== null,
        posterSizeBytes: posterMeta?.sizeBytes ?? null,
        submissionCount: updated._count.submissions,
        pendingReviewCount,
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
      };
    });
  }

  async adminDelete(actor: Identity, competitionId: string) {
    assertSuperadmin(actor);
    return this.db.serializable(async (tx) => {
      requireCode(await codesFor(tx, actor.id), p.competition);
      const existing = await tx.customCompetition.findUnique({
        where: { id: competitionId },
        select: { id: true, title: true, _count: { select: { submissions: true } } },
      });
      if (!existing) throw new NotFoundException('Competition not found');
      await tx.customCompetition.delete({ where: { id: competitionId } });
      await audit(tx, actor.id, 'CUSTOM_COMPETITION_DELETE', 'custom-competition', competitionId, {
        title: existing.title,
        deletedSubmissions: existing._count.submissions,
      });
      return { deleted: true, id: competitionId };
    });
  }

  async adminPoster(actor: Identity, competitionId: string) {
    assertSuperadmin(actor);
    const poster = await this.db.customCompetitionPoster.findUnique({
      where: { competitionId },
      select: { bytes: true, mime: true },
    });
    if (!poster) throw new NotFoundException('Poster not found');
    return { bytes: Buffer.from(poster.bytes), mime: poster.mime };
  }

  async adminSubmissions(actor: Identity, query: SubmissionListQuery) {
    assertSuperadmin(actor);
    const baseWhere: Prisma.CustomCompetitionSubmissionWhereInput = {
      ...(query.competitionId && { competitionId: query.competitionId }),
    };
    const term = query.q?.replace(/[\\%_]/g, '\\$&');
    const where: Prisma.CustomCompetitionSubmissionWhereInput = {
      ...baseWhere,
      ...(query.status && { status: query.status }),
      ...(query.rewarded === 'true' && { reward: { isNot: null } }),
      ...(query.rewarded === 'false' && { reward: { is: null } }),
      ...(query.rewardTier && { reward: { is: { tier: query.rewardTier } } }),
      ...(term && {
        OR: [
          { participantName: { contains: term, mode: 'insensitive' } },
          { currentGrade: { contains: term, mode: 'insensitive' } },
          { phoneNumber: { contains: term, mode: 'insensitive' } },
          { user: { displayName: { contains: term, mode: 'insensitive' } } },
          { user: { email: { contains: term, mode: 'insensitive' } } },
        ],
      }),
    };

    const [rows, total, totalAll, submittedCount, reviewedCount, rewardedCount] = await Promise.all([
      this.db.customCompetitionSubmission.findMany({
        where,
        orderBy: [{ submittedAt: 'desc' }, { id: 'asc' }],
        skip: query.offset,
        take: query.limit + 1,
        include: adminSubmissionInclude,
      }),
      this.db.customCompetitionSubmission.count({ where }),
      this.db.customCompetitionSubmission.count({ where: baseWhere }),
      this.db.customCompetitionSubmission.count({ where: { ...baseWhere, status: 'SUBMITTED' } }),
      this.db.customCompetitionSubmission.count({ where: { ...baseWhere, status: 'REVIEWED' } }),
      this.db.customCompetitionSubmission.count({ where: { ...baseWhere, reward: { isNot: null } } }),
    ]);

    const items = rows.slice(0, query.limit).map(serializeAdminSubmission);

    return {
      items,
      total,
      next: rows.length > query.limit ? query.offset + query.limit : null,
      counts: {
        total: totalAll,
        submitted: submittedCount,
        reviewed: reviewedCount,
        rewarded: rewardedCount,
      },
    };
  }

  async adminSubmissionImage(actor: Identity, submissionId: string, imageId: string) {
    assertSuperadmin(actor);
    const image = await this.db.customCompetitionSubmissionImage.findFirst({
      where: { id: imageId, submissionId },
      select: { bytes: true, mime: true },
    });
    if (!image) throw new NotFoundException('Image not found');
    return { bytes: Buffer.from(image.bytes), mime: image.mime };
  }

  async adminReviewSubmission(actor: Identity, submissionId: string, input: SubmissionReviewInput) {
    assertSuperadmin(actor);
    return this.db.serializable(async (tx) => {
      requireCode(await codesFor(tx, actor.id), p.competition);
      const existing = await tx.customCompetitionSubmission.findUnique({
        where: { id: submissionId },
        select: { id: true, competitionId: true },
      });
      if (!existing) throw new NotFoundException('Submission not found');

      const reviewed = input.status === 'REVIEWED';
      const updated = await tx.customCompetitionSubmission.update({
        where: { id: submissionId },
        data: {
          status: input.status,
          adminNote: input.adminNote === undefined ? undefined : input.adminNote?.trim() || null,
          reviewedAt: reviewed ? new Date() : null,
          reviewedById: reviewed ? actor.id : null,
        },
        include: adminSubmissionInclude,
      });

      await audit(tx, actor.id, 'CUSTOM_COMPETITION_SUBMISSION_REVIEW', 'custom-competition-submission', submissionId, {
        competitionId: existing.competitionId,
        status: updated.status,
      });

      return serializeAdminSubmission(updated);
    });
  }

  async adminGrantReward(actor: Identity, submissionId: string, input: GrantRewardInput) {
    assertSuperadmin(actor);
    const message = input.message?.trim() || null;
    return this.db.serializable(async (tx) => {
      requireCode(await codesFor(tx, actor.id), p.competition);
      const existing = await tx.customCompetitionSubmission.findUnique({
        where: { id: submissionId },
        select: {
          id: true,
          competitionId: true,
          userId: true,
          status: true,
          reviewedAt: true,
          competition: { select: { id: true, title: true } },
          reward: { select: { id: true } },
        },
      });
      if (!existing) throw new NotFoundException('Submission not found');

      const now = new Date();
      if (existing.reward) {
        await tx.customCompetitionReward.update({
          where: { id: existing.reward.id },
          data: {
            tier: input.tier as CustomCompetitionRewardTier,
            achievementLabel: input.achievementLabel,
            message,
            awardedById: actor.id,
          },
        });
        await audit(tx, actor.id, 'CUSTOM_COMPETITION_REWARD_UPDATE', 'custom-competition-reward', existing.reward.id, {
          submissionId,
          competitionId: existing.competitionId,
          tier: input.tier,
          achievementLabel: input.achievementLabel,
        });
      } else {
        const createdReward = await tx.customCompetitionReward.create({
          data: {
            submissionId,
            competitionId: existing.competitionId,
            userId: existing.userId,
            tier: input.tier as CustomCompetitionRewardTier,
            achievementLabel: input.achievementLabel,
            message,
            awardedById: actor.id,
            awardedAt: now,
            popupSeenAt: null,
          },
          select: { id: true },
        });
        if (existing.status !== 'REVIEWED') {
          await tx.customCompetitionSubmission.update({
            where: { id: submissionId },
            data: {
              status: 'REVIEWED',
              reviewedAt: existing.reviewedAt ?? now,
              reviewedById: actor.id,
            },
          });
        }
        const tierLabel = rewardTierLabels[input.tier as CustomCompetitionRewardTier];
        await createLearnerNotification(tx, {
          userId: existing.userId,
          category: 'UPDATES',
          kind: 'COMPETITION_REWARD',
          titleEn: `${tierLabel.en} — ${existing.competition.title}`,
          titleMy: `${tierLabel.my} — ${existing.competition.title}`,
          bodyEn: message ? `${input.achievementLabel}\n${message}` : input.achievementLabel,
          bodyMy: message ? `${input.achievementLabel}\n${message}` : input.achievementLabel,
          referenceId: existing.competitionId,
          metadata: {
            tier: input.tier,
            achievementLabel: input.achievementLabel,
            rewardId: createdReward.id,
          },
        });
        await audit(tx, actor.id, 'CUSTOM_COMPETITION_REWARD_GRANT', 'custom-competition-reward', createdReward.id, {
          submissionId,
          competitionId: existing.competitionId,
          tier: input.tier,
          achievementLabel: input.achievementLabel,
        });
      }

      const refreshed = await tx.customCompetitionSubmission.findUniqueOrThrow({
        where: { id: submissionId },
        include: adminSubmissionInclude,
      });
      return serializeAdminSubmission(refreshed);
    });
  }

  async adminRevokeReward(actor: Identity, submissionId: string) {
    assertSuperadmin(actor);
    return this.db.serializable(async (tx) => {
      requireCode(await codesFor(tx, actor.id), p.competition);
      const existing = await tx.customCompetitionSubmission.findUnique({
        where: { id: submissionId },
        select: {
          id: true,
          competitionId: true,
          reward: { select: { id: true, tier: true, achievementLabel: true } },
        },
      });
      if (!existing) throw new NotFoundException('Submission not found');
      if (existing.reward) {
        await tx.customCompetitionReward.delete({ where: { id: existing.reward.id } });
        await audit(tx, actor.id, 'CUSTOM_COMPETITION_REWARD_REVOKE', 'custom-competition-reward', existing.reward.id, {
          submissionId,
          competitionId: existing.competitionId,
          tier: existing.reward.tier,
          achievementLabel: existing.reward.achievementLabel,
        });
      }
      const refreshed = await tx.customCompetitionSubmission.findUniqueOrThrow({
        where: { id: submissionId },
        include: adminSubmissionInclude,
      });
      return serializeAdminSubmission(refreshed);
    });
  }
}
