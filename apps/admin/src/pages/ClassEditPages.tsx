import { type FormEvent, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { LayoutGrid, Layers } from 'lucide-react';
import { api, type User } from '../lib/api';
import { PageHeader } from '../components/PageHeader';

export function ClassSectionEditPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const [groups, setGroups] = useState<{ id: string; name: string }[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [name, setName] = useState('');
  const [gradeLevel, setGradeLevel] = useState('');
  const [sectionCode, setSectionCode] = useState('');
  const [groupId, setGroupId] = useState('');
  const [teacherId, setTeacherId] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    Promise.all([api.classes.get(id), api.classes.groups(), api.users.list()])
      .then(([cls, g, u]) => {
        setName(cls.name);
        setGradeLevel(cls.gradeLevel ?? '');
        setSectionCode(cls.sectionCode ?? '');
        setGroupId(cls.groupId ?? '');
        setTeacherId(cls.teacherId ?? '');
        setGroups(g);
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
      await api.classes.update(id, {
        name,
        gradeLevel: gradeLevel || undefined,
        sectionCode: sectionCode || undefined,
        groupId: groupId || null,
        teacherId: teacherId || null,
      });
      navigate('/classes');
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
      await api.classes.remove(id);
      navigate('/classes');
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
        title={t('classes.editSection')}
        icon={LayoutGrid}
        backTo="/classes"
        backLabel={t('classes.title')}
        actions={
          <Link
            to={`/classes/${id}/roster`}
            className="es-btn es-btn--ghost inline-flex items-center gap-1.5"
          >
            {t('classes.roster')}
          </Link>
        }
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
          {groupId ? (
            <Link
              to={`/classes/groups/${groupId}/edit`}
              className="inline-block mt-1.5 text-xs text-[color:var(--brand-primary)]"
            >
              {t('classes.editGroup')}
            </Link>
          ) : null}
        </label>
        <label className="block text-sm">
          <span className="es-label">{t('classes.section')}</span>
          <input
            className="mt-1 w-full es-input"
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
        <div className="flex flex-wrap gap-2 pt-2">
          <button type="submit" className="es-btn" disabled={busy}>
            {busy ? t('common.loading') : t('common.save')}
          </button>
          <button
            type="button"
            className="es-btn es-btn--ghost"
            onClick={() => navigate('/classes')}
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

export function ClassGroupEditPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const [name, setName] = useState('');
  const [gradeLevel, setGradeLevel] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    api.classes
      .groups()
      .then((groups) => {
        const g = groups.find((x) => x.id === id);
        if (!g) throw new Error(t('common.error'));
        setName(g.name);
        setGradeLevel(g.gradeLevel ?? '');
      })
      .catch((e) => setError(e instanceof Error ? e.message : t('common.error')))
      .finally(() => setLoading(false));
  }, [id, t]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!id) return;
    setBusy(true);
    setError('');
    try {
      await api.classes.updateGroup(id, {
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

  async function onDeactivate() {
    if (!id || !window.confirm(t('classes.confirmDeactivateGroup'))) return;
    setBusy(true);
    setError('');
    try {
      await api.classes.removeGroup(id);
      navigate('/classes');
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
        title={t('classes.editGroup')}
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
        <div className="flex flex-wrap gap-2 pt-2">
          <button type="submit" className="es-btn" disabled={busy}>
            {busy ? t('common.loading') : t('common.save')}
          </button>
          <button
            type="button"
            className="es-btn es-btn--ghost"
            onClick={() => navigate('/classes')}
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
