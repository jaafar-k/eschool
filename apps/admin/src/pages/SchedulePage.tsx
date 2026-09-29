import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Coffee,
  Plus,
  TreePalm,
} from 'lucide-react';
import {
  api,
  type ScheduleHoliday,
  type ScheduleSession,
  type ScheduleSessionKind,
} from '../lib/api';
import { PageHeader } from '../components/PageHeader';
import { WeekCalendar } from '../components/schedule/WeekCalendar';
import {
  SessionDialog,
  type CourseOpt,
} from '../components/schedule/SessionDialog';
import { HolidayDialog } from '../components/schedule/HolidayDialog';
import { addDays, mondayOf, parseYmd, ymd } from '../lib/calendar';

const CLASS_STORAGE_KEY = 'es.schedule.classId';

type ClassOpt = {
  id: string;
  name: string;
  group?: { id: string; name: string } | null;
};

type DialogState =
  | {
      type: 'session';
      session?: ScheduleSession;
      initial?: { kind: ScheduleSessionKind; startsAt: Date; endsAt: Date };
    }
  | { type: 'holiday'; date: string; holiday?: ScheduleHoliday }
  | null;

function classLabel(c: ClassOpt | undefined) {
  if (!c) return '';
  return c.group ? `${c.group.name} · ${c.name}` : c.name;
}

