import { type FormEvent, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { GraduationCap } from 'lucide-react';
import { api, type User } from '../lib/api';
import { PageHeader } from '../components/PageHeader';

type Semester = { id: string; name: string; sortOrder: number };
type Course = { id: string; name: string; classId: string };

export function GradeCreatePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { id: editId } = useParams();
  const [searchParams] = useSearchParams();
  const isEdit = Boolean(editId);

  const [classes, setClasses] = useState<{ id: string; name: string }[]>([]);
  const [students, setStudents] = useState<User[]>([]);
  const [semesters, setSemesters] = useState<Semester[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [form, setForm] = useState({
    classId: searchParams.get('classId') ?? '',
    studentId: searchParams.get('studentId') ?? '',
    courseId: searchParams.get('courseId') ?? '',
    subject: '',
    score: '',
    letter: '',
    semesterId: searchParams.get('semesterId') ?? '',
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(!isEdit);

  const classCourses = useMemo(
    () => courses.filter((c) => c.classId === form.classId),
    [courses, form.classId],
  );

  const backTo = form.studentId
    ? `/grades/students/${form.studentId}${form.classId ? `?classId=${form.classId}` : ''}`
    : '/grades';

  useEffect(() => {
    Promise.all([
      api.classes.list(),
      api.users.list(),
      api.semesters.list(),
      api.courses.list(),
    ])
      .then(([c, u, s, coursesList]) => {
        setClasses(c);
        setStudents(u.filter((x) => x.role === 'STUDENT'));
        setSemesters(s);
        setCourses(
          coursesList.map((x) => ({
            id: x.id,
            name: x.name,
            classId: x.classId,
          })),
        );
      })
      .catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    if (!isEdit || !editId) return;
    api.grades
      .get(editId)
      .then((g) => {
        setForm({
          classId: g.classId,
          studentId: g.studentId,
          courseId: g.courseId ?? '',
          subject: g.subject,
          score: g.score != null ? String(g.score) : '',
          letter: g.letter ?? '',
          semesterId: g.semesterId ?? '',
        });
        setReady(true);
      })
      .catch((e) => {
        setError(e instanceof Error ? e.message : 'Failed');
        setReady(true);
      });
  }, [isEdit, editId]);

  // Prefill subject from course when creating from sheet cell
  useEffect(() => {
    if (isEdit || form.subject || !form.courseId) return;
    const course = courses.find((c) => c.id === form.courseId);
    if (course) setForm((f) => ({ ...f, subject: course.name }));
  }, [courses, form.courseId, form.subject, isEdit]);

  function onCourseChange(courseId: string) {
    const course = classCourses.find((c) => c.id === courseId);
    setForm({
      ...form,
      courseId,
      subject: course?.name ?? form.subject,
    });
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const payload = {
        classId: form.classId,
        studentId: form.studentId,
        subject: form.subject,
        score: form.score ? Number(form.score) : undefined,
        letter: form.letter || undefined,
        semesterId: form.semesterId || undefined,
        courseId: form.courseId || undefined,
      };
      if (isEdit && editId) {
        await api.grades.update(editId, {
          subject: payload.subject,
          score: form.score === '' ? null : Number(form.score),
          letter: form.letter || null,
          semesterId: form.semesterId || null,
          courseId: form.courseId || null,
        });
      } else {
        await api.grades.create(payload);
      }
      navigate(backTo);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setBusy(false);
    }
  }

  async function onDelete() {
    if (!editId || !window.confirm(t('common.confirmDelete'))) return;
    setBusy(true);
    try {
      await api.grades.remove(editId);
      navigate(backTo);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
      setBusy(false);
    }
  }

  return (
    <div className="max-w-xl">
      <PageHeader
        title={isEdit ? t('grades.edit') : t('grades.create')}
        icon={GraduationCap}
        backTo={backTo}
        backLabel={t('grades.title')}
      />
      {error && <p className="es-error mb-4">{error}</p>}
      {!ready ? (
        <p className="es-muted">{t('common.loading')}</p>
      ) : (
        <form
          onSubmit={onSubmit}
          className="es-card p-5 grid gap-3 sm:grid-cols-2"
        >
          <label className="text-sm sm:col-span-2">
            <span className="es-label">{t('classes.classCol')}</span>
            <select
              className="mt-1 w-full es-input"
              value={form.classId}
              onChange={(e) =>
                setForm({
                  ...form,
                  classId: e.target.value,
                  courseId: '',
                })
              }
              required
              disabled={isEdit}
            >
              <option value="">—</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm sm:col-span-2">
            <span className="es-label">{t('common.student')}</span>
            <select
              className="mt-1 w-full es-input"
              value={form.studentId}
              onChange={(e) =>
                setForm({ ...form, studentId: e.target.value })
              }
              required
              disabled={isEdit}
            >
              <option value="">—</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.firstName} {s.lastName}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm sm:col-span-2">
            <span className="es-label">{t('nav.semesters')}</span>
            <select
              className="mt-1 w-full es-input"
              value={form.semesterId}
              onChange={(e) =>
                setForm({ ...form, semesterId: e.target.value })
              }
            >
              <option value="">{t('grades.noSemester')}</option>
              {semesters.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm sm:col-span-2">
            <span className="es-label">{t('courses.title')}</span>
            <select
              className="mt-1 w-full es-input"
              value={form.courseId}
              onChange={(e) => onCourseChange(e.target.value)}
            >
              <option value="">—</option>
              {classCourses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="es-label">{t('grades.subject')}</span>
            <input
              className="mt-1 w-full es-input"
              value={form.subject}
              onChange={(e) => setForm({ ...form, subject: e.target.value })}
              required
            />
          </label>
          <label className="text-sm">
            <span className="es-label">{t('grades.score')}</span>
            <input
              className="mt-1 w-full es-input"
              type="number"
              step="any"
              value={form.score}
              onChange={(e) => setForm({ ...form, score: e.target.value })}
            />
          </label>
          <label className="text-sm sm:col-span-2">
            <span className="es-label">{t('grades.letter')}</span>
            <input
              className="mt-1 w-full es-input"
              value={form.letter}
              onChange={(e) => setForm({ ...form, letter: e.target.value })}
            />
          </label>
          <div className="sm:col-span-2 flex flex-wrap gap-2 pt-2">
            <button type="submit" className="es-btn" disabled={busy}>
              {busy ? t('common.loading') : t('common.save')}
            </button>
            <button
              type="button"
              className="es-btn es-btn--ghost"
              onClick={() => navigate(backTo)}
            >
              {t('common.cancel')}
            </button>
            {isEdit && (
              <button
                type="button"
                className="es-btn es-btn--ghost ms-auto text-[color:var(--brand-secondary)]"
                onClick={onDelete}
                disabled={busy}
              >
                {t('common.delete')}
              </button>
            )}
          </div>
        </form>
      )}
    </div>
  );
}
