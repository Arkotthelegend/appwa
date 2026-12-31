import { useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  GraduationCap,
  Image as ImageIcon,
  Phone,
  RefreshCw,
  RotateCw,
  Search,
  Trophy,
  User,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { AdminDialog, type AdminDialogState } from './AdminDialog';
import {
  api,
  customSubmissionImage,
  message,
  type CustomCompetitionRewardTier,
  type CustomCompetitionRow,
  type CustomCompetitionSubmissionImageMeta,
  type CustomCompetitionSubmissionRow,
  type CustomCompetitionSubmissionsResponse,
} from './api';
import { Button } from './components/ui/button';
import { useI18n } from './i18n';
import { formatBytes } from './imageCompression';

const basePath = '/admin/custom-competitions';
const pageSize = 25;

const rewardTiers: { value: CustomCompetitionRewardTier; en: string; my: string; badgeEn: string; badgeMy: string; cls: string; glyph: string }[] = [
  { value: 'FIRST', en: 'First Prize', my: 'ပထမဆု', badgeEn: '1st', badgeMy: 'ပထမဆု', cls: 'cc-tier-first', glyph: '🥇' },
  { value: 'SECOND', en: 'Second Prize', my: 'ဒုတိယဆု', badgeEn: '2nd', badgeMy: 'ဒုတိယဆု', cls: 'cc-tier-second', glyph: '🥈' },
  { value: 'THIRD', en: 'Third Prize', my: 'တတိယဆု', badgeEn: '3rd', badgeMy: 'တတိယဆု', cls: 'cc-tier-third', glyph: '🥉' },
  { value: 'SPECIAL', en: 'Special Award', my: 'အထူးဆု', badgeEn: 'Special', badgeMy: 'အထူးဆု', cls: 'cc-tier-special', glyph: '★' },
];

function rewardSuggestion(title: string, tier: CustomCompetitionRewardTier, lang: 'en' | 'my') {
  const meta = rewardTiers.find((t) => t.value === tier)!;
  return lang === 'en' ? `${title} — ${meta.en}` : `${title} ${meta.my}ရှင်`;
}

function SubmissionThumb({
  submissionId,
  image,
  onOpen,
  label,
}: {
  submissionId: string;
  image: CustomCompetitionSubmissionImageMeta;
  onOpen: (url: string) => void;
  label: string;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let objectUrl: string | null = null;
    setUrl(null);
    setFailed(false);
    customSubmissionImage(submissionId, image.id, controller.signal)
      .then((blob) => {
        if (controller.signal.aborted) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [submissionId, image.id]);

  return (
    <button
      type="button"
      className="cc-thumb-card"
      disabled={!url}
      onClick={() => url && onOpen(url)}
      aria-label={label}
    >
      {url ? (
        <img src={url} alt={label} loading="lazy" />
      ) : (
        <div className="cc-thumb-placeholder">{failed ? '!' : '…'}</div>
      )}
      <span className="cc-thumb-meta">
        <span>{label}</span>
        <span>{formatBytes(image.sizeBytes)}</span>
      </span>
    </button>
  );
}

export function CustomCompetitionSubmissionsAdmin({
  superadmin,
  initialCompetitionId,
  onCompetitionFilterChange,
}: {
  superadmin: boolean;
  initialCompetitionId?: string;
  onCompetitionFilterChange?: (competitionId?: string) => void;
}) {
  const { lang, localize } = useI18n();
  const tr = (en: string, my: string) => (lang === 'en' ? en : my);
  const dateTime = new Intl.DateTimeFormat(lang === 'my' ? 'my-MM' : 'en-US', {
    timeZone: 'Asia/Yangon',
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  const [competitions, setCompetitions] = useState<CustomCompetitionRow[]>([]);
  const [competitionId, setCompetitionId] = useState(initialCompetitionId ?? '');
  const [statusFilter, setStatusFilter] = useState<'' | 'SUBMITTED' | 'REVIEWED' | 'REWARDED'>('');
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [offset, setOffset] = useState(0);
  const [data, setData] = useState<CustomCompetitionSubmissionsResponse | null>(null);
  const [selected, setSelected] = useState<CustomCompetitionSubmissionRow | null>(null);
  const [reviewStatus, setReviewStatus] = useState<'SUBMITTED' | 'REVIEWED'>('REVIEWED');
  const [adminNote, setAdminNote] = useState('');
  const [rewardTier, setRewardTier] = useState<CustomCompetitionRewardTier>('FIRST');
  const [achievementLabel, setAchievementLabel] = useState('');
  const [rewardMessage, setRewardMessage] = useState('');
  const [labelAutoFilled, setLabelAutoFilled] = useState(false);
  const [dialog, setDialog] = useState<AdminDialogState | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Lightbox state for inspecting handwritten/drawn images closely.
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);

  useEffect(() => {
    setCompetitionId(initialCompetitionId ?? '');
    setOffset(0);
  }, [initialCompetitionId]);

  useEffect(() => {
    if (!superadmin) return;
    const controller = new AbortController();
    api<{ items: CustomCompetitionRow[] }>(basePath, { signal: controller.signal })
      .then((res) => {
        if (!controller.signal.aborted) setCompetitions(res.items);
      })
      .catch(() => {
        // Non-fatal; list error banner handles connectivity failures.
      });
    return () => controller.abort();
  }, [superadmin, revision]);

  useEffect(() => {
    if (!superadmin) {
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError('');
    const params = new URLSearchParams({ offset: String(offset), limit: String(pageSize) });
    if (competitionId) params.set('competitionId', competitionId);
    if (statusFilter === 'REWARDED') params.set('rewarded', 'true');
    else if (statusFilter) params.set('status', statusFilter);
    if (searchQuery) params.set('q', searchQuery);

    api<CustomCompetitionSubmissionsResponse>(`${basePath}/submissions?${params}`, { signal: controller.signal })
      .then((res) => {
        if (controller.signal.aborted) return;
        setData(res);
        setSelected((current) => {
          if (current) {
            const refreshed = res.items.find((item) => item.id === current.id);
            if (refreshed) return refreshed;
          }
          return res.items[0] ?? null;
        });
      })
      .catch((failure) => {
        if (!controller.signal.aborted) setError(message(failure));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [superadmin, competitionId, statusFilter, searchQuery, offset, revision]);

  useEffect(() => {
    if (!selected) return;
    setReviewStatus(selected.status);
    setAdminNote(selected.adminNote ?? '');
    if (selected.reward) {
      setRewardTier(selected.reward.tier);
      setAchievementLabel(selected.reward.achievementLabel);
      setRewardMessage(selected.reward.message ?? '');
      setLabelAutoFilled(false);
    } else {
      setRewardTier('FIRST');
      setAchievementLabel(rewardSuggestion(selected.competition.title, 'FIRST', lang));
      setRewardMessage('');
      setLabelAutoFilled(true);
    }
    setLightboxIndex(null);
    setLightboxUrl(null);
  }, [selected?.id, selected?.reward?.id]);

  useEffect(() => {
    if (lightboxIndex === null || !selected) return;
    const meta = selected.images[lightboxIndex];
    if (!meta) return;
    const controller = new AbortController();
    let objectUrl: string | null = null;
    setZoom(1);
    setRotation(0);
    setLightboxUrl(null);
    customSubmissionImage(selected.id, meta.id, controller.signal)
      .then((blob) => {
        if (controller.signal.aborted) return;
        objectUrl = URL.createObjectURL(blob);
        setLightboxUrl(objectUrl);
      })
      .catch(() => {
        if (!controller.signal.aborted) setLightboxUrl(null);
      });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [lightboxIndex, selected]);

  useEffect(() => {
    if (lightboxIndex === null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setLightboxIndex(null);
      if (event.key === 'ArrowRight' && selected && lightboxIndex < selected.images.length - 1) {
        setLightboxIndex(lightboxIndex + 1);
      }
      if (event.key === 'ArrowLeft' && lightboxIndex > 0) {
        setLightboxIndex(lightboxIndex - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxIndex, selected]);

  if (!superadmin) {
    return (
      <section className="editor stack">
        <h2>{tr('Answer Sheets', 'အဖြေလွှာများ')}</h2>
        <p className="notice text-sm">
          {tr(
            'Only Superadmin accounts can inspect submitted answer sheets.',
            'တင်သွင်းထားသော အဖြေလွှာများကို Superadmin အကောင့်သာ စစ်ဆေးကြည့်ရှုနိုင်ပါသည်။',
          )}
        </p>
      </section>
    );
  }

  function applySearch(event: FormEvent) {
    event.preventDefault();
    setOffset(0);
    setSearchQuery(searchInput.trim());
  }

  async function saveReview(event: FormEvent) {
    event.preventDefault();
    if (!selected || busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const updated = await api<CustomCompetitionSubmissionRow>(`${basePath}/submissions/${selected.id}/review`, {
        method: 'PATCH',
        body: {
          status: reviewStatus,
          adminNote: adminNote.trim() || null,
        },
      });
      setSelected(updated);
      setNotice(tr('Review saved.', 'စစ်ဆေးမှုကို သိမ်းဆည်းပြီးပါပြီ။'));
      setRevision((v) => v + 1);
    } catch (failure) {
      setError(message(failure));
    } finally {
      setBusy(false);
    }
  }

  function confirmGrantReward(event: FormEvent) {
    event.preventDefault();
    if (!selected || busy) return;
    const trimmedLabel = achievementLabel.trim();
    if (!trimmedLabel) {
      setError(tr('Enter an achievement label.', 'Achievement အမည် ထည့်သွင်းပါ။'));
      return;
    }
    const meta = rewardTiers.find((t) => t.value === rewardTier)!;
    const updating = Boolean(selected.reward);
    setDialog({
      title: updating ? tr('Update reward', 'ဆုအချက်အလက် ပြင်ဆင်ရန်') : tr('Grant reward', 'ဆုချီးမြှင့်ရန်'),
      description: updating
        ? tr(
            `Update ${selected.participantName}'s reward to "${trimmedLabel}"?`,
            `${selected.participantName} ၏ ဆုကို "${trimmedLabel}" အဖြစ် ပြင်ဆင်မည်လား။`,
          )
        : tr(
            `Award ${meta.en} to ${selected.participantName}? They will see a one-time celebration popup next time they open the app, and "${trimmedLabel}" will appear in their Profile Achievements.`,
            `${selected.participantName} အား ${meta.my} ချီးမြှင့်မည်လား။ App ထဲ ဝင်သည့်အခါ ဂုဏ်ပြု pop-up တစ်ကြိမ် ပေါ်လာပြီး Profile Achievements တွင် "${trimmedLabel}" ဟု ပြသနေပါမည်။`,
          ),
      summary: `${meta.glyph} ${tr(meta.en, meta.my)} · ${trimmedLabel}`,
      confirmLabel: updating ? tr('Save reward', 'ဆုပြင်ဆင်မည်') : tr('Grant reward', 'ဆုချီးမြှင့်မည်'),
      onConfirm: () => {
        void (async () => {
          setBusy(true);
          setError('');
          setNotice('');
          try {
            const updated = await api<CustomCompetitionSubmissionRow>(`${basePath}/submissions/${selected.id}/reward`, {
              method: 'PUT',
              body: {
                tier: rewardTier,
                achievementLabel: trimmedLabel,
                message: rewardMessage.trim() || null,
              },
            });
            setSelected(updated);
            setNotice(
              updating
                ? tr('Reward updated.', 'ဆုအချက်အလက် ပြင်ဆင်ပြီးပါပြီ။')
                : tr('Reward granted! The learner will receive a celebration popup.', 'ဆုချီးမြှင့်ပြီးပါပြီ။ သင်ယူသူ App ဖွင့်ချိန်တွင် ဂုဏ်ပြု pop-up ပေါ်လာပါမည်။'),
            );
            setRevision((v) => v + 1);
          } catch (failure) {
            setError(message(failure));
          } finally {
            setBusy(false);
          }
        })();
      },
    });
  }

  function confirmRevokeReward() {
    if (!selected?.reward || busy) return;
    setDialog({
      title: tr('Revoke reward', 'ဆုပယ်ဖျက်ရန်'),
      description: tr(
        `Remove "${selected.reward.achievementLabel}" from ${selected.participantName}'s profile achievements?`,
        `${selected.participantName} ၏ Profile Achievements မှ "${selected.reward.achievementLabel}" ဆုကို ဖယ်ရှားမည်လား။`,
      ),
      summary: selected.reward.achievementLabel,
      confirmLabel: tr('Revoke reward', 'ဆုပယ်ဖျက်မည်'),
      tone: 'destructive',
      onConfirm: () => {
        void (async () => {
          setBusy(true);
          setError('');
          setNotice('');
          try {
            const updated = await api<CustomCompetitionSubmissionRow>(`${basePath}/submissions/${selected.id}/reward`, {
              method: 'DELETE',
            });
            setSelected(updated);
            setNotice(tr('Reward revoked.', 'ဆုကို ပယ်ဖျက်ပြီးပါပြီ။'));
            setRevision((v) => v + 1);
          } catch (failure) {
            setError(message(failure));
          } finally {
            setBusy(false);
          }
        })();
      },
    });
  }

  const wordCount = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;

  return (
    <section className="editor stack" aria-labelledby="custom-submissions-heading">
      <div className="section-head">
        <div>
          <h2 id="custom-submissions-heading">{tr('Answer Sheets Review', 'အဖြေလွှာများ စစ်ဆေးကြည့်ရှုရန်')}</h2>
          <p className="muted text-sm">
            {tr(
              'Inspect typed essays and uploaded handwritten/drawn answer sheet photos submitted by learners.',
              'သင်ယူသူများ တင်သွင်းလာသော စာစီစာကုံး စာသားနှင့် လက်ရေး/ပုံဆွဲ အဖြေလွှာဓာတ်ပုံများကို စစ်ဆေးကြည့်ရှုနိုင်ပါသည်။',
            )}
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={() => setRevision((v) => v + 1)}>
          <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
          {tr('Refresh', 'ပြန်ဖွင့်ရန်')}
        </Button>
      </div>

      {data && (
        <div className="cc-stats-row">
          <div className="cc-stat-pill">
            <span className="muted text-xs">{tr('Total sheets', 'စုစုပေါင်း')}</span>
            <strong>{data.counts.total}</strong>
          </div>
          <div className="cc-stat-pill is-warning">
            <span className="muted text-xs">{tr('Pending review', 'စစ်ဆေးရန်')}</span>
            <strong>{data.counts.submitted}</strong>
          </div>
          <div className="cc-stat-pill is-success">
            <span className="muted text-xs">{tr('Reviewed', 'စစ်ဆေးပြီး')}</span>
            <strong>{data.counts.reviewed}</strong>
          </div>
          <div className="cc-stat-pill is-gold">
            <span className="muted text-xs">{tr('Rewarded', 'ဆုချီးမြှင့်ပြီး')}</span>
            <strong>{data.counts.rewarded}</strong>
          </div>
        </div>
      )}

      <div className="cc-filter-bar">
        <label>
          <span className="text-xs muted">{tr('Competition', 'ပြိုင်ပွဲ')}</span>
          <select
            value={competitionId}
            onChange={(e) => {
              const nextId = e.target.value;
              setCompetitionId(nextId);
              setOffset(0);
              onCompetitionFilterChange?.(nextId || undefined);
            }}
          >
            <option value="">{tr('All competitions', 'ပြိုင်ပွဲ အားလုံး')}</option>
            {competitions.map((item) => (
              <option key={item.id} value={item.id}>
                {item.title} ({item.submissionCount})
              </option>
            ))}
          </select>
        </label>

        <label>
          <span className="text-xs muted">{tr('Review status', 'အခြေအနေ')}</span>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as '' | 'SUBMITTED' | 'REVIEWED' | 'REWARDED');
              setOffset(0);
            }}
          >
            <option value="">{tr('All', 'အားလုံး')}</option>
            <option value="SUBMITTED">{tr('Submitted (Pending)', 'တင်သွင်းပြီး (စစ်ရန်)')}</option>
            <option value="REVIEWED">{tr('Reviewed', 'စစ်ဆေးပြီး')}</option>
            <option value="REWARDED">{tr('Rewarded winners', 'ဆုရရှိသူများသာ')}</option>
          </select>
        </label>

        <form className="cc-search-form" onSubmit={applySearch}>
          <label>
            <span className="text-xs muted">{tr('Search participant', 'ဖြေဆိုသူ ရှာရန်')}</span>
            <div className="flex gap-2">
              <input
                type="search"
                maxLength={120}
                value={searchInput}
                placeholder={tr('Name, grade, phone, email…', 'အမည်၊ Grade၊ ဖုန်း…')}
                onChange={(e) => setSearchInput(e.target.value)}
              />
              <Button type="submit" variant="outline" size="sm">
                <Search className="w-4 h-4" />
              </Button>
            </div>
          </label>
        </form>
      </div>

      {error && <p className="error" role="alert">{localize(error)}</p>}
      {notice && <p className="notice" role="status">{localize(notice)}</p>}

      {loading && !data ? (
        <p className="muted text-sm" role="status">{tr('Loading answer sheets…', 'အဖြေလွှာများ ဖွင့်နေသည်…')}</p>
      ) : data && data.items.length === 0 ? (
        <div className="inline-box">
          <p className="muted text-sm">
            {tr('No answer sheets match the selected filters.', 'ရွေးချယ်ထားသော စစ်ထုတ်မှုနှင့် ကိုက်ညီသော အဖြေလွှာ မရှိပါ။')}
          </p>
        </div>
      ) : (
        <div className="cc-submissions-split">
          <div className="stack">
            <ul className="question-list">
              {data?.items.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    className="question-row"
                    aria-current={selected?.id === item.id ? 'true' : undefined}
                    onClick={() => {
                      setSelected(item);
                      setNotice('');
                    }}
                  >
                    <div className="custom-comp-row-head">
                      <strong>{item.participantName}</strong>
                      <div className="flex items-center gap-1.5 flex-wrap justify-end">
                        {item.reward && (() => {
                          const meta = rewardTiers.find((t) => t.value === item.reward!.tier)!;
                          return (
                            <span className={`cc-badge ${meta.cls}`}>
                              {meta.glyph} {tr(meta.badgeEn, meta.badgeMy)}
                            </span>
                          );
                        })()}
                        <span className={`cc-badge ${item.status === 'REVIEWED' ? 'is-active' : 'is-upcoming'}`}>
                          {item.status === 'REVIEWED' ? tr('Reviewed', 'စစ်ပြီး') : tr('Pending', 'စစ်ရန်')}
                        </span>
                      </div>
                    </div>
                    {item.reward && (
                      <span className="cc-reward-list-label text-xs">{item.reward.achievementLabel}</span>
                    )}
                    <span className="muted text-xs">
                      {item.currentGrade} · {item.phoneNumber}
                    </span>
                    <span className="muted text-xs flex items-center gap-2 flex-wrap">
                      <span>{item.competition.title}</span>
                      {item.answerText && (
                        <span className="inline-flex items-center gap-1">
                          <FileText className="w-3 h-3" /> {tr('Text', 'စာ')}
                        </span>
                      )}
                      {item.images.length > 0 && (
                        <span className="inline-flex items-center gap-1">
                          <ImageIcon className="w-3 h-3" /> {item.images.length}
                        </span>
                      )}
                    </span>
                    <span className="muted text-xs">{dateTime.format(new Date(item.submittedAt))}</span>
                  </button>
                </li>
              ))}
            </ul>
            {data && (offset > 0 || data.next !== null) && (
              <div className="actions">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={offset === 0}
                  onClick={() => setOffset(Math.max(0, offset - pageSize))}
                >
                  {tr('Previous', 'ယခင်')}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={data.next === null}
                  onClick={() => data.next !== null && setOffset(data.next)}
                >
                  {tr('Next', 'နောက်')}
                </Button>
              </div>
            )}
          </div>

          {selected && (
            <article className="inline-box stack cc-inspector">
              <div className="section-head">
                <div>
                  <h3>{selected.participantName}</h3>
                  <p className="muted text-xs">{selected.competition.title}</p>
                </div>
                <span className={`cc-badge ${selected.status === 'REVIEWED' ? 'is-active' : 'is-upcoming'}`}>
                  {selected.status === 'REVIEWED' ? tr('Reviewed', 'စစ်ဆေးပြီး') : tr('Submitted', 'တင်သွင်းပြီး')}
                </span>
              </div>

              <div className="cc-meta-grid">
                <div className="cc-meta-card">
                  <span className="muted text-xs flex items-center gap-1">
                    <User className="w-3.5 h-3.5" /> {tr('Participant name', 'ဖြေဆိုသူ အမည်')}
                  </span>
                  <strong>{selected.participantName}</strong>
                </div>
                <div className="cc-meta-card">
                  <span className="muted text-xs flex items-center gap-1">
                    <GraduationCap className="w-3.5 h-3.5" /> {tr('Current Grade', 'လက်ရှိ Grade')}
                  </span>
                  <strong>{selected.currentGrade}</strong>
                </div>
                <div className="cc-meta-card">
                  <span className="muted text-xs flex items-center gap-1">
                    <Phone className="w-3.5 h-3.5" /> {tr('Phone number', 'ဖုန်းနံပါတ်')}
                  </span>
                  <strong>{selected.phoneNumber}</strong>
                </div>
                <div className="cc-meta-card">
                  <span className="muted text-xs flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" /> {tr('Submitted', 'တင်သွင်းချိန်')}
                  </span>
                  <strong>{dateTime.format(new Date(selected.submittedAt))}</strong>
                </div>
              </div>

              <p className="muted text-xs">
                {tr('App account:', 'အကောင့်:')} {selected.user.displayName ?? '—'} {selected.user.email ? `(${selected.user.email})` : ''}
              </p>

              {selected.answerText && (
                <div className="cc-answer-text-box">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <strong className="text-sm flex items-center gap-1.5">
                      <FileText className="w-4 h-4" />
                      {tr('Typed Answer', 'ရိုက်ထည့်ထားသော အဖြေ')}
                    </strong>
                    <span className="muted text-xs">
                      {tr(
                        `${wordCount(selected.answerText)} words · ${selected.answerText.length} chars`,
                        `${selected.answerText.length} လုံး`,
                      )}
                    </span>
                  </div>
                  <div className="cc-answer-text-body">{selected.answerText}</div>
                </div>
              )}

              {selected.images.length > 0 && (
                <div className="stack">
                  <strong className="text-sm flex items-center gap-1.5">
                    <ImageIcon className="w-4 h-4" />
                    {tr(
                      `Uploaded Answer Photos (${selected.images.length})`,
                      `တင်ထားသော အဖြေလွှာ ဓာတ်ပုံများ (${selected.images.length})`,
                    )}
                  </strong>
                  <div className="cc-thumb-grid">
                    {selected.images.map((img, idx) => (
                      <SubmissionThumb
                        key={img.id}
                        submissionId={selected.id}
                        image={img}
                        label={tr(`Page ${idx + 1}`, `စာမျက်နှာ ${idx + 1}`)}
                        onOpen={() => setLightboxIndex(idx)}
                      />
                    ))}
                  </div>
                </div>
              )}

              <form className="cc-review-box stack" onSubmit={(e) => void saveReview(e)}>
                <strong className="text-sm flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  {tr('Inspection status & note', 'စစ်ဆေးမှု အခြေအနေနှင့် မှတ်ချက်')}
                </strong>
                <div className="field-grid">
                  <label>
                    {tr('Status', 'အခြေအနေ')}
                    <select
                      value={reviewStatus}
                      disabled={busy}
                      onChange={(e) => setReviewStatus(e.target.value as 'SUBMITTED' | 'REVIEWED')}
                    >
                      <option value="SUBMITTED">{tr('Submitted (Pending)', 'တင်သွင်းပြီး (စစ်ရန်)')}</option>
                      <option value="REVIEWED">{tr('Reviewed', 'စစ်ဆေးပြီး')}</option>
                    </select>
                  </label>
                </div>
                <label>
                  {tr('Admin note (optional, internal only)', 'စီမံသူ မှတ်ချက် (optional, အတွင်းပိုင်းသာ)')}
                  <textarea
                    rows={3}
                    maxLength={2000}
                    disabled={busy}
                    value={adminNote}
                    placeholder={tr('Add remarks, score notes, or winner shortlist tag…', 'ရမှတ်၊ ဆုရွေးချယ်မှု မှတ်ချက် စသည်တို့ ရေးထားနိုင်ပါသည်။')}
                    onChange={(e) => setAdminNote(e.target.value)}
                  />
                </label>
                <div className="actions">
                  <Button type="submit" disabled={busy}>
                    {busy ? tr('Saving…', 'သိမ်းနေသည်…') : tr('Save review', 'စစ်ဆေးမှု သိမ်းရန်')}
                  </Button>
                  {selected.reviewedAt && (
                    <span className="muted text-xs">
                      {tr('Last reviewed:', 'နောက်ဆုံး စစ်ဆေးချိန်:')} {dateTime.format(new Date(selected.reviewedAt))}
                      {selected.reviewedBy?.displayName ? ` · ${selected.reviewedBy.displayName}` : ''}
                    </span>
                  )}
                </div>
              </form>

              <form className="cc-reward-panel stack" onSubmit={confirmGrantReward}>
                <div className="section-head">
                  <strong className="text-sm flex items-center gap-1.5">
                    <Trophy className="w-4 h-4" />
                    {tr('Award Prize & Achievement', 'ဆုချီးမြှင့်ရန် (Reward System)')}
                  </strong>
                  {selected.reward && (() => {
                    const meta = rewardTiers.find((t) => t.value === selected.reward!.tier)!;
                    return (
                      <span className={`cc-badge ${meta.cls}`}>
                        {meta.glyph} {tr(meta.en, meta.my)}
                      </span>
                    );
                  })()}
                </div>

                {selected.reward && (
                  <p className="muted text-xs">
                    {selected.reward.popupSeenAt
                      ? tr(
                          `Popup seen by learner on ${dateTime.format(new Date(selected.reward.popupSeenAt))}.`,
                          `သင်ယူသူ ဂုဏ်ပြု pop-up မြင်ပြီးချိန် - ${dateTime.format(new Date(selected.reward.popupSeenAt))}`,
                        )
                      : tr(
                          'Waiting to show the one-time celebration popup when the learner opens the app.',
                          'သင်ယူသူ App ဖွင့်သည့်အခါ ဂုဏ်ပြု pop-up တစ်ကြိမ် ပြသရန် အသင့်ဖြစ်နေပါပြီ။',
                        )}
                  </p>
                )}

                <div className="cc-tier-grid" role="radiogroup" aria-label={tr('Reward tier', 'ဆုအဆင့်')}>
                  {rewardTiers.map((tier) => (
                    <button
                      key={tier.value}
                      type="button"
                      role="radio"
                      aria-checked={rewardTier === tier.value}
                      disabled={busy}
                      className={`cc-tier-btn ${tier.cls} ${rewardTier === tier.value ? 'is-selected' : ''}`}
                      onClick={() => {
                        setRewardTier(tier.value);
                        if (labelAutoFilled || !achievementLabel.trim()) {
                          setAchievementLabel(rewardSuggestion(selected.competition.title, tier.value, lang));
                          setLabelAutoFilled(true);
                        }
                      }}
                    >
                      <span className="cc-tier-glyph" aria-hidden="true">{tier.glyph}</span>
                      <span>{tr(tier.en, tier.my)}</span>
                    </button>
                  ))}
                </div>

                <label>
                  {tr('Achievement label (shown on Profile & popup)', 'Profile နှင့် pop-up တွင် ပြသမည့် ဆုအမည်')}
                  <input
                    required
                    maxLength={160}
                    disabled={busy}
                    value={achievementLabel}
                    placeholder={tr(
                      'e.g. December စာစီစာကုံး ပထမဆုရှင်',
                      'ဉပမာ December စာစီစာကုံး ပထမဆုရှင်',
                    )}
                    onChange={(e) => {
                      setAchievementLabel(e.target.value);
                      setLabelAutoFilled(false);
                    }}
                  />
                </label>

                <label>
                  {tr('Congratulatory message (optional)', 'ဂုဏ်ပြုစာ (optional)')}
                  <textarea
                    rows={2}
                    maxLength={1000}
                    disabled={busy}
                    value={rewardMessage}
                    placeholder={tr(
                      'Add a short congratulatory note for the winner popup…',
                      'ဂုဏ်ပြု pop-up ထဲတွင် ပြသလိုသော အမှာစကားတို ရေးထည့်နိုင်ပါသည်…',
                    )}
                    onChange={(e) => setRewardMessage(e.target.value)}
                  />
                </label>

                <div className="actions">
                  <Button type="submit" disabled={busy || !achievementLabel.trim()}>
                    <Trophy className="w-3.5 h-3.5 mr-1.5" />
                    {busy
                      ? tr('Saving…', 'သိမ်းနေသည်…')
                      : selected.reward
                        ? tr('Update reward', 'ဆုပြင်ဆင်မည်')
                        : tr('Grant reward', 'ဆုချီးမြှင့်မည်')}
                  </Button>
                  {selected.reward && (
                    <Button type="button" variant="outline" disabled={busy} onClick={confirmRevokeReward}>
                      {tr('Revoke reward', 'ဆုပယ်ဖျက်ရန်')}
                    </Button>
                  )}
                </div>
              </form>
            </article>
          )}
        </div>
      )}

      {lightboxIndex !== null && selected && (
        <div
          className="cc-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={tr('Answer sheet photo viewer', 'အဖြေလွှာ ပုံကြည့်ရှုရန်')}
          onClick={(e) => {
            if (e.target === e.currentTarget) setLightboxIndex(null);
          }}
        >
          <div className="cc-lightbox-toolbar">
            <span className="cc-lightbox-title">
              {selected.participantName} · {tr(`Page ${lightboxIndex + 1} / ${selected.images.length}`, `စာမျက်နှာ ${lightboxIndex + 1} / ${selected.images.length}`)}
            </span>
            <div className="actions">
              <Button type="button" variant="outline" size="sm" onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}>
                <ZoomOut className="w-4 h-4" />
              </Button>
              <span className="cc-lightbox-zoom">{Math.round(zoom * 100)}%</span>
              <Button type="button" variant="outline" size="sm" onClick={() => setZoom((z) => Math.min(4, Number((z + 0.25).toFixed(2))))}>
                <ZoomIn className="w-4 h-4" />
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => setRotation((r) => (r + 90) % 360)}>
                <RotateCw className="w-4 h-4" />
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => { setZoom(1); setRotation(0); }}>
                {tr('Reset', 'ပြန်ညှိ')}
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => setLightboxIndex(null)}>
                <X className="w-4 h-4" />
              </Button>
            </div>
          </div>
          <div className="cc-lightbox-stage">
            {selected.images.length > 1 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="cc-lightbox-nav is-prev"
                disabled={lightboxIndex === 0}
                onClick={() => setLightboxIndex(Math.max(0, lightboxIndex - 1))}
              >
                <ChevronLeft className="w-5 h-5" />
              </Button>
            )}
            {lightboxUrl ? (
              <img
                src={lightboxUrl}
                alt={tr(`Answer sheet page ${lightboxIndex + 1}`, `အဖြေလွှာ စာမျက်နှာ ${lightboxIndex + 1}`)}
                style={{ transform: `scale(${zoom}) rotate(${rotation}deg)` }}
              />
            ) : (
              <p className="text-white text-sm">{tr('Loading image…', 'ပုံ ဖွင့်နေသည်…')}</p>
            )}
            {selected.images.length > 1 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="cc-lightbox-nav is-next"
                disabled={lightboxIndex >= selected.images.length - 1}
                onClick={() => setLightboxIndex(Math.min(selected.images.length - 1, lightboxIndex + 1))}
              >
                <ChevronRight className="w-5 h-5" />
              </Button>
            )}
          </div>
        </div>
      )}
      <AdminDialog state={dialog} onClose={() => setDialog(null)} />
    </section>
  );
}
