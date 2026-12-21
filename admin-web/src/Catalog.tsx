import { useState, type FormEvent } from 'react';
import { BookOpen, Tag, Plus, Save, AlertCircle, AlertTriangle } from 'lucide-react';
import { api, message, type CurriculumSubject, type SchoolGrade, type Subject } from './api';
import { Button } from './components/ui/button';
import { useI18n } from './i18n';

const GRADES: SchoolGrade[] = ['G10', 'G11', 'G12'];
const CURRICULUM_SUBJECTS: CurriculumSubject[] = [
  'MYANMAR', 'ENGLISH', 'MATHEMATICS', 'PHYSICS', 'CHEMISTRY', 'BIOLOGY', 'ECONOMICS',
];

function SubjectForm({
  label,
  name = '',
  schoolGrade = '',
  sortOrder = 100,
  curriculumSubject = '',
  save,
}: {
  label: string;
  sortOrder?: number;
  name?: string;
  schoolGrade?: SchoolGrade | '';
  curriculumSubject?: CurriculumSubject | '';
  save: (payload: { name: string; sortOrder: number; schoolGrade: SchoolGrade | null; curriculumSubject: CurriculumSubject | null }) => Promise<void>;
}) {
  const { t, localize, lang } = useI18n();
  const [order, setOrder] = useState(String(sortOrder));
  const [value, setValue] = useState(name);
  const [grade, setGrade] = useState<SchoolGrade | ''>(schoolGrade);
  const [subjectKey, setSubjectKey] = useState<CurriculumSubject | ''>(curriculumSubject);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const partial = (Boolean(grade) && !subjectKey) || (!grade && Boolean(subjectKey));
  const unchanged = Number(order) === sortOrder && value.trim() === name && grade === schoolGrade && subjectKey === curriculumSubject;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (partial) {
      setError(localize('အတန်းနှင့် ဘာသာရပ် အမျိုးအစား နှစ်ခုလုံးကို ရွေးပါ။'));
      return;
    }
    setBusy(true);
    setError('');
    try {
      await save({
        name: value.trim(),
        sortOrder: Number(order),
        schoolGrade: grade || null,
        curriculumSubject: subjectKey || null,
      });
      if (!name) {
        setValue('');
        setOrder('100');
        setGrade('');
        setSubjectKey('');
      }
    } catch (failure) {
      setError(message(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="flex items-end gap-2.5 flex-wrap" onSubmit={submit}>
      <label className="flex-1 min-w-[14rem]">
        <span>{label}</span>
        <input
          required
          maxLength={120}
          value={value}
          placeholder={`${label}…`}
          onChange={(event) => setValue(event.target.value)}
        />
      </label>
      <label className="w-36">
        <span>{lang === 'en' ? 'Display order' : 'ပြသမည့်အစဉ်'}</span>
        <input type="number" min={0} max={9999} required value={order} onChange={event => setOrder(event.target.value)} />
      </label>
      <label className="min-w-[8.5rem]">
        <span>{localize('အတန်း')}</span>
        <select value={grade} onChange={(event) => setGrade(event.target.value as SchoolGrade | '')}>
          <option value="">{localize('မသတ်မှတ်ရသေး')}</option>
          {GRADES.map((g) => <option key={g} value={g}>{g.replace('G', 'Grade ')}</option>)}
        </select>
      </label>
      <label className="min-w-[10.5rem]">
        <span>{localize('သင်ရိုး ဘာသာရပ်')}</span>
        <select value={subjectKey} onChange={(event) => setSubjectKey(event.target.value as CurriculumSubject | '')}>
          <option value="">{localize('မသတ်မှတ်ရသေး')}</option>
          {CURRICULUM_SUBJECTS.map((sub) => <option key={sub} value={sub}>{sub}</option>)}
        </select>
      </label>
      <Button
        variant="outline"
        size="sm"
        type="submit"
        disabled={busy || !value.trim() || partial || unchanged}
        className="gap-1.5 min-h-[2.6rem]"
      >
        <Save className="w-3.5 h-3.5" />
        <span>{t('saveBtn')}</span>
      </Button>
      {error && (
        <div className="w-full text-xs text-rose-600 flex items-center gap-1.5 mt-1" role="alert">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{localize(error)}</span>
        </div>
      )}
    </form>
  );
}

function TopicForm({
  label,
  name = '',
  chapterNumber = null,
  save,
}: {
  label: string;
  name?: string;
  chapterNumber?: number | null;
  save: (name: string, chapterNumber: number | null) => Promise<void>;
}) {
  const { t, lang, localize } = useI18n();
  const [value, setValue] = useState(name);
  const [chapter, setChapter] = useState(chapterNumber?.toString() ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await save(value.trim(), chapter ? Number(chapter) : null);
      if (!name) {
        setValue('');
        setChapter('');
      }
    } catch (failure) {
      setError(message(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="flex items-end gap-2.5 flex-wrap" onSubmit={submit}>
      <label className="flex-1 min-w-[15rem]">
        <span>{label}</span>
        <input
          required
          maxLength={120}
          value={value}
          placeholder={`${label}…`}
          onChange={(event) => setValue(event.target.value)}
        />
      </label>
      <label>
        <span>{lang === 'my' ? 'အခန်းနံပါတ်' : 'Chapter number'}</span>
        <input type="number" min={1} max={999} value={chapter}
          onChange={(event) => setChapter(event.target.value)} />
      </label>
      <Button
        variant="outline"
        size="sm"
        type="submit"
        disabled={busy || !value.trim() || (value.trim() === name && chapter === (chapterNumber?.toString() ?? ''))}
        className="gap-1.5 min-h-[2.6rem]"
      >
        <Save className="w-3.5 h-3.5" />
        <span>{t('saveBtn')}</span>
      </Button>
      {error && (
        <div className="w-full text-xs text-rose-600 flex items-center gap-1.5 mt-1" role="alert">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{localize(error)}</span>
        </div>
      )}
    </form>
  );
}

export function Catalog({
  catalog,
  writable,
  reload,
  onOpenSubject,
}: {
  catalog: Subject[];
  writable: boolean;
  reload: () => Promise<void>;
  onOpenSubject?: (subjectId: string) => void;
}) {
  const { t, lang, localize } = useI18n();

  async function saveTopic(path: string, method: string, name: string, chapterNumber: number | null) {
    await api(path, { method, body: { name, chapterNumber } });
    await reload();
  }

  async function saveSubject(
    path: string,
    method: string,
    payload: { name: string; sortOrder: number; schoolGrade: SchoolGrade | null; curriculumSubject: CurriculumSubject | null },
  ) {
    await api(path, { method, body: payload });
    await reload();
  }

  const unmappedCount = catalog.filter((s) => !s.schoolGrade || !s.curriculumSubject).length;
  const slotMap = new Map<string, Subject>();
  for (const subject of catalog) {
    if (subject.schoolGrade && subject.curriculumSubject) {
      slotMap.set(`${subject.schoolGrade}:${subject.curriculumSubject}`, subject);
    }
  }
  const missingSlots = GRADES.flatMap((g) => CURRICULUM_SUBJECTS.filter((sub) => !slotMap.has(`${g}:${sub}`)).map((sub) => `${g.replace('G', 'Grade ')} ${sub}`));

  return (
    <section className="stack" aria-labelledby="catalog-title">
      <h2 id="catalog-title" className="sr-only">{t('catalogTitle')}</h2>

      <div className="register stack">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h3 className="text-sm font-semibold text-slate-800">
            {lang === 'en' ? 'Curriculum coverage (Grade 10–12 × 7 subjects)' : 'သင်ရိုး လွှမ်းခြုံမှု ဇယား (Grade 10–12 × ဘာသာ ၇ ခု)'}
          </h3>
          <span className="text-xs muted">
            {lang === 'en' ? 'Public / Ranked published questions (≥3 Ranked needed for Daily Exam)' : 'ပုံမှန် / ပြိုင်ပွဲ ထုတ်ဝေပြီး မေးခွန်းများ (Daily Exam အတွက် ပြိုင်ပွဲ ≥ ၃ ခု လိုအပ်သည်)'}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-left">
                <th className="py-1.5 pr-3 font-semibold">{lang === 'en' ? 'Subject' : 'ဘာသာရပ်'}</th>
                {GRADES.map((grade) => (
                  <th key={grade} className="py-1.5 px-2 font-semibold">{grade.replace('G', 'Grade ')}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {CURRICULUM_SUBJECTS.map((sub) => (
                <tr key={sub} className="border-b border-slate-100">
                  <td className="py-2 pr-3 font-medium text-slate-700">{sub}</td>
                  {GRADES.map((grade) => {
                    const matched = slotMap.get(`${grade}:${sub}`);
                    if (!matched) {
                      return (
                        <td key={grade} className="py-2 px-2">
                          <span className="inline-block px-2 py-0.5 rounded bg-amber-50 text-amber-700">
                            {lang === 'en' ? 'Unmapped' : 'မရှိသေး'}
                          </span>
                        </td>
                      );
                    }
                    const pub = matched.publishedPublicCount ?? 0;
                    const ranked = matched.publishedRankedCount ?? 0;
                    const ready = ranked >= 3;
                    return (
                      <td key={grade} className="py-2 px-2">
                        {onOpenSubject ? (
                          <button
                            type="button"
                            className={`text-left px-2 py-1 rounded border transition-colors ${ready ? 'border-emerald-200 bg-emerald-50/60 text-emerald-900 hover:bg-emerald-100/70' : 'border-amber-200 bg-amber-50/60 text-amber-900 hover:bg-amber-100/70'}`}
                            onClick={() => onOpenSubject(matched.id)}
                          >
                            <span className="font-semibold">{pub}</span>
                            <span className="muted"> / </span>
                            <span className="font-semibold">{ranked} R</span>
                          </button>
                        ) : (
                          <span>{pub} / {ranked} R</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {(unmappedCount > 0 || missingSlots.length > 0) && (
        <div className="draft-guidance flex items-start gap-2.5" role="status">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="text-xs space-y-1">
            {unmappedCount > 0 && (
              <p><strong>{localize('သင်ရိုး မသတ်မှတ်ရသေးသော ဘာသာရပ် {count} ခု ရှိနေပါသည်။', { count: unmappedCount })}</strong></p>
            )}
            {missingSlots.length > 0 && (
              <p className="muted">
                {localize('မပြည့်စုံသေးသော သင်ရိုးအကွက်များ')}: {missingSlots.slice(0, 7).join(', ')}
                {missingSlots.length > 7 ? ` (+${missingSlots.length - 7})` : ''}
              </p>
            )}
          </div>
        </div>
      )}

      {writable && (
        <div className="register">
          <h3 className="text-sm font-semibold text-slate-800 mb-2 flex items-center gap-2">
            <Plus className="w-4 h-4 text-blue-600" />
            <span>{t('newSubjectHeading')}</span>
          </h3>
          <SubjectForm
            label={t('subjectNameLabel')}
            save={(payload) => saveSubject('/admin/subjects', 'POST', payload)}
          />
        </div>
      )}

      {catalog.length === 0 && (
        <div className="p-8 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200">
          <BookOpen className="w-8 h-8 text-slate-300 mx-auto mb-2" />
          <p className="muted font-medium">{t('noSubjects')}</p>
        </div>
      )}

      <div className="grid gap-3">
        {catalog.map((subject) => (
          <details
            className="group catalog-entry p-0"
            key={subject.id}
          >
            <summary className="p-4 font-semibold text-slate-800 cursor-pointer flex items-center justify-between hover:bg-slate-50/80 transition-colors list-none">
              <div className="flex items-center flex-wrap min-w-0 gap-2.5">
                <BookOpen className="w-4 h-4 text-blue-600" aria-hidden="true" />
                <span className="text-base">{subject.name}</span>
                {subject.schoolGrade && subject.curriculumSubject ? (
                  <>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 font-medium">
                      {subject.schoolGrade.replace('G', 'Grade ')} · {subject.curriculumSubject}
                    </span>
                    {subject.applicability && (
                      <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-medium">
                        {subject.applicability}
                      </span>
                    )}
                  </>
                ) : (
                  <span className="text-xs px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 font-medium">
                    {localize('မသတ်မှတ်ရသေး')}
                  </span>
                )}
                <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-medium">
                  {subject.topics.length} {t('topicsCountBadge')}
                </span>
              </div>
              <span className="text-xs text-blue-600 group-open:rotate-90 transition-transform" aria-hidden="true">▸</span>
            </summary>

            <div className="p-4 pt-2 border-t border-slate-100 bg-slate-50/50 stack">
              {writable && (
                <div className="grid gap-3 p-3 bg-card rounded-lg border border-slate-200/70 mb-2">
                  <SubjectForm
                    sortOrder={subject.sortOrder ?? 100}
                    key={`${subject.sortOrder}:${subject.name}:${subject.schoolGrade ?? ''}:${subject.curriculumSubject ?? ''}`}
                    label={t('editSubjectNameLabel')}
                    name={subject.name}
                    schoolGrade={subject.schoolGrade ?? ''}
                    curriculumSubject={subject.curriculumSubject ?? ''}
                    save={(payload) => saveSubject('/admin/subjects/' + subject.id, 'PATCH', payload)}
                  />
                  <TopicForm
                    label={t('newTopicLabel')}
                    save={(name, chapter) => saveTopic('/admin/subjects/' + subject.id + '/topics', 'POST', name, chapter)}
                  />
                </div>
              )}

              <div className="grid gap-2">
                <span className="text-xs font-semibold text-slate-600">
                  {t('includedTopics')}
                </span>
                {subject.topics.length === 0 ? (
                  <p className="text-xs text-slate-600">{t('noTopics')}</p>
                ) : (
                  subject.topics.map((topic) =>
                    writable ? (
                      <div key={`${topic.id}:${topic.name}:${topic.chapterNumber ?? ''}`} className="p-2.5 bg-card rounded-lg border border-slate-200/70">
                        <TopicForm
                          label={t('topicNameLabel')}
                          name={topic.name}
                          chapterNumber={topic.chapterNumber}
                          save={(name, chapter) => saveTopic('/admin/topics/' + topic.id, 'PATCH', name, chapter)}
                        />
                      </div>
                    ) : (
                      <div
                        key={topic.id}
                        className="flex items-center gap-2 p-2 bg-card rounded border border-slate-200/60 text-sm text-slate-700"
                      >
                        <Tag className="w-3.5 h-3.5 text-slate-400" />
                        <span>{topic.name}</span>
                      </div>
                    )
                  )
                )}
              </div>
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}
