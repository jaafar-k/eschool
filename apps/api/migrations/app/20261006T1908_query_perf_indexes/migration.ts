#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/3fe4a38298eca2cc8f8d1cec5141f423971e8166c71a8cf60d50d37ea78e46c1/contract';
import endContract from '../../snapshots/3fe4a38298eca2cc8f8d1cec5141f423971e8166c71a8cf60d50d37ea78e46c1/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/410685eff249b92470d50adbf8f5fc44343f5a193972d40b4b2427e3e8bbe725/contract';
import startContract from '../../snapshots/410685eff249b92470d50adbf8f5fc44343f5a193972d40b4b2427e3e8bbe725/contract.json' with { type: 'json' };
import { Migration, MigrationCLI } from '@prisma/orm-sqlite/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createIndex({
        table: 'Announcement',
        index: 'Announcement_classId_deletedAt_idx_6beedff0',
        columns: ['classId', 'deletedAt'],
      }),
      this.createIndex({
        table: 'Assignment',
        index: 'Assignment_classId_deletedAt_dueAt_idx_57280fc5',
        columns: ['classId', 'deletedAt', 'dueAt'],
      }),
      this.createIndex({
        table: 'Assignment',
        index: 'Assignment_classId_deletedAt_idx_6beedff0',
        columns: ['classId', 'deletedAt'],
      }),
      this.createIndex({
        table: 'Attachment',
        index: 'Attachment_targetType_targetId_deletedAt_idx_9659efdf',
        columns: ['targetType', 'targetId', 'deletedAt'],
      }),
      this.createIndex({
        table: 'AttendanceSession',
        index: 'AttendanceSession_classId_deletedAt_idx_6beedff0',
        columns: ['classId', 'deletedAt'],
      }),
      this.createIndex({
        table: 'ClassRoom',
        index: 'ClassRoom_schoolId_deletedAt_idx_a1e99c2f',
        columns: ['schoolId', 'deletedAt'],
      }),
      this.createIndex({
        table: 'GradeEntry',
        index: 'GradeEntry_studentId_deletedAt_idx_e022676a',
        columns: ['studentId', 'deletedAt'],
      }),
      this.createIndex({
        table: 'ScheduleSession',
        index: 'ScheduleSession_classId_startsAt_idx_06efb0c2',
        columns: ['classId', 'startsAt'],
      }),
      this.createIndex({
        table: 'User',
        index: 'User_schoolId_deletedAt_idx_a1e99c2f',
        columns: ['schoolId', 'deletedAt'],
      }),
      this.createIndex({
        table: 'User',
        index: 'User_schoolId_role_idx_d0d049d1',
        columns: ['schoolId', 'role'],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
