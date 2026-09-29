/** Local-time calendar helpers for the weekly timetable. */

export const SLOT_MINUTES = 30;
export const DEFAULT_START_HOUR = 7;
export const DEFAULT_END_HOUR = 19;

export function mondayOf(d: Date) {
  const start = new Date(d);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  return start;
}

export function addDays(d: Date, n: number) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Local YYYY-MM-DD. */
export function ymd(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Parses local YYYY-MM-DD (noon avoids DST edge cases). */
export function parseYmd(s: string | null): Date | null {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(`${s}T12:00:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Value for <input type="datetime-local">. */
export function toLocalInput(d: Date) {
  return `${ymd(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Minutes since local midnight of `day`, clamped to [0, 1440]. */
export function minutesInDay(date: Date, day: Date) {
  const mins = (date.getTime() - day.getTime()) / 60000;
  return Math.max(0, Math.min(24 * 60, mins));
}

export function formatHm(minutes: number) {
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

export type Positioned<T> = { item: T; lane: number; lanes: number };

/** Assigns side-by-side lanes to overlapping intervals (per overlap cluster). */
export function layoutOverlaps<T>(
  items: T[],
  range: (item: T) => [number, number],
): Positioned<T>[] {
  const sorted = [...items].sort((a, b) => {
    const [as, ae] = range(a);
    const [bs, be] = range(b);
    return as - bs || be - ae;
  });
  const out: Positioned<T>[] = [];
  let cluster: Positioned<T>[] = [];
  let laneEnds: number[] = [];
  let clusterEnd = -Infinity;

  const flush = () => {
    for (const p of cluster) p.lanes = laneEnds.length;
    out.push(...cluster);
    cluster = [];
    laneEnds = [];
  };

  for (const item of sorted) {
    const [s, e] = range(item);
    if (s >= clusterEnd) flush();
    let lane = laneEnds.findIndex((end) => end <= s);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(e);
    } else {
      laneEnds[lane] = e;
    }
    cluster.push({ item, lane, lanes: 1 });
    clusterEnd = Math.max(clusterEnd, e);
  }
  flush();
  return out;
}
