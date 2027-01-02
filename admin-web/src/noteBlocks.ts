export type NotePicture = { data: string; caption: string };
export type WireNoteBlock = { type: string; text: string };

export type EditorTextBlock = { id: string; kind: 'text'; text: string };
export type EditorImageBlock = { id: string; kind: 'image'; data: string; caption: string };
export type EditorBlock = EditorTextBlock | EditorImageBlock;

export const inlineImageMarkerPattern = /^\s*\[image:(\d+)\]\s*$/i;

let blockCounter = 0;

export function makeBlockId(): string {
  blockCounter += 1;
  return `blk-${blockCounter}-${Math.random().toString(36).slice(2, 7)}`;
}

export function parseInlineImageMarker(text: string, pictureCount: number): number | null {
  const match = inlineImageMarkerPattern.exec(text);
  if (!match) return null;
  const idx = Number.parseInt(match[1]!, 10) - 1;
  if (!Number.isInteger(idx) || idx < 0 || idx >= pictureCount) return null;
  return idx;
}

/**
 * Convert the wire format (`noteBlocks` with optional `[image:N]` markers + `pictures`)
 * into a unified visual sequence of `text` and `image` blocks.
 */
export function deserializeToEditorBlocks(
  noteBlocks: WireNoteBlock[],
  pictures: NotePicture[],
): EditorBlock[] {
  const referenced = new Set<number>();
  for (const block of noteBlocks) {
    const idx = parseInlineImageMarker(block.text, pictures.length);
    if (idx !== null) referenced.add(idx);
  }

  const result: EditorBlock[] = [];
  const emitted = new Set<number>();

  // Unreferenced pictures belong at the top of the note, in original order.
  for (let i = 0; i < pictures.length; i++) {
    if (!referenced.has(i)) {
      result.push({ id: makeBlockId(), kind: 'image', data: pictures[i]!.data, caption: pictures[i]!.caption });
      emitted.add(i);
    }
  }

  let textLines: string[] = [];
  const flushText = () => {
    const hasContent = textLines.some((line) => line.trim().length > 0);
    if (hasContent) {
      result.push({ id: makeBlockId(), kind: 'text', text: textLines.join('\n') });
    }
    textLines = [];
  };

  for (const block of noteBlocks) {
    const idx = parseInlineImageMarker(block.text, pictures.length);
    if (idx !== null) {
      if (!emitted.has(idx)) {
        flushText();
        const pic = pictures[idx]!;
        result.push({ id: makeBlockId(), kind: 'image', data: pic.data, caption: pic.caption });
        emitted.add(idx);
      }
      continue;
    }
    textLines.push(block.text);
  }
  flushText();

  return result;
}

/**
 * Convert the visual editor blocks back into the backwards-compatible wire format:
 * - Images before the first non-empty text line are stored without `[image:N]` markers
 *   so they render at the top of the note on all app versions (and save line budget).
 * - Images after any non-empty text line emit a standalone `[image:N]` marker line.
 */
export function serializeEditorBlocks(
  blocks: EditorBlock[],
): { noteBlocks: WireNoteBlock[]; pictures: NotePicture[] } {
  const pictures: NotePicture[] = [];
  const noteBlocks: WireNoteBlock[] = [];
  let seenNonEmptyText = false;

  for (const block of blocks) {
    if (block.kind === 'text') {
      const lines = block.text.split('\n');
      for (const line of lines) {
        if (line.trim().length > 0) {
          noteBlocks.push({ type: 'paragraph', text: line });
          seenNonEmptyText = true;
        }
      }
    } else {
      const picIndex = pictures.length;
      pictures.push({ data: block.data, caption: block.caption });
      if (seenNonEmptyText) {
        noteBlocks.push({ type: 'paragraph', text: `[image:${picIndex + 1}]` });
      }
    }
  }

  return { noteBlocks, pictures };
}

/**
 * Split a text block at `cursorPos` and insert a new image block in between.
 */
export function splitTextBlockAtCursor(
  blocks: EditorBlock[],
  blockIndex: number,
  cursorPos: number,
  insertedImage: NotePicture,
): { blocks: EditorBlock[]; insertedBlockId: string } {
  const target = blocks[blockIndex];
  const insertedBlockId = makeBlockId();
  const imageBlock: EditorImageBlock = {
    id: insertedBlockId,
    kind: 'image',
    data: insertedImage.data,
    caption: insertedImage.caption,
  };

  if (!target || target.kind !== 'text') {
    const next = blocks.slice();
    next.splice(Math.max(0, Math.min(blockIndex + 1, next.length)), 0, imageBlock);
    return { blocks: next, insertedBlockId };
  }

  const clamped = Math.max(0, Math.min(cursorPos, target.text.length));
  const before = target.text.slice(0, clamped).replace(/\n+$/, '');
  const after = target.text.slice(clamped).replace(/^\n+/, '');

  const replacement: EditorBlock[] = [];
  if (before.trim().length > 0) {
    replacement.push({ ...target, text: before });
  }
  replacement.push(imageBlock);
  if (after.trim().length > 0) {
    replacement.push({ id: makeBlockId(), kind: 'text', text: after });
  }

  const next = blocks.slice();
  next.splice(blockIndex, 1, ...replacement);
  return { blocks: next, insertedBlockId };
}

/**
 * Move an editor block from `fromIndex` to `toIndex` without mutating input.
 */
export function moveEditorBlock(
  blocks: EditorBlock[],
  fromIndex: number,
  toIndex: number,
): EditorBlock[] {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= blocks.length ||
    toIndex >= blocks.length
  ) {
    return blocks;
  }
  const next = blocks.slice();
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved!);
  return next;
}

/**
 * Remove a block. When removing an image block between two text blocks,
 * merge the adjacent text blocks so prose stays continuous.
 */
export function removeEditorBlock(blocks: EditorBlock[], index: number): EditorBlock[] {
  if (index < 0 || index >= blocks.length) return blocks;
  const target = blocks[index]!;
  const prev = blocks[index - 1];
  const nextBlock = blocks[index + 1];

  const result = blocks.slice();
  if (target.kind === 'image' && prev?.kind === 'text' && nextBlock?.kind === 'text') {
    const mergedText =
      prev.text.length > 0 && nextBlock.text.length > 0
        ? `${prev.text}\n${nextBlock.text}`
        : `${prev.text}${nextBlock.text}`;
    result.splice(index - 1, 3, { ...prev, text: mergedText });
    return result;
  }

  result.splice(index, 1);
  return result;
}
