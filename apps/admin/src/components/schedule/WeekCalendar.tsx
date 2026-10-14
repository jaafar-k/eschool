import { type CSSProperties, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Coffee, Plus, TreePalm } from 'lucide-react';
import type { ScheduleHoliday, ScheduleSession } from '../../lib/api';
import {
  DEFAULT_END_HOUR,
  DEFAULT_START_HOUR,
  SLOT_MINUTES,
  formatHm,
  layoutOverlaps,
  minutesInDay,
  ymd,
} from '../../lib/calendar';

const ROW_PX = 30;
const MIN_BLOCK_PX = 20;

const SUBJECT_COLORS = [
  'var(--brand-primary)',
  'var(--leaf)',
  'var(--brand-secondary)',
  'var(--dusk)',
  'var(--sun)',
] as const;

function subjectColor(subject: string) {
  let h = 0;
  for (let i = 0; i < subject.length; i++) h = (h + subject.charCodeAt(i) * 17) % 5;
  return SUBJECT_COLORS[h];
}

function sessionClassLabel(s: ScheduleSession) {
  const c = s.class;
  if (!c) return '';
  return c.group ? `${c.group.name} · ${c.name}` : c.name;
}

type Props = {
  days: Date[];
  sessions: ScheduleSession[];
  holidays: ScheduleHoliday[];
  /** Teacher view: surface section on each block (sessions span many classes). */
  showClass?: boolean;
  onSlotClick: (day: Date, minutes: number) => void;
  onSessionClick: (session: ScheduleSession) => void;
  /** `holiday` undefined → mark a new holiday on that day. */
  onDayClick: (day: Date, holiday?: ScheduleHoliday) => void;
};

