import { BadRequestException, Body, ConflictException, Controller, Delete, Get, Inject, NotFoundException, Param, Patch, Post, Put, UseGuards } from '@nestjs/common';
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
export const BUILT_IN_SUBJECT_KEYS = new Set(['my', 'phy', 'chem', 'eco', 'en', 'grammar']);
export const BUILT_IN_NOTE_SUBJECTS = new Set(['my', 'phy', 'chem', 'eco', 'en']);
const BUILT_IN_SECTIONS_STATUS = 'BUILTIN_SECTIONS';
const BUILT_IN_DEFAULT_SECTIONS: Record<string, Set<string>> = {
  my: new Set(['poetry', 'prose', 'play', 'figures']),
  phy: new Set(['definitions', 'formulas']),
  chem: new Set(['definitions']),
  eco: new Set(['definitions']),
  en: new Set(['dialogues', 'qa']),
};
const BUILT_IN_GROUP_REGEX = /^G1[012]\/(poetry|prose|play|figures|phy\/(definitions|formulas)|chem\/definitions|eco\/definitions|en\/(dialogues|qa))$/;
const VALID_GRADE_REGEX = /^G1[012]$/;
const SLUG_REGEX = /^[a-z][a-z0-9-]{1,31}$/;

const text = z.string().trim().min(1).max(4000).refine(v => !v.includes('\0'));
const optionalSubtitle = z.string().trim().max(160).refine(v => !v.includes('\0')).default('');
const slugSchema = z.string().trim().toLowerCase().regex(/^[a-z][a-z0-9-]{1,31}$/, 'Use 2-32 lowercase letters, numbers, or hyphens starting with a letter.');
const picture = z.strictObject({
  caption: text.pipe(z.string().max(240)),
  data: z.string().max(1400000),
});
export const noteContent = z.strictObject({
  title: text.pipe(z.string().max(200)),
  group: z.string().regex(BUILT_IN_GROUP_REGEX),
  items: z.array(z.strictObject({ q: text, a: text })).max(300).default([]),
  noteBlocks: z.array(noteBlockInput).max(200).default([]),
  pictures: z.array(picture).max(3).default([]),
}).refine(n => n.items.length + n.noteBlocks.length + n.pictures.length > 0, 'Add content first');

export function parseNoteGroup(group: string): {
  grade: string;
  subjectKey: string;
  sectionKey: string;
  isBuiltInSubject: boolean;
} | null {
  const parts = group.split('/');
  if (parts.length === 2) {
    const [grade, sectionKey] = parts;
    if (!grade || !sectionKey || !VALID_GRADE_REGEX.test(grade) || !SLUG_REGEX.test(sectionKey)) return null;
    if (BUILT_IN_SUBJECT_KEYS.has(sectionKey)) return null;
    return { grade, subjectKey: 'my', sectionKey, isBuiltInSubject: true };
  }
  if (parts.length === 3) {
    const [grade, subjectKey, sectionKey] = parts;
    if (!grade || !subjectKey || !sectionKey) return null;
    if (!VALID_GRADE_REGEX.test(grade) || !SLUG_REGEX.test(subjectKey) || !SLUG_REGEX.test(sectionKey)) return null;
    if (subjectKey === 'my' || subjectKey === 'grammar' || sectionKey === 'grammar') return null;
    return {
      grade,
      subjectKey,
      sectionKey,
      isBuiltInSubject: BUILT_IN_NOTE_SUBJECTS.has(subjectKey),
    };
  }
  return null;
}

export const saveNoteContent = z.strictObject({
  title: text.pipe(z.string().max(200)),
  group: z.string().refine(value => {
    if (BUILT_IN_GROUP_REGEX.test(value)) return true;
    return parseNoteGroup(value) !== null;
  }, 'Choose a valid grade, subject, and section.'),
  items: z.array(z.strictObject({ q: text, a: text })).max(300).default([]),
  noteBlocks: z.array(noteBlockInput).max(200).default([]),
  pictures: z.array(picture).max(6).default([]),
}).refine(n => n.items.length + n.noteBlocks.length + n.pictures.length > 0, 'Add content first');

