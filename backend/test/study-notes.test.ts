import 'reflect-metadata';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { NotesController, createSubjectInput, noteContent, saveNoteContent } from '../src/notes-controller';
import type { Database } from '../src/database';
import { permissions, rolePermissions } from '../src/permissions';
import bundled from '../src/bundled-notes.json';

describe('free study notes', () => {
  it('keeps every bundled topic editable and separate from Grammar', () => {
    expect(bundled).toHaveLength(198);
    for (const { id, ...topic } of bundled) {
      expect(id).toBeTruthy();
      expect(noteContent.parse(topic).title).toEqual(topic.title.trim());
    }
    for (const group of ['standard', 'past_exam', 'G10/en/grammar', 'G10/other']) {
      expect(noteContent.safeParse({ group, title: 'Test', items: [{ q: 'q', a: 'a' }] }).success).toBe(false);
    }
  });

  it('rejects stale versions and invalid images before writing', async () => {
    const api = new NotesController({ studyNote: { findMany: async () => [], findUnique: async () => null } } as unknown as Database);
    const [first] = await api.list();
    const { id, working } = await api.detail(first!.id);
    const actor = { id: 'test' };
    const edit = { id, version: 0, status: 'PUBLISHED', note: working };
    await expect(api.save(actor, { ...edit, version: 9 })).rejects.toThrow(ConflictException);
    const note = { ...working as object, pictures: [{ data: 'data:image/png;base64,AAAA', caption: 'Diagram' }] };
    await expect(api.save(actor, { ...edit, note })).rejects.toThrow(BadRequestException);
    await expect(api.published(id)).rejects.toThrow(NotFoundException);
  });

  it('validates custom note subjects, reserved keys, and duplicate sections', () => {
    const valid = createSubjectInput.safeParse({
      key: 'biology',
      titleEn: 'Biology',
      titleMy: 'ဇီဝဗေဒ',
      subtitleEn: 'G10-G12 Biology notes',
      subtitleMy: 'G10-G12 ဇီဝဗေဒ မှတ်စုများ',
      sections: [
        { key: 'definitions', labelEn: 'Definitions', labelMy: 'အဓိပ္ပာယ်များ' },
        { key: 'diagrams', labelEn: 'Diagrams', labelMy: 'ပုံများ' },
      ],
    });
    expect(valid.success).toBe(true);

    for (const reserved of ['my', 'phy', 'chem', 'eco', 'en', 'grammar']) {
      expect(createSubjectInput.safeParse({
        key: reserved,
        titleEn: 'Reserved',
        titleMy: 'Reserved',
        sections: [{ key: 'summary', labelEn: 'Summary', labelMy: 'အကျဉ်း' }],
      }).success).toBe(false);
    }

    expect(createSubjectInput.safeParse({
      key: 'biology',
      titleEn: 'Biology',
      titleMy: 'ဇီဝဗေဒ',
      sections: [
        { key: 'summary', labelEn: 'Summary', labelMy: 'အကျဉ်း' },
        { key: 'summary', labelEn: 'Summary 2', labelMy: 'အကျဉ်း ၂' },
      ],
    }).success).toBe(false);

    expect(saveNoteContent.safeParse({
      group: 'G10/biology/diagrams',
      title: 'Cell Structure',
      items: [{ q: 'Nucleus', a: 'Control center' }],
    }).success).toBe(true);
    expect(saveNoteContent.safeParse({
      group: 'G10/en/grammar',
      title: 'Invalid built-in override',
      items: [{ q: 'q', a: 'a' }],
    }).success).toBe(false);
  });

  it('supports custom subject CRUD, section guards, and saving notes into custom groups', async () => {
    const subjects = new Map<string, any>();
    const notes = new Map<string, any>();
    const auditLog = vi.fn();

    const db = {
      studyNoteSubject: {
        findMany: async () => [...subjects.values()],
        findUnique: async ({ where }: any) => subjects.get(where.key) ?? null,
        create: async ({ data }: any) => {
          if (subjects.has(data.key)) throw Object.assign(new Error('dup'), { code: 'P2002' });
          const row = { ...data, createdAt: new Date(), updatedAt: new Date() };
          subjects.set(data.key, row);
          return row;
        },
        update: async ({ where, data }: any) => {
          const cur = subjects.get(where.key);
          if (!cur || cur.version !== where.version) throw Object.assign(new Error('stale'), { code: 'P2025' });
          const next = { ...cur, ...data, version: cur.version + 1, updatedAt: new Date() };
          subjects.set(where.key, next);
          return next;
        },
        delete: async ({ where }: any) => {
          subjects.delete(where.key);
          return { key: where.key };
        },
      },
      studyNote: {
        findMany: async ({ where }: any) => {
          const all = [...notes.values()];
          if (where?.group?.contains) return all.filter(n => n.group.includes(where.group.contains));
          return all;
        },
        findUnique: async ({ where }: any) => notes.get(where.id) ?? null,
        create: async ({ data }: any) => {
          notes.set(data.id, data);
          return data;
        },
        update: async ({ where, data }: any) => {
          const cur = notes.get(where.id);
          if (!cur || cur.version !== where.version) throw Object.assign(new Error('stale'), { code: 'P2025' });
          const next = { ...cur, ...data };
          notes.set(where.id, next);
          return next;
        },
      },
      adminAuditLog: { create: auditLog },
      serializable: (fn: (tx: any) => Promise<any>) => fn(db),
    } as unknown as Database;

    const api = new NotesController(db);
    const actor = { id: 'notes-admin' };

    const created = await api.createSubject(actor, {
      key: 'biology',
      titleEn: 'Biology',
      titleMy: 'ဇီဝဗေဒ',
      sections: [
        { key: 'definitions', labelEn: 'Definitions', labelMy: 'အဓိပ္ပာယ်များ' },
        { key: 'diagrams', labelEn: 'Diagrams', labelMy: 'ပုံများ' },
      ],
      status: 'PUBLISHED',
      sortOrder: 10,
    });
    expect(created.key).toBe('biology');
    expect(created.topicCount).toBe(0);

    await expect(api.save(actor, {
      version: 0,
      status: 'PUBLISHED',
      note: { group: 'G10/unknown/diagrams', title: 'X', items: [{ q: 'a', a: 'b' }] },
    })).rejects.toThrow(BadRequestException);

    await expect(api.save(actor, {
      version: 0,
      status: 'PUBLISHED',
      note: { group: 'G10/biology/missing', title: 'X', items: [{ q: 'a', a: 'b' }] },
    })).rejects.toThrow(BadRequestException);

    const saved = await api.save(actor, {
      version: 0,
      status: 'PUBLISHED',
      note: { group: 'G10/biology/diagrams', title: 'Plant Cell', items: [{ q: 'Wall', a: 'Cellulose' }] },
    });
    expect(saved.group).toBe('G10/biology/diagrams');

    await expect(api.updateSubject(actor, 'biology', {
      version: 1,
      titleEn: 'Biology',
      titleMy: 'ဇီဝဗေဒ',
      sections: [{ key: 'definitions', labelEn: 'Definitions', labelMy: 'အဓိပ္ပာယ်များ' }],
      status: 'PUBLISHED',
      sortOrder: 10,
    })).rejects.toThrow(ConflictException);

    await expect(api.deleteSubject(actor, 'biology')).rejects.toThrow(ConflictException);

    expect(rolePermissions.NOTES_ADMIN).toContain(permissions.noteRead);
    expect(rolePermissions.NOTES_ADMIN).toContain(permissions.noteManage);
  });

  it('supports custom sections on built-in subjects without leaking them into custom subjects', async () => {
    const subjects = new Map<string, any>();
    const notes = new Map<string, any>();
    const auditLog = vi.fn();

    const db = {
      studyNoteSubject: {
        findMany: async ({ where }: any) => {
          const all = [...subjects.values()];
          if (where?.status === 'PUBLISHED') return all.filter(s => s.status === 'PUBLISHED');
          if (where?.status?.not) return all.filter(s => s.status !== where.status.not);
          if (where?.status) {
            return all.filter(s => s.status === where.status && (!where.key?.in || where.key.in.includes(s.key)));
          }
          return all;
        },
        findUnique: async ({ where }: any) => subjects.get(where.key) ?? null,
        create: async ({ data }: any) => {
          const row = { ...data, createdAt: new Date(), updatedAt: new Date() };
          subjects.set(data.key, row);
          return row;
        },
        update: async ({ where, data }: any) => {
          const cur = subjects.get(where.key);
          if (!cur || cur.version !== where.version) throw Object.assign(new Error('stale'), { code: 'P2025' });
          const next = {
            ...cur,
            ...data,
            version: typeof data.version === 'object' ? cur.version + data.version.increment : data.version,
            updatedAt: new Date(),
          };
          subjects.set(where.key, next);
          return next;
        },
      },
      studyNote: {
        findMany: async () => [...notes.values()],
        findUnique: async ({ where }: any) => notes.get(where.id) ?? null,
        create: async ({ data }: any) => {
          notes.set(data.id, data);
          return data;
        },
      },
      adminAuditLog: { create: auditLog },
      serializable: (fn: (tx: any) => Promise<any>) => fn(db),
    } as unknown as Database;

    const api = new NotesController(db);
    const actor = { id: 'notes-admin' };

    // Reject reserved section keys
    await expect(api.updateBuiltInSections(actor, 'en', {
      version: 0,
      sections: [{ key: 'grammar', labelEn: 'Grammar', labelMy: 'သဒ္ဒါ' }],
    })).rejects.toThrow(BadRequestException);
    await expect(api.updateBuiltInSections(actor, 'en', {
      version: 0,
      sections: [{ key: 'dialogues', labelEn: 'Dialogues', labelMy: 'စကားပြော' }],
    })).rejects.toThrow(BadRequestException);

    // Add custom sections for English and Myanmar
    const enSections = await api.updateBuiltInSections(actor, 'en', {
      version: 0,
      sections: [
        { key: 'poems', labelEn: 'Poems', labelMy: 'ကဗျာများ' },
        { key: 'essays', labelEn: 'Essays & Letters', labelMy: 'စာစီစာကုံးနှင့် စာ' },
      ],
    });
    expect(enSections.version).toBe(1);
    expect(enSections.sections).toHaveLength(2);

    const mySections = await api.updateBuiltInSections(actor, 'my', {
      version: 0,
      sections: [{ key: 'essays', labelEn: 'Essays', labelMy: 'စာစီစာကုံး' }],
    });
    expect(mySections.version).toBe(1);

    // Built-in extension rows must NOT leak into custom subjects lists
    expect(await api.publishedSubjects()).toEqual([]);
    expect(await api.listSubjects()).toEqual([]);
    const publicBuiltin = await api.publishedBuiltInSections();
    expect(publicBuiltin.en).toHaveLength(2);
    expect(publicBuiltin.my).toHaveLength(1);

    // Save notes into custom sections on built-in subjects
    const enNote = await api.save(actor, {
      version: 0,
      status: 'PUBLISHED',
      note: { group: 'G12/en/poems', title: 'Daffodils', noteBlocks: [{ type: 'paragraph', text: 'I wandered lonely as a cloud.' }] },
    });
    expect(enNote.group).toBe('G12/en/poems');

    const myNote = await api.save(actor, {
      version: 0,
      status: 'PUBLISHED',
      note: { group: 'G12/essays', title: 'Essay 1', noteBlocks: [{ type: 'paragraph', text: 'Sample essay' }] },
    });
    expect(myNote.group).toBe('G12/essays');

    // Reject removing a custom section that still holds notes
    await expect(api.updateBuiltInSections(actor, 'en', {
      version: 1,
      sections: [{ key: 'essays', labelEn: 'Essays & Letters', labelMy: 'စာစီစာကုံးနှင့် စာ' }],
    })).rejects.toThrow(ConflictException);
  });
});
