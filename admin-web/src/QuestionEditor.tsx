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
  HelpCircle,
  ExternalLink
} from 'lucide-react';
import {
  api,
  message,
  type FormData,
  type ImageAsset,
  type Page,
  type QuestionType,
  type Revision,
  type Subject,
  type UserRow
} from './api';
import { AssetPreview, RichText, UploadField } from './ContentPreview';
import { Button } from './components/ui/button';
import { RevisionHistory } from './RevisionHistory';
import { useI18n } from './i18n';

const defaultChoices = [
  { text: '', isCorrect: true },
  { text: '', isCorrect: false },
  { text: '', isCorrect: false },
  { text: '', isCorrect: false },
];
const choiceLetters = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
const trueFalseChoices = ['မှန်', 'မှား'];

function fields(revision: Revision | null, catalog: Subject[]): FormData {
  return {
    topicId: revision?.topicId ?? catalog.find((subject) => subject.topics.length)?.topics[0]?.id ?? '',
    prompt: revision?.prompt ?? '',
    explanation: revision?.explanation ?? '',
    options: revision?.options.map(({ text, isCorrect }) => ({ text, isCorrect })) ?? defaultChoices,
    type: revision?.type ?? 'SINGLE_CHOICE',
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
  catalog: Subject[];
  can: (permission: string) => boolean;
  userId: string;
  superadmin: boolean;
  onSaved: (value: Revision, notice?: string) => void;
  onClose: () => void;
  onReports: (questionId: string) => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const { t, lang, statusText, typeText, difficultyText, localize } = useI18n();
  const binaryChoices = lang === 'en' ? ['True', 'False'] : trueFalseChoices;
  const [form, setForm] = useState(() => fields(revision, catalog));
  const [tags, setTags] = useState(form.tags.join(', '));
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
  const [assigned, setAssigned] = useState(false);
  const [rankedOnly, setRankedOnly] = useState(initialRanked);
  const [premium, setPremium] = useState(revision?.question.isPremium ?? false);
  const [packCode, setPackCode] = useState(revision?.question.premiumPackCode ?? '');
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
  const draft = revision && ['DRAFT', 'CHANGES_REQUESTED'].includes(revision.status);
  const hasAssignment = assigned || Boolean(revision?.question.assignments?.length);
  const editable = revision ? Boolean(draft && ownerCanEdit && !hasAssignment) : can('question.create');
  const canApprove =
    revision &&
    can('question.review') &&
    (superadmin || ![revision.authorId, revision.editorId, revision.explanationAuthorId].includes(userId));
  const canApprovePublish = superadmin && canApprove && can('question.publish');
  const path = revision ? '/admin/questions/' + revision.questionId : '/admin/questions';
  const canSaveAndSubmit = editable && (revision ? dirty : can('question.edit_any') || can('question.edit_own')) &&
    Boolean(form.explanation.trim());
  const reviewMode = revision?.status === 'IN_REVIEW' || revision?.status === 'APPROVED';
  const Details = reviewMode ? 'details' : 'div';
  const returnedNote = revision?.status === 'CHANGES_REQUESTED'
    ? revision.decisions?.find(({ action }) => action === 'CHANGES_REQUESTED')?.note : undefined;

  function change(update: Partial<FormData>) {
    setForm((previous) => ({ ...previous, ...update }));
    setDirty(true);
  }

  function changeType(type: QuestionType) {
    const options =
      type === 'TRUE_FALSE'
        ? trueFalseChoices.map((text, index) => ({ text, isCorrect: index === 0 }))
        : form.type === 'TRUE_FALSE'
        ? defaultChoices
        : form.options.map((option, index) => ({
            ...option,
            isCorrect: type === 'MULTIPLE_CHOICE' ? option.isCorrect || index < 2 : index === 0,
          }));
    change({ type, options });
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
    const submitForReview = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'submit-review';
    if (submitForReview && !form.explanation.trim()) return;
    const normalized = form.options.map((option) => option.text.trim().normalize().toLowerCase());
    const correct = form.options.filter((option) => option.isCorrect).length;
    if (
      !form.prompt.trim() ||
      normalized.some((text) => !text) ||
      new Set(normalized).size !== normalized.length ||
      (form.type === 'MULTIPLE_CHOICE' ? correct < 2 : correct !== 1)
    ) {
      setError('အဖြေရွေးချယ်စရာ တစ်ခုစီကို ဖြည့်ပါ။ အဖြေတွေ ထပ်မနေစေဘဲ သတ်မှတ်ထားတဲ့ အရေအတွက်အတိုင်း အဖြေမှန် ရွေးပါ။');
      return;
    }
    const input = {
      ...form,
      tags: tags.split(/[,၊]/).map((tag) => tag.trim()).filter(Boolean),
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
      setError('အမှတ်အသား ၁၂ ခုအထိနှင့် HTTPS ကိုးကားချက် ၁၀ ခုအထိ ထည့်နိုင်သည်။');
      return;
    }
    await perform(async () => {
      const saved = await api<Revision>(!revision && rankedOnly ? path + '/ranked' : path, {
        method: revision ? 'PATCH' : 'POST',
        body: revision ? { ...input, version: revision.version } : input,
      });
      if (!submitForReview) return saved;
      try {
        return await api<Revision>('/admin/questions/' + saved.questionId + '/submit-review', {
          method: 'POST', body: { version: saved.version },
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
      {editable && !form.explanation.trim() && <p className="draft-guidance">
        <a href="#editor-explanation">{t('addExplanationBeforeReview')}</a>
      </p>}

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
                  <span className="flex-1">{(form.type === 'TRUE_FALSE' ? binaryChoices[index] : option.text) || t('emptyChoiceNotice')}</span>
                  {option.isCorrect && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
                </div>
              ))}
            </div>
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
                value={form.type}
                onChange={(event) => changeType(event.target.value as QuestionType)}
              >
                {Object.entries(typeText).map(([value, text]) => (
                  <option key={value} value={value}>
                    {text}
                  </option>
                ))}
              </select>
            </label>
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

          {/* Choices Options Builder */}
          <fieldset className="choices">
            <div className="flex items-center justify-between pb-1">
              <legend className="text-sm font-semibold text-slate-800">{t('answerChoicesLegend')}</legend>
              <span className="text-xs text-slate-500">
                {form.type === 'MULTIPLE_CHOICE' ? t('multipleChoiceHelp') : t('singleChoiceHelp')}
              </span>
            </div>

            {form.options.map((option, index) => {
              const letter = choiceLetters[index] ?? String(index + 1);
              return (
                <div className={`choice ${option.isCorrect ? 'correct' : ''}`} key={index}>
                  <div className="flex items-center gap-2">
                    <input
                      type={form.type === 'MULTIPLE_CHOICE' ? 'checkbox' : 'radio'}
                      name="correct"
                      checked={option.isCorrect}
                      aria-label={'Option ' + (index + 1) + ' correct'}
                      onChange={() => updateChoice(index)}
                    />
                    <span className="choice-letter">{letter}</span>
                  </div>
                  <input
                    aria-label={'Option ' + (index + 1)}
                    value={form.type === 'TRUE_FALSE' ? binaryChoices[index] : option.text}
                    required
                    maxLength={400}
                    placeholder={t('choicePlaceholder', { letter })}
                    readOnly={form.type === 'TRUE_FALSE'}
                    onChange={(event) => updateChoice(index, event.target.value)}
                  />
                  {editable && form.type !== 'TRUE_FALSE' && (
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

            {editable && form.type !== 'TRUE_FALSE' && (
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

          <div className="field-grid">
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
          {canSaveAndSubmit && <Button type="submit" value="submit-review" disabled={busy} className="gap-1.5">
            <Send className="w-3.5 h-3.5" /><span>{t('saveAndSubmit')}</span>
          </Button>}

          {revision?.status === 'DRAFT' && ownerCanEdit && !hasAssignment && !dirty && (
            <Button
              type="button"
              disabled={busy || !revision.explanation}
              onClick={() => transition('submit-review')}
              className="gap-1.5"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{t('submitReviewBtn')}</span>
            </Button>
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
              className={canApprovePublish ? 'gap-1.5' : 'gap-1.5 bg-emerald-600 hover:bg-emerald-700'}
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

          {revision?.status === 'APPROVED' && can('question.publish') && (
            <Button
              type="button"
              disabled={busy}
              onClick={() => transition('publish')}
              className="gap-1.5 bg-blue-600 hover:bg-blue-700"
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

      {revision && draft && can('question.explanation.assign') && !dirty && !hasAssignment && (
        <AssignExplanation revision={revision} onAssigned={() => setAssigned(true)} />
      )}
    </section>
  );
}

function AssignExplanation({ revision, onAssigned }: { revision: Revision; onAssigned: () => void }) {
  const { t, localize } = useI18n();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [assignee, setAssignee] = useState('');
  const [note, setNote] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const request = new AbortController();
    api<Page<UserRow>>('/admin/assignees?kind=explanation', { signal: request.signal })
      .then(({ items }) => setUsers(items))
      .catch((failure) => {
        if (!request.signal.aborted) setNotice(message(failure));
      });
    return () => request.abort();
  }, []);

  async function assign(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      await api('/admin/explanation-assignments', {
        method: 'POST',
        body: {
          questionId: revision.questionId,
          revisionId: revision.id,
          assigneeId: assignee.trim(),
          note: note.trim(),
        },
      });
      onAssigned();
    } catch (failure) {
      setNotice(message(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="inline-box">
      <summary className="font-semibold text-slate-800 cursor-pointer">{t('assignWriterTitle')}</summary>
      <form className="stack mt-3" onSubmit={assign}>
        <label>
          <span>{t('assignWriterIdLabel')}</span>
          <input
            required
            list="explanation-writers"
            placeholder={t('assignWriterIdPlaceholder')}
            value={assignee}
            onChange={(event) => setAssignee(event.target.value)}
          />
        </label>
        <datalist id="explanation-writers">
          {users.map((user) => (
            <option key={user.id} value={user.id} />
          ))}
        </datalist>
        <label>
          <span>{t('assignWriterNoteLabel')}</span>
          <textarea
            required
            rows={2}
            maxLength={1000}
            placeholder={t('assignWriterNotePlaceholder')}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </label>
        <Button type="submit" size="sm" disabled={busy || !note.trim() || !assignee.trim()} className="justify-self-start">
          {t('assignWriterBtn')}
        </Button>
        {notice && <p role="status" className="text-xs text-blue-600">{localize(notice)}</p>}
      </form>
    </details>
  );
}
