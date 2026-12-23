import 'reflect-metadata';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { NotesController, noteContent } from '../src/notes-controller';
import type { Database } from '../src/database';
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
});
