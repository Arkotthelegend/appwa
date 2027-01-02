import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Archive,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CornerDownLeft,
  Eye,
  FileText,
  FolderPlus,
  ImagePlus,
  Info,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Settings2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ApiError, api, message } from './api';
import type { SearchChanges } from './adminLocation';
import { useI18n } from './i18n';
import { Button } from './components/ui/button';
import { visiblePages } from './PaginationBar';
import NotesPreview, { NoteRichText, hasMathSyntax, parseInlineImageMarker } from './NotesPreview';

const builtInSections = {
  poetry: ['Poetry', 'ကဗျာ'],
  prose: ['Prose', 'စကားပြေ'],
  play: ['Drama', 'ပြဇာတ်'],
  figures: ['Figures of speech', 'အလင်္ကာ'],
  definitions: ['Definitions', 'အဓိပ္ပာယ်များ'],
  formulas: ['Formulas', 'ပုံသေနည်းများ'],
  dialogues: ['Dialogues', 'စကားပြော'],
  qa: ['Q&A', 'အမေးအဖြေ'],
} as const;
type BuiltInSection = keyof typeof builtInSections;

const builtInSubjects = {
  my: ['Myanmar', 'မြန်မာစာ', ['poetry', 'prose', 'play', 'figures']],
  phy: ['Physics', 'ရူပဗေဒ', ['definitions', 'formulas']],
  chem: ['Chemistry', 'ဓာတုဗေဒ', ['definitions']],
  eco: ['Economics', 'ဘောဂဗေဒ', ['definitions']],
  en: ['English', 'အင်္ဂလိပ်စာ', ['dialogues', 'qa']],
} as const;
const builtInSubjectKeys = Object.keys(builtInSubjects) as (keyof typeof builtInSubjects)[];
const reservedSubjectKeys = new Set<string>([...builtInSubjectKeys, 'grammar']);

type Status = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
type StatusFilter = 'ALL' | Status;
type Subject = string;
type Section = string;

type CustomNoteSection = { key: string; labelEn: string; labelMy: string };
type CustomNoteSubject = {
  key: string;
  titleEn: string;
  titleMy: string;
  subtitleEn: string;
  subtitleMy: string;
  sections: CustomNoteSection[];
  status: Status;
  sortOrder: number;
  version: number;
  topicCount?: number;
};

type SubjectMeta = {
  key: string;
  titleEn: string;
  titleMy: string;
  sections: CustomNoteSection[];
  custom?: CustomNoteSubject;
};

type Summary = { id: string; version: number; title: string; group: string; status: Status };
type Picture = { data: string; caption: string };
type Note = {
  title: string;
  group: string;
  items: { q: string; a: string }[];
  noteBlocks: { type: string; text: string }[];
  pictures: Picture[];
};
type Detail = Summary & { working: Note };

type ConfirmState = {
  title: string;
  description: string;
  summary?: string;
  confirmLabel: string;
  tone: 'default' | 'destructive';
  onConfirm: () => void;
};

type InvalidTarget =
  | { kind: 'title' }
  | { kind: 'reading' }
  | { kind: 'picture'; index: number }
  | { kind: 'card'; index: number };

const endpoint = '/admin/notes';
const subjectsEndpoint = '/admin/notes/subjects';
const builtinSectionsEndpoint = '/admin/notes/builtin-sections';
const grades = ['G10', 'G11', 'G12'] as const;
const cardPageSizes = [10, 20, 50] as const;
const maxCards = 300;
const maxReadingLines = 200;
const maxImages = 6;
const maxImageBytes = 1048576;
const maxTextBytes = 256 * 1024;
const warnTextBytes = 180 * 1024;
const maxCustomSections = 12;
const slugPattern = /^[a-z][a-z0-9-]{1,31}$/;

const slugForSection = (labelEn: string, labelMy: string, usedKeys: Set<string>): string => {
  const candidates = [toSlug(labelEn), toSlug(labelMy)];
  for (const raw of candidates) {
    if (!raw || !/^[a-z]/.test(raw) || raw.length < 2) continue;
    const base = raw.slice(0, 28);
    if (!usedKeys.has(base) && slugPattern.test(base)) return base;
    for (let n = 2; n < 100; n++) {
      const suffix = `-${n}`;
      const next = `${base.slice(0, 32 - suffix.length)}${suffix}`;
      if (!usedKeys.has(next) && slugPattern.test(next)) return next;
    }
  }
  for (let n = 1; n < 1000; n++) {
    const fallback = `section-${n}`;
    if (!usedKeys.has(fallback)) return fallback;
  }
  return `section-${Date.now().toString(36).slice(-6)}`;
};

const rewriteImageMarkers = (
  blocks: { type: string; text: string }[],
  pictureCount: number,
  mapIndex: (idx: number) => number | null,
) =>
  blocks.reduce<{ type: string; text: string }[]>((acc, block) => {
    const idx = parseInlineImageMarker(block.text, pictureCount);
    if (idx === null) {
      acc.push(block);
      return acc;
    }
    const nextIdx = mapIndex(idx);
    if (nextIdx !== null) {
      acc.push({ ...block, text: `[image:${nextIdx + 1}]` });
    }
    return acc;
  }, []);

const rewriteImageMarkersOnSwap = (
  blocks: { type: string; text: string }[],
  pictureCount: number,
  fromIdx: number,
  toIdx: number,
) =>
  rewriteImageMarkers(blocks, pictureCount, (idx) => {
    if (idx === fromIdx) return toIdx;
    if (fromIdx < toIdx && idx > fromIdx && idx <= toIdx) return idx - 1;
    if (fromIdx > toIdx && idx >= toIdx && idx < fromIdx) return idx + 1;
    return idx;
  });

const rewriteImageMarkersOnRemove = (
  blocks: { type: string; text: string }[],
  pictureCount: number,
  removedIdx: number,
) =>
  rewriteImageMarkers(blocks, pictureCount, (idx) => {
    if (idx === removedIdx) return null;
    if (idx > removedIdx) return idx - 1;
    return idx;
  });

const toSlug = (value: string) =>
  value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);

const isBuiltInSubject = (value: string | null): value is keyof typeof builtInSubjects =>
  !!value && Object.hasOwn(builtInSubjects, value);
const subjectOf = (group: string): Subject => (group.split('/').length === 2 ? 'my' : group.split('/')[1] ?? 'my');
const sectionOf = (group: string): Section => group.split('/').at(-1) ?? '';
const gradeOf = (group: string) => group.slice(0, 3);
const groupOf = (grade: string, subject: Subject, section: string) =>
  [grade, ...(subject === 'my' ? [] : [subject]), section].join('/');

const builtInSubjectCatalog: SubjectMeta[] = builtInSubjectKeys.map((key) => ({
  key,
  titleEn: builtInSubjects[key][0],
  titleMy: builtInSubjects[key][1],
  sections: builtInSubjects[key][2].map((sec: BuiltInSection) => ({
    key: sec,
    labelEn: builtInSections[sec][0],
    labelMy: builtInSections[sec][1],
  })),
}));

const isNoteNonEmpty = (note: Note) =>
  note.title.trim().length > 0 ||
  note.noteBlocks.some((b) => b.text.trim().length > 0) ||
  note.items.length > 0 ||
  note.pictures.length > 0;

type BuiltInSectionsRecord = { version: number; sections: CustomNoteSection[] };

