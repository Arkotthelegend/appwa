import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Save,
  Eye,
  History,
  X,
  Plus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  SearchCheck,
  Send,
  Check,
  RotateCcw,
  Archive,
  Globe,
  FileQuestion,
} from 'lucide-react';
import {
  api,
  message,
  type FormData,
  type ImageAsset,
  type QuestionType,
  type Revision,
  type Subject,
} from './api';
import { AssetPreview, RichText, UploadField } from './ContentPreview';
import { Button } from './components/ui/button';
import { RevisionHistory } from './RevisionHistory';
import { useI18n } from './i18n';
import {
  composeQuestionTags,
  EFFECTIVE_TYPE_ORDER,
  effectiveQuestionType,
  extractSubsection,
  isEnglishSubject,
  userVisibleTags,
  wrongChoiceForBlank,
  type EffectiveQuestionType,
} from './questionFormat';

export type NewQuestionDefaults = {
  topicId?: string;
  effectiveType?: EffectiveQuestionType;
  subsection?: string;
};

const defaultChoices = [
  { text: '', isCorrect: true },
  { text: '', isCorrect: false },
  { text: '', isCorrect: false },
  { text: '', isCorrect: false },
];
const choiceLetters = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
const trueFalseChoices = ['မှန်', 'မှား'];

function fields(revision: Revision | null, catalog: Subject[], initialDefaults?: NewQuestionDefaults): FormData {
  const defaultEffType: EffectiveQuestionType = initialDefaults?.effectiveType ?? 'SINGLE_CHOICE';
  const defaultType: QuestionType = defaultEffType === 'FILL_BLANK' ? 'SINGLE_CHOICE' : defaultEffType;
  const fallbackTopicId = catalog.find((subject) => subject.topics.length)?.topics[0]?.id ?? '';
  const validInitialTopic = initialDefaults?.topicId && catalog.some((s) => s.topics.some((t) => t.id === initialDefaults.topicId))
    ? initialDefaults.topicId
    : undefined;
  return {
    topicId: revision?.topicId ?? validInitialTopic ?? fallbackTopicId,
    prompt: revision?.prompt ?? '',
    explanation: revision?.explanation ?? '',
    options: revision?.options.map(({ text, isCorrect }) => ({ text, isCorrect }))
      ?? (defaultType === 'TRUE_FALSE'
        ? trueFalseChoices.map((text, index) => ({ text, isCorrect: index === 0 }))
        : defaultChoices.map((choice, index) => ({
            ...choice,
            isCorrect: defaultType === 'MULTIPLE_CHOICE' ? index < 2 : index === 0,
          }))),
    type: revision?.type ?? defaultType,
    difficulty: revision?.difficulty ?? 'MEDIUM',
    tags: revision?.tags ?? [],
    references: revision?.references ?? [],
    imageId: revision?.imageId ?? null,
    explanationImageId: revision?.explanationImageId ?? null,
  };
}

