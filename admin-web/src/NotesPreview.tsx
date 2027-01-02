import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, Eye, EyeOff, Monitor, Search, Smartphone, X } from 'lucide-react';
import { RichText } from './ContentPreview';
import { hasMathSyntax } from './formulaText';
import { visiblePages } from './PaginationBar';
import { Button } from './components/ui/button';

export { hasMathSyntax };

export type PreviewNote = {
  title: string;
  group: string;
  items: { q: string; a: string }[];
  noteBlocks: { type: string; text: string }[];
  pictures: { data: string; caption: string }[];
};

const inlineImageMarkerPattern = /^\s*\[image:(\d+)\]\s*$/i;
const previewPageSize = 20;

export function parseInlineImageMarker(text: string, pictureCount: number): number | null {
  const match = inlineImageMarkerPattern.exec(text);
  if (!match) return null;
  const idx = Number.parseInt(match[1]!, 10) - 1;
  if (!Number.isInteger(idx) || idx < 0 || idx >= pictureCount) return null;
  return idx;
}

export function NoteRichText({ text, className = '' }: { text: string; className?: string }) {
  if (!text) return null;
  if (hasMathSyntax(text)) {
    return (
      <div className={`notes-rich-inline ${className}`.trim()}>
        <RichText text={text} />
      </div>
    );
  }
  return <span className={`whitespace-pre-wrap break-words ${className}`.trim()}>{text}</span>;
}

export function answerLabelFor(section: string, lang: 'en' | 'my'): string {
  const en = lang === 'en';
  switch (section) {
    case 'formulas':
      return en ? 'Formula' : 'ပုံသေနည်း';
    case 'definitions':
      return en ? 'Definition' : 'အဓိပ္ပာယ်ဖွင့်ဆိုချက်';
    case 'poetry':
    case 'prose':
    case 'play':
      return en ? 'Meaning' : 'အဓိပ္ပာယ်';
    case 'figures':
      return en ? 'Explanation' : 'ရှင်းလင်းချက်';
    default:
      return en ? 'Answer' : 'အဖြေ';
  }
}