export const customSectionInput = z.strictObject({
  key: slugSchema,
  labelEn: text.pipe(z.string().max(80)),
  labelMy: text.pipe(z.string().max(80)),
});
export type CustomNoteSection = z.infer<typeof customSectionInput>;

const sectionsListSchema = z.array(customSectionInput).min(1).max(12).refine(
  list => new Set(list.map(s => s.key)).size === list.length,
  'Section keys must be unique.',
);

export const createSubjectInput = z.strictObject({
  key: slugSchema.refine(k => !BUILT_IN_SUBJECT_KEYS.has(k), 'Reserved subject key.'),
  titleEn: text.pipe(z.string().max(80)),
  titleMy: text.pipe(z.string().max(80)),
  subtitleEn: optionalSubtitle,
  subtitleMy: optionalSubtitle,
  sections: sectionsListSchema,
  status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']).default('PUBLISHED'),
  sortOrder: z.number().int().min(0).max(9999).default(100),
});

export const updateSubjectInput = z.strictObject({
  version: z.number().int().positive(),
  titleEn: text.pipe(z.string().max(80)),
  titleMy: text.pipe(z.string().max(80)),
  subtitleEn: optionalSubtitle,
  subtitleMy: optionalSubtitle,
  sections: sectionsListSchema,
  status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']),
  sortOrder: z.number().int().min(0).max(9999),
});

export const updateBuiltInSectionsInput = z.strictObject({
  version: z.number().int().nonnegative(),
  sections: z.array(customSectionInput).max(12).refine(
    list => new Set(list.map(s => s.key)).size === list.length,
    'Section keys must be unique.',
  ),
});

const change = z.strictObject({
  id: z.string().regex(/^([a-f0-9]{64}|[a-f0-9-]{36})$/).optional(),
  version: z.number().int().nonnegative(),
  status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']),
  note: saveNoteContent,
});
type Content = z.infer<typeof saveNoteContent>;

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
const subjectPublicSelect = {
  key: true, titleEn: true, titleMy: true, subtitleEn: true, subtitleMy: true,
  sections: true, sortOrder: true, version: true,
} as const;
const subjectAdminSelect = {
  ...subjectPublicSelect, status: true, createdAt: true, updatedAt: true,
} as const;

function parseSections(raw: unknown): CustomNoteSection[] {
  const parsed = z.array(customSectionInput).safeParse(raw);
  return parsed.success ? parsed.data : [];
}

function customSubjectOfGroup(group: string): { subjectKey: string; sectionKey: string } | null {
  const parsed = parseNoteGroup(group);
  if (!parsed || parsed.isBuiltInSubject) return null;
  return { subjectKey: parsed.subjectKey, sectionKey: parsed.sectionKey };
}

@ApiTags('study notes')
@Controller('v1')
export class NotesController {
  private manifestCache: { value: { id: string; liveVersion: number | null }[]; expiresAt: number } | null = null;
  private subjectsCache: { value: { key: string; titleEn: string; titleMy: string; subtitleEn: string; subtitleMy: string; sections: CustomNoteSection[]; sortOrder: number; version: number }[]; expiresAt: number } | null = null;
  private builtinSectionsCache: { value: Record<string, CustomNoteSection[]>; expiresAt: number } | null = null;
  private readonly noteCache = new Map<string, { value: { version: number; topicId: string; topic: (Content & { id: string }) | null }; expiresAt: number }>();

  constructor(@Inject(Database) private readonly db: Database) {}

  @Get('notes/builtin-sections')
  async publishedBuiltInSections(): Promise<Record<string, CustomNoteSection[]>> {
    const now = Date.now();
    if (this.builtinSectionsCache && this.builtinSectionsCache.expiresAt > now) {
      return this.builtinSectionsCache.value;
    }
    const rows = await this.db.studyNoteSubject.findMany({
      where: { status: BUILT_IN_SECTIONS_STATUS, key: { in: [...BUILT_IN_NOTE_SUBJECTS] } },
      select: { key: true, sections: true },
    });
    const value: Record<string, CustomNoteSection[]> = {};
    for (const key of BUILT_IN_NOTE_SUBJECTS) value[key] = [];
    for (const row of rows) value[row.key] = parseSections(row.sections);
    this.builtinSectionsCache = { value, expiresAt: now + 60_000 };
    return value;
  }

