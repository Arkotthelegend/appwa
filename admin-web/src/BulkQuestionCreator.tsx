import { useEffect, useMemo, useRef, useState, type DragEvent, type KeyboardEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  FileText,
  ImagePlus,
  Layers,
  MessageSquareText,
  Plus,
  SearchCheck,
  Send,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  api,
  message,
  type Difficulty,
  type FormData,
  type Status,
  type Subject,
} from './api';
import { AdminDialog, type AdminDialogState } from './AdminDialog';
import { AssetPreview, RichText, UploadField } from './ContentPreview';
import { Button } from './components/ui/button';
import { useI18n } from './i18n';
import type { NewQuestionDefaults } from './QuestionEditor';
import {
  composeQuestionTags,
  EFFECTIVE_TYPE_ORDER,
  isEnglishSubject,
  wrongChoiceForBlank,
  type EffectiveQuestionType,
} from './questionFormat';
import { bulkQuestionLabels, type BulkQuestionLabels } from './bulkQuestionLabels';
import {
  createEmptyBulkCard,
  newBulkCardId,
  normalizeMathDelimiters,
  normalizePromptForDedup,
  parseBulkQuestionsText,
  TRUE_FALSE_CANONICAL,
  type BulkCardDraft,
} from './bulkQuestionParser';

const MAX_BULK_ITEMS = 100;
const MAX_TEXT_FILE_BYTES = 512 * 1024;
const CHOICE_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

type BulkMode = 'DRAFT' | 'SUBMIT_REVIEW' | 'PUBLISH';
type CardFilter = 'all' | 'issues' | 'duplicates';
type CardDrawer = 'explanation' | 'images' | 'settings';

type BulkReceipt = {
  created: { index: number; questionId: string; revisionId: string; status: 'DRAFT' | 'IN_REVIEW' | 'PUBLISHED' }[];
  skipped: { index: number; reason: 'already_exists' | 'duplicate_in_batch'; existingQuestionId?: string }[];
  createdCount: number;
  skippedCount: number;
  topicId: string;
  mode: BulkMode;
};

function splitTags(raw: string): string[] {
  return raw.split(/[,၊]/).map((tag) => tag.trim()).filter(Boolean);
}

function isCardUntouched(card: BulkCardDraft): boolean {
  return (
    !card.prompt.trim() &&
    !card.blankAnswer.trim() &&
    !card.explanation.trim() &&
    !card.image &&
    !card.explanationImage &&
    !card.tags.length &&
    !card.subsection &&
    !card.difficulty &&
    card.options.every(
      (opt) =>
        !opt.text.trim() ||
        (card.effectiveType === 'TRUE_FALSE' && TRUE_FALSE_CANONICAL.includes(opt.text as 'မှန်' | 'မှား')),
    )
  );
}

function buildSampleText(type: EffectiveQuestionType, lang: 'en' | 'my'): string {
  if (type === 'FILL_BLANK') {
    return lang === 'en'
      ? 'The chemical formula for water is ____. :: H2O\nThe SI unit of force is ____. :: Newton\nThe powerhouse of the cell is the ____. :: mitochondrion'
      : 'ရေ၏ ဓာတုသင်္ကေတမှာ ____ ဖြစ်သည်။ :: H2O\nအား၏ SI ယူနစ်မှာ ____ ဖြစ်သည်။ :: Newton\nအပူချိန် တိုင်းတာသည့် ကိရိယာမှာ ____ ဖြစ်သည်။ :: Thermometer';
  }
  if (type === 'TRUE_FALSE') {
    return lang === 'en'
      ? '1. Water boils at 100°C at standard atmospheric pressure.\nAnswer: True\n\n2. Sound travels faster in vacuum than in air.\nAnswer: False'
      : '၁။ ရေသည် ပုံမှန်လေထုဖိအားတွင် 100°C ၌ ဆူသည်။\nအဖြေ: မှန်\n\n၂။ အသံသည် လေဟာနယ်ထဲတွင် လေထဲထက် ပိုမြန်သည်။\nအဖြေ: မှား';
  }
  if (type === 'MULTIPLE_CHOICE') {
    return lang === 'en'
      ? '1. Which of the following are prime numbers?\nA) 2\nB) 4\nC) 5\nD) 9\nAnswer: A, C\nExplanation: 2 and 5 are divisible only by 1 and themselves.'
      : '၁။ အောက်ပါတို့အနက် သုဒ္ဓကိန်းများကို ရွေးပါ။\nက) 2\nခ) 4\nဂ) 5\nဃ) 9\nအဖြေ: က, ဂ\nရှင်းလင်းချက်: 2 နှင့် 5 သည် 1 နှင့် မိမိကိုယ်တိုင်ဖြင့်သာ ပြတ်အောင်စားနိုင်သည်။';
  }
  return lang === 'en'
    ? '1. What is the chemical symbol for water?\nA) CO2\nB) H2O\nC) O2\nD) NaCl\nAnswer: B\nExplanation: Water consists of two hydrogen atoms and one oxygen atom.\n\n2. What is the derivative of $x^2$?\nA) $x$\nB) $2x$\nC) $x^2$\nD) $2$\nAnswer: B'
    : '၁။ ရေ၏ ဓာတုသင်္ကေတမှာ အဘယ်နည်း။\nက) CO2\nခ) H2O\nဂ) O2\nဃ) NaCl\nအဖြေ: ခ\nရှင်းလင်းချက်: ရေသည် ဟိုက်ဒရိုဂျင် ၂ လုံးနှင့် အောက်ဆီဂျင် ၁ လုံး ပေါင်းစပ်ထားသည်။\n\n၂။ $x^2$ ၏ derivative မှာ အဘယ်နည်း။\nက) $x$\nခ) $2x$\nဂ) $x^2$\nဃ) $2$\nအဖြေ: ခ';
}

function validateCard(
  card: BulkCardDraft,
  topicId: string,
  commonTags: string[],
  sharedSubsection: string,
  rankedOnly: boolean,
  l: BulkQuestionLabels,
): string[] {
  const errors: string[] = [];
  if (!topicId) errors.push(l.errNoTopic);
  if (rankedOnly && card.effectiveType !== 'SINGLE_CHOICE') errors.push(l.errRankedMcqOnly);
  if (!card.prompt.trim()) errors.push(l.errEmptyPrompt);

  if (card.effectiveType === 'FILL_BLANK') {
    if (!card.blankAnswer.trim()) errors.push(l.errEmptyBlank);
  } else if (card.effectiveType === 'TRUE_FALSE') {
    const correctCount = card.options.filter((opt) => opt.isCorrect).length;
    if (correctCount !== 1) errors.push(l.errOneCorrect);
  } else {
    if (card.options.length < 2) errors.push(l.warningMissingChoices);
    const normalized = card.options.map((opt) => opt.text.trim().normalize().toLowerCase());
    if (normalized.some((text) => !text)) errors.push(l.errEmptyChoice);
    else if (new Set(normalized).size !== normalized.length) errors.push(l.errDuplicateChoice);
    const correctCount = card.options.filter((opt) => opt.isCorrect).length;
    if (card.effectiveType === 'MULTIPLE_CHOICE' && correctCount < 2) errors.push(l.errTwoCorrect);
    if (card.effectiveType === 'SINGLE_CHOICE' && correctCount !== 1) errors.push(l.errOneCorrect);
  }

  const composedTags = composeQuestionTags(
    [...commonTags, ...card.tags],
    card.effectiveType,
    card.subsection ?? sharedSubsection,
  );
  if (composedTags.length > 12 || composedTags.some((tag) => tag.length > 45)) {
    errors.push(l.errTooManyTags);
  }
  return errors;
}