export function SchedulePage() {
  const { t, i18n } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const [classes, setClasses] = useState<ClassOpt[] | null>(null);
  const [courses, setCourses] = useState<CourseOpt[]>([]);
  const [sessions, setSessions] = useState<ScheduleSession[]>([]);
  const [holidays, setHolidays] = useState<ScheduleHoliday[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [dialog, setDialog] = useState<DialogState>(null);
  const loadSeq = useRef(0);

  const weekStart = useMemo(
    () => mondayOf(parseYmd(searchParams.get('week')) ?? new Date()),
    [searchParams],
  );
  const days = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)),
    [weekStart],
  );
  const classId = searchParams.get('classId') || '';
  const selectedClass = classes?.find((c) => c.id === classId);

  const updateParams = useCallback(
    (patch: Record<string, string | null>) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [k, v] of Object.entries(patch)) {
            if (v) next.set(k, v);
            else next.delete(k);
          }
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  useEffect(() => {
    Promise.all([api.classes.list(), api.courses.list()])
      .then(([c, co]) => {
        setClasses(c);
        setCourses(co);
      })
      .catch((e) => setError(e instanceof Error ? e.message : t('common.error')));
  }, [t]);

  // Pick a class: URL → last used → first available
  useEffect(() => {
    if (!classes?.length || searchParams.get('session')) return;
    if (classId && classes.some((c) => c.id === classId)) {
      localStorage.setItem(CLASS_STORAGE_KEY, classId);
      return;
    }
    const stored = localStorage.getItem(CLASS_STORAGE_KEY);
    const fallback = classes.find((c) => c.id === stored) ?? classes[0];
    updateParams({ classId: fallback.id });
  }, [classes, classId, searchParams, updateParams]);

  // Legacy deep links (/schedule/:id/edit, /schedule/new) arrive as query params
  useEffect(() => {
    const sessionId = searchParams.get('session');
    const add = searchParams.get('add');
    if (sessionId) {
      api.schedule
        .get(sessionId)
        .then((s) => {
          updateParams({
            session: null,
            classId: s.classId,
            week: ymd(mondayOf(new Date(s.startsAt))),
          });
          setDialog({ type: 'session', session: s });
        })
        .catch((e) => {
          updateParams({ session: null });
          setError(e instanceof Error ? e.message : t('common.error'));
        });
    } else if (add === 'lesson' || add === 'break') {
      updateParams({ add: null });
      openNewSession(add === 'break' ? 'BREAK' : 'LESSON');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const load = useCallback(async () => {
    if (!classId) return;
    const seq = ++loadSeq.current;
    setLoading(true);
    try {
      const q = new URLSearchParams({
        classId,
        from: weekStart.toISOString(),
        to: addDays(weekStart, 7).toISOString(),
        kind: 'all',
      });
      const [s, h] = await Promise.all([
        api.schedule.list(q.toString()),
        api.schedule.holidays.list(ymd(days[0]), ymd(days[6]), classId),
      ]);
      // Ignore responses from superseded requests
      if (seq !== loadSeq.current) return;
      setSessions(s.sessions);
      setHolidays(h);
      setError('');
    } catch (e) {
      if (seq === loadSeq.current) {
        setError(e instanceof Error ? e.message : t('common.error'));
      }
    } finally {
      if (seq === loadSeq.current) setLoading(false);
    }
  }, [classId, weekStart, days, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const classCourses = useMemo(
    () => courses.filter((c) => c.classId === classId),
    [courses, classId],
  );

  const groupedClasses = useMemo(() => {
    const groups = new Map<string, { label: string; items: ClassOpt[] }>();
    for (const c of classes ?? []) {
      const key = c.group?.id ?? '';
      const entry = groups.get(key) ?? { label: c.group?.name ?? '', items: [] };
      entry.items.push(c);
      groups.set(key, entry);
    }
    return [...groups.values()];
  }, [classes]);

  /** Default start for toolbar adds: next hour today if in view, else Monday 08:00. */
  function defaultStart() {
    const now = new Date();
    if (now >= weekStart && now < addDays(weekStart, 7)) {
      const d = new Date(now);
      d.setMinutes(0, 0, 0);
      d.setHours(d.getHours() + 1);
      return d;
    }
    const d = new Date(weekStart);
    d.setHours(8, 0, 0, 0);
    return d;
  }

  function openNewSession(kind: ScheduleSessionKind, startsAt = defaultStart()) {
    const minutes = kind === 'BREAK' ? 30 : 60;
    setDialog({
      type: 'session',
      initial: {
        kind,
        startsAt,
        endsAt: new Date(startsAt.getTime() + minutes * 60000),
      },
    });
  }

  function openHoliday(date: string, holiday?: ScheduleHoliday) {
    setDialog({ type: 'holiday', date, holiday });
  }

  const closeDialog = useCallback(() => setDialog(null), []);
  const onSaved = useCallback(() => {
    setDialog(null);
    void load();
  }, [load]);

  const todayInWeek = (() => {
    const now = new Date();
    return now >= weekStart && now < addDays(weekStart, 7);
  })();

  const weekLabel = `${weekStart.toLocaleDateString(i18n.language, {
    month: 'short',
    day: 'numeric',
  })} – ${days[6].toLocaleDateString(i18n.language, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })}`;

  const canEdit = !!selectedClass;

  return (
    <div>
      <PageHeader
        title={t('schedule.title')}
        subtitle={t('schedule.subtitle')}
        icon={CalendarClock}
        actions={
          <>
            <button
              type="button"
              className="es-btn es-btn--ghost gap-1.5"
              onClick={() =>
                openHoliday(ymd(todayInWeek ? new Date() : weekStart))
              }
              disabled={!canEdit}
            >
              <TreePalm size={16} />
              {t('schedule.addHoliday')}
            </button>
            <button
              type="button"
              className="es-btn es-btn--ghost gap-1.5"
              onClick={() => openNewSession('BREAK')}
              disabled={!canEdit}
            >
              <Coffee size={16} />
              {t('schedule.addBreak')}
            </button>
            <button
              type="button"
              className="es-btn inline-flex items-center gap-1.5"
              onClick={() => openNewSession('LESSON')}
              disabled={!canEdit}
            >
              <Plus size={16} strokeWidth={2.5} />
              {t('schedule.create')}
            </button>
          </>
        }
      />
      {error && <p className="es-error mb-4">{error}</p>}

      <div className="es-card p-3 mb-3 flex flex-wrap items-center gap-3">
        <label className="text-sm flex items-center gap-2">
          <span className="es-label">{t('classes.section')}</span>
          <select
            className="es-input w-auto min-w-[12rem] py-2"
            value={selectedClass ? classId : ''}
            onChange={(e) => updateParams({ classId: e.target.value })}
            disabled={!classes?.length}
          >
            {!selectedClass && <option value="">—</option>}
            {groupedClasses.map((g) =>
              g.label ? (
                <optgroup key={g.label} label={g.label}>
                  {g.items.map((c) => (
                    <option key={c.id} value={c.id}>
                      {classLabel(c)}
                    </option>
                  ))}
                </optgroup>
              ) : (
                g.items.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))
              ),
            )}
          </select>
        </label>
        <div className="flex items-center gap-1.5 ms-auto">
          <button
            type="button"
            className="es-btn es-btn--ghost inline-flex h-9 w-9 items-center justify-center p-0"
            onClick={() => updateParams({ week: ymd(addDays(weekStart, -7)) })}
            aria-label={t('schedule.prevWeek')}
          >
            <ChevronLeft size={16} className="rtl:-scale-x-100" />
          </button>
          <span className="text-sm font-medium min-w-[11rem] text-center tabular-nums">
            {weekLabel}
          </span>
          <button
            type="button"
            className="es-btn es-btn--ghost inline-flex h-9 w-9 items-center justify-center p-0"
            onClick={() => updateParams({ week: ymd(addDays(weekStart, 7)) })}
            aria-label={t('schedule.nextWeek')}
          >
            <ChevronRight size={16} className="rtl:-scale-x-100" />
          </button>
          <button
            type="button"
            className="es-btn es-btn--ghost text-xs py-1.5 px-2.5"
            onClick={() => updateParams({ week: null })}
            disabled={todayInWeek}
          >
            {t('schedule.today')}
          </button>
        </div>
      </div>

      {classes && classes.length === 0 ? (
        <p className="es-muted py-8 text-center">{t('schedule.noClasses')}</p>
      ) : (
        <>
          <p className="text-xs es-muted mb-2 flex items-center gap-2">
            {t('schedule.calendarHint')}
            {loading ? <span aria-live="polite">· {t('common.loading')}</span> : null}
          </p>
          <WeekCalendar
            days={days}
            sessions={sessions}
            holidays={holidays}
            onSlotClick={(day, minutes) => {
              if (!canEdit) return;
              const start = new Date(day);
              start.setHours(0, minutes, 0, 0);
              openNewSession('LESSON', start);
            }}
            onSessionClick={(s) => setDialog({ type: 'session', session: s })}
            onDayClick={(day, holiday) => {
              if (canEdit) openHoliday(ymd(day), holiday);
            }}
          />
        </>
      )}

      {dialog?.type === 'session' && selectedClass ? (
        <SessionDialog
          classId={dialog.session?.classId ?? selectedClass.id}
          classLabel={classLabel(selectedClass)}
          courses={
            dialog.session
              ? courses.filter((c) => c.classId === dialog.session!.classId)
              : classCourses
          }
          session={dialog.session}
          initial={dialog.initial}
          onClose={closeDialog}
          onSaved={onSaved}
        />
      ) : null}
      {dialog?.type === 'holiday' && selectedClass ? (
        <HolidayDialog
          classId={selectedClass.id}
          classLabel={classLabel(selectedClass)}
          holiday={dialog.holiday}
          date={dialog.date}
          onClose={closeDialog}
          onSaved={onSaved}
        />
      ) : null}
    </div>
  );
}