  @Get('notes/subjects')
  async publishedSubjects() {
    const now = Date.now();
    if (this.subjectsCache && this.subjectsCache.expiresAt > now) return this.subjectsCache.value;
    const rows = await this.db.studyNoteSubject.findMany({
      where: { status: 'PUBLISHED' },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      select: subjectPublicSelect,
    });
    const value = rows.map(row => ({ ...row, sections: parseSections(row.sections) }));
    this.subjectsCache = { value, expiresAt: now + 60_000 };
    return value;
  }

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

  @Get('admin/notes/builtin-sections')
  @ApiBearerAuth()
  @UseGuards(AuthGuard, PermissionGuard)
  @Requires(p.noteRead)
  async listBuiltInSections(): Promise<Record<string, { version: number; sections: CustomNoteSection[] }>> {
    const rows = await this.db.studyNoteSubject.findMany({
      where: { status: BUILT_IN_SECTIONS_STATUS, key: { in: [...BUILT_IN_NOTE_SUBJECTS] } },
      select: { key: true, version: true, sections: true },
    });
    const map: Record<string, { version: number; sections: CustomNoteSection[] }> = {};
    for (const key of BUILT_IN_NOTE_SUBJECTS) {
      map[key] = { version: 0, sections: [] };
    }
    for (const row of rows) {
      map[row.key] = { version: row.version, sections: parseSections(row.sections) };
    }
    return map;
  }

  @Put('admin/notes/builtin-sections/:key')
  @ApiBearerAuth()
  @UseGuards(AuthGuard, PermissionGuard)
  @Requires(p.noteRead, p.noteManage)
  @BodyContract(updateBuiltInSectionsInput)
  async updateBuiltInSections(
    @CurrentUser() actor: Identity,
    @Param('key') rawKey: string,
    @Body() body: unknown,
  ) {
    const key = read(slugSchema, rawKey);
    if (!BUILT_IN_NOTE_SUBJECTS.has(key)) {
      throw new BadRequestException('Choose a valid built-in note subject.');
    }
    const input = read(updateBuiltInSectionsInput, body);
    const defaultSections = BUILT_IN_DEFAULT_SECTIONS[key] ?? new Set<string>();
    for (const section of input.sections) {
      if (section.key === 'grammar' || defaultSections.has(section.key)) {
        throw new BadRequestException(`Section key "${section.key}" is reserved.`);
      }
      if (key === 'my' && BUILT_IN_SUBJECT_KEYS.has(section.key)) {
        throw new BadRequestException(`Section key "${section.key}" is reserved.`);
      }
    }

    const existing = await this.db.studyNoteSubject.findUnique({
      where: { key },
      select: { key: true, status: true, version: true },
    });
    if (existing && existing.status !== BUILT_IN_SECTIONS_STATUS) {
      throw new ConflictException('Subject key conflicts with a custom subject.');
    }
    if ((existing?.version ?? 0) !== input.version) {
      throw new ConflictException('Reload sections before saving.');
    }

    const nextKeys = new Set(input.sections.map(s => s.key));
    const allNotes = await this.db.studyNote.findMany({ select: { group: true } });
    const removedUsed = allNotes.some(row => {
      const parsed = parseNoteGroup(row.group);
      if (!parsed || !parsed.isBuiltInSubject || parsed.subjectKey !== key) return false;
      if (defaultSections.has(parsed.sectionKey)) return false;
      return !nextKeys.has(parsed.sectionKey);
    });
    if (removedUsed) {
      throw new ConflictException('Move or archive notes in a section before removing it.');
    }

    return this.db.serializable(async tx => {
      const saved = input.version === 0
        ? await tx.studyNoteSubject.create({
          data: {
            key,
            titleEn: key,
            titleMy: key,
            subtitleEn: '',
            subtitleMy: '',
            sections: input.sections,
            status: BUILT_IN_SECTIONS_STATUS,
            sortOrder: 9999,
            version: 1,
          },
          select: { key: true, version: true, sections: true },
        })
        : await tx.studyNoteSubject.update({
          where: { key, version: input.version },
          data: {
            sections: input.sections,
            version: { increment: 1 },
          },
          select: { key: true, version: true, sections: true },
        }).catch(error => {
          if (error?.code === 'P2025') throw new ConflictException('Reload sections before saving.');
          throw error;
        });
      await audit(tx, actor.id, 'note.builtin_sections.update', 'StudyNoteSubject', key, {
        version: saved.version,
        sections: input.sections,
      });
      this.builtinSectionsCache = null;
      return { key: saved.key, version: saved.version, sections: parseSections(saved.sections) };
    });
  }

