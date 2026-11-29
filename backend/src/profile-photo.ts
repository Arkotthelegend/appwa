import {
  Body, CanActivate, ConflictException, Controller, Delete, ExecutionContext, Get, Headers, HttpCode, HttpException, Inject,
  Injectable, NotFoundException, Put, Res, StreamableFile, UploadedFile, UseGuards, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiProduces, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { z } from 'zod';
import { imageUploadLimits, safeImage, type UploadedImage } from './assets';
import { AuthGuard, CurrentUser, type Identity } from './auth';
import { BodyContract, read } from './contracts';
import { Database } from './database';

const rankingVisibility = z.strictObject({ shared: z.boolean() });
export const rankingPhotoVisibilityHeader = 'X-Reed-Photo-Shared';

@Injectable()
export class ProfilePhotoRateLimit implements CanActivate {
  private minute = 0;
  private readonly counts = new Map<string, number>();

  canActivate(context: ExecutionContext) {
    const { identity, method } = context.switchToHttp().getRequest<{ identity: Identity; method: string }>();
    if (method === 'GET' || method === 'HEAD') return true;
    const minute = Math.floor(Date.now() / 60_000);
    if (this.minute !== minute) {
      this.minute = minute;
      this.counts.clear();
    }
    const count = this.counts.get(identity.id) ?? 0;
    if (count >= 10 || (!count && this.counts.size >= 4096)) {
      throw new HttpException('Too many profile photo changes. Try again shortly.', 429);
    }
    this.counts.set(identity.id, count + 1);
    return true;
  }
}

@ApiTags('profile photo')
@ApiBearerAuth()
@UseGuards(AuthGuard, ProfilePhotoRateLimit)
@Controller('v1/me/profile-photo')
export class ProfilePhotoController {
  constructor(@Inject(Database) private readonly db: Database) {}

  @Get()
  @ApiProduces('image/webp')
  async read(@CurrentUser() user: Identity, @Res({ passthrough: true }) response: Response) {
    const image = await this.db.profilePhoto.findUnique({
      where: { userId: user.id }, select: { bytes: true, rankingThumbnail: true },
    });
    if (!image) throw new NotFoundException('Profile photo not found');
    return photoResponse(response, Buffer.from(image.bytes), image.rankingThumbnail !== null);
  }

  @Put()
  @UseInterceptors(FileInterceptor('photo', { limits: { fileSize: imageUploadLimits.fileSize, files: 1, fields: 0, parts: 2 } }))
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', required: ['photo'], properties: { photo: { type: 'string', format: 'binary' } } } })
  @ApiProduces('image/webp')
  async upload(@CurrentUser() user: Identity, @Res({ passthrough: true }) response: Response, @UploadedFile() file?: UploadedImage) {
    const image = await safeImage(file, { size: 256, maxBytes: 65536, square: true });
    const bytes = new Uint8Array(image);
    await this.db.profilePhoto.upsert({
      where: { userId: user.id }, create: { userId: user.id, bytes }, update: { bytes }, select: { userId: true },
    });
    return photoResponse(response, image, false);
  }

  @Put('ranking-visibility')
  @BodyContract(rankingVisibility)
  async setRankingVisibility(@CurrentUser() user: Identity, @Body() body: unknown, @Headers('if-match') version?: string) {
    const { shared } = read(rankingVisibility, body);
    const where = { userId: user.id };
    if (!shared) {
      await this.db.profilePhoto.updateMany({ where, data: { rankingThumbnail: null } });
      return { shared };
    }
    const image = await this.db.profilePhoto.findUnique({ where, select: { bytes: true } });
    if (!image) throw new NotFoundException('Profile photo not found');
    if (version !== photoVersion(image.bytes)) throw new ConflictException('Profile photo changed. Refresh and try again.');
    const thumbnail = await sharp(image.bytes).resize(80, 80).webp({ quality: 68 }).toBuffer();
    if (thumbnail.length > 8192) throw new ConflictException('Profile photo could not be resized for rankings');
    // Consent applies to the photo used to generate this thumbnail.
    const updated = await this.db.profilePhoto.updateMany({
      where: { ...where, bytes: image.bytes }, data: { rankingThumbnail: new Uint8Array(thumbnail) },
    });
    if (!updated.count) throw new ConflictException('Profile photo changed. Refresh and try again.');
    return { shared };
  }

  @Delete()
  @HttpCode(204)
  async remove(@CurrentUser() user: Identity) {
    await this.db.profilePhoto.deleteMany({ where: { userId: user.id } });
  }
}

function photoVersion(bytes: Uint8Array) {
  return '"' + createHash('sha256').update(bytes).digest('base64url') + '"';
}

function photoResponse(response: Response, bytes: Buffer, shared: boolean) {
  response.setHeader(rankingPhotoVisibilityHeader, String(shared));
  response.setHeader('ETag', photoVersion(bytes));
  return new StreamableFile(bytes, { type: 'image/webp', disposition: 'inline', length: bytes.length });
}