export function WeekCalendar({
  days,
  sessions,
  holidays,
  showClass = false,
  onSlotClick,
  onSessionClick,
  onDayClick,
}: Props) {
  const { t, i18n } = useTranslation();
  const todayKey = ymd(new Date());

  const byDay = useMemo(() => {
    const map = new Map<string, ScheduleSession[]>();
    for (const s of sessions) {
      const key = ymd(new Date(s.startsAt));
      const list = map.get(key);
      if (list) list.push(s);
      else map.set(key, [s]);
    }
    return map;
  }, [sessions]);

  const holidaysByDay = useMemo(() => {
    const map = new Map<string, ScheduleHoliday[]>();
    for (const h of holidays) {
      const key = h.date.slice(0, 10);
      // Class-specific holidays first so the header opens the most specific one
      const list = map.get(key) ?? [];
      if (h.classId) list.unshift(h);
      else list.push(h);
      map.set(key, list);
    }
    return map;
  }, [holidays]);

  // Auto-expand the default window to fit sessions outside it
  const [startMin, endMin] = useMemo(() => {
    let lo = DEFAULT_START_HOUR * 60;
    let hi = DEFAULT_END_HOUR * 60;
    for (const day of days) {
      for (const s of byDay.get(ymd(day)) ?? []) {
        const a = minutesInDay(new Date(s.startsAt), day);
        const b = minutesInDay(new Date(s.endsAt), day);
        lo = Math.min(lo, Math.floor(a / 60) * 60);
        hi = Math.max(hi, Math.ceil(Math.max(b, a + SLOT_MINUTES) / 60) * 60);
      }
    }
    return [lo, Math.min(hi, 24 * 60)];
  }, [days, byDay]);

  const rows = (endMin - startMin) / SLOT_MINUTES;
  const slotStarts = Array.from({ length: rows }, (_, i) => startMin + i * SLOT_MINUTES);

  const timeFmt = (iso: string) =>
    new Date(iso).toLocaleTimeString(i18n.language, {
      hour: '2-digit',
      minute: '2-digit',
    });

  const gridStyle = {
    '--tt-row': `${ROW_PX}px`,
    '--tt-rows': rows,
  } as CSSProperties;

  return (
    <div className="es-tt" style={gridStyle}>
      <div className="es-tt-grid">
        <div className="es-tt-corner" aria-hidden />
        {days.map((day) => {
          const key = ymd(day);
          const dayHolidays = holidaysByDay.get(key) ?? [];
          return (
            <div
              key={key}
              className={`es-tt-dayhead${key === todayKey ? ' is-today' : ''}${
                dayHolidays.length ? ' is-holiday' : ''
              }`}
            >
              <button
                type="button"
                className="es-tt-daybtn"
                onClick={() => onDayClick(day, dayHolidays[0])}
                title={
                  dayHolidays.length
                    ? t('schedule.editHoliday')
                    : t('schedule.markHoliday')
                }
              >
                <span className="es-tt-weekday">
                  {day.toLocaleDateString(i18n.language, { weekday: 'short' })}
                </span>
                <span className="es-tt-date">
                  {day.toLocaleDateString(i18n.language, {
                    day: 'numeric',
                    month: 'short',
                  })}
                </span>
              </button>
              {dayHolidays.map((h) => (
                <button
                  key={h.id}
                  type="button"
                  className="es-tt-holiday-chip"
                  onClick={() => onDayClick(day, h)}
                  title={h.classId ? h.class?.name : t('schedule.scopeSchool')}
                >
                  <TreePalm size={12} aria-hidden />
                  <span className="truncate">{h.name}</span>
                </button>
              ))}
            </div>
          );
        })}

        <div className="es-tt-times" aria-hidden>
          {slotStarts.map((m) => (
            <div key={m} className="es-tt-time">
              {m % 60 === 0 ? formatHm(m) : ''}
            </div>
          ))}
        </div>

        {days.map((day) => {
          const key = ymd(day);
          const isHoliday = holidaysByDay.has(key);
          const positioned = layoutOverlaps(byDay.get(key) ?? [], (s) => {
            const a = minutesInDay(new Date(s.startsAt), day);
            return [a, Math.max(minutesInDay(new Date(s.endsAt), day), a + 1)];
          });
          const dayLabel = day.toLocaleDateString(i18n.language, {
            weekday: 'long',
            day: 'numeric',
            month: 'short',
          });
          return (
            <div
              key={key}
              className={`es-tt-col${isHoliday ? ' is-holiday' : ''}${
                key === todayKey ? ' is-today' : ''
              }`}
            >
              {slotStarts.map((m) => (
                <button
                  key={m}
                  type="button"
                  className="es-tt-slot"
                  onClick={() => onSlotClick(day, m)}
                  aria-label={`${t('schedule.addAt')} ${dayLabel} ${formatHm(m)}`}
                >
                  <Plus size={12} aria-hidden />
                </button>
              ))}
              {positioned.map(({ item: s, lane, lanes }) => {
                const a = minutesInDay(new Date(s.startsAt), day);
                const b = minutesInDay(new Date(s.endsAt), day);
                const isBreak = s.kind === 'BREAK';
                const className = showClass ? sessionClassLabel(s) : '';
                const style = {
                  top: `${((a - startMin) / SLOT_MINUTES) * ROW_PX}px`,
                  height: `${Math.max(((b - a) / SLOT_MINUTES) * ROW_PX - 2, MIN_BLOCK_PX)}px`,
                  insetInlineStart: `calc(${(lane * 100) / lanes}% + 2px)`,
                  width: `calc(${100 / lanes}% - 4px)`,
                  '--tt-color': isBreak ? 'var(--muted)' : subjectColor(s.subject),
                } as CSSProperties;
                const compact = b - a < (className ? 50 : 45);
                const tipParts = [
                  s.title,
                  className || null,
                  `${timeFmt(s.startsAt)}–${timeFmt(s.endsAt)}`,
                  s.room || null,
                ].filter(Boolean);
                return (
                  <button
                    key={s.id}
                    type="button"
                    className={`es-tt-block${isBreak ? ' is-break' : ''}${
                      compact ? ' is-compact' : ''
                    }${className ? ' has-class' : ''}`}
                    style={style}
                    onClick={() => onSessionClick(s)}
                    title={tipParts.join(' · ')}
                  >
                    <span className="es-tt-block-title">
                      {isBreak ? <Coffee size={12} aria-hidden /> : null}
                      {s.title}
                    </span>
                    {className ? (
                      <span className="es-tt-block-class">{className}</span>
                    ) : null}
                    <span className="es-tt-block-meta">
                      {timeFmt(s.startsAt)}–{timeFmt(s.endsAt)}
                      {!isBreak && s.room ? ` · ${s.room}` : ''}
                    </span>
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
