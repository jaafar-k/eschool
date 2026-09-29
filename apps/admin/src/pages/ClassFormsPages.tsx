import { type FormEvent, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Layers, LayoutGrid, UserPlus, Link2 } from 'lucide-react';
import { api, type User } from '../lib/api';
import { PageHeader } from '../components/PageHeader';

export function ClassGroupCreatePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [gradeLevel, setGradeLevel] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api.classes.createGroup({
        name,
        gradeLevel: gradeLevel || undefined,
      });
      navigate('/classes');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-lg">
      <PageHeader
        title={t('classes.createGroup')}
        icon={Layers}
        backTo="/classes"
        backLabel={t('classes.title')}
      />
      {error && <p className="es-error mb-4">{error}</p>}
      <form onSubmit={onSubmit} className="es-card p-5 space-y-3">
        <label className="block text-sm">
          <span className="es-label">{t('classes.name')}</span>
          <input
            className="mt-1 w-full es-input"
            placeholder={t('classes.groupName')}
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </label>
        <label className="block text-sm">
          <span className="es-label">{t('classes.gradeLevel')}</span>
          <input
            className="mt-1 w-full es-input"
            value={gradeLevel}
            onChange={(e) => setGradeLevel(e.target.value)}
          />
        </label>
        <div className="flex gap-2 pt-2">
          <button type="submit" className="es-btn" disabled={busy}>
            {busy ? t('common.loading') : t('common.create')}
          </button>
          <button
            type="button"
            className="es-btn es-btn--ghost"
            onClick={() => navigate('/classes')}
          >
            {t('common.cancel')}
          </button>
        </div>
      </form>
    </div>
  );
}

export function ClassSectionCreatePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [groups, setGroups] = useState<{ id: string; name: string }[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [name, setName] = useState('');
  const [gradeLevel, setGradeLevel] = useState('');
  const [sectionCode, setSectionCode] = useState('');
  const [groupId, setGroupId] = useState('');
  const [teacherId, setTeacherId] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    Promise.all([api.classes.groups(), api.users.list()])
      .then(([g, u]) => {
        setGroups(g);
        setUsers(u);
      })
      .catch((e) => setError(e.message));
  }, []);

  const teachers = users.filter((u) => u.role === 'TEACHER');

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api.classes.create({
        name,
        gradeLevel: gradeLevel || undefined,
        sectionCode: sectionCode || undefined,
        groupId: groupId || undefined,
        teacherId: teacherId || undefined,
      });
      navigate('/classes');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-lg">
      <PageHeader
        title={t('classes.createSection')}
        icon={LayoutGrid}
        backTo="/classes"
        backLabel={t('classes.title')}
      />
      {error && <p className="es-error mb-4">{error}</p>}
      <form onSubmit={onSubmit} className="es-card p-5 space-y-3">
        <label className="block text-sm">
          <span className="es-label">{t('classes.mainClass')}</span>
          <select
            className="mt-1 w-full es-input"
            value={groupId}
            onChange={(e) => setGroupId(e.target.value)}
          >
            <option value="">—</option>
            {groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          <span className="es-label">{t('classes.section')}</span>
          <input
            className="mt-1 w-full es-input"
            placeholder={t('classes.sectionName')}
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </label>
        <label className="block text-sm">
          <span className="es-label">{t('classes.sectionCode')}</span>
          <input
            className="mt-1 w-full es-input"
            value={sectionCode}
            onChange={(e) => setSectionCode(e.target.value)}
          />
        </label>
        <label className="block text-sm">
          <span className="es-label">{t('classes.gradeLevel')}</span>
          <input
            className="mt-1 w-full es-input"
            value={gradeLevel}
            onChange={(e) => setGradeLevel(e.target.value)}
          />
        </label>
        <label className="block text-sm">
          <span className="es-label">{t('classes.teacher')}</span>
          <select
            className="mt-1 w-full es-input"
            value={teacherId}
            onChange={(e) => setTeacherId(e.target.value)}
          >
            <option value="">—</option>
            {teachers.map((tch) => (
              <option key={tch.id} value={tch.id}>
                {tch.firstName} {tch.lastName}
              </option>
            ))}
          </select>
        </label>
        <div className="flex gap-2 pt-2">
          <button type="submit" className="es-btn" disabled={busy}>
            {busy ? t('common.loading') : t('common.create')}
          </button>
          <button
            type="button"
            className="es-btn es-btn--ghost"
            onClick={() => navigate('/classes')}
          >
            {t('common.cancel')}
          </button>
        </div>
      </form>
    </div>
  );
}

