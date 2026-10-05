import { type FormEvent, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { BookOpen, BookPlus } from 'lucide-react';
import { api, type User } from '../lib/api';
import { PageHeader } from '../components/PageHeader';

type ClassOpt = {
  id: string;
  name: string;
  group?: { name: string };
};

function CourseFormFields({
  name,
  setName,
  description,
  setDescription,
  classId,
  setClassId,
  teacherId,
  setTeacherId,
  classes,
  teachers,
}: {
  name: string;
  setName: (v: string) => void;
  description: string;
  setDescription: (v: string) => void;
  classId: string;
  setClassId: (v: string) => void;
  teacherId: string;
  setTeacherId: (v: string) => void;
  classes: ClassOpt[];
  teachers: User[];
}) {
  const { t } = useTranslation();
  return (
    <>
      <label className="block text-sm">
        <span className="es-label">{t('courses.name')}</span>
        <input
          className="mt-1 w-full es-input"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />
      </label>
      <label className="block text-sm">
        <span className="es-label">{t('courses.description')}</span>
        <textarea
          className="mt-1 w-full es-input min-h-[88px]"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </label>
      <label className="block text-sm">
        <span className="es-label">{t('courses.class')}</span>
        <select
          className="mt-1 w-full es-input"
          value={classId}
          onChange={(e) => setClassId(e.target.value)}
          required
        >
          <option value="">—</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.group ? `${c.group.name} · ${c.name}` : c.name}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm">
        <span className="es-label">{t('courses.teacher')}</span>
        <select
          className="mt-1 w-full es-input"
          value={teacherId}
          onChange={(e) => setTeacherId(e.target.value)}
          required
        >
          <option value="">—</option>
          {teachers.map((tch) => (
            <option key={tch.id} value={tch.id}>
              {tch.firstName} {tch.lastName}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}

export function CourseCreatePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [classes, setClasses] = useState<ClassOpt[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [classId, setClassId] = useState('');
  const [teacherId, setTeacherId] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    Promise.all([api.classes.list(), api.users.list()])
      .then(([c, u]) => {
        setClasses(c);
        setUsers(u);
      })
      .catch((e) => setError(e instanceof Error ? e.message : t('common.error')));
  }, [t]);

  const teachers = users.filter((u) => u.role === 'TEACHER');

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api.courses.create({
        name,
        description,
        classId,
        teacherId,
      });
      navigate('/courses');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-lg">
      <PageHeader
        title={t('courses.create')}
        icon={BookPlus}
        backTo="/courses"
        backLabel={t('courses.title')}
      />
      {error && <p className="es-error mb-4">{error}</p>}
      <form onSubmit={onSubmit} className="es-card p-5 space-y-3">
        <CourseFormFields
          name={name}
          setName={setName}
          description={description}
          setDescription={setDescription}
          classId={classId}
          setClassId={setClassId}
          teacherId={teacherId}
          setTeacherId={setTeacherId}
          classes={classes}
          teachers={teachers}
        />
        <div className="flex gap-2 pt-2">
          <button type="submit" className="es-btn" disabled={busy}>
            {busy ? t('common.loading') : t('common.create')}
          </button>
          <button
            type="button"
            className="es-btn es-btn--ghost"
            onClick={() => navigate('/courses')}
          >
            {t('common.cancel')}
          </button>
        </div>
      </form>
    </div>
  );
}

export function CourseEditPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const [classes, setClasses] = useState<ClassOpt[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [classId, setClassId] = useState('');
  const [teacherId, setTeacherId] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    Promise.all([api.courses.get(id), api.classes.list(), api.users.list()])
      .then(([course, c, u]) => {
        setName(course.name);
        setDescription(course.description ?? '');
        setClassId(course.classId);
        setTeacherId(course.teacherId);
        setClasses(c);
        setUsers(u);
      })
      .catch((e) => setError(e instanceof Error ? e.message : t('common.error')))
      .finally(() => setLoading(false));
  }, [id, t]);

  const teachers = users.filter((u) => u.role === 'TEACHER');

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!id) return;
    setBusy(true);
    setError('');
    try {
      await api.courses.update(id, {
        name,
        description,
        classId,
        teacherId,
      });
      navigate('/courses');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setBusy(false);
    }
  }

  async function onDeactivate() {
    if (!id || !window.confirm(t('common.confirmDeactivate'))) return;
    setBusy(true);
    setError('');
    try {
      await api.courses.remove(id);
      navigate('/courses');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return <p className="es-muted">{t('common.loading')}</p>;
  }

  return (
    <div className="max-w-lg">
      <PageHeader
        title={t('courses.edit')}
        icon={BookOpen}
        backTo="/courses"
        backLabel={t('courses.title')}
        actions={
          id ? (
            <Link
              to={`/courses/${id}/curriculum`}
              className="es-btn es-btn--ghost inline-flex items-center gap-1.5"
            >
              {t('courses.curriculum')}
            </Link>
          ) : null
        }
      />
      {error && <p className="es-error mb-4">{error}</p>}
      <form onSubmit={onSubmit} className="es-card p-5 space-y-3">
        <CourseFormFields
          name={name}
          setName={setName}
          description={description}
          setDescription={setDescription}
          classId={classId}
          setClassId={setClassId}
          teacherId={teacherId}
          setTeacherId={setTeacherId}
          classes={classes}
          teachers={teachers}
        />
        <div className="flex flex-wrap gap-2 pt-2">
          <button type="submit" className="es-btn" disabled={busy}>
            {busy ? t('common.loading') : t('common.save')}
          </button>
          <button
            type="button"
            className="es-btn es-btn--ghost"
            onClick={() => navigate('/courses')}
          >
            {t('common.cancel')}
          </button>
          <button
            type="button"
            className="es-btn es-btn--ghost text-[color:var(--brand-secondary)] ml-auto"
            disabled={busy}
            onClick={onDeactivate}
          >
            {t('common.deactivate')}
          </button>
        </div>
      </form>
    </div>
  );
}
