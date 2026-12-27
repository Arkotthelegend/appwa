import { Fragment, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { AdminDialog, type AdminDialogState } from './AdminDialog';
import { api, message, query } from './api';
import { Button } from './components/ui/button';
import { visiblePages } from './PaginationBar';
import { useI18n } from './i18n';

type GrammarGroup = 'STANDARD' | 'PAST_EXAM';
type GrammarTopicStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
type NoteBlockType = 'heading' | 'paragraph' | 'example' | 'bullet';

type NoteBlock = {
  type: NoteBlockType;
  text: string;
};

type GrammarTopicSummary = {
  id: string;
  slug: string;
  group: GrammarGroup;
  title: string;
  rule: string | null;
  status: GrammarTopicStatus;
  sortOrder: number;
  noteBlockCount: number;
  itemCount: number;
  updatedAt: string;
};

type GrammarSentenceItem = {
  id: string;
  position: number;
  prompt: string;
  answer: string;
  updatedAt: string;
};

type GrammarTopicDetail = {
  id: string;
  slug: string;
  group: GrammarGroup;
  title: string;
  rule: string | null;
  noteBlocks: NoteBlock[];
  status: GrammarTopicStatus;
  sortOrder: number;
  updatedAt: string;
  items: GrammarSentenceItem[];
};

type BulkImportEntry = {
  q?: string;
  a?: string;
  prompt?: string;
  answer?: string;
};

const copy = {
  en: {
    title: 'Grammar Notes',
    subtitle: 'Manage offline-syncable Grammar categories, structured notes, and tap-to-reveal sentences.',
    refresh: 'Refresh',
    newTopic: 'New Grammar Topic',
    createTopicTitle: 'Create Grammar Topic',
    titleLabel: 'Topic title',
    titlePlaceholder: 'e.g. Present Perfect Tense',
    groupLabel: 'Category group',
    ruleLabel: 'Rule summary (optional)',
    rulePlaceholder: 'e.g. have / has + V3',
    statusLabel: 'Status',
    sortOrderLabel: 'Sort order',
    createBtn: 'Create topic',
    cancelBtn: 'Cancel',
    allGroups: 'All groups',
    standardGroup: 'Grammar Topics',
    pastExamGroup: 'Past Exam',
    allStatuses: 'All statuses',
    published: 'Published',
    draft: 'Draft',
    archived: 'Archived',
    searchTopics: 'Search topics, rules, or slug',
    emptyTopics: 'No Grammar topics found in the database yet. Create a topic above or run `npm run db:seed-grammar-notes` on the backend to seed the bundled 86 topics.',
    noMatchingTopics: 'No matching Grammar topics.',
    blocksCount: 'note blocks',
    itemsCount: 'sentences',
    openTopic: 'Open',
    backToList: 'Back to Grammar topics',
    detailsSection: 'Topic Details',
    saveDetails: 'Save details',
    deleteTopic: 'Delete topic',
    confirmDeleteTopic: 'Delete this Grammar topic and all of its sentences? This cannot be undone.',
    noteSection: 'Grammar Note Blocks',
    noteHint: 'Use **text** inside blocks to emphasize words.',
    addBlock: 'Add block',
    previewOn: 'Hide preview',
    previewOff: 'Preview note',
    saveNote: 'Save note',
    emptyNoteBlocks: 'No note blocks yet. Add a heading, paragraph, example, or bullet below.',
    blockTypes: {
      heading: 'Heading',
      paragraph: 'Paragraph',
      example: 'Example',
      bullet: 'Bullet',
    } as Record<NoteBlockType, string>,
    sentencesSection: 'Self-Check Sentences (Tap to view answer)',
    addSentenceTitle: 'Add Single Sentence',
    promptLabel: 'Sentence / Prompt',
    promptPlaceholder: 'e.g. She wrote a letter. (Change to passive voice)',
    answerLabel: 'Answer',
    answerPlaceholder: 'e.g. A letter was written by her.',
    addSentenceBtn: 'Add sentence',
    bulkImportTitle: 'Bulk Import from JSON',
    bulkImportToggle: 'Import JSON',
    bulkUploadFile: 'Upload .json file',
    bulkHint: 'Paste a JSON array of { "q": "...", "a": "..." } or { "prompt": "...", "answer": "..." } items (up to 500 per batch).',
    skipDuplicates: 'Skip duplicates already in this topic',
    importBtn: 'Import sentences',
    validItemsFound: 'Ready to import',
    searchSentences: 'Filter sentences',
    noSentences: 'No sentences in this topic yet.',
    editBtn: 'Edit',
    saveBtn: 'Save',
    deleteBtn: 'Delete',
    confirmDeleteItem: 'Delete this sentence?',
    savedTopic: 'Topic saved.',
    createdTopic: 'Grammar topic created.',
    deletedTopic: 'Grammar topic deleted.',
    savedNote: 'Grammar note saved.',
    addedSentence: 'Sentence added.',
    updatedSentence: 'Sentence updated.',
    deletedSentence: 'Sentence deleted.',
  },
  my: {
    title: 'Grammar မှတ်စုများ',
    subtitle: 'Android အက်ပ်သို့ sync လုပ်နိုင်သော Grammar ခေါင်းစဉ်များ၊ မှတ်စုများနှင့် စာကြောင်းများကို စီမံပါ။',
    refresh: 'ပြန်စစ်ရန်',
    newTopic: 'Grammar ခေါင်းစဉ်အသစ်',
    createTopicTitle: 'Grammar ခေါင်းစဉ်အသစ် ဖန်တီးရန်',
    titleLabel: 'ခေါင်းစဉ်အမည်',
    titlePlaceholder: 'ဥပမာ - Present Perfect Tense',
    groupLabel: 'အုပ်စု',
    ruleLabel: 'Rule အကျဉ်း (ရွေးချယ်နိုင်)',
    rulePlaceholder: 'ဥပမာ - have / has + V3',
    statusLabel: 'အခြေအနေ',
    sortOrderLabel: 'စီစဉ်မှု အမှတ်စဉ်',
    createBtn: 'ခေါင်းစဉ် ဖန်တီးမည်',
    cancelBtn: 'မလုပ်တော့ပါ',
    allGroups: 'အုပ်စု အားလုံး',
    standardGroup: 'Grammar ခေါင်းစဉ်များ',
    pastExamGroup: 'မေးခွန်းဟောင်း',
    allStatuses: 'အခြေအနေ အားလုံး',
    published: 'ထုတ်ဝေပြီး',
    draft: 'မူကြမ်း',
    archived: 'သိမ်းဆည်းပြီး',
    searchTopics: 'ခေါင်းစဉ်၊ rule သို့မဟုတ် slug ရှာရန်',
    emptyTopics: 'ဒေတာဘေ့စ်တွင် Grammar ခေါင်းစဉ် မရှိသေးပါ။ အပေါ်မှ ဖန်တီးနိုင်သည် သို့မဟုတ် backend တွင် `npm run db:seed-grammar-notes` ဖြင့် seed လုပ်နိုင်ပါသည်။',
    noMatchingTopics: 'ကိုက်ညီသော Grammar ခေါင်းစဉ် မရှိပါ။',
    blocksCount: 'မှတ်စု အပိုင်း',
    itemsCount: 'စာကြောင်း',
    openTopic: 'ဖွင့်ရန်',
    backToList: 'Grammar စာရင်းသို့ ပြန်သွားရန်',
    detailsSection: 'ခေါင်းစဉ် အချက်အလက်',
    saveDetails: 'အချက်အလက် သိမ်းရန်',
    deleteTopic: 'ခေါင်းစဉ် ဖျက်ရန်',
    confirmDeleteTopic: 'ဤ Grammar ခေါင်းစဉ်နှင့် စာကြောင်းအားလုံးကို ဖျက်မည်လား။ ပြန်ယူ၍ မရပါ။',
    noteSection: 'Grammar မှတ်စု အပိုင်းများ',
    noteHint: 'စာလုံးအမည်းပြရန် **text** ပုံစံဖြင့် ရေးနိုင်ပါသည်။',
    addBlock: 'အပိုင်းအသစ် ထည့်ရန်',
    previewOn: 'အစမ်းကြည့် ပိတ်ရန်',
    previewOff: 'မှတ်စု အစမ်းကြည့်ရန်',
    saveNote: 'မှတ်စု သိမ်းရန်',
    emptyNoteBlocks: 'မှတ်စု အပိုင်း မရှိသေးပါ။ ခေါင်းစဉ်၊ စာပိုဒ်၊ ဥပမာ သို့မဟုတ် အချက်အလက် ထည့်ပါ။',
    blockTypes: {
      heading: 'ခေါင်းစဉ်',
      paragraph: 'စာပိုဒ်',
      example: 'ဥပမာ',
      bullet: 'အချက်အလက်',
    } as Record<NoteBlockType, string>,
    sentencesSection: 'စမ်းဖြေရန် စာကြောင်းများ',
    addSentenceTitle: 'စာကြောင်းတစ်ကြောင်း ထည့်ရန်',
    promptLabel: 'မေးခွန်း / စာကြောင်း',
    promptPlaceholder: 'ဥပမာ - She wrote a letter. (Change to passive voice)',
    answerLabel: 'အဖြေ',
    answerPlaceholder: 'ဥပမာ - A letter was written by her.',
    addSentenceBtn: 'စာကြောင်း ထည့်ရန်',
    bulkImportTitle: 'JSON မှ အစုလိုက် ထည့်ရန်',
    bulkImportToggle: 'JSON သွင်းရန်',
    bulkUploadFile: '.json ဖိုင် ရွေးရန်',
    bulkHint: '{ "q": "...", "a": "..." } သို့မဟုတ် { "prompt": "...", "answer": "..." } ပါ JSON array ထည့်ပါ (တစ်ကြိမ်လျှင် ၅၀၀ အထိ)။',
    skipDuplicates: 'ရှိပြီးသား စာကြောင်းတူများကို ကျော်သွားမည်',
    importBtn: 'စာကြောင်းများ သွင်းမည်',
    validItemsFound: 'သွင်းရန် အဆင်သင့်',
    searchSentences: 'စာကြောင်း ရှာရန်',
    noSentences: 'ဤခေါင်းစဉ်တွင် စာကြောင်း မရှိသေးပါ။',
    editBtn: 'ပြင်ရန်',
    saveBtn: 'သိမ်းရန်',
    deleteBtn: 'ဖျက်ရန်',
    confirmDeleteItem: 'ဤစာကြောင်းကို ဖျက်မည်လား။',
    savedTopic: 'ခေါင်းစဉ် သိမ်းပြီးပါပြီ။',
    createdTopic: 'Grammar ခေါင်းစဉ် ဖန်တီးပြီးပါပြီ။',
    deletedTopic: 'Grammar ခေါင်းစဉ် ဖျက်ပြီးပါပြီ။',
    savedNote: 'Grammar မှတ်စု သိမ်းပြီးပါပြီ။',
    addedSentence: 'စာကြောင်း ထည့်ပြီးပါပြီ။',
    updatedSentence: 'စာကြောင်း ပြင်ပြီးပါပြီ။',
    deletedSentence: 'စာကြောင်း ဖျက်ပြီးပါပြီ။',
  },
} as const;

function renderBoldText(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    return <Fragment key={idx}>{part}</Fragment>;
  });
}