function convertCardType(card: BulkCardDraft, nextType: EffectiveQuestionType): BulkCardDraft {
  if (card.effectiveType === nextType) return card;
  const prevType = card.effectiveType;
  if (nextType === 'FILL_BLANK') {
    const seed =
      card.blankAnswer.trim() ||
      (prevType !== 'TRUE_FALSE' ? card.options.find((opt) => opt.isCorrect)?.text.trim() ?? '' : '');
    return {
      ...card,
      effectiveType: nextType,
      blankAnswer: seed === '—' ? '' : seed,
      options: [],
      warnings: card.warnings.filter((w) => w !== 'missingChoices' && w !== 'tooManyChoices'),
    };
  }
  if (nextType === 'TRUE_FALSE') {
    return {
      ...card,
      effectiveType: nextType,
      options: TRUE_FALSE_CANONICAL.map((text, index) => ({ text, isCorrect: index === 0 })),
      warnings: [],
    };
  }
  if (prevType === 'FILL_BLANK') {
    const seed = card.blankAnswer.trim();
    return {
      ...card,
      effectiveType: nextType,
      options: [0, 1, 2, 3].map((index) => ({
        text: index === 0 ? seed : '',
        isCorrect: nextType === 'MULTIPLE_CHOICE' ? index < 2 : index === 0,
      })),
      warnings: [],
    };
  }
  if (prevType === 'TRUE_FALSE') {
    return {
      ...card,
      effectiveType: nextType,
      options: [0, 1, 2, 3].map((index) => ({
        text: '',
        isCorrect: nextType === 'MULTIPLE_CHOICE' ? index < 2 : index === 0,
      })),
      warnings: [],
    };
  }
  const currentCorrect = card.options.filter((opt) => opt.isCorrect).length;
  const options = card.options.map((opt, index) => ({
    ...opt,
    isCorrect:
      nextType === 'MULTIPLE_CHOICE'
        ? currentCorrect >= 2
          ? opt.isCorrect
          : opt.isCorrect || index < 2
        : index === Math.max(0, card.options.findIndex((o) => o.isCorrect)),
  }));
  return { ...card, effectiveType: nextType, options, warnings: [] };
}

function toQuestionInput(
  card: BulkCardDraft,
  topicId: string,
  sharedDifficulty: Difficulty,
  sharedSubsection: string,
  commonTags: string[],
): FormData {
  const prompt = normalizeMathDelimiters(card.prompt.trim());
  const explanation = normalizeMathDelimiters(card.explanation.trim());
  const tags = composeQuestionTags(
    [...commonTags, ...card.tags],
    card.effectiveType,
    card.subsection ?? sharedSubsection,
  );
  if (card.effectiveType === 'FILL_BLANK') {
    const answer = normalizeMathDelimiters(card.blankAnswer.trim());
    return {
      topicId,
      type: 'SINGLE_CHOICE',
      prompt,
      explanation,
      options: [
        { text: answer, isCorrect: true },
        { text: wrongChoiceForBlank(answer), isCorrect: false },
      ],
      difficulty: card.difficulty ?? sharedDifficulty,
      tags,
      references: [],
      imageId: card.image?.id ?? null,
      explanationImageId: card.explanationImage?.id ?? null,
    };
  }
  if (card.effectiveType === 'TRUE_FALSE') {
    return {
      topicId,
      type: 'TRUE_FALSE',
      prompt,
      explanation,
      options: TRUE_FALSE_CANONICAL.map((text, index) => ({
        text,
        isCorrect: Boolean(card.options[index]?.isCorrect),
      })),
      difficulty: card.difficulty ?? sharedDifficulty,
      tags,
      references: [],
      imageId: card.image?.id ?? null,
      explanationImageId: card.explanationImage?.id ?? null,
    };
  }
  return {
    topicId,
    type: card.effectiveType,
    prompt,
    explanation,
    options: card.options.map((opt) => ({
      text: normalizeMathDelimiters(opt.text.trim()),
      isCorrect: opt.isCorrect,
    })),
    difficulty: card.difficulty ?? sharedDifficulty,
    tags,
    references: [],
    imageId: card.image?.id ?? null,
    explanationImageId: card.explanationImage?.id ?? null,
  };
}

