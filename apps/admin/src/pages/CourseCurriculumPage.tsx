import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { BookOpen, Pencil, Plus } from 'lucide-react';
import { api } from '../lib/api';
import { PageHeader } from '../components/PageHeader';

type Lesson = {
  id: string;
  chapterId: string;
  title: string;
  description: string;
  sortOrder: number;
};

type Chapter = {
  id: string;
  title: string;
  sortOrder: number;
  sectionCourseIds?: string[];
  sections?: { courseId: string; classId: string; label: string }[];
  lessons: Lesson[];
};

type SiblingCourse = { id: string; classId: string; label: string };

export function CourseCurriculumPage() {
  const { t } = useTranslation();
  const { id = '' } = useParams();
  const [courseName, setCourseName] = useState('');
  const [classLabel, setClassLabel] = useState('');
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [siblingCourses, setSiblingCourses] = useState<SiblingCourse[]>([]);
  const [selectedSectionIds, setSelectedSectionIds] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [newChapterTitle, setNewChapterTitle] = useState('');
  const [lessonDrafts, setLessonDrafts] = useState<
    Record<string, { title: string; description: string }>
  >({});

  const [editingChapterId, setEditingChapterId] = useState<string | null>(null);
  const [chapterTitleDraft, setChapterTitleDraft] = useState('');
  const [editingLessonId, setEditingLessonId] = useState<string | null>(null);
  const [lessonEditDraft, setLessonEditDraft] = useState({
    title: '',
    description: '',
  });

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError('');
    try {
      const course = await api.courses.get(id);
      setCourseName(course.name);
      const cls = course.class;
      const label = cls
        ? cls.group?.name
          ? `${cls.group.name} · ${cls.name}`
          : cls.name
        : '';
      setClassLabel(label);
      setChapters(course.chapters ?? []);
      const siblings =
        course.siblingCourses ??
        (course.siblingCourseIds ?? [id]).map((sid) => ({
          id: sid,
          classId: '',
          label: sid === id ? label || course.name : sid,
        }));
      setSiblingCourses(siblings);
      setSelectedSectionIds(siblings.map((s) => s.id));
    } catch (e) {
      setError(e instanceof Error ? e.message : t('common.error'));
      setChapters([]);
    } finally {
      setLoading(false);
    }
  }, [id, t]);

  useEffect(() => {
    void load();
  }, [load]);

  async function onAddChapter(e: FormEvent) {
    e.preventDefault();
    if (!id || !newChapterTitle.trim()) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = (await api.courses.addChapter(id, {
        title: newChapterTitle.trim(),
        sectionCourseIds: selectedSectionIds,
      })) as { appliedToCourseCount?: number };
      setNewChapterTitle('');
      const n = result.appliedToCourseCount ?? 1;
      if (n > 1) setNotice(t('courses.addedToSections', { count: n }));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setBusy(false);
    }
  }

  async function onSaveChapter(chapterId: string) {
    if (!chapterTitleDraft.trim()) return;
    setBusy(true);
    setError('');
    try {
      await api.courses.updateChapter(chapterId, {
        title: chapterTitleDraft.trim(),
      });
      setEditingChapterId(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setBusy(false);
    }
  }

  async function onAddLesson(chapterId: string, e: FormEvent) {
    e.preventDefault();
    const draft = lessonDrafts[chapterId];
    if (!draft?.title.trim()) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = (await api.courses.addLesson(chapterId, {
        title: draft.title.trim(),
        description: draft.description.trim() || undefined,
        sectionCourseIds: selectedSectionIds,
      })) as { appliedToCourseCount?: number };
      setLessonDrafts((prev) => ({
        ...prev,
        [chapterId]: { title: '', description: '' },
      }));
      const n = result.appliedToCourseCount ?? 1;
      if (n > 1) setNotice(t('courses.addedToSections', { count: n }));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setBusy(false);
    }
  }

  async function onSaveLesson(lessonId: string) {
    if (!lessonEditDraft.title.trim()) return;
    setBusy(true);
    setError('');
    try {
      await api.courses.updateLesson(lessonId, {
        title: lessonEditDraft.title.trim(),
        description: lessonEditDraft.description,
      });
      setEditingLessonId(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setBusy(false);
    }
  }

  function startEditChapter(ch: Chapter) {
    setEditingChapterId(ch.id);
    setChapterTitleDraft(ch.title);
    setEditingLessonId(null);
  }

  function startEditLesson(lesson: Lesson) {
    setEditingLessonId(lesson.id);
    setLessonEditDraft({
      title: lesson.title,
      description: lesson.description ?? '',
    });
    setEditingChapterId(null);
  }

  return (
    <div className="max-w-3xl">
      <PageHeader
        title={t('courses.curriculum')}
        subtitle={
          [courseName, classLabel].filter(Boolean).join(' · ') || undefined
        }
        icon={BookOpen}
        backTo="/courses"
        backLabel={t('courses.title')}
        actions={
          <Link
            to={`/courses/${id}/edit`}
            className="es-btn es-btn--ghost inline-flex items-center gap-1.5"
          >
            {t('courses.edit')}
          </Link>
        }
      />
      {error && <p className="es-error mb-4">{error}</p>}
      {notice && <p className="text-sm text-[color:var(--brand-primary)] mb-4">{notice}</p>}

      {loading ? (
        <p className="es-muted">{t('common.loading')}</p>
      ) : (
        <div className="space-y-4">
          <form onSubmit={onAddChapter} className="es-card p-4 space-y-3">
            <div className="flex flex-col sm:flex-row gap-2 sm:items-end">
              <label className="block text-sm flex-1">
                <span className="es-label">{t('courses.addChapter')}</span>
                <input
                  className="mt-1 w-full es-input"
                  value={newChapterTitle}
                  onChange={(e) => setNewChapterTitle(e.target.value)}
                  placeholder={t('courses.chapterTitle')}
                  required
                />
              </label>
              <button
                type="submit"
                className="es-btn inline-flex items-center gap-1.5 shrink-0"
                disabled={
                  busy ||
                  !newChapterTitle.trim() ||
                  selectedSectionIds.length === 0
                }
              >
                <Plus size={16} strokeWidth={2.5} />
                {t('courses.addChapter')}
              </button>
            </div>
            {siblingCourses.length > 1 && (
              <div className="space-y-1.5">
                <div className="es-label text-xs">{t('courses.sectionsLabel')}</div>
                <div className="flex flex-wrap items-center gap-1.5 min-h-[2.25rem] px-2 py-1.5 rounded-md border border-[color:var(--line)] bg-[color:var(--surface)]">
                  {selectedSectionIds.map((sid) => {
                    const s = siblingCourses.find((x) => x.id === sid);
                    return (
                      <span
                        key={sid}
                        className="inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full bg-[color:var(--soft-bg)] border border-[color:var(--line)]"
                      >
                        {s?.label || sid}
                        {selectedSectionIds.length > 1 && (
                          <button
                            type="button"
                            className="opacity-60 hover:opacity-100"
                            aria-label={t('common.cancel')}
                            onClick={() =>
                              setSelectedSectionIds((prev) =>
                                prev.filter((x) => x !== sid),
                              )
                            }
                          >
                            ×
                          </button>
                        )}
                      </span>
                    );
                  })}
                  {siblingCourses.some((s) => !selectedSectionIds.includes(s.id)) && (
                    <select
                      className="es-input text-xs py-1 px-2 w-auto min-w-[8rem]"
                      value=""
                      onChange={(e) => {
                        const v = e.target.value;
                        if (!v) return;
                        setSelectedSectionIds((prev) =>
                          prev.includes(v) ? prev : [...prev, v],
                        );
                      }}
                    >
                      <option value="">{t('courses.addSection')}</option>
                      {siblingCourses
                        .filter((s) => !selectedSectionIds.includes(s.id))
                        .map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.label}
                          </option>
                        ))}
                    </select>
                  )}
                </div>
              </div>
            )}
          </form>

          {chapters.length === 0 ? (
            <p className="es-muted text-sm px-1">{t('courses.emptyChapters')}</p>
          ) : (
            chapters.map((ch) => {
              const draft = lessonDrafts[ch.id] ?? {
                title: '',
                description: '',
              };
              return (
                <section key={ch.id} className="es-card overflow-hidden">
                  <div className="px-4 py-3 border-b border-[color:var(--line)] flex flex-wrap items-center gap-2">
                    {editingChapterId === ch.id ? (
                      <>
                        <input
                          className="es-input text-sm flex-1 min-w-[12rem]"
                          value={chapterTitleDraft}
                          onChange={(e) => setChapterTitleDraft(e.target.value)}
                          autoFocus
                        />
                        <button
                          type="button"
                          className="es-btn text-xs py-1.5 px-2.5"
                          disabled={busy}
                          onClick={() => void onSaveChapter(ch.id)}
                        >
                          {t('common.save')}
                        </button>
                        <button
                          type="button"
                          className="es-btn es-btn--ghost text-xs py-1.5 px-2.5"
                          onClick={() => setEditingChapterId(null)}
                        >
                          {t('common.cancel')}
                        </button>
                      </>
                    ) : (
                      <>
                        <h2 className="font-semibold text-sm flex-1 min-w-0">
                          <span className="es-muted font-normal mr-2">
                            {ch.sortOrder + 1}.
                          </span>
                          {ch.title}
                        </h2>
                        <span className="es-muted text-xs">
                          {t('courses.lessonCount', {
                            count: ch.lessons.length,
                          })}
                        </span>
                        <button
                          type="button"
                          className="inline-flex items-center gap-1 text-xs font-medium text-[color:var(--brand-primary)]"
                          onClick={() => startEditChapter(ch)}
                        >
                          <Pencil size={13} />
                          {t('common.edit')}
                        </button>
                      </>
                    )}
                  </div>

                  <ul className="divide-y divide-[color:var(--line)]">
                    {ch.lessons.map((lesson) => (
                      <li key={lesson.id} className="px-4 py-3">
                        {editingLessonId === lesson.id ? (
                          <div className="space-y-2">
                            <input
                              className="es-input text-sm w-full"
                              value={lessonEditDraft.title}
                              onChange={(e) =>
                                setLessonEditDraft((d) => ({
                                  ...d,
                                  title: e.target.value,
                                }))
                              }
                              placeholder={t('courses.lessonTitle')}
                              autoFocus
                            />
                            <textarea
                              className="es-input text-sm w-full min-h-[72px]"
                              value={lessonEditDraft.description}
                              onChange={(e) =>
                                setLessonEditDraft((d) => ({
                                  ...d,
                                  description: e.target.value,
                                }))
                              }
                              placeholder={t('courses.lessonDescription')}
                            />
                            <div className="flex gap-2">
                              <button
                                type="button"
                                className="es-btn text-xs py-1.5 px-2.5"
                                disabled={busy}
                                onClick={() => void onSaveLesson(lesson.id)}
                              >
                                {t('common.save')}
                              </button>
                              <button
                                type="button"
                                className="es-btn es-btn--ghost text-xs py-1.5 px-2.5"
                                onClick={() => setEditingLessonId(null)}
                              >
                                {t('common.cancel')}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-start gap-3">
                            <div className="min-w-0 flex-1">
                              <div className="text-sm font-medium">
                                <span className="es-muted font-normal mr-1.5">
                                  {lesson.sortOrder + 1}.
                                </span>
                                {lesson.title}
                              </div>
                              {lesson.description ? (
                                <p className="es-muted text-xs mt-0.5 whitespace-pre-wrap">
                                  {lesson.description}
                                </p>
                              ) : null}
                            </div>
                            <button
                              type="button"
                              className="inline-flex items-center gap-1 text-xs font-medium text-[color:var(--brand-primary)] shrink-0"
                              onClick={() => startEditLesson(lesson)}
                            >
                              <Pencil size={13} />
                              {t('common.edit')}
                            </button>
                          </div>
                        )}
                      </li>
                    ))}
                    {ch.lessons.length === 0 && (
                      <li className="px-4 py-3 es-muted text-xs">
                        {t('courses.emptyLessons')}
                      </li>
                    )}
                  </ul>

                  <form
                    onSubmit={(e) => void onAddLesson(ch.id, e)}
                    className="px-4 py-3 border-t border-[color:var(--line)] bg-[color:var(--soft-bg)]/40 space-y-2"
                  >
                    <div className="text-xs font-medium es-muted">
                      {t('courses.addLesson')}
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        className="es-input text-sm flex-1"
                        value={draft.title}
                        onChange={(e) =>
                          setLessonDrafts((prev) => ({
                            ...prev,
                            [ch.id]: {
                              ...draft,
                              title: e.target.value,
                            },
                          }))
                        }
                        placeholder={t('courses.lessonTitle')}
                        required
                      />
                      <button
                        type="submit"
                        className="es-btn es-btn--ghost text-xs py-1.5 px-2.5 inline-flex items-center gap-1 shrink-0"
                        disabled={
                          busy ||
                          !draft.title.trim() ||
                          selectedSectionIds.length === 0
                        }
                      >
                        <Plus size={14} />
                        {t('courses.addLesson')}
                      </button>
                    </div>
                    <textarea
                      className="es-input text-sm w-full min-h-[56px]"
                      value={draft.description}
                      onChange={(e) =>
                        setLessonDrafts((prev) => ({
                          ...prev,
                          [ch.id]: {
                            ...draft,
                            description: e.target.value,
                          },
                        }))
                      }
                      placeholder={t('courses.lessonDescription')}
                    />
                    {siblingCourses.length > 1 && (
                      <div className="space-y-1">
                        <div className="text-xs font-medium es-muted">
                          {t('courses.sectionsLabel')}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 min-h-[2rem] px-2 py-1 rounded-md border border-[color:var(--line)] bg-[color:var(--surface)]">
                          {selectedSectionIds.map((sid) => {
                            const s = siblingCourses.find((x) => x.id === sid);
                            return (
                              <span
                                key={sid}
                                className="inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full bg-[color:var(--soft-bg)] border border-[color:var(--line)]"
                              >
                                {s?.label || sid}
                                {selectedSectionIds.length > 1 && (
                                  <button
                                    type="button"
                                    className="opacity-60 hover:opacity-100"
                                    onClick={() =>
                                      setSelectedSectionIds((prev) =>
                                        prev.filter((x) => x !== sid),
                                      )
                                    }
                                  >
                                    ×
                                  </button>
                                )}
                              </span>
                            );
                          })}
                          {siblingCourses.some(
                            (s) => !selectedSectionIds.includes(s.id),
                          ) && (
                            <select
                              className="es-input text-xs py-1 px-2 w-auto min-w-[8rem]"
                              value=""
                              onChange={(e) => {
                                const v = e.target.value;
                                if (!v) return;
                                setSelectedSectionIds((prev) =>
                                  prev.includes(v) ? prev : [...prev, v],
                                );
                              }}
                            >
                              <option value="">{t('courses.addSection')}</option>
                              {siblingCourses
                                .filter((s) => !selectedSectionIds.includes(s.id))
                                .map((s) => (
                                  <option key={s.id} value={s.id}>
                                    {s.label}
                                  </option>
                                ))}
                            </select>
                          )}
                        </div>
                      </div>
                    )}
                  </form>
                </section>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
