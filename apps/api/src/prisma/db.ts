import 'dotenv/config';
import 'temporal-polyfill/global';
import sqlite from '@prisma/orm-sqlite/runtime';
import type { Contract } from './contract.d.ts';
import contractJson from './contract.json' with { type: 'json' };

const path =
  process.env.DATABASE_URL?.replace(/^file:/, '') ?? './prisma/dev.db';

/** Prisma 8 SQLite client. Switch to @prisma/orm-postgres → db.orm.public.* later. */
export const db = sqlite<Contract>({
  contractJson,
  path,
});

export type AppDb = typeof db;
