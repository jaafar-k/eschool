import 'dotenv/config';
import 'temporal-polyfill/global';
import sqlite from '@prisma/orm-sqlite/runtime';
import type { Contract } from './contract.d.ts';
import contractJson from './contract.json' with { type: 'json' };
import { ensureRuntimePaths, sqlitePath } from '../paths.js';

ensureRuntimePaths();

/** Prisma 8 SQLite client. Switch to @prisma/orm-postgres → db.orm.public.* later. */
export const db = sqlite<Contract>({
  contractJson,
  path: sqlitePath(),
});

export type AppDb = typeof db;
