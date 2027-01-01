import { X } from 'lucide-react';
import type { CurriculumSubject, SchoolGrade, Subject } from './api';
import { Button } from './components/ui/button';
import { useI18n } from './i18n';
import {
  CURRICULUM_SUBJECT_LABELS,
  CURRICULUM_SUBJECT_ORDER,
  EFFECTIVE_TYPE_ORDER,
  isEnglishSubject,
  sortNatural,
  type EffectiveQuestionType,
} from './questionFormat';

const OTHER_SUBJECT_KEY = '__OTHER__';
const GRADES: readonly SchoolGrade[] = ['G10', 'G11', 'G12'];

function sumTopics(subjects: Subject[]): number {
  let total = 0;
  for (const subject of subjects) {
    for (const topic of subject.topics) {
      total += topic.questionCount ?? 0;
    }
  }
  return total;
}

function sumTypeCounts(topics: Subject['topics']): Record<EffectiveQuestionType, number> {
  const counts: Record<EffectiveQuestionType, number> = {
    SINGLE_CHOICE: 0,
    FILL_BLANK: 0,
    TRUE_FALSE: 0,
    MULTIPLE_CHOICE: 0,
  };
  for (const topic of topics) {
    if (!topic.typeCounts) continue;
    counts.SINGLE_CHOICE += topic.typeCounts.SINGLE_CHOICE ?? 0;
    counts.FILL_BLANK += topic.typeCounts.FILL_BLANK ?? 0;
    counts.TRUE_FALSE += topic.typeCounts.TRUE_FALSE ?? 0;
    counts.MULTIPLE_CHOICE += topic.typeCounts.MULTIPLE_CHOICE ?? 0;
  }
  return counts;
}

