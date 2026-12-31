import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Calendar, FileCheck2, ImagePlus, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { AdminDialog, type AdminDialogState } from './AdminDialog';
import {
  api,
  customCompetitionPoster,
  message,
  type CustomCompetitionDateMode,
  type CustomCompetitionPhase,
  type CustomCompetitionRow,
  type CustomCompetitionStatus,
} from './api';
import { Button } from './components/ui/button';
import { useI18n } from './i18n';
import { compressPosterFile, formatBytes, type CompressedPosterResult } from './imageCompression';

const basePath = '/admin/custom-competitions';
const localDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Yangon',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const today = () => localDay.format(new Date());

type Draft = {
  title: string;
  description: string;
  dateMode: CustomCompetitionDateMode;
  startDate: string;
  endDate: string;
  status: CustomCompetitionStatus;
};

const emptyDraft = (): Draft => {
  const day = today();
  return {
    title: '',
    description: '',
    dateMode: 'SINGLE_DAY',
    startDate: day,
    endDate: day,
    status: 'PUBLISHED',
  };
};

export function formatCompetitionDates(startDate: string, endDate: string, dateMode: CustomCompetitionDateMode): string {
  return dateMode === 'SINGLE_DAY' || startDate === endDate ? startDate : `${startDate} – ${endDate}`;
}

