import { useEffect, useState } from 'react';
import { api, difficultyText, message, query, statusText, typeText, type Page, type Revision } from './api';
import { AssetPreview, RichText } from './ContentPreview';
import { Button } from './components/ui/button';

const dateFormat = new Intl.DateTimeFormat('my-MM', { dateStyle: 'medium', timeStyle: 'short' });
export const displayDate = (value: string) => dateFormat.format(new Date(value));

export function RevisionSnapshot({ revision }: { revision: Revision }) {
  return <div className="stack snapshot">
    <p className="muted">ပုံစံ {revision.number} · {statusText[revision.status]} · {displayDate(revision.updatedAt)}</p>
    <p className="muted">{typeText[revision.type]} · {difficultyText[revision.difficulty]}</p>
    {revision.changeSummary && <p>{revision.changeSummary}</p>}
    <RichText text={revision.prompt} />
    <AssetPreview image={revision.image} />
    <ol className="answer-preview">{revision.options.map((option, i) => <li key={i}>{option.text}{option.isCorrect ? ' ✓' : ''}</li>)}</ol>
    <RichText text={revision.explanation} />
    <AssetPreview image={revision.explanationImage} />
    {revision.tags.length > 0 && <p>{revision.tags.join('၊ ')}</p>}
    {revision.references.length > 0 && <ul className="answer-preview">{revision.references.map((reference, index) =>
      <li key={index}><a href={reference} rel="noopener noreferrer" target="_blank">{reference}</a></li>)}</ul>}
    <dl className="metadata">
      {[['ခေါင်းစဉ် ID', revision.topicId], ['မေးခွန်းဖန်တီးသူ', revision.question.creatorId],
        ['ပုံစံရေးသားသူ', revision.authorId], ['ပြင်ဆင်သူ', revision.editorId], ['ရှင်းလင်းချက်ရေးသူ', revision.explanationAuthorId],
        ['စစ်ဆေးသူ', revision.reviewerId], ['ထုတ်ဝေသူ', revision.publisherId]].map(([label, id]) =>
        id && <div key={label}><dt>{label}</dt><dd><code>{id}</code></dd></div>)}
    </dl>
    {revision.decisions?.length ? <ol className="timeline">{revision.decisions.map((event) => <li key={event.id}>
      <strong>{event.action}</strong> · {displayDate(event.createdAt)}<br /><code>{event.actorId}</code>
      {event.note && <p>{event.note}</p>}
    </li>)}</ol> : null}
  </div>;
}

type HistoryRow = Pick<Revision, 'id' | 'number' | 'status' | 'changeSummary' | 'updatedAt'>;
export function RevisionHistory({ current }: { current: Revision }) {
  const [list, setList] = useState<Page<HistoryRow>>();
  const [selected, setSelected] = useState<Revision>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const path = '/admin/questions/' + current.questionId + '/revisions';

  useEffect(() => {
    const request = new AbortController();
    api<Page<HistoryRow>>(path, { signal: request.signal }).then(setList)
      .catch((failure) => { if (!request.signal.aborted) setError(message(failure)); });
    return () => request.abort();
  }, [path]);

  async function select(id: string) {
    setError('');
    setBusy(true);
    try { setSelected(await api<Revision>(path + '/' + id)); }
    catch (failure) { setError(message(failure)); }
    finally { setBusy(false); }
  }

  async function more() {
    if (!list?.next) return;
    setBusy(true);
    try {
      const result = await api<Page<HistoryRow>>(query(path, { after: list.next }));
      setList({ items: [...list.items, ...result.items], next: result.next });
    } catch (failure) { setError(message(failure)); }
    finally { setBusy(false); }
  }

  return <section className="stack">
    <h3>ပြင်ဆင်မှု မှတ်တမ်း</h3>
    {error && <p role="alert" className="error">{error}</p>}
    <div className="actions">{list?.items.map((row) => <Button key={row.id} variant="outline" disabled={busy}
      aria-pressed={selected?.id === row.id} onClick={() => void select(row.id)}>ပုံစံ {row.number} · {statusText[row.status]}</Button>)}</div>
    {list?.next && <Button variant="outline" disabled={busy} onClick={() => void more()}>နောက်ထပ် ဖော်ပြရန်</Button>}
    {selected && <div className={selected.id === current.id ? 'inline-box' : 'revision-compare'}>
      <section className="inline-box"><h3>ရွေးထားသော ပုံစံ</h3><RevisionSnapshot revision={selected} /></section>
      {selected.id !== current.id && <section className="inline-box"><h3>လက်ရှိ ပုံစံ</h3><RevisionSnapshot revision={current} /></section>}
    </div>}
  </section>;
}
