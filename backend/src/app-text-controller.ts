import { BadRequestException, Body, ConflictException, Controller, Get, Inject, NotFoundException, Param, ParseIntPipe, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { audit } from './audit';
import { AuthGuard, CurrentUser, type Identity, PermissionGuard, Requires } from './auth';
import { BodyContract, read } from './contracts';
import { Database } from './database';
import { permissions } from './permissions';
import defaults from './app-text.json';

const edit = z.strictObject({
  key: z.string().max(120), language: z.enum(['en', 'my']).optional(), text: z.string().max(2000),
});
const save = z.strictObject({
  version: z.number().int().nonnegative(), publish: z.boolean(), changes: z.array(edit).max(2000),
});
type Overrides = Record<string, Partial<Record<'en' | 'my', string>>>;
const tokens = (text: string) => (text.match(/%(?:[1-9]\d*\$[sd]|%|.?)/g) ?? []).sort().join('|');

export function applyEdits(previous: Overrides, changes: z.infer<typeof edit>[]) {
  const result = structuredClone(previous);
  for (const { key, language, text } of changes) {
    if (!Object.hasOwn(defaults, key)) throw new BadRequestException('Unknown app text key');
    const entry = defaults[key as keyof typeof defaults];
    if (language === undefined) {
      const original = entry.en;
      if (!text.trim() || /[\u0000-\u0009\u000b-\u001f]/.test(text) || tokens(text) !== tokens(original)) {
        throw new BadRequestException('Check text and placeholders for ' + key);
      }
      if (text === original) delete result[key];
      else result[key] = { en: text, my: text };
      continue;
    }
    const original = entry[language];
    if (!text.trim() || /[\u0000-\u0009\u000b-\u001f]/.test(text) || tokens(text) !== tokens(original)) {
      throw new BadRequestException('Check text and placeholders for ' + key + ' (' + language + ')');
    }
    const pair = result[key] ??= {};
    if (text === original) delete pair[language];
    else pair[language] = text;
    if (!Object.keys(pair).length) delete result[key];
  }
  return result;
}

const orderBy = { version: 'desc' } as const;
const metadata = { version: true, createdAt: true, published: true } as const;

@ApiTags('app text')
@Controller('v1')
export class AppTextController {
  private publishedCache: { version: number; overrides: unknown; expiresAt: number } | null = null;

  constructor(@Inject(Database) private readonly db: Database) {}

  // Login screens also need the published copy. Never expose drafts or actor information.
  @Get('app-text')
  async published(@Query('version') known?: string) {
    const now = Date.now();
    if (!this.publishedCache || this.publishedCache.expiresAt <= now) {
      const current = await this.db.appTextRevision.findFirst({ where: { published: true }, orderBy, select: { version: true } });
      const version = current?.version ?? 0;
      const overrides = version ? (await this.db.appTextRevision.findUniqueOrThrow({ where: { version } })).overrides : {};
      this.publishedCache = { version, overrides, expiresAt: now + 60_000 };
    }
    const { version, overrides } = this.publishedCache;
    if (known === String(version)) return { version };
    return { version, overrides };
  }

  @Get('admin/app-text')
  @ApiBearerAuth()
  @UseGuards(AuthGuard, PermissionGuard)
  @Requires(permissions.manageAdmin)
  workspace() {
    return this.db.serializable(async tx => {
      const history = await tx.appTextRevision.findMany({ orderBy, take: 30, select: metadata });
      const latest = await tx.appTextRevision.findFirst({ orderBy });
      const live = await tx.appTextRevision.findFirst({ where: { published: true }, orderBy });
      return { defaults, history, version: latest?.version ?? 0, overrides: latest?.overrides ?? {},
        liveVersion: live?.version ?? 0, live: live?.overrides ?? {} };
    });
  }

  @Get('admin/app-text/:version')
  @ApiBearerAuth()
  @UseGuards(AuthGuard, PermissionGuard)
  @Requires(permissions.manageAdmin)
  async revision(@Param('version', ParseIntPipe) version: number) {
    const row = await this.db.appTextRevision.findUnique({ where: { version } });
    if (!row) throw new NotFoundException();
    return row.overrides;
  }

  @Post('admin/app-text')
  @ApiBearerAuth()
  @UseGuards(AuthGuard, PermissionGuard)
  @Requires(permissions.manageAdmin)
  @BodyContract(save)
  async write(@CurrentUser() user: Identity, @Body() body: unknown) {
    const { version, publish, changes } = read(save, body);
    return this.db.serializable(async tx => {
      const latest = await tx.appTextRevision.findFirst({ orderBy });
      if ((latest?.version ?? 0) !== version) throw new ConflictException('App text changed. Reload before saving.');
      const overrides = applyEdits((latest?.overrides ?? {}) as Overrides, changes);
      const next = version + 1;
      await tx.appTextRevision.create({ data: { version: next, published: publish, overrides, actorId: user.id } });
      await audit(tx, user.id, publish ? 'app_text.publish' : 'app_text.draft', 'AppTextRevision', String(next), { edits: changes.length });
      this.publishedCache = null;
      return { version: next };
    }, true);
  }
}