  @Get('admin/notes/subjects')
  @ApiBearerAuth()
  @UseGuards(AuthGuard, PermissionGuard)
  @Requires(p.noteRead)
  async listSubjects() {
    const [subjects, noteGroups] = await Promise.all([
      this.db.studyNoteSubject.findMany({
        where: { status: { not: BUILT_IN_SECTIONS_STATUS } },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
        select: subjectAdminSelect,
      }),
      this.db.studyNote.findMany({ select: { group: true } }),
    ]);
    const counts = new Map<string, number>();
    for (const row of noteGroups) {
      const custom = customSubjectOfGroup(row.group);
      if (custom) counts.set(custom.subjectKey, (counts.get(custom.subjectKey) ?? 0) + 1);
    }
    return subjects.map(subject => ({
      ...subject,
      sections: parseSections(subject.sections),
      topicCount: counts.get(subject.key) ?? 0,
    }));
  }

  @Post('admin/notes/subjects')
  @ApiBearerAuth()
  @UseGuards(AuthGuard, PermissionGuard)
  @Requires(p.noteRead, p.noteManage)
  @BodyContract(createSubjectInput)
  async createSubject(@CurrentUser() actor: Identity, @Body() body: unknown) {
    const input = read(createSubjectInput, body);
    return this.db.serializable(async tx => {
      const created = await tx.studyNoteSubject.create({
        data: {
          key: input.key,
          titleEn: input.titleEn,
          titleMy: input.titleMy,
          subtitleEn: input.subtitleEn,
          subtitleMy: input.subtitleMy,
          sections: input.sections,
          status: input.status,
          sortOrder: input.sortOrder,
          version: 1,
        },
        select: subjectAdminSelect,
      }).catch(error => {
        if (error?.code === 'P2002') {
          throw new ConflictException('A custom subject with this key already exists.');
        }
        throw error;
      });
      await audit(tx, actor.id, 'note.subject.create', 'StudyNoteSubject', created.key, {
        titleEn: input.titleEn,
        status: input.status,
        sections: input.sections,
      });
      this.subjectsCache = null;
      return { ...created, sections: parseSections(created.sections), topicCount: 0 };
    });
  }