function BuiltInSectionsDialog({
  open,
  subjectKey,
  subjectTitle,
  defaultSections,
  record,
  lang,
  onClose,
  onSaved,
}: {
  open: boolean;
  subjectKey: string;
  subjectTitle: string;
  defaultSections: CustomNoteSection[];
  record: BuiltInSectionsRecord;
  lang: 'en' | 'my';
  onClose: () => void;
  onSaved: (next: BuiltInSectionsRecord) => void;
}) {
  const t = (en: string, my: string) => (lang === 'en' ? en : my);
  const [sections, setSections] = useState<CustomNoteSection[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setSections(record.sections.map((s) => ({ ...s })));
    setError('');
  }, [open, record]);

  if (!open) return null;

  const reservedKeys = new Set([
    ...defaultSections.map((s) => s.key),
    'grammar',
    ...(subjectKey === 'my' ? [...reservedSubjectKeys] : []),
  ]);

  function addRow() {
    if (sections.length >= maxCustomSections) return;
    const used = new Set([...reservedKeys, ...sections.map((s) => s.key)]);
    setSections((prev) => [...prev, { key: slugForSection('', '', used), labelEn: '', labelMy: '' }]);
  }

  function moveRow(index: number, delta: number) {
    const dest = index + delta;
    if (dest < 0 || dest >= sections.length) return;
    const next = sections.slice();
    const [moved] = next.splice(index, 1);
    next.splice(dest, 0, moved!);
    setSections(next);
  }

  async function save() {
    const used = new Set(reservedKeys);
    const cleaned: CustomNoteSection[] = [];
    for (let i = 0; i < sections.length; i++) {
      const s = sections[i]!;
      const labelEn = (s.labelEn.trim() || s.labelMy.trim()).slice(0, 80);
      const labelMy = (s.labelMy.trim() || s.labelEn.trim()).slice(0, 80);
      if (!labelEn) {
        setError(t(`Enter a name for custom section ${i + 1}.`, `ကဏ္ဍ ${i + 1} အမည် ဖြည့်ပါ။`));
        return;
      }
      const existingKey = s.key.trim().toLowerCase();
      const key =
        slugPattern.test(existingKey) && !used.has(existingKey)
          ? existingKey
          : slugForSection(labelEn, labelMy, used);
      used.add(key);
      cleaned.push({ key, labelEn, labelMy });
    }
    setSaving(true);
    setError('');
    try {
      const saved = await api<{ key: string; version: number; sections: CustomNoteSection[] }>(
        `${builtinSectionsEndpoint}/${subjectKey}`,
        { method: 'PUT', body: { version: record.version, sections: cleaned } },
      );
      onSaved({ version: saved.version, sections: saved.sections });
      onClose();
    } catch (e) {
      setError(message(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="notes-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={t(`Manage sections for ${subjectTitle}`, `${subjectTitle} ကဏ္ဍများ စီမံရန်`)}
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="notes-modal notes-subject-modal">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="notes-modal-title">
              {t(`Sections · ${subjectTitle}`, `ကဏ္ဍများ · ${subjectTitle}`)}
            </h3>
            <p className="text-sm text-slate-500 mt-1">
              {t(
                'Add custom sections like Poems, Essays, or Letters alongside built-in sections.',
                'မူလကဏ္ဍများအပြင် Poems၊ Essays၊ Letters စသည့် ကိုယ်ပိုင်ကဏ္ဍများ ထပ်ထည့်နိုင်ပါသည်။',
              )}
            </p>
          </div>
          <button
            type="button"
            className="notes-icon-btn"
            disabled={saving}
            onClick={onClose}
            aria-label={t('Close', 'ပိတ်ရန်')}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            {t('Built-in sections', 'မူလကဏ္ဍများ')}
          </p>
          <div className="flex flex-wrap gap-2">
            {defaultSections.map((sec) => (
              <span
                key={sec.key}
                className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700"
              >
                {lang === 'en' ? sec.labelEn : sec.labelMy}
              </span>
            ))}
          </div>
        </div>

        <div className="notes-custom-sections-box mt-4">
          <div className="notes-section-head">
            <h4 className="notes-section-title">
              {t('Custom sections', 'ကိုယ်ပိုင်ကဏ္ဍများ')} ({sections.length}/{maxCustomSections})
            </h4>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={saving || sections.length >= maxCustomSections}
              onClick={addRow}
            >
              <Plus size={14} aria-hidden="true" />
              <span>{t('Add section', 'ကဏ္ဍထပ်ထည့်ရန်')}</span>
            </Button>
          </div>
          {sections.length === 0 ? (
            <p className="text-xs text-slate-500">
              {t('No custom sections yet. Click Add section to create one.', 'ကိုယ်ပိုင်ကဏ္ဍ မရှိသေးပါ။')}
            </p>
          ) : (
            <div className="notes-custom-section-list">
              {sections.map((sec, i) => (
                <div key={`${sec.key}-${i}`} className="notes-custom-section-row">
                  <div className="notes-custom-section-fields">
                    <label>
                      <span>{t('English name', 'အင်္ဂလိပ်အမည်')}</span>
                      <input
                        maxLength={80}
                        placeholder={t('e.g. Poems', 'ဥပမာ Poems')}
                        value={sec.labelEn}
                        onChange={(e) =>
                          setSections((prev) =>
                            prev.map((item, j) => (j === i ? { ...item, labelEn: e.target.value } : item)),
                          )
                        }
                      />
                    </label>
                    <label>
                      <span>{t('Myanmar name (optional)', 'မြန်မာအမည် (ထည့်လိုပါက)')}</span>
                      <input
                        maxLength={80}
                        placeholder={t('e.g. ကဗျာများ', 'ဥပမာ ကဗျာများ')}
                        value={sec.labelMy}
                        onChange={(e) =>
                          setSections((prev) =>
                            prev.map((item, j) => (j === i ? { ...item, labelMy: e.target.value } : item)),
                          )
                        }
                      />
                    </label>
                  </div>
                  <div className="notes-custom-section-actions">
                    <button
                      type="button"
                      className="notes-icon-btn"
                      disabled={saving || i === 0}
                      aria-label={t('Move section up', 'ကဏ္ဍကို အပေါ်ရွှေ့ရန်')}
                      onClick={() => moveRow(i, -1)}
                    >
                      <ArrowUp size={14} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="notes-icon-btn"
                      disabled={saving || i === sections.length - 1}
                      aria-label={t('Move section down', 'ကဏ္ဍကို အောက်ရွှေ့ရန်')}
                      onClick={() => moveRow(i, 1)}
                    >
                      <ArrowDown size={14} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="notes-icon-btn is-danger"
                      disabled={saving}
                      aria-label={t('Remove section', 'ကဏ္ဍဖယ်ရန်')}
                      onClick={() => setSections((prev) => prev.filter((_, j) => j !== i))}
                    >
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {error && (
          <p role="alert" className="text-sm text-rose-700 mt-3">
            {error}
          </p>
        )}

        <div className="notes-modal-actions mt-5">
          <Button type="button" variant="outline" disabled={saving} onClick={onClose}>
            {t('Cancel', 'မလုပ်တော့ပါ')}
          </Button>
          <Button type="button" disabled={saving} onClick={() => void save()}>
            {saving ? t('Saving…', 'သိမ်းနေသည်…') : t('Save sections', 'ကဏ္ဍများ သိမ်းရန်')}
          </Button>
        </div>
      </div>
    </div>
  );
}

function ConfirmDialog({
  state,
  cancelLabel,
  onClose,
}: {
  state: ConfirmState | null;
  cancelLabel: string;
  onClose: () => void;
}) {
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!state) return;
    cancelRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [state, onClose]);

  if (!state) return null;

  return (
    <div
      className="notes-dialog-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="notes-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="notes-confirm-title"
        aria-describedby="notes-confirm-desc"
      >
        <div className="notes-dialog-head">
          <h3 id="notes-confirm-title">{state.title}</h3>
          <button
            type="button"
            className="notes-icon-btn"
            aria-label={cancelLabel}
            onClick={onClose}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
        <p id="notes-confirm-desc" className="notes-dialog-desc">{state.description}</p>
        {state.summary && <div className="notes-dialog-summary">{state.summary}</div>}
        <div className="notes-dialog-actions">
          <Button ref={cancelRef} type="button" variant="outline" onClick={onClose}>
            {cancelLabel}
          </Button>
          <Button
            type="button"
            variant={state.tone === 'destructive' ? 'destructive' : 'default'}
            onClick={() => {
              const fn = state.onConfirm;
              onClose();
              fn();
            }}
          >
            {state.confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}

function CustomSubjectDialog({
  open,
  editing,
  lang,
  onClose,
  onSaved,
  onDeleted,
}: {
  open: boolean;
  editing: CustomNoteSubject | null;
  lang: 'en' | 'my';
  onClose: () => void;
  onSaved: (subject: CustomNoteSubject, isNew: boolean) => void;
  onDeleted: (key: string) => void;
}) {
  const t = useCallback((en: string, my: string) => (lang === 'en' ? en : my), [lang]);
  const [titleEn, setTitleEn] = useState('');
  const [titleMy, setTitleMy] = useState('');
  const [key, setKey] = useState('');
  const [keyTouched, setKeyTouched] = useState(false);
  const [subtitleEn, setSubtitleEn] = useState('');
  const [subtitleMy, setSubtitleMy] = useState('');
  const [status, setStatus] = useState<Status>('PUBLISHED');
  const [sortOrder, setSortOrder] = useState('100');
  const [sections, setSections] = useState<(CustomNoteSection & { touched?: boolean })[]>([]);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    setConfirmDelete(false);
    if (editing) {
      setTitleEn(editing.titleEn);
      setTitleMy(editing.titleMy);
      setKey(editing.key);
      setKeyTouched(true);
      setSubtitleEn(editing.subtitleEn);
      setSubtitleMy(editing.subtitleMy);
      setStatus(editing.status);
      setSortOrder(String(editing.sortOrder));
      setSections(editing.sections.map((s) => ({ ...s, touched: true })));
    } else {
      setTitleEn('');
      setTitleMy('');
      setKey('');
      setKeyTouched(false);
      setSubtitleEn('');
      setSubtitleMy('');
      setStatus('PUBLISHED');
      setSortOrder('100');
      setSections([
        { key: 'definitions', labelEn: 'Definitions', labelMy: 'အဓိပ္ပာယ်များ', touched: true },
        { key: 'summary', labelEn: 'Summary', labelMy: 'အကျဉ်းချုပ်', touched: true },
      ]);
    }
  }, [open, editing]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving && !deleting) {
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, saving, deleting, onClose]);

  if (!open) return null;

  const isEdit = !!editing;
  const topicCount = editing?.topicCount ?? 0;

  function moveSection(index: number, delta: number) {
    const dest = index + delta;
    if (dest < 0 || dest >= sections.length) return;
    const next = sections.slice();
    const [moved] = next.splice(index, 1);
    next.splice(dest, 0, moved!);
    setSections(next);
  }

  async function handleSave() {
    setError('');
    const cleanKey = key.trim().toLowerCase();
    if (!titleEn.trim() || !titleMy.trim()) {
      setError(t('Enter both English and Myanmar titles.', 'အင်္ဂလိပ်နှင့် မြန်မာ ခေါင်းစဉ် နှစ်မျိုးလုံး ထည့်ပါ။'));
      return;
    }
    if (!slugPattern.test(cleanKey)) {
      setError(
        t(
          'Subject key must be 2–32 lowercase letters, numbers, or hyphens starting with a letter.',
          'ဘာသာရပ် key သည် အင်္ဂလိပ်စာလုံးအသေးဖြင့် စပြီး စာလုံး ၂–၃၂ လုံး (a-z, 0-9, -) ဖြစ်ရပါမည်။',
        ),
      );
      return;
    }
    if (!isEdit && reservedSubjectKeys.has(cleanKey)) {
      setError(t('That subject key is reserved by a built-in subject.', 'ဤ key ကို မူလဘာသာရပ်တွင် သုံးထားပြီး ဖြစ်ပါသည်။'));
      return;
    }
    const cleanSections = sections.map((s) => ({
      key: s.key.trim().toLowerCase(),
      labelEn: s.labelEn.trim(),
      labelMy: s.labelMy.trim(),
    }));
    if (cleanSections.length < 1 || cleanSections.length > maxCustomSections) {
      setError(t('Add between 1 and 12 sections.', 'ကဏ္ဍ ၁ ခုမှ ၁၂ ခုအတွင်း ထည့်ပါ။'));
      return;
    }
    for (let i = 0; i < cleanSections.length; i += 1) {
      const s = cleanSections[i]!;
      if (!s.labelEn || !s.labelMy) {
        setError(t(`Complete both labels for section ${i + 1}.`, `ကဏ္ဍ ${i + 1} ၏ အင်္ဂလိပ်နှင့် မြန်မာ အမည် နှစ်မျိုးလုံး ဖြည့်ပါ။`));
        return;
      }
      if (!slugPattern.test(s.key)) {
        setError(t(`Section ${i + 1} key must be 2–32 lowercase letters, numbers, or hyphens.`, `ကဏ္ဍ ${i + 1} ၏ key ပုံစံ မမှန်ပါ။`));
        return;
      }
    }
    if (new Set(cleanSections.map((s) => s.key)).size !== cleanSections.length) {
      setError(t('Each section must have a unique key.', 'ကဏ္ဍတစ်ခုချင်းစီ၏ key သည် မတူရပါ။'));
      return;
    }
    const parsedOrder = Number.parseInt(sortOrder, 10);
    const safeOrder = Number.isFinite(parsedOrder) ? Math.min(9999, Math.max(0, parsedOrder)) : 100;

    setSaving(true);
    try {
      if (isEdit && editing) {
        const updated = await api<CustomNoteSubject>(`${subjectsEndpoint}/${editing.key}`, {
          method: 'PATCH',
          body: {
            version: editing.version,
            titleEn: titleEn.trim(),
            titleMy: titleMy.trim(),
            subtitleEn: subtitleEn.trim(),
            subtitleMy: subtitleMy.trim(),
            sections: cleanSections,
            status,
            sortOrder: safeOrder,
          },
        });
        onSaved(updated, false);
      } else {
        const created = await api<CustomNoteSubject>(subjectsEndpoint, {
          method: 'POST',
          body: {
            key: cleanKey,
            titleEn: titleEn.trim(),
            titleMy: titleMy.trim(),
            subtitleEn: subtitleEn.trim(),
            subtitleMy: subtitleMy.trim(),
            sections: cleanSections,
            status,
            sortOrder: safeOrder,
          },
        });
        onSaved(created, true);
      }
      onClose();
    } catch (e) {
      setError(message(e));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!editing) return;
    setError('');
    setDeleting(true);
    try {
      await api(`${subjectsEndpoint}/${editing.key}`, { method: 'DELETE' });
      onDeleted(editing.key);
      onClose();
    } catch (e) {
      setError(message(e));
      setConfirmDelete(false);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div
      className="notes-dialog-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget && !saving && !deleting) onClose();
      }}
    >
      <div
        className="notes-dialog notes-dialog-wide"
        role="dialog"
        aria-modal="true"
        aria-labelledby="custom-subject-title"
      >
        <div className="notes-dialog-head">
          <div>
            <h3 id="custom-subject-title">
              {isEdit
                ? t('Edit custom subject', 'ကိုယ်ပိုင်ဘာသာရပ် ပြင်ရန်')
                : t('New custom note subject', 'မှတ်စုဘာသာရပ်အသစ် ထည့်ရန်')}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {t(
                'Grade-scoped (G10–G12) with multiple custom sections.',
                'G10–G12 အတန်းအလိုက် ခွဲပြီး ကဏ္ဍအများအပြား သတ်မှတ်နိုင်ပါသည်။',
              )}
            </p>
          </div>
          <button
            type="button"
            className="notes-icon-btn"
            disabled={saving || deleting}
            aria-label={t('Close dialog', 'ပိတ်ရန်')}
            onClick={onClose}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        {error && (
          <div className="banner notes-inline-banner" role="alert">
            <div className="flex items-center gap-2 min-w-0">
              <AlertCircle size={16} aria-hidden="true" className="shrink-0" />
              <span>{error}</span>
            </div>
          </div>
        )}

        <div className="notes-subject-form">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label>
              <span>{t('Title (English)', 'ခေါင်းစဉ် (English)')}</span>
              <input
                maxLength={80}
                placeholder={t('e.g. Biology', 'ဉပမာ Biology')}
                value={titleEn}
                onChange={(e) => {
                  const next = e.target.value;
                  setTitleEn(next);
                  if (!isEdit && !keyTouched) setKey(toSlug(next));
                }}
              />
            </label>
            <label>
              <span>{t('Title (Myanmar)', 'ခေါင်းစဉ် (မြန်မာ)')}</span>
              <input
                maxLength={80}
                placeholder={t('e.g. ဇီဝဗေဒ', 'ဉပမာ ဇီဝဗေဒ')}
                value={titleMy}
                onChange={(e) => setTitleMy(e.target.value)}
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="sm:col-span-1">
              <span>{t('Key (slug)', 'Key (slug)')}</span>
              <input
                maxLength={32}
                disabled={isEdit}
                placeholder="biology"
                value={key}
                onChange={(e) => {
                  setKeyTouched(true);
                  setKey(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''));
                }}
              />
            </label>
            <label>
              <span>{t('Status', 'အခြေအနေ')}</span>
              <select value={status} onChange={(e) => setStatus(e.target.value as Status)}>
                <option value="PUBLISHED">{t('Published', 'ထုတ်ပြန်ပြီး')}</option>
                <option value="DRAFT">{t('Draft', 'မူကြမ်း')}</option>
                <option value="ARCHIVED">{t('Archived', 'သိမ်းထားသည်')}</option>
              </select>
            </label>
            <label>
              <span>{t('Sort order', 'အစီအစဉ်')}</span>
              <input
                type="number"
                min={0}
                max={9999}
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value)}
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label>
              <span>{t('Subtitle (English, optional)', 'စာတန်းငယ် (English - ထည့်လိုပါက)')}</span>
              <input
                maxLength={160}
                placeholder={t('e.g. Diagrams, terms & summaries', 'ဉပမာ ပုံများ၊ အဓိပ္ပာယ်နှင့် အကျဉ်းချုပ်')}
                value={subtitleEn}
                onChange={(e) => setSubtitleEn(e.target.value)}
              />
            </label>
            <label>
              <span>{t('Subtitle (Myanmar, optional)', 'စာတန်းငယ် (မြန်မာ - ထည့်လိုပါက)')}</span>
              <input
                maxLength={160}
                placeholder={t('Optional short description', 'အကျဉ်းချုပ် ဖော်ပြချက်')}
                value={subtitleMy}
                onChange={(e) => setSubtitleMy(e.target.value)}
              />
            </label>
          </div>

          <div className="notes-custom-sections-box">
            <div className="notes-section-head">
              <div>
                <h4 className="notes-section-title">
                  {t('Sections', 'ကဏ္ဍများ')} ({sections.length}/{maxCustomSections})
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  {t(
                    'Add sections learners can filter inside each grade (e.g. Definitions, Formulas, Diagrams).',
                    'အတန်းတစ်ခုချင်းစီအတွင်း စစ်ထုတ်ကြည့်နိုင်မည့် ကဏ္ဍများ ထည့်ပါ။',
                  )}
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={sections.length >= maxCustomSections}
                onClick={() =>
                  setSections((prev) => [...prev, { key: '', labelEn: '', labelMy: '', touched: false }])
                }
              >
                <Plus size={14} aria-hidden="true" />
                <span>{t('Add section', 'ကဏ္ဍထပ်ထည့်ရန်')}</span>
              </Button>
            </div>

            <div className="notes-custom-section-list">
              {sections.map((sec, i) => (
                <div key={i} className="notes-custom-section-row">
                  <div className="notes-custom-section-fields">
                    <label>
                      <span>{t('Label (EN)', 'အမည် (EN)')}</span>
                      <input
                        maxLength={80}
                        placeholder={t('Definitions', 'Definitions')}
                        value={sec.labelEn}
                        onChange={(e) => {
                          const nextVal = e.target.value;
                          setSections((prev) =>
                            prev.map((item, idx) =>
                              idx === i
                                ? { ...item, labelEn: nextVal, key: item.touched ? item.key : toSlug(nextVal) }
                                : item,
                            ),
                          );
                        }}
                      />
                    </label>
                    <label>
                      <span>{t('Label (MY)', 'အမည် (MY)')}</span>
                      <input
                        maxLength={80}
                        placeholder="အဓိပ္ပာယ်များ"
                        value={sec.labelMy}
                        onChange={(e) => {
                          const nextVal = e.target.value;
                          setSections((prev) =>
                            prev.map((item, idx) => (idx === i ? { ...item, labelMy: nextVal } : item)),
                          );
                        }}
                      />
                    </label>
                    <label>
                      <span>{t('Key', 'Key')}</span>
                      <input
                        maxLength={32}
                        placeholder="definitions"
                        value={sec.key}
                        onChange={(e) => {
                          const nextVal = e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '');
                          setSections((prev) =>
                            prev.map((item, idx) => (idx === i ? { ...item, key: nextVal, touched: true } : item)),
                          );
                        }}
                      />
                    </label>
                  </div>
                  <div className="notes-custom-section-actions">
                    <button
                      type="button"
                      className="notes-icon-btn"
                      disabled={i === 0}
                      aria-label={t('Move section up', 'ကဏ္ဍကို အပေါ်ရွှေ့ရန်')}
                      onClick={() => moveSection(i, -1)}
                    >
                      <ArrowUp size={14} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="notes-icon-btn"
                      disabled={i === sections.length - 1}
                      aria-label={t('Move section down', 'ကဏ္ဍကို အောက်ရွှေ့ရန်')}
                      onClick={() => moveSection(i, 1)}
                    >
                      <ArrowDown size={14} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="notes-icon-btn is-danger"
                      disabled={sections.length <= 1}
                      aria-label={t('Remove section', 'ကဏ္ဍဖယ်ရန်')}
                      onClick={() => setSections((prev) => prev.filter((_, idx) => idx !== i))}
                    >
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="notes-dialog-actions notes-subject-dialog-footer">
          <div className="flex items-center gap-2 min-w-0">
            {isEdit && editing && (
              topicCount === 0 ? (
                confirmDelete ? (
                  <>
                    <span className="text-xs text-rose-700 font-medium">
                      {t('Confirm delete?', 'ဖျက်မှာ သေချာပါသလား။')}
                    </span>
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      disabled={deleting}
                      onClick={() => void handleDelete()}
                    >
                      {deleting ? t('Deleting…', 'ဖျက်နေသည်…') : t('Delete', 'ဖျက်ရန်')}
                    </Button>
                  </>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={saving || deleting}
                    onClick={() => setConfirmDelete(true)}
                  >
                    <Trash2 size={14} aria-hidden="true" />
                    <span>{t('Delete subject', 'ဘာသာရပ်ဖျက်ရန်')}</span>
                  </Button>
                )
              ) : (
                <span className="text-xs text-slate-500">
                  {t(
                    `${topicCount} topic(s) attached — set status to Archived to hide.`,
                    `အခန်း ${topicCount} ခု ရှိသဖြင့် ဖျက်၍မရပါ — ဝှက်ရန် သိမ်းထားသည် ပြောင်းပါ။`,
                  )}
                </span>
              )
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" disabled={saving || deleting} onClick={onClose}>
              {t('Cancel', 'မလုပ်တော့ပါ')}
            </Button>
            <Button type="button" disabled={saving || deleting} onClick={() => void handleSave()}>
              {saving
                ? t('Saving…', 'သိမ်းနေသည်…')
                : isEdit
                  ? t('Save subject', 'သိမ်းဆည်းရန်')
                  : t('Create subject', 'ဘာသာရပ် ဖန်တီးရန်')}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function NotesDesk({
  canWrite,
  onDirtyChange,
  search: urlSearch,
  updateSearch,
}: {
  canWrite: boolean;
  onDirtyChange: (dirty: boolean) => void;
  search?: URLSearchParams;
  updateSearch?: (changes: SearchChanges, replace?: boolean) => void;
}) {
  const { lang, localize } = useI18n();
  const t = useCallback((en: string, my: string) => (lang === 'en' ? en : my), [lang]);
  const numberFmt = useMemo(() => new Intl.NumberFormat(lang === 'my' ? 'my-MM' : 'en-US'), [lang]);
  const statusName: Record<Status, string> = {
    DRAFT: t('Draft', 'မူကြမ်း'),
    PUBLISHED: t('Published', 'ထုတ်ပြန်ပြီး'),
    ARCHIVED: t('Archived', 'သိမ်းထားသည်'),
  };

  const initialSubjectParam = urlSearch?.get('subject') ?? null;
  const initialSubject: Subject = initialSubjectParam && isBuiltInSubject(initialSubjectParam) ? initialSubjectParam : 'my';
  const initialGradeParam = urlSearch?.get('grade') ?? '';
  const initialGrade = grades.includes(initialGradeParam as (typeof grades)[number]) ? initialGradeParam : '';
  const initialTopicParam = urlSearch?.get('topic') ?? null;

  const [rows, setRows] = useState<Summary[]>([]);
  const [customSubjects, setCustomSubjects] = useState<CustomNoteSubject[]>([]);
  const [builtinCustomSections, setBuiltinCustomSections] = useState<Record<string, BuiltInSectionsRecord>>({});
  const [subjectDialogOpen, setSubjectDialogOpen] = useState(false);
  const [builtinDialogOpen, setBuiltinDialogOpen] = useState(false);
  const [addingSection, setAddingSection] = useState(false);
  const [newSectionEn, setNewSectionEn] = useState('');
  const [newSectionMy, setNewSectionMy] = useState('');
  const [savingSection, setSavingSection] = useState(false);
  const [sectionError, setSectionError] = useState('');
  const [editingSubject, setEditingSubject] = useState<CustomNoteSubject | null>(null);
  const [subject, setSubject] = useState<Subject>(initialSubject);
  const [grade, setGrade] = useState(initialGrade);
  const [sectionFilter, setSectionFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [topicSearch, setTopicSearch] = useState('');

  const subjectCatalog = useMemo<SubjectMeta[]>(() => [
    ...builtInSubjectCatalog.map((meta) => ({
      ...meta,
      sections: [...meta.sections, ...(builtinCustomSections[meta.key]?.sections ?? [])],
    })),
    ...customSubjects.map((cs) => ({
      key: cs.key,
      titleEn: cs.titleEn,
      titleMy: cs.titleMy,
      sections: cs.sections,
      custom: cs,
    })),
  ], [customSubjects, builtinCustomSections]);

  const subjectMap = useMemo(() => {
    const map = new Map<string, SubjectMeta>();
    for (const meta of subjectCatalog) map.set(meta.key, meta);
    return map;
  }, [subjectCatalog]);

  const subjectTitleOf = useCallback((subjectKey: string) => {
    const meta = subjectMap.get(subjectKey);
    if (!meta) return subjectKey;
    return lang === 'en' ? meta.titleEn : meta.titleMy;
  }, [subjectMap, lang]);

  const sectionLabelOf = useCallback((subjectKey: string, sectionKey: string) => {
    const meta = subjectMap.get(subjectKey);
    const sec = meta?.sections.find((s) => s.key === sectionKey);
    if (sec) return lang === 'en' ? sec.labelEn : sec.labelMy;
    if (Object.hasOwn(builtInSections, sectionKey)) {
      const pair = builtInSections[sectionKey as BuiltInSection];
      return lang === 'en' ? pair[0] : pair[1];
    }
    return sectionKey;
  }, [subjectMap, lang]);

  const sectionSearchTermsOf = useCallback((subjectKey: string, sectionKey: string): string[] => {
    const meta = subjectMap.get(subjectKey);
    const sec = meta?.sections.find((s) => s.key === sectionKey);
    if (sec) return [sec.labelEn, sec.labelMy, sec.key];
    if (Object.hasOwn(builtInSections, sectionKey)) {
      return [...builtInSections[sectionKey as BuiltInSection], sectionKey];
    }
    return [sectionKey];
  }, [subjectMap]);

  const sectionsForSubject = useCallback((subjectKey: string): CustomNoteSection[] => {
    return subjectMap.get(subjectKey)?.sections ?? [];
  }, [subjectMap]);

  const [selected, setSelected] = useState<Detail>();
  const [note, setNote] = useState<Note>();
  const [loadingList, setLoadingList] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);

  const [error, setError] = useState('');
  const [errorIsConflict, setErrorIsConflict] = useState(false);
  const [notice, setNotice] = useState('');
  const [invalidTarget, setInvalidTarget] = useState<InvalidTarget | null>(null);
  const [preview, setPreview] = useState(false);
  const [readingExpanded, setReadingExpanded] = useState(false);
  const [draggingImage, setDraggingImage] = useState(false);
  const [mobileView, setMobileView] = useState<'list' | 'editor'>(initialTopicParam ? 'editor' : 'list');
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);

  const [cardSearch, setCardSearch] = useState('');
  const [cardsPerPage, setCardsPerPage] = useState<number>(10);
  const [cardPage, setCardPage] = useState(0);
  const [editingIndex, setEditingIndex] = useState<number>();
  const [focusCardIndex, setFocusCardIndex] = useState<number | null>(null);
  const [focusPictureIndex, setFocusPictureIndex] = useState<number | null>(null);

  const fileRef = useRef<HTMLInputElement>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const readingRef = useRef<HTMLTextAreaElement>(null);
  const detailAbortRef = useRef<AbortController | null>(null);
  const cardPromptRefs = useRef(new Map<number, HTMLTextAreaElement>());
  const pictureCaptionRefs = useRef(new Map<number, HTMLInputElement>());
  const updateSearchRef = useRef(updateSearch);
  updateSearchRef.current = updateSearch;

  const dirty = useMemo(() => {
    if (!note) return false;
    if (!selected) return isNoteNonEmpty(note);
    return note !== selected.working;
  }, [note, selected]);

  useEffect(() => {
    onDirtyChange(dirty);
    const warn = (event: BeforeUnloadEvent) => {
      if (dirty) event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
      onDirtyChange(false);
    };
  }, [dirty, onDirtyChange]);

  const syncUrl = useCallback((nextSubject: Subject, nextTopic?: string | null, nextGrade?: string) => {
    updateSearchRef.current?.(
      {
        subject: nextSubject === 'my' && !nextTopic && !nextGrade ? undefined : nextSubject,
        topic: nextTopic || undefined,
        grade: nextGrade || undefined,
      },
      true,
    );
  }, []);

  const applyDetail = useCallback((detail?: Detail, nextReadingOpen?: boolean) => {
    setEditingIndex(undefined);
    setSelected(detail);
    setNote(detail?.working);
    setCardSearch('');
    setCardPage(0);
    setPreview(false);
    setInvalidTarget(null);
    setError('');
    setErrorIsConflict(false);
    setNotice('');
    if (detail) {
      const sec = sectionOf(detail.working.group);
      setReadingExpanded(nextReadingOpen ?? (sec === 'dialogues' || detail.working.noteBlocks.length > 0));
    } else {
      setReadingExpanded(nextReadingOpen ?? false);
    }
  }, []);

  const loadTopic = useCallback(
    async (id: string, nextSubject?: Subject, switchMobile = true) => {
      detailAbortRef.current?.abort();
      const controller = new AbortController();
      detailAbortRef.current = controller;
      setLoadingDetail(true);
      setError('');
      setNotice('');
      if (switchMobile) setMobileView('editor');
      try {
        const detail = await api<Detail>(`${endpoint}/${id}`, { signal: controller.signal });
        if (controller.signal.aborted) return;
        const resolvedSubject = subjectOf(detail.group);
        applyDetail(detail);
        syncUrl(nextSubject ?? resolvedSubject, detail.id, grade);
        if (nextSubject && nextSubject !== resolvedSubject) {
          setSubject(resolvedSubject);
        }
      } catch (e) {
        if (!controller.signal.aborted) {
          setError(message(e));
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoadingDetail(false);
        }
      }
    },
    [applyDetail, grade, syncUrl],
  );

  const loadList = useCallback(async (signal?: AbortSignal) => {
    setLoadingList(true);
    setError('');
    try {
      const [entries, fetchedSubjects, fetchedBuiltin] = await Promise.all([
        api<Summary[]>(endpoint, { signal }),
        api<CustomNoteSubject[]>(subjectsEndpoint, { signal }).catch(() => [] as CustomNoteSubject[]),
        api<Record<string, BuiltInSectionsRecord>>(builtinSectionsEndpoint, { signal }).catch(() => ({} as Record<string, BuiltInSectionsRecord>)),
      ]);
      if (signal?.aborted) return undefined;
      setRows(entries);
      setCustomSubjects(fetchedSubjects);
      setBuiltinCustomSections(fetchedBuiltin);
      return { entries, fetchedSubjects };
    } catch (e) {
      if (!signal?.aborted) setError(message(e));
      return undefined;
    } finally {
      if (!signal?.aborted) setLoadingList(false);
    }
  }, []);

  // Initial load with URL deep-link support
  useEffect(() => {
    const controller = new AbortController();
    void loadList(controller.signal).then(async (result) => {
      if (!result || controller.signal.aborted) return;
      const { entries, fetchedSubjects } = result;
      const desiredSubject =
        initialSubjectParam &&
        (isBuiltInSubject(initialSubjectParam) || fetchedSubjects.some((cs) => cs.key === initialSubjectParam))
          ? initialSubjectParam
          : initialSubject;
      if (desiredSubject !== initialSubject) setSubject(desiredSubject);

      const targetId = initialTopicParam;
      if (targetId && entries.some((r) => r.id === targetId)) {
        const match = entries.find((r) => r.id === targetId)!;
        const matchSubject = subjectOf(match.group);
        setSubject(matchSubject);
        await loadTopic(targetId, matchSubject, true);
        return;
      }
      const isDesktop = window.innerWidth > 1050;
      if (isDesktop) {
        const first = entries.find(
          (r) => subjectOf(r.group) === desiredSubject && (!initialGrade || r.group.startsWith(initialGrade)),
        ) ?? entries.find((r) => subjectOf(r.group) === desiredSubject);
        if (first) {
          await loadTopic(first.id, desiredSubject, true);
        }
      }
    });
    return () => {
      controller.abort();
      detailAbortRef.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const guardUnsaved = useCallback(
    (action: () => void) => {
      if (!dirty) {
        action();
        return;
      }
      setConfirmState({
        title: t('Discard unsaved edits?', 'မသိမ်းရသေးသော ပြင်ဆင်ချက်များကို ဖျက်မလား။'),
        description: t(
          'You have unsaved changes in the open note. Continuing will discard them.',
          'လက်ရှိဖွင့်ထားသော မှတ်စုတွင် မသိမ်းရသေးသော ပြင်ဆင်ချက်များ ရှိနေပါသည်။ ဆက်လုပ်ပါက ထိုပြင်ဆင်ချက်များ ပျက်သွားပါမည်။',
        ),
        summary: note?.title.trim() || undefined,
        confirmLabel: t('Discard & continue', 'ဖျက်ပြီး ဆက်လုပ်ရန်'),
        tone: 'destructive',
        onConfirm: action,
      });
    },
    [dirty, note?.title, t],
  );

  // Focus newly added card prompt after pagination renders
  useEffect(() => {
    if (focusCardIndex === null) return;
    const el = cardPromptRefs.current.get(focusCardIndex);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.focus();
      setFocusCardIndex(null);
    }
  }, [focusCardIndex, cardPage, note?.items.length]);

  // Focus invalid picture caption input when validation jumps to it
  useEffect(() => {
    if (focusPictureIndex === null) return;
    const el = pictureCaptionRefs.current.get(focusPictureIndex);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.focus();
      setFocusPictureIndex(null);
    }
  }, [focusPictureIndex, note?.pictures.length]);

  // Derived subject stats
  const subjectStats = useMemo(() => {
    const counts: Record<string, { total: number; draft: number; published: number; archived: number }> = {};
    for (const meta of subjectCatalog) {
      counts[meta.key] = { total: 0, draft: 0, published: 0, archived: 0 };
    }
    for (const r of rows) {
      const s = subjectOf(r.group);
      const bucket = counts[s] ?? (counts[s] = { total: 0, draft: 0, published: 0, archived: 0 });
      bucket.total += 1;
      if (r.status === 'DRAFT') bucket.draft += 1;
      else if (r.status === 'PUBLISHED') bucket.published += 1;
      else if (r.status === 'ARCHIVED') bucket.archived += 1;
    }
    return counts;
  }, [rows, subjectCatalog]);

  const currentStats = subjectStats[subject] ?? { total: 0, draft: 0, published: 0, archived: 0 };
  const currentSubjectMeta = subjectMap.get(subject);
  const validSubjectSections = sectionsForSubject(subject);

  const visible = useMemo(() => {
    const q = topicSearch.toLowerCase().trim();
    return rows.filter((r) => {
      const rowSubject = subjectOf(r.group);
      const rowSection = sectionOf(r.group);
      if (rowSubject !== subject) return false;
      if (grade && !r.group.startsWith(grade)) return false;
      if (sectionFilter && rowSection !== sectionFilter) return false;
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      if (!q) return true;
      const haystack = [
        r.title,
        ...sectionSearchTermsOf(rowSubject, rowSection),
        gradeOf(r.group),
        statusName[r.status],
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [rows, subject, grade, sectionFilter, statusFilter, topicSearch, statusName, sectionSearchTermsOf]);

  const hasActiveFilters = !!(topicSearch.trim() || grade || sectionFilter || statusFilter !== 'ALL');

  const change = useCallback((patch: Partial<Note>) => {
    setNote((prev) => (prev ? { ...prev, ...patch } : prev));
    setNotice('');
    setInvalidTarget(null);
  }, []);

  const targetSubject = note ? subjectOf(note.group) : subject;
  const targetSections = sectionsForSubject(targetSubject);
  const level = note ? gradeOf(note.group) : grade || 'G10';
  const type: Section = note ? sectionOf(note.group) : (validSubjectSections[0]?.key ?? 'definitions');

  const indexedCards = useMemo(() => {
    if (!note) return [];
    const q = cardSearch.trim().toLowerCase();
    return note.items
      .map((item, index) => ({ ...item, index }))
      .filter(({ q: prompt, a: answer, index }) =>
        index === editingIndex || !q || `${prompt} ${answer}`.toLowerCase().includes(q),
      );
  }, [note, cardSearch, editingIndex]);

  const totalCardPages = Math.max(1, Math.ceil(indexedCards.length / cardsPerPage));
  const currentCardPage = Math.min(cardPage, totalCardPages - 1);
  const pageCards = indexedCards.slice(
    currentCardPage * cardsPerPage,
    (currentCardPage + 1) * cardsPerPage,
  );

  const incompleteCards = useMemo(() => {
    if (!note) return [];
    const bad: number[] = [];
    note.items.forEach((item, idx) => {
      if (!item.q.trim() || !item.a.trim()) bad.push(idx);
    });
    return bad;
  }, [note]);

  const nonEmptyReadingLines = useMemo(
    () => (note ? note.noteBlocks.filter((b) => b.text.trim().length > 0).length : 0),
    [note],
  );

  const placedImageIndices = useMemo(() => {
    const placed = new Set<number>();
    if (!note) return placed;
    for (const block of note.noteBlocks) {
      const idx = parseInlineImageMarker(block.text, note.pictures.length);
      if (idx !== null) placed.add(idx);
    }
    return placed;
  }, [note]);

  const textPayloadBytes = useMemo(() => {
    if (!note) return 0;
    const textOnly = {
      title: note.title,
      group: note.group,
      items: note.items,
      noteBlocks: note.noteBlocks.filter((b) => b.text.trim().length > 0),
      pictures: [],
    };
    return new TextEncoder().encode(JSON.stringify(textOnly)).length;
  }, [note]);

  const isConflictError = errorIsConflict || /reload|409|conflict/i.test(error);

  const jumpToCard = useCallback(
    (index: number, focus = true) => {
      setCardSearch('');
      setEditingIndex(undefined);
      setCardPage(Math.floor(index / cardsPerPage));
      if (focus) setFocusCardIndex(index);
    },
    [cardsPerPage],
  );

  function selectSubject(next: Subject) {
    if (next === subject) return;
    guardUnsaved(() => {
      setSubject(next);
      setGrade('');
      setSectionFilter('');
      setStatusFilter('ALL');
      setTopicSearch('');
      const isDesktop = window.innerWidth > 1050;
      if (isDesktop) {
        const first = rows.find((r) => subjectOf(r.group) === next);
        if (first) {
          void loadTopic(first.id, next, true);
        } else {
          applyDetail(undefined);
          syncUrl(next, null, '');
        }
      } else {
        applyDetail(undefined);
        setMobileView('list');
        syncUrl(next, null, '');
      }
    });
  }

  function createNote() {
    guardUnsaved(() => {
      const firstSection = validSubjectSections[0]?.key ?? 'definitions';
      const nextGroup = groupOf(grade || 'G10', subject, firstSection);
      applyDetail(undefined, firstSection === 'dialogues');
      setNote({
        group: nextGroup,
        title: '',
        noteBlocks: [],
        items: [],
        pictures: [],
      });
      setMobileView('editor');
      syncUrl(subject, null, grade);
      requestAnimationFrame(() => titleInputRef.current?.focus());
    });
  }

  function clearCatalogFilters() {
    setTopicSearch('');
    setGrade('');
    setSectionFilter('');
    setStatusFilter('ALL');
  }

  function validateNote(working: Note): InvalidTarget | null {
    if (!working.title.trim()) {
      setError(t('Enter a topic title before saving.', 'မသိမ်းမီ အခန်းခေါင်းစဉ် ထည့်ပါ။'));
      return { kind: 'title' };
    }
    if (!(working.items.length || working.noteBlocks.length || working.pictures.length)) {
      setError(
        t(
          'Add at least one reading note line, image, or study card.',
          'ဖတ်ရန် စာသား၊ ပုံ သို့မဟုတ် လေ့လာရန်ကတ် အနည်းဆုံးတစ်ခု ထည့်ပါ။',
        ),
      );
      return null;
    }
    if (working.noteBlocks.length > maxReadingLines || working.noteBlocks.some((b) => b.text.length > 4000)) {
      setError(
        t(
          `Use up to ${maxReadingLines} lines of 4,000 characters each.`,
          `စာကြောင်း ${numberFmt.format(maxReadingLines)} အထိ တစ်ကြောင်းလျှင် စာလုံး ၄,၀၀၀ အထိ ရေးပါ။`,
        ),
      );
      return { kind: 'reading' };
    }
    const badPic = working.pictures.findIndex((p) => !p.caption.trim());
    if (badPic >= 0) {
      setError(t(`Add a caption for image ${badPic + 1}.`, `ပုံ ${numberFmt.format(badPic + 1)} အတွက် ရှင်းလင်းချက် ထည့်ပါ။`));
      return { kind: 'picture', index: badPic };
    }
    const badCard = working.items.findIndex((item) => !item.q.trim() || !item.a.trim());
    if (badCard >= 0) {
      setError(
        t(
          `Complete both sides of card ${badCard + 1}.`,
          `ကတ် ${numberFmt.format(badCard + 1)} ၏ နှစ်ဖက်လုံး ဖြည့်ပါ။`,
        ),
      );
      return { kind: 'card', index: badCard };
    }
    if (textPayloadBytes > maxTextBytes) {
      setError(t('Note text exceeds 256 KiB. Split it into smaller topics.', 'မှတ်စုစာသားသည် 256 KiB ထက် ကျော်လွန်နေပါသည်။ အခန်းငယ်များအဖြစ် ခွဲပါ။'));
      return null;
    }
    return null;
  }

  const performSave = useCallback(
    async (status: Status, working: Note) => {
      setSaving(true);
      setError('');
      setErrorIsConflict(false);
      setNotice('');
      try {
        const savedDetail = await api<Detail>(endpoint, {
          method: 'POST',
          body: {
            id: selected?.id,
            version: selected?.version ?? 0,
            status,
            note: working,
          },
        });
        const { working: _w, ...summary } = savedDetail;
        setRows((old) =>
          selected ? old.map((r) => (r.id === selected.id ? summary : r)) : [...old, summary],
        );
        const savedSubject = subjectOf(savedDetail.group);
        const savedGrade = gradeOf(savedDetail.group);
        setSubject(savedSubject);
        if (grade && grade !== savedGrade) setGrade(savedGrade);
        if (sectionFilter && sectionFilter !== sectionOf(savedDetail.group)) setSectionFilter('');
        if (statusFilter !== 'ALL' && statusFilter !== status) setStatusFilter('ALL');
        setTopicSearch('');
        applyDetail(savedDetail);
        syncUrl(savedSubject, savedDetail.id, grade ? savedGrade : '');
        const msg =
          status === 'PUBLISHED'
            ? t('Published', 'ထုတ်ပြန်ပြီးပါပြီ')
            : status === 'ARCHIVED'
              ? t('Archived', 'သိမ်းထားပြီးပါပြီ')
              : t('Draft saved', 'မူကြမ်း သိမ်းပြီးပါပြီ');
        setNotice(`${msg} · v${savedDetail.version}`);
      } catch (e) {
        const conflict = e instanceof ApiError && e.status === 409;
        setErrorIsConflict(conflict);
        setError(
          conflict
            ? t(
                'This note was changed by another editor. Reload the latest version before saving.',
                'ဤမှတ်စုကို အခြားသူတစ်ဦး ပြင်ဆင်ထားပါသည်။ မသိမ်းမီ နောက်ဆုံးမူကို ပြန်ယူပါ။',
              )
            : localize(message(e)),
        );
      } finally {
        setSaving(false);
      }
    },
    [applyDetail, grade, localize, sectionFilter, selected, statusFilter, syncUrl, t],
  );

  function requestSave(status: Status) {
    if (!note || saving || !canWrite) return;
    const working: Note = {
      title: note.title,
      group: note.group,
      items: note.items.map(({ q, a }) => ({ q, a })),
      noteBlocks: note.noteBlocks.filter((b) => b.text.trim().length > 0).map(({ type: bt, text }) => ({ type: bt, text })),
      pictures: note.pictures.map(({ data, caption }) => ({ data, caption })),
    };
    const bad = validateNote(working);
    if (bad) {
      setInvalidTarget(bad);
      setPreview(false);
      if (bad.kind === 'title') {
        requestAnimationFrame(() => titleInputRef.current?.focus());
      } else if (bad.kind === 'reading') {
        setReadingExpanded(true);
        requestAnimationFrame(() => readingRef.current?.focus());
      } else if (bad.kind === 'picture') {
        setFocusPictureIndex(bad.index);
      } else if (bad.kind === 'card') {
        jumpToCard(bad.index, true);
      }
      return;
    }

    if (status === 'DRAFT') {
      void performSave('DRAFT', working);
      return;
    }

    if (status === 'PUBLISHED') {
      const restoring = selected?.status === 'ARCHIVED';
      setConfirmState({
        title: restoring
          ? t('Restore and publish this topic?', 'ဤအခန်းကို ပြန်လည်ထုတ်ပြန်မလား။')
          : t('Publish this topic to learners?', 'ဤအခန်းကို သင်ယူသူများထံ ထုတ်ပြန်မလား။'),
        description: restoring
          ? t(
              'Learners will see this topic again on their next offline sync.',
              'နောက်တစ်ကြိမ် sync လုပ်ချိန်တွင် သင်ယူသူများ ဤအခန်းကို ပြန်မြင်ရပါမည်။',
            )
          : t(
              'Changes become visible to learners after their next sync.',
              'နောက်တစ်ကြိမ် sync လုပ်ချိန်တွင် သင်ယူသူများထံ ပြောင်းလဲမှုများ ပေါ်လာပါမည်။',
            ),
        summary: `${working.title.trim()} · ${gradeOf(working.group)} · ${sectionLabelOf(subjectOf(working.group), sectionOf(working.group))} · ${t(`${working.items.length} cards`, `ကတ် ${numberFmt.format(working.items.length)} ခု`)}`,
        confirmLabel: restoring ? t('Restore & publish', 'ပြန်ဖွင့်ပြီး ထုတ်ပြန်ရန်') : t('Publish', 'ထုတ်ပြန်ရန်'),
        tone: 'default',
        onConfirm: () => {
          void performSave('PUBLISHED', working);
        },
      });
      return;
    }

    if (status === 'ARCHIVED') {
      setConfirmState({
        title: t('Archive this topic?', 'ဤအခန်းကို သိမ်းထားမလား။'),
        description: t(
          'This topic will be hidden from learner devices on their next sync. You can select it later and publish again to restore it.',
          'နောက်တစ်ကြိမ် sync လုပ်ချိန်တွင် သင်ယူသူများထံမှ ဤအခန်းကို ဖယ်ရှားပါမည်။ နောက်ပိုင်းတွင် ပြန်ရွေးပြီး ထုတ်ပြန်ခြင်းဖြင့် ပြန်ဖွင့်နိုင်ပါသည်။',
        ),
        summary: working.title.trim(),
        confirmLabel: t('Archive topic', 'အခန်းကို သိမ်းထားရန်'),
        tone: 'destructive',
        onConfirm: () => {
          void performSave('ARCHIVED', working);
        },
      });
    }
  }

  function handleDiscard() {
    if (!selected || !dirty) return;
    setConfirmState({
      title: t('Discard unsaved edits?', 'မသိမ်းရသေးသော ပြင်ဆင်ချက်များကို ဖျက်မလား။'),
      description: t(
        'Restore this note to the last saved version from the server.',
        'ဤမှတ်စုကို နောက်ဆုံးသိမ်းထားသော အခြေအနေသို့ ပြန်ပြောင်းပါမည်။',
      ),
      summary: selected.title,
      confirmLabel: t('Discard edits', 'ပြင်ဆင်ချက်များ ဖျက်ရန်'),
      tone: 'destructive',
      onConfirm: () => applyDetail(selected),
    });
  }

  // Keyboard shortcut: Ctrl+S / Cmd+S saves draft
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        if (canWrite && dirty && !saving && !preview && note) {
          event.preventDefault();
          requestSave('DRAFT');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  function addImageFile(image: File) {
    if (!note || !canWrite) return;
    if (note.pictures.length >= maxImages) {
      setError(t(`Up to ${maxImages} images per topic.`, `အခန်းတစ်ခုလျှင် ပုံ ${numberFmt.format(maxImages)} ပုံအထိသာ ထည့်နိုင်ပါသည်။`));
      return;
    }
    if (image.size > maxImageBytes || !['image/png', 'image/jpeg', 'image/webp'].includes(image.type)) {
      setError(t('Choose a PNG, JPEG or WebP image up to 1 MiB.', '၁ MiB အထိ PNG၊ JPEG သို့မဟုတ် WebP ပုံကို ရွေးပါ။'));
      return;
    }
    const reader = new FileReader();
    setUploadingImage(true);
    setError('');
    reader.onload = () => {
      const nextIndex = note.pictures.length;
      change({ pictures: [...note.pictures, { data: String(reader.result), caption: '' }] });
      setFocusPictureIndex(nextIndex);
    };
    reader.onerror = () => setError(t('Cannot read the image file.', 'ပုံဖိုင်ကို ဖတ်မရပါ။'));
    reader.onloadend = () => setUploadingImage(false);
    reader.readAsDataURL(image);
  }

  function handleDropImage(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDraggingImage(false);
    if (!canWrite || uploadingImage) return;
    const dropped = event.dataTransfer.files?.[0];
    if (dropped) addImageFile(dropped);
  }

  function movePicture(index: number, delta: number) {
    if (!note) return;
    const dest = index + delta;
    if (dest < 0 || dest >= note.pictures.length) return;
    const next = note.pictures.slice();
    const [moved] = next.splice(index, 1);
    next.splice(dest, 0, moved!);
    const nextBlocks = rewriteImageMarkersOnSwap(note.noteBlocks, note.pictures.length, index, dest);
    change({ pictures: next, noteBlocks: nextBlocks });
  }

  function insertImageInNote(pictureIndex: number) {
    if (!note || !canWrite) return;
    const marker = `[image:${pictureIndex + 1}]`;
    setReadingExpanded(true);
    const textarea = readingRef.current;
    const currentText = note.noteBlocks.map((b) => b.text).join('\n');
    let nextText: string;
    let cursorAfter: number;
    if (textarea && document.activeElement === textarea) {
      const start = textarea.selectionStart ?? currentText.length;
      const end = textarea.selectionEnd ?? start;
      const before = currentText.slice(0, start);
      const after = currentText.slice(end);
      const prefix = before.length > 0 && !before.endsWith('\n') ? '\n' : '';
      const suffix = after.length > 0 && !after.startsWith('\n') ? '\n' : '';
      const insertion = `${prefix}${marker}${suffix}`;
      nextText = before + insertion + after;
      cursorAfter = before.length + insertion.length;
    } else {
      const trimmedEnd = currentText.length > 0 && !currentText.endsWith('\n') ? '\n' : '';
      nextText = `${currentText}${trimmedEnd}${marker}`;
      cursorAfter = nextText.length;
    }
    const nextLines = nextText.split('\n');
    const nextBlocks = nextLines.map((lineText, idx) => ({
      type: note.noteBlocks[idx]?.type ?? 'paragraph',
      text: lineText,
    }));
    change({ noteBlocks: nextBlocks });
    setNotice(
      t(
        `Inserted ${marker} into the reading note. Move that line anywhere you want the image to appear.`,
        `${marker} ကို စာသားထဲသို့ ထည့်ပြီးပါပြီ။ ပုံပေါ်စေချင်သော နေရာသို့ ထိုစာကြောင်းကို ရွှေ့နိုင်ပါသည်။`,
      ),
    );
    requestAnimationFrame(() => {
      const el = readingRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(cursorAfter, cursorAfter);
    });
  }

  async function handleAddQuickSection() {
    if (!note || savingSection) return;
    const labelEn = (newSectionEn.trim() || newSectionMy.trim()).slice(0, 80);
    const labelMy = (newSectionMy.trim() || newSectionEn.trim()).slice(0, 80);
    if (!labelEn) {
      setSectionError(t('Enter a section name first.', 'ကဏ္ဍအမည် ထည့်ပါ။'));
      return;
    }
    setSavingSection(true);
    setSectionError('');
    try {
      const isBuiltIn = isBuiltInSubject(targetSubject);
      if (isBuiltIn) {
        const record = builtinCustomSections[targetSubject] ?? { version: 0, sections: [] };
        if (record.sections.length >= maxCustomSections) {
          setSectionError(t(`Up to ${maxCustomSections} custom sections per subject.`, `ဘာသာရပ်တစ်ခုလျှင် ကိုယ်ပိုင်ကဏ္ဍ ${maxCustomSections} ခုအထိသာ ထည့်နိုင်ပါသည်။`));
          return;
        }
        const defaultSecs = builtInSubjectCatalog.find((m) => m.key === targetSubject)?.sections ?? [];
        const usedKeys = new Set([
          ...defaultSecs.map((s) => s.key),
          ...record.sections.map((s) => s.key),
          'grammar',
          ...(targetSubject === 'my' ? [...reservedSubjectKeys] : []),
        ]);
        const newKey = slugForSection(labelEn, labelMy, usedKeys);
        const nextSections = [...record.sections, { key: newKey, labelEn, labelMy }];
        const saved = await api<{ key: string; version: number; sections: CustomNoteSection[] }>(
          `${builtinSectionsEndpoint}/${targetSubject}`,
          { method: 'PUT', body: { version: record.version, sections: nextSections } },
        );
        setBuiltinCustomSections((prev) => ({
          ...prev,
          [targetSubject]: { version: saved.version, sections: saved.sections },
        }));
        change({ group: groupOf(level, targetSubject, newKey) });
      } else {
        const customMeta = subjectMap.get(targetSubject)?.custom;
        if (!customMeta) {
          setSectionError(t('Reload subjects and try again.', 'ဘာသာရပ်များကို ပြန်ဖွင့်ပြီး ထပ်စမ်းပါ။'));
          return;
        }
        if (customMeta.sections.length >= maxCustomSections) {
          setSectionError(t(`Up to ${maxCustomSections} sections per subject.`, `ဘာသာရပ်တစ်ခုလျှင် ကဏ္ဍ ${maxCustomSections} ခုအထိသာ ထည့်နိုင်ပါသည်။`));
          return;
        }
        const usedKeys = new Set([...customMeta.sections.map((s) => s.key), 'grammar']);
        const newKey = slugForSection(labelEn, labelMy, usedKeys);
        const nextSections = [...customMeta.sections, { key: newKey, labelEn, labelMy }];
        const saved = await api<CustomNoteSubject>(`${subjectsEndpoint}/${customMeta.key}`, {
          method: 'PATCH',
          body: {
            version: customMeta.version,
            titleEn: customMeta.titleEn,
            titleMy: customMeta.titleMy,
            subtitleEn: customMeta.subtitleEn,
            subtitleMy: customMeta.subtitleMy,
            sections: nextSections,
            status: customMeta.status,
            sortOrder: customMeta.sortOrder,
          },
        });
        setCustomSubjects((prev) => prev.map((item) => (item.key === saved.key ? saved : item)));
        change({ group: groupOf(level, targetSubject, newKey) });
      }
      setAddingSection(false);
      setNewSectionEn('');
      setNewSectionMy('');
      setNotice(t(`Added section "${labelEn}".`, `"${labelMy}" ကဏ္ဍကို ထည့်ပြီးပါပြီ။`));
    } catch (e) {
      setSectionError(message(e));
    } finally {
      setSavingSection(false);
    }
  }

  function moveCard(index: number, delta: number) {
    if (!note) return;
    const dest = index + delta;
    if (dest < 0 || dest >= note.items.length) return;
    const next = note.items.slice();
    const [moved] = next.splice(index, 1);
    next.splice(dest, 0, moved!);
    change({ items: next });
    setEditingIndex(dest);
    if (!cardSearch.trim()) {
      setCardPage(Math.floor(dest / cardsPerPage));
    }
  }

  function insertCardAt(position: number) {
    if (!note || note.items.length >= maxCards) return;
    const next = note.items.slice();
    next.splice(position, 0, { q: '', a: '' });
    change({ items: next });
    setCardSearch('');
    setEditingIndex(position);
    setCardPage(Math.floor(position / cardsPerPage));
    setFocusCardIndex(position);
  }

  function removeCard(index: number) {
    if (!note) return;
    const next = note.items.filter((_, i) => i !== index);
    change({ items: next });
    if (editingIndex === index) setEditingIndex(undefined);
    else if (editingIndex !== undefined && editingIndex > index) setEditingIndex(editingIndex - 1);
  }

  function handleReadingChange(rawValue: string) {
    if (!note) return;
    const lines = rawValue.split('\n');
    const nextBlocks = lines.map((text, idx) => ({
      type: note.noteBlocks[idx]?.type ?? 'paragraph',
      text,
    }));
    change({ noteBlocks: nextBlocks });
  }

  const cardSectionCopy = (() => {
    if (type === 'formulas') {
      return {
        heading: t('Formulas', 'ပုံသေနည်းများ'),
        prompt: t('Formula name or prompt', 'ပုံသေနည်းအမည် သို့မဟုတ် မေးခွန်း'),
        answer: t('Formula (LaTeX $...$ supported)', 'ပုံသေနည်း (LaTeX $...$ သုံးနိုင်သည်)'),
      };
    }
    if (type === 'definitions') {
      return {
        heading: t('Definitions', 'အဓိပ္ပာယ်ဖွင့်ဆိုချက်များ'),
        prompt: t('Term', 'ဝေါဟာရ'),
        answer: t('Definition', 'အဓိပ္ပာယ်ဖွင့်ဆိုချက်'),
      };
    }
    if (type === 'figures') {
      return {
        heading: t('Figures of speech · အလင်္ကာ', 'အလင်္ကာ'),
        prompt: t('Expression or line', 'စကားရပ် သို့မဟုတ် ကဗျာပါဒ'),
        answer: t('Explanation', 'ရှင်းလင်းချက်'),
      };
    }
    if (type === 'qa') {
      return {
        heading: t('Q&A', 'အမေးအဖြေ'),
        prompt: t('Question', 'မေးခွန်း'),
        answer: t('Answer', 'အဖြေ'),
      };
    }
    if (targetSubject === 'my') {
      return {
        heading: t('Vocabulary · ခက်ဆစ်', 'ခက်ဆစ်'),
        prompt: t('Word / Term', 'စကားလုံး'),
        answer: t('Meaning', 'အဓိပ္ပာယ်'),
      };
    }
    return {
      heading: t('Study cards', 'လေ့လာရန်ကတ်များ'),
      prompt: t('Term or prompt', 'စကားလုံး သို့မဟုတ် မေးခွန်း'),
      answer: t('Meaning or answer', 'အဓိပ္ပာယ် သို့မဟုတ် အဖြေ'),
    };
  })();

  const fromCard = indexedCards.length === 0 ? 0 : currentCardPage * cardsPerPage + 1;
  const toCard = Math.min(indexedCards.length, (currentCardPage + 1) * cardsPerPage);
  const readingTooLong =
    nonEmptyReadingLines > maxReadingLines ||
    (note?.noteBlocks.some((b) => b.text.length > 4000) ?? false);
  const payloadNearLimit = textPayloadBytes >= warnTextBytes;

  return (
    <div className="notes-desk text-ink">
      {/* Top Subject Bar */}
      <div className="notes-subject-bar">
        <div className="notes-subject-pills" role="tablist" aria-label={t('Subjects', 'ဘာသာရပ်များ')}>
          {subjectCatalog.map((meta) => {
            const s = meta.key;
            const stat = subjectStats[s] ?? { total: 0, draft: 0, published: 0, archived: 0 };
            const active = subject === s;
            const customStatus = meta.custom?.status;
            return (
              <button
                key={s}
                type="button"
                role="tab"
                aria-selected={active}
                className={`notes-subject-pill ${active ? 'is-active' : ''}`}
                onClick={() => selectSubject(s)}
              >
                <span>{lang === 'en' ? meta.titleEn : meta.titleMy}</span>
                <span className="notes-subject-count">{numberFmt.format(stat.total)}</span>
                {customStatus && customStatus !== 'PUBLISHED' && (
                  <span className="notes-subject-status-tag">
                    {customStatus === 'DRAFT' ? t('Draft', 'မူကြမ်း') : t('Archived', 'သိမ်းပြီး')}
                  </span>
                )}
                {stat.draft > 0 && (
                  <span
                    className="notes-subject-draft-dot"
                    title={t(`${stat.draft} draft`, `မူကြမ်း ${numberFmt.format(stat.draft)}`)}
                    aria-label={t(`${stat.draft} draft`, `မူကြမ်း ${numberFmt.format(stat.draft)}`)}
                  />
                )}
              </button>
            );
          })}
        </div>

        {canWrite && (
          <div className="notes-subject-bar-actions">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setEditingSubject(null);
                setSubjectDialogOpen(true);
              }}
            >
              <FolderPlus size={15} aria-hidden="true" />
              <span>{t('Add subject', 'ဘာသာရပ်အသစ်')}</span>
            </Button>
            <Button
              type="button"
              size="sm"
              className="notes-new-btn"
              disabled={!validSubjectSections.length}
              onClick={createNote}
            >
              <Plus size={16} aria-hidden="true" />
              <span>{t('New note', 'မှတ်စုအသစ်')}</span>
            </Button>
          </div>
        )}
      </div>

      {/* Main Master-Detail Layout */}
      <div className={`notes-columns ${mobileView === 'editor' ? 'is-mobile-editor' : 'is-mobile-list'}`}>
        {/* Left Topic Catalog Sidebar */}
        <aside className="notes-sidebar" aria-label={t('Topic list', 'အခန်းစာရင်း')}>
          <div className="notes-sidebar-head">
            <div className="min-w-0">
              <strong className="notes-sidebar-title">
                {subject === 'my' ? t('Myanmar · ခက်ဆစ်', 'မြန်မာစာ · ခက်ဆစ်') : subjectTitleOf(subject)}
              </strong>
              <span className="notes-sidebar-count">
                {hasActiveFilters
                  ? `${numberFmt.format(visible.length)} / ${numberFmt.format(currentStats.total)}`
                  : numberFmt.format(currentStats.total)}
              </span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {canWrite && currentSubjectMeta && (
                <button
                  type="button"
                  className="notes-icon-btn"
                  onClick={() => {
                    if (currentSubjectMeta.custom) {
                      setEditingSubject({
                        ...currentSubjectMeta.custom,
                        topicCount: currentStats.total,
                      });
                      setSubjectDialogOpen(true);
                    } else {
                      setBuiltinDialogOpen(true);
                    }
                  }}
                  title={
                    currentSubjectMeta.custom
                      ? t('Edit custom subject', 'ဘာသာရပ် ပြင်ရန်')
                      : t('Manage custom sections', 'ကိုယ်ပိုင်ကဏ္ဍများ စီမံရန်')
                  }
                  aria-label={
                    currentSubjectMeta.custom
                      ? t('Edit custom subject', 'ဘာသာရပ် ပြင်ရန်')
                      : t('Manage custom sections', 'ကိုယ်ပိုင်ကဏ္ဍများ စီမံရန်')
                  }
                >
                  <Settings2 size={15} aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                className="notes-icon-btn"
                disabled={loadingList}
                onClick={() => void loadList()}
                title={t('Refresh topics', 'အခန်းစာရင်း ပြန်စစ်ရန်')}
                aria-label={t('Refresh topics', 'အခန်းစာရင်း ပြန်စစ်ရန်')}
              >
                <RefreshCw size={15} className={loadingList ? 'animate-spin' : ''} aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="notes-sidebar-filters">
            <div className="notes-search-box">
              <Search size={15} className="notes-search-icon" aria-hidden="true" />
              <input
                type="search"
                aria-label={t('Search title or section', 'ခေါင်းစဉ် သို့မဟုတ် ကဏ္ဍ ရှာရန်')}
                placeholder={t('Title or section', 'ခေါင်းစဉ် သို့မဟုတ် ကဏ္ဍ')}
                value={topicSearch}
                onChange={(e) => setTopicSearch(e.target.value)}
              />
              {topicSearch && (
                <button
                  type="button"
                  className="notes-search-clear"
                  aria-label={t('Clear search', 'ရှာဖွေမှု ရှင်းရန်')}
                  onClick={() => setTopicSearch('')}
                >
                  <X size={14} aria-hidden="true" />
                </button>
              )}
            </div>

            <div className={`notes-filter-selects ${validSubjectSections.length > 1 ? 'has-two' : ''}`}>
              <select
                aria-label={t('Filter grade', 'အတန်းစစ်ရန်')}
                value={grade}
                onChange={(e) => {
                  const nextGrade = e.target.value;
                  setGrade(nextGrade);
                  syncUrl(subject, selected?.id ?? null, nextGrade);
                }}
              >
                <option value="">{t('All grades', 'အတန်းအားလုံး')}</option>
                {grades.map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>

              {validSubjectSections.length > 1 && (
                <select
                  aria-label={t('Filter section', 'ကဏ္ဍစစ်ရန်')}
                  value={sectionFilter}
                  onChange={(e) => setSectionFilter(e.target.value)}
                >
                  <option value="">{t('All sections', 'ကဏ္ဍအားလုံး')}</option>
                  {validSubjectSections.map((sec) => (
                    <option key={sec.key} value={sec.key}>
                      {lang === 'en' ? sec.labelEn : sec.labelMy}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="notes-status-pills" role="group" aria-label={t('Filter by status', 'အခြေအနေဖြင့် စစ်ရန်')}>
              {(
                [
                  ['ALL', t('All', 'အားလုံး'), currentStats.total],
                  ['PUBLISHED', t('Published', 'ထုတ်ပြန်'), currentStats.published],
                  ['DRAFT', t('Draft', 'မူကြမ်း'), currentStats.draft],
                  ['ARCHIVED', t('Archived', 'သိမ်းပြီး'), currentStats.archived],
                ] as const
              ).map(([key, name, count]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={statusFilter === key}
                  className={`notes-status-pill ${statusFilter === key ? 'is-active' : ''}`}
                  onClick={() => setStatusFilter(key)}
                >
                  <span>{name}</span>
                  <span className="tabular-nums">{numberFmt.format(count)}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="notes-index">
            {loadingList && !rows.length ? (
              <div className="notes-skeleton-list" role="status" aria-label={t('Loading topics…', 'အခန်းများ ရယူနေသည်…')}>
                {Array.from({ length: 6 }, (_, i) => (
                  <div key={i} className="notes-skeleton-row">
                    <div className="skeleton h-4 w-3/4 rounded" />
                    <div className="skeleton h-3 w-1/2 rounded" />
                  </div>
                ))}
              </div>
            ) : visible.length === 0 ? (
              <div className="notes-empty-sidebar">
                <BookOpen size={24} className="text-slate-400" aria-hidden="true" />
                <p>
                  {hasActiveFilters
                    ? t('No matching topics found.', 'ကိုက်ညီသော အခန်းမတွေ့ပါ။')
                    : t('No topics in this subject yet.', 'ဤဘာသာရပ်တွင် အခန်း မရှိသေးပါ။')}
                </p>
                {hasActiveFilters ? (
                  <Button type="button" variant="outline" size="sm" onClick={clearCatalogFilters}>
                    {t('Clear filters', 'စစ်ထုတ်မှုများ ရှင်းရန်')}
                  </Button>
                ) : (
                  canWrite && (
                    <Button type="button" size="sm" onClick={createNote}>
                      <Plus size={14} aria-hidden="true" />
                      <span>{t('New note', 'မှတ်စုအသစ်')}</span>
                    </Button>
                  )
                )}
              </div>
            ) : (
              visible.map((row) => {
                const isSelected = selected?.id === row.id;
                const rowDirty = isSelected && dirty;
                return (
                  <button
                    key={row.id}
                    type="button"
                    className="notes-index-row"
                    aria-current={isSelected ? 'true' : undefined}
                    onClick={() => {
                      if (isSelected && note) {
                        setMobileView('editor');
                        return;
                      }
                      guardUnsaved(() => {
                        void loadTopic(row.id, subject, true);
                      });
                    }}
                  >
                    <span className="notes-index-title">
                      {row.title}
                      {rowDirty && (
                        <span
                          className="notes-unsaved-dot"
                          title={t('Unsaved changes', 'မသိမ်းရသေးပါ')}
                          aria-label={t('Unsaved changes', 'မသိမ်းရသေးပါ')}
                        />
                      )}
                    </span>
                    <span className="notes-index-meta">
                      <span>
                        {gradeOf(row.group)} · {sectionLabelOf(subjectOf(row.group), sectionOf(row.group))}
                      </span>
                      <span className={`notes-row-status status ${row.status}`}>
                        {statusName[row.status]}
                      </span>
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right Editor Panel */}
        <section className="notes-editor-shell" aria-label={t('Note editor', 'မှတ်စု ပြင်ဆင်ခန်း')}>
          {/* Mobile Back Button */}
          <div className="notes-mobile-back">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setMobileView('list')}
            >
              <ArrowLeft size={16} aria-hidden="true" />
              <span>
                {t(
                  `Back to ${subjectTitleOf(subject)} (${visible.length})`,
                  `${subjectTitleOf(subject)} စာရင်းသို့ (${numberFmt.format(visible.length)})`,
                )}
              </span>
            </Button>
          </div>

          {loadingDetail ? (
            <div className="notes-editor-loading" role="status" aria-label={t('Loading note…', 'မှတ်စု ဖွင့်နေသည်…')}>
              <div className="skeleton h-10 w-full rounded-lg" />
              <div className="grid grid-cols-2 gap-3">
                <div className="skeleton h-10 rounded-lg" />
                <div className="skeleton h-10 rounded-lg" />
              </div>
              <div className="skeleton h-28 w-full rounded-lg" />
              <div className="skeleton h-32 w-full rounded-lg" />
            </div>
          ) : !note ? (
            <div className="notes-editor-empty">
              <BookOpen size={36} className="text-slate-400" aria-hidden="true" />
              <p className="font-semibold text-ink">
                {loadingList
                  ? t('Loading study notes…', 'မှတ်စုများ ရယူနေသည်…')
                  : t('Choose a topic to edit', 'ပြင်ဆင်ရန် အခန်းတစ်ခု ရွေးပါ')}
              </p>
              <p className="text-sm text-slate-500 max-w-sm">
                {t(
                  'Pick a topic from the catalog to edit text, images, and cards, or start a new note.',
                  'စာသား၊ ပုံနှင့် ကတ်များ ပြင်ရန် အခန်းစာရင်းမှ ရွေးပါ သို့မဟုတ် မှတ်စုအသစ် ဖန်တီးပါ။',
                )}
              </p>
              {canWrite && !loadingList && (
                <Button type="button" onClick={createNote}>
                  <Plus size={16} aria-hidden="true" />
                  <span>{t('New note', 'မှတ်စုအသစ်')}</span>
                </Button>
              )}
            </div>
          ) : (
            <>
              {/* Sticky Action Header */}
              <header className="notes-editor-header">
                <div className="notes-editor-state">
                  {selected ? (
                    <span className={`status ${selected.status}`}>
                      {statusName[selected.status]}
                    </span>
                  ) : (
                    <span className="notes-pill-new">
                      {t('New note', 'အသစ်')}
                    </span>
                  )}
                  {selected && (
                    <span className="notes-version-pill">v{selected.version}</span>
                  )}
                  {dirty && (
                    <span className="notes-unsaved-pill">
                      {t('Unsaved changes', 'မသိမ်းရသေးပါ')}
                    </span>
                  )}
                </div>

                <div className="notes-editor-actions">
                  <div className="notes-mode-switch" role="group" aria-label={t('Editor mode', 'မြင်ကွင်းရွေးရန်')}>
                    <button
                      type="button"
                      aria-pressed={!preview}
                      onClick={() => setPreview(false)}
                    >
                      <Pencil size={14} aria-hidden="true" />
                      <span>{t('Edit', 'ပြင်ရန်')}</span>
                    </button>
                    <button
                      type="button"
                      aria-pressed={preview}
                      onClick={() => setPreview(true)}
                    >
                      <Eye size={14} aria-hidden="true" />
                      <span>{t('Preview', 'ကြိုကြည့်ရန်')}</span>
                    </button>
                  </div>

                  {canWrite && (
                    <div className="notes-save-actions">
                      {dirty && selected && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={saving}
                          onClick={handleDiscard}
                        >
                          <RotateCcw size={14} aria-hidden="true" />
                          <span>{t('Discard', 'ဖျက်ရန်')}</span>
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={!dirty || saving}
                        onClick={() => requestSave('DRAFT')}
                        title={t('Save draft (Ctrl+S)', 'မူကြမ်းသိမ်းရန် (Ctrl+S)')}
                      >
                        <Save size={14} aria-hidden="true" />
                        <span>{saving ? t('Saving…', 'သိမ်းနေသည်…') : t('Save draft', 'မူကြမ်းသိမ်းရန်')}</span>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        disabled={(!dirty && selected?.status === 'PUBLISHED') || saving}
                        onClick={() => requestSave('PUBLISHED')}
                      >
                        <span>
                          {selected?.status === 'ARCHIVED'
                            ? t('Restore & publish', 'ပြန်ဖွင့်ပြီး ထုတ်ပြန်ရန်')
                            : t('Publish', 'ထုတ်ပြန်ရန်')}
                        </span>
                      </Button>
                    </div>
                  )}
                </div>
              </header>

              {/* Status & Feedback Banners */}
              <div className="notes-editor-body">
                {notice && (
                  <div className="notice notes-inline-banner" role="status">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 size={16} aria-hidden="true" className="shrink-0" />
                      <span>{notice}</span>
                    </div>
                    <button
                      type="button"
                      className="notes-banner-dismiss"
                      aria-label={t('Dismiss notice', 'အကြောင်းကြားချက် ပိတ်ရန်')}
                      onClick={() => setNotice('')}
                    >
                      <X size={14} aria-hidden="true" />
                    </button>
                  </div>
                )}

                {error && (
                  <div className="banner notes-inline-banner" role="alert">
                    <div className="flex items-center gap-2 min-w-0">
                      <AlertCircle size={16} aria-hidden="true" className="shrink-0" />
                      <span>{error}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {isConflictError && selected && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => void loadTopic(selected.id, subject, false)}
                        >
                          <RefreshCw size={14} aria-hidden="true" />
                          <span>{t('Reload latest', 'နောက်ဆုံးမူ ပြန်ယူရန်')}</span>
                        </Button>
                      )}
                      <button
                        type="button"
                        className="notes-banner-dismiss"
                        aria-label={t('Dismiss error', 'အမှားစာတန်း ပိတ်ရန်')}
                        onClick={() => {
                          setError('');
                          setErrorIsConflict(false);
                        }}
                      >
                        <X size={14} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                )}

                {selected?.status === 'ARCHIVED' && (
                  <div className="notes-info-banner" role="note">
                    <Info size={16} aria-hidden="true" className="shrink-0" />
                    <span>
                      {t(
                        'This topic is archived and hidden from learners. Publish it again to restore access.',
                        'ဤအခန်းကို သိမ်းထားပြီး သင်ယူသူများ မမြင်ရပါ။ ပြန်ဖွင့်ရန် ထုတ်ပြန်ရန်ကို နှိပ်ပါ။',
                      )}
                    </span>
                  </div>
                )}

                {!canWrite && (
                  <div className="notes-info-banner" role="note">
                    <Info size={16} aria-hidden="true" className="shrink-0" />
                    <span>
                      {t(
                        'Read-only access. Creating, editing, and publishing require question create and publish permissions.',
                        'ဖတ်ရှုခွင့်သာ ရှိပါသည်။ ဖန်တီးခြင်း၊ ပြင်ဆင်ခြင်းနှင့် ထုတ်ပြန်ခြင်းအတွက် လိုအပ်သော ခွင့်ပြုချက်များ လိုပါသည်။',
                      )}
                    </span>
                  </div>
                )}

                {preview ? (
                  <NotesPreview
                    subject={targetSubject}
                    grade={level}
                    section={type}
                    note={note}
                    subjectLabel={subjectTitleOf(targetSubject)}
                    sectionLabel={sectionLabelOf(targetSubject, type)}
                    lang={lang}
                  />
                ) : (
                  <fieldset disabled={!canWrite || saving} className="notes-form-sections">
                    {/* 1. Topic Metadata */}
                    <section className="notes-section">
                      <label>
                        <span className="flex items-center justify-between gap-2">
                          <span>{t('Topic title', 'အခန်းခေါင်းစဉ်')}</span>
                          {note.title.length > 140 && (
                            <span className={`text-xs tabular-nums ${note.title.length >= 200 ? 'text-rose-700' : 'text-slate-500'}`}>
                              {note.title.length}/200
                            </span>
                          )}
                        </span>
                        <input
                          ref={titleInputRef}
                          maxLength={200}
                          aria-invalid={invalidTarget?.kind === 'title'}
                          placeholder={t('Enter topic title', 'အခန်းခေါင်းစဉ် ရေးပါ')}
                          value={note.title}
                          onChange={(e) => change({ title: e.target.value })}
                        />
                      </label>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <label>
                          <span>{t('Grade', 'အတန်း')}</span>
                          <select
                            value={level}
                            onChange={(e) => change({ group: groupOf(e.target.value, targetSubject, type) })}
                          >
                            {grades.map((g) => (
                              <option key={g} value={g}>{g}</option>
                            ))}
                          </select>
                        </label>
                        <label>
                          <span className="flex items-center justify-between gap-2">
                            <span>{t('Section', 'ကဏ္ဍ')}</span>
                            {canWrite && (
                              <button
                                type="button"
                                className="text-xs font-medium text-primary hover:underline"
                                onClick={() => {
                                  setAddingSection((v) => !v);
                                  setSectionError('');
                                }}
                              >
                                {addingSection
                                  ? t('Cancel', 'မလုပ်တော့ပါ')
                                  : t('+ New section', '+ ကဏ္ဍအသစ်')}
                              </button>
                            )}
                          </span>
                          <select
                            value={type}
                            onChange={(e) => {
                              const nextType = e.target.value as Section;
                              change({ group: groupOf(level, targetSubject, nextType) });
                              if (nextType === 'dialogues') setReadingExpanded(true);
                            }}
                          >
                            {targetSections.map((s) => (
                              <option key={s.key} value={s.key}>
                                {lang === 'en' ? s.labelEn : s.labelMy}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>

                      {addingSection && canWrite && (
                        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                          <p className="text-xs font-medium text-slate-600">
                            {t(
                              `Add a custom section to ${subjectTitleOf(targetSubject)} (e.g. Poems, Essays, Letters).`,
                              `${subjectTitleOf(targetSubject)} အတွက် ကိုယ်ပိုင်ကဏ္ဍအသစ် ထည့်ရန် (ဥပမာ Poems, Essays, Letters)။`,
                            )}
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="text"
                              maxLength={80}
                              placeholder={t('Section name (e.g. Poems)', 'ကဏ္ဍအမည် (ဥပမာ Poems)')}
                              value={newSectionEn}
                              onChange={(e) => setNewSectionEn(e.target.value)}
                            />
                            <input
                              type="text"
                              maxLength={80}
                              placeholder={t('Myanmar label (optional)', 'မြန်မာအမည် (ထည့်လိုပါက)')}
                              value={newSectionMy}
                              onChange={(e) => setNewSectionMy(e.target.value)}
                            />
                          </div>
                          {sectionError && (
                            <p role="alert" className="text-xs text-rose-700">
                              {sectionError}
                            </p>
                          )}
                          <div className="flex justify-end gap-2">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={savingSection}
                              onClick={() => {
                                setAddingSection(false);
                                setSectionError('');
                              }}
                            >
                              {t('Cancel', 'မလုပ်တော့ပါ')}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              disabled={savingSection}
                              onClick={() => void handleAddQuickSection()}
                            >
                              {savingSection ? t('Adding…', 'ထည့်နေသည်…') : t('Add section', 'ကဏ္ဍထည့်ရန်')}
                            </Button>
                          </div>
                        </div>
                      )}

                      <div className="notes-summary-strip">
                        <span>
                          {t(
                            `${nonEmptyReadingLines} lines · ${note.pictures.length}/${maxImages} images · ${note.items.length}/${maxCards} cards`,
                            `စာကြောင်း ${numberFmt.format(nonEmptyReadingLines)} · ပုံ ${numberFmt.format(note.pictures.length)}/${numberFmt.format(maxImages)} · ကတ် ${numberFmt.format(note.items.length)}/${numberFmt.format(maxCards)}`,
                          )}
                        </span>
                        {payloadNearLimit && (
                          <span className={textPayloadBytes > maxTextBytes ? 'text-rose-700 font-semibold' : 'text-amber-700 font-medium'}>
                            {t(
                              `${Math.round(textPayloadBytes / 1024)} / 256 KiB text`,
                              `စာသား ${numberFmt.format(Math.round(textPayloadBytes / 1024))} / 256 KiB`,
                            )}
                          </span>
                        )}
                      </div>
                    </section>

                    {/* 2. Reading Note / Dialogue */}
                    <section className="notes-section">
                      {!readingExpanded && note.noteBlocks.length === 0 && type !== 'dialogues' ? (
                        <div className="notes-collapsible-bar">
                          <div className="flex items-center gap-2 text-sm text-slate-600">
                            <FileText size={16} aria-hidden="true" />
                            <span>
                              <strong className="text-ink">{t('Reading note', 'ဖတ်ရန် မှတ်စု')}</strong>
                              {' · '}
                              {t('Optional', 'ထည့်လိုပါက')}
                            </span>
                          </div>
                          {canWrite && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setReadingExpanded(true);
                                requestAnimationFrame(() => readingRef.current?.focus());
                              }}
                            >
                              <Plus size={14} aria-hidden="true" />
                              <span>{t('Add reading note', 'ဖတ်ရန် မှတ်စုထည့်ရန်')}</span>
                            </Button>
                          )}
                        </div>
                      ) : (
                        <>
                          <div className="notes-section-head">
                            <div>
                              <h3 className="notes-section-title">
                                {type === 'dialogues'
                                  ? t('Dialogue · one turn per line', 'စကားပြော · တစ်ကြောင်းစီရေးပါ')
                                  : t('Reading note', 'ဖတ်ရန် မှတ်စု')}
                              </h3>
                              <p className="text-xs text-slate-500 mt-0.5">
                                {type === 'dialogues'
                                  ? t('Format each turn as Speaker: message to display as chat bubbles.', 'စကားပြောသူ: စာသား ပုံစံဖြင့် ရေးပါ။')
                                  : t('One paragraph per line. Use $...$ for formulas and [image:1] (or "Insert in note") to place an image anywhere.', 'တစ်ကြောင်းလျှင် စာပိုဒ်တစ်ခု ရေးပါ။ ပုံသေနည်းအတွက် $...$ သုံးပြီး ပုံထားလိုသောနေရာတွင် [image:1] (သို့မဟုတ် "စာထဲသို့ ထည့်ရန်") ကို သုံးနိုင်သည်။')}
                              </p>
                            </div>
                            <span className={`text-xs tabular-nums ${readingTooLong ? 'text-rose-700 font-semibold' : 'text-slate-500'}`}>
                              {numberFmt.format(nonEmptyReadingLines)} / {numberFmt.format(maxReadingLines)} {t('lines', 'ကြောင်း')}
                            </span>
                          </div>
                          <textarea
                            ref={readingRef}
                            rows={Math.min(14, Math.max(4, note.noteBlocks.length + 1))}
                            aria-label={type === 'dialogues' ? t('Dialogue turns', 'စကားပြော စာကြောင်းများ') : t('Reading note text', 'ဖတ်ရန် မှတ်စုစာသား')}
                            aria-invalid={invalidTarget?.kind === 'reading' || readingTooLong}
                            placeholder={
                              type === 'dialogues'
                                ? t('A: Where did you go on your holiday?\nB: I went to Bagan.', 'A: မင်္ဂလာပါ။\nB: မင်္ဂလာပါခင်ဗျာ။')
                                : t('Enter reading note paragraphs…', 'ဖတ်ရန် မှတ်စု ရေးပါ…')
                            }
                            value={note.noteBlocks.map((b) => b.text).join('\n')}
                            onChange={(e) => handleReadingChange(e.target.value)}
                          />
                        </>
                      )}
                    </section>

                    {/* 3. Images */}
                    <section className="notes-section">
                      <div className="notes-section-head">
                        <h3 className="notes-section-title">
                          {t('Images', 'ပုံများ')} ({note.pictures.length}/{maxImages})
                        </h3>
                        <span className="text-xs text-slate-500">
                          {t('PNG, JPEG, WebP · max 1 MiB each', 'PNG၊ JPEG၊ WebP · တစ်ပုံလျှင် ၁ MiB အထိ')}
                        </span>
                      </div>

                      {note.pictures.length > 0 && (
                        <div className="notes-picture-list">
                          {note.pictures.map((pic, i) => {
                            const picInvalid = invalidTarget?.kind === 'picture' && invalidTarget.index === i;
                            return (
                              <div
                                key={i}
                                className={`notes-picture-row ${picInvalid ? 'is-invalid' : ''}`}
                              >
                                <div className="notes-picture-thumb">
                                  <img src={pic.data} alt={pic.caption || t(`Image ${i + 1}`, `ပုံ ${numberFmt.format(i + 1)}`)} />
                                </div>
                                <div className="notes-picture-fields">
                                  <label>
                                    <span className="flex items-center justify-between gap-2">
                                      <span>{t(`Image ${i + 1} caption`, `ပုံ ${numberFmt.format(i + 1)} ရှင်းလင်းချက်`)}</span>
                                      <span className={`text-xs tabular-nums ${pic.caption.length >= 240 ? 'text-rose-700' : 'text-slate-500'}`}>
                                        {pic.caption.length}/240
                                      </span>
                                    </span>
                                    <input
                                      ref={(el) => {
                                        if (el) pictureCaptionRefs.current.set(i, el);
                                        else pictureCaptionRefs.current.delete(i);
                                      }}
                                      maxLength={240}
                                      aria-invalid={picInvalid}
                                      placeholder={t('Describe this picture for learners', 'သင်ယူသူများအတွက် ပုံရှင်းလင်းချက် ရေးပါ')}
                                      value={pic.caption}
                                      onChange={(e) =>
                                        change({
                                          pictures: note.pictures.map((item, j) =>
                                            j === i ? { ...item, caption: e.target.value } : item,
                                          ),
                                        })
                                      }
                                    />
                                  </label>
                                  <div className="flex flex-wrap items-center gap-2 mt-1.5">
                                    <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                                      {placedImageIndices.has(i)
                                        ? t(`Placed inline · [image:${i + 1}]`, `စာထဲတွင်ထားပြီး · [image:${i + 1}]`)
                                        : t(`Top of note · [image:${i + 1}]`, `အပေါ်ဆုံးတွင် · [image:${i + 1}]`)}
                                    </span>
                                    {canWrite && (
                                      <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() => insertImageInNote(i)}
                                      >
                                        <CornerDownLeft size={13} aria-hidden="true" />
                                        <span>{t('Insert in note', 'စာထဲသို့ ထည့်ရန်')}</span>
                                      </Button>
                                    )}
                                  </div>
                                </div>
                                {canWrite && (
                                  <div className="notes-picture-actions">
                                    {note.pictures.length > 1 && (
                                      <>
                                        <button
                                          type="button"
                                          className="notes-icon-btn"
                                          disabled={i === 0}
                                          aria-label={t('Move image up', 'ပုံကို အပေါ်ရွှေ့ရန်')}
                                          title={t('Move up', 'အပေါ်ရွှေ့ရန်')}
                                          onClick={() => movePicture(i, -1)}
                                        >
                                          <ArrowUp size={15} aria-hidden="true" />
                                        </button>
                                        <button
                                          type="button"
                                          className="notes-icon-btn"
                                          disabled={i === note.pictures.length - 1}
                                          aria-label={t('Move image down', 'ပုံကို အောက်ရွှေ့ရန်')}
                                          title={t('Move down', 'အောက်ရွှေ့ရန်')}
                                          onClick={() => movePicture(i, 1)}
                                        >
                                          <ArrowDown size={15} aria-hidden="true" />
                                        </button>
                                      </>
                                    )}
                                    <button
                                      type="button"
                                      className="notes-icon-btn is-danger"
                                      aria-label={t('Remove picture', 'ပုံဖယ်ရန်')}
                                      title={t('Remove picture', 'ပုံဖယ်ရန်')}
                                      onClick={() =>
                                        change({
                                          pictures: note.pictures.filter((_, j) => i !== j),
                                          noteBlocks: rewriteImageMarkersOnRemove(note.noteBlocks, note.pictures.length, i),
                                        })
                                      }
                                    >
                                      <Trash2 size={15} aria-hidden="true" />
                                    </button>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {canWrite && note.pictures.length < maxImages && (
                        <div
                          className={`notes-dropzone ${draggingImage ? 'is-dragging' : ''}`}
                          onDragOver={(e) => {
                            e.preventDefault();
                            setDraggingImage(true);
                          }}
                          onDragLeave={() => setDraggingImage(false)}
                          onDrop={handleDropImage}
                        >
                          <input
                            type="file"
                            ref={fileRef}
                            className="sr-only"
                            tabIndex={-1}
                            accept="image/png,image/jpeg,image/webp"
                            onChange={(e) => {
                              const picked = e.target.files?.[0];
                              if (picked) addImageFile(picked);
                              e.target.value = '';
                            }}
                          />
                          <div className="notes-dropzone-text">
                            {draggingImage ? (
                              <Upload size={18} className="text-primary shrink-0" aria-hidden="true" />
                            ) : (
                              <ImagePlus size={18} className="text-slate-500 shrink-0" aria-hidden="true" />
                            )}
                            <span>
                              {uploadingImage
                                ? t('Reading image…', 'ပုံဖတ်နေသည်…')
                                : draggingImage
                                  ? t('Drop image to attach', 'ပုံထည့်ရန် ချပါ')
                                  : t('Drag & drop an image here, or choose a file', 'ပုံကို ဤနေရာသို့ ဆွဲချပါ သို့မဟုတ် ဖိုင်ရွေးပါ')}
                            </span>
                          </div>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={uploadingImage}
                            onClick={() => fileRef.current?.click()}
                          >
                            <ImagePlus size={14} aria-hidden="true" />
                            <span>{t('Add image', 'ပုံထည့်ရန်')}</span>
                          </Button>
                        </div>
                      )}
                    </section>

                    {/* 4. Study Cards / Vocabulary */}
                    <section className="notes-section">
                      <div className="notes-section-head">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="notes-section-title">
                            {cardSectionCopy.heading} ({numberFmt.format(note.items.length)}/{numberFmt.format(maxCards)})
                          </h3>
                          {incompleteCards.length > 0 && (
                            <button
                              type="button"
                              className="notes-incomplete-badge"
                              onClick={() => jumpToCard(incompleteCards[0]!, true)}
                            >
                              <AlertTriangle size={13} aria-hidden="true" />
                              <span>
                                {t(
                                  `${incompleteCards.length} incomplete`,
                                  `မပြည့်စုံသေးသော ကတ် ${numberFmt.format(incompleteCards.length)} ခု`,
                                )}
                              </span>
                            </button>
                          )}
                        </div>
                        {canWrite && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={note.items.length >= maxCards}
                            onClick={() => insertCardAt(note.items.length)}
                          >
                            <Plus size={14} aria-hidden="true" />
                            <span>{t('Add card', 'ကတ်ထည့်ရန်')}</span>
                          </Button>
                        )}
                      </div>

                      {note.items.length > 0 && (
                        <div className="notes-cards-toolbar">
                          <div className="notes-search-box flex-1 min-w-44">
                            <Search size={15} className="notes-search-icon" aria-hidden="true" />
                            <input
                              type="search"
                              aria-label={t('Find a word or answer', 'ဝေါဟာရ သို့မဟုတ် အဖြေ ရှာရန်')}
                              placeholder={t('Find a word or answer', 'ဝေါဟာရ သို့မဟုတ် အဖြေ ရှာရန်')}
                              value={cardSearch}
                              onChange={(e) => {
                                setEditingIndex(undefined);
                                setCardSearch(e.target.value);
                                setCardPage(0);
                              }}
                            />
                            {cardSearch && (
                              <button
                                type="button"
                                className="notes-search-clear"
                                aria-label={t('Clear search', 'ရှာဖွေမှု ရှင်းရန်')}
                                onClick={() => {
                                  setEditingIndex(undefined);
                                  setCardSearch('');
                                  setCardPage(0);
                                }}
                              >
                                <X size={14} aria-hidden="true" />
                              </button>
                            )}
                          </div>

                          <div className="notes-cards-toolbar-meta">
                            <span className="text-xs text-slate-500 tabular-nums">
                              {cardSearch.trim()
                                ? t(`${indexedCards.length} matches`, `${numberFmt.format(indexedCards.length)} ခု တွေ့ရှိ`)
                                : t(
                                    `Showing ${fromCard}–${toCard} of ${note.items.length}`,
                                    `${numberFmt.format(fromCard)}–${numberFmt.format(toCard)} / ${numberFmt.format(note.items.length)}`,
                                  )}
                            </span>
                            <select
                              aria-label={t('Cards per page', 'စာမျက်နှာတစ်ခုလျှင် ကတ်အရေအတွက်')}
                              value={cardsPerPage}
                              onChange={(e) => {
                                setCardsPerPage(Number(e.target.value));
                                setCardPage(0);
                              }}
                              className="notes-per-page-select"
                            >
                              {cardPageSizes.map((size) => (
                                <option key={size} value={size}>
                                  {numberFmt.format(size)} / {t('page', 'မျက်နှာ')}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      )}

                      {note.items.length === 0 ? (
                        <div className="notes-empty-inline">
                          <p>
                            {t(
                              'No study cards yet. Add cards for vocabulary, definitions, formulas, or Q&A.',
                              'လေ့လာရန်ကတ် မရှိသေးပါ။ ခက်ဆစ်၊ အဓိပ္ပာယ်၊ ပုံသေနည်း သို့မဟုတ် အမေးအဖြေ ကတ်များ ထည့်ပါ။',
                            )}
                          </p>
                        </div>
                      ) : pageCards.length === 0 ? (
                        <div className="notes-empty-inline">
                          <p>{t('No cards match your search.', 'ရှာဖွေမှုနှင့် ကိုက်ညီသော ကတ် မတွေ့ပါ။')}</p>
                        </div>
                      ) : (
                        <>
                          {totalCardPages > 1 && (
                            <div className="notes-mini-pager" role="navigation" aria-label={t('Card pages', 'ကတ်စာမျက်နှာများ')}>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={currentCardPage === 0}
                                onClick={() => setCardPage((p) => Math.max(0, p - 1))}
                                aria-label={t('Previous page', 'ယခင်စာမျက်နှာ')}
                              >
                                <ChevronLeft size={15} aria-hidden="true" />
                              </Button>
                              <div className="notes-mini-pager-pages">
                                {visiblePages(currentCardPage + 1, totalCardPages).map((entry, idx) =>
                                  entry === 'ellipsis' ? (
                                    <span key={`et-${idx}`} className="notes-mini-ellipsis" aria-hidden="true">…</span>
                                  ) : (
                                    <button
                                      key={entry}
                                      type="button"
                                      className={`notes-mini-page-btn ${entry - 1 === currentCardPage ? 'is-current' : ''}`}
                                      aria-current={entry - 1 === currentCardPage ? 'page' : undefined}
                                      onClick={() => setCardPage(entry - 1)}
                                    >
                                      {numberFmt.format(entry)}
                                    </button>
                                  ),
                                )}
                              </div>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={currentCardPage >= totalCardPages - 1}
                                onClick={() => setCardPage((p) => Math.min(totalCardPages - 1, p + 1))}
                                aria-label={t('Next page', 'နောက်စာမျက်နှာ')}
                              >
                                <ChevronRight size={15} aria-hidden="true" />
                              </Button>
                            </div>
                          )}

                          <div className="notes-card-list">
                            {pageCards.map(({ index }) => {
                              const item = note.items[index]!;
                              const isInvalid = invalidTarget?.kind === 'card' && invalidTarget.index === index;
                              const showMath = hasMathSyntax(item.q) || hasMathSyntax(item.a);
                              return (
                                <div
                                  key={index}
                                  className={`notes-card-item ${isInvalid ? 'is-invalid' : ''}`}
                                >
                                  <div className="notes-card-item-head">
                                    <span className="notes-card-num">#{index + 1}</span>
                                    {(!item.q.trim() || !item.a.trim()) && (
                                      <span className="notes-card-warn">
                                        {t('Fill both sides', 'နှစ်ဖက်လုံး ဖြည့်ပါ')}
                                      </span>
                                    )}
                                    {canWrite && (
                                      <div className="notes-card-actions">
                                        <button
                                          type="button"
                                          className="notes-icon-btn"
                                          disabled={index === 0}
                                          aria-label={t(`Move card ${index + 1} up`, `ကတ် ${numberFmt.format(index + 1)} အပေါ်ရွှေ့ရန်`)}
                                          title={t('Move up', 'အပေါ်ရွှေ့ရန်')}
                                          onClick={() => moveCard(index, -1)}
                                        >
                                          <ArrowUp size={14} aria-hidden="true" />
                                        </button>
                                        <button
                                          type="button"
                                          className="notes-icon-btn"
                                          disabled={index === note.items.length - 1}
                                          aria-label={t(`Move card ${index + 1} down`, `ကတ် ${numberFmt.format(index + 1)} အောက်ရွှေ့ရန်`)}
                                          title={t('Move down', 'အောက်ရွှေ့ရန်')}
                                          onClick={() => moveCard(index, 1)}
                                        >
                                          <ArrowDown size={14} aria-hidden="true" />
                                        </button>
                                        <button
                                          type="button"
                                          className="notes-icon-btn"
                                          disabled={note.items.length >= maxCards}
                                          aria-label={t(`Insert card after ${index + 1}`, `ကတ် ${numberFmt.format(index + 1)} အောက်တွင် ကတ်ထည့်ရန်`)}
                                          title={t('Insert card below', 'အောက်တွင် ကတ်ထည့်ရန်')}
                                          onClick={() => insertCardAt(index + 1)}
                                        >
                                          <CornerDownLeft size={14} aria-hidden="true" />
                                        </button>
                                        <button
                                          type="button"
                                          className="notes-icon-btn is-danger"
                                          aria-label={t(`Remove card ${index + 1}`, `ကတ် ${numberFmt.format(index + 1)} ဖယ်ရန်`)}
                                          title={t('Remove card', 'ကတ်ဖယ်ရန်')}
                                          onClick={() => removeCard(index)}
                                        >
                                          <Trash2 size={14} aria-hidden="true" />
                                        </button>
                                      </div>
                                    )}
                                  </div>

                                  <div className="notes-card-grid">
                                    <label>
                                      <span>{cardSectionCopy.prompt}</span>
                                      <textarea
                                        ref={(el) => {
                                          if (el) cardPromptRefs.current.set(index, el);
                                          else cardPromptRefs.current.delete(index);
                                        }}
                                        rows={2}
                                        maxLength={4000}
                                        aria-invalid={isInvalid && !item.q.trim()}
                                        onFocus={() => setEditingIndex(index)}
                                        value={item.q}
                                        onChange={(e) =>
                                          change({
                                            items: note.items.map((cur, i) =>
                                              i === index ? { ...cur, q: e.target.value } : cur,
                                            ),
                                          })
                                        }
                                      />
                                    </label>
                                    <label>
                                      <span>{cardSectionCopy.answer}</span>
                                      <textarea
                                        rows={2}
                                        maxLength={4000}
                                        aria-invalid={isInvalid && !item.a.trim()}
                                        onFocus={() => setEditingIndex(index)}
                                        value={item.a}
                                        onChange={(e) =>
                                          change({
                                            items: note.items.map((cur, i) =>
                                              i === index ? { ...cur, a: e.target.value } : cur,
                                            ),
                                          })
                                        }
                                      />
                                    </label>
                                  </div>

                                  {showMath && (
                                    <div className="notes-card-math-preview">
                                      <span className="notes-card-math-label">
                                        {t('Rendered preview', 'ပုံသေနည်း အစမ်းမြင်ကွင်း')}
                                      </span>
                                      <div className="notes-card-math-grid">
                                        <div>
                                          <NoteRichText text={item.q} />
                                        </div>
                                        <div>
                                          <NoteRichText text={item.a} />
                                        </div>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>

                          {totalCardPages > 1 && (
                            <div className="notes-mini-pager" role="navigation" aria-label={t('Card pages bottom', 'ကတ်စာမျက်နှာများ')}>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={currentCardPage === 0}
                                onClick={() => setCardPage((p) => Math.max(0, p - 1))}
                                aria-label={t('Previous page', 'ယခင်စာမျက်နှာ')}
                              >
                                <ChevronLeft size={15} aria-hidden="true" />
                              </Button>
                              <div className="notes-mini-pager-pages">
                                {visiblePages(currentCardPage + 1, totalCardPages).map((entry, idx) =>
                                  entry === 'ellipsis' ? (
                                    <span key={`eb-${idx}`} className="notes-mini-ellipsis" aria-hidden="true">…</span>
                                  ) : (
                                    <button
                                      key={entry}
                                      type="button"
                                      className={`notes-mini-page-btn ${entry - 1 === currentCardPage ? 'is-current' : ''}`}
                                      aria-current={entry - 1 === currentCardPage ? 'page' : undefined}
                                      onClick={() => setCardPage(entry - 1)}
                                    >
                                      {numberFmt.format(entry)}
                                    </button>
                                  ),
                                )}
                              </div>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={currentCardPage >= totalCardPages - 1}
                                onClick={() => setCardPage((p) => Math.min(totalCardPages - 1, p + 1))}
                                aria-label={t('Next page', 'နောက်စာမျက်နှာ')}
                              >
                                <ChevronRight size={15} aria-hidden="true" />
                              </Button>
                            </div>
                          )}
                        </>
                      )}

                      {canWrite && note.items.length > 0 && note.items.length < maxCards && (
                        <Button
                          type="button"
                          variant="outline"
                          className="w-full"
                          onClick={() => insertCardAt(note.items.length)}
                        >
                          <Plus size={15} aria-hidden="true" />
                          <span>{t('Add card', 'ကတ်ထည့်ရန်')}</span>
                        </Button>
                      )}
                    </section>

                    {/* 5. Lifecycle Footer */}
                    {selected && canWrite && selected.status !== 'ARCHIVED' && (
                      <footer className="notes-danger-footer">
                        <div className="min-w-0">
                          <strong>{t('Archive topic', 'အခန်းကို သိမ်းထားရန်')}</strong>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {dirty
                              ? t('Save or discard your edits before archiving this topic.', 'ဤအခန်းကို သိမ်းထားရန် ပြင်ဆင်ချက်များကို အရင်သိမ်းပါ သို့မဟုတ် ဖျက်ပါ။')
                              : t('Hide this topic from learner devices after their next sync. You can restore it later.', 'နောက်တစ်ကြိမ် sync လုပ်ချိန်တွင် သင်ယူသူများထံမှ ဝှက်ထားပါမည်။ နောက်ပိုင်း ပြန်ဖွင့်နိုင်ပါသည်။')}
                          </p>
                        </div>
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          disabled={dirty || saving}
                          onClick={() => requestSave('ARCHIVED')}
                        >
                          <Archive size={14} aria-hidden="true" />
                          <span>{t('Archive topic', 'အခန်းကို သိမ်းထားရန်')}</span>
                        </Button>
                      </footer>
                    )}
                  </fieldset>
                )}
              </div>
            </>
          )}
        </section>
      </div>

      <ConfirmDialog
        state={confirmState}
        cancelLabel={t('Cancel', 'မလုပ်တော့ပါ')}
        onClose={() => setConfirmState(null)}
      />

      <CustomSubjectDialog
        open={subjectDialogOpen}
        editing={editingSubject}
        lang={lang}
        onClose={() => setSubjectDialogOpen(false)}
        onSaved={(saved, isNew) => {
          setCustomSubjects((prev) => {
            const exists = prev.some((item) => item.key === saved.key);
            const next = exists
              ? prev.map((item) => (item.key === saved.key ? saved : item))
              : [...prev, saved];
            return next.sort((a, b) => a.sortOrder - b.sortOrder);
          });
          if (isNew) {
            setSubject(saved.key);
            setGrade('');
            setSectionFilter('');
            setStatusFilter('ALL');
            setTopicSearch('');
            applyDetail(undefined);
            syncUrl(saved.key, null, '');
            setNotice(
              t(
                `Created "${saved.titleEn}" with ${saved.sections.length} section(s).`,
                `"${saved.titleMy}" ဘာသာရပ်ကို ကဏ္ဍ ${saved.sections.length} ခုဖြင့် ဖန်တီးပြီးပါပြီ။`,
              ),
            );
          } else {
            setNotice(t(`Updated "${saved.titleEn}".`, `"${saved.titleMy}" ကို သိမ်းဆည်းပြီးပါပြီ။`));
          }
        }}
        onDeleted={(deletedKey) => {
          setCustomSubjects((prev) => prev.filter((item) => item.key !== deletedKey));
          if (subject === deletedKey) {
            setSubject('my');
            setGrade('');
            setSectionFilter('');
            setStatusFilter('ALL');
            applyDetail(undefined);
            syncUrl('my', null, '');
          }
          setNotice(t('Custom subject deleted.', 'ကိုယ်ပိုင်ဘာသာရပ်ကို ဖျက်ပြီးပါပြီ။'));
        }}
      />

      {isBuiltInSubject(subject) && (
        <BuiltInSectionsDialog
          open={builtinDialogOpen}
          subjectKey={subject}
          subjectTitle={subjectTitleOf(subject)}
          defaultSections={builtInSubjectCatalog.find((m) => m.key === subject)?.sections ?? []}
          record={builtinCustomSections[subject] ?? { version: 0, sections: [] }}
          lang={lang}
          onClose={() => setBuiltinDialogOpen(false)}
          onSaved={(next) => {
            setBuiltinCustomSections((prev) => ({ ...prev, [subject]: next }));
            setNotice(t(`Updated sections for ${subjectTitleOf(subject)}.`, `${subjectTitleOf(subject)} ကဏ္ဍများကို သိမ်းဆည်းပြီးပါပြီ။`));
          }}
        />
      )}
    </div>
  );
}
