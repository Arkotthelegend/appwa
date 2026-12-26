import {
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Header,
  Inject,
  NotFoundException,
  Put,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { z } from 'zod';
import { audit } from './audit';
import { AuthGuard, CurrentUser, type Identity, PermissionGuard, Requires } from './auth';
import { BodyContract, read } from './contracts';
import { Database } from './database';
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

@ApiTags('app release')
@Controller('v1')
export class AppReleaseController {
  constructor(@Inject(Database) private readonly db: Database) {}

  @Get('app-release')
  @Header('Cache-Control', 'public, max-age=60')
  @Header('Access-Control-Allow-Origin', '*')
  async latest() {
    const row = await this.db.appRelease.findUnique({ where: { id: RELEASE_ID } });
    if (!row) return { published: false };
    return {
      published: true,
      versionCode: row.versionCode,
      versionName: row.versionName,
      minVersionCode: row.minVersionCode,
      apkUrl: row.apkUrl,
      sha256: row.sha256,
      notesEn: row.notesEn,
      notesMy: row.notesMy,
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  @Get('app-release/download')
  @Header('Cache-Control', 'no-store')
  async download(@Res() response: Response) {
    const row = await this.db.appRelease.findUnique({ where: { id: RELEASE_ID }, select: { apkUrl: true } });
    if (!row) throw new NotFoundException('No app release is published');
    response.redirect(302, row.apkUrl);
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
      return { cleared: true };
    }, true);
  }
}