export function CustomCompetitionsAdmin({
  superadmin,
  onInspectSubmissions,
  onDirtyChange,
}: {
  superadmin: boolean;
  onInspectSubmissions: (competitionId: string) => void;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const { lang, localize } = useI18n();
  const tr = (en: string, my: string) => (lang === 'en' ? en : my);

  const [rows, setRows] = useState<CustomCompetitionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<CustomCompetitionRow | null>(null);
  const [draft, setDraft] = useState<Draft>(() => emptyDraft());
  const [initialDraft, setInitialDraft] = useState<Draft>(() => emptyDraft());
  const [compressedPoster, setCompressedPoster] = useState<CompressedPosterResult | null>(null);
  const [storedPosterBlob, setStoredPosterBlob] = useState<Blob | null>(null);
  const [posterPreviewUrl, setPosterPreviewUrl] = useState<string | null>(null);
  const [removePoster, setRemovePoster] = useState(false);
  const [compressing, setCompressing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [dialog, setDialog] = useState<AdminDialogState | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const dirty = Boolean(
    JSON.stringify(draft) !== JSON.stringify(initialDraft) || compressedPoster !== null || removePoster,
  );

  useEffect(() => {
    onDirtyChange?.(dirty);
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
      onDirtyChange?.(false);
    };
  }, [dirty, onDirtyChange]);

  useEffect(() => {
    if (!superadmin) {
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    api<{ items: CustomCompetitionRow[] }>(basePath, { signal: controller.signal })
      .then((res) => {
        if (controller.signal.aborted) return;
        setRows(res.items);
        setSelected((current) => {
          if (!current) return null;
          return res.items.find((row) => row.id === current.id) ?? null;
        });
      })
      .catch((failure) => {
        if (!controller.signal.aborted) setError(message(failure));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [superadmin, revision]);

  useEffect(() => {
    setStoredPosterBlob(null);
    if (!selected?.hasPoster || !superadmin) return;
    const controller = new AbortController();
    customCompetitionPoster(selected.id, controller.signal)
      .then((blob) => {
        if (!controller.signal.aborted) setStoredPosterBlob(blob);
      })
      .catch(() => {
        if (!controller.signal.aborted) setStoredPosterBlob(null);
      });
    return () => controller.abort();
  }, [selected?.id, selected?.hasPoster, selected?.version, superadmin]);

  useEffect(() => {
    const source = compressedPoster?.file ?? (!removePoster ? storedPosterBlob : null);
    if (!source) {
      setPosterPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(source);
    setPosterPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [compressedPoster, storedPosterBlob, removePoster]);

  if (!superadmin) {
    return (
      <section className="editor stack">
        <h2>{tr('Custom Competitions', 'စိတ်ကြိုက် ပြိုင်ပွဲများ')}</h2>
        <p className="notice text-sm">
          {tr(
            'Only Superadmin accounts can create, edit, or delete custom competitions.',
            'စိတ်ကြိုက် ပြိုင်ပွဲများကို Superadmin အကောင့်သာ ဖန်တီး၊ ပြင်ဆင် သို့မဟုတ် ဖျက်နိုင်ပါသည်။',
          )}
        </p>
      </section>
    );
  }

  function startCreate() {
    if (dirty && !window.confirm(tr('Discard unsaved changes?', 'မသိမ်းရသေးသော ပြောင်းလဲမှုများကို ပယ်ဖျက်မလား။'))) return;
    const next = emptyDraft();
    setSelected(null);
    setDraft(next);
    setInitialDraft(next);
    setCompressedPoster(null);
    setStoredPosterBlob(null);
    setRemovePoster(false);
    setError('');
    setNotice('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  function selectRow(row: CustomCompetitionRow) {
    if (dirty && row.id !== selected?.id && !window.confirm(tr('Discard unsaved changes?', 'မသိမ်းရသေးသော ပြောင်းလဲမှုများကို ပယ်ဖျက်မလား။'))) {
      return;
    }
    const next: Draft = {
      title: row.title,
      description: row.description,
      dateMode: row.dateMode,
      startDate: row.startDate,
      endDate: row.endDate,
      status: row.status,
    };
    setSelected(row);
    setDraft(next);
    setInitialDraft(next);
    setCompressedPoster(null);
    setRemovePoster(false);
    setError('');
    setNotice('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  async function handlePosterChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setError('');
    setCompressing(true);
    try {
      const result = await compressPosterFile(file);
      setCompressedPoster(result);
      setRemovePoster(false);
    } catch (failure) {
      setCompressedPoster(null);
      setError(failure instanceof Error ? failure.message : tr('Could not process image.', 'ပုံကို ပြင်ဆင်၍ မရပါ။'));
      if (fileInputRef.current) fileInputRef.current.value = '';
    } finally {
      setCompressing(false);
    }
  }

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    if (busy || compressing) return;
    const title = draft.title.trim();
    if (!title) {
      setError(tr('Enter a competition title.', 'ပြိုင်ပွဲ အမည် ရိုက်ထည့်ပါ။'));
      return;
    }
    if (draft.dateMode === 'DATE_RANGE' && draft.endDate < draft.startDate) {
      setError(tr('End date cannot be earlier than start date.', 'ပြီးဆုံးရက်သည် စတင်ရက်ထက် စော၍ မရပါ။'));
      return;
    }

    setBusy(true);
    setError('');
    setNotice('');
    try {
      const fields = {
        title,
        description: draft.description.trim(),
        dateMode: draft.dateMode,
        startDate: draft.startDate,
        endDate: draft.dateMode === 'SINGLE_DAY' ? draft.startDate : draft.endDate,
        status: draft.status,
        ...(selected && { version: selected.version }),
        ...(selected && removePoster && { removePoster: true }),
      };

      let body: unknown = fields;
      if (compressedPoster) {
        const formData = new FormData();
        formData.set('details', JSON.stringify(fields));
        formData.set('poster', compressedPoster.file, compressedPoster.file.name);
        body = formData;
      }

      const saved = await api<CustomCompetitionRow>(selected ? `${basePath}/${selected.id}` : basePath, {
        method: selected ? 'PATCH' : 'POST',
        body,
      });
      const savedDraft: Draft = {
        title: saved.title,
        description: saved.description,
        dateMode: saved.dateMode,
        startDate: saved.startDate,
        endDate: saved.endDate,
        status: saved.status,
      };
      setSelected(saved);
      setDraft(savedDraft);
      setInitialDraft(savedDraft);
      setCompressedPoster(null);
      setRemovePoster(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setNotice(tr('Competition saved.', 'ပြိုင်ပွဲကို သိမ်းဆည်းပြီးပါပြီ။'));
      setRevision((value) => value + 1);
    } catch (failure) {
      setError(message(failure));
    } finally {
      setBusy(false);
    }
  }

  function confirmDelete() {
    if (!selected) return;
    const target = selected;
    const extra =
      target.submissionCount > 0
        ? tr(
            ` This will also permanently delete ${target.submissionCount} submitted answer sheet(s).`,
            ` တင်သွင်းထားသော အဖြေလွှာ ${target.submissionCount} ခုကိုလည်း အပြီးတိုင် ဖျက်ပါမည်။`,
          )
        : '';
    setDialog({
      title: tr('Delete custom competition', 'စိတ်ကြိုက် ပြိုင်ပွဲ ဖျက်ရန်'),
      description:
        tr('Are you sure you want to delete this competition?', 'ဤပြိုင်ပွဲကို ဖျက်မည်မှာ သေချာပါသလား။') + extra,
      summary: target.title,
      confirmLabel: tr('Delete competition', 'ပြိုင်ပွဲ ဖျက်မည်'),
      tone: 'destructive',
      onConfirm: () => {
        void (async () => {
          setBusy(true);
          setError('');
          setNotice('');
          try {
            await api(`${basePath}/${target.id}`, { method: 'DELETE' });
            const next = emptyDraft();
            setSelected(null);
            setDraft(next);
            setInitialDraft(next);
            setCompressedPoster(null);
            setStoredPosterBlob(null);
            setRemovePoster(false);
            setNotice(tr('Competition deleted.', 'ပြိုင်ပွဲကို ဖျက်ပြီးပါပြီ။'));
            setRevision((value) => value + 1);
          } catch (failure) {
            setError(message(failure));
          } finally {
            setBusy(false);
          }
        })();
      },
    });
  }

  const phaseLabel = (phase: CustomCompetitionPhase) =>
    ({
      UPCOMING: tr('Upcoming', 'လာမည့်'),
      ACTIVE: tr('Active', 'ဖွင့်ထား'),
      ENDED: tr('Ended', 'ပြီးဆုံး'),
    })[phase];

  const statusLabel = (status: CustomCompetitionStatus) =>
    ({
      DRAFT: tr('Draft', 'မူကြမ်း'),
      PUBLISHED: tr('Published', 'ထုတ်ဝေပြီး'),
      ARCHIVED: tr('Archived', 'သိမ်းဆည်းပြီး'),
    })[status];

  const phaseTone = (phase: CustomCompetitionPhase) =>
    phase === 'ACTIVE' ? 'is-active' : phase === 'UPCOMING' ? 'is-upcoming' : 'is-ended';

  return (
    <section className="editor stack" aria-labelledby="custom-competitions-heading">
      <div className="section-head">
        <div>
          <h2 id="custom-competitions-heading">{tr('Custom Competitions', 'စိတ်ကြိုက် ပြိုင်ပွဲများ')}</h2>
          <p className="muted text-sm">
            {tr(
              'Create essay, letter, drawing, or any custom event with a single day or date range and optional poster. Learners see upcoming events in Ranked competitions and can submit text or photo answer sheets during the active dates.',
              'စာစီစာကုံး၊ letter essay၊ ပုံဆွဲ စသည့် မိမိစိတ်ကြိုက် ပြိုင်ပွဲများကို တစ်ရက်ထဲ သို့မဟုတ် ရက်အပိုင်းအခြားနှင့် ပိုစတာပုံ (optional) ထည့်၍ ဖန်တီးနိုင်ပါသည်။ သင်ယူသူများသည် Ranked competitions ထဲတွင် ကြိုတင်မြင်တွေ့နိုင်ပြီး သတ်မှတ်ရက်ရောက်လျှင် စာ သို့မဟုတ် ဓာတ်ပုံဖြင့် အဖြေလွှာတင်နိုင်ပါသည်။',
            )}
          </p>
        </div>
        <div className="actions">
          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => setRevision((v) => v + 1)}>
            <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
            {tr('Refresh', 'ပြန်ဖွင့်ရန်')}
          </Button>
          <Button type="button" size="sm" disabled={busy} onClick={startCreate}>
            <Plus className="w-3.5 h-3.5 mr-1.5" />
            {tr('New competition', 'ပြိုင်ပွဲအသစ်')}
          </Button>
        </div>
      </div>

      {error && <p className="error" role="alert">{localize(error)}</p>}
      {notice && <p className="notice" role="status">{localize(notice)}</p>}

      <div className="custom-comp-layout">
        <div className="stack">
          <h3>{tr('All competitions', 'ပြိုင်ပွဲ စာရင်း')} ({rows.length})</h3>
          {loading ? (
            <p className="muted text-sm" role="status">{tr('Loading competitions…', 'ပြိုင်ပွဲများ ဖွင့်နေသည်…')}</p>
          ) : rows.length === 0 ? (
            <div className="inline-box">
              <p className="muted text-sm">
                {tr(
                  'No custom competitions yet. Create your first event using the form.',
                  'စိတ်ကြိုက် ပြိုင်ပွဲ မရှိသေးပါ။ ဘေးဘက်ဖောင်မှ အသစ်တစ်ခု ဖန်တီးပါ။',
                )}
              </p>
            </div>
          ) : (
            <ul className="question-list">
              {rows.map((row) => (
                <li key={row.id} className="custom-comp-list-item">
                  <button
                    type="button"
                    className="question-row"
                    aria-current={selected?.id === row.id ? 'true' : undefined}
                    onClick={() => selectRow(row)}
                  >
                    <div className="custom-comp-row-head">
                      <strong>{row.title}</strong>
                      <span className={`cc-badge ${row.status === 'PUBLISHED' ? phaseTone(row.phase) : 'is-ended'}`}>
                        {row.status === 'PUBLISHED' ? phaseLabel(row.phase) : statusLabel(row.status)}
                      </span>
                    </div>
                    <span className="muted text-xs flex items-center gap-1.5 flex-wrap">
                      <Calendar className="w-3.5 h-3.5 shrink-0" />
                      <span>{formatCompetitionDates(row.startDate, row.endDate, row.dateMode)}</span>
                      {row.hasPoster && (
                        <>
                          <span>·</span>
                          <span>{tr('Poster', 'ပိုစတာပါ')}</span>
                        </>
                      )}
                      <span>·</span>
                      <span>
                        {tr(
                          `${row.submissionCount} sheet${row.submissionCount === 1 ? '' : 's'}`,
                          `အဖြေလွှာ ${row.submissionCount} ခု`,
                        )}
                      </span>
                      {row.pendingReviewCount > 0 && (
                        <span className="cc-pending-text">
                          ({tr(`${row.pendingReviewCount} pending`, `စစ်ရန် ${row.pendingReviewCount}`)})
                        </span>
                      )}
                    </span>
                  </button>
                  <div className="custom-comp-row-actions">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => onInspectSubmissions(row.id)}
                    >
                      <FileCheck2 className="w-3.5 h-3.5 mr-1.5" />
                      {tr('Inspect answer sheets', 'အဖြေလွှာများ ကြည့်ရန်')}
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <form className="inline-box stack" onSubmit={(event) => void handleSave(event)}>
          <div className="section-head">
            <h3>
              {selected
                ? tr('Edit competition', 'ပြိုင်ပွဲ ပြင်ဆင်ရန်')
                : tr('Create custom competition', 'စိတ်ကြိုက် ပြိုင်ပွဲအသစ် ဖန်တီးရန်')}
            </h3>
            {selected && (
              <span className="muted text-xs">v{selected.version}</span>
            )}
          </div>

          <fieldset className="stack" disabled={busy}>
            <label>
              {tr('Competition name', 'ပြိုင်ပွဲ နာမည်')}
              <input
                required
                maxLength={140}
                value={draft.title}
                placeholder={tr('e.g. Essay Competition, Letter Writing', 'ဉပမာ စာစီစာကုံးပြိုင်ပွဲ, letter essay ပြိုင်ပွဲ')}
                onChange={(e) => setDraft((prev) => ({ ...prev, title: e.target.value }))}
              />
            </label>

            <label>
              {tr('Description / instructions (optional)', 'ပြိုင်ပွဲ အကြောင်းအရာနှင့် ညွှန်ကြားချက် (optional)')}
              <textarea
                rows={4}
                maxLength={4000}
                value={draft.description}
                placeholder={tr(
                  'Explain the topic, rules, word limit, or how learners should submit their essay/drawing.',
                  'ပြိုင်ပွဲခေါင်းစဉ်၊ စည်းကမ်းချက်များ၊ စာလုံးရေ ကန့်သတ်ချက် စသည်တို့ကို ရေးထည့်နိုင်ပါသည်။',
                )}
                onChange={(e) => setDraft((prev) => ({ ...prev, description: e.target.value }))}
              />
            </label>

            <div className="field-grid">
              <label>
                {tr('Date type', 'ရက်စွဲ ပုံစံ')}
                <select
                  value={draft.dateMode}
                  onChange={(e) => {
                    const mode = e.target.value as CustomCompetitionDateMode;
                    setDraft((prev) => ({
                      ...prev,
                      dateMode: mode,
                      endDate: mode === 'SINGLE_DAY' ? prev.startDate : prev.endDate < prev.startDate ? prev.startDate : prev.endDate,
                    }));
                  }}
                >
                  <option value="SINGLE_DAY">{tr('Single day', 'တစ်ရက်ထဲ')}</option>
                  <option value="DATE_RANGE">{tr('Date range (from – to)', 'ရက်အပိုင်းအခြား (မှ – အထိ)')}</option>
                </select>
              </label>

              <label>
                {tr('Visibility status', 'ဖော်ပြမှု အခြေအနေ')}
                <select
                  value={draft.status}
                  onChange={(e) => setDraft((prev) => ({ ...prev, status: e.target.value as CustomCompetitionStatus }))}
                >
                  <option value="PUBLISHED">{tr('Published (visible in app)', 'ထုတ်ဝေပြီး (App တွင်မြင်ရ)')}</option>
                  <option value="DRAFT">{tr('Draft (hidden)', 'မူကြမ်း (ဖျောက်ထား)')}</option>
                  <option value="ARCHIVED">{tr('Archived', 'သိမ်းဆည်းပြီး')}</option>
                </select>
              </label>

              <label>
                {draft.dateMode === 'SINGLE_DAY'
                  ? tr('Competition date (Myanmar)', 'ပြိုင်ပွဲ ကျင်းပမည့်ရက် (မြန်မာ)')
                  : tr('Start date (Myanmar)', 'စတင်ရက် (မြန်မာ)')}
                <input
                  type="date"
                  required
                  value={draft.startDate}
                  onChange={(e) => {
                    const startDate = e.target.value;
                    setDraft((prev) => ({
                      ...prev,
                      startDate,
                      endDate: prev.dateMode === 'SINGLE_DAY' || prev.endDate < startDate ? startDate : prev.endDate,
                    }));
                  }}
                />
              </label>

              {draft.dateMode === 'DATE_RANGE' && (
                <label>
                  {tr('End date (Myanmar, inclusive)', 'ပြီးဆုံးရက် (မြန်မာ, ထိုရက်ပါဝင်)')}
                  <input
                    type="date"
                    required
                    min={draft.startDate}
                    value={draft.endDate}
                    onChange={(e) => setDraft((prev) => ({ ...prev, endDate: e.target.value }))}
                  />
                </label>
              )}
            </div>

            <div className="stack">
              <label>
                <span className="flex items-center gap-1.5">
                  <ImagePlus className="w-4 h-4" />
                  {tr('Exam poster image (optional)', 'ပြိုင်ပွဲ ပိုစတာပုံ (optional)')}
                </span>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  disabled={compressing || busy}
                  onChange={(e) => void handlePosterChange(e)}
                />
              </label>
              <small className="muted text-xs">
                {tr(
                  'PNG, JPEG, or WebP up to 10 MB. Automatically compressed to WebP (max 1280px, ~320 KB) before upload.',
                  'PNG၊ JPEG သို့မဟုတ် WebP (10 MB အထိ)။ တင်မသွင်းမီ WebP ပုံစံသို့ အလိုအလျောက် ချုံ့ပေးပါမည်။',
                )}
              </small>
              {compressing && (
                <p className="muted text-xs" role="status">
                  {tr('Compressing poster image…', 'ပိုစတာပုံကို ချုံ့နေသည်…')}
                </p>
              )}
              {compressedPoster && (
                <p className="notice text-xs" role="status">
                  {tr(
                    `Compressed: ${formatBytes(compressedPoster.originalBytes)} → ${formatBytes(compressedPoster.compressedBytes)} (${compressedPoster.width}×${compressedPoster.height})`,
                    `ချုံ့ပြီး: ${formatBytes(compressedPoster.originalBytes)} → ${formatBytes(compressedPoster.compressedBytes)} (${compressedPoster.width}×${compressedPoster.height})`,
                  )}
                </p>
              )}
              {(compressedPoster || selected?.hasPoster) && (
                <div className="actions">
                  {removePoster ? (
                    <Button type="button" variant="outline" size="sm" onClick={() => setRemovePoster(false)}>
                      {tr('Keep saved poster', 'သိမ်းထားသော ပုံပြန်သုံးမည်')}
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setCompressedPoster(null);
                        setRemovePoster(Boolean(selected?.hasPoster));
                        if (fileInputRef.current) fileInputRef.current.value = '';
                      }}
                    >
                      {tr('Remove poster', 'ပိုစတာပုံ ဖယ်မည်')}
                    </Button>
                  )}
                </div>
              )}
            </div>

            <div className="package-preview">
              <strong className="text-xs muted">{tr('Learner card preview', 'App တွင် မြင်ရမည့် ပုံစံ')}</strong>
              <div className="package-preview-card mt-2">
                {posterPreviewUrl && <img src={posterPreviewUrl} alt={draft.title || 'Poster preview'} />}
                <div>
                  <strong>{draft.title || tr('Competition name', 'ပြိုင်ပွဲ နာမည်')}</strong>
                  <small className="muted">
                    {formatCompetitionDates(
                      draft.startDate,
                      draft.dateMode === 'SINGLE_DAY' ? draft.startDate : draft.endDate,
                      draft.dateMode,
                    )}
                  </small>
                  {draft.description && <p className="text-sm">{draft.description}</p>}
                </div>
              </div>
            </div>

            <div className="actions">
              <Button type="submit" disabled={busy || compressing}>
                {busy
                  ? tr('Saving…', 'သိမ်းနေသည်…')
                  : selected
                    ? tr('Save changes', 'ပြောင်းလဲမှု သိမ်းရန်')
                    : tr('Create competition', 'ပြိုင်ပွဲ ဖန်တီးရန်')}
              </Button>
              {selected && (
                <Button type="button" variant="outline" disabled={busy} onClick={() => onInspectSubmissions(selected.id)}>
                  <FileCheck2 className="w-3.5 h-3.5 mr-1.5" />
                  {tr('Answer sheets', 'အဖြေလွှာများ')} ({selected.submissionCount})
                </Button>
              )}
              {selected && (
                <Button type="button" variant="outline" disabled={busy} onClick={confirmDelete}>
                  <Trash2 className="w-3.5 h-3.5 mr-1.5" />
                  {tr('Delete', 'ဖျက်ရန်')}
                </Button>
              )}
            </div>
          </fieldset>
        </form>
      </div>

      <AdminDialog state={dialog} onClose={() => setDialog(null)} />
    </section>
  );
}
