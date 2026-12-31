import { gzipSync } from 'node:zlib';
import {
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Header,
  Headers,
  Inject,
  NotFoundException,
  Put,
  Res,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { z } from 'zod';
import { audit } from './audit';
import { AuthGuard, CurrentUser, type Identity, PermissionGuard, Requires } from './auth';
import { BodyContract, read } from './contracts';
import { Database } from './database';
import { buildChapter1Bundle } from './learning-catalog';
import { permissions } from './permissions';

const RELEASE_ID = 'android-direct';

function isValidHttpsApkUrl(value: string): boolean {
  if (/[\u0000-\u001f\u007f]/.test(value)) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' && parsed.username === '' && parsed.password === '';
  } catch {
    return false;
  }
}

export const saveAppReleaseInput = z
  .strictObject({
    version: z.number().int().min(0).max(2_147_483_646),
    versionCode: z.number().int().min(1).max(2_147_483_647),
    minVersionCode: z.number().int().min(1).max(2_147_483_647),
    versionName: z.string().trim().min(1).max(40),
    apkUrl: z.string().trim().min(10).max(500).refine(isValidHttpsApkUrl, 'Use a valid HTTPS download URL without credentials'),
    sha256: z.string().trim().regex(/^[0-9a-fA-F]{64}$/, 'Enter a 64-character hexadecimal SHA-256 digest').transform((v) => v.toLowerCase()),
    notesEn: z.string().trim().max(1000).default(''),
    notesMy: z.string().trim().max(1000).default(''),
  })
  .refine((v) => v.minVersionCode <= v.versionCode, {
    path: ['minVersionCode'],
    message: 'Minimum version code cannot exceed version code',
  });

function requireSuperadmin(user: Identity) {
  if (!user.superadmin) {
    throw new ForbiddenException('Superadmin required');
  }
}

type ReleasePayload =
  | { published: false }
  | {
      published: true;
      versionCode: number;
      versionName: string;
      minVersionCode: number;
      apkUrl: string;
      sha256: string;
      notesEn: string;
      notesMy: string;
      updatedAt: string;
    };

@ApiTags('app release')
@Controller('v1')
export class AppReleaseController {
  private releaseCache: { value: ReleasePayload; expiresAt: number } | null = null;

  constructor(@Inject(Database) private readonly db: Database) {}

  private async readCachedRelease(): Promise<ReleasePayload> {
    const now = Date.now();
    if (this.releaseCache && this.releaseCache.expiresAt > now) return this.releaseCache.value;
    const row = await this.db.appRelease.findUnique({ where: { id: RELEASE_ID } });
    const value: ReleasePayload = row
      ? {
          published: true,
          versionCode: row.versionCode,
          versionName: row.versionName,
          minVersionCode: row.minVersionCode,
          apkUrl: row.apkUrl,
          sha256: row.sha256,
          notesEn: row.notesEn,
          notesMy: row.notesMy,
          updatedAt: row.updatedAt.toISOString(),
        }
      : { published: false };
    this.releaseCache = { value, expiresAt: now + 60_000 };
    return value;
  }

  @Get('app-release')
  @Header('Cache-Control', 'public, max-age=60')
  @Header('Access-Control-Allow-Origin', '*')
  async latest() {
    return this.readCachedRelease();
  }

  @Get('app-release/download')
  @Header('Cache-Control', 'no-store')
  async download(@Res() response: Response) {
    const cached = await this.readCachedRelease();
    if (!cached.published) throw new NotFoundException('No app release is published');
    response.redirect(302, cached.apkUrl);
  }

  @Get('admin/app-release/chapter1-bundle')
  @ApiBearerAuth()
  @UseGuards(AuthGuard, PermissionGuard)
  @Requires(permissions.manageAdmin)
  @Header('Vary', 'Accept-Encoding')
  @Header('Cache-Control', 'no-store')
  async exportChapter1Bundle(
    @CurrentUser() user: Identity,
    @Headers('accept-encoding') encoding: string | undefined,
    @Res({ passthrough: true }) response: Response,
  ) {
    requireSuperadmin(user);
    const payload = await buildChapter1Bundle(this.db);
    const body = Buffer.from(JSON.stringify(payload));
    const gzip = (encoding ?? '').split(',').some((entry) => {
      const [name, ...params] = entry.trim().toLowerCase().split(';');
      return name === 'gzip' && !params.some((param) => /^\s*q\s*=\s*0(?:\.0+)?\s*$/.test(param));
    });
    response.setHeader('Content-Disposition', 'attachment; filename="chapter1_bundle.json"');
    if (gzip) response.setHeader('Content-Encoding', 'gzip');
    return new StreamableFile(gzip ? gzipSync(body) : body, { type: 'application/json' });
  }

  @Get('admin/app-release')
  @ApiBearerAuth()
  @UseGuards(AuthGuard, PermissionGuard)
  @Requires(permissions.manageAdmin)
  async adminGet(@CurrentUser() user: Identity) {
    requireSuperadmin(user);
    const row = await this.db.appRelease.findUnique({ where: { id: RELEASE_ID } });
    return { release: row ?? null, version: row?.version ?? 0 };
  }

  @Put('admin/app-release')
  @ApiBearerAuth()
  @UseGuards(AuthGuard, PermissionGuard)
  @Requires(permissions.manageAdmin)
  @BodyContract(saveAppReleaseInput)
  async adminSave(@CurrentUser() user: Identity, @Body() body: unknown) {
    requireSuperadmin(user);
    const input = read(saveAppReleaseInput, body);
    return this.db.serializable(async (tx) => {
      const existing = await tx.appRelease.findUnique({ where: { id: RELEASE_ID } });
      if ((existing?.version ?? 0) !== input.version) {
        throw new ConflictException('App release changed. Reload before publishing.');
      }
      const nextVersion = input.version + 1;
      const saved = await tx.appRelease.upsert({
        where: { id: RELEASE_ID },
        create: {
          id: RELEASE_ID,
          versionCode: input.versionCode,
          versionName: input.versionName,
          minVersionCode: input.minVersionCode,
          apkUrl: input.apkUrl,
          sha256: input.sha256,
          notesEn: input.notesEn,
          notesMy: input.notesMy,
          version: nextVersion,
          updatedById: user.id,
        },
        update: {
          versionCode: input.versionCode,
          versionName: input.versionName,
          minVersionCode: input.minVersionCode,
          apkUrl: input.apkUrl,
          sha256: input.sha256,
          notesEn: input.notesEn,
          notesMy: input.notesMy,
          version: nextVersion,
          updatedById: user.id,
        },
      });
      await audit(tx, user.id, 'app_release.publish', 'AppRelease', RELEASE_ID, {
        versionCode: saved.versionCode,
        versionName: saved.versionName,
        minVersionCode: saved.minVersionCode,
        sha256: saved.sha256,
      });
      this.releaseCache = null;
      return { release: saved, version: saved.version };
    }, true);
  }

  @Delete('admin/app-release')
  @ApiBearerAuth()
  @UseGuards(AuthGuard, PermissionGuard)
  @Requires(permissions.manageAdmin)
  async adminClear(@CurrentUser() user: Identity) {
    requireSuperadmin(user);
    return this.db.serializable(async (tx) => {
      const existing = await tx.appRelease.findUnique({ where: { id: RELEASE_ID }, select: { id: true } });
      if (existing) {
        await tx.appRelease.delete({ where: { id: RELEASE_ID } });
      }
      await audit(tx, user.id, 'app_release.clear', 'AppRelease', RELEASE_ID, {});
      this.releaseCache = null;
      return { cleared: true };
    }, true);
  }
}
