import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import 'temporal-polyfill/global';
import sqlite from '@prisma/orm-sqlite/runtime';
import type { Contract } from './contract.d.ts';
import contractJson from './contract.json' with { type: 'json' };
import { ensureRuntimePaths, sqlitePath } from '../paths.js';

function createDb(databaseUrl: string) {
  const path = databaseUrl.replace(/^file:/, '');
  return sqlite<Contract>({ contractJson, path });
}

export type AppDb = ReturnType<typeof createDb>;

/**
 * Nest wrapper around Prisma 8 SQLite client.
 * Access models via `this.prisma.orm.User` (flat - no `public` namespace on SQLite).
 * On Postgres later: switch façade and use `orm.public.User`.
 */
@Injectable()
export class PrismaService implements OnModuleDestroy {
  readonly client: AppDb;

  constructor(config: ConfigService) {
    ensureRuntimePaths();
    const fromEnv = config.get<string>('DATABASE_URL')?.trim();
    this.client = createDb(fromEnv || `file:${sqlitePath()}`);
  }

  get orm() {
    return this.client.orm;
  }

  get sql() {
    return this.client.sql;
  }

  get raw() {
    return this.client.raw;
  }

  /** Run a SQL-builder / raw plan that returns rows. */
  async queryPlan<T = Record<string, unknown>>(plan: unknown): Promise<T[]> {
    const rows = await this.client.runtime().query(plan as never);
    return rows as unknown as T[];
  }

  transaction: AppDb['transaction'] = ((...args: Parameters<AppDb['transaction']>) =>
    this.client.transaction(...args)) as AppDb['transaction'];

  async onModuleDestroy() {
    await this.client.close();
  }
}
