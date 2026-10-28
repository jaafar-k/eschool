import { type FormEvent, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Layers, LayoutGrid, UserPlus, Link2 } from 'lucide-react';
import { api, type User } from '../lib/api';
import { PageHeader } from '../components/PageHeader';
import { Select } from '../components/Select';
import { toast } from '../lib/toast';

export function ClassGroupCreatePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [gradeLevel, setGradeLevel] = useState('');

  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);

    try {
      await api.classes.createGroup({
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

  return (
    <div className="max-w-lg">
      <PageHeader
        title={t('classes.createGroup')}
        icon={Layers}
        backTo="/classes"
        backLabel={t('classes.title')}
      />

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

  const [busy, setBusy] = useState(false);

  useEffect(() => {
    Promise.all([api.classes.groupsAll(), api.users.listAll({ role: 'TEACHER' })])
      .then(([g, u]) => {
        setGroups(g);
        setUsers(u);
      })
      .catch((e) => toast.error(e.message));
  }, []);

  const teachers = users;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);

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
      toast.error(err instanceof Error ? err.message : t('common.error'));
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

      <form onSubmit={onSubmit} className="es-card p-5 space-y-3">
        <Select
          className="block text-sm"
          label={t('classes.mainClass')}
          value={groupId}
          onChange={setGroupId}
          options={groups.map((g) => ({ value: g.id, label: g.name }))}
        />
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

  const [busy, setBusy] = useState(false);

  useEffect(() => {
    Promise.all([api.classes.listAll(), api.users.listAll({ role: 'STUDENT' })])
      .then(([c, u]) => {
        setClasses(c);
        setUsers(u);
        if (presetClassId) setClassId(presetClassId);
      })
      .catch((e) => toast.error(e.message));
  }, [presetClassId]);

  const students = users;
  const backTo = presetClassId
    ? `/classes/${presetClassId}/roster`
    : '/classes';

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);

    try {
      await api.classes.enroll(classId, studentId);
      navigate(classId ? `/classes/${classId}/roster` : '/classes');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('common.error'));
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

      <form onSubmit={onSubmit} className="es-card p-5 space-y-3">
        <Select
          className="block text-sm"
          label={t('classes.classCol')}
          name="classId"
          value={classId}
          onChange={setClassId}
          required
          options={classes.map((c) => ({
            value: c.id,
            label: c.group ? `${c.group.name} · ${c.name}` : c.name,
          }))}
        />
        <Select
          className="block text-sm"
          label={t('dashboard.students')}
          name="studentId"
          value={studentId}
          onChange={setStudentId}
          required
          options={students.map((s) => ({
            value: s.id,
            label: `${s.firstName} ${s.lastName}`,
          }))}
        />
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

  const [busy, setBusy] = useState(false);

  useEffect(() => {
    Promise.all([
      api.users.listAll({ role: 'PARENT' }),
      api.users.listAll({ role: 'STUDENT' }),
    ])
      .then(([parentsList, studentsList]) =>
        setUsers([...parentsList, ...studentsList]),
      )
      .catch((e) => toast.error(e.message));
  }, []);

  const parents = users.filter((u) => u.role === 'PARENT');
  const students = users.filter((u) => u.role === 'STUDENT');

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);

    try {
      await api.classes.linkParent(parentId, childId);
      navigate('/classes');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('common.error'));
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

      <form onSubmit={onSubmit} className="es-card p-5 space-y-3">
        <Select
          className="block text-sm"
          label="Parent"
          name="parentId"
          value={parentId}
          onChange={setParentId}
          required
          options={parents.map((p) => ({
            value: p.id,
            label: `${p.firstName} ${p.lastName}`,
          }))}
        />
        <Select
          className="block text-sm"
          label="Child"
          name="childId"
          value={childId}
          onChange={setChildId}
          required
          options={students.map((s) => ({
            value: s.id,
            label: `${s.firstName} ${s.lastName}`,
          }))}
        />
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
