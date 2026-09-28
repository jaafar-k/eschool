import { type FormEvent, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api, type User } from '../lib/api';

type Grade = {
  id: string;
  subject: string;
  score?: number | null;
  letter?: string | null;
  datedAt: string;
  student?: { firstName: string; lastName: string };
  class?: { name: string };
  semester?: { id: string; name: string } | null;
};

type Semester = { id: string; name: string; sortOrder: number };

export function GradesPage() {
  const { t } = useTranslation();
  const [grades, setGrades] = useState<Grade[]>([]);
  const [classes, setClasses] = useState<{ id: string; name: string }[]>([]);
  const [students, setStudents] = useState<User[]>([]);
  const [semesters, setSemesters] = useState<Semester[]>([]);
  const [form, setForm] = useState({
    classId: '',
    studentId: '',
    subject: '',
    score: '',
    letter: '',
    semesterId: '',
  });
  const [error, setError] = useState('');

  async function load() {
    const [g, c, u, s] = await Promise.all([
      api.grades.list(),
      api.classes.list(),
      api.users.list(),
      api.semesters.list(),
    ]);
    setGrades(g as Grade[]);
    setClasses(c);
    setStudents(u.filter((x) => x.role === 'STUDENT'));
    setSemesters(s);
  }

  useEffect(() => {
    load().catch((e) => setError(e.message));
  }, []);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    try {
      await api.grades.create({
        classId: form.classId,
        studentId: form.studentId,
        subject: form.subject,
        score: form.score ? Number(form.score) : undefined,
        letter: form.letter || undefined,
        semesterId: form.semesterId || undefined,
      });
      setForm({
        classId: form.classId,
        studentId: '',
        subject: '',
        score: '',
        letter: '',
        semesterId: form.semesterId,
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    }
  }

  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-semibold">{t('grades.title')}</h1>
      {error && <p className="text-red-600 dark:text-red-400 text-sm">{error}</p>}

      <form
        onSubmit={onCreate}
        className="es-card p-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
      >
        <h2 className="sm:col-span-2 lg:col-span-3 font-medium">
          {t('grades.create')}
        </h2>
        <select
          className="es-input"
          value={form.classId}
          onChange={(e) => setForm({ ...form, classId: e.target.value })}
          required
        >
          <option value="">{t('classes.classCol')}</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          className="es-input"
          value={form.studentId}
          onChange={(e) => setForm({ ...form, studentId: e.target.value })}
          required
        >
          <option value="">Student</option>
          {students.map((s) => (
            <option key={s.id} value={s.id}>
              {s.firstName} {s.lastName}
            </option>
          ))}
        </select>
        <select
          className="es-input"
          value={form.semesterId}
          onChange={(e) => setForm({ ...form, semesterId: e.target.value })}
        >
          <option value="">{t('grades.noSemester')}</option>
          {semesters.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <input
          className="es-input"
          placeholder={t('grades.subject')}
          value={form.subject}
          onChange={(e) => setForm({ ...form, subject: e.target.value })}
          required
        />
        <input
          className="es-input"
          placeholder={t('grades.score')}
          value={form.score}
          onChange={(e) => setForm({ ...form, score: e.target.value })}
          type="number"
        />
        <input
          className="es-input"
          placeholder={t('grades.letter')}
          value={form.letter}
          onChange={(e) => setForm({ ...form, letter: e.target.value })}
        />
        <button type="submit" className="es-btn w-fit">
          {t('common.save')}
        </button>
      </form>

      <div className="es-table-wrap">
        <table className="w-full text-sm">
          <thead className="es-thead">
            <tr>
              <th className="px-4 py-3">Student</th>
              <th className="px-4 py-3">{t('grades.subject')}</th>
              <th className="px-4 py-3">{t('grades.score')}</th>
              <th className="px-4 py-3">{t('nav.semesters')}</th>
              <th className="px-4 py-3">{t('classes.classCol')}</th>
              <th className="px-4 py-3">Date</th>
            </tr>
          </thead>
          <tbody>
            {grades.map((g) => (
              <tr key={g.id} className="es-tr">
                <td className="px-4 py-3">
                  {g.student?.firstName} {g.student?.lastName}
                </td>
                <td className="px-4 py-3">{g.subject}</td>
                <td className="px-4 py-3">
                  {g.score ?? '—'} {g.letter ? `(${g.letter})` : ''}
                </td>
                <td className="px-4 py-3">
                  {g.semester?.name ?? t('grades.noSemester')}
                </td>
                <td className="px-4 py-3">{g.class?.name}</td>
                <td className="px-4 py-3">
                  {new Date(g.datedAt).toLocaleDateString()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
