import { type FormEvent, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api, type User } from '../lib/api';

type ClassGroup = {
  id: string;
  name: string;
  gradeLevel?: string | null;
  sections: ClassRow[];
};

type ClassRow = {
  id: string;
  name: string;
  gradeLevel?: string;
  sectionCode?: string;
  groupId?: string;
  group?: { id: string; name: string; gradeLevel?: string };
  teacher?: { firstName: string; lastName: string };
  _count?: { enrollments: number };
};

export function ClassesPage() {
  const { t } = useTranslation();
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [groups, setGroups] = useState<ClassGroup[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [name, setName] = useState('');
  const [gradeLevel, setGradeLevel] = useState('');
  const [sectionCode, setSectionCode] = useState('');
  const [groupId, setGroupId] = useState('');
  const [teacherId, setTeacherId] = useState('');
  const [groupName, setGroupName] = useState('');
  const [groupGrade, setGroupGrade] = useState('');
  const [enrollClassId, setEnrollClassId] = useState('');
  const [studentId, setStudentId] = useState('');
  const [parentId, setParentId] = useState('');
  const [childId, setChildId] = useState('');
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  async function load() {
    const [c, g, u] = await Promise.all([
      api.classes.list(),
      api.classes.groups(),
      api.users.list(),
    ]);
    setClasses(c);
    setGroups(g);
    setUsers(u);
  }

  useEffect(() => {
    load().catch((e) => setError(e.message));
  }, []);

  const teachers = users.filter((u) => u.role === 'TEACHER');
  const students = users.filter((u) => u.role === 'STUDENT');
  const parents = users.filter((u) => u.role === 'PARENT');

  async function createGroup(e: FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await api.classes.createGroup({
        name: groupName,
        gradeLevel: groupGrade || undefined,
      });
      setGroupName('');
      setGroupGrade('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    }
  }

  async function createClass(e: FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await api.classes.create({
        name,
        gradeLevel: gradeLevel || undefined,
        sectionCode: sectionCode || undefined,
        groupId: groupId || undefined,
        teacherId: teacherId || undefined,
      });
      setName('');
      setGradeLevel('');
      setSectionCode('');
      setGroupId('');
      setTeacherId('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    }
  }

  async function enroll(e: FormEvent) {
    e.preventDefault();
    setMsg('');
    try {
      await api.classes.enroll(enrollClassId, studentId);
      setMsg('Student enrolled');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    }
  }

  async function linkParent(e: FormEvent) {
    e.preventDefault();
    setMsg('');
    try {
      await api.classes.linkParent(parentId, childId);
      setMsg('Parent linked');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    }
  }

  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-semibold">{t('classes.title')}</h1>
      {error && <p className="text-red-600 dark:text-red-400 text-sm">{error}</p>}
      {msg && <p className="text-emerald-700 dark:text-emerald-400 text-sm">{msg}</p>}

      <form
        onSubmit={createGroup}
        className="es-card p-5 grid gap-3 sm:grid-cols-3"
      >
        <h2 className="sm:col-span-3 font-medium">
          {t('classes.createGroup', 'Create main class')}
        </h2>
        <input
          className="es-input"
          placeholder={t('classes.groupName', 'e.g. Grade 5')}
          value={groupName}
          onChange={(e) => setGroupName(e.target.value)}
          required
        />
        <input
          className="es-input"
          placeholder={t('classes.gradeLevel')}
          value={groupGrade}
          onChange={(e) => setGroupGrade(e.target.value)}
        />
        <button type="submit" className="es-btn w-fit">
          {t('common.create')}
        </button>
      </form>

      <form
        onSubmit={createClass}
        className="es-card p-5 grid gap-3 sm:grid-cols-3"
      >
        <h2 className="sm:col-span-3 font-medium">
          {t('classes.createSection', 'Create section')}
        </h2>
        <select
          className="es-input"
          value={groupId}
          onChange={(e) => setGroupId(e.target.value)}
        >
          <option value="">{t('classes.mainClass', 'Main class')}</option>
          {groups.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </select>
        <input
          className="es-input"
          placeholder={t('classes.sectionName', 'e.g. 5-A')}
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />
        <input
          className="es-input"
          placeholder={t('classes.sectionCode', 'Section code (A)')}
          value={sectionCode}
          onChange={(e) => setSectionCode(e.target.value)}
        />
        <input
          className="es-input"
          placeholder={t('classes.gradeLevel')}
          value={gradeLevel}
          onChange={(e) => setGradeLevel(e.target.value)}
        />
        <select
          className="es-input"
          value={teacherId}
          onChange={(e) => setTeacherId(e.target.value)}
        >
          <option value="">{t('classes.teacher')}</option>
          {teachers.map((tch) => (
            <option key={tch.id} value={tch.id}>
              {tch.firstName} {tch.lastName}
            </option>
          ))}
        </select>
        <button type="submit" className="es-btn w-fit">
          {t('common.create')}
        </button>
      </form>

      <div className="grid gap-6 lg:grid-cols-2">
        <form onSubmit={enroll} className="es-card p-5 space-y-3">
          <h2 className="font-medium">{t('classes.enroll')}</h2>
          <select
            className="es-input w-full"
            value={enrollClassId}
            onChange={(e) => setEnrollClassId(e.target.value)}
            required
          >
            <option value="">{t('classes.classCol')}</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.group ? `${c.group.name} · ${c.name}` : c.name}
              </option>
            ))}
          </select>
          <select
            className="es-input w-full"
            value={studentId}
            onChange={(e) => setStudentId(e.target.value)}
            required
          >
            <option value="">{t('nav.users')}</option>
            {students.map((s) => (
              <option key={s.id} value={s.id}>
                {s.firstName} {s.lastName}
              </option>
            ))}
          </select>
          <button type="submit" className="es-btn">
            {t('classes.enroll')}
          </button>
        </form>

        <form onSubmit={linkParent} className="es-card p-5 space-y-3">
          <h2 className="font-medium">{t('classes.linkParent')}</h2>
          <select
            className="es-input w-full"
            value={parentId}
            onChange={(e) => setParentId(e.target.value)}
            required
          >
            <option value="">Parent</option>
            {parents.map((p) => (
              <option key={p.id} value={p.id}>
                {p.firstName} {p.lastName}
              </option>
            ))}
          </select>
          <select
            className="es-input w-full"
            value={childId}
            onChange={(e) => setChildId(e.target.value)}
            required
          >
            <option value="">Child</option>
            {students.map((s) => (
              <option key={s.id} value={s.id}>
                {s.firstName} {s.lastName}
              </option>
            ))}
          </select>
          <button type="submit" className="es-btn">
            {t('classes.linkParent')}
          </button>
        </form>
      </div>

      <div className="es-card overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="border-b border-slate-200 dark:border-slate-700 text-slate-500">
            <tr>
              <th className="px-4 py-3">{t('classes.mainClass', 'Main class')}</th>
              <th className="px-4 py-3">{t('classes.section', 'Section')}</th>
              <th className="px-4 py-3">{t('classes.gradeCol')}</th>
              <th className="px-4 py-3">{t('classes.teacher')}</th>
              <th className="px-4 py-3">{t('classes.students')}</th>
            </tr>
          </thead>
          <tbody>
            {classes.map((c) => (
              <tr
                key={c.id}
                className="border-b border-slate-100 dark:border-slate-800"
              >
                <td className="px-4 py-3">{c.group?.name ?? '—'}</td>
                <td className="px-4 py-3 font-medium">{c.name}</td>
                <td className="px-4 py-3">{c.gradeLevel ?? '—'}</td>
                <td className="px-4 py-3">
                  {c.teacher
                    ? `${c.teacher.firstName} ${c.teacher.lastName}`
                    : '—'}
                </td>
                <td className="px-4 py-3">{c._count?.enrollments ?? 0}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
