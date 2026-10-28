#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/bb6e544d6049859906b93e3de388f597f178dc8b70e4c59906b1474171f35649/contract';
import endContract from '../../snapshots/bb6e544d6049859906b93e3de388f597f178dc8b70e4c59906b1474171f35649/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/e749f8025dd9edb2f3cce222ebc10d1c4f3255d1c76f33c3971337676c4ea7cb/contract';
import startContract from '../../snapshots/e749f8025dd9edb2f3cce222ebc10d1c4f3255d1c76f33c3971337676c4ea7cb/contract.json' with { type: 'json' };
import { Migration, MigrationCLI } from '@prisma/orm-sqlite/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createIndex({
        table: 'Conversation',
        index: 'Conversation_schoolId_participantAId_idx_592526da',
        columns: ['schoolId', 'participantAId'],
      }),
      this.createIndex({
        table: 'Conversation',
        index: 'Conversation_schoolId_participantBId_idx_6f3de269',
        columns: ['schoolId', 'participantBId'],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