export function BulkQuestionCreator({
  catalog,
  can,
  superadmin,
  initialDefaults,
  initialRanked = false,
  onBack,
  onChange,
  onOpenQuestion,
  onViewQueue,
  onDirtyChange,
}: {
  catalog: Subject[];
  can: (permission: string) => boolean;
  superadmin: boolean;
  initialDefaults?: NewQuestionDefaults;
  initialRanked?: boolean;
  onBack: () => void;
  onChange: () => void;
  onOpenQuestion: (questionId: string) => void;
  onViewQueue: (topicId: string, status: Status) => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const { lang, effectiveTypeLabel, difficultyText } = useI18n();
  const l = bulkQuestionLabels[lang];
  const binaryChoices = lang === 'en' ? ['True', 'False'] : TRUE_FALSE_CANONICAL;

  const fallbackTopicId = catalog.find((s) => s.topics.length)?.topics[0]?.id ?? '';
  const validInitialTopic =
    initialDefaults?.topicId && catalog.some((s) => s.topics.some((t) => t.id === initialDefaults.topicId))
      ? initialDefaults.topicId
      : fallbackTopicId;

  const [topicId, setTopicId] = useState(validInitialTopic);
  const [defaultType, setDefaultType] = useState<EffectiveQuestionType>(initialDefaults?.effectiveType ?? 'SINGLE_CHOICE');
  const [subsection, setSubsection] = useState(initialDefaults?.subsection ?? '');
  const [difficulty, setDifficulty] = useState<Difficulty>('MEDIUM');
  const [commonTagsRaw, setCommonTagsRaw] = useState('');
  const [rankedOnly, setRankedOnly] = useState(Boolean(initialRanked && can('competition.manage')));
  const [moreOptionsOpen, setMoreOptionsOpen] = useState(Boolean(initialDefaults?.subsection || initialRanked));

  const [pasteOpen, setPasteOpen] = useState(true);
  const [pasteText, setPasteText] = useState('');
  const [draggingFile, setDraggingFile] = useState(false);

  const [cards, setCards] = useState<BulkCardDraft[]>(() => [
    createEmptyBulkCard(initialDefaults?.effectiveType ?? 'SINGLE_CHOICE'),
  ]);
  const [touchedIds, setTouchedIds] = useState<Record<string, boolean>>({});
  const [saveAttempted, setSaveAttempted] = useState(false);
  const [cardFilter, setCardFilter] = useState<CardFilter>('all');
  const [openDrawers, setOpenDrawers] = useState<Record<string, Partial<Record<CardDrawer, boolean>>>>({});
  const [collapsedIds, setCollapsedIds] = useState<Record<string, boolean>>({});
  const [previewAll, setPreviewAll] = useState(false);
  const [previewCardIds, setPreviewCardIds] = useState<Record<string, boolean>>({});
  const [skipDuplicates, setSkipDuplicates] = useState(true);

  const [dbDuplicates, setDbDuplicates] = useState<Record<string, string>>({});
  const [checkingDup, setCheckingDup] = useState(false);
  const [autoDup, setAutoDup] = useState(false);
  const [dupSummary, setDupSummary] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [receipt, setReceipt] = useState<BulkReceipt | null>(null);
  const [dialog, setDialog] = useState<AdminDialogState | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const focusCardIdRef = useRef<string | null>(null);
  const dupRequestIdRef = useRef(0);

  const commonTags = useMemo(() => splitTags(commonTagsRaw), [commonTagsRaw]);
  const selectedSubject = catalog.find((s) => s.topics.some((t) => t.id === topicId));
  const englishQuestion = isEnglishSubject(selectedSubject);
  const subsectionSuggestions = selectedSubject?.topics.find((t) => t.id === topicId)?.subsections ?? [];

  const allUntouched = cards.every(isCardUntouched);
  const hasPopulatedCards = !allUntouched;

  const detectedCards = useMemo(
    () => (pasteText.trim() ? parseBulkQuestionsText(pasteText, { defaultType }) : []),
    [pasteText, defaultType],
  );

  const detectedBreakdown = useMemo(() => {
    if (!detectedCards.length) return '';
    const counts = new Map<EffectiveQuestionType, number>();
    for (const c of detectedCards) counts.set(c.effectiveType, (counts.get(c.effectiveType) ?? 0) + 1);
    return [...counts.entries()]
      .map(([type, count]) => `${count} ${effectiveTypeLabel(type, englishQuestion)}`)
      .join(', ');
  }, [detectedCards, effectiveTypeLabel, englishQuestion]);

  const batchDuplicateIds = useMemo(() => {
    const seen = new Set<string>();
    const dupIds = new Set<string>();
    for (const card of cards) {
      const normalized = normalizePromptForDedup(card.prompt);
      if (!normalized) continue;
      const key = JSON.stringify([card.effectiveType, normalized]);
      if (seen.has(key)) dupIds.add(card.id);
      else seen.add(key);
    }
    return dupIds;
  }, [cards]);

  const cardErrors = useMemo(() => {
    const map: Record<string, string[]> = {};
    for (const card of cards) {
      map[card.id] = validateCard(card, topicId, commonTags, subsection, rankedOnly, l);
    }
    return map;
  }, [cards, topicId, commonTags, subsection, rankedOnly, l]);

  const issueCards = cards.filter((card) => (cardErrors[card.id]?.length ?? 0) > 0);
  const readyCount = cards.length - issueCards.length;
  const duplicateCount = cards.filter((c) => Boolean(dbDuplicates[c.id]) || batchDuplicateIds.has(c.id)).length;

  const visibleEntries = useMemo(() => {
    return cards
      .map((card, index) => ({ card, index }))
      .filter(({ card }) => {
        if (cardFilter === 'issues') return (cardErrors[card.id]?.length ?? 0) > 0;
        if (cardFilter === 'duplicates') return Boolean(dbDuplicates[card.id]) || batchDuplicateIds.has(card.id);
        return true;
      });
  }, [cards, cardFilter, cardErrors, dbDuplicates, batchDuplicateIds]);

  // Reset filter automatically if the current bucket becomes empty.
  useEffect(() => {
    if (cardFilter === 'issues' && issueCards.length === 0) setCardFilter('all');
    if (cardFilter === 'duplicates' && duplicateCount === 0) setCardFilter('all');
  }, [cardFilter, issueCards.length, duplicateCount]);

  const isDirty = !receipt && (Boolean(pasteText.trim()) || hasPopulatedCards);

  useEffect(() => {
    onDirtyChange(isDirty || saving);
    return () => onDirtyChange(false);
  }, [isDirty, saving, onDirtyChange]);

  useEffect(() => {
    if (!isDirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [isDirty]);

  useEffect(() => {
    if (!focusCardIdRef.current) return;
    const id = focusCardIdRef.current;
    focusCardIdRef.current = null;
    requestAnimationFrame(() => {
      const el = document.getElementById(`bulk-prompt-${id}`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el?.focus();
    });
  }, [cards]);

  const canSubmitReview = can('question.edit_any') || can('question.edit_own');
  const canSelfApprove = Boolean(
    superadmin || can('question.self_approve') || can('question.publish_own'),
  );
  const canReview = can('question.review') || can('question.publish_own');
  const canPublish = can('question.publish') || can('question.publish_own');
  const canDirectPublish = canSubmitReview && canSelfApprove && canReview && canPublish;

  const activeOptionChips = [
    rankedOnly ? (lang === 'en' ? 'Ranked' : 'ပြိုင်ပွဲ') : '',
    subsection.trim() ? subsection.trim() : '',
    difficulty !== 'MEDIUM' ? difficultyText[difficulty] : '',
    commonTags.length > 0 ? `${commonTags.length} tag${commonTags.length === 1 ? '' : 's'}` : '',
  ].filter(Boolean);

  function markTouched(cardId: string) {
    setTouchedIds((prev) => (prev[cardId] ? prev : { ...prev, [cardId]: true }));
  }

  function clearDbDuplicateForCard(cardId: string) {
    setDbDuplicates((prev) => {
      if (!(cardId in prev)) return prev;
      const next = { ...prev };
      delete next[cardId];
      return next;
    });
  }

  function updateCard(cardId: string, updater: (card: BulkCardDraft) => BulkCardDraft, clearsDup = false) {
    markTouched(cardId);
    setCards((prev) => prev.map((card) => (card.id === cardId ? updater(card) : card)));
    if (clearsDup) clearDbDuplicateForCard(cardId);
    setError('');
  }

  function toggleDrawer(cardId: string, drawer: CardDrawer) {
    setOpenDrawers((prev) => {
      const current = prev[cardId] ?? {};
      return { ...prev, [cardId]: { ...current, [drawer]: !current[drawer] } };
    });
  }

  function isDrawerOpen(card: BulkCardDraft, drawer: CardDrawer): boolean {
    const explicit = openDrawers[card.id]?.[drawer];
    if (explicit !== undefined) return explicit;
    if (drawer === 'explanation') return Boolean(card.explanation.trim());
    if (drawer === 'images') return Boolean(card.image || card.explanationImage);
    return false;
  }

  function handleBack() {
    if (!isDirty) {
      onBack();
      return;
    }
    setDialog({
      title: l.discardTitle,
      description: l.discardDesc,
      confirmLabel: l.discardConfirm,
      cancelLabel: l.keepEditing,
      tone: 'destructive',
      onConfirm: () => {
        onDirtyChange(false);
        onBack();
      },
    });
  }

  async function runDuplicateCheck(targetCards: BulkCardDraft[], silent = false) {
    if (!topicId) return;
    const checkable = targetCards
      .map((card) => ({ id: card.id, prompt: card.prompt.trim(), effectiveType: card.effectiveType }))
      .filter((item) => item.prompt.length > 0);
    if (!checkable.length) return;

    const reqId = ++dupRequestIdRef.current;
    setCheckingDup(true);
    setAutoDup(silent);
    if (!silent) {
      setError('');
      setDupSummary('');
    }
    try {
      const res = await api<{ matches: { index: number; existingQuestionId: string }[] }>(
        '/admin/questions/bulk-duplicate-check',
        {
          method: 'POST',
          body: {
            topicId,
            rankedOnly,
            items: checkable.map(({ prompt, effectiveType }) => ({ prompt, effectiveType })),
          },
        },
      );
      if (reqId !== dupRequestIdRef.current) return;
      const nextMap: Record<string, string> = {};
      for (const match of res.matches) {
        const card = checkable[match.index];
        if (card) nextMap[card.id] = match.existingQuestionId;
      }
      setDbDuplicates(nextMap);

      const seen = new Set<string>();
      let batchDups = 0;
      for (const c of targetCards) {
        const n = normalizePromptForDedup(c.prompt);
        if (!n) continue;
        const k = JSON.stringify([c.effectiveType, n]);
        if (seen.has(k)) batchDups++;
        else seen.add(k);
      }
      setDupSummary(l.duplicateCheckSummary(res.matches.length, batchDups));
    } catch (failure) {
      if (reqId === dupRequestIdRef.current && !silent) {
        setError(message(failure) || l.duplicateCheckError);
      }
    } finally {
      if (reqId === dupRequestIdRef.current) {
        setCheckingDup(false);
        setAutoDup(false);
      }
    }
  }

  function applyParse(mode: 'append' | 'replace') {
    const parsed = parseBulkQuestionsText(pasteText, { defaultType });
    if (!parsed.length) return;
    setError('');
    setNotice('');
    setDupSummary('');
    setDbDuplicates({});
    setCardFilter('all');

    let nextCards: BulkCardDraft[];
    let addedSlice: BulkCardDraft[];

    if (mode === 'replace' || allUntouched) {
      addedSlice = parsed.slice(0, MAX_BULK_ITEMS);
      nextCards = addedSlice;
      setCollapsedIds({});
    } else {
      const room = MAX_BULK_ITEMS - cards.length;
      if (room <= 0) {
        setError(l.maxReached);
        return;
      }
      addedSlice = parsed.slice(0, room);
      nextCards = [...cards, ...addedSlice];
    }

    setCards(nextCards);
    setTouchedIds((prev) => {
      const next = mode === 'replace' || allUntouched ? {} : { ...prev };
      for (const c of addedSlice) next[c.id] = true;
      return next;
    });
    setOpenDrawers((prev) => {
      const next = mode === 'replace' || allUntouched ? {} : { ...prev };
      for (const c of addedSlice) {
        if (c.explanation.trim()) next[c.id] = { ...(next[c.id] ?? {}), explanation: true };
      }
      return next;
    });
    setPasteText('');
    setPasteOpen(false);

    if (parsed.length > addedSlice.length) {
      setNotice(l.limitTruncated(addedSlice.length, MAX_BULK_ITEMS));
    }
    if (topicId && nextCards.some((c) => c.prompt.trim())) {
      void runDuplicateCheck(nextCards, true);
    }
  }

  function handleParseReplace() {
    const parsed = parseBulkQuestionsText(pasteText, { defaultType });
    if (!parsed.length) return;
    if (allUntouched) {
      applyParse('replace');
      return;
    }
    setDialog({
      title: l.replaceTitle,
      description: l.replaceDesc(Math.min(parsed.length, MAX_BULK_ITEMS)),
      confirmLabel: l.replaceConfirm,
      onConfirm: () => applyParse('replace'),
    });
  }

  async function importTextFile(file: File | undefined) {
    if (!file) return;
    if (file.size > MAX_TEXT_FILE_BYTES) {
      setError(l.fileTooLarge);
      return;
    }
    try {
      const text = await file.text();
      setPasteText(text);
      setError('');
    } catch {
      setError(l.fileReadError);
    }
  }

  function handlePasteDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDraggingFile(false);
    const file = event.dataTransfer.files?.[0];
    if (file) void importTextFile(file);
  }

  function startManualEntry() {
    setPasteOpen(false);
    const first = cards[0];
    if (first) {
      focusCardIdRef.current = first.id;
      requestAnimationFrame(() => {
        const el = document.getElementById(`bulk-prompt-${first.id}`);
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el?.focus();
      });
    }
  }

  function addCard() {
    if (cards.length >= MAX_BULK_ITEMS) {
      setError(l.maxReached);
      return;
    }
    const next = createEmptyBulkCard(rankedOnly ? 'SINGLE_CHOICE' : defaultType);
    focusCardIdRef.current = next.id;
    setCardFilter('all');
    setCards((prev) => [...prev, next]);
    setError('');
  }

  function duplicateCard(index: number) {
    if (cards.length >= MAX_BULK_ITEMS) {
      setError(l.maxReached);
      return;
    }
    const source = cards[index];
    if (!source) return;
    const clone: BulkCardDraft = {
      ...source,
      id: newBulkCardId(),
      options: source.options.map((opt) => ({ ...opt })),
      tags: [...source.tags],
      warnings: [...source.warnings],
    };
    markTouched(clone.id);
    focusCardIdRef.current = clone.id;
    setCards((prev) => [...prev.slice(0, index + 1), clone, ...prev.slice(index + 1)]);
  }

  function moveCard(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= cards.length) return;
    setCards((prev) => {
      const next = [...prev];
      const [item] = next.splice(index, 1);
      if (item) next.splice(target, 0, item);
      return next;
    });
  }

  function removeCard(cardId: string) {
    setCards((prev) => {
      const next = prev.filter((card) => card.id !== cardId);
      return next.length ? next : [createEmptyBulkCard(rankedOnly ? 'SINGLE_CHOICE' : defaultType)];
    });
    clearDbDuplicateForCard(cardId);
  }

  function handleCardKeyDown(event: KeyboardEvent<HTMLElement>) {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      addCard();
    }
  }

  function handleChoiceKeyDown(event: KeyboardEvent<HTMLInputElement>, isLastChoice: boolean) {
    if (event.key === 'Enter' && isLastChoice && !event.shiftKey) {
      event.preventDefault();
      addCard();
    }
  }

  function jumpToFirstIssue() {
    setSaveAttempted(true);
    const target = issueCards[0];
    if (!target) return;
    setCardFilter('all');
    setCollapsedIds((prev) => ({ ...prev, [target.id]: false }));
    requestAnimationFrame(() => {
      const el = document.getElementById(`bulk-card-${target.id}`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      document.getElementById(`bulk-prompt-${target.id}`)?.focus();
    });
  }

  async function executeSave(mode: BulkMode) {
    if (saving || !cards.length || issueCards.length > 0) return;
    if (cards.length > MAX_BULK_ITEMS) {
      setError(l.errMaxBatch);
      return;
    }
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const items = cards.map((card) =>
        toQuestionInput(card, topicId, difficulty, subsection, commonTags),
      );
      const res = await api<Omit<BulkReceipt, 'topicId' | 'mode'>>('/admin/questions/bulk', {
        method: 'POST',
        body: { items, rankedOnly, mode, skipDuplicates },
      });
      setReceipt({ ...res, topicId, mode });
      onDirtyChange(false);
      onChange();
      requestAnimationFrame(() => document.getElementById('bulk-receipt-heading')?.focus());
    } catch (failure) {
      setError(message(failure));
    } finally {
      setSaving(false);
    }
  }

  function requestSave(mode: BulkMode) {
    setSaveAttempted(true);
    if (issueCards.length > 0) {
      jumpToFirstIssue();
      return;
    }
    if (mode === 'PUBLISH') {
      setDialog({
        title: l.publishConfirmTitle,
        description: l.publishConfirmDesc(cards.length),
        confirmLabel: l.publishConfirmBtn,
        onConfirm: () => void executeSave('PUBLISH'),
      });
      return;
    }
    void executeSave(mode);
  }

  function startAnotherBatch() {
    setReceipt(null);
    setCards([createEmptyBulkCard(rankedOnly ? 'SINGLE_CHOICE' : defaultType)]);
    setTouchedIds({});
    setSaveAttempted(false);
    setCardFilter('all');
    setOpenDrawers({});
    setPasteText('');
    setPasteOpen(true);
    setDbDuplicates({});
    setDupSummary('');
    setNotice('');
    setError('');
  }

  if (receipt) {
    const queueStatus: Status =
      receipt.mode === 'PUBLISH' ? 'PUBLISHED' : receipt.mode === 'SUBMIT_REVIEW' ? 'IN_REVIEW' : 'DRAFT';
    return (
      <section className="register stack bulk-creator" aria-labelledby="bulk-receipt-heading">
        <div className="section-head">
          <h2 id="bulk-receipt-heading" tabIndex={-1}>{l.receiptTitle}</h2>
          <Button variant="outline" size="sm" onClick={onBack} className="gap-1.5">
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>{l.back}</span>
          </Button>
        </div>

        <div className="inline-box stack">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="bulk-pill is-ready">
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              {l.receiptCreated(receipt.createdCount)}
            </span>
            {receipt.skippedCount > 0 && (
              <span className="bulk-pill is-warn">
                <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                {l.receiptSkipped(receipt.skippedCount)}
              </span>
            )}
          </div>

          {receipt.created.length > 0 && (
            <details open>
              <summary>{l.receiptCreatedItems} ({receipt.created.length})</summary>
              <ul className="github-import-files mt-2">
                {receipt.created.map((item) => (
                  <li key={item.questionId}>
                    <button
                      type="button"
                      className="link-button"
                      onClick={() => onOpenQuestion(item.questionId)}
                    >
                      {l.cardNumber(item.index + 1)} · {item.status}
                    </button>
                  </li>
                ))}
              </ul>
            </details>
          )}

          {receipt.skipped.length > 0 && (
            <details>
              <summary>{l.receiptSkippedItems} ({receipt.skipped.length})</summary>
              <ul className="github-import-files mt-2">
                {receipt.skipped.map((item) => (
                  <li key={`${item.index}-${item.reason}`}>
                    <span>
                      <strong>{l.cardNumber(item.index + 1)}</strong> ·{' '}
                      {item.reason === 'already_exists' ? l.reasonExists : l.reasonBatch}
                    </span>
                    {item.existingQuestionId && (
                      <button
                        type="button"
                        className="link-button"
                        onClick={() => onOpenQuestion(item.existingQuestionId!)}
                      >
                        {l.openExisting}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </details>
          )}

          <div className="actions">
            <Button onClick={() => onViewQueue(receipt.topicId, queueStatus)}>
              {l.viewQueue}
            </Button>
            <Button variant="outline" onClick={startAnotherBatch}>
              {l.addAnotherBatch}
            </Button>
          </div>
        </div>
      </section>
    );
  }

  const showCardsWorkspace = !pasteOpen || hasPopulatedCards;

  return (
    <section className="register stack bulk-creator" aria-labelledby="bulk-creator-title">
      {/* Header */}
      <div className="section-head">
        <div className="stack gap-0.5">
          <div className="flex items-center gap-2">
            <Layers className="w-5 h-5 text-blue-600 shrink-0" aria-hidden="true" />
            <h2 id="bulk-creator-title" tabIndex={-1}>{l.title}</h2>
          </div>
          <p className="muted text-sm">{l.subtitle}</p>
        </div>
        <Button variant="outline" size="sm" disabled={saving} onClick={handleBack} className="gap-1.5 shrink-0">
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>{l.back}</span>
        </Button>
      </div>

      {/* 1. Slim Destination & Type Bar */}
      <section className="bulk-top-bar stack" aria-label={l.defaultsHeading}>
        <div className="bulk-top-row">
          <label className="bulk-chapter-field">
            <span className="text-xs font-semibold uppercase tracking-wide muted">{l.subjectAndTopic}</span>
            <select
              value={topicId}
              disabled={saving}
              onChange={(event) => {
                setTopicId(event.target.value);
                setDbDuplicates({});
                setDupSummary('');
              }}
              required
            >
              <option value="">{l.selectTopic}</option>
              {catalog.map((subject) => (
                <optgroup key={subject.id} label={subject.name}>
                  {subject.topics.map((topic) => (
                    <option key={topic.id} value={topic.id}>{topic.name}</option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>

          <div className="stack gap-1.5">
            <span className="text-xs font-semibold uppercase tracking-wide muted">{l.defaultType}</span>
            <div className="bulk-type-pills" role="group" aria-label={l.defaultType}>
              {EFFECTIVE_TYPE_ORDER.map((value) => {
                const disabled = saving || (rankedOnly && value !== 'SINGLE_CHOICE');
                return (
                  <button
                    key={value}
                    type="button"
                    className="bulk-type-pill"
                    aria-pressed={defaultType === value}
                    disabled={disabled}
                    onClick={() => {
                      setDefaultType(value);
                      if (allUntouched) {
                        setCards([createEmptyBulkCard(value)]);
                      }
                    }}
                  >
                    {effectiveTypeLabel(value, englishQuestion)}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-end">
            <Button
              type="button"
              variant={moreOptionsOpen || activeOptionChips.length > 0 ? 'subtle' : 'outline'}
              size="sm"
              aria-expanded={moreOptionsOpen}
              onClick={() => setMoreOptionsOpen((open) => !open)}
              className="gap-1.5"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{moreOptionsOpen ? l.hideOptions : l.moreOptions}</span>
              {activeOptionChips.length > 0 && !moreOptionsOpen && (
                <span className="bulk-count-dot">{activeOptionChips.length}</span>
              )}
            </Button>
          </div>
        </div>

        {activeOptionChips.length > 0 && !moreOptionsOpen && (
          <div className="flex items-center gap-1.5 flex-wrap">
            {activeOptionChips.map((chip) => (
              <span key={chip} className="bulk-pill is-info">{chip}</span>
            ))}
          </div>
        )}

        {moreOptionsOpen && (
          <div className="bulk-more-options stack">
            {can('competition.manage') && (
              <label className="bulk-check-row text-sm">
                <input
                  type="checkbox"
                  disabled={saving}
                  checked={rankedOnly}
                  onChange={(event) => {
                    const next = event.target.checked;
                    setRankedOnly(next);
                    setDbDuplicates({});
                    setDupSummary('');
                    if (next) setDefaultType('SINGLE_CHOICE');
                  }}
                />
                <span>{l.rankedOnly}</span>
              </label>
            )}
            {rankedOnly && <p className="draft-guidance text-xs">{l.rankedHint}</p>}

            <div className="field-grid">
              <label>
                <span>{l.subsection}</span>
                <input
                  list="bulk-subsection-suggestions"
                  maxLength={34}
                  disabled={saving}
                  placeholder={l.subsectionPlaceholder}
                  value={subsection}
                  onChange={(event) => setSubsection(event.target.value)}
                />
                <datalist id="bulk-subsection-suggestions">
                  {subsectionSuggestions.map((sub) => (
                    <option key={sub} value={sub} />
                  ))}
                </datalist>
              </label>

              <label>
                <span>{l.difficulty}</span>
                <select
                  disabled={saving}
                  value={difficulty}
                  onChange={(event) => setDifficulty(event.target.value as Difficulty)}
                >
                  {(['EASY', 'MEDIUM', 'HARD'] as const).map((value) => (
                    <option key={value} value={value}>{difficultyText[value]}</option>
                  ))}
                </select>
              </label>

              <label>
                <span>{l.commonTags}</span>
                <input
                  maxLength={240}
                  disabled={saving}
                  placeholder={l.commonTagsPlaceholder}
                  value={commonTagsRaw}
                  onChange={(event) => setCommonTagsRaw(event.target.value)}
                />
              </label>
            </div>

            {hasPopulatedCards && (
              <div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={saving}
                  onClick={() => {
                    setCards((prev) =>
                      prev.map((card) => ({
                        ...convertCardType(card, rankedOnly ? 'SINGLE_CHOICE' : defaultType),
                        difficulty: undefined,
                      })),
                    );
                    setDbDuplicates({});
                    setDupSummary('');
                  }}
                >
                  {l.applyDefaults}
                </Button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* 2. Quick Paste Drawer */}
      {pasteOpen && (
        <section
          className={`bulk-paste-card stack ${draggingFile ? 'is-dragging' : ''}`}
          aria-labelledby="bulk-paste-heading"
          onDragOver={(event) => {
            event.preventDefault();
            setDraggingFile(true);
          }}
          onDragLeave={() => setDraggingFile(false)}
          onDrop={handlePasteDrop}
        >
          <div className="section-head flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-blue-600 shrink-0" aria-hidden="true" />
              <h3 id="bulk-paste-heading" className="text-sm font-semibold">{l.pasteHeading}</h3>
              {pasteText.trim() && (
                <span className="bulk-pill is-info" role="status">
                  {l.detectedCount(detectedCards.length)}
                  {detectedBreakdown ? ` · ${detectedBreakdown}` : ''}
                </span>
              )}
            </div>
            <div className="actions">
              <input
                ref={fileInputRef}
                type="file"
                accept=".txt,.md,text/plain,text/markdown"
                className="sr-only"
                onChange={(event) => {
                  void importTextFile(event.target.files?.[0]);
                  event.target.value = '';
                }}
              />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={saving}
                onClick={() => fileInputRef.current?.click()}
                className="gap-1.5"
              >
                <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{l.uploadTextFile}</span>
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={saving}
                onClick={() => setPasteText(buildSampleText(rankedOnly ? 'SINGLE_CHOICE' : defaultType, lang))}
              >
                {l.insertSample}
              </Button>
              {pasteText && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={saving}
                  onClick={() => setPasteText('')}
                >
                  {l.clearText}
                </Button>
              )}
              {hasPopulatedCards && (
                <Button type="button" variant="ghost" size="sm" onClick={() => setPasteOpen(false)}>
                  {l.hideOptions}
                </Button>
              )}
            </div>
          </div>

          <textarea
            className="bulk-paste-area"
            rows={7}
            disabled={saving}
            placeholder={l.pastePlaceholder}
            value={pasteText}
            onChange={(event) => setPasteText(event.target.value)}
          />

          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="actions">
              {!hasPopulatedCards ? (
                <>
                  <Button
                    type="button"
                    disabled={saving || !detectedCards.length}
                    onClick={() => applyParse('replace')}
                    className="gap-1.5"
                  >
                    <span>{detectedCards.length ? l.createCardsBtn(detectedCards.length) : l.createCardsBtn(0)}</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </Button>
                  <button
                    type="button"
                    className="link-button text-sm"
                    onClick={startManualEntry}
                  >
                    {l.orTypeManually} →
                  </button>
                </>
              ) : (
                <>
                  <Button
                    type="button"
                    disabled={saving || !detectedCards.length}
                    onClick={() => applyParse('append')}
                    className="gap-1.5"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    <span>{l.addCardsBtn(detectedCards.length)}</span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={saving || !detectedCards.length}
                    onClick={handleParseReplace}
                  >
                    {l.replaceAllBtn}
                  </Button>
                </>
              )}
            </div>
          </div>

          <details className="bulk-format-details">
            <summary>{l.formatExamples}</summary>
            <div className="bulk-format-grid">
              <div className="bulk-format-sample">
                <strong>{l.exampleMcqTitle}</strong>
                <pre>{l.exampleMcqBody}</pre>
              </div>
              <div className="bulk-format-sample">
                <strong>{l.exampleBlankTitle}</strong>
                <pre>{l.exampleBlankBody}</pre>
              </div>
              <div className="bulk-format-sample">
                <strong>{l.exampleTfTitle}</strong>
                <pre>{l.exampleTfBody}</pre>
              </div>
            </div>
          </details>
        </section>
      )}

      {notice && (
        <div className="notice flex items-center gap-2" role="status">
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{notice}</span>
        </div>
      )}

      {dupSummary && !autoDup && (
        <div className="notice flex items-center gap-2" role="status">
          <SearchCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{dupSummary}</span>
        </div>
      )}

      {autoDup && checkingDup && (
        <div className="notice flex items-center gap-2 text-sm" role="status">
          <SearchCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{l.autoDupChecking}</span>
        </div>
      )}

      {error && (
        <div className="banner flex items-center gap-2" role="alert">
          <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* 3. Editable Multi-Card List */}
      {showCardsWorkspace && (
        <section className="stack">
          <div className="bulk-toolbar">
            <div className="flex items-center gap-3 flex-wrap">
              <h3 className="text-base font-semibold">{l.cardsHeading(cards.length)}</h3>
              {cards.length > 1 && (
                <div className="bulk-filter-pills" role="group">
                  <button
                    type="button"
                    className="bulk-filter-pill"
                    aria-pressed={cardFilter === 'all'}
                    onClick={() => setCardFilter('all')}
                  >
                    {l.filterAll(cards.length)}
                  </button>
                  {issueCards.length > 0 && (
                    <button
                      type="button"
                      className="bulk-filter-pill is-issue"
                      aria-pressed={cardFilter === 'issues'}
                      onClick={() => {
                        setSaveAttempted(true);
                        setCardFilter('issues');
                      }}
                    >
                      {l.filterIssues(issueCards.length)}
                    </button>
                  )}
                  {duplicateCount > 0 && (
                    <button
                      type="button"
                      className="bulk-filter-pill is-dup"
                      aria-pressed={cardFilter === 'duplicates'}
                      onClick={() => setCardFilter('duplicates')}
                    >
                      {l.filterDuplicates(duplicateCount)}
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="actions flex-wrap">
              {!pasteOpen && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={saving}
                  onClick={() => setPasteOpen(true)}
                  className="gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{l.pasteMoreBtn}</span>
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={saving || checkingDup || !topicId || !cards.some((c) => c.prompt.trim())}
                onClick={() => void runDuplicateCheck(cards, false)}
                className="gap-1.5"
              >
                <SearchCheck className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{checkingDup ? l.checkingDuplicates : l.checkDuplicates}</span>
              </Button>
              <Button
                type="button"
                variant={previewAll ? 'subtle' : 'outline'}
                size="sm"
                aria-pressed={previewAll}
                onClick={() => setPreviewAll((v) => !v)}
                className="gap-1.5"
              >
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{previewAll ? l.hidePreview : l.previewAll}</span>
              </Button>
              {cards.length > 1 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    const anyExpanded = cards.some((c) => !collapsedIds[c.id]);
                    setCollapsedIds(
                      anyExpanded ? Object.fromEntries(cards.map((c) => [c.id, true])) : {},
                    );
                  }}
                >
                  {cards.some((c) => !collapsedIds[c.id]) ? l.collapseAll : l.expandAll}
                </Button>
              )}
            </div>
          </div>

          <p className="muted text-xs">{l.cardHotkeyHint}</p>

          {visibleEntries.length === 0 ? (
            <div className="inline-box flex items-center justify-between gap-2">
              <span className="muted text-sm">{l.noFilteredCards}</span>
              <Button type="button" variant="outline" size="sm" onClick={() => setCardFilter('all')}>
                {l.showAllCards}
              </Button>
            </div>
          ) : (
            <div className="stack">
              {visibleEntries.map(({ card, index }) => {
                const rawErrors = cardErrors[card.id] ?? [];
                const showErrors = Boolean(touchedIds[card.id] || saveAttempted);
                const visibleErrors = showErrors ? rawErrors : [];
                const dbDupId = dbDuplicates[card.id];
                const isBatchDup = batchDuplicateIds.has(card.id);
                const collapsed = Boolean(collapsedIds[card.id]);
                const showPreview = previewAll || Boolean(previewCardIds[card.id]);
                const imgCount = (card.image ? 1 : 0) + (card.explanationImage ? 1 : 0);
                const hasOverrides = Boolean(card.difficulty || card.subsection || card.tags.length > 0);
                const explanationOpen = isDrawerOpen(card, 'explanation');
                const imagesOpen = isDrawerOpen(card, 'images');
                const settingsOpen = isDrawerOpen(card, 'settings');
                const warningTexts = card.warnings.map((w) =>
                  w === 'missingAnswer'
                    ? l.warningMissingAnswer
                    : w === 'missingChoices'
                      ? l.warningMissingChoices
                      : w === 'tooManyChoices'
                        ? l.warningTooManyChoices
                        : l.warningUnmatchedAnswer,
                );

                const statusClass = visibleErrors.length
                  ? 'has-error'
                  : dbDupId || isBatchDup
                    ? 'has-dup'
                    : rawErrors.length === 0
                      ? 'is-ready'
                      : '';

                return (
                  <article
                    key={card.id}
                    id={`bulk-card-${card.id}`}
                    className={`bulk-card ${statusClass}`}
                    onKeyDown={handleCardKeyDown}
                  >
                    <div className="bulk-card-head">
                      <div className="flex items-center gap-2 flex-wrap min-w-0">
                        <button
                          type="button"
                          className="bulk-card-toggle"
                          aria-expanded={!collapsed}
                          onClick={() => setCollapsedIds((prev) => ({ ...prev, [card.id]: !collapsed }))}
                        >
                          {collapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
                          <strong>{l.cardNumber(index + 1)}</strong>
                        </button>

                        {rawErrors.length === 0 ? (
                          <span className="bulk-pill is-ready">{l.statusReady}</span>
                        ) : showErrors ? (
                          <span className="bulk-pill is-error">{l.statusIssue}</span>
                        ) : (
                          <span className="bulk-pill">{l.statusDrafting}</span>
                        )}

                        {dbDupId && (
                          <button
                            type="button"
                            className="bulk-pill is-warn cursor-pointer"
                            onClick={() => onOpenQuestion(dbDupId)}
                            title={l.openExisting}
                          >
                            <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                            {l.statusDbDuplicate}
                          </button>
                        )}

                        {!dbDupId && isBatchDup && (
                          <span className="bulk-pill is-warn">
                            <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                            {l.statusBatchDuplicate}
                          </span>
                        )}

                        {collapsed && card.prompt.trim() && (
                          <span className="muted text-xs truncate max-w-[20rem]">{card.prompt.trim()}</span>
                        )}
                      </div>

                      <div className="bulk-card-actions">
                        <select
                          aria-label={`${l.cardNumber(index + 1)} ${l.typeLabel}`}
                          value={card.effectiveType}
                          disabled={saving}
                          onChange={(event) =>
                            updateCard(
                              card.id,
                              (current) => convertCardType(current, event.target.value as EffectiveQuestionType),
                              true,
                            )
                          }
                        >
                          {EFFECTIVE_TYPE_ORDER.map((value) => (
                            <option key={value} value={value}>
                              {effectiveTypeLabel(value, englishQuestion)}
                            </option>
                          ))}
                        </select>
                        <Button
                          type="button"
                          variant={showPreview ? 'subtle' : 'ghost'}
                          size="sm"
                          aria-label={l.previewCard}
                          title={l.previewCard}
                          onClick={() => setPreviewCardIds((prev) => ({ ...prev, [card.id]: !prev[card.id] }))}
                        >
                          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={saving || index === 0}
                          aria-label={l.moveUp}
                          title={l.moveUp}
                          onClick={() => moveCard(index, -1)}
                        >
                          <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={saving || index === cards.length - 1}
                          aria-label={l.moveDown}
                          title={l.moveDown}
                          onClick={() => moveCard(index, 1)}
                        >
                          <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={saving || cards.length >= MAX_BULK_ITEMS}
                          aria-label={l.duplicateCard}
                          title={l.duplicateCard}
                          onClick={() => duplicateCard(index)}
                        >
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={saving}
                          aria-label={l.removeCard}
                          title={l.removeCard}
                          onClick={() => removeCard(card.id)}
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </Button>
                      </div>
                    </div>

                    {!collapsed && (
                      <div className="bulk-card-body stack">
                        {warningTexts.length > 0 && (
                          <div className="draft-guidance text-xs flex items-center gap-2 flex-wrap">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>{warningTexts.join(' · ')}</span>
                          </div>
                        )}

                        <label>
                          <span className="sr-only">{l.promptLabel}</span>
                          <textarea
                            id={`bulk-prompt-${card.id}`}
                            rows={2}
                            maxLength={3000}
                            disabled={saving}
                            placeholder={l.promptPlaceholder}
                            value={card.prompt}
                            onChange={(event) =>
                              updateCard(card.id, (c) => ({ ...c, prompt: event.target.value }), true)
                            }
                          />
                        </label>

                        {card.effectiveType === 'FILL_BLANK' ? (
                          <label>
                            <span className="text-xs font-medium muted">{l.blankAnswerLabel}</span>
                            <input
                              maxLength={400}
                              disabled={saving}
                              placeholder={l.blankAnswerPlaceholder}
                              value={card.blankAnswer}
                              onChange={(event) =>
                                updateCard(card.id, (c) => ({ ...c, blankAnswer: event.target.value }))
                              }
                              onKeyDown={(event) => handleChoiceKeyDown(event, true)}
                            />
                          </label>
                        ) : card.effectiveType === 'TRUE_FALSE' ? (
                          <div className="actions">
                            {TRUE_FALSE_CANONICAL.map((canonical, optIdx) => {
                              const checked = Boolean(card.options[optIdx]?.isCorrect);
                              return (
                                <button
                                  key={canonical}
                                  type="button"
                                  disabled={saving}
                                  role="radio"
                                  aria-checked={checked}
                                  className="bulk-tf-choice"
                                  data-checked={checked}
                                  onClick={() =>
                                    updateCard(card.id, (c) => ({
                                      ...c,
                                      warnings: c.warnings.filter((w) => w !== 'missingAnswer'),
                                      options: TRUE_FALSE_CANONICAL.map((text, i) => ({
                                        text,
                                        isCorrect: i === optIdx,
                                      })),
                                    }))
                                  }
                                >
                                  {checked && <Check className="w-4 h-4" aria-hidden="true" />}
                                  <span>{binaryChoices[optIdx]}</span>
                                </button>
                              );
                            })}
                          </div>
                        ) : (
                          <div className="stack gap-2">
                            <span className="text-xs font-medium muted">{l.choicesLabel}</span>
                            <div className="bulk-choice-grid">
                              {card.options.map((option, optIdx) => {
                                const letter = CHOICE_LETTERS[optIdx] ?? String(optIdx + 1);
                                const isMulti = card.effectiveType === 'MULTIPLE_CHOICE';
                                const isLast = optIdx === card.options.length - 1;
                                return (
                                  <div
                                    key={optIdx}
                                    className={`bulk-choice-row ${option.isCorrect ? 'is-correct' : ''}`}
                                  >
                                    <button
                                      type="button"
                                      className="bulk-choice-badge"
                                      data-correct={option.isCorrect}
                                      disabled={saving}
                                      role={isMulti ? undefined : 'radio'}
                                      aria-checked={isMulti ? undefined : option.isCorrect}
                                      aria-pressed={isMulti ? option.isCorrect : undefined}
                                      aria-label={l.markCorrectAria(letter)}
                                      title={l.markCorrectAria(letter)}
                                      onClick={() =>
                                        updateCard(card.id, (c) => ({
                                          ...c,
                                          warnings: c.warnings.filter(
                                            (w) => w !== 'missingAnswer' && w !== 'unmatchedAnswer',
                                          ),
                                          options: c.options.map((o, i) => ({
                                            ...o,
                                            isCorrect:
                                              c.effectiveType === 'MULTIPLE_CHOICE'
                                                ? i === optIdx
                                                  ? !o.isCorrect
                                                  : o.isCorrect
                                                : i === optIdx,
                                          })),
                                        }))
                                      }
                                    >
                                      {option.isCorrect ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : letter}
                                    </button>
                                    <input
                                      className="flex-1 min-w-0"
                                      maxLength={400}
                                      disabled={saving}
                                      placeholder={l.choicePlaceholder(letter)}
                                      value={option.text}
                                      onChange={(event) =>
                                        updateCard(card.id, (c) => ({
                                          ...c,
                                          options: c.options.map((o, i) =>
                                            i === optIdx ? { ...o, text: event.target.value } : o,
                                          ),
                                        }))
                                      }
                                      onKeyDown={(event) => handleChoiceKeyDown(event, isLast)}
                                    />
                                    {card.options.length > 2 && (
                                      <button
                                        type="button"
                                        className="bulk-choice-remove"
                                        disabled={saving}
                                        aria-label={l.removeChoice}
                                        onClick={() =>
                                          updateCard(card.id, (c) => ({
                                            ...c,
                                            options: c.options.filter((_, i) => i !== optIdx),
                                          }))
                                        }
                                      >
                                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                      </button>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                            {card.options.length < 8 && (
                              <div>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  disabled={saving}
                                  onClick={() =>
                                    updateCard(card.id, (c) => ({
                                      ...c,
                                      options: [...c.options, { text: '', isCorrect: false }],
                                    }))
                                  }
                                  className="gap-1"
                                >
                                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>{l.addChoice}</span>
                                </Button>
                              </div>
                            )}
                          </div>
                        )}

                        {showPreview && (
                          <div className="bulk-preview stack">
                            <RichText text={normalizeMathDelimiters(card.prompt)} />
                            <AssetPreview image={card.image} />
                            {card.effectiveType === 'FILL_BLANK' ? (
                              <p className="text-sm font-medium text-emerald-700">
                                {card.blankAnswer.trim() ? (
                                  <RichText text={normalizeMathDelimiters(card.blankAnswer)} />
                                ) : '—'}
                              </p>
                            ) : (
                              <ol className="bulk-preview-options">
                                {card.options.map((opt, optIdx) => (
                                  <li key={optIdx} className={opt.isCorrect ? 'is-correct' : undefined}>
                                    <strong>{CHOICE_LETTERS[optIdx] ?? optIdx + 1}.</strong>{' '}
                                    <RichText
                                      text={
                                        card.effectiveType === 'TRUE_FALSE'
                                          ? binaryChoices[optIdx] ?? opt.text
                                          : normalizeMathDelimiters(opt.text)
                                      }
                                    />
                                  </li>
                                ))}
                              </ol>
                            )}
                            {card.explanation.trim() && (
                              <div className="pt-2 border-t border-slate-200">
                                <RichText text={normalizeMathDelimiters(card.explanation)} />
                                <AssetPreview image={card.explanationImage} />
                              </div>
                            )}
                          </div>
                        )}

                        {/* Sleek Inline Optional Drawers */}
                        <div className="bulk-card-pills">
                          <button
                            type="button"
                            className="bulk-drawer-pill"
                            aria-expanded={explanationOpen}
                            data-has-value={Boolean(card.explanation.trim())}
                            onClick={() => toggleDrawer(card.id, 'explanation')}
                          >
                            <MessageSquareText className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{explanationOpen ? l.addExplanationBtn : `+ ${l.addExplanationBtn}`}</span>
                          </button>
                          <button
                            type="button"
                            className="bulk-drawer-pill"
                            aria-expanded={imagesOpen}
                            data-has-value={imgCount > 0}
                            onClick={() => toggleDrawer(card.id, 'images')}
                          >
                            <ImagePlus className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{imagesOpen || imgCount > 0 ? l.addImagesBtn(imgCount) : `+ ${l.addImagesBtn(0)}`}</span>
                          </button>
                          <button
                            type="button"
                            className="bulk-drawer-pill"
                            aria-expanded={settingsOpen}
                            data-has-value={hasOverrides}
                            onClick={() => toggleDrawer(card.id, 'settings')}
                          >
                            <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{settingsOpen || hasOverrides ? l.addSettingsBtn : `+ ${l.addSettingsBtn}`}</span>
                          </button>
                        </div>

                        {explanationOpen && (
                          <div className="bulk-drawer-panel">
                            <label>
                              <span className="text-xs font-medium muted">{l.explanationLabel}</span>
                              <textarea
                                rows={2}
                                maxLength={8000}
                                disabled={saving}
                                placeholder={l.explanationPlaceholder}
                                value={card.explanation}
                                onChange={(event) =>
                                  updateCard(card.id, (c) => ({ ...c, explanation: event.target.value }))
                                }
                              />
                            </label>
                          </div>
                        )}

                        {imagesOpen && (
                          <div className="bulk-drawer-panel field-grid">
                            <UploadField
                              label={l.questionImage}
                              image={card.image}
                              change={(image) => updateCard(card.id, (c) => ({ ...c, image }))}
                            />
                            <UploadField
                              label={l.explanationImage}
                              image={card.explanationImage}
                              change={(explanationImage) =>
                                updateCard(card.id, (c) => ({ ...c, explanationImage }))
                              }
                            />
                          </div>
                        )}

                        {settingsOpen && (
                          <div className="bulk-drawer-panel field-grid">
                            <label>
                              <span className="text-xs font-medium muted">{l.overrideDifficulty}</span>
                              <select
                                disabled={saving}
                                value={card.difficulty ?? ''}
                                onChange={(event) =>
                                  updateCard(card.id, (c) => ({
                                    ...c,
                                    difficulty: (event.target.value || undefined) as Difficulty | undefined,
                                  }))
                                }
                              >
                                <option value="">{l.useDefault} ({difficultyText[difficulty]})</option>
                                {(['EASY', 'MEDIUM', 'HARD'] as const).map((value) => (
                                  <option key={value} value={value}>{difficultyText[value]}</option>
                                ))}
                              </select>
                            </label>
                            <label>
                              <span className="text-xs font-medium muted">{l.overrideSubsection}</span>
                              <input
                                maxLength={34}
                                disabled={saving}
                                placeholder={subsection || l.subsectionPlaceholder}
                                value={card.subsection ?? ''}
                                onChange={(event) =>
                                  updateCard(card.id, (c) => ({
                                    ...c,
                                    subsection: event.target.value || undefined,
                                  }))
                                }
                              />
                            </label>
                            <label>
                              <span className="text-xs font-medium muted">{l.extraTags}</span>
                              <input
                                maxLength={180}
                                disabled={saving}
                                value={card.tags.join(', ')}
                                onChange={(event) =>
                                  updateCard(card.id, (c) => ({
                                    ...c,
                                    tags: splitTags(event.target.value),
                                  }))
                                }
                              />
                            </label>
                          </div>
                        )}

                        {visibleErrors.length > 0 && (
                          <ul className="bulk-error-list" role="alert">
                            {visibleErrors.map((err) => (
                              <li key={err}>
                                <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                <span>{err}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}

          <div>
            <Button
              type="button"
              variant="outline"
              disabled={saving || cards.length >= MAX_BULK_ITEMS}
              onClick={addCard}
              className="gap-1.5"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>{l.addQuestion}</span>
            </Button>
            {cards.length >= MAX_BULK_ITEMS && (
              <span className="muted text-xs ml-3">{l.maxReached}</span>
            )}
          </div>
        </section>
      )}

      {/* Sticky Save Bar */}
      <footer className="bulk-sticky-bar">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-2 flex-wrap text-xs">
            <span className="bulk-pill is-ready">{l.summaryReady(readyCount, cards.length)}</span>
            {issueCards.length > 0 && (saveAttempted || hasPopulatedCards) && (
              <button type="button" className="bulk-pill is-error cursor-pointer" onClick={jumpToFirstIssue}>
                {l.summaryIssues(issueCards.length)}
              </button>
            )}
          </div>
          <label className="bulk-check-row text-sm">
            <input
              type="checkbox"
              disabled={saving}
              checked={skipDuplicates}
              onChange={(event) => setSkipDuplicates(event.target.checked)}
            />
            <span>{l.skipDuplicates}</span>
          </label>
        </div>

        <div className="actions flex-wrap">
          <Button
            type="button"
            variant={canDirectPublish || canSubmitReview ? 'outline' : 'default'}
            disabled={saving || !cards.length || (hasPopulatedCards ? issueCards.length > 0 : true)}
            onClick={() => requestSave('DRAFT')}
          >
            {saving ? l.saving : l.saveDraftCount(cards.length)}
          </Button>

          {canSubmitReview && (
            <Button
              type="button"
              variant={canDirectPublish ? 'outline' : 'default'}
              disabled={saving || !cards.length || (hasPopulatedCards ? issueCards.length > 0 : true)}
              onClick={() => requestSave('SUBMIT_REVIEW')}
              className="gap-1.5"
            >
              <Send className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{saving ? l.saving : l.saveSubmitCount(cards.length)}</span>
            </Button>
          )}

          {canDirectPublish && (
            <Button
              type="button"
              disabled={saving || !cards.length || (hasPopulatedCards ? issueCards.length > 0 : true)}
              onClick={() => requestSave('PUBLISH')}
              className="gap-1.5"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{saving ? l.saving : l.savePublishCount(cards.length)}</span>
            </Button>
          )}
        </div>
      </footer>

      <AdminDialog state={dialog} onClose={() => setDialog(null)} />
    </section>
  );
}