function parseBulkJson(raw: string): { items: BulkImportEntry[]; error?: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { items: [] };
  try {
    const parsed = JSON.parse(trimmed) as unknown;
    if (!Array.isArray(parsed)) return { items: [], error: 'JSON root must be an array' };
    const valid = parsed.filter((entry): entry is BulkImportEntry => {
      if (!entry || typeof entry !== 'object') return false;
      const obj = entry as Record<string, unknown>;
      const q = typeof obj.prompt === 'string' ? obj.prompt.trim() : typeof obj.q === 'string' ? obj.q.trim() : '';
      const a = typeof obj.answer === 'string' ? obj.answer.trim() : typeof obj.a === 'string' ? obj.a.trim() : '';
      return q.length > 0 && a.length > 0;
    });
    if (valid.length === 0) return { items: [], error: 'No valid { q/prompt, a/answer } items found' };
    return { items: valid.slice(0, 500) };
  } catch (err) {
    return { items: [], error: err instanceof Error ? err.message : 'Invalid JSON' };
  }
}

const SENTENCES_PAGE_SIZE = 20;

export function GrammarDesk({
  canWrite,
  onDirtyChange,
}: {
  canWrite: boolean;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const { lang, formatDate } = useI18n();
  const labels = copy[lang];
  const numberFmt = new Intl.NumberFormat(lang === 'my' ? 'my-MM' : 'en-US');

  const [topics, setTopics] = useState<GrammarTopicSummary[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [groupFilter, setGroupFilter] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [searchTerm, setSearchTerm] = useState('');
  const [reloadTick, setReloadTick] = useState(0);

  const [creating, setCreating] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newGroup, setNewGroup] = useState<GrammarGroup>('STANDARD');
  const [newRule, setNewRule] = useState('');
  const [newStatus, setNewStatus] = useState<GrammarTopicStatus>('PUBLISHED');

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<GrammarTopicDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [editTitle, setEditTitle] = useState('');
  const [editGroup, setEditGroup] = useState<GrammarGroup>('STANDARD');
  const [editRule, setEditRule] = useState('');
  const [editStatus, setEditStatus] = useState<GrammarTopicStatus>('PUBLISHED');
  const [editSortOrder, setEditSortOrder] = useState(0);
  const [blocks, setBlocks] = useState<NoteBlock[]>([]);
  const [showPreview, setShowPreview] = useState(false);

  const [newPrompt, setNewPrompt] = useState('');
  const [newAnswer, setNewAnswer] = useState('');
  const [sentenceFilter, setSentenceFilter] = useState('');
  const [sentencePage, setSentencePage] = useState(0);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editItemPrompt, setEditItemPrompt] = useState('');
  const [editItemAnswer, setEditItemAnswer] = useState('');

  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [skipDuplicates, setSkipDuplicates] = useState(true);

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const [dialog, setDialog] = useState<AdminDialogState | null>(null);

  const isDirty = useMemo(() => {
    if (creating && (newTitle.trim() || newRule.trim())) return true;
    if (editingItemId !== null) return true;
    if (detail) {
      const detailsChanged =
        editTitle !== detail.title ||
        editGroup !== detail.group ||
        editRule !== (detail.rule ?? '') ||
        editStatus !== detail.status ||
        editSortOrder !== detail.sortOrder;
      if (detailsChanged) return true;
      if (JSON.stringify(blocks) !== JSON.stringify(detail.noteBlocks)) return true;
    }
    return false;
  }, [creating, newTitle, newRule, editingItemId, detail, editTitle, editGroup, editRule, editStatus, editSortOrder, blocks]);

  useEffect(() => {
    onDirtyChange?.(isDirty);
    if (!isDirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
      onDirtyChange?.(false);
    };
  }, [isDirty, onDirtyChange]);

  useEffect(() => {
    setSentencePage(0);
  }, [selectedId, sentenceFilter]);

  useEffect(() => {
    const controller = new AbortController();
    setLoadingList(true);
    setError('');
    void api<{ items: GrammarTopicSummary[] }>(
      query('/admin/grammar-notes/topics', {
        group: groupFilter || undefined,
        status: statusFilter || undefined,
        search: searchTerm.trim() || undefined,
      }),
      { signal: controller.signal },
    )
      .then((res) => {
        if (!controller.signal.aborted) setTopics(res.items);
      })
      .catch((failure) => {
        if (!controller.signal.aborted) setError(message(failure));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingList(false);
      });
    return () => controller.abort();
  }, [groupFilter, statusFilter, searchTerm, reloadTick]);

  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      return;
    }
    const controller = new AbortController();
    setLoadingDetail(true);
    setError('');
    void api<GrammarTopicDetail>(`/admin/grammar-notes/topics/${selectedId}`, { signal: controller.signal })
      .then((res) => {
        if (controller.signal.aborted) return;
        setDetail(res);
        setEditTitle(res.title);
        setEditGroup(res.group);
        setEditRule(res.rule ?? '');
        setEditStatus(res.status);
        setEditSortOrder(res.sortOrder);
        setBlocks(res.noteBlocks);
      })
      .catch((failure) => {
        if (!controller.signal.aborted) setError(message(failure));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingDetail(false);
      });
    return () => controller.abort();
  }, [selectedId]);

  function refreshAll() {
    setReloadTick((v) => v + 1);
  }

  async function refreshDetail(topicId: string) {
    const res = await api<GrammarTopicDetail>(`/admin/grammar-notes/topics/${topicId}`);
    setDetail(res);
    setEditTitle(res.title);
    setEditGroup(res.group);
    setEditRule(res.rule ?? '');
    setEditStatus(res.status);
    setEditSortOrder(res.sortOrder);
    setBlocks(res.noteBlocks);
    refreshAll();
  }

  async function handleCreateTopic(event: FormEvent) {
    event.preventDefault();
    if (busy || !newTitle.trim()) return;
    setBusy(true);
    setError('');
    setFeedback('');
    try {
      const created = await api<GrammarTopicDetail>('/admin/grammar-notes/topics', {
        method: 'POST',
        body: JSON.stringify({
          title: newTitle.trim(),
          group: newGroup,
          rule: newRule.trim() || null,
          status: newStatus,
        }),
      });
      setCreating(false);
      setNewTitle('');
      setNewRule('');
      setFeedback(labels.createdTopic);
      setSelectedId(created.id);
      setDetail(created);
      setEditTitle(created.title);
      setEditGroup(created.group);
      setEditRule(created.rule ?? '');
      setEditStatus(created.status);
      setEditSortOrder(created.sortOrder);
      setBlocks(created.noteBlocks);
      refreshAll();
    } catch (failure) {
      setError(message(failure));
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveDetails(event: FormEvent) {
    event.preventDefault();
    if (!detail || busy || !editTitle.trim()) return;
    setBusy(true);
    setError('');
    setFeedback('');
    try {
      await api(`/admin/grammar-notes/topics/${detail.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: editTitle.trim(),
          group: editGroup,
          rule: editRule.trim() || null,
          status: editStatus,
          sortOrder: Number.isFinite(editSortOrder) ? Math.max(0, editSortOrder) : 0,
        }),
      });
      await refreshDetail(detail.id);
      setFeedback(labels.savedTopic);
    } catch (failure) {
      setError(message(failure));
    } finally {
      setBusy(false);
    }
  }

  function handleDeleteTopic() {
    if (!detail || busy) return;
    const target = detail;
    setDialog({
      title: labels.deleteTopic,
      description: labels.confirmDeleteTopic,
      summary: target.title,
      confirmLabel: labels.deleteBtn,
      tone: 'destructive',
      onConfirm: () => {
        setBusy(true);
        setError('');
        setFeedback('');
        void api(`/admin/grammar-notes/topics/${target.id}`, { method: 'DELETE' })
          .then(() => {
            setSelectedId(null);
            setDetail(null);
            setFeedback(labels.deletedTopic);
            refreshAll();
          })
          .catch((failure) => setError(message(failure)))
          .finally(() => setBusy(false));
      },
    });
  }

  async function handleSaveNotes() {
    if (!detail || busy) return;
    setBusy(true);
    setError('');
    setFeedback('');
    try {
      const cleaned = blocks
        .map((block) => ({ type: block.type, text: block.text.trim() }))
        .filter((block) => block.text.length > 0);
      await api(`/admin/grammar-notes/topics/${detail.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ noteBlocks: cleaned }),
      });
      await refreshDetail(detail.id);
      setFeedback(labels.savedNote);
    } catch (failure) {
      setError(message(failure));
    } finally {
      setBusy(false);
    }
  }

  async function handleAddSentence(event: FormEvent) {
    event.preventDefault();
    if (!detail || busy || !newPrompt.trim() || !newAnswer.trim()) return;
    setBusy(true);
    setError('');
    setFeedback('');
    try {
      await api(`/admin/grammar-notes/topics/${detail.id}/items`, {
        method: 'POST',
        body: JSON.stringify({ prompt: newPrompt.trim(), answer: newAnswer.trim() }),
      });
      setNewPrompt('');
      setNewAnswer('');
      await refreshDetail(detail.id);
      setFeedback(labels.addedSentence);
    } catch (failure) {
      setError(message(failure));
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveItem(itemId: string) {
    if (!detail || busy || !editItemPrompt.trim() || !editItemAnswer.trim()) return;
    setBusy(true);
    setError('');
    setFeedback('');
    try {
      await api(`/admin/grammar-notes/topics/${detail.id}/items/${itemId}`, {
        method: 'PATCH',
        body: JSON.stringify({ prompt: editItemPrompt.trim(), answer: editItemAnswer.trim() }),
      });
      setEditingItemId(null);
      await refreshDetail(detail.id);
      setFeedback(labels.updatedSentence);
    } catch (failure) {
      setError(message(failure));
    } finally {
      setBusy(false);
    }
  }

  function handleDeleteItem(itemId: string) {
    if (!detail || busy) return;
    const targetTopicId = detail.id;
    const targetItem = detail.items.find((item) => item.id === itemId);
    setDialog({
      title: labels.deleteBtn,
      description: labels.confirmDeleteItem,
      summary: targetItem?.prompt,
      confirmLabel: labels.deleteBtn,
      tone: 'destructive',
      onConfirm: () => {
        setBusy(true);
        setError('');
        setFeedback('');
        void api(`/admin/grammar-notes/topics/${targetTopicId}/items/${itemId}`, { method: 'DELETE' })
          .then(async () => {
            await refreshDetail(targetTopicId);
            setFeedback(labels.deletedSentence);
          })
          .catch((failure) => setError(message(failure)))
          .finally(() => setBusy(false));
      },
    });
  }

  const parsedBulk = useMemo(() => parseBulkJson(bulkText), [bulkText]);

  async function handleBulkImport() {
    if (!detail || busy || parsedBulk.items.length === 0) return;
    setBusy(true);
    setError('');
    setFeedback('');
    try {
      const res = await api<{ added: number; skipped: number; totalItems: number }>(
        `/admin/grammar-notes/topics/${detail.id}/items/bulk`,
        {
          method: 'POST',
          body: JSON.stringify({ items: parsedBulk.items, skipDuplicates }),
        },
      );
      setBulkText('');
      setBulkOpen(false);
      await refreshDetail(detail.id);
      setFeedback(
        lang === 'my'
          ? `စာကြောင်း ${res.added} ခု ထည့်ပြီး (${res.skipped} ခု ကျော်ခဲ့သည်)။`
          : `Imported ${res.added} sentences (${res.skipped} skipped).`,
      );
    } catch (failure) {
      setError(message(failure));
    } finally {
      setBusy(false);
    }
  }

  function handleJsonFileUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setBulkText(reader.result);
    };
    reader.readAsText(file);
    event.target.value = '';
  }

  function moveBlock(index: number, delta: number) {
    const target = index + delta;
    if (target < 0 || target >= blocks.length) return;
    const next = blocks.slice();
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved!);
    setBlocks(next);
  }

  const statusLabel = (status: GrammarTopicStatus) =>
    status === 'PUBLISHED' ? labels.published : status === 'DRAFT' ? labels.draft : labels.archived;
  const groupLabel = (group: GrammarGroup) =>
    group === 'PAST_EXAM' ? labels.pastExamGroup : labels.standardGroup;

  const filteredSentences = useMemo(() => {
    if (!detail) return [];
    const needle = sentenceFilter.trim().toLowerCase();
    if (!needle) return detail.items;
    return detail.items.filter(
      (item) => item.prompt.toLowerCase().includes(needle) || item.answer.toLowerCase().includes(needle),
    );
  }, [detail, sentenceFilter]);
  const totalSentencePages = Math.max(1, Math.ceil(filteredSentences.length / SENTENCES_PAGE_SIZE));
  const currentSentencePage = Math.min(sentencePage, totalSentencePages - 1);
  const pageSentences = filteredSentences.slice(
    currentSentencePage * SENTENCES_PAGE_SIZE,
    (currentSentencePage + 1) * SENTENCES_PAGE_SIZE,
  );

  function confirmLeaveIfDirty(nextAction: () => void) {
    if (!isDirty) {
      nextAction();
      return;
    }
    setDialog({
      title: lang === 'en' ? 'Discard unsaved changes?' : 'မသိမ်းရသေးသော ပြင်ဆင်ချက်များကို ပယ်ဖျက်မလား။',
      description: lang === 'en'
        ? 'You have unsaved edits in this Grammar topic. Switching now will lose them.'
        : 'ဤ Grammar ခေါင်းစဉ်တွင် မသိမ်းရသေးသော ပြင်ဆင်ချက်များ ရှိနေပါသည်။ ပြောင်းလဲပါက ပျောက်ဆုံးသွားပါမည်။',
      confirmLabel: lang === 'en' ? 'Discard & continue' : 'ပယ်ဖျက်ပြီး ဆက်သွားမည်',
      tone: 'destructive',
      onConfirm: nextAction,
    });
  }

  function openTopic(topicId: string) {
    if (topicId === selectedId && !creating) return;
    confirmLeaveIfDirty(() => {
      setCreating(false);
      setEditingItemId(null);
      setShowPreview(false);
      setBulkOpen(false);
      setError('');
      setFeedback('');
      setSelectedId(topicId);
    });
  }

  function openCreateForm() {
    confirmLeaveIfDirty(() => {
      setSelectedId(null);
      setDetail(null);
      setEditingItemId(null);
      setError('');
      setFeedback('');
      setCreating(true);
    });
  }

  function backToTopicList() {
    confirmLeaveIfDirty(() => {
      setCreating(false);
      setSelectedId(null);
      setDetail(null);
      setEditingItemId(null);
      setError('');
      setFeedback('');
    });
  }

  const paneOpen = Boolean(selectedId || creating);

  return (
    <div className={`notes-columns ${paneOpen ? 'is-mobile-editor' : 'is-mobile-list'}`}>
      <aside className="notes-sidebar" aria-label={labels.title}>
        <div className="notes-sidebar-head">
          <div>
            <h2 className="notes-sidebar-title flex items-center gap-2">
              <BookOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{labels.title}</span>
            </h2>
            <span className="notes-sidebar-count">{numberFmt.format(topics.length)}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={refreshAll}
              disabled={loadingList}
              aria-label={labels.refresh}
              title={labels.refresh}
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            </Button>
            {canWrite && (
              <Button type="button" size="sm" onClick={openCreateForm} className="gap-1.5">
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{lang === 'en' ? 'New' : 'အသစ်'}</span>
              </Button>
            )}
          </div>
        </div>

        <div className="notes-sidebar-filters stack gap-2">
          <input
            type="search"
            placeholder={labels.searchTopics}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
          <div className="grid grid-cols-2 gap-2">
            <select aria-label={labels.groupLabel} value={groupFilter} onChange={(e) => setGroupFilter(e.target.value)}>
              <option value="">{labels.allGroups}</option>
              <option value="STANDARD">{labels.standardGroup}</option>
              <option value="PAST_EXAM">{labels.pastExamGroup}</option>
            </select>
            <select aria-label={labels.statusLabel} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">{labels.allStatuses}</option>
              <option value="PUBLISHED">{labels.published}</option>
              <option value="DRAFT">{labels.draft}</option>
              <option value="ARCHIVED">{labels.archived}</option>
            </select>
          </div>
        </div>

        {loadingList ? (
          <div className="h-48 rounded-xl skeleton m-3" role="status" />
        ) : topics.length === 0 ? (
          <p className="p-4 text-sm text-slate-600">
            {groupFilter || statusFilter || searchTerm.trim() ? labels.noMatchingTopics : labels.emptyTopics}
          </p>
        ) : (
          <ul className="notes-index">
            {topics.map((topic) => (
              <li key={topic.id}>
                <button
                  type="button"
                  className="notes-index-row"
                  aria-current={selectedId === topic.id && !creating ? 'true' : undefined}
                  onClick={() => openTopic(topic.id)}
                >
                  <span className="notes-index-title">{topic.title}</span>
                  <span className="notes-index-meta">
                    <span>{groupLabel(topic.group)}</span>
                    <span>·</span>
                    <span>{statusLabel(topic.status)}</span>
                    <span>·</span>
                    <span>{numberFmt.format(topic.itemCount)} {labels.itemsCount}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </aside>

      <section className="notes-editor-shell stack">
        <div className="notes-mobile-back">
          <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={backToTopicList}>
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>{labels.backToList}</span>
          </Button>
        </div>

        {feedback && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm flex items-center gap-2" role="status">
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{feedback}</span>
          </div>
        )}
        {error && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-center gap-2" role="alert">
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {creating && canWrite ? (
          <form className="panel stack" onSubmit={handleCreateTopic}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold">{labels.createTopicTitle}</h2>
              <Button type="button" variant="ghost" size="sm" onClick={backToTopicList}>
                {labels.cancelBtn}
              </Button>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              <label>
                <span>{labels.titleLabel}</span>
                <input
                  required
                  maxLength={160}
                  placeholder={labels.titlePlaceholder}
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                />
              </label>
              <label>
                <span>{labels.ruleLabel}</span>
                <input
                  maxLength={160}
                  placeholder={labels.rulePlaceholder}
                  value={newRule}
                  onChange={(e) => setNewRule(e.target.value)}
                />
              </label>
              <label>
                <span>{labels.groupLabel}</span>
                <select value={newGroup} onChange={(e) => setNewGroup(e.target.value as GrammarGroup)}>
                  <option value="STANDARD">{labels.standardGroup}</option>
                  <option value="PAST_EXAM">{labels.pastExamGroup}</option>
                </select>
              </label>
              <label>
                <span>{labels.statusLabel}</span>
                <select value={newStatus} onChange={(e) => setNewStatus(e.target.value as GrammarTopicStatus)}>
                  <option value="PUBLISHED">{labels.published}</option>
                  <option value="DRAFT">{labels.draft}</option>
                </select>
              </label>
            </div>
            <div className="flex gap-2">
              <Button type="submit" size="sm" disabled={busy || !newTitle.trim()}>{labels.createBtn}</Button>
              <Button type="button" variant="outline" size="sm" onClick={backToTopicList}>{labels.cancelBtn}</Button>
            </div>
          </form>
        ) : selectedId ? (
          <>
            {detail && (
              <div className="panel flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="text-base font-semibold">{detail.title}</h2>
                  <p className="text-xs text-slate-500">
                    {groupLabel(detail.group)} · {statusLabel(detail.status)} · {numberFmt.format(detail.noteBlocks.length)} {labels.blocksCount} · {numberFmt.format(detail.items.length)} {labels.itemsCount} · {formatDate(detail.updatedAt)}
                  </p>
                </div>
                {canWrite && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={handleDeleteTopic}
                    className="gap-1.5 text-rose-700 border-rose-200 hover:bg-rose-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{labels.deleteTopic}</span>
                  </Button>
                )}
              </div>
            )}

            {loadingDetail && !detail ? (
              <div className="h-48 rounded-xl skeleton" role="status" />
            ) : detail ? (
              <>
                <form className="panel stack" onSubmit={handleSaveDetails}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold">{labels.detailsSection}</h3>
                    <span className="text-xs text-slate-500">slug: <code>{detail.slug}</code></span>
                  </div>
                  <div className="grid gap-3 md:grid-cols-2">
                    <label>
                      <span>{labels.titleLabel}</span>
                      <input
                        required
                        maxLength={160}
                        disabled={!canWrite}
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                      />
                    </label>
                    <label>
                      <span>{labels.ruleLabel}</span>
                      <input
                        maxLength={160}
                        disabled={!canWrite}
                        placeholder={labels.rulePlaceholder}
                        value={editRule}
                        onChange={(e) => setEditRule(e.target.value)}
                      />
                    </label>
                    <label>
                      <span>{labels.groupLabel}</span>
                      <select
                        disabled={!canWrite}
                        value={editGroup}
                        onChange={(e) => setEditGroup(e.target.value as GrammarGroup)}
                      >
                        <option value="STANDARD">{labels.standardGroup}</option>
                        <option value="PAST_EXAM">{labels.pastExamGroup}</option>
                      </select>
                    </label>
                    <div className="grid grid-cols-2 gap-3">
                      <label>
                        <span>{labels.statusLabel}</span>
                        <select
                          disabled={!canWrite}
                          value={editStatus}
                          onChange={(e) => setEditStatus(e.target.value as GrammarTopicStatus)}
                        >
                          <option value="PUBLISHED">{labels.published}</option>
                          <option value="DRAFT">{labels.draft}</option>
                          <option value="ARCHIVED">{labels.archived}</option>
                        </select>
                      </label>
                      <label>
                        <span>{labels.sortOrderLabel}</span>
                        <input
                          type="number"
                          min={0}
                          max={100000}
                          disabled={!canWrite}
                          value={editSortOrder}
                          onChange={(e) => setEditSortOrder(Number(e.target.value) || 0)}
                        />
                      </label>
                    </div>
                  </div>
                  {canWrite && (
                    <div>
                      <Button type="submit" size="sm" disabled={busy || !editTitle.trim()} className="gap-1.5">
                        <Save className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{labels.saveDetails}</span>
                      </Button>
                    </div>
                  )}
                </form>

                <section className="panel stack">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold">{labels.noteSection}</h3>
                      <p className="text-xs text-slate-500">{labels.noteHint}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setShowPreview((v) => !v)}
                        className="gap-1.5"
                      >
                        {showPreview ? <EyeOff className="w-3.5 h-3.5" aria-hidden="true" /> : <Eye className="w-3.5 h-3.5" aria-hidden="true" />}
                        <span>{showPreview ? labels.previewOn : labels.previewOff}</span>
                      </Button>
                      {canWrite && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setBlocks((prev) => [...prev, { type: 'paragraph', text: '' }])}
                          className="gap-1.5"
                        >
                          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{labels.addBlock}</span>
                        </Button>
                      )}
                    </div>
                  </div>

                  {showPreview && blocks.length > 0 && (
                    <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 stack text-sm">
                      {blocks.map((block, idx) => {
                        if (!block.text.trim()) return null;
                        if (block.type === 'heading') {
                          return <h4 key={idx} className="font-semibold text-base">{block.text}</h4>;
                        }
                        if (block.type === 'example') {
                          return (
                            <div key={idx} className="p-2.5 rounded-lg bg-card border border-slate-200">
                              {renderBoldText(block.text)}
                            </div>
                          );
                        }
                        if (block.type === 'bullet') {
                          return <div key={idx} className="flex gap-2"><span>•</span><span>{renderBoldText(block.text)}</span></div>;
                        }
                        return <p key={idx}>{renderBoldText(block.text)}</p>;
                      })}
                    </div>
                  )}

                  {blocks.length === 0 ? (
                    <p className="text-sm text-slate-500">{labels.emptyNoteBlocks}</p>
                  ) : (
                    <div className="stack">
                      {blocks.map((block, index) => (
                        <div key={index} className="p-3 rounded-xl border border-slate-200 stack">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <select
                              disabled={!canWrite}
                              value={block.type}
                              onChange={(e) => {
                                const nextType = e.target.value as NoteBlockType;
                                setBlocks((prev) => prev.map((b, i) => (i === index ? { ...b, type: nextType } : b)));
                              }}
                              className="max-w-[12rem]"
                            >
                              {(['heading', 'paragraph', 'example', 'bullet'] as NoteBlockType[]).map((type) => (
                                <option key={type} value={type}>{labels.blockTypes[type]}</option>
                              ))}
                            </select>
                            {canWrite && (
                              <div className="flex items-center gap-1">
                                <Button type="button" variant="outline" size="sm" disabled={index === 0} onClick={() => moveBlock(index, -1)}>
                                  <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                                </Button>
                                <Button type="button" variant="outline" size="sm" disabled={index === blocks.length - 1} onClick={() => moveBlock(index, 1)}>
                                  <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                                </Button>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => setBlocks((prev) => prev.filter((_, i) => i !== index))}
                                >
                                  <Trash2 className="w-3.5 h-3.5 text-rose-600" aria-hidden="true" />
                                </Button>
                              </div>
                            )}
                          </div>
                          <textarea
                            rows={block.type === 'heading' ? 1 : 2}
                            maxLength={4000}
                            disabled={!canWrite}
                            value={block.text}
                            onChange={(e) => {
                              const value = e.target.value;
                              setBlocks((prev) => prev.map((b, i) => (i === index ? { ...b, text: value } : b)));
                            }}
                          />
                        </div>
                      ))}
                    </div>
                  )}

                  {canWrite && (
                    <div>
                      <Button type="button" size="sm" disabled={busy} onClick={handleSaveNotes} className="gap-1.5">
                        <Save className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{labels.saveNote}</span>
                      </Button>
                    </div>
                  )}
                </section>

                <section className="panel stack">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold">
                      {labels.sentencesSection} ({detail.items.length})
                    </h3>
                    {canWrite && (
                      <Button type="button" variant="outline" size="sm" onClick={() => setBulkOpen((v) => !v)} className="gap-1.5">
                        <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{labels.bulkImportToggle}</span>
                      </Button>
                    )}
                  </div>

                  {canWrite && bulkOpen && (
                    <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 stack">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="text-sm font-semibold">{labels.bulkImportTitle}</h4>
                        <label className="text-xs font-medium underline cursor-pointer">
                          <span>{labels.bulkUploadFile}</span>
                          <input type="file" accept=".json,application/json" className="hidden" onChange={handleJsonFileUpload} />
                        </label>
                      </div>
                      <p className="text-xs text-slate-500">{labels.bulkHint}</p>
                      <textarea
                        rows={5}
                        placeholder='[{"q": "He plays football.", "a": "Football is played by him."}]'
                        value={bulkText}
                        onChange={(e) => setBulkText(e.target.value)}
                      />
                      {parsedBulk.error && <p className="text-xs text-rose-600">{parsedBulk.error}</p>}
                      {parsedBulk.items.length > 0 && (
                        <p className="text-xs text-emerald-700 font-medium">
                          {labels.validItemsFound}: {parsedBulk.items.length}
                        </p>
                      )}
                      <label className="flex items-center gap-2 text-sm">
                        <input type="checkbox" checked={skipDuplicates} onChange={(e) => setSkipDuplicates(e.target.checked)} />
                        <span>{labels.skipDuplicates}</span>
                      </label>
                      <div className="flex gap-2">
                        <Button type="button" size="sm" disabled={busy || parsedBulk.items.length === 0} onClick={handleBulkImport}>
                          {labels.importBtn}
                        </Button>
                        <Button type="button" variant="outline" size="sm" onClick={() => setBulkOpen(false)}>
                          {labels.cancelBtn}
                        </Button>
                      </div>
                    </div>
                  )}

                  {canWrite && (
                    <form className="p-3 rounded-xl border border-slate-200 stack" onSubmit={handleAddSentence}>
                      <h4 className="text-sm font-semibold">{labels.addSentenceTitle}</h4>
                      <div className="grid gap-3 md:grid-cols-2">
                        <label>
                          <span>{labels.promptLabel}</span>
                          <textarea
                            required
                            rows={2}
                            maxLength={2000}
                            placeholder={labels.promptPlaceholder}
                            value={newPrompt}
                            onChange={(e) => setNewPrompt(e.target.value)}
                          />
                        </label>
                        <label>
                          <span>{labels.answerLabel}</span>
                          <textarea
                            required
                            rows={2}
                            maxLength={2000}
                            placeholder={labels.answerPlaceholder}
                            value={newAnswer}
                            onChange={(e) => setNewAnswer(e.target.value)}
                          />
                        </label>
                      </div>
                      <div>
                        <Button type="submit" size="sm" disabled={busy || !newPrompt.trim() || !newAnswer.trim()} className="gap-1.5">
                          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{labels.addSentenceBtn}</span>
                        </Button>
                      </div>
                    </form>
                  )}

                  <input
                    type="search"
                    placeholder={labels.searchSentences}
                    value={sentenceFilter}
                    onChange={(e) => setSentenceFilter(e.target.value)}
                  />

                  {filteredSentences.length === 0 ? (
                    <p className="text-sm text-slate-500">{labels.noSentences}</p>
                  ) : (
                    <div className="stack">
                      {totalSentencePages > 1 && (
                        <div className="notes-mini-pager" role="navigation" aria-label={lang === 'en' ? 'Sentence pages' : 'စာကြောင်း စာမျက်နှာများ'}>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={currentSentencePage === 0}
                            onClick={() => setSentencePage((p) => Math.max(0, p - 1))}
                            aria-label={lang === 'en' ? 'Previous page' : 'ယခင်စာမျက်နှာ'}
                          >
                            <ChevronLeft size={15} aria-hidden="true" />
                          </Button>
                          <div className="notes-mini-pager-pages">
                            {visiblePages(currentSentencePage + 1, totalSentencePages).map((entry, i) =>
                              entry === 'ellipsis' ? (
                                <span key={`ge-${i}`} className="notes-mini-ellipsis" aria-hidden="true">…</span>
                              ) : (
                                <button
                                  key={entry}
                                  type="button"
                                  className={`notes-mini-page-btn ${entry - 1 === currentSentencePage ? 'is-current' : ''}`}
                                  aria-current={entry - 1 === currentSentencePage ? 'page' : undefined}
                                  onClick={() => setSentencePage(entry - 1)}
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
                            disabled={currentSentencePage >= totalSentencePages - 1}
                            onClick={() => setSentencePage((p) => Math.min(totalSentencePages - 1, p + 1))}
                            aria-label={lang === 'en' ? 'Next page' : 'နောက်စာမျက်နှာ'}
                          >
                            <ChevronRight size={15} aria-hidden="true" />
                          </Button>
                        </div>
                      )}
                      {pageSentences.map((item, idx) => (
                        <div key={item.id} className="p-3 rounded-xl border border-slate-200 stack">
                          {editingItemId === item.id ? (
                            <div className="stack">
                              <label>
                                <span>{labels.promptLabel}</span>
                                <textarea rows={2} maxLength={2000} value={editItemPrompt} onChange={(e) => setEditItemPrompt(e.target.value)} />
                              </label>
                              <label>
                                <span>{labels.answerLabel}</span>
                                <textarea rows={2} maxLength={2000} value={editItemAnswer} onChange={(e) => setEditItemAnswer(e.target.value)} />
                              </label>
                              <div className="flex gap-2">
                                <Button
                                  type="button"
                                  size="sm"
                                  disabled={busy || !editItemPrompt.trim() || !editItemAnswer.trim()}
                                  onClick={() => handleSaveItem(item.id)}
                                >
                                  {labels.saveBtn}
                                </Button>
                                <Button type="button" variant="outline" size="sm" onClick={() => setEditingItemId(null)}>
                                  {labels.cancelBtn}
                                </Button>
                              </div>
                            </div>
                          ) : (
                            <>
                              <div className="flex items-start justify-between gap-2">
                                <span className="text-xs font-semibold text-slate-500">#{currentSentencePage * SENTENCES_PAGE_SIZE + idx + 1}</span>
                                {canWrite && (
                                  <div className="flex gap-1.5">
                                    <Button
                                      type="button"
                                      variant="outline"
                                      size="sm"
                                      onClick={() => {
                                        setEditingItemId(item.id);
                                        setEditItemPrompt(item.prompt);
                                        setEditItemAnswer(item.answer);
                                      }}
                                    >
                                      {labels.editBtn}
                                    </Button>
                                    <Button
                                      type="button"
                                      variant="outline"
                                      size="sm"
                                      disabled={busy}
                                      onClick={() => handleDeleteItem(item.id)}
                                    >
                                      <Trash2 className="w-3.5 h-3.5 text-rose-600" aria-hidden="true" />
                                    </Button>
                                  </div>
                                )}
                              </div>
                              <p className="text-sm font-medium">{item.prompt}</p>
                              <p className="text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5">
                                {item.answer}
                              </p>
                            </>
                          )}
                        </div>
                      ))}
                      {totalSentencePages > 1 && (
                        <div className="notes-mini-pager" role="navigation" aria-label={lang === 'en' ? 'Sentence pages' : 'စာကြောင်း စာမျက်နှာများ'}>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={currentSentencePage === 0}
                            onClick={() => setSentencePage((p) => Math.max(0, p - 1))}
                            aria-label={lang === 'en' ? 'Previous page' : 'ယခင်စာမျက်နှာ'}
                          >
                            <ChevronLeft size={15} aria-hidden="true" />
                          </Button>
                          <span className="text-xs muted">
                            {numberFmt.format(currentSentencePage + 1)} / {numberFmt.format(totalSentencePages)}
                          </span>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={currentSentencePage >= totalSentencePages - 1}
                            onClick={() => setSentencePage((p) => Math.min(totalSentencePages - 1, p + 1))}
                            aria-label={lang === 'en' ? 'Next page' : 'နောက်စာမျက်နှာ'}
                          >
                            <ChevronRight size={15} aria-hidden="true" />
                          </Button>
                        </div>
                      )}
                    </div>
                  )}
                </section>
              </>
            ) : null}
          </>
        ) : (
          <div className="panel stack items-center text-center py-12">
            <BookOpen className="w-8 h-8 text-slate-400" aria-hidden="true" />
            <p className="font-semibold text-base">{labels.title}</p>
            <p className="text-sm text-slate-500 max-w-md">
              {lang === 'en'
                ? 'Select a Grammar topic from the list on the left to edit its note blocks and self-check sentences, or create a new topic.'
                : 'ဘယ်ဘက်စာရင်းမှ Grammar ခေါင်းစဉ်တစ်ခုကို ရွေးပြီး မှတ်စုနှင့် စာကြောင်းများ ပြင်ဆင်နိုင်သည် သို့မဟုတ် ခေါင်းစဉ်အသစ် ဖန်တီးနိုင်ပါသည်။'}
            </p>
            {canWrite && (
              <Button type="button" size="sm" onClick={openCreateForm} className="gap-1.5 mt-1">
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{labels.newTopic}</span>
              </Button>
            )}
          </div>
        )}
      </section>

      <AdminDialog state={dialog} onClose={() => setDialog(null)} />
    </div>
  );
}
