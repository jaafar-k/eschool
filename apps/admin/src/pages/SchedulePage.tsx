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
  type User,
} from '../lib/api';
import { PageHeader } from '../components/PageHeader';
import { Select, type SelectOption } from '../components/Select';
import { WeekCalendar } from '../components/schedule/WeekCalendar';
import {
  SessionDialog,
  type ClassOpt as SessionClassOpt,
  type CourseOpt,
} from '../components/schedule/SessionDialog';
import { HolidayDialog } from '../components/schedule/HolidayDialog';
import { addDays, mondayOf, parseYmd, ymd } from '../lib/calendar';
import { toast } from '../lib/toast';

const CLASS_STORAGE_KEY = 'es.schedule.classId';
const TEACHER_STORAGE_KEY = 'es.schedule.teacherId';
const VIEW_STORAGE_KEY = 'es.schedule.view';

type ClassOpt = {
  id: string;
  name: string;
  group?: { id: string; name: string } | null;
};

type ViewMode = 'section' | 'teacher';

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

function teacherLabel(u: User) {
  return `${u.firstName} ${u.lastName}`.trim() || u.email;
}

export function SchedulePage() {
  const { t, i18n } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const [classes, setClasses] = useState<ClassOpt[] | null>(null);
  const [courses, setCourses] = useState<CourseOpt[]>([]);
  const [teachers, setTeachers] = useState<User[]>([]);
  const [sessions, setSessions] = useState<ScheduleSession[]>([]);
  const [holidays, setHolidays] = useState<ScheduleHoliday[]>([]);
  const [loading, setLoading] = useState(false);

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
  const view: ViewMode =
    searchParams.get('view') === 'teacher' ? 'teacher' : 'section';
  const classId = searchParams.get('classId') || '';
  const teacherId = searchParams.get('teacherId') || '';
  const selectedClass = classes?.find((c) => c.id === classId);
  const selectedTeacher = teachers.find((u) => u.id === teacherId);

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
    Promise.all([
      api.classes.listAll(),
      api.courses.listAll(),
      api.users.listAll({ role: 'TEACHER' }),
    ])
      .then(([c, co, users]) => {
        setClasses(c);
        setCourses(co);
        setTeachers(users);
      })
      .catch((e) => toast.error(e instanceof Error ? e.message : t('common.error')));
  }, [t]);

  // Fill missing class/teacher selection from localStorage - never override an
  // explicit URL view (missing/section → section; view=teacher → teacher).
  useEffect(() => {
    if (!classes?.length || searchParams.get('session')) return;

    const urlView = searchParams.get('view');
    const storedView =
      localStorage.getItem(VIEW_STORAGE_KEY) === 'teacher'
        ? 'teacher'
        : 'section';
    // URL wins. Only fall back to localStorage when the URL has no view cue.
    const wantsTeacher =
      urlView === 'teacher'
        ? true
        : urlView === 'section'
          ? false
          : teacherId && !classId
            ? true
            : classId
              ? false
              : storedView === 'teacher';

    if (wantsTeacher) {
      localStorage.setItem(VIEW_STORAGE_KEY, 'teacher');
      if (teacherId && teachers.some((u) => u.id === teacherId)) {
        localStorage.setItem(TEACHER_STORAGE_KEY, teacherId);
        if (urlView !== 'teacher' || classId) {
          updateParams({ view: 'teacher', classId: null });
        }
        return;
      }
      if (!teachers.length) return;
      const stored = localStorage.getItem(TEACHER_STORAGE_KEY);
      const fallback =
        teachers.find((u) => u.id === stored) ?? teachers[0];
      updateParams({
        view: 'teacher',
        teacherId: fallback.id,
        classId: null,
      });
      return;
    }

    localStorage.setItem(VIEW_STORAGE_KEY, 'section');
    if (classId && classes.some((c) => c.id === classId)) {
      localStorage.setItem(CLASS_STORAGE_KEY, classId);
      if (teacherId || urlView === 'teacher') {
        updateParams({ view: 'section', teacherId: null });
      }
      return;
    }
    const stored = localStorage.getItem(CLASS_STORAGE_KEY);
    const fallback = classes.find((c) => c.id === stored) ?? classes[0];
    updateParams({
      view: 'section',
      classId: fallback.id,
      teacherId: null,
    });
  }, [
    classes,
    teachers,
    classId,
    teacherId,
    searchParams,
    updateParams,
  ]);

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
            view: null,
            classId: s.classId,
            teacherId: null,
            week: ymd(mondayOf(new Date(s.startsAt))),
          });
          setDialog({ type: 'session', session: s });
        })
        .catch((e) => {
          updateParams({ session: null });
          toast.error(e instanceof Error ? e.message : t('common.error'));
        });
    } else if (add === 'lesson' || add === 'break') {
      updateParams({ add: null });
      openNewSession(add === 'break' ? 'BREAK' : 'LESSON');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const load = useCallback(async () => {
    if (view === 'section' && !classId) return;
    if (view === 'teacher' && !teacherId) return;
    const seq = ++loadSeq.current;
    setLoading(true);
    try {
      const q = new URLSearchParams({
        from: weekStart.toISOString(),
        to: addDays(weekStart, 7).toISOString(),
        kind: 'all',
      });
      if (view === 'teacher') {
        q.set('teacherId', teacherId);
      } else {
        q.set('classId', classId);
        q.set('myCourses', 'false');
      }
      const holidayClassId = view === 'section' ? classId : undefined;
      const [s, h] = await Promise.all([
        api.schedule.list(q.toString()),
        api.schedule.holidays.list(
          ymd(days[0]),
          ymd(days[6]),
          holidayClassId,
        ),
      ]);
      if (seq !== loadSeq.current) return;
      setSessions(s.sessions);
      setHolidays(h);
      if (s.hasMore) {
        toast.info(t('schedule.truncatedNotice'));
      }
    } catch (e) {
      if (seq === loadSeq.current) {
        toast.error(e instanceof Error ? e.message : t('common.error'));
      }
    } finally {
      if (seq === loadSeq.current) setLoading(false);
    }
  }, [view, classId, teacherId, weekStart, days, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const classCourses = useMemo(
    () => courses.filter((c) => c.classId === classId),
    [courses, classId],
  );

  const teacherCourses = useMemo(
    () => courses.filter((c) => c.teacherId === teacherId),
    [courses, teacherId],
  );

  const teacherClassOptions = useMemo(() => {
    const ids = new Set(teacherCourses.map((c) => c.classId));
    for (const s of sessions) ids.add(s.classId);
    for (const c of classes ?? []) {
      // Homeroom sections for this teacher (breaks / unassigned slots).
      if ((c as { teacherId?: string }).teacherId === teacherId) {
        ids.add(c.id);
      }
    }
    return (classes ?? []).filter((c) => ids.has(c.id)) as SessionClassOpt[];
  }, [classes, teacherCourses, sessions, teacherId]);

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

  const sectionClassOptions = useMemo(() => {
    const opts: SelectOption[] = [];
    for (const g of groupedClasses) {
      for (const c of g.items) {
        opts.push({
          value: c.id,
          label: g.label ? classLabel(c) : c.name,
          ...(g.label ? { group: g.label } : {}),
        });
      }
    }
    return opts;
  }, [groupedClasses]);

  const teacherSelectOptions = useMemo(
    () => teachers.map((u) => ({ value: u.id, label: teacherLabel(u) })),
    [teachers],
  );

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

  const canEdit =
    view === 'section' ? !!selectedClass : !!selectedTeacher;
  const canAddHoliday = view === 'section' && !!selectedClass;

  function setViewMode(next: ViewMode) {
    if (next === 'teacher') {
      localStorage.setItem(VIEW_STORAGE_KEY, 'teacher');
      const stored = localStorage.getItem(TEACHER_STORAGE_KEY);
      const fallback =
        teachers.find((u) => u.id === stored) ?? teachers[0];
      updateParams({
        view: 'teacher',
        teacherId: fallback?.id ?? null,
        classId: null,
      });
    } else {
      localStorage.setItem(VIEW_STORAGE_KEY, 'section');
      const stored = localStorage.getItem(CLASS_STORAGE_KEY);
      const fallback =
        classes?.find((c) => c.id === stored) ?? classes?.[0];
      updateParams({
        view: 'section',
        classId: fallback?.id ?? null,
        teacherId: null,
      });
    }
  }

  const dialogClassId =
    dialog?.type === 'session'
      ? (dialog.session?.classId ??
        (view === 'section' ? classId : teacherClassOptions[0]?.id ?? ''))
      : classId;
  const dialogClass = classes?.find((c) => c.id === dialogClassId);
  const dialogCourses =
    view === 'teacher'
      ? teacherCourses
      : dialog?.type === 'session' && dialog.session
        ? courses.filter((c) => c.classId === dialog.session!.classId)
        : classCourses;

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
              disabled={!canAddHoliday}
              title={
                view === 'teacher'
                  ? t('schedule.holidayNeedsSection')
                  : undefined
              }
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

      <div className="es-card p-3 mb-3 flex flex-wrap items-center gap-3">
        <div className="es-segmented" role="radiogroup" aria-label={t('schedule.viewBy')}>
          <button
            type="button"
            role="radio"
            aria-checked={view === 'section'}
            className={view === 'section' ? 'is-active' : ''}
            onClick={() => setViewMode('section')}
          >
            {t('schedule.viewSection')}
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={view === 'teacher'}
            className={view === 'teacher' ? 'is-active' : ''}
            onClick={() => setViewMode('teacher')}
            disabled={!teachers.length}
          >
            {t('schedule.viewTeacher')}
          </button>
        </div>

        {view === 'section' ? (
          <div className="text-sm flex items-center gap-2">
            <span className="es-label">{t('classes.section')}</span>
            <Select
              size="sm"
              triggerClassName="min-w-[12rem]"
              value={selectedClass ? classId : ''}
              onChange={(value) =>
                updateParams({
                  classId: value,
                  view: null,
                  teacherId: null,
                })
              }
              disabled={!classes?.length}
              options={sectionClassOptions}
            />
          </div>
        ) : (
          <div className="text-sm flex items-center gap-2">
            <span className="es-label">{t('courses.teacher')}</span>
            <Select
              size="sm"
              triggerClassName="min-w-[12rem]"
              value={selectedTeacher ? teacherId : ''}
              onChange={(value) => {
                localStorage.setItem(TEACHER_STORAGE_KEY, value);
                updateParams({
                  view: 'teacher',
                  teacherId: value,
                  classId: null,
                });
              }}
              disabled={!teachers.length}
              options={teacherSelectOptions}
            />
          </div>
        )}

        <div className="es-week-nav ms-auto" role="navigation" aria-label={t('schedule.weekView')}>
          <button
            type="button"
            className="es-week-nav-btn"
            onClick={() => updateParams({ week: ymd(addDays(weekStart, -7)) })}
            aria-label={t('schedule.prevWeek')}
          >
            <ChevronLeft size={16} strokeWidth={2.25} className="rtl:-scale-x-100" aria-hidden />
          </button>
          <span className="es-week-nav-label tabular-nums">{weekLabel}</span>
          <button
            type="button"
            className="es-week-nav-btn"
            onClick={() => updateParams({ week: ymd(addDays(weekStart, 7)) })}
            aria-label={t('schedule.nextWeek')}
          >
            <ChevronRight size={16} strokeWidth={2.25} className="rtl:-scale-x-100" aria-hidden />
          </button>
          <button
            type="button"
            className="es-week-nav-today"
            onClick={() => updateParams({ week: null })}
            disabled={todayInWeek}
          >
            {t('schedule.today')}
          </button>
        </div>
      </div>

      {classes && classes.length === 0 ? (
        <p className="es-muted py-8 text-center">{t('schedule.noClasses')}</p>
      ) : view === 'teacher' && teachers.length === 0 ? (
        <p className="es-muted py-8 text-center">{t('schedule.noTeachers')}</p>
      ) : (
        <>
          <p className="text-xs es-muted mb-2 flex items-center gap-2">
            {view === 'teacher'
              ? t('schedule.teacherCalendarHint')
              : t('schedule.calendarHint')}
            {loading ? (
              <span aria-live="polite">· {t('common.loading')}</span>
            ) : null}
          </p>
          <WeekCalendar
            days={days}
            sessions={sessions}
            holidays={holidays}
            showClass={view === 'teacher'}
            onSlotClick={(day, minutes) => {
              if (!canEdit) return;
              const start = new Date(day);
              start.setHours(0, minutes, 0, 0);
              openNewSession('LESSON', start);
            }}
            onSessionClick={(s) => setDialog({ type: 'session', session: s })}
            onDayClick={(day, holiday) => {
              if (canAddHoliday) openHoliday(ymd(day), holiday);
            }}
          />
        </>
      )}

      {dialog?.type === 'session' && canEdit ? (
        <SessionDialog
          classId={dialogClassId}
          classLabel={
            view === 'teacher'
              ? selectedTeacher
                ? teacherLabel(selectedTeacher)
                : ''
              : classLabel(dialogClass ?? selectedClass)
          }
          courses={dialogCourses}
          classOptions={
            view === 'teacher'
              ? teacherClassOptions.length
                ? teacherClassOptions
                : ((classes ?? []) as SessionClassOpt[])
              : undefined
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
