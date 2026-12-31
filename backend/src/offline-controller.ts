import { gzipSync } from 'node:zlib';
import { Body, Controller, Get, Header, Headers, HttpException, Inject, Injectable, Param, Post, Query, Res,
  StreamableFile, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthGuard, CurrentUser, type Identity } from './auth';
import { BodyContract, read } from './contracts';
import { catalogQuery, changesQuery, chunkQuery, eventsInput, packId, syncQuery } from './offline-contracts';
import { OfflinePacks } from './offline-packs';
import { OfflineSync } from './offline-sync';
import { id } from './workflow-contracts';
import type { Response } from 'express';

@Injectable()
export class OfflineRateLimit {
  private minute = 0;
  private readonly counts = new Map<string, number>();

  check(owner: string, upload = false) {
    const minute = Math.floor(Date.now() / 60_000);
    if (minute !== this.minute) {
      this.counts.clear();
      this.minute = minute;
    }
    const key = (upload ? 'write:' : 'read:') + owner;
    const count = this.counts.get(key) ?? 0;
    if (count >= (upload ? 30 : 150) || (count === 0 && this.counts.size >= 4096)) {
      throw new HttpException({ code: 'SYNC_RATE_LIMITED', message: 'Retry offline synchronization shortly' }, 429);
    }
    this.counts.set(key, count + 1);
  }
}

@ApiTags('offline learning')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller('v1')
export class OfflineController {
  constructor(
    @Inject(OfflinePacks) private readonly packs: OfflinePacks,
    @Inject(OfflineSync) private readonly sync: OfflineSync,
    @Inject(OfflineRateLimit) private readonly rate: OfflineRateLimit,
  ) {}

  @Get('offline/packs')
  catalog(@CurrentUser() user: Identity, @Query() query: unknown,
    @Headers('x-reed-catalog-size') size?: string) {
    this.rate.check(user.id);
    const { after, q, difficulty } = read(catalogQuery, query);
    return this.packs.catalog(user.id, after, q, difficulty, size === '100' ? 100 : 20);
  }

  @Get('offline/packs/:id/manifest')
  manifest(@CurrentUser() user: Identity, @Param('id') pack: string) {
    this.rate.check(user.id);
    return this.packs.manifest(user.id, read(packId, pack));
  }

  @Get('offline/packs/:id/content')
  @Header('Vary', 'Accept-Encoding')
  async content(@CurrentUser() user: Identity, @Param('id') pack: string, @Query() query: unknown,
    @Headers('accept-encoding') encoding: string | undefined, @Res({ passthrough: true }) response: Response) {
    this.rate.check(user.id);
    const { version, revisions } = read(chunkQuery, query);
    const payload = await this.packs.content(user.id, read(packId, pack), version, revisions);
    const body = Buffer.from(JSON.stringify(payload));
    const gzip = (encoding ?? '').split(',').some((entry) => {
      const [name, ...params] = entry.trim().toLowerCase().split(';');
      return name === 'gzip' && !params.some((param) => /^\s*q\s*=\s*0(?:\.0+)?\s*$/.test(param));
    });
    if (gzip) response.setHeader('Content-Encoding', 'gzip');
    return new StreamableFile(gzip ? gzipSync(body) : body, { type: 'application/json' });
  }

  @Get('offline/packs/:id/assets/:assetId')
  @Header('Cache-Control', 'private, max-age=86400, immutable')
  async asset(@CurrentUser() user: Identity, @Param('id') pack: string, @Param('assetId') assetId: string) {
    this.rate.check(user.id);
    const image = await this.packs.asset(user.id, read(packId, pack), read(id, assetId));
    return new StreamableFile(image, { type: 'image/webp', disposition: 'inline' });
  }

  @Get('offline/changes')
  changes(@CurrentUser() user: Identity, @Query() query: unknown) {
    this.rate.check(user.id);
    const { packId, cursor } = read(changesQuery, query);
    return this.packs.changes(user.id, packId, cursor);
  }

  @Post('sync/events')
  @BodyContract(eventsInput)
  events(@CurrentUser() user: Identity, @Body() body: unknown) {
    this.rate.check(user.id, true);
    return this.sync.ingest(user.id, read(eventsInput, body).events);
  }

  @Get('sync/status')
  status(@CurrentUser() user: Identity) {
    this.rate.check(user.id);
    return this.sync.status(user.id);
  }

  @Get('progress/sync')
  progress(@CurrentUser() user: Identity, @Query() query: unknown) {
    this.rate.check(user.id);
    return this.sync.progressPage(user.id, read(syncQuery, query).cursor);
  }
}
