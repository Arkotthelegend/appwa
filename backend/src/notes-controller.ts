import { BadRequestException, Body, ConflictException, Controller, Get, Inject, NotFoundException, Param, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Prisma } from '@prisma/client';
import { createHash, randomUUID } from 'node:crypto';
import { z } from 'zod';
import { safeImage } from './assets';
import { audit } from './audit';
import { AuthGuard, CurrentUser, type Identity, PermissionGuard, Requires } from './auth';
import { BodyContract, read } from './contracts';
import { Database } from './database';
import { noteBlockInput } from './grammar-contracts';
import { permissions as p } from './permissions';
import bundled from './bundled-notes.json';

// Bundled IDs include slashes and Myanmar text. Use a stable URL-safe key and keep the Android ID intact.
const books = new Map(bundled.map(topic => [createHash('sha256').update(topic.id).digest('hex'), topic]));
const text = z.string().trim().min(1).max(4000).refine(v => !v.includes('\0'));
const picture = z.strictObject({
  caption: text.pipe(z.string().max(240)),
  data: z.string().max(1400000),
});
export const noteContent = z.strictObject({
  title: text.pipe(z.string().max(200)),
  group: z.string().regex(/^G1[012]\/(poetry|prose|play|figures|phy\/(definitions|formulas)|chem\/definitions|eco\/definitions|en\/(dialogues|qa))$/),
  items: z.array(z.strictObject({ q: text, a: text })).max(300).default([]),
  noteBlocks: z.array(noteBlockInput).max(200).default([]),
  pictures: z.array(picture).max(3).default([]),
}).refine(n => n.items.length + n.noteBlocks.length + n.pictures.length > 0, 'Add content first');
const change = z.strictObject({
  id: z.string().regex(/^([a-f0-9]{64}|[a-f0-9-]{36})$/).optional(),
  version: z.number().int().nonnegative(),
  status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']),
  note: noteContent,
});
type Content = z.infer<typeof noteContent>;

async function prepare(note: Content, old?: Content) {
  if (Buffer.byteLength(JSON.stringify({ ...note, pictures: [] })) > 256 * 1024) {
    throw new BadRequestException('Split this note into smaller topics.');
  }
  for (const picture of note.pictures) {
    if (old?.pictures.some(p => p.data === picture.data)) continue;
    const match = /^data:(image\/(?:jpeg|png|webp));base64,([a-zA-Z0-9+/]+=*)$/.exec(picture.data);
    if (!match) throw new BadRequestException('Use a PNG, JPEG or WebP image.');
    const buffer = Buffer.from(match[2]!, 'base64');
    const bytes = await safeImage({ buffer, mimetype: match[1]!, size: buffer.length });
    picture.data = 'data:image/webp;base64,' + bytes.toString('base64');
  }
  return note;
}

const summary = { id: true, title: true, group: true, status: true, version: true, liveVersion: true } as const;

@ApiTags('study notes')
@Controller('v1')
export class NotesController {
  private manifestCache: { value: { id: string; liveVersion: number | null }[]; expiresAt: number } | null = null;
  private readonly noteCache = new Map<string, { value: { version: number; topicId: string; topic: (Content & { id: string }) | null }; expiresAt: number }>();

  constructor(@Inject(Database) private readonly db: Database) {}

  @Get('notes')
  async manifest() {
    const now = Date.now();
    if (this.manifestCache && this.manifestCache.expiresAt > now) return this.manifestCache.value;
    const value = await this.db.studyNote.findMany({
      where: { liveVersion: { not: null } }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: { id: true, liveVersion: true },
    });
    this.manifestCache = { value, expiresAt: now + 60_000 };
    return value;
  }

  @Get('notes/:id')
  async published(@Param('id') id: string) {
    const now = Date.now();
    const cached = this.noteCache.get(id);
    if (cached && cached.expiresAt > now) return cached.value;
    const row = await this.db.studyNote.findUnique({ where: { id }, select: { live: true, liveVersion: true } });
    if (!row?.liveVersion) throw new NotFoundException();
    const topicId = books.get(id)?.id ?? id;
    const value = { version: row.liveVersion, topicId, topic: row.live ? { ...row.live as Content, id: topicId } : null };
    if (this.noteCache.size >= 256) {
      const oldest = this.noteCache.keys().next().value;
      if (oldest !== undefined) this.noteCache.delete(oldest);
    }
    this.noteCache.set(id, { value, expiresAt: now + 60_000 });
    return value;
  }

  @Get('admin/notes')
  @ApiBearerAuth()
  @UseGuards(AuthGuard, PermissionGuard)
  @Requires(p.questionRead)
  async list() {
    const rows = new Map((await this.db.studyNote.findMany({ select: summary, orderBy: { createdAt: 'asc' } }))
      .map(row => [row.id, row]));
    const base = Array.from(books, ([id, { title, group }]) => {
      const row = rows.get(id);
      rows.delete(id);
      return row ?? { id, title, group, status: 'PUBLISHED', version: 0, liveVersion: 0 };
    });
    return [...base, ...rows.values()];
  }

  @Get('admin/notes/:id')
  @ApiBearerAuth()
  @UseGuards(AuthGuard, PermissionGuard)
  @Requires(p.questionRead)
  async detail(@Param('id') id: string) {
    const row = await this.db.studyNote.findUnique({ where: { id }, select: { ...summary, working: true } });
    if (row) return row;
    const topic = books.get(id);
    if (!topic) throw new NotFoundException();
    const { id: _, ...content } = topic;
    return { id, version: 0, status: 'PUBLISHED', liveVersion: 0, title: topic.title, group: topic.group,
      working: noteContent.parse(content) };
  }

  @Post('admin/notes')
  @ApiBearerAuth()
  @UseGuards(AuthGuard, PermissionGuard)
  @Requires(p.questionRead, p.create, p.publish)
  @BodyContract(change)
  async save(@CurrentUser() actor: Identity, @Body() body: unknown) {
    const input = read(change, body);
    const id = input.id ?? randomUUID();
    const current = input.id ? await this.detail(id) : null;
    if ((current?.version ?? 0) !== input.version) throw new ConflictException('Reload this note before saving.');
    if (!current && input.status === 'ARCHIVED') throw new BadRequestException();
    const note = await prepare(input.note, current?.working as Content | undefined);
    const version = input.version + 1;
    const status = input.status;
    // A draft never displaces published content, including a previous archive marker.
    const publication = status === 'DRAFT' ? {} :
      { liveVersion: version, live: status === 'PUBLISHED' ? note : Prisma.DbNull };
    const data = { title: note.title, group: note.group, status, working: note, version, ...publication };
    return this.db.serializable(async tx => {
      const where = { id, version: input.version };
      const saved = input.version === 0
        ? await tx.studyNote.create({ data: { id, ...data }, select: { ...summary, working: true } })
        : await tx.studyNote.update({ where, data, select: { ...summary, working: true } }).catch(error => {
          if (error.code === 'P2025') throw new ConflictException('Reload this note before saving.');
          throw error;
        });
      await audit(tx, actor.id, 'note.' + status.toLowerCase(), 'StudyNote', id, { version, group: note.group });
      this.manifestCache = null;
      this.noteCache.delete(id);
      return saved;
    });
  }
}
