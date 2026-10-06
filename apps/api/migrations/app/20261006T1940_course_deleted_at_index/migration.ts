#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/3fe4a38298eca2cc8f8d1cec5141f423971e8166c71a8cf60d50d37ea78e46c1/contract';
import startContract from '../../snapshots/3fe4a38298eca2cc8f8d1cec5141f423971e8166c71a8cf60d50d37ea78e46c1/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/800541fc2d5825706ed93092358e0629194dda296eb843bf2e05ec64a1486fbf/contract';
import endContract from '../../snapshots/800541fc2d5825706ed93092358e0629194dda296eb843bf2e05ec64a1486fbf/contract.json' with { type: 'json' };
import { Migration, MigrationCLI } from '@prisma/orm-sqlite/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createIndex({
        table: 'Course',
        index: 'Course_classId_deletedAt_idx_6beedff0',
        columns: ['classId', 'deletedAt'],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
