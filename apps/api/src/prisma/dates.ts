import 'temporal-polyfill/global';

/**
 * SQLite DateTime codec uses JS Date (.toISOString).
 * Keep Date in app code; Temporal Instant is for Postgres targets.
 */
export function toInstant(value: Date | string | number): Date {
  if (value instanceof Date) return value;
  return new Date(value);
}

/** Normalize DateTime read values to Date (already Date on SQLite). */
export function fromInstant(
  value: Date | string | Temporal.Instant | null | undefined,
): Date | null {
  if (value == null) return null;
  if (value instanceof Date) return value;
  if (typeof value === 'string') return new Date(value);
  if (typeof (value as Temporal.Instant).epochMilliseconds === 'number') {
    return new Date((value as Temporal.Instant).epochMilliseconds);
  }
  return new Date(String(value));
}

/** SQLite experimental: booleans stored as Int 0/1. */
export const asIntBool = (v: boolean | number | null | undefined): number =>
  v === true || v === 1 ? 1 : 0;

export const fromIntBool = (v: number | boolean | null | undefined): boolean =>
  v === true || v === 1;