export function QuestionEditor({
  revision,
  initialRanked = false,
  initialDefaults,
  catalog,
  can,
  userId,
  superadmin,
  onSaved,
  onClose,
  onReports,
  onDirtyChange,
}: {
  revision: Revision | null;
  initialRanked?: boolean;
  initialDefaults?: NewQuestionDefaults;
  catalog: Subject[];
  can: (permission: string) => boolean;
  userId: string;
  superadmin: boolean;
  onSaved: (value: Revision, notice?: string) => void;
  onClose: () => void;
  onReports: (questionId: string) => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const { t, lang, statusText, effectiveTypeLabel, difficultyText, localize } = useI18n();
  const binaryChoices = lang === 'en' ? ['True', 'False'] : trueFalseChoices;
  const [form, setForm] = useState(() => fields(revision, catalog, initialDefaults));
  const [effectiveType, setEffectiveType] = useState<EffectiveQuestionType>(() =>
    revision ? effectiveQuestionType(revision.type, revision.tags) : (initialDefaults?.effectiveType ?? 'SINGLE_CHOICE'),
  );
  const [blankAnswer, setBlankAnswer] = useState<string>(() => {
    if (revision && effectiveQuestionType(revision.type, revision.tags) === 'FILL_BLANK') {
      return revision.options.find((opt) => opt.isCorrect)?.text ?? '';
    }
    return '';
  });
  const [subsection, setSubsection] = useState<string>(() =>
    revision ? extractSubsection(revision.tags) : (initialDefaults?.subsection ?? ''),
  );
  const [tags, setTags] = useState(() => userVisibleTags(revision?.tags ?? []).join(', '));
  const [refs, setRefs] = useState(form.references.join('\n'));
  const [image, setImage] = useState<ImageAsset | null>(revision?.image ?? null);
  const [explanationImage, setExplanationImage] = useState<ImageAsset | null>(revision?.explanationImage ?? null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState<'duplicateFoundNotice' | 'noDuplicatesNotice'>();
  const [preview, setPreview] = useState(revision?.status === 'IN_REVIEW' || revision?.status === 'APPROVED');
  const [history, setHistory] = useState(false);
  const [reviewNote, setReviewNote] = useState('');
  const [rankedOnly, setRankedOnly] = useState(initialRanked);
  const selectedSubject = catalog.find((subject) => subject.topics.some((topic) => topic.id === form.topicId));
  const englishQuestion = isEnglishSubject(selectedSubject);
  const title = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    title.current?.focus();
  }, []);

  useEffect(() => {
    onDirtyChange(dirty || busy);
    return () => onDirtyChange(false);
  }, [dirty, busy, onDirtyChange]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const ownerCanEdit = can('question.edit_any') || (revision?.question.creatorId === userId && can('question.edit_own'));
  const isOwnQuestion = !revision || revision.question.creatorId === userId;
  const draft = revision && ['DRAFT', 'CHANGES_REQUESTED'].includes(revision.status);
  const hasAssignment = Boolean(revision?.question.assignments?.length);
  const editable = revision ? Boolean(draft && ownerCanEdit && !hasAssignment) : can('question.create');
  const canSelfApprove = Boolean(
    superadmin || can('question.self_approve') || (isOwnQuestion && can('question.publish_own')),
  );
  const canReviewThis = can('question.review') || (isOwnQuestion && can('question.publish_own'));
  const canApprove = Boolean(
    revision &&
    canReviewThis &&
    (canSelfApprove || ![revision.authorId, revision.editorId, revision.explanationAuthorId].includes(userId)),
  );
  const canPublish = Boolean(can('question.publish') || (isOwnQuestion && can('question.publish_own')));
  const canApprovePublish = Boolean(canApprove && canPublish);
  const path = revision ? '/admin/questions/' + revision.questionId : '/admin/questions';
  const canSaveAndSubmit = editable && (revision ? dirty : can('question.edit_any') || can('question.edit_own'));
  const canPublishDraftDirectly = Boolean(canSelfApprove && canReviewThis && canPublish);
  const canDirectPublish = Boolean(canSaveAndSubmit && canPublishDraftDirectly);
  const reviewMode = revision?.status === 'IN_REVIEW' || revision?.status === 'APPROVED';
  const Details = reviewMode ? 'details' : 'div';
  const returnedNote = revision?.status === 'CHANGES_REQUESTED'
    ? revision.decisions?.find(({ action }) => action === 'CHANGES_REQUESTED')?.note : undefined;

  function change(update: Partial<FormData>) {
    setForm((previous) => ({ ...previous, ...update }));
    setDirty(true);
  }

  function changeEffectiveType(nextType: EffectiveQuestionType) {
    const prevType = effectiveType;
    setEffectiveType(nextType);
    if (nextType === 'FILL_BLANK') {
      if (!blankAnswer.trim() && prevType !== 'TRUE_FALSE') {
        const currentCorrect = form.options.find((opt) => opt.isCorrect)?.text.trim() ?? '';
        if (currentCorrect && currentCorrect !== '—') {
          setBlankAnswer(currentCorrect);
        }
      }
      change({ type: 'SINGLE_CHOICE' });
      return;
    }
    if (nextType === 'TRUE_FALSE') {
      change({
        type: 'TRUE_FALSE',
        options: trueFalseChoices.map((text, index) => ({ text, isCorrect: index === 0 })),
      });
      return;
    }
    if (prevType === 'FILL_BLANK') {
      const seed = blankAnswer.trim();
      const nextOptions = defaultChoices.map((choice, index) => ({
        text: index === 0 && seed ? seed : '',
        isCorrect: nextType === 'MULTIPLE_CHOICE' ? index < 2 : index === 0,
      }));
      change({ type: nextType, options: nextOptions });
      return;
    }
    const options =
      prevType === 'TRUE_FALSE'
        ? defaultChoices.map((choice, index) => ({
            ...choice,
            isCorrect: nextType === 'MULTIPLE_CHOICE' ? index < 2 : index === 0,
          }))
        : form.options.map((option, index) => ({
            ...option,
            isCorrect: nextType === 'MULTIPLE_CHOICE' ? option.isCorrect || index < 2 : index === 0,
          }));
    change({ type: nextType, options });
  }

  function updateChoice(index: number, text?: string) {
    change({
      options: form.options.map((option, i) =>
        text === undefined
          ? {
              ...option,
              isCorrect: form.type === 'MULTIPLE_CHOICE' ? (i === index ? !option.isCorrect : option.isCorrect) : i === index,
            }
          : i === index
          ? { ...option, text }
          : option
      ),
    });
  }

  async function checkDuplicates() {
    if (!form.prompt.trim()) return;
    setBusy(true);
    setError('');
    try {
      const matches = await api<{ id: string }[]>('/admin/questions/duplicate-check', {
        method: 'POST',
        body: { prompt: form.prompt, questionId: revision?.questionId },
      });
      setNotice(matches.length ? 'duplicateFoundNotice' : 'noDuplicatesNotice');
    } catch (failure) {
      setError(message(failure));
    } finally {
      setBusy(false);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editable || busy) return;
    const submitter = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value');
    const submitForReview = submitter === 'submit-review' || submitter === 'direct-publish';
    const publishDirectly = submitter === 'direct-publish';
    let optionsToSave = form.options;
    let typeToSave: QuestionType = effectiveType === 'FILL_BLANK' ? 'SINGLE_CHOICE' : effectiveType;
    if (effectiveType === 'FILL_BLANK') {
      const trimmedAnswer = blankAnswer.trim();
      if (!form.prompt.trim() || !trimmedAnswer) {
        setError(
          lang === 'en'
            ? 'Enter both the question prompt and the correct answer text.'
            : 'မေးခွန်းစာသားနှင့် အဖြေမှန်စာသားကို ဖြည့်ပါ။',
        );
        return;
      }
      optionsToSave = [
        { text: trimmedAnswer, isCorrect: true },
        { text: wrongChoiceForBlank(trimmedAnswer), isCorrect: false },
      ];
      typeToSave = 'SINGLE_CHOICE';
    } else {
      const normalized = form.options.map((option) => option.text.trim().normalize().toLowerCase());
      const correct = form.options.filter((option) => option.isCorrect).length;
      if (
        !form.prompt.trim() ||
        normalized.some((text) => !text) ||
        new Set(normalized).size !== normalized.length ||
        (typeToSave === 'MULTIPLE_CHOICE' ? correct < 2 : correct !== 1)
      ) {
        setError(
          lang === 'en'
            ? 'Fill in every choice with no duplicates and select the required number of correct answers.'
            : 'အဖြေရွေးချယ်စရာ တစ်ခုစီကို ဖြည့်ပါ။ အဖြေတွေ ထပ်မနေစေဘဲ သတ်မှတ်ထားတဲ့ အရေအတွက်အတိုင်း အဖြေမှန် ရွေးပါ။',
        );
        return;
      }
    }
    const manualTags = tags.split(/[,၊]/).map((tag) => tag.trim()).filter(Boolean);
    const input = {
      ...form,
      type: typeToSave,
      options: optionsToSave,
      tags: composeQuestionTags(manualTags, effectiveType, subsection),
      references: refs.split('\n').map((reference) => reference.trim()).filter(Boolean),
      explanation: form.explanation.trim(),
      changeSummary: form.changeSummary?.trim() || undefined,
    };
    if (
      input.tags.length > 12 ||
      input.tags.some((tag) => tag.length > 45) ||
      input.references.length > 10 ||
      input.references.some((reference) => !reference.startsWith('https://'))
    ) {
      setError(
        lang === 'en'
          ? 'You can add up to 12 tags and up to 10 HTTPS references.'
          : 'အမှတ်အသား ၁၂ ခုအထိနှင့် HTTPS ကိုးကားချက် ၁၀ ခုအထိ ထည့်နိုင်သည်။',
      );
      return;
    }
    await perform(async () => {
      const saved = await api<Revision>(!revision && rankedOnly ? path + '/ranked' : path, {
        method: revision ? 'PATCH' : 'POST',
        body: revision ? { ...input, version: revision.version } : input,
      });
      if (!submitForReview) return saved;
      try {
        const submitted = await api<Revision>('/admin/questions/' + saved.questionId + '/submit-review', {
          method: 'POST', body: { version: saved.version },
        });
        if (!publishDirectly) return submitted;
        return await api<Revision>('/admin/questions/' + submitted.questionId + '/approve-publish', {
          method: 'POST', body: { version: submitted.version },
        });
      } catch (failure) {
        onSaved(saved, message(failure));
        return null;
      }
    });
  }

  async function perform(work: () => Promise<Revision | null>) {
    setBusy(true);
    setError('');
    try {
      const result = await work();
      if (result) onSaved(result);
    } catch (failure) {
      setError(message(failure));
    } finally {
      setBusy(false);
    }
  }

  function transition(action: 'submit-review' | 'request-changes' | 'approve' | 'approve-publish' | 'publish' | 'archive' | 'revise') {
    if (!revision || busy || dirty) return;
    if (action === 'archive' && !window.confirm(t('archiveConfirm'))) return;
    if (action === 'approve-publish' && !window.confirm(t('approvePublishConfirm'))) return;
    const body = { version: revision.version, note: reviewNote.trim() || undefined };
    void perform(() =>
      api<Revision>(path + '/' + (action === 'revise' ? 'transitions' : action), {
        method: 'POST',
        body: action === 'revise' ? { ...body, action } : body,
      })
    );
  }

  function leave(action: () => void) {
    if (!dirty || window.confirm(t('unsavedWarning'))) action();
  }

  return (
    <section className="editor stack" aria-labelledby="editor-title">
      {/* Studio Header */}
      <div className="section-head border-b border-slate-100 pb-3">
        <div>
          <div className="flex items-center gap-2">
            <FileQuestion className="w-5 h-5 text-blue-600" />
            <h2 ref={title} tabIndex={-1} id="editor-title" className="text-lg">
              {revision ? t('editorEditTitle') : t('editorNewTitle')}
            </h2>
          </div>
          {revision && (
            <div className="flex items-center gap-2 mt-1">
              <span className={'status ' + revision.status}>
                {statusText[revision.status] || revision.status}
              </span>
              <span className="text-xs font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
                {t('versionLabel')} #{revision.number}
              </span>
            </div>
          )}
        </div>
        <Button variant="ghost" size="sm" disabled={busy} onClick={() => leave(onClose)} className="gap-1 text-slate-500">
          <X className="w-4 h-4" />
          <span>{t('closeBtn')}</span>
        </Button>
      </div>

      {returnedNote && <div className="draft-guidance">
        <strong>{t('returnedFeedback')}</strong><p className="whitespace-pre-wrap">{returnedNote}</p>
      </div>}

      {/* Editor Action Tools */}
      <div className="flex items-center gap-2 flex-wrap">
        <Button
          variant={preview ? 'subtle' : 'outline'}
          size="sm"
          aria-pressed={preview}
          onClick={() => setPreview(!preview)}
          className="gap-1.5"
        >
          <Eye className="w-3.5 h-3.5" />
          <span>{t('previewBtn')}</span>
        </Button>

        {revision && (
          <Button
            variant={history ? 'subtle' : 'outline'}
            size="sm"
            aria-pressed={history}
            onClick={() => setHistory(!history)}
            className="gap-1.5"
          >
            <History className="w-3.5 h-3.5" />
            <span>{t('historyBtn')}</span>
          </Button>
        )}

        {revision && can('report.read') && (
          <Button
            variant="ghost"
            size="sm"
            disabled={busy}
            onClick={() => leave(() => onReports(revision.questionId))}
            className="gap-1.5 text-slate-600"
          >
            <AlertCircle className="w-3.5 h-3.5" />
            <span>{t('relatedReportsBtn')}</span>
          </Button>
        )}
      </div>

      {/* Live Preview Box */}
      {preview && (
        <section className="bg-slate-50/90 border border-slate-200 rounded-xl p-4 stack" aria-label={t('previewBtn')}>
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <Eye className="w-3.5 h-3.5 text-blue-500" />
            <span>{t('previewHeading')}</span>
          </div>
          <div className="bg-card p-4 rounded-lg border border-slate-200/80 shadow-2xs stack">
            <RichText text={form.prompt} />
            <AssetPreview image={image} />
            {effectiveType === 'FILL_BLANK' ? (
              <div className="mt-2 p-3 rounded-lg border bg-emerald-50/80 border-emerald-200 text-emerald-900 text-sm flex items-center justify-between gap-2 flex-wrap">
                <span className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
                  {t(englishQuestion ? 'initialLetterPreviewLabel' : 'fillBlankPreviewLabel')}
                </span>
                <span className="font-semibold flex items-center gap-1.5 min-w-0">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  {blankAnswer.trim() ? <RichText text={blankAnswer.trim()} /> : <span>{t('emptyChoiceNotice')}</span>}
                </span>
              </div>
            ) : (
              <div className="grid gap-2 mt-2">
                {form.options.map((option, index) => (
                  <div
                    key={index}
                    className={`flex items-center gap-2.5 p-2.5 rounded-lg border text-sm ${
                      option.isCorrect
                        ? 'bg-emerald-50/80 border-emerald-200 text-emerald-900 font-medium'
                        : 'bg-slate-50 border-slate-200/80 text-slate-700'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded flex items-center justify-center text-xs font-bold ${
                        option.isCorrect ? 'bg-emerald-50 text-emerald-900' : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {choiceLetters[index] ?? index + 1}
                    </span>
                    <span className="flex-1 min-w-0">
                      {effectiveType === 'TRUE_FALSE'
                        ? binaryChoices[index]
                        : option.text.trim()
                          ? <RichText text={option.text} />
                          : t('emptyChoiceNotice')}
                    </span>
                    {option.isCorrect && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
                  </div>
                ))}
              </div>
            )}
            {form.explanation && (
              <div className="mt-3 pt-3 border-t border-slate-100">
                <span className="text-xs font-semibold text-slate-500 block mb-1">{t('explanationPreviewLabel')}</span>
                <RichText text={form.explanation} />
                <AssetPreview image={explanationImage} />
              </div>
            )}
          </div>
        </section>
      )}

      {history && revision && <RevisionHistory current={revision} />}

      {draft && hasAssignment && (
        <div className="notice flex items-center gap-2" role="status">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{t('assignedToWriterNotice')}</span>
        </div>
      )}

      {revision?.question.rankedOnly && (
        <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg text-sm text-blue-800">
          {t('rankedCompetitionNotice')}
        </div>
      )}

      {revision && ['PUBLISHED', 'ARCHIVED'].includes(revision.status) && ownerCanEdit && !hasAssignment && (
        <div className="published-edit-callout" role="status">
          <p className="text-sm font-medium">
            {t(revision.status === 'PUBLISHED' ? 'publishedEditBanner' : 'archivedEditBanner')}
          </p>
          <Button
            type="button"
            size="sm"
            disabled={busy}
            onClick={() => transition('revise')}
            className="gap-1.5 shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t('editPublishedBtn')}</span>
          </Button>
        </div>
      )}

      {/* Main Question Edit Form */}
      <form className="stack" onSubmit={save}>
        <Details className={reviewMode ? 'inline-box review-fields' : undefined}>
        {reviewMode && <summary>{t('reviewFields')}</summary>}
        <fieldset className="stack" disabled={!editable || busy}>
          {!revision && can('competition.manage') && (
            <label className="flex items-center gap-2 cursor-pointer font-medium text-slate-700">
              <input
                type="checkbox"
                checked={rankedOnly}
                onChange={(event) => {
                  setRankedOnly(event.target.checked);
                  setDirty(true);
                }}
              />
              <span>{t('rankedOnlyCheckbox')}</span>
            </label>
          )}

          <label>
            <span>{t('subjectAndTopicLabel')}</span>
            <select
              value={form.topicId}
              onChange={(event) => change({ topicId: event.target.value })}
              required
            >
              <option value="">{t('selectTopicOption')}</option>
              {catalog.map((subject) => (
                <optgroup key={subject.id} label={subject.name}>
                  {subject.topics.map((topic) => (
                    <option key={topic.id} value={topic.id}>
                      {topic.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>

          <div className="field-grid">
            <label>
              <span>{t('questionTypeLabel')}</span>
              <select
                value={effectiveType}
                onChange={(event) => changeEffectiveType(event.target.value as EffectiveQuestionType)}
              >
                {EFFECTIVE_TYPE_ORDER.map((value) => (
                  <option key={value} value={value}>
                    {effectiveTypeLabel(value, englishQuestion)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>{t('subsectionLabel')}</span>
              <input
                list="editor-subsection-suggestions"
                maxLength={34}
                placeholder={t('subsectionPlaceholder')}
                value={subsection}
                onChange={(event) => {
                  setSubsection(event.target.value);
                  setDirty(true);
                }}
              />
              <datalist id="editor-subsection-suggestions">
                {(catalog.flatMap((s) => s.topics).find((topic) => topic.id === form.topicId)?.subsections ?? []).map((sub) => (
                  <option key={sub} value={sub} />
                ))}
              </datalist>
              <small className="text-xs text-slate-500">{t('subsectionHelp')}</small>
            </label>
          </div>

          <label>
            <span>{t('questionPromptLabel')}</span>
            <textarea
              required
              rows={3}
              maxLength={3000}
              placeholder={t('questionPromptPlaceholder')}
              value={form.prompt}
              onChange={(event) => change({ prompt: event.target.value })}
            />
          </label>

          {editable && (
            <div className="flex items-center gap-2 flex-wrap">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="gap-1.5"
                disabled={!form.prompt.trim()}
                onClick={() => void checkDuplicates()}
              >
                <SearchCheck className="w-3.5 h-3.5" />
                <span>{t('checkDuplicatesBtn')}</span>
              </Button>
              {notice && <span className="text-xs text-blue-600 font-medium" role="status">{t(notice)}</span>}
            </div>
          )}

          {editable && (
            <UploadField
              label={t('attachQuestionImage')}
              image={image}
              change={(value) => {
                setImage(value);
                change({ imageId: value?.id ?? null });
              }}
            />
          )}

          {/* Choices or Fill-in-the-Blank Answer */}
          {effectiveType === 'FILL_BLANK' ? (
            <label className="fill-blank-answer-box">
              <span className="font-semibold">{t(englishQuestion ? 'initialLetterAnswerLabel' : 'fillBlankAnswerLabel')}</span>
              <input
                required
                maxLength={400}
                placeholder={t(englishQuestion ? 'initialLetterAnswerPlaceholder' : 'fillBlankAnswerPlaceholder')}
                value={blankAnswer}
                onChange={(event) => {
                  setBlankAnswer(event.target.value);
                  setDirty(true);
                }}
              />
              <small className="text-xs text-slate-500">{t(englishQuestion ? 'initialLetterAnswerHelp' : 'fillBlankAnswerHelp')}</small>
            </label>
          ) : (
          <fieldset className="choices">
            <div className="flex items-center justify-between pb-1">
              <legend className="text-sm font-semibold text-slate-800">{t('answerChoicesLegend')}</legend>
              <span className="text-xs text-slate-500">
                {effectiveType === 'MULTIPLE_CHOICE' ? t('multipleChoiceHelp') : t('singleChoiceHelp')}
              </span>
            </div>

            {form.options.map((option, index) => {
              const letter = choiceLetters[index] ?? String(index + 1);
              return (
                <div className={`choice ${option.isCorrect ? 'correct' : ''}`} key={index}>
                  <div className="flex items-center gap-2">
                    <input
                      type={effectiveType === 'MULTIPLE_CHOICE' ? 'checkbox' : 'radio'}
                      name="correct"
                      checked={option.isCorrect}
                      aria-label={'Option ' + (index + 1) + ' correct'}
                      onChange={() => updateChoice(index)}
                    />
                    <span className="choice-letter">{letter}</span>
                  </div>
                  <input
                    aria-label={'Option ' + (index + 1)}
                    value={effectiveType === 'TRUE_FALSE' ? binaryChoices[index] : option.text}
                    required
                    maxLength={400}
                    placeholder={t('choicePlaceholder', { letter })}
                    readOnly={effectiveType === 'TRUE_FALSE'}
                    onChange={(event) => updateChoice(index, event.target.value)}
                  />
                  {editable && effectiveType !== 'TRUE_FALSE' && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label={'Remove option ' + (index + 1)}
                      disabled={form.options.length <= 2}
                      onClick={() => change({ options: form.options.filter((_, i) => i !== index) })}
                      className="text-slate-400 hover:text-rose-600 p-1.5"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  )}
                </div>
              );
            })}

            {editable && effectiveType !== 'TRUE_FALSE' && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={form.options.length >= 8}
                onClick={() => change({ options: [...form.options, { text: '', isCorrect: false }] })}
                className="justify-self-start gap-1.5 mt-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t('addChoiceBtn')}</span>
              </Button>
            )}
          </fieldset>
          )}

          <label>
            <div className="flex items-center justify-between">
              <span>{t('explanationLabel')}</span>
              <span className="text-xs text-slate-400">{t('explanationHelp')}</span>
            </div>
            <textarea
              id="editor-explanation"
              rows={4}
              maxLength={8000}
              placeholder={t('explanationPlaceholder')}
              value={form.explanation}
              onChange={(event) => change({ explanation: event.target.value })}
            />
          </label>

          {editable && (
            <UploadField
              label={t('attachExplanationImage')}
              image={explanationImage}
              change={(value) => {
                setExplanationImage(value);
                change({ explanationImageId: value?.id ?? null });
              }}
            />
          )}

          <details className="inline-box question-optional-fields">
            <summary>
              {t('optionalFieldsLabel')}
              {(tags.trim() || refs.trim()) && (
                <span className="hierarchy-count ml-2">
                  {[tags.trim() ? tags.split(/[,၊]/).filter((v) => v.trim()).length : 0,
                    refs.trim() ? refs.split('\n').filter((v) => v.trim()).length : 0].reduce((a, b) => a + b, 0)}
                </span>
              )}
            </summary>
            <div className="stack mt-3">
              <div className="field-grid">
                <label>
                  <span>{t('questionDifficultyLabel')}</span>
                  <select
                    value={form.difficulty}
                    onChange={(event) => change({ difficulty: event.target.value as FormData['difficulty'] })}
                  >
                    {Object.entries(difficultyText).map(([value, text]) => (
                      <option key={value} value={value}>
                        {text}
                      </option>
                    ))}
                  </select>
                </label>

                {editable && (
                  <label>
                    <span>{t('changeSummaryLabel')}</span>
                    <input
                      maxLength={400}
                      placeholder={t('changeSummaryPlaceholder')}
                      value={form.changeSummary ?? ''}
                      onChange={(event) => change({ changeSummary: event.target.value })}
                    />
                  </label>
                )}
              </div>

              <label>
                <span>{t('tagsLabel')}</span>
                <input
                  maxLength={560}
                  placeholder={t('tagsPlaceholder')}
                  value={tags}
                  onChange={(event) => {
                    setTags(event.target.value);
                    setDirty(true);
                  }}
                />
              </label>

              <label>
                <span>{t('referencesLabel')}</span>
                <textarea
                  rows={2}
                  maxLength={5010}
                  placeholder={t('referencesPlaceholder')}
                  value={refs}
                  onChange={(event) => {
                    setRefs(event.target.value);
                    setDirty(true);
                  }}
                />
              </label>
            </div>
          </details>
        </fieldset>
        </Details>

        {revision?.status === 'IN_REVIEW' && can('question.review') && (
          <label className="bg-amber-50/80 p-3 rounded-lg border border-amber-200">
            <span className="text-amber-900 font-semibold">{t('reviewerNoteLabel')}</span>
            <textarea
              rows={2}
              maxLength={1000}
              placeholder={t('reviewerNotePlaceholder')}
              value={reviewNote}
              onChange={(event) => setReviewNote(event.target.value)}
              className="mt-1"
            />
          </label>
        )}

        {error && (
          <div className="banner flex items-center gap-2" role="alert">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{localize(error)}</span>
          </div>
        )}

        {/* Studio Primary Action Bar */}
        <div className="actions question-editor-actions">
          {editable && (
            <Button type="submit" variant={canSaveAndSubmit ? 'outline' : 'default'} disabled={busy || !dirty} className="gap-1.5">
              <Save className="w-4 h-4" />
              <span>{t('saveDraftBtn')}</span>
            </Button>
          )}
          {canSaveAndSubmit && <Button type="submit" value="submit-review" variant={canDirectPublish ? 'outline' : 'default'} disabled={busy} className="gap-1.5">
            <Send className="w-3.5 h-3.5" /><span>{t('saveAndSubmit')}</span>
          </Button>}
          {canDirectPublish && <Button type="submit" value="direct-publish" disabled={busy} className="gap-1.5">
            <Globe className="w-4 h-4" aria-hidden="true" />
            <span>{lang === 'en' ? 'Save & publish' : 'သိမ်းပြီး ထုတ်ဝေရန်'}</span>
          </Button>}

          {revision?.status === 'DRAFT' && ownerCanEdit && !hasAssignment && !dirty && (
            <>
              <Button
                type="button"
                variant={canPublishDraftDirectly ? 'outline' : 'default'}
                disabled={busy}
                onClick={() => transition('submit-review')}
                className="gap-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{t('submitReviewBtn')}</span>
              </Button>
              {canPublishDraftDirectly && (
                <Button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    if (!revision || busy || dirty) return;
                    void perform(async () => {
                      const submitted = await api<Revision>(path + '/submit-review', {
                        method: 'POST', body: { version: revision.version },
                      });
                      return api<Revision>(path + '/approve-publish', {
                        method: 'POST', body: { version: submitted.version },
                      });
                    });
                  }}
                  className="gap-1.5"
                >
                  <Globe className="w-4 h-4" aria-hidden="true" />
                  <span>{t('publishBtn')}</span>
                </Button>
              )}
            </>
          )}

          {revision?.status === 'IN_REVIEW' && can('question.review') && (
            <Button
              type="button"
              variant="outline"
              disabled={busy || !reviewNote.trim()}
              onClick={() => transition('request-changes')}
              className="gap-1.5 text-amber-700 border-amber-300 hover:bg-amber-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t('requestChangesBtn')}</span>
            </Button>
          )}

          {revision?.status === 'IN_REVIEW' && canApprove && (
            <Button
              type="button"
              disabled={busy}
              onClick={() => transition('approve')}
              variant={canApprovePublish ? 'outline' : 'default'}
              className="gap-1.5"
            >
              <Check className="w-4 h-4" />
              <span>{t('approveBtn')}</span>
            </Button>
          )}

          {revision?.status === 'IN_REVIEW' && canApprovePublish && (
            <Button type="button" disabled={busy} onClick={() => transition('approve-publish')} className="gap-1.5">
              <Globe className="w-4 h-4" aria-hidden="true" />
              <span>{t('approvePublishBtn')}</span>
            </Button>
          )}

          {revision?.status === 'IN_REVIEW' && can('question.review') && !canApprove && (
            <p className="muted text-xs">{t('otherReviewerMustApprove')}</p>
          )}

          {revision?.status === 'APPROVED' && canPublish && (
            <Button
              type="button"
              disabled={busy}
              onClick={() => transition('publish')}
              className="gap-1.5"
            >
              <Globe className="w-4 h-4" />
              <span>{t('publishBtn')}</span>
            </Button>
          )}

          {revision && ['PUBLISHED', 'ARCHIVED'].includes(revision.status) && ownerCanEdit && (
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => transition('revise')}
              className="gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t('newRevisionBtn')}</span>
            </Button>
          )}

          {revision && revision.status !== 'ARCHIVED' && can('question.archive') && !hasAssignment && (
            <Button
              type="button"
              variant="ghost"
              disabled={busy || dirty}
              onClick={() => transition('archive')}
              className="gap-1.5 text-rose-600 hover:bg-rose-50 hover:text-rose-700"
            >
              <Archive className="w-3.5 h-3.5" />
              <span>{t('archiveBtn')}</span>
            </Button>
          )}
        </div>
      </form>
    </section>
  );
}