export default function NotesPreview({
  grade,
  section,
  note,
  subjectLabel,
  sectionLabel,
  lang,
}: {
  subject: string;
  grade: string;
  section: string;
  note: PreviewNote;
  subjectLabel: string;
  sectionLabel: string;
  lang: 'en' | 'my';
}) {
  const t = (en: string, my: string) => (lang === 'en' ? en : my);
  const [phoneWidth, setPhoneWidth] = useState(false);
  const [cardSearch, setCardSearch] = useState('');
  const [revealed, setRevealed] = useState<Set<number>>(() => new Set());
  const [page, setPage] = useState(0);

  useEffect(() => {
    setCardSearch('');
    setRevealed(new Set());
    setPage(0);
  }, [note.title, note.group, note.items.length]);

  const nonEmptyBlocks = useMemo(
    () => note.noteBlocks.filter((b) => b.text.trim().length > 0),
    [note.noteBlocks],
  );
  const placedPictureIndices = useMemo(() => {
    const placed = new Set<number>();
    for (const block of nonEmptyBlocks) {
      const idx = parseInlineImageMarker(block.text, note.pictures.length);
      if (idx !== null) placed.add(idx);
    }
    return placed;
  }, [nonEmptyBlocks, note.pictures.length]);
  const topPictures = useMemo(
    () => note.pictures.map((pic, i) => ({ pic, i })).filter(({ i }) => !placedPictureIndices.has(i)),
    [note.pictures, placedPictureIndices],
  );
  const isDialogue = section === 'dialogues';
  const firstSpeaker = useMemo(() => {
    if (!isDialogue) return undefined;
    const match = nonEmptyBlocks.find((b) => b.text.includes(':'));
    return match ? match.text.slice(0, match.text.indexOf(':')).trim() : undefined;
  }, [isDialogue, nonEmptyBlocks]);

  const indexedItems = useMemo(() => {
    const q = cardSearch.trim().toLowerCase();
    return note.items
      .map((item, index) => ({ ...item, index }))
      .filter((item) => !q || `${item.q} ${item.a}`.toLowerCase().includes(q));
  }, [note.items, cardSearch]);

  const totalPages = Math.max(1, Math.ceil(indexedItems.length / previewPageSize));
  const currentPage = Math.min(page, totalPages - 1);
  const pageItems = indexedItems.slice(currentPage * previewPageSize, (currentPage + 1) * previewPageSize);

  const allVisibleRevealed =
    pageItems.length > 0 && pageItems.every((item) => revealed.has(item.index));

  function toggleCard(index: number) {
    setRevealed((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  }

  function togglePageAnswers() {
    setRevealed((prev) => {
      const next = new Set(prev);
      if (allVisibleRevealed) {
        for (const item of pageItems) next.delete(item.index);
      } else {
        for (const item of pageItems) next.add(item.index);
      }
      return next;
    });
  }

  const answerHeading = answerLabelFor(section, lang);
  const numberFmt = new Intl.NumberFormat(lang === 'my' ? 'my-MM' : 'en-US');

  return (
    <div className="notes-preview-wrap">
      <div className="notes-preview-toolbar">
        <span className="notes-preview-badge">
          {t('Learner preview', 'သင်ယူသူ မြင်ကွင်း')}
        </span>
        <div className="notes-preview-controls">
          <div className="notes-mode-switch" role="group" aria-label={t('Preview width', 'အကျယ်ရွေးရန်')}>
            <button
              type="button"
              aria-pressed={!phoneWidth}
              onClick={() => setPhoneWidth(false)}
            >
              <Monitor size={14} aria-hidden="true" />
              <span>{t('Full width', 'အပြည့်')}</span>
            </button>
            <button
              type="button"
              aria-pressed={phoneWidth}
              onClick={() => setPhoneWidth(true)}
            >
              <Smartphone size={14} aria-hidden="true" />
              <span>{t('Phone width', 'ဖုန်းမြင်ကွင်း')}</span>
            </button>
          </div>
          {note.items.length > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={togglePageAnswers}
            >
              {allVisibleRevealed ? <EyeOff size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}
              <span>
                {allVisibleRevealed
                  ? t('Hide all answers', 'အဖြေအားလုံး ဝှက်ရန်')
                  : t('Show all answers', 'အဖြေအားလုံး ပြရန်')}
              </span>
            </Button>
          )}
        </div>
      </div>

      <article className={`notes-preview-frame ${phoneWidth ? 'notes-preview-phone' : ''}`}>
        <header className="notes-preview-head">
          <p className="notes-preview-breadcrumb">
            {subjectLabel} · {grade} · {sectionLabel}
          </p>
          <h2 className="notes-preview-title">
            {note.title.trim() || t('Untitled topic', 'ခေါင်းစဉ်မဲ့ အခန်း')}
          </h2>
          {note.items.length > 0 && (
            <p className="notes-preview-progress">
              {t(
                `${revealed.size} / ${note.items.length} revealed`,
                `${numberFmt.format(revealed.size)} / ${numberFmt.format(note.items.length)} ဖွင့်ကြည့်ပြီး`,
              )}
            </p>
          )}
        </header>

        {topPictures.length > 0 && (
          <div className="notes-preview-pictures">
            {topPictures.map(({ pic, i }) => (
              <figure key={i} className="notes-preview-figure">
                <div className="notes-preview-img-box">
                  <img src={pic.data} alt={pic.caption || t('Topic illustration', 'အခန်းပုံ')} />
                </div>
                {pic.caption.trim() && (
                  <figcaption><NoteRichText text={pic.caption} /></figcaption>
                )}
              </figure>
            ))}
          </div>
        )}

        {nonEmptyBlocks.length > 0 && (
          <section
            className={isDialogue ? 'notes-dialogue-list' : 'notes-preview-reading'}
            aria-label={isDialogue ? t('Dialogue', 'စကားပြော') : t('Reading note', 'ဖတ်ရန် မှတ်စု')}
          >
            {nonEmptyBlocks.map((block, i) => {
              const inlinePicIdx = parseInlineImageMarker(block.text, note.pictures.length);
              if (inlinePicIdx !== null) {
                const pic = note.pictures[inlinePicIdx]!;
                return (
                  <figure key={i} className="notes-preview-figure my-3">
                    <div className="notes-preview-img-box">
                      <img src={pic.data} alt={pic.caption || t('Topic illustration', 'အခန်းပုံ')} />
                    </div>
                    {pic.caption.trim() && (
                      <figcaption><NoteRichText text={pic.caption} /></figcaption>
                    )}
                  </figure>
                );
              }
              if (isDialogue) {
                const colonIdx = block.text.indexOf(':');
                if (colonIdx > 0 && colonIdx < 48) {
                  const speaker = block.text.slice(0, colonIdx).trim();
                  const line = block.text.slice(colonIdx + 1).trim();
                  const isFirst = speaker === firstSpeaker;
                  return (
                    <div
                      key={i}
                      className={`notes-dialogue-turn ${isFirst ? 'is-first' : 'is-other'}`}
                    >
                      <div className="notes-dialogue-bubble">
                        <span className="notes-dialogue-speaker">{speaker}</span>
                        <p className="notes-dialogue-text">
                          <NoteRichText text={line} />
                        </p>
                      </div>
                    </div>
                  );
                }
                return (
                  <h3 key={i} className="notes-dialogue-heading">
                    {block.text}
                  </h3>
                );
              }
              return (
                <div key={i} className="notes-preview-paragraph">
                  <NoteRichText text={block.text} />
                </div>
              );
            })}
          </section>
        )}

        {note.items.length > 0 && (
          <section className="notes-preview-cards" aria-label={t('Study cards', 'လေ့လာရန်ကတ်များ')}>
            <div className="notes-preview-cards-bar">
              <div className="notes-search-box flex-1 min-w-44">
                <Search size={15} className="notes-search-icon" aria-hidden="true" />
                <input
                  type="search"
                  placeholder={t('Filter cards in preview', 'အစမ်းမြင်ကွင်းတွင် ကတ်ရှာရန်')}
                  aria-label={t('Filter cards in preview', 'အစမ်းမြင်ကွင်းတွင် ကတ်ရှာရန်')}
                  value={cardSearch}
                  onChange={(e) => {
                    setCardSearch(e.target.value);
                    setPage(0);
                  }}
                />
                {cardSearch && (
                  <button
                    type="button"
                    className="notes-search-clear"
                    aria-label={t('Clear search', 'ရှာဖွေမှု ရှင်းရန်')}
                    onClick={() => {
                      setCardSearch('');
                      setPage(0);
                    }}
                  >
                    <X size={14} aria-hidden="true" />
                  </button>
                )}
              </div>
              <span className="text-xs text-slate-500 tabular-nums">
                {cardSearch.trim()
                  ? t(`${indexedItems.length} matches`, `${numberFmt.format(indexedItems.length)} ခု တွေ့ရှိ`)
                  : t(`${note.items.length} cards`, `ကတ် ${numberFmt.format(note.items.length)} ခု`)}
              </span>
            </div>

            {pageItems.length === 0 ? (
              <p className="notes-empty-inline">
                {t('No cards match this search.', 'ကိုက်ညီသော ကတ် မတွေ့ပါ။')}
              </p>
            ) : (
              <div className="notes-recall-list">
                {pageItems.map(({ q, a, index }) => {
                  const open = revealed.has(index);
                  return (
                    <div key={index} className={`notes-recall-card ${open ? 'is-open' : ''}`}>
                      <button
                        type="button"
                        className="notes-recall-trigger"
                        aria-expanded={open}
                        onClick={() => toggleCard(index)}
                      >
                        <span className="notes-recall-num">{index + 1}</span>
                        <span className="notes-recall-prompt">
                          <NoteRichText text={q || t('Empty prompt', 'မေးခွန်း မရှိသေးပါ')} />
                        </span>
                        <ChevronDown
                          size={18}
                          className={`notes-recall-chevron ${open ? 'is-open' : ''}`}
                          aria-hidden="true"
                        />
                      </button>
                      {open && (
                        <div className="notes-recall-answer">
                          <span className="notes-recall-label">{answerHeading}</span>
                          <div className="notes-recall-answer-text">
                            <NoteRichText text={a || t('Empty answer', 'အဖြေ မရှိသေးပါ')} />
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {totalPages > 1 && (
              <div className="notes-mini-pager" role="navigation" aria-label={t('Preview card pages', 'အစမ်းမြင်ကွင်း ကတ်စာမျက်နှာများ')}>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={currentPage === 0}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  aria-label={t('Previous page', 'ယခင်စာမျက်နှာ')}
                >
                  <ChevronLeft size={15} aria-hidden="true" />
                </Button>
                <div className="notes-mini-pager-pages">
                  {visiblePages(currentPage + 1, totalPages).map((entry, idx) =>
                    entry === 'ellipsis' ? (
                      <span key={`e-${idx}`} className="notes-mini-ellipsis" aria-hidden="true">…</span>
                    ) : (
                      <button
                        key={entry}
                        type="button"
                        className={`notes-mini-page-btn ${entry - 1 === currentPage ? 'is-current' : ''}`}
                        aria-current={entry - 1 === currentPage ? 'page' : undefined}
                        onClick={() => setPage(entry - 1)}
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
                  disabled={currentPage >= totalPages - 1}
                  onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                  aria-label={t('Next page', 'နောက်စာမျက်နှာ')}
                >
                  <ChevronRight size={15} aria-hidden="true" />
                </Button>
              </div>
            )}
          </section>
        )}

        {!note.pictures.length && !nonEmptyBlocks.length && !note.items.length && (
          <p className="notes-empty-inline">
            {t('Add reading text, images, or study cards to preview this topic.', 'ကြိုကြည့်ရန် စာသား၊ ပုံ သို့မဟုတ် လေ့လာရန်ကတ် ထည့်ပါ။')}
          </p>
        )}
      </article>
    </div>
  );
}
