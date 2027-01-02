import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  FilePlus2,
  Layers,
  Plus,
  SearchCheck,
  Send,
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
const CHOICE_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

type BulkMode = 'DRAFT' | 'SUBMIT_REVIEW' | 'PUBLISH';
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
    card.options.every((opt) => !opt.text.trim() || (card.effectiveType === 'TRUE_FALSE' && TRUE_FALSE_CANONICAL.includes(opt.text as 'မှန်' | 'မှား')))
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
  // Switching between SINGLE_CHOICE and MULTIPLE_CHOICE keeps option texts intact.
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

  const [pasteOpen, setPasteOpen] = useState(true);
  const [pasteText, setPasteText] = useState('');
  const [cards, setCards] = useState<BulkCardDraft[]>(() => [
    createEmptyBulkCard(initialDefaults?.effectiveType ?? 'SINGLE_CHOICE'),
  ]);
  const [collapsedIds, setCollapsedIds] = useState<Record<string, boolean>>({});
  const [previewAll, setPreviewAll] = useState(false);
  const [previewCardIds, setPreviewCardIds] = useState<Record<string, boolean>>({});
  const [skipDuplicates, setSkipDuplicates] = useState(true);

  const [dbDuplicates, setDbDuplicates] = useState<Record<string, string>>({});
  const [checkingDup, setCheckingDup] = useState(false);
  const [dupSummary, setDupSummary] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [receipt, setReceipt] = useState<BulkReceipt | null>(null);
  const [dialog, setDialog] = useState<AdminDialogState | null>(null);

  const focusCardIdRef = useRef<string | null>(null);
  const commonTags = useMemo(() => splitTags(commonTagsRaw), [commonTagsRaw]);
  const selectedSubject = catalog.find((s) => s.topics.some((t) => t.id === topicId));
  const englishQuestion = isEnglishSubject(selectedSubject);
  const subsectionSuggestions =
    selectedSubject?.topics.find((t) => t.id === topicId)?.subsections ?? [];

  const detectedCards = useMemo(
    () => (pasteText.trim() ? parseBulkQuestionsText(pasteText, { defaultType }) : []),
    [pasteText, defaultType],
  );

  // Detect duplicate prompts within the current editable list.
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

  const isDirty =
    !receipt && (Boolean(pasteText.trim()) || cards.some((card) => !isCardUntouched(card)));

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

  function clearDbDuplicateForCard(cardId: string) {
    setDbDuplicates((prev) => {
      if (!(cardId in prev)) return prev;
      const next = { ...prev };
      delete next[cardId];
      return next;
    });
  }

  function updateCard(cardId: string, updater: (card: BulkCardDraft) => BulkCardDraft, clearsDup = false) {
    setCards((prev) => prev.map((card) => (card.id === cardId ? updater(card) : card)));
    if (clearsDup) clearDbDuplicateForCard(cardId);
    setError('');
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

  function applyParse(mode: 'append' | 'replace') {
    const parsed = parseBulkQuestionsText(pasteText, { defaultType });
    if (!parsed.length) return;
    setError('');
    setNotice('');
    setDupSummary('');
    setDbDuplicates({});

    if (mode === 'replace') {
      const slice = parsed.slice(0, MAX_BULK_ITEMS);
      setCards(slice);
      setCollapsedIds({});
      setPasteOpen(false);
      if (parsed.length > slice.length) setNotice(l.limitTruncated(slice.length, MAX_BULK_ITEMS));
      return;
    }

    const existing = cards.length === 1 && isCardUntouched(cards[0]!) ? [] : cards;
    const room = MAX_BULK_ITEMS - existing.length;
    if (room <= 0) {
      setError(l.maxReached);
      return;
    }
    const slice = parsed.slice(0, room);
    setCards([...existing, ...slice]);
    setPasteOpen(false);
    if (parsed.length > slice.length) setNotice(l.limitTruncated(slice.length, MAX_BULK_ITEMS));
  }

  function handleParseReplace() {
    const parsed = parseBulkQuestionsText(pasteText, { defaultType });
    if (!parsed.length) return;
    if (cards.every(isCardUntouched)) {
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

  function addCard() {
    if (cards.length >= MAX_BULK_ITEMS) {
      setError(l.maxReached);
      return;
    }
    const next = createEmptyBulkCard(rankedOnly ? 'SINGLE_CHOICE' : defaultType);
    focusCardIdRef.current = next.id;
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

  function jumpToFirstIssue() {
    const target = issueCards[0];
    if (!target) return;
    setCollapsedIds((prev) => ({ ...prev, [target.id]: false }));
    requestAnimationFrame(() => {
      const el = document.getElementById(`bulk-card-${target.id}`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      document.getElementById(`bulk-prompt-${target.id}`)?.focus();
    });
  }

  async function checkDuplicates() {
    if (!topicId || checkingDup) return;
    const checkable = cards
      .map((card) => ({ id: card.id, prompt: card.prompt.trim(), effectiveType: card.effectiveType }))
      .filter((item) => item.prompt.length > 0);
    if (!checkable.length) return;

    setCheckingDup(true);
    setError('');
    setDupSummary('');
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
      const nextMap: Record<string, string> = {};
      for (const match of res.matches) {
        const card = checkable[match.index];
        if (card) nextMap[card.id] = match.existingQuestionId;
      }
      setDbDuplicates(nextMap);
      setDupSummary(l.duplicateCheckSummary(res.matches.length, batchDuplicateIds.size));
    } catch (failure) {
      setError(message(failure) || l.duplicateCheckError);
    } finally {
      setCheckingDup(false);
    }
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

  return (
    <section className="register stack bulk-creator" aria-labelledby="bulk-creator-title">
      <div className="section-head">
        <div className="stack gap-1">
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

      {/* 1. Shared Defaults */}
      <fieldset className="inline-box stack" disabled={saving}>
        <legend className="font-semibold text-sm px-1">{l.defaultsHeading}</legend>

        {can('competition.manage') && (
          <label className="bulk-check-row">
            <input
              type="checkbox"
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
            <span>{l.subjectAndTopic}</span>
            <select
              value={topicId}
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

          <label>
            <span>{l.defaultType}</span>
            <select
              value={defaultType}
              disabled={rankedOnly}
              onChange={(event) => setDefaultType(event.target.value as EffectiveQuestionType)}
            >
              {EFFECTIVE_TYPE_ORDER.map((value) => (
                <option key={value} value={value}>
                  {effectiveTypeLabel(value, englishQuestion)}
                </option>
              ))}
            </select>
          </label>

          <label>
            <span>{l.subsection}</span>
            <input
              list="bulk-subsection-suggestions"
              maxLength={34}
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
              value={difficulty}
              onChange={(event) => setDifficulty(event.target.value as Difficulty)}
            >
              {(['EASY', 'MEDIUM', 'HARD'] as const).map((value) => (
                <option key={value} value={value}>{difficultyText[value]}</option>
              ))}
            </select>
          </label>
        </div>

        <div className="field-grid">
          <label>
            <span>{l.commonTags}</span>
            <input
              maxLength={240}
              placeholder={l.commonTagsPlaceholder}
              value={commonTagsRaw}
              onChange={(event) => setCommonTagsRaw(event.target.value)}
            />
          </label>
          <div className="flex items-end">
            <Button
              type="button"
              variant="outline"
              size="sm"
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
        </div>
      </fieldset>

      {/* 2. Quick Paste */}
      <section className="inline-box stack">
        <div className="section-head">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-blue-600 shrink-0" aria-hidden="true" />
            <h3 className="text-sm font-semibold">{l.pasteHeading}</h3>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setPasteOpen((open) => !open)}
            className="gap-1"
          >
            {pasteOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            <span>{pasteOpen ? l.pasteToggleHide : l.pasteToggleShow}</span>
          </Button>
        </div>

        {pasteOpen && (
          <div className="stack">
            <p className="muted text-xs">{l.pasteHint}</p>
            <textarea
              className="bulk-paste-area"
              rows={8}
              disabled={saving}
              placeholder={l.pastePlaceholder}
              value={pasteText}
              onChange={(event) => setPasteText(event.target.value)}
            />
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="actions">
                <Button
                  type="button"
                  size="sm"
                  disabled={saving || !detectedCards.length}
                  onClick={() => applyParse('append')}
                  className="gap-1.5"
                >
                  <FilePlus2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{l.parseAppend}</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={saving || !detectedCards.length}
                  onClick={handleParseReplace}
                >
                  {l.parseReplace}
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
              </div>
              {pasteText.trim() && (
                <span className="bulk-pill is-info" role="status">
                  {l.detectedCount(detectedCards.length)}
                </span>
              )}
            </div>
          </div>
        )}
      </section>

      {notice && (
        <div className="notice flex items-center gap-2" role="status">
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{notice}</span>
        </div>
      )}

      {dupSummary && (
        <div className="notice flex items-center gap-2" role="status">
          <SearchCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{dupSummary}</span>
        </div>
      )}

      {error && (
        <div className="banner flex items-center gap-2" role="alert">
          <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* 3. Editable Multi-Card List */}
      <section className="stack">
        <div className="section-head flex-wrap gap-2">
          <h3 className="text-base font-semibold">{l.cardsHeading(cards.length, MAX_BULK_ITEMS)}</h3>
          <div className="actions">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={saving || checkingDup || !topicId || !cards.some((c) => c.prompt.trim())}
              onClick={() => void checkDuplicates()}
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
          </div>
        </div>

        <p className="muted text-xs">{l.cardHotkeyHint}</p>

        {!cards.length && <p className="muted">{l.emptyCards}</p>}

        <div className="stack">
          {cards.map((card, index) => {
            const errors = cardErrors[card.id] ?? [];
            const dbDupId = dbDuplicates[card.id];
            const isBatchDup = batchDuplicateIds.has(card.id);
            const collapsed = Boolean(collapsedIds[card.id]);
            const showPreview = previewAll || Boolean(previewCardIds[card.id]);
            const warningTexts = card.warnings.map((w) =>
              w === 'missingAnswer'
                ? l.warningMissingAnswer
                : w === 'missingChoices'
                  ? l.warningMissingChoices
                  : w === 'tooManyChoices'
                    ? l.warningTooManyChoices
                    : l.warningUnmatchedAnswer,
            );

            return (
              <article
                key={card.id}
                id={`bulk-card-${card.id}`}
                className={`bulk-card ${errors.length ? 'has-error' : dbDupId || isBatchDup ? 'has-dup' : 'is-ready'}`}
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

                    <span className={`bulk-pill ${errors.length ? 'is-error' : 'is-ready'}`}>
                      {errors.length ? l.statusIssue : l.statusReady}
                    </span>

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
                      <span>{l.promptLabel}</span>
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
                        <span>{l.blankAnswerLabel}</span>
                        <input
                          maxLength={400}
                          disabled={saving}
                          placeholder={l.blankAnswerPlaceholder}
                          value={card.blankAnswer}
                          onChange={(event) =>
                            updateCard(card.id, (c) => ({ ...c, blankAnswer: event.target.value }))
                          }
                        />
                      </label>
                    ) : card.effectiveType === 'TRUE_FALSE' ? (
                      <div className="stack gap-1.5">
                        <span className="text-sm font-medium">{l.tfAnswerLabel}</span>
                        <div className="actions">
                          {TRUE_FALSE_CANONICAL.map((canonical, optIdx) => {
                            const checked = Boolean(card.options[optIdx]?.isCorrect);
                            return (
                              <label key={canonical} className="bulk-tf-choice" data-checked={checked}>
                                <input
                                  type="radio"
                                  name={`bulk-tf-${card.id}`}
                                  disabled={saving}
                                  checked={checked}
                                  onChange={() =>
                                    updateCard(card.id, (c) => ({
                                      ...c,
                                      warnings: c.warnings.filter((w) => w !== 'missingAnswer'),
                                      options: TRUE_FALSE_CANONICAL.map((text, i) => ({
                                        text,
                                        isCorrect: i === optIdx,
                                      })),
                                    }))
                                  }
                                />
                                <span>{binaryChoices[optIdx]}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      <div className="stack gap-2">
                        <span className="text-sm font-medium">{l.choicesLabel}</span>
                        <div className="bulk-choice-grid">
                          {card.options.map((option, optIdx) => (
                            <div key={optIdx} className={`bulk-choice-row ${option.isCorrect ? 'is-correct' : ''}`}>
                              <input
                                type={card.effectiveType === 'MULTIPLE_CHOICE' ? 'checkbox' : 'radio'}
                                name={`bulk-correct-${card.id}`}
                                disabled={saving}
                                checked={option.isCorrect}
                                aria-label={`${l.cardNumber(index + 1)} ${CHOICE_LETTERS[optIdx] ?? optIdx + 1}`}
                                onChange={() =>
                                  updateCard(card.id, (c) => ({
                                    ...c,
                                    warnings: c.warnings.filter((w) => w !== 'missingAnswer' && w !== 'unmatchedAnswer'),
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
                              />
                              <span className="bulk-choice-letter">{CHOICE_LETTERS[optIdx] ?? optIdx + 1}</span>
                              <input
                                className="flex-1 min-w-0"
                                maxLength={400}
                                disabled={saving}
                                placeholder={l.choicePlaceholder(CHOICE_LETTERS[optIdx] ?? String(optIdx + 1))}
                                value={option.text}
                                onChange={(event) =>
                                  updateCard(card.id, (c) => ({
                                    ...c,
                                    options: c.options.map((o, i) =>
                                      i === optIdx ? { ...o, text: event.target.value } : o,
                                    ),
                                  }))
                                }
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
                          ))}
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

                    <details className="bulk-details">
                      <summary>
                        {l.moreDetails}
                        {(card.explanation.trim() || card.image || card.explanationImage || card.difficulty || card.subsection || card.tags.length > 0) ? ' •' : ''}
                      </summary>
                      <div className="stack mt-3">
                        <label>
                          <span>{l.explanationLabel}</span>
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
                        <div className="field-grid">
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
                        <div className="field-grid">
                          <label>
                            <span>{l.overrideDifficulty}</span>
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
                            <span>{l.overrideSubsection}</span>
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
                            <span>{l.extraTags}</span>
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
                      </div>
                    </details>

                    {errors.length > 0 && (
                      <ul className="bulk-error-list" role="alert">
                        {errors.map((err) => (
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

      {/* Sticky Save Bar */}
      <footer className="bulk-sticky-bar">
        <div className="stack gap-1.5">
          <label className="bulk-check-row text-sm">
            <input
              type="checkbox"
              disabled={saving}
              checked={skipDuplicates}
              onChange={(event) => setSkipDuplicates(event.target.checked)}
            />
            <span>{l.skipDuplicates}</span>
          </label>
          <div className="flex items-center gap-2 flex-wrap text-xs">
            <span className="bulk-pill is-ready">{l.summaryReady(readyCount, cards.length)}</span>
            {issueCards.length > 0 && (
              <>
                <span className="bulk-pill is-error">{l.summaryIssues(issueCards.length)}</span>
                <button type="button" className="link-button text-xs" onClick={jumpToFirstIssue}>
                  {l.jumpToIssue}
                </button>
              </>
            )}
          </div>
        </div>

        <div className="actions flex-wrap">
          <Button
            type="button"
            variant={canDirectPublish || canSubmitReview ? 'outline' : 'default'}
            disabled={saving || !cards.length || issueCards.length > 0}
            onClick={() => requestSave('DRAFT')}
          >
            {saving ? l.saving : l.saveDraft}
          </Button>

          {canSubmitReview && (
            <Button
              type="button"
              variant={canDirectPublish ? 'outline' : 'default'}
              disabled={saving || !cards.length || issueCards.length > 0}
              onClick={() => requestSave('SUBMIT_REVIEW')}
              className="gap-1.5"
            >
              <Send className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{saving ? l.saving : l.saveSubmit}</span>
            </Button>
          )}

          {canDirectPublish && (
            <Button
              type="button"
              disabled={saving || !cards.length || issueCards.length > 0}
              onClick={() => requestSave('PUBLISH')}
              className="gap-1.5"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{saving ? l.saving : l.savePublish}</span>
            </Button>
          )}
        </div>
      </footer>

      <AdminDialog state={dialog} onClose={() => setDialog(null)} />
    </section>
  );
}
