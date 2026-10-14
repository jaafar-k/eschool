import { type FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { CalendarCheck } from 'lucide-react';
import { api } from '../lib/api';
import { PageHeader } from '../components/PageHeader';
import { Select } from '../components/Select';
import { toast } from '../lib/toast';

const STATUSES = ['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'] as const;
type Status = (typeof STATUSES)[number];

type Student = { id: string; firstName: string; lastName: string; email: string };
type ClassOption = {
  id: string;
  name: string;
  group?: { name?: string } | null;
};

function todayIsoDate() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function classLabel(c: ClassOption) {
  const group = c.group?.name;
  return group ? `${group} · ${c.name}` : c.name;
}

export function AttendanceTakePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [classId, setClassId] = useState(searchParams.get('classId') ?? '');
  const [date, setDate] = useState(searchParams.get('date') ?? todayIsoDate());
  const [students, setStudents] = useState<Student[]>([]);
  const [marks, setMarks] = useState<Record<string, Status>>({});
  const [rosterBusy, setRosterBusy] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.classes
      .list()
      .then((list) => {
        setClasses(list);
        if (!classId && list.length === 1) setClassId(list[0].id);
      })
      .catch((e) => toast.error(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only bootstrap classes once
  }, []);

  const loadRoster = useCallback(async (cid: string, day: string) => {
    if (!cid || !day) {
      setStudents([]);
      setMarks({});
      return;
    }
    setRosterBusy(true);

    try {
      const roster = await api.classes.students(cid);
      setStudents(roster);

      const params = new URLSearchParams({ classId: cid, date: day });
      const sessions = (await api.attendance.list(params.toString())) as {
        classId?: string;
        date?: string;
        records?: { studentId: string; status: string }[];
      }[];

      const existing = sessions.find((s) => {
        if (s.classId && s.classId !== cid) return false;
        if (!s.date) return true;
        return s.date.slice(0, 10) === day || s.date.startsWith(day);
      });

      const next: Record<string, Status> = {};
      for (const s of roster) {
        const fromSession = existing?.records?.find((r) => r.studentId === s.id);
        const status = (fromSession?.status as Status | undefined) ?? 'PRESENT';
        next[s.id] = STATUSES.includes(status) ? status : 'PRESENT';
      }
      setMarks(next);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('common.error'));
      setStudents([]);
      setMarks({});
    } finally {
      setRosterBusy(false);
    }
  }, [t]);

  useEffect(() => {
    void loadRoster(classId, date);
  }, [classId, date, loadRoster]);

  const markedCount = useMemo(() => Object.keys(marks).length, [marks]);

  function setAll(status: Status) {
    setMarks((prev) => {
      const next: Record<string, Status> = {};
      for (const id of Object.keys(prev)) next[id] = status;
      for (const s of students) next[s.id] = status;
      return next;
    });
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!classId || students.length === 0) return;
    setBusy(true);

    try {
      await api.attendance.create({
        classId,
        date,
        records: students.map((s) => ({
          studentId: s.id,
          status: marks[s.id] ?? 'PRESENT',
        })),
      });
      navigate('/attendance');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-2xl">
      <PageHeader
        title={t('attendance.take')}
        icon={CalendarCheck}
        backTo="/attendance"
        backLabel={t('attendance.title')}
      />

      <form onSubmit={onSubmit} className="es-card p-5 space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Select
            className="block text-sm"
            label={t('classes.classCol')}
            name="classId"
            value={classId}
            onChange={setClassId}
            required
            options={classes.map((c) => ({
              value: c.id,
              label: classLabel(c),
            }))}
          />
          <label className="block text-sm">
            <span className="es-label">{t('common.date')}</span>
            <input
              type="date"
              className="mt-1 w-full es-input"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
            />
          </label>
        </div>

        {classId && (
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="es-muted self-center">{t('attendance.setAll')}:</span>
            {STATUSES.map((s) => (
              <button
                key={s}
                type="button"
                className="es-btn es-btn--ghost px-2 py-1 text-xs"
                onClick={() => setAll(s)}
                disabled={rosterBusy || students.length === 0}
              >
                {t(`attendance.status.${s}`)}
              </button>
            ))}
          </div>
        )}

        {rosterBusy ? (
          <p className="es-muted text-sm">{t('common.loading')}</p>
        ) : classId && students.length === 0 ? (
          <p className="es-muted text-sm">{t('attendance.emptyRoster')}</p>
        ) : students.length > 0 ? (
          <ul className="divide-y divide-[color:var(--line)] border border-[color:var(--line)] rounded-md">
            {students.map((s) => (
              <li
                key={s.id}
                className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between px-3 py-2.5"
              >
                <div className="min-w-0">
                  <div className="font-medium text-sm truncate">
                    {s.firstName} {s.lastName}
                  </div>
                  <div className="es-muted text-xs truncate">{s.email}</div>
                </div>
                <Select
                  size="sm"
                  className="w-full sm:w-40"
                  value={marks[s.id] ?? 'PRESENT'}
                  onChange={(value) =>
                    setMarks((prev) => ({
                      ...prev,
                      [s.id]: value as Status,
                    }))
                  }
                  aria-label={t('attendance.statusLabel')}
                  options={STATUSES.map((st) => ({
                    value: st,
                    label: t(`attendance.status.${st}`),
                  }))}
                />
              </li>
            ))}
          </ul>
        ) : null}

        <div className="flex items-center gap-3 pt-1">
          <button
            type="submit"
            className="es-btn"
            disabled={busy || !classId || markedCount === 0}
          >
            {busy ? t('common.loading') : t('attendance.save')}
          </button>
          <Link to="/attendance" className="es-btn es-btn--ghost">
            {t('common.cancel')}
          </Link>
        </div>
      </form>
    </div>
  );
}
