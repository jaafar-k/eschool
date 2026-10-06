/** Shared Prisma 8 client for CLI scripts (seed, e2e). */
export { db } from '../src/prisma/db.js';
export type { AppDb } from '../src/prisma/db.js';
export { newId } from '../src/prisma/ids.js';
export {
  asIntBool,
  fromIntBool,
  toInstant,
  fromInstant,
} from '../src/prisma/dates.js';
export * from '../src/prisma/enums.js';
