import { createId } from '@paralleldrive/cuid2';

/** Prisma 8 SQLite has no @default(cuid()) - generate ids in app code. */
export function newId(): string {
  return createId();
}
