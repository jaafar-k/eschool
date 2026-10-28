#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/79581db75be9008a33ce569eef4c6a3e538efe86f349f233fbcb3b33c59f7958/contract';
import startContract from '../../snapshots/79581db75be9008a33ce569eef4c6a3e538efe86f349f233fbcb3b33c59f7958/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/e749f8025dd9edb2f3cce222ebc10d1c4f3255d1c76f33c3971337676c4ea7cb/contract';
import endContract from '../../snapshots/e749f8025dd9edb2f3cce222ebc10d1c4f3255d1c76f33c3971337676c4ea7cb/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  col,
  fn,
  foreignKey,
  primaryKey,
  unique,
} from '@prisma/orm-sqlite/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        table: 'SchoolBlockedWord',
        columns: [
          col('action', 'TEXT', { notNull: true }),
          col('createdAt', 'TEXT', { notNull: true, default: fn('now()') }),
          col('id', 'TEXT', { notNull: true }),
          col('lang', 'TEXT', { notNull: true }),
          col('schoolId', 'TEXT', { notNull: true }),
          col('word', 'TEXT', { notNull: true }),
        ],
        constraints: [
          primaryKey(['id']),
          unique(['schoolId', 'lang', 'word']),
          foreignKey(['schoolId'], 'School', ['id'], { onDelete: 'cascade' }),
        ],
      }),
      this.createIndex({
        table: 'SchoolBlockedWord',
        index: 'SchoolBlockedWord_schoolId_idx_82b454d7',
        columns: ['schoolId'],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
