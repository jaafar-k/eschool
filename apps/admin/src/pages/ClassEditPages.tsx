import { type FormEvent, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { LayoutGrid, Layers } from 'lucide-react';
import { api, type User } from '../lib/api';
import { PageHeader } from '../components/PageHeader';
import { Select } from '../components/Select';
import { toast } from '../lib/toast';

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
      .catch((e) => toast.error(e instanceof Error ? e.message : t('common.error')))
      .finally(() => setLoading(false));
  }, [id, t]);

  const teachers = users.filter((u) => u.role === 'TEACHER');

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!id) return;
    setBusy(true);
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
      toast.error(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setBusy(false);
    }
  }

  async function onDeactivate() {
    if (!id || !window.confirm(t('common.confirmDeactivate'))) return;
    setBusy(true);
    try {
      await api.classes.remove(id);
      navigate('/classes');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('common.error'));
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
      <form onSubmit={onSubmit} className="es-card p-5 space-y-3">
        <div className="block text-sm">
          <Select
            label={t('classes.mainClass')}
            value={groupId}
            onChange={setGroupId}
            options={groups.map((g) => ({ value: g.id, label: g.name }))}
          />
          {groupId ? (
            <Link
              to={`/classes/groups/${groupId}/edit`}
              className="inline-block mt-1.5 text-xs text-[color:var(--brand-fg)]"
            >
              {t('classes.editGroup')}
            </Link>
          ) : null}
        </div>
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
        <Select
          className="block text-sm"
          label={t('classes.teacher')}
          value={teacherId}
          onChange={setTeacherId}
          options={teachers.map((tch) => ({
            value: tch.id,
            label: `${tch.firstName} ${tch.lastName}`,
          }))}
        />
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
            className="es-btn es-btn--ghost text-[color:var(--brand-secondary-fg)] ml-auto"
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
      .catch((e) => toast.error(e instanceof Error ? e.message : t('common.error')))
      .finally(() => setLoading(false));
  }, [id, t]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!id) return;
    setBusy(true);
    try {
      await api.classes.updateGroup(id, {
        name,
        gradeLevel: gradeLevel || undefined,
      });
      navigate('/classes');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setBusy(false);
    }
  }

  async function onDeactivate() {
    if (!id || !window.confirm(t('classes.confirmDeactivateGroup'))) return;
    setBusy(true);
    try {
      await api.classes.removeGroup(id);
      navigate('/classes');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('common.error'));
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
            className="es-btn es-btn--ghost text-[color:var(--brand-secondary-fg)] ml-auto"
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