  @Patch('admin/notes/subjects/:key')
  @ApiBearerAuth()
  @UseGuards(AuthGuard, PermissionGuard)
  @Requires(p.noteRead, p.noteManage)
  @BodyContract(updateSubjectInput)
  async updateSubject(@CurrentUser() actor: Identity, @Param('key') rawKey: string, @Body() body: unknown) {
    const key = read(slugSchema, rawKey);
    if (BUILT_IN_SUBJECT_KEYS.has(key)) throw new BadRequestException('Built-in subjects cannot be modified here.');
    const input = read(updateSubjectInput, body);
    const existing = await this.db.studyNoteSubject.findUnique({ where: { key }, select: subjectAdminSelect });
    if (!existing) throw new NotFoundException('Custom subject not found.');
    if (existing.version !== input.version) throw new ConflictException('Reload this subject before saving.');

    const nextSectionKeys = new Set(input.sections.map(s => s.key));
    const notesInSubject = await this.db.studyNote.findMany({
      where: { group: { contains: `/${key}/` } },
      select: { group: true },
    });
    const matchedNotes = notesInSubject.filter(row => {
      const parsed = customSubjectOfGroup(row.group);
      return parsed?.subjectKey === key;
    });
    const removedUsed = matchedNotes.some(row => {
      const parsed = customSubjectOfGroup(row.group);
      return parsed ? !nextSectionKeys.has(parsed.sectionKey) : false;
    });
    if (removedUsed) {
      throw new ConflictException('Move or archive notes in a section before removing it.');
    }

    return this.db.serializable(async tx => {
      const updated = await tx.studyNoteSubject.update({
        where: { key, version: input.version },
        data: {
          titleEn: input.titleEn,
          titleMy: input.titleMy,
          subtitleEn: input.subtitleEn,
          subtitleMy: input.subtitleMy,
          sections: input.sections,
          status: input.status,
          sortOrder: input.sortOrder,
          version: { increment: 1 },
        },
        select: subjectAdminSelect,
      }).catch(error => {
        if (error?.code === 'P2025') throw new ConflictException('Reload this subject before saving.');
        throw error;
      });
      await audit(tx, actor.id, 'note.subject.update', 'StudyNoteSubject', key, {
        version: updated.version,
        status: input.status,
        sections: input.sections,
      });
      this.subjectsCache = null;
      return { ...updated, sections: parseSections(updated.sections), topicCount: matchedNotes.length };
    });
  }

  @Delete('admin/notes/subjects/:key')
  @ApiBearerAuth()
  @UseGuards(AuthGuard, PermissionGuard)
  @Requires(p.noteRead, p.noteManage)
  async deleteSubject(@CurrentUser() actor: Identity, @Param('key') rawKey: string) {
    const key = read(slugSchema, rawKey);
    if (BUILT_IN_SUBJECT_KEYS.has(key)) throw new BadRequestException('Built-in subjects cannot be deleted.');
    const existing = await this.db.studyNoteSubject.findUnique({ where: { key }, select: { key: true } });
    if (!existing) throw new NotFoundException('Custom subject not found.');
    const notesInSubject = await this.db.studyNote.findMany({
      where: { group: { contains: `/${key}/` } },
      select: { group: true },
    });
    const noteCount = notesInSubject.filter(row => customSubjectOfGroup(row.group)?.subjectKey === key).length;
    if (noteCount > 0) {
      throw new ConflictException('Archive this subject or move its notes before deleting.');
    }
    return this.db.serializable(async tx => {
      await tx.studyNoteSubject.delete({ where: { key } });
      await audit(tx, actor.id, 'note.subject.delete', 'StudyNoteSubject', key, {});
      this.subjectsCache = null;
      return { deleted: true, key };
    });
  }

  @Get('admin/notes')
  @ApiBearerAuth()
  @UseGuards(AuthGuard, PermissionGuard)
  @Requires(p.noteRead)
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
  @Requires(p.noteRead)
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
  @Requires(p.noteRead, p.noteManage)
  @BodyContract(change)
  async save(@CurrentUser() actor: Identity, @Body() body: unknown) {
    const input = read(change, body);
    if (!BUILT_IN_GROUP_REGEX.test(input.note.group)) {
      const parsed = parseNoteGroup(input.note.group);
      if (!parsed) throw new BadRequestException('Choose a valid subject and section.');
      if (parsed.isBuiltInSubject) {
        const subject = await this.db.studyNoteSubject.findUnique({
          where: { key: parsed.subjectKey },
          select: { key: true, status: true, sections: true },
        });
        const validSection = subject?.status === BUILT_IN_SECTIONS_STATUS
          ? parseSections(subject.sections).some(s => s.key === parsed.sectionKey)
          : false;
        if (!validSection) {
          throw new BadRequestException('Choose a valid section for this subject.');
        }
      } else {
        const subject = await this.db.studyNoteSubject.findUnique({
          where: { key: parsed.subjectKey },
          select: { key: true, status: true, sections: true },
        });
        const validSection = subject && subject.status !== BUILT_IN_SECTIONS_STATUS
          ? parseSections(subject.sections).some(s => s.key === parsed.sectionKey)
          : false;
        if (!validSection) {
          throw new BadRequestException('Choose a valid custom subject and section.');
        }
      }
    }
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