export function ClassEnrollPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const presetClassId = searchParams.get('classId') ?? '';
  const [classes, setClasses] = useState<
    { id: string; name: string; group?: { name: string } }[]
  >([]);
  const [users, setUsers] = useState<User[]>([]);
  const [classId, setClassId] = useState(presetClassId);
  const [studentId, setStudentId] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    Promise.all([api.classes.list(), api.users.list()])
      .then(([c, u]) => {
        setClasses(c);
        setUsers(u);
        if (presetClassId) setClassId(presetClassId);
      })
      .catch((e) => setError(e.message));
  }, [presetClassId]);

  const students = users.filter((u) => u.role === 'STUDENT');
  const backTo = presetClassId
    ? `/classes/${presetClassId}/roster`
    : '/classes';

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api.classes.enroll(classId, studentId);
      navigate(classId ? `/classes/${classId}/roster` : '/classes');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-lg">
      <PageHeader
        title={t('classes.enroll')}
        icon={UserPlus}
        backTo={backTo}
        backLabel={
          presetClassId ? t('classes.roster') : t('classes.title')
        }
      />
      {error && <p className="es-error mb-4">{error}</p>}
      <form onSubmit={onSubmit} className="es-card p-5 space-y-3">
        <label className="block text-sm">
          <span className="es-label">{t('classes.classCol')}</span>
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
          <span className="es-label">{t('dashboard.students')}</span>
          <select
            className="mt-1 w-full es-input"
            value={studentId}
            onChange={(e) => setStudentId(e.target.value)}
            required
          >
            <option value="">—</option>
            {students.map((s) => (
              <option key={s.id} value={s.id}>
                {s.firstName} {s.lastName}
              </option>
            ))}
          </select>
        </label>
        <div className="flex gap-2 pt-2">
          <button type="submit" className="es-btn" disabled={busy}>
            {busy ? t('common.loading') : t('classes.enroll')}
          </button>
          <button
            type="button"
            className="es-btn es-btn--ghost"
            onClick={() => navigate(backTo)}
          >
            {t('common.cancel')}
          </button>
        </div>
      </form>
    </div>
  );
}

export function ClassLinkParentPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [users, setUsers] = useState<User[]>([]);
  const [parentId, setParentId] = useState('');
  const [childId, setChildId] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.users
      .list()
      .then(setUsers)
      .catch((e) => setError(e.message));
  }, []);

  const parents = users.filter((u) => u.role === 'PARENT');
  const students = users.filter((u) => u.role === 'STUDENT');

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api.classes.linkParent(parentId, childId);
      navigate('/classes');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-lg">
      <PageHeader
        title={t('classes.linkParent')}
        icon={Link2}
        backTo="/classes"
        backLabel={t('classes.title')}
      />
      {error && <p className="es-error mb-4">{error}</p>}
      <form onSubmit={onSubmit} className="es-card p-5 space-y-3">
        <label className="block text-sm">
          <span className="es-label">Parent</span>
          <select
            className="mt-1 w-full es-input"
            value={parentId}
            onChange={(e) => setParentId(e.target.value)}
            required
          >
            <option value="">—</option>
            {parents.map((p) => (
              <option key={p.id} value={p.id}>
                {p.firstName} {p.lastName}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          <span className="es-label">Child</span>
          <select
            className="mt-1 w-full es-input"
            value={childId}
            onChange={(e) => setChildId(e.target.value)}
            required
          >
            <option value="">—</option>
            {students.map((s) => (
              <option key={s.id} value={s.id}>
                {s.firstName} {s.lastName}
              </option>
            ))}
          </select>
        </label>
        <div className="flex gap-2 pt-2">
          <button type="submit" className="es-btn" disabled={busy}>
            {busy ? t('common.loading') : t('classes.linkParent')}
          </button>
          <button
            type="button"
            className="es-btn es-btn--ghost"
            onClick={() => navigate('/classes')}
          >
            {t('common.cancel')}
          </button>
        </div>
      </form>
    </div>
  );
}
