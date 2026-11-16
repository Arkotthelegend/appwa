import { useState, type FormEvent } from 'react';
import { FolderTree, BookOpen, Tag, Plus, Edit3, Save, AlertCircle } from 'lucide-react';
import { api, message, type Subject } from './api';
import { Button } from './components/ui/button';
import { useI18n } from './i18n';

function NameForm({
  label,
  name = '',
  save,
}: {
  label: string;
  name?: string;
  save: (name: string) => Promise<void>;
}) {
  const { t } = useI18n();
  const [value, setValue] = useState(name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await save(value.trim());
      if (!name) setValue('');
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
      <Button
        variant="outline"
        size="sm"
        type="submit"
        disabled={busy || !value.trim() || value.trim() === name}
        className="gap-1.5 min-h-[2.6rem]"
      >
        <Save className="w-3.5 h-3.5" />
        <span>{t('saveBtn')}</span>
      </Button>
      {error && (
        <div className="w-full text-xs text-rose-600 flex items-center gap-1.5 mt-1" role="alert">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </form>
  );
}

export function Catalog({
  catalog,
  writable,
  reload,
}: {
  catalog: Subject[];
  writable: boolean;
  reload: () => Promise<void>;
}) {
  const { t } = useI18n();

  async function save(path: string, method: string, name: string) {
    await api(path, { method, body: { name } });
    await reload();
  }

  return (
    <section className="stack" aria-labelledby="catalog-title">
      <div className="section-head">
        <div className="flex items-center gap-2">
          <FolderTree className="w-5 h-5 text-blue-600" />
          <h2 id="catalog-title">{t('catalogTitle')}</h2>
        </div>
      </div>

      {writable && (
        <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-2xs">
          <h3 className="text-sm font-semibold text-slate-800 mb-2 flex items-center gap-2">
            <Plus className="w-4 h-4 text-blue-600" />
            <span>{t('newSubjectHeading')}</span>
          </h3>
          <NameForm label={t('subjectNameLabel')} save={(name) => save('/admin/subjects', 'POST', name)} />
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
            className="group bg-white rounded-xl border border-slate-200/90 shadow-2xs overflow-hidden transition-all"
            key={subject.id}
          >
            <summary className="p-4 font-semibold text-slate-800 cursor-pointer flex items-center justify-between hover:bg-slate-50/80 transition-colors list-none">
              <div className="flex items-center gap-2.5">
                <BookOpen className="w-4 h-4 text-blue-600" />
                <span className="text-base">{subject.name}</span>
                <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-medium">
                  {subject.topics.length} {t('topicsCountBadge')}
                </span>
              </div>
              <span className="text-xs text-blue-600 group-open:rotate-90 transition-transform">▸</span>
            </summary>

            <div className="p-4 pt-2 border-t border-slate-100 bg-slate-50/50 stack">
              {writable && (
                <div className="grid gap-3 p-3 bg-white rounded-lg border border-slate-200/70 mb-2">
                  <NameForm
                    key={subject.name}
                    label={t('editSubjectNameLabel')}
                    name={subject.name}
                    save={(name) => save('/admin/subjects/' + subject.id, 'PATCH', name)}
                  />
                  <NameForm
                    label={t('newTopicLabel')}
                    save={(name) => save('/admin/subjects/' + subject.id + '/topics', 'POST', name)}
                  />
                </div>
              )}

              <div className="grid gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  {t('includedTopics')}
                </span>
                {subject.topics.length === 0 ? (
                  <p className="text-xs text-slate-400">{t('noTopics')}</p>
                ) : (
                  subject.topics.map((topic) =>
                    writable ? (
                      <div key={topic.id + topic.name} className="p-2.5 bg-white rounded-lg border border-slate-200/70">
                        <NameForm
                          label={t('topicNameLabel')}
                          name={topic.name}
                          save={(name) => save('/admin/topics/' + topic.id, 'PATCH', name)}
                        />
                      </div>
                    ) : (
                      <div
                        key={topic.id}
                        className="flex items-center gap-2 p-2 bg-white rounded border border-slate-200/60 text-sm text-slate-700"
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