export function QuestionHierarchyBrowser({
  catalog,
  filters,
  disabled,
  onChange,
}: {
  catalog: Subject[];
  filters: Record<string, string>;
  disabled: boolean;
  onChange: (patch: Record<string, string | undefined>) => void;
}) {
  const { t, lang, effectiveTypeLabel } = useI18n();
  const number = new Intl.NumberFormat(lang === 'my' ? 'my-MM' : 'en-US');

  const selectedSubject = filters.subjectId ? catalog.find((s) => s.id === filters.subjectId) : undefined;
  const activeCurriculumSubject =
    filters.curriculumSubject ||
    selectedSubject?.curriculumSubject ||
    (selectedSubject ? OTHER_SUBJECT_KEY : '');
  const activeGrade = filters.schoolGrade || selectedSubject?.schoolGrade || '';
  const activeType = (filters.type as EffectiveQuestionType | undefined) || undefined;
  const activeSubsection = filters.subsection || '';
  const activeBank = filters.bank || '';

  const mappedByCurriculum = new Map<CurriculumSubject, Subject[]>();
  const unmappedSubjects: Subject[] = [];
  for (const subject of catalog) {
    if (subject.curriculumSubject && subject.schoolGrade) {
      const list = mappedByCurriculum.get(subject.curriculumSubject) ?? [];
      list.push(subject);
      mappedByCurriculum.set(subject.curriculumSubject, list);
    } else {
      unmappedSubjects.push(subject);
    }
  }

  const availableCurriculumSubjects = CURRICULUM_SUBJECT_ORDER.filter((key) => mappedByCurriculum.has(key));
  const subjectsInActiveGroup = activeCurriculumSubject === OTHER_SUBJECT_KEY
    ? unmappedSubjects
    : activeCurriculumSubject
      ? (mappedByCurriculum.get(activeCurriculumSubject as CurriculumSubject) ?? [])
      : catalog;

  const gradeSubjects = activeCurriculumSubject && activeCurriculumSubject !== OTHER_SUBJECT_KEY
    ? GRADES.flatMap((grade) => {
        const match = subjectsInActiveGroup.find((s) => s.schoolGrade === grade);
        return match ? [{ grade, subject: match }] : [];
      })
    : [];

  const resolvedSubject = selectedSubject ?? (
    activeCurriculumSubject && activeCurriculumSubject !== OTHER_SUBJECT_KEY && activeGrade
      ? subjectsInActiveGroup.find((s) => s.schoolGrade === activeGrade)
      : undefined
  );
  const englishScope = activeCurriculumSubject === 'ENGLISH' || isEnglishSubject(resolvedSubject);

  const sortedTopics = resolvedSubject
    ? [...resolvedSubject.topics].sort((a, b) => {
        const ca = a.chapterNumber ?? Number.MAX_SAFE_INTEGER;
        const cb = b.chapterNumber ?? Number.MAX_SAFE_INTEGER;
        if (ca !== cb) return ca - cb;
        return a.name.localeCompare(b.name, 'en', { numeric: true });
      })
    : [];
  const selectedTopic = resolvedSubject?.topics.find((topic) => topic.id === filters.topicId);

  const scopedTopics = selectedTopic
    ? [selectedTopic]
    : resolvedSubject
      ? resolvedSubject.topics
      : subjectsInActiveGroup.flatMap((s) => s.topics);

  const scopedTypeCounts = sumTypeCounts(scopedTopics);
  const totalInScope = activeType ? scopedTypeCounts[activeType] : (
    scopedTopics.reduce((sum, topic) => sum + (topic.questionCount ?? 0), 0)
  );
  const totalAllForType = scopedTopics.reduce((sum, topic) => sum + (topic.questionCount ?? 0), 0);
  const totalCatalogCount = sumTopics(catalog);
  const hasStats = catalog.some((s) => s.topics.some((topic) => topic.questionCount !== undefined));

  const visibleSubsections = selectedTopic
    ? sortNatural(
        activeType && selectedTopic.subsectionsByType
          ? (selectedTopic.subsectionsByType[activeType] ?? [])
          : (selectedTopic.subsections ?? []),
      )
    : [];

  const visibleTypes = EFFECTIVE_TYPE_ORDER.filter((type) =>
    type !== 'MULTIPLE_CHOICE' || scopedTypeCounts.MULTIPLE_CHOICE > 0 || activeType === 'MULTIPLE_CHOICE',
  );

  const breadcrumbs: string[] = [];
  if (activeCurriculumSubject === OTHER_SUBJECT_KEY) {
    breadcrumbs.push(t('browseOtherSubjects'));
  } else if (activeCurriculumSubject && activeCurriculumSubject in CURRICULUM_SUBJECT_LABELS) {
    breadcrumbs.push(CURRICULUM_SUBJECT_LABELS[activeCurriculumSubject as CurriculumSubject][lang]);
  }
  if (activeGrade) {
    breadcrumbs.push(activeGrade.replace('G', 'Grade '));
  } else if (activeCurriculumSubject === OTHER_SUBJECT_KEY && resolvedSubject) {
    breadcrumbs.push(resolvedSubject.name);
  }
  if (selectedTopic) breadcrumbs.push(selectedTopic.name);
  if (activeType) breadcrumbs.push(effectiveTypeLabel(activeType, englishScope));
  if (activeSubsection) breadcrumbs.push(activeSubsection);

  const hasHierarchyFilter = Boolean(
    activeCurriculumSubject || activeGrade || filters.subjectId || filters.topicId || activeType || activeSubsection || activeBank,
  );

  return (
    <div className="hierarchy-browser" aria-label={t('questionRegisterTitle')}>
      {/* 1. Subject */}
      {catalog.length > 0 && (
        <div className="hierarchy-row">
          <span className="hierarchy-label">{t('browseSubjectLabel')}</span>
          <div className="hierarchy-pills" role="group" aria-label={t('browseSubjectLabel')}>
            <button
              type="button"
              className="hierarchy-pill"
              disabled={disabled}
              aria-pressed={!activeCurriculumSubject}
              onClick={() => onChange({
                curriculumSubject: undefined,
                schoolGrade: undefined,
                subjectId: undefined,
                topicId: undefined,
                subsection: undefined,
              })}
            >
              <span>{t('allOption')}</span>
              {hasStats && <span className="hierarchy-count">{number.format(totalCatalogCount)}</span>}
            </button>
            {availableCurriculumSubjects.map((key) => {
              const count = sumTopics(mappedByCurriculum.get(key) ?? []);
              return (
                <button
                  key={key}
                  type="button"
                  className="hierarchy-pill"
                  disabled={disabled}
                  aria-pressed={activeCurriculumSubject === key}
                  onClick={() => onChange({
                    curriculumSubject: key,
                    schoolGrade: undefined,
                    subjectId: undefined,
                    topicId: undefined,
                    subsection: undefined,
                  })}
                >
                  <span>{CURRICULUM_SUBJECT_LABELS[key][lang]}</span>
                  {hasStats && <span className="hierarchy-count">{number.format(count)}</span>}
                </button>
              );
            })}
            {unmappedSubjects.length > 0 && (
              <button
                type="button"
                className="hierarchy-pill"
                disabled={disabled}
                aria-pressed={activeCurriculumSubject === OTHER_SUBJECT_KEY}
                onClick={() => onChange({
                  curriculumSubject: OTHER_SUBJECT_KEY,
                  schoolGrade: undefined,
                  subjectId: undefined,
                  topicId: undefined,
                  subsection: undefined,
                })}
              >
                <span>{t('browseOtherSubjects')}</span>
                {hasStats && <span className="hierarchy-count">{number.format(sumTopics(unmappedSubjects))}</span>}
              </button>
            )}
          </div>
        </div>
      )}

      {/* 2. Grade (or unmapped subject name) */}
      {activeCurriculumSubject && activeCurriculumSubject !== OTHER_SUBJECT_KEY && gradeSubjects.length > 0 && (
        <div className="hierarchy-row">
          <span className="hierarchy-label">{t('browseGradeLabel')}</span>
          <div className="hierarchy-pills" role="group" aria-label={t('browseGradeLabel')}>
            <button
              type="button"
              className="hierarchy-pill"
              disabled={disabled}
              aria-pressed={!activeGrade && !filters.subjectId}
              onClick={() => onChange({
                schoolGrade: undefined,
                subjectId: undefined,
                topicId: undefined,
                subsection: undefined,
              })}
            >
              <span>{t('allOption')}</span>
              {hasStats && <span className="hierarchy-count">{number.format(sumTopics(subjectsInActiveGroup))}</span>}
            </button>
            {gradeSubjects.map(({ grade, subject }) => (
              <button
                key={grade}
                type="button"
                className="hierarchy-pill"
                disabled={disabled}
                aria-pressed={activeGrade === grade || filters.subjectId === subject.id}
                onClick={() => onChange({
                  curriculumSubject: activeCurriculumSubject,
                  schoolGrade: grade,
                  subjectId: subject.id,
                  topicId: undefined,
                  subsection: undefined,
                })}
              >
                <span>{grade.replace('G', 'Grade ')}</span>
                {hasStats && <span className="hierarchy-count">{number.format(sumTopics([subject]))}</span>}
              </button>
            ))}
          </div>
        </div>
      )}

      {activeCurriculumSubject === OTHER_SUBJECT_KEY && unmappedSubjects.length > 0 && (
        <div className="hierarchy-row">
          <span className="hierarchy-label">{t('browseSubjectLabel')}</span>
          <div className="hierarchy-pills" role="group" aria-label={t('browseOtherSubjects')}>
            <button
              type="button"
              className="hierarchy-pill"
              disabled={disabled}
              aria-pressed={!filters.subjectId}
              onClick={() => onChange({ subjectId: undefined, topicId: undefined, subsection: undefined })}
            >
              <span>{t('allOption')}</span>
            </button>
            {unmappedSubjects.map((subject) => (
              <button
                key={subject.id}
                type="button"
                className="hierarchy-pill"
                disabled={disabled}
                aria-pressed={filters.subjectId === subject.id}
                onClick={() => onChange({
                  curriculumSubject: OTHER_SUBJECT_KEY,
                  schoolGrade: undefined,
                  subjectId: subject.id,
                  topicId: undefined,
                  subsection: undefined,
                })}
              >
                <span>{subject.name}</span>
                {hasStats && <span className="hierarchy-count">{number.format(sumTopics([subject]))}</span>}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 3. Chapter / Topic */}
      {resolvedSubject && sortedTopics.length > 0 && (
        <div className="hierarchy-row">
          <span className="hierarchy-label">{t('browseChapterLabel')}</span>
          <div className="hierarchy-pills" role="group" aria-label={t('browseChapterLabel')}>
            <button
              type="button"
              className="hierarchy-pill"
              disabled={disabled}
              aria-pressed={!filters.topicId}
              onClick={() => onChange({ topicId: undefined, subsection: undefined })}
            >
              <span>{t('allOption')}</span>
              {hasStats && <span className="hierarchy-count">{number.format(sumTopics([resolvedSubject]))}</span>}
            </button>
            {sortedTopics.map((topic) => (
              <button
                key={topic.id}
                type="button"
                className="hierarchy-pill"
                disabled={disabled}
                aria-pressed={filters.topicId === topic.id}
                onClick={() => onChange({
                  curriculumSubject: activeCurriculumSubject || undefined,
                  schoolGrade: activeGrade || undefined,
                  subjectId: resolvedSubject.id,
                  topicId: topic.id,
                  subsection: undefined,
                })}
              >
                <span>{topic.name}</span>
                {topic.questionCount !== undefined && (
                  <span className="hierarchy-count">{number.format(topic.questionCount)}</span>
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 4. Question Type */}
      <div className="hierarchy-row">
        <span className="hierarchy-label">{t('browseTypeLabel')}</span>
        <div className="hierarchy-pills" role="group" aria-label={t('browseTypeLabel')}>
          <button
            type="button"
            className="hierarchy-pill"
            disabled={disabled}
            aria-pressed={!activeType}
            onClick={() => onChange({ type: undefined })}
          >
            <span>{t('allOption')}</span>
            {hasStats && <span className="hierarchy-count">{number.format(totalAllForType)}</span>}
          </button>
          {visibleTypes.map((type) => {
            const count = scopedTypeCounts[type];
            return (
              <button
                key={type}
                type="button"
                className={`hierarchy-pill${type === 'FILL_BLANK' ? ' is-fill-blank' : ''}`}
                disabled={disabled}
                aria-pressed={activeType === type}
                onClick={() => {
                  const nextSub = activeSubsection && selectedTopic?.subsectionsByType?.[type]?.includes(activeSubsection)
                    ? activeSubsection
                    : undefined;
                  onChange({ type, subsection: nextSub });
                }}
              >
                <span>{effectiveTypeLabel(type, englishScope)}</span>
                {hasStats && <span className="hierarchy-count">{number.format(count)}</span>}
              </button>
            );
          })}
        </div>
      </div>

      {/* 5. Subsection */}
      {selectedTopic && visibleSubsections.length > 0 && (
        <div className="hierarchy-row">
          <span className="hierarchy-label">{t('browseSubsectionLabel')}</span>
          <div className="hierarchy-pills" role="group" aria-label={t('browseSubsectionLabel')}>
            <button
              type="button"
              className="hierarchy-pill"
              disabled={disabled}
              aria-pressed={!activeSubsection}
              onClick={() => onChange({ subsection: undefined })}
            >
              <span>{t('allOption')}</span>
            </button>
            {visibleSubsections.map((sub) => (
              <button
                key={sub}
                type="button"
                className="hierarchy-pill"
                disabled={disabled}
                aria-pressed={activeSubsection === sub}
                onClick={() => onChange({ subsection: sub })}
              >
                <span>{sub}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Active path summary */}
      {hasHierarchyFilter && (
        <div className="hierarchy-breadcrumb">
          <div className="flex items-center gap-2 flex-wrap min-w-0">
            {breadcrumbs.length > 0 && (
              <span className="text-xs font-medium text-slate-600">
                {breadcrumbs.join(' › ')}
                {hasStats && <span className="ml-1.5 text-slate-500">({number.format(totalInScope)})</span>}
              </span>
            )}
            {activeBank && (
              <button
                type="button"
                className="hierarchy-chip-dismiss"
                disabled={disabled}
                onClick={() => onChange({ bank: undefined })}
              >
                <span>{activeBank === 'RANKED' ? t('rankedBankBadge') : 'Public'}</span>
                <X className="w-3 h-3" aria-hidden="true" />
              </button>
            )}
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={disabled}
            onClick={() => onChange({
              curriculumSubject: undefined,
              schoolGrade: undefined,
              subjectId: undefined,
              topicId: undefined,
              type: undefined,
              subsection: undefined,
              bank: undefined,
            })}
            className="gap-1 text-xs h-7 px-2"
          >
            <X className="w-3 h-3" aria-hidden="true" />
            <span>{t('clearPathBtn')}</span>
          </Button>
        </div>
      )}
    </div>
  );
}
