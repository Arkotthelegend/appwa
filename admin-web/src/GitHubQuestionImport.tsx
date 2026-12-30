import { useEffect, useState, type FormEvent } from 'react';
import { api, message, type CurriculumSubject, type FormData, type SchoolGrade, type Subject } from './api';
import { Button } from './components/ui/button';
import { RichText } from './ContentPreview';
import { githubImportLabels, type ImportLabels } from './githubImportLabels';
import { useI18n } from './i18n';

const route = '/admin/question-imports/github';
const kinds = ['mcq', 'true_false', 'fill_blank', 'grammar', 'formula', 'definition', 'notes', 'other'] as const;
type Kind = typeof kinds[number];
type Mapping = { grade: string; subject: string; chapter: string; subsection: string | null };
type Source = { path: string; url: string; kind: Kind; mapping: Mapping | null; inferredGrade: boolean };
type Discovery = { repository: string; branch: string; commit: string; discoveryId: string; files: Source[] };
type Position = { path: string; number: number };
type Part = { id: string | null; name: string };
type Summary = {
  repository: string; commit: string; mapping: Mapping; destination: { subject: Part; topic: Part };
  counts: Record<'source' | 'eligible' | 'created' | 'alreadyPresent' | 'invalid' | 'conflict' | 'deferred' | 'missingExplanation' | 'fileErrors', number>;
};
type Details = Summary & {
  files: { path: string; url: string; kind: Kind; blobSha: string; count: number | null; error?: string }[];
  issues: (Position & { category: 'invalid' | 'deferred' | 'missingExplanation' | 'alreadyPresent' | 'conflict'; reason: string; questionId?: string })[];
};
type Choice = Position & { prompt: string };
type Preview = Details & { previewId: string | null; blocked: string | null;
  samples: (Position & { input: FormData })[]; questions?: Choice[] };
type History = Summary & { id: string; createdAt: string };
type Receipt = Details & History & { repeated: boolean; createdItems: (Position & { questionId: string })[] };
const initialMapping: Mapping = { grade: '11', subject: '', chapter: '', subsection: null };
const positionKey = ({ path, number }: Position) => path + '\0' + number;
const unique = (items: string[]) => [...new Set(items)].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
const sourceMatch = (source: Source, mapping: Mapping) => source.mapping &&
  source.mapping.grade === mapping.grade && source.mapping.subject === mapping.subject &&
  source.mapping.chapter === mapping.chapter && source.mapping.subsection === mapping.subsection;

