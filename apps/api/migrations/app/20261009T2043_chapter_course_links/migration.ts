#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/79581db75be9008a33ce569eef4c6a3e538efe86f349f233fbcb3b33c59f7958/contract';
import endContract from '../../snapshots/79581db75be9008a33ce569eef4c6a3e538efe86f349f233fbcb3b33c59f7958/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/800541fc2d5825706ed93092358e0629194dda296eb843bf2e05ec64a1486fbf/contract';
import startContract from '../../snapshots/800541fc2d5825706ed93092358e0629194dda296eb843bf2e05ec64a1486fbf/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  col,
  dataTransform,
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
        table: 'ChapterCourse',
        columns: [
          col('chapterId', 'TEXT', { notNull: true }),
          col('courseId', 'TEXT', { notNull: true }),
          col('createdAt', 'TEXT', { notNull: true, default: fn('now()') }),
          col('id', 'TEXT', { notNull: true }),
        ],
        constraints: [
          primaryKey(['id']),
          unique(['chapterId', 'courseId']),
          foreignKey(['chapterId'], 'Chapter', ['id'], { onDelete: 'cascade' }),
          foreignKey(['courseId'], 'Course', ['id'], { onDelete: 'cascade' }),
        ],
      }),
      this.createIndex({
        table: 'ChapterCourse',
        index: 'ChapterCourse_chapterId_idx_411dd3d6',
        columns: ['chapterId'],
      }),
      this.createIndex({
        table: 'ChapterCourse',
        index: 'ChapterCourse_courseId_idx_12f72d2a',
        columns: ['courseId'],
      }),
      // Preserve existing 1:1 chapter→course links before courseId is dropped.
      dataTransform({
        id: 'backfill.ChapterCourse.fromChapter',
        label: 'Backfill ChapterCourse from Chapter.courseId',
        table: 'ChapterCourse',
        description:
          'Insert ChapterCourse rows from Chapter.id + Chapter.courseId',
        run: () =>
          `INSERT INTO "ChapterCourse" ("id", "chapterId", "courseId", "createdAt")
SELECT lower(hex(randomblob(12))), "id", "courseId", COALESCE("createdAt", datetime('now'))
FROM "Chapter"
WHERE "courseId" IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM "ChapterCourse" AS cc
    WHERE cc."chapterId" = "Chapter"."id" AND cc."courseId" = "Chapter"."courseId"
  )`,
      }),
      this.recreateTable({
        tableName: 'Chapter',
        contractTable: {
          columns: [
            {
              name: 'createdAt',
              typeSql: 'TEXT',
              defaultSql: "DEFAULT (datetime('now'))",
              nullable: false,
            },
            { name: 'id', typeSql: 'TEXT', defaultSql: '', nullable: false },
            {
              name: 'sortOrder',
              typeSql: 'INTEGER',
              defaultSql: 'DEFAULT 0',
              nullable: false,
            },
            { name: 'title', typeSql: 'TEXT', defaultSql: '', nullable: false },
          ],
          primaryKey: { columns: ['id'] },
          uniques: [],
          foreignKeys: [],
        },
        schemaColumnNames: ['courseId', 'createdAt', 'id', 'sortOrder', 'title'],
        indexes: [],
        summary:
          'Recreates table Chapter to drop courseId (links now live on ChapterCourse)',
        postchecks: [],
        operationClass: 'destructive',
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
