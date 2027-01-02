import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type DragEvent,
} from 'react';
import {
  ArrowDown,
  ArrowUp,
  FileText,
  GripVertical,
  ImagePlus,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { Button } from './components/ui/button';
import { NoteRichText, hasMathSyntax } from './NotesPreview';
import {
  deserializeToEditorBlocks,
  makeBlockId,
  moveEditorBlock,
  removeEditorBlock,
  serializeEditorBlocks,
  splitTextBlockAtCursor,
  type EditorBlock,
  type NotePicture,
  type WireNoteBlock,
} from './noteBlocks';

type PendingImageTarget =
  | { kind: 'insert-at'; index: number }
  | { kind: 'split'; blockIndex: number; cursorPos: number }
  | { kind: 'replace'; blockId: string };

type DropPosition = { index: number; side: 'before' | 'after' };

type InvalidProp = { kind: 'reading' } | { kind: 'picture'; index: number } | null;

export default function NoteBlockEditor({
  resetKey,
  noteBlocks,
  pictures,
  isDialogue,
  canWrite,
  lang,
  maxImages,
  maxImageBytes,
  maxReadingLines,
  invalidTarget,
  onChange,
  onError,
}: {
  resetKey: string;
  noteBlocks: WireNoteBlock[];
  pictures: NotePicture[];
  isDialogue: boolean;
  canWrite: boolean;
  lang: 'en' | 'my';
  maxImages: number;
  maxImageBytes: number;
  maxReadingLines: number;
  invalidTarget: InvalidProp;
  onChange: (noteBlocks: WireNoteBlock[], pictures: NotePicture[]) => void;
  onError: (message: string) => void;
}) {
  const t = (en: string, my: string) => (lang === 'en' ? en : my);
  const numberFmt = new Intl.NumberFormat(lang === 'my' ? 'my-MM' : 'en-US');

  const initialBlocks = useMemo(() => {
    const hydrated = deserializeToEditorBlocks(noteBlocks, pictures);
    if (hydrated.length === 0 && isDialogue) {
      return [{ id: makeBlockId(), kind: 'text' as const, text: '' }];
    }
    return hydrated;
    // Only re-hydrate when resetKey changes (topic switch, discard, or new note).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey]);

  const [blocks, setBlocks] = useState<EditorBlock[]>(initialBlocks);
  const [uploading, setUploading] = useState(false);
  const [draggingBlockId, setDraggingBlockId] = useState<string | null>(null);
  const [dropIndicator, setDropIndicator] = useState<DropPosition | null>(null);
  const [fileDragBlockId, setFileDragBlockId] = useState<string | null>(null);
  const [fileDragBottom, setFileDragBottom] = useState(false);
  const [focusBlockId, setFocusBlockId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const pendingImageRef = useRef<PendingImageTarget>({ kind: 'insert-at', index: 0 });
  const textRefs = useRef(new Map<string, HTMLTextAreaElement>());
  const captionRefs = useRef(new Map<string, HTMLInputElement>());
  const lastSelectionRef = useRef(new Map<string, number>());

  // Re-sync local block stream when topic changes / discard / new note.
  const prevResetKeyRef = useRef(resetKey);
  useEffect(() => {
    if (prevResetKeyRef.current !== resetKey) {
      prevResetKeyRef.current = resetKey;
      setBlocks(initialBlocks);
      setFocusBlockId(null);
      setDraggingBlockId(null);
      setDropIndicator(null);
    }
  }, [resetKey, initialBlocks]);

  // If user switches an empty note to dialogue mode, ensure a text block is ready.
  useEffect(() => {
    if (isDialogue && blocks.length === 0) {
      setBlocks([{ id: makeBlockId(), kind: 'text', text: '' }]);
    }
  }, [isDialogue, blocks.length]);

  // Auto-focus newly inserted text or image block.
  useEffect(() => {
    if (!focusBlockId) return;
    const textEl = textRefs.current.get(focusBlockId);
    if (textEl) {
      textEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      textEl.focus();
      setFocusBlockId(null);
      return;
    }
    const captionEl = captionRefs.current.get(focusBlockId);
    if (captionEl) {
      captionEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      captionEl.focus();
      setFocusBlockId(null);
    }
  }, [focusBlockId, blocks]);

  // Compute image block numbering & inline/top classification matching serialization.
  const blockMeta = useMemo(() => {
    let seenNonEmptyText = false;
    let imgIdx = 0;
    const byId = new Map<string, { pictureIndex: number; placedInline: boolean }>();
    for (const block of blocks) {
      if (block.kind === 'text') {
        if (block.text.trim().length > 0) seenNonEmptyText = true;
      } else {
        byId.set(block.id, { pictureIndex: imgIdx, placedInline: seenNonEmptyText });
        imgIdx += 1;
      }
    }
    return { byId, imageCount: imgIdx };
  }, [blocks]);

  const nonEmptyLineCount = useMemo(() => {
    let count = 0;
    for (const block of blocks) {
      if (block.kind === 'text') {
        for (const line of block.text.split('\n')) {
          if (line.trim().length > 0) count += 1;
        }
      }
    }
    return count;
  }, [blocks]);

  const readingTooLong =
    nonEmptyLineCount > maxReadingLines ||
    blocks.some((b) => b.kind === 'text' && b.text.split('\n').some((l) => l.length > 4000));

  // Scroll to invalid field when parent validation triggers.
  useEffect(() => {
    if (!invalidTarget) return;
    if (invalidTarget.kind === 'reading') {
      const firstText = blocks.find((b) => b.kind === 'text');
      const el = firstText ? textRefs.current.get(firstText.id) : undefined;
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.focus();
      }
    } else if (invalidTarget.kind === 'picture') {
      const targetBlock = blocks.find(
        (b) => b.kind === 'image' && blockMeta.byId.get(b.id)?.pictureIndex === invalidTarget.index,
      );
      const el = targetBlock ? captionRefs.current.get(targetBlock.id) : undefined;
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.focus();
      }
    }
  }, [invalidTarget, blocks, blockMeta]);

  function commit(nextBlocks: EditorBlock[]) {
    setBlocks(nextBlocks);
    const { noteBlocks: nextWire, pictures: nextPics } = serializeEditorBlocks(nextBlocks);
    onChange(nextWire, nextPics);
  }

  function insertTextBlockAt(index: number) {
    if (!canWrite) return;
    const id = makeBlockId();
    const next = blocks.slice();
    next.splice(Math.max(0, Math.min(index, next.length)), 0, { id, kind: 'text', text: '' });
    commit(next);
    setFocusBlockId(id);
  }

  function openImagePicker(target: PendingImageTarget) {
    if (!canWrite || uploading) return;
    if (target.kind !== 'replace' && blockMeta.imageCount >= maxImages) {
      onError(t(`Up to ${maxImages} images per topic.`, `အခန်းတစ်ခုလျှင် ပုံ ${numberFmt.format(maxImages)} ပုံအထိသာ ထည့်နိုင်ပါသည်။`));
      return;
    }
    pendingImageRef.current = target;
    fileInputRef.current?.click();
  }

  function readImageFile(file: File, target: PendingImageTarget) {
    if (!canWrite) return;
    if (target.kind !== 'replace' && blockMeta.imageCount >= maxImages) {
      onError(t(`Up to ${maxImages} images per topic.`, `အခန်းတစ်ခုလျှင် ပုံ ${numberFmt.format(maxImages)} ပုံအထိသာ ထည့်နိုင်ပါသည်။`));
      return;
    }
    if (file.size > maxImageBytes || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      onError(t('Choose a PNG, JPEG or WebP image up to 1 MiB.', '၁ MiB အထိ PNG၊ JPEG သို့မဟုတ် WebP ပုံကို ရွေးပါ။'));
      return;
    }
    const reader = new FileReader();
    setUploading(true);
    onError('');
    reader.onload = () => {
      const dataUrl = String(reader.result);
      if (target.kind === 'replace') {
        const next = blocks.map((b) =>
          b.id === target.blockId && b.kind === 'image' ? { ...b, data: dataUrl } : b,
        );
        commit(next);
        return;
      }
      if (target.kind === 'split') {
        const { blocks: next, insertedBlockId } = splitTextBlockAtCursor(
          blocks,
          target.blockIndex,
          target.cursorPos,
          { data: dataUrl, caption: '' },
        );
        commit(next);
        setFocusBlockId(insertedBlockId);
        return;
      }
      const id = makeBlockId();
      const next = blocks.slice();
      next.splice(Math.max(0, Math.min(target.index, next.length)), 0, {
        id,
        kind: 'image',
        data: dataUrl,
        caption: '',
      });
      commit(next);
      setFocusBlockId(id);
    };
    reader.onerror = () => onError(t('Cannot read the image file.', 'ပုံဖိုင်ကို ဖတ်မရပါ။'));
    reader.onloadend = () => setUploading(false);
    reader.readAsDataURL(file);
  }

  function handleTextPaste(e: ClipboardEvent<HTMLTextAreaElement>, blockIndex: number, blockId: string) {
    if (!canWrite) return;
    const files = e.clipboardData?.files;
    if (!files || files.length === 0) return;
    const imageFile = Array.from(files).find((f) => f.type.startsWith('image/'));
    if (!imageFile) return;
    e.preventDefault();
    const cursorPos = e.currentTarget.selectionStart ?? lastSelectionRef.current.get(blockId) ?? 0;
    readImageFile(imageFile, { kind: 'split', blockIndex, cursorPos });
  }

  function handleTextFileDrop(e: DragEvent<HTMLDivElement>, blockIndex: number, blockId: string) {
    if (draggingBlockId) return; // Block reorder drag, not external file drop.
    const file = e.dataTransfer.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    e.preventDefault();
    e.stopPropagation();
    setFileDragBlockId(null);
    if (!canWrite || uploading) return;
    const el = textRefs.current.get(blockId);
    const cursorPos = lastSelectionRef.current.get(blockId) ?? el?.value.length ?? 0;
    readImageFile(file, { kind: 'split', blockIndex, cursorPos });
  }

  function handleBottomFileDrop(e: DragEvent<HTMLDivElement>) {
    if (draggingBlockId) return;
    e.preventDefault();
    setFileDragBottom(false);
    if (!canWrite || uploading) return;
    const file = e.dataTransfer.files?.[0];
    if (file) readImageFile(file, { kind: 'insert-at', index: blocks.length });
  }

  function handleBlockDragStart(e: DragEvent<HTMLDivElement>, blockId: string) {
    if (!canWrite) {
      e.preventDefault();
      return;
    }
    setDraggingBlockId(blockId);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', blockId);
  }

  function handleBlockDragOver(e: DragEvent<HTMLDivElement>, targetIndex: number, blockId: string) {
    if (!draggingBlockId) {
      // Allow external image file drops on text blocks.
      if (e.dataTransfer.types.includes('Files')) {
        e.preventDefault();
        if (blocks[targetIndex]?.kind === 'text') setFileDragBlockId(blockId);
      }
      return;
    }
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    const rect = e.currentTarget.getBoundingClientRect();
    const side: 'before' | 'after' = e.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
    setDropIndicator({ index: targetIndex, side });
  }

  function handleBlockDrop(e: DragEvent<HTMLDivElement>, targetIndex: number) {
    if (!draggingBlockId) return;
    e.preventDefault();
    const fromIndex = blocks.findIndex((b) => b.id === draggingBlockId);
    const side = dropIndicator?.side ?? 'after';
    let destIndex = side === 'before' ? targetIndex : targetIndex + 1;
    if (fromIndex < destIndex) destIndex -= 1;
    setDraggingBlockId(null);
    setDropIndicator(null);
    if (fromIndex >= 0 && destIndex >= 0 && fromIndex !== destIndex) {
      commit(moveEditorBlock(blocks, fromIndex, destIndex));
    }
  }

  function handleBlockDragEnd() {
    setDraggingBlockId(null);
    setDropIndicator(null);
    setFileDragBlockId(null);
  }

  function renderInsertBar(insertAtIndex: number) {
    if (!canWrite) return null;
    const atImageLimit = blockMeta.imageCount >= maxImages;
    return (
      <div className="notes-block-insert-bar">
        <span className="notes-block-insert-line" aria-hidden="true" />
        <div className="notes-block-insert-actions">
          <button
            type="button"
            className="notes-block-insert-btn"
            onClick={() => insertTextBlockAt(insertAtIndex)}
          >
            <Plus size={12} aria-hidden="true" />
            <span>{t('Text', 'စာပိုဒ်')}</span>
          </button>
          <button
            type="button"
            className="notes-block-insert-btn"
            disabled={atImageLimit || uploading}
            onClick={() => openImagePicker({ kind: 'insert-at', index: insertAtIndex })}
          >
            <ImagePlus size={12} aria-hidden="true" />
            <span>{t('Image', 'ပုံ')}</span>
          </button>
        </div>
        <span className="notes-block-insert-line" aria-hidden="true" />
      </div>
    );
  }

  const atImageLimit = blockMeta.imageCount >= maxImages;

  return (
    <section className="notes-section" aria-label={isDialogue ? t('Dialogue', 'စကားပြော') : t('Note content', 'မှတ်စု အကြောင်းအရာ')}>
      <input
        type="file"
        ref={fileInputRef}
        className="sr-only"
        tabIndex={-1}
        accept="image/png,image/jpeg,image/webp"
        onChange={(e) => {
          const picked = e.target.files?.[0];
          if (picked) readImageFile(picked, pendingImageRef.current);
          e.target.value = '';
        }}
      />

      <div className="notes-section-head">
        <div>
          <h3 className="notes-section-title">
            {isDialogue
              ? t('Dialogue · one turn per line', 'စကားပြော · တစ်ကြောင်းစီရေးပါ')
              : t('Note content', 'မှတ်စု အကြောင်းအရာ')}
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {isDialogue
              ? t(
                  'Format each turn as Speaker: message. Insert image blocks anywhere between turns.',
                  'စကားပြောသူ: စာသား ပုံစံဖြင့် ရေးပါ။ ပုံများကို စကားပြောကြားထဲ မည်သည့်နေရာမဆို ထည့်နိုင်ပါသည်။',
                )
              : t(
                  'Add text and image blocks in any order. Use $...$ for formulas, paste a photo directly into text, or drag/use arrows to reorder.',
                  'စာပိုဒ်နှင့် ပုံ block များကို လိုသလို အစီအစဉ်စီနိုင်သည်။ ပုံသေနည်းအတွက် $...$ သုံးပါ။ ပုံကို စာထဲ တိုက်ရိုက် Paste လုပ်နိုင်သလို Drag သို့မဟုတ် မြားခလုတ်များဖြင့် ရွှေ့နိုင်သည်။',
                )}
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs tabular-nums">
          <span className={readingTooLong ? 'text-rose-700 font-semibold' : 'text-slate-500'}>
            {numberFmt.format(nonEmptyLineCount)}/{numberFmt.format(maxReadingLines)} {t('lines', 'ကြောင်း')}
          </span>
          <span className={atImageLimit ? 'text-amber-700 font-semibold' : 'text-slate-500'}>
            {numberFmt.format(blockMeta.imageCount)}/{numberFmt.format(maxImages)} {t('images', 'ပုံ')}
          </span>
        </div>
      </div>

      {blocks.length === 0 ? (
        <div
          className={`notes-collapsible-bar ${fileDragBottom ? 'border-primary bg-amber-50/40' : ''}`}
          onDragOver={(e) => {
            if (e.dataTransfer.types.includes('Files')) {
              e.preventDefault();
              setFileDragBottom(true);
            }
          }}
          onDragLeave={() => setFileDragBottom(false)}
          onDrop={handleBottomFileDrop}
        >
          <div className="flex items-center gap-2 text-sm text-slate-600">
            <FileText size={16} aria-hidden="true" />
            <span>
              <strong className="text-ink">{t('No content blocks yet', 'မှတ်စု အကြောင်းအရာ မရှိသေးပါ')}</strong>
              {' · '}
              {t('Optional', 'ထည့်လိုပါက')}
            </span>
          </div>
          {canWrite && (
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => insertTextBlockAt(0)}>
                <Plus size={14} aria-hidden="true" />
                <span>{t('Add text', 'စာပိုဒ်ထည့်ရန်')}</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={atImageLimit || uploading}
                onClick={() => openImagePicker({ kind: 'insert-at', index: 0 })}
              >
                <ImagePlus size={14} aria-hidden="true" />
                <span>{t('Add image', 'ပုံထည့်ရန်')}</span>
              </Button>
            </div>
          )}
        </div>
      ) : (
        <div className="notes-block-stream">
          {renderInsertBar(0)}

          {blocks.map((block, index) => {
            const isDragging = draggingBlockId === block.id;
            const isDropBefore = dropIndicator?.index === index && dropIndicator.side === 'before';
            const isDropAfter = dropIndicator?.index === index && dropIndicator.side === 'after';
            const isFileHover = fileDragBlockId === block.id;

            if (block.kind === 'text') {
              const lines = block.text.split('\n');
              const showFormulaPreview = hasMathSyntax(block.text);
              const isInvalid = invalidTarget?.kind === 'reading' && readingTooLong;
              return (
                <div key={block.id}>
                  <div
                    className={`notes-block-card is-text ${isDragging ? 'is-dragging' : ''} ${
                      isDropBefore ? 'is-drop-before' : ''
                    } ${isDropAfter ? 'is-drop-after' : ''} ${isInvalid ? 'is-invalid' : ''} ${
                      isFileHover ? 'is-file-hover' : ''
                    }`}
                    draggable={canWrite}
                    onDragStart={(e) => handleBlockDragStart(e, block.id)}
                    onDragOver={(e) => handleBlockDragOver(e, index, block.id)}
                    onDragLeave={() => {
                      if (fileDragBlockId === block.id) setFileDragBlockId(null);
                    }}
                    onDrop={(e) => {
                      if (draggingBlockId) handleBlockDrop(e, index);
                      else handleTextFileDrop(e, index, block.id);
                    }}
                    onDragEnd={handleBlockDragEnd}
                  >
                    <div className="notes-block-head">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {canWrite && (
                          <span
                            className="notes-block-drag"
                            title={t('Drag to reorder', 'ရွှေ့ရန် ဆွဲပါ')}
                            aria-hidden="true"
                          >
                            <GripVertical size={15} />
                          </span>
                        )}
                        <span className="notes-block-badge">
                          <FileText size={12} aria-hidden="true" />
                          <span>{isDialogue ? t('Dialogue', 'စကားပြော') : t('Text', 'စာပိုဒ်')}</span>
                        </span>
                      </div>

                      {canWrite && (
                        <div className="notes-block-actions">
                          <button
                            type="button"
                            className="notes-block-mini-btn"
                            disabled={atImageLimit || uploading}
                            title={t('Insert image at cursor', 'Cursor နေရာတွင် ပုံထည့်ရန်')}
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => {
                              const el = textRefs.current.get(block.id);
                              const cursorPos =
                                el && document.activeElement === el
                                  ? el.selectionStart ?? el.value.length
                                  : lastSelectionRef.current.get(block.id) ?? block.text.length;
                              openImagePicker({ kind: 'split', blockIndex: index, cursorPos });
                            }}
                          >
                            <ImagePlus size={13} aria-hidden="true" />
                            <span>{t('Insert image', 'ပုံထည့်ရန်')}</span>
                          </button>
                          <button
                            type="button"
                            className="notes-icon-btn"
                            disabled={index === 0}
                            aria-label={t('Move block up', 'အပေါ်ရွှေ့ရန်')}
                            title={t('Move up', 'အပေါ်ရွှေ့ရန်')}
                            onClick={() => commit(moveEditorBlock(blocks, index, index - 1))}
                          >
                            <ArrowUp size={14} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className="notes-icon-btn"
                            disabled={index === blocks.length - 1}
                            aria-label={t('Move block down', 'အောက်ရွှေ့ရန်')}
                            title={t('Move down', 'အောက်ရွှေ့ရန်')}
                            onClick={() => commit(moveEditorBlock(blocks, index, index + 1))}
                          >
                            <ArrowDown size={14} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className="notes-icon-btn is-danger"
                            aria-label={t('Remove text block', 'စာပိုဒ်ဖျက်ရန်')}
                            title={t('Remove block', 'ဖျက်ရန်')}
                            onClick={() => commit(removeEditorBlock(blocks, index))}
                          >
                            <Trash2 size={14} aria-hidden="true" />
                          </button>
                        </div>
                      )}
                    </div>

                    <textarea
                      ref={(el) => {
                        if (el) textRefs.current.set(block.id, el);
                        else textRefs.current.delete(block.id);
                      }}
                      rows={Math.min(16, Math.max(3, lines.length + 1))}
                      disabled={!canWrite}
                      aria-label={isDialogue ? t('Dialogue turns', 'စကားပြော စာကြောင်းများ') : t('Text block', 'စာပိုဒ်')}
                      aria-invalid={isInvalid}
                      placeholder={
                        isDialogue
                          ? t('A: Where did you go on your holiday?\nB: I went to Bagan.', 'A: မင်္ဂလာပါ။\nB: မင်္ဂလာပါခင်ဗျာ။')
                          : t('Write paragraphs or LaTeX formulas ($...$). Paste an image directly to split here…', 'စာပိုဒ် သို့မဟုတ် $...$ ပုံသေနည်း ရေးပါ။ ပုံကို တိုက်ရိုက် Paste လုပ်ပြီး ကြားညှပ်ထည့်နိုင်သည်…')
                      }
                      value={block.text}
                      onSelect={(e) => lastSelectionRef.current.set(block.id, e.currentTarget.selectionStart ?? 0)}
                      onKeyUp={(e) => lastSelectionRef.current.set(block.id, e.currentTarget.selectionStart ?? 0)}
                      onClick={(e) => lastSelectionRef.current.set(block.id, e.currentTarget.selectionStart ?? 0)}
                      onPaste={(e) => handleTextPaste(e, index, block.id)}
                      onChange={(e) => {
                        const val = e.target.value;
                        lastSelectionRef.current.set(block.id, e.target.selectionStart ?? val.length);
                        commit(blocks.map((b) => (b.id === block.id ? { ...b, text: val } : b)));
                      }}
                    />

                    {showFormulaPreview && (
                      <div className="notes-block-formula-preview" aria-label={t('Formula preview', 'ပုံသေနည်း အစမ်းမြင်ကွင်း')}>
                        <span className="notes-card-math-label">{t('Formula preview', 'ပုံသေနည်း အစမ်းမြင်ကွင်း')}</span>
                        <div className="space-y-1">
                          {lines
                            .filter((line) => line.trim().length > 0)
                            .map((line, lineIdx) => (
                              <div key={lineIdx}>
                                <NoteRichText text={line} />
                              </div>
                            ))}
                        </div>
                      </div>
                    )}
                  </div>
                  {renderInsertBar(index + 1)}
                </div>
              );
            }

            const meta = blockMeta.byId.get(block.id) ?? { pictureIndex: 0, placedInline: false };
            const isInvalid = invalidTarget?.kind === 'picture' && invalidTarget.index === meta.pictureIndex;
            const showCaptionMath = hasMathSyntax(block.caption);

            return (
              <div key={block.id}>
                <div
                  className={`notes-block-card is-image ${isDragging ? 'is-dragging' : ''} ${
                    isDropBefore ? 'is-drop-before' : ''
                  } ${isDropAfter ? 'is-drop-after' : ''} ${isInvalid ? 'is-invalid' : ''}`}
                  draggable={canWrite}
                  onDragStart={(e) => handleBlockDragStart(e, block.id)}
                  onDragOver={(e) => handleBlockDragOver(e, index, block.id)}
                  onDrop={(e) => handleBlockDrop(e, index)}
                  onDragEnd={handleBlockDragEnd}
                >
                  <div className="notes-block-head">
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                      {canWrite && (
                        <span
                          className="notes-block-drag"
                          title={t('Drag to reorder', 'ရွှေ့ရန် ဆွဲပါ')}
                          aria-hidden="true"
                        >
                          <GripVertical size={15} />
                        </span>
                      )}
                      <span className="notes-block-badge is-image">
                        <ImagePlus size={12} aria-hidden="true" />
                        <span>{t(`Image ${meta.pictureIndex + 1}`, `ပုံ ${numberFmt.format(meta.pictureIndex + 1)}`)}</span>
                      </span>
                      <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                        {meta.placedInline ? t('Inline', 'စာကြားထဲ') : t('Top of note', 'အပေါ်ဆုံး')}
                      </span>
                    </div>

                    {canWrite && (
                      <div className="notes-block-actions">
                        <button
                          type="button"
                          className="notes-block-mini-btn"
                          disabled={uploading}
                          onClick={() => openImagePicker({ kind: 'replace', blockId: block.id })}
                        >
                          <Upload size={13} aria-hidden="true" />
                          <span>{t('Replace', 'ပုံပြောင်း')}</span>
                        </button>
                        <button
                          type="button"
                          className="notes-icon-btn"
                          disabled={index === 0}
                          aria-label={t('Move block up', 'အပေါ်ရွှေ့ရန်')}
                          title={t('Move up', 'အပေါ်ရွှေ့ရန်')}
                          onClick={() => commit(moveEditorBlock(blocks, index, index - 1))}
                        >
                          <ArrowUp size={14} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="notes-icon-btn"
                          disabled={index === blocks.length - 1}
                          aria-label={t('Move block down', 'အောက်ရွှေ့ရန်')}
                          title={t('Move down', 'အောက်ရွှေ့ရန်')}
                          onClick={() => commit(moveEditorBlock(blocks, index, index + 1))}
                        >
                          <ArrowDown size={14} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="notes-icon-btn is-danger"
                          aria-label={t('Remove picture', 'ပုံဖျက်ရန်')}
                          title={t('Remove picture', 'ပုံဖျက်ရန်')}
                          onClick={() => commit(removeEditorBlock(blocks, index))}
                        >
                          <Trash2 size={14} aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="notes-block-image-frame">
                    <img
                      src={block.data}
                      alt={block.caption || t(`Image ${meta.pictureIndex + 1}`, `ပုံ ${numberFmt.format(meta.pictureIndex + 1)}`)}
                    />
                  </div>

                  <label className="block">
                    <span className="flex items-center justify-between gap-2 text-xs font-medium text-slate-600 mb-1">
                      <span>{t('Caption (required)', 'ပုံရှင်းလင်းချက် (မဖြစ်မနေထည့်ပါ)')}</span>
                      <span className={`tabular-nums ${block.caption.length >= 240 ? 'text-rose-700' : 'text-slate-500'}`}>
                        {block.caption.length}/240
                      </span>
                    </span>
                    <input
                      ref={(el) => {
                        if (el) captionRefs.current.set(block.id, el);
                        else captionRefs.current.delete(block.id);
                      }}
                      disabled={!canWrite}
                      maxLength={240}
                      aria-invalid={isInvalid}
                      placeholder={t('Describe this picture for learners (formulas $...$ supported)', 'သင်ယူသူများအတွက် ပုံရှင်းလင်းချက် ရေးပါ ($...$ သုံးနိုင်သည်)')}
                      value={block.caption}
                      onChange={(e) => {
                        const val = e.target.value;
                        commit(blocks.map((b) => (b.id === block.id ? { ...b, caption: val } : b)));
                      }}
                    />
                  </label>

                  {showCaptionMath && (
                    <div className="notes-block-formula-preview">
                      <NoteRichText text={block.caption} />
                    </div>
                  )}
                </div>
                {renderInsertBar(index + 1)}
              </div>
            );
          })}
        </div>
      )}

      {canWrite && blocks.length > 0 && !atImageLimit && (
        <div
          className={`notes-dropzone ${fileDragBottom ? 'is-dragging' : ''}`}
          onDragOver={(e) => {
            if (!draggingBlockId && e.dataTransfer.types.includes('Files')) {
              e.preventDefault();
              setFileDragBottom(true);
            }
          }}
          onDragLeave={() => setFileDragBottom(false)}
          onDrop={handleBottomFileDrop}
        >
          <div className="notes-dropzone-text">
            {fileDragBottom ? (
              <Upload size={16} className="text-primary shrink-0" aria-hidden="true" />
            ) : (
              <ImagePlus size={16} className="text-slate-500 shrink-0" aria-hidden="true" />
            )}
            <span>
              {uploading
                ? t('Reading image…', 'ပုံဖတ်နေသည်…')
                : fileDragBottom
                  ? t('Drop image to add a block at the bottom', 'အောက်ဆုံးတွင် ပုံအဖြစ်ထည့်ရန် ချပါ')
                  : t('Drop a PNG, JPEG or WebP image (max 1 MiB) or add a block above', 'PNG၊ JPEG၊ WebP ပုံ (၁ MiB အထိ) ဆွဲချထည့်ပါ သို့မဟုတ် အပေါ်မှ block အသစ်ထည့်ပါ')}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => insertTextBlockAt(blocks.length)}>
              <Plus size={13} aria-hidden="true" />
              <span>{t('Add text', 'စာပိုဒ်ထည့်ရန်')}</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={uploading}
              onClick={() => openImagePicker({ kind: 'insert-at', index: blocks.length })}
            >
              <ImagePlus size={13} aria-hidden="true" />
              <span>{t('Add image', 'ပုံထည့်ရန်')}</span>
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