function downloadReport(report: Details) {
  const { repository, commit, mapping, destination, counts, files, issues } = report;
  const contents = JSON.stringify({ repository, commit, mapping, destination, counts, files, issues }, null, 2);
  const url = URL.createObjectURL(new Blob([contents], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'reed-github-import-' + commit.slice(0, 12) + '.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

export function GitHubQuestionImport({ catalog, canCatalog, superadmin, canDirectPublish = false, rankedOnly = false, competition, onBack, onChange, onDrafts, onQuestion }: {
  catalog: Subject[]; canCatalog: boolean; rankedOnly?: boolean; onBack: () => void; onChange: () => void;
  superadmin: boolean; canDirectPublish?: boolean;
  onDrafts: (topic: string) => void; onQuestion: (id: string) => void;
  competition?: { subjectId: string; topicId: string; onImported: (subjectId: string, topicId: string) => void };
}) {
  const { lang } = useI18n();
  const l = githubImportLabels[lang];
  const inCompetition = Boolean(competition);
  const [url, setUrl] = useState('https://github.com/Arkotthelegend/reference');
  const [source, setSource] = useState<Discovery>();
  const [mapping, setMapping] = useState(initialMapping);
  const [manual, setManual] = useState(false);
  const [included, setIncluded] = useState<Record<string, Kind>>({});
  const [excluded, setExcluded] = useState<string[]>([]);
  const [subjectChoice, setSubjectChoice] = useState(competition?.subjectId ?? '');
  const [topicChoice, setTopicChoice] = useState(competition?.topicId ?? '');
  const [subjectName, setSubjectName] = useState<string>();
  const [newSchoolGrade, setNewSchoolGrade] = useState<SchoolGrade | ''>('');
  const [newCurriculumSubject, setNewCurriculumSubject] = useState<CurriculumSubject | ''>('');
  const [topicName, setTopicName] = useState<string>();
  const [approve, setApprove] = useState(false);
  const [preview, setPreview] = useState<Preview>();
  const [chosen, setChosen] = useState<string[]>([]);
  const [receipt, setReceipt] = useState<Receipt>();
  const [history, setHistory] = useState<History[]>([]);
  const [historyError, setHistoryError] = useState('');
  const [historyRevision, setHistoryRevision] = useState(0);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (inCompetition) return;
    const request = new AbortController();
    api<History[]>(route, { signal: request.signal }).then((rows) => {
      if (!request.signal.aborted) { setHistory(rows); setHistoryError(''); }
    }).catch((failure) => { if (!request.signal.aborted) setHistoryError(message(failure)); });
    return () => request.abort();
  }, [historyRevision, inCompetition]);

  const proposedSubject = 'Grade ' + mapping.grade + ' ' + mapping.subject.trim();
  const proposedTopic = 'Chapter ' + (mapping.subsection || mapping.chapter.trim());
  const subject = subjectChoice ? catalog.find(({ id }) => id === subjectChoice)
    : catalog.find(({ name }) => name === proposedSubject);
  const topic = topicChoice ? subject?.topics.find(({ id }) => id === topicChoice)
    : subject?.topics.find(({ name }) => name === proposedTopic);
  const destination = {
    subject: subject
      ? { id: subject.id }
      : {
          name: subjectName ?? proposedSubject,
          ...(newSchoolGrade && newCurriculumSubject ? { schoolGrade: newSchoolGrade, curriculumSubject: newCurriculumSubject } : {}),
        },
    topic: topic ? { id: topic.id } : { name: topicName ?? proposedTopic },
  };
  const sourceFiles = source?.files ?? [];
  const options = sourceFiles.flatMap(({ mapping: suggestion }) => suggestion ? [suggestion] : []);
  const gradeOptions = options.filter((option) => option.grade === mapping.grade);
  const subjectOptions = gradeOptions.filter((option) => option.subject === mapping.subject);
  const chapterOptions = subjectOptions.filter((option) => option.chapter === mapping.chapter);
  const sections = unique(chapterOptions.flatMap(({ subsection }) => subsection ? [subsection] : []));
  const whole = chapterOptions.some(({ subsection }) => subsection === null);
  const visibleFiles = competition ? sourceFiles.filter(({ kind }) => ['mcq', 'true_false', 'other'].includes(kind)) : sourceFiles;
  const available = visibleFiles.filter((file) => !manual && sourceMatch(file, mapping));
  const extra = visibleFiles.filter((file) => !file.mapping ||
    (manual && file.inferredGrade && file.mapping.subject === mapping.subject && file.mapping.chapter === mapping.chapter &&
      file.mapping.subsection === mapping.subsection));
  const selected = [...available.filter(({ path }) => !excluded.includes(path)).map(({ path, kind }) => ({ path, kind })),
    ...Object.entries(included).map(([path, kind]) => ({ path, kind }))];
  const ready = Boolean(mapping.subject.trim() && mapping.chapter.trim());

  function clearResult() {
    setPreview(undefined);
    setChosen([]);
    setReceipt(undefined);
    setApprove(false);
    setError('');
  }

  function changeMapping(next: Mapping) {
    setMapping(next);
    setIncluded({});
    setExcluded([]);
    if (!competition) {
      setSubjectChoice('');
      setTopicChoice('');
      setSubjectName(undefined);
      setTopicName(undefined);
    }
    clearResult();
  }

  async function run(label: string, action: () => Promise<void>) {
    if (busy) return;
    setBusy(label);
    setError('');
    try { await action(); }
    catch (failure) { setError(message(failure)); }
    finally { setBusy(''); }
  }

  function discover(event: FormEvent) {
    event.preventDefault();
    void run(l.discovering, async () => {
      clearResult();
      setSource(undefined);
      const found = await api<Discovery>(route + '/discover', { method: 'POST', body: { repository: url } });
      setSource(found);
      setManual(!found.files.some((file) => file.mapping));
      const grades = unique(found.files.flatMap((file) => file.mapping ? [file.mapping.grade] : []));
      changeMapping({ ...initialMapping, grade: grades[0] ?? initialMapping.grade });
    });
  }

  function loadPreview() {
    if (!source) return;
    void run(l.previewing, async () => {
      clearResult();
      const next = await api<Preview>(route + '/preview', { method: 'POST',
        body: { discoveryId: source.discoveryId, mapping, files: selected, destination,
          ...(rankedOnly && { rankedOnly: true }), ...((competition || rankedOnly) && { selectQuestions: true }) } });
      setPreview(next);
      requestAnimationFrame(() => document.getElementById('github-import-preview')?.focus());
    });
  }

  function confirm() {
    if (!preview?.previewId) return;
    const chosenKeys = new Set(chosen);
    const selectedQuestions = preview.questions?.filter((item) => chosenKeys.has(positionKey(item)))
      .map(({ path, number }) => ({ path, number }));
    void run(l.confirming, async () => {
      const result = await api<Receipt>(route + '/confirm', { method: 'POST', body: {
        previewId: preview.previewId, approveCatalog: approve,
        ...(selectedQuestions && selectedQuestions.length !== preview.questions?.length && { selectedQuestions }),
      } });
      setReceipt(result);
      setPreview(undefined);
      setHistoryRevision((value) => value + 1);
      onChange();
      const { subject, topic } = result.destination;
      if (subject.id && topic.id) competition?.onImported(subject.id, topic.id);
      requestAnimationFrame(() => document.getElementById('github-import-receipt')?.focus());
    });
  }

  const catalogCreation = preview && (!preview.destination.subject.id || !preview.destination.topic.id);
  return <section className="register stack github-import" aria-labelledby="github-import-title">
    <div className="section-head"><h2 id="github-import-title" tabIndex={-1}>{rankedOnly ? l.rankedTitle : l.title}</h2>
      <Button variant="outline" onClick={onBack} disabled={!!busy}>{competition ? l.backToCompetition : l.back}</Button></div>
    {rankedOnly && <p className="notice" role="status">{l.rankedBanner}</p>}
    <form className="actions github-import-source" onSubmit={discover}>
      <label>{l.repository}<input type="url" value={url} required maxLength={180} placeholder="https://github.com/owner/repository"
        onChange={(event) => { setUrl(event.target.value); setSource(undefined); clearResult(); }} disabled={!!busy} /></label>
      <Button type="submit" disabled={!!busy}>{l.discover}</Button>
    </form>
    {source && <fieldset className="stack github-import-controls" disabled={!!busy}>
      <legend>{l.source}</legend>
      <p className="muted">{source.branch} <a href={source.repository + '/tree/' + source.commit} target="_blank" rel="noreferrer">{source.commit.slice(0, 12)}</a></p>
      <label className="github-import-check"><input type="checkbox" checked={manual}
        onChange={(event) => { setManual(event.target.checked); changeMapping({ ...initialMapping, grade: mapping.grade }); }} />{l.manual}</label>
      <div className="field-grid">
        <label>{l.grade}<select aria-label={l.grade} value={mapping.grade} onChange={(event) => changeMapping({ ...initialMapping, grade: event.target.value })}>
          {(manual ? ['10', '11', '12'] : unique(options.map(({ grade }) => grade))).map((grade) => <option key={grade}>{grade}</option>)}
        </select></label>
        <label>{l.subject}{manual ? <input value={mapping.subject} maxLength={60}
          onChange={(event) => changeMapping({ ...mapping, subject: event.target.value })} />
          : <select aria-label={l.subject} value={mapping.subject} onChange={(event) => changeMapping({ ...mapping, subject: event.target.value, chapter: '', subsection: null })}>
            <option value="">{l.choose}</option>{unique(gradeOptions.map(({ subject }) => subject)).map((subject) => <option key={subject}>{subject}</option>)}
          </select>}</label>
        <label>{l.chapter}{manual ? <input value={mapping.chapter} maxLength={45}
          onChange={(event) => changeMapping({ ...mapping, chapter: event.target.value })} />
          : <select aria-label={l.chapter} value={mapping.chapter} disabled={!mapping.subject} onChange={(event) => {
            const chapter = event.target.value;
            const next = unique(subjectOptions.flatMap((option) => option.chapter === chapter && option.subsection ? [option.subsection] : []));
            changeMapping({ ...mapping, chapter, subsection: next[0] ?? null });
          }}><option value="">{l.choose}</option>{unique(subjectOptions.map(({ chapter }) => chapter)).map((chapter) => <option key={chapter}>{chapter}</option>)}
          </select>}</label>
        <label>{l.subsection}{manual ? <input value={mapping.subsection ?? ''} maxLength={45}
          onChange={(event) => changeMapping({ ...mapping, subsection: event.target.value || null })} />
          : <select aria-label={l.subsection} value={mapping.subsection ?? ''} disabled={!sections.length}
            onChange={(event) => changeMapping({ ...mapping, subsection: event.target.value || null })}>
            {(whole || !sections.length) && <option value="">{l.whole}</option>}
            {sections.map((section) => <option key={section}>{section}</option>)}
          </select>}</label>
      </div>
      {!manual && whole && sections.length > 0 && <p className="muted">{l.preferSubsections}</p>}
      {available.some(({ inferredGrade }) => inferredGrade) && <p className="muted">{l.rootGrade}</p>}
      {extra.length > 0 && <ExtraSources labels={l} files={extra} ready={ready} included={included}
        onAdd={(path, kind) => { setIncluded({ ...included, [path]: kind }); clearResult(); }} />}
      {ready && <>
        <h3>{l.selected}</h3>
        {!available.length && !Object.keys(included).length && <p>{l.noFiles}</p>}
        <ul className="github-import-files">
          {available.map(({ path, url, kind }) => <li key={path}>
            <label className="github-import-check"><input type="checkbox" checked={!excluded.includes(path)} aria-label={path}
              onChange={(event) => { setExcluded(event.target.checked ? excluded.filter((item) => item !== path) : [...excluded, path]); clearResult(); }} />{l[kind]}</label>
            <a href={url} target="_blank" rel="noreferrer">{path}</a>
          </li>)}
          {Object.entries(included).map(([path, kind]) => <li key={path}>
            <Button size="sm" variant="ghost" onClick={() => { setIncluded(Object.fromEntries(Object.entries(included).filter(([item]) => item !== path))); clearResult(); }}>{l.remove}</Button>
            <span>{l[kind]} <a href={sourceFiles.find((file) => file.path === path)?.url} target="_blank" rel="noreferrer">{path}</a></span>
          </li>)}
        </ul>
        <h3>{l.destination}</h3>
        <div className="field-grid">
          <label>{l.destinationSubject}<select aria-label={l.destinationSubject} value={subject?.id ?? 'new'}
            onChange={(event) => { setSubjectChoice(event.target.value); setTopicChoice(''); clearResult(); }}>
            <option value="new">{l.newSubject}</option>{catalog.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select></label>
          <label>{l.destinationTopic}<select aria-label={l.destinationTopic} value={topic?.id ?? 'new'} onChange={(event) => { setTopicChoice(event.target.value); clearResult(); }}>
            <option value="new">{l.newTopic}</option>{subject?.topics.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select></label>
          {!subject && <label>{l.subjectName}<input maxLength={120} value={subjectName ?? proposedSubject}
            onChange={(event) => { setSubjectName(event.target.value); clearResult(); }} /></label>}
          {!subject && <label><span>{lang === 'en' ? 'School grade' : 'အတန်း'}</span><select value={newSchoolGrade}
            onChange={(event) => { setNewSchoolGrade(event.target.value as SchoolGrade | ''); clearResult(); }}>
            <option value="">{lang === 'en' ? 'Optional' : 'ရွေးချယ်နိုင်'}</option>
            <option value="G10">Grade 10</option>
            <option value="G11">Grade 11</option>
            <option value="G12">Grade 12</option>
          </select></label>}
          {!subject && <label><span>{lang === 'en' ? 'Curriculum subject' : 'သင်ရိုး ဘာသာရပ်'}</span><select value={newCurriculumSubject}
            onChange={(event) => { setNewCurriculumSubject(event.target.value as CurriculumSubject | ''); clearResult(); }}>
            <option value="">{lang === 'en' ? 'Optional' : 'ရွေးချယ်နိုင်'}</option>
            {(['MYANMAR', 'ENGLISH', 'MATHEMATICS', 'PHYSICS', 'CHEMISTRY', 'BIOLOGY', 'ECONOMICS'] as const).map((sub) =>
              <option key={sub} value={sub}>{sub}</option>)}
          </select></label>}
          {!topic && <label>{l.topicName}<input maxLength={120} value={topicName ?? proposedTopic}
            onChange={(event) => { setTopicName(event.target.value); clearResult(); }} /></label>}
        </div>
        {(!subject || !topic) && !canCatalog && <p className="muted">{l.catalogPermission}</p>}
        <div><Button onClick={loadPreview} disabled={!selected.length || (!subject && !(subjectName ?? proposedSubject).trim()) ||
          (!topic && !(topicName ?? proposedTopic).trim())}>{l.preview}</Button></div>
      </>}
    </fieldset>}
    {busy && <p role="status">{busy}</p>}
    {error && <p className="error" role="alert">{error}</p>}
    {preview && <section className="inline-box stack" aria-labelledby="github-import-preview">
      <h3 id="github-import-preview" tabIndex={-1}>{l.previewTitle}</h3>
      {competition ? <details><summary>{l.reports}</summary><ImportReport report={preview} labels={l} onQuestion={onQuestion} /></details>
        : <ImportReport report={preview} labels={l} onQuestion={onQuestion} />}
      {preview.questions && preview.questions.length > 0 && <fieldset className="stack" disabled={!!busy}>
        <legend>{l.chooseQuestions}</legend>
        <div className="actions">
          <Button variant="outline" onClick={() => setChosen(preview.questions!.slice(0, 250).map(positionKey))}>{l.selectQuestions}</Button>
          <Button variant="ghost" onClick={() => setChosen([])} disabled={!chosen.length}>{l.clearQuestions}</Button>
          <span className="muted" role="status">{chosen.length} {l.selectedQuestions}</span>
        </div>
        <ul className="github-import-files max-h-80 overflow-y-auto">
          {preview.questions.map((item) => {
            const key = positionKey(item);
            const checked = chosen.includes(key);
            return <li key={key}><label className="github-import-check">
              <input type="checkbox" checked={checked} disabled={!checked && chosen.length >= 250}
                onChange={() => setChosen((current) => checked ? current.filter((value) => value !== key) : [...current, key])} />
              <span>{item.prompt} <small className="muted">#{item.number}</small></span>
            </label></li>;
          })}
        </ul>
      </fieldset>}
      {!competition && preview.samples.length > 0 && <details className="stack"><summary>{l.samples}</summary>
        {preview.samples.map(({ path, number, input }) => <article key={path + number} className="github-import-example">
          <a href={preview.files.find((file) => file.path === path)?.url} target="_blank" rel="noreferrer">{path} #{number}</a>
          <RichText text={input.prompt} />
          <ol>{input.options.map(({ text, isCorrect }) => <li key={text}><div className="github-import-choice">
            <RichText text={text} />{isCorrect && <strong>{l.answer}</strong>}
          </div></li>)}</ol>
          {input.explanation ? <RichText text={input.explanation} /> : null}
        </article>)}
      </details>}
      {preview.blocked && <p role="alert" className="error">{preview.blocked}</p>}
      {catalogCreation && canCatalog && <label className="github-import-check"><input type="checkbox" checked={approve} disabled={!!busy}
        onChange={(event) => setApprove(event.target.checked)} />{l.approve}</label>}
      <div><Button disabled={!!busy || !preview.previewId || Boolean(catalogCreation && (!canCatalog || !approve)) ||
        Boolean(preview.questions?.length && !chosen.length)}
        onClick={confirm}>{l.confirm}</Button></div>
    </section>}
    {receipt && <section className="inline-box stack" aria-labelledby="github-import-receipt">
      <h3 id="github-import-receipt" tabIndex={-1}>{l.completed}</h3>
      {receipt.repeated && <p>{l.repeat}</p>}
      <ImportReport report={receipt} labels={l} onQuestion={onQuestion} />
      {receipt.createdItems.length > 0 && <details><summary>{l.createdItems}</summary><ul className="github-import-files">
        {receipt.createdItems.map(({ path, number, questionId }) => <li key={questionId}><button type="button" className="link-button"
          onClick={() => onQuestion(questionId)}>{path} #{number}</button></li>)}
      </ul></details>}
      <p>{superadmin || canDirectPublish ? l.superadminSubmitting : l.submitting}</p>
      {receipt.destination.topic.id && <div><Button variant="outline" onClick={() => onDrafts(receipt.destination.topic.id!)}>{l.drafts}</Button></div>}
    </section>}
    {(history.length > 0 || historyError) && <section className="stack" aria-labelledby="github-import-history">
      <h3 id="github-import-history">{l.history}</h3>
      {historyError && <p role="alert" className="error">{historyError}</p>}
      <ul className="github-import-files">{history.map((row) => <li key={row.id}>
        <span>{row.destination.subject.name} / {row.destination.topic.name} · {row.commit.slice(0, 12)} · {new Date(row.createdAt).toLocaleDateString(lang)} · {l.created} {row.counts.created}</span>
        <Button size="sm" variant="outline" disabled={!!busy} onClick={() => void run(l.previewing, async () => {
          setReceipt(await api<Receipt>(route + '/' + row.id)); setPreview(undefined);
          requestAnimationFrame(() => document.getElementById('github-import-receipt')?.focus());
        })}>{l.viewReceipt}</Button>
      </li>)}</ul>
    </section>}
  </section>;
}

function ExtraSources({ labels: l, files, included, ready, onAdd }: {
  labels: ImportLabels; files: Source[]; included: Record<string, Kind>; ready: boolean; onAdd: (path: string, kind: Kind) => void;
}) {
  const [filter, setFilter] = useState('');
  const [path, setPath] = useState('');
  const [kind, setKind] = useState<Kind>('other');
  const matches = files.filter((file) => !included[file.path] && file.path.toLowerCase().includes(filter.trim().toLowerCase()));
  const selected = matches.find((file) => file.path === path);
  return <details className="stack">
    <summary>{l.browse} ({files.length})</summary>
    {!ready && <p className="muted">{l.manualHelp}</p>}
    <div className="field-grid">
      <label>{l.search}<input type="search" value={filter} onChange={(event) => setFilter(event.target.value)} /></label>
      <label>{l.unspecified}<select value={selected?.path ?? ''} onChange={(event) => {
        const file = files.find((file) => file.path === event.target.value);
        setPath(file?.path ?? ''); setKind(file?.kind ?? 'other');
      }}><option value="">{l.choose}</option>{matches.map((file) => <option key={file.path}>{file.path}</option>)}</select></label>
      <label>{l.chooseKind}<select value={kind} disabled={selected?.kind !== 'other'}
        onChange={(event) => setKind(event.target.value as Kind)}>{kinds.map((kind) => <option key={kind} value={kind}>{l[kind]}</option>)}</select></label>
    </div>
    {selected && <p><a href={selected.url} target="_blank" rel="noreferrer">{selected.path}</a></p>}
    <Button size="sm" variant="outline" disabled={!ready || !selected} onClick={() => { onAdd(path, kind); setPath(''); }}>{l.add}</Button>
  </details>;
}

function ImportReport({ report, labels: l, onQuestion }: { report: Details; labels: ImportLabels; onQuestion: (id: string) => void }) {
  const countKeys = ['source', 'eligible', 'created', 'alreadyPresent', 'invalid', 'conflict', 'deferred', 'missingExplanation', 'fileErrors'] as const;
  return <>
    <p><strong>{report.destination.subject.name} / {report.destination.topic.name}</strong> ·
      {' '}<a href={report.repository + '/tree/' + report.commit} target="_blank" rel="noreferrer">{report.commit.slice(0, 12)}</a></p>
    <dl className="github-import-counts">{countKeys.filter((key) => key === 'eligible' ? !('createdItems' in report)
      : key === 'created' ? 'createdItems' in report : true).map((key) => <div key={key}>
      <dt>{key === 'source' ? l.sourceCount : l[key]}</dt><dd>{report.counts[key]}</dd>
    </div>)}</dl>
    <details open>
      <summary>{l.reports}</summary>
      <ul className="github-import-files">{report.files.map(({ path, url, kind, count, error }) => <li key={path}>
        <span>{l[kind]} · {count ?? l.fileErrors}</span><a href={url} target="_blank" rel="noreferrer">{path}</a>{error && <span className="error">{error}</span>}
      </li>)}</ul>
    </details>
    {report.issues.length > 0 && <details>
      <summary>{l.issues} ({report.issues.length})</summary>
      <ul className="github-import-files">{report.issues.map(({ path, number, category, reason, questionId }) => <li key={path + number + category}>
        <span><strong>{l[category]}</strong> · <a href={report.files.find((file) => file.path === path)?.url} target="_blank" rel="noreferrer">{path} #{number}</a></span>
        <span>{reason} {questionId && <button type="button" className="link-button" onClick={() => onQuestion(questionId)}>{l.question}</button>}</span>
      </li>)}</ul>
    </details>}
    <div><Button size="sm" variant="outline" onClick={() => downloadReport(report)}>{l.downloadReport}</Button></div>
  </>;
}
