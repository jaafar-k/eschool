vi.mock('../prisma/query-helpers.js', () => ({
  classIdsForSchool: vi.fn(async () => ['class-1']),
  classIdsOwnedByTeacher: vi.fn(async () => ['class-1']),
  countMessagesSinceForSchool: vi.fn(async () => 5),
  countCommentsSinceForSchool: vi.fn(async () => 2),
}));

import { Role } from '../prisma/enums.js';
import { DashboardService } from './dashboard.service.js';
import { AuthUser } from '../common/decorators.js';
import {
  countCommentsSinceForSchool,
  countMessagesSinceForSchool,
} from '../prisma/query-helpers.js';

function makeChain(terminals: Record<string, unknown> = {}) {
  const chain: Record<string, unknown> = {};
  const self = () => chain;
  for (const m of [
    'where',
    'include',
    'select',
    'orderBy',
    'limit',
    'groupBy',
  ]) {
    chain[m] = vi.fn(self);
  }
  chain.first = vi.fn().mockResolvedValue(null);
  chain.all = vi.fn().mockResolvedValue([]);
  chain.aggregate = vi.fn().mockResolvedValue({ n: 0 });
  Object.assign(chain, terminals);
  return chain;
}

describe('DashboardService charts aggregates', () => {
  const admin: AuthUser = {
    id: 'admin-1',
    email: 'admin@example.com',
    role: Role.ADMIN,
    schoolId: 'school-a',
    firstName: 'Ada',
    lastName: 'Min',
  };

  it('uses GradeEntry/AssignmentCompletion aggregate - not all()', async () => {
    const gradeEntry = makeChain({
      all: vi.fn(),
      aggregate: vi.fn().mockResolvedValue({ n: 0 }),
    });
    const assignmentCompletion = makeChain({
      all: vi.fn(),
      aggregate: vi.fn().mockResolvedValue({ n: 0 }),
    });
    const attendanceRecord = makeChain({
      all: vi.fn(),
      aggregate: vi.fn().mockResolvedValue([]),
    });
    const prisma = {
      orm: {
        User: makeChain({
          aggregate: vi.fn().mockResolvedValue([{ role: Role.ADMIN, count: 0 }]),
        }),
        Assignment: makeChain({
          aggregate: vi.fn().mockResolvedValue([]),
          all: vi.fn().mockResolvedValue([]),
        }),
        AttendanceSession: makeChain({
          all: vi.fn().mockResolvedValue([]),
        }),
        AttendanceRecord: attendanceRecord,
        GradeEntry: gradeEntry,
        AssignmentCompletion: assignmentCompletion,
      },
    };
    const service = new DashboardService(prisma as never);

    const result = await service.charts(admin);

    expect(gradeEntry.all).not.toHaveBeenCalled();
    expect(assignmentCompletion.all).not.toHaveBeenCalled();
    expect(attendanceRecord.all).not.toHaveBeenCalled();
    expect(gradeEntry.aggregate).toHaveBeenCalledTimes(5);
    expect(assignmentCompletion.aggregate).toHaveBeenCalledTimes(2);
    expect(result.gradesDistribution).toHaveLength(5);
    expect(result.homeworkCompletion).toEqual({
      done: 0,
      pending: 0,
      total: 0,
    });
  });

  it('aggregates attendance trend via groupBy - not row all()', async () => {
    // Stay inside the 14-day trend window relative to "today"
    const now = new Date();
    const day = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
    );
    const dayKey = day.toISOString().slice(0, 10);
    const attendanceRecord = makeChain({
      all: vi.fn(),
      aggregate: vi.fn().mockResolvedValue([
        { sessionId: 's1', status: 'PRESENT', count: 3 },
        { sessionId: 's1', status: 'ABSENT', count: 1 },
      ]),
    });
    const prisma = {
      orm: {
        User: makeChain({
          aggregate: vi.fn().mockResolvedValue([]),
        }),
        Assignment: makeChain({
          aggregate: vi.fn().mockResolvedValue([]),
          all: vi.fn().mockResolvedValue([]),
        }),
        AttendanceSession: makeChain({
          all: vi.fn().mockResolvedValue([{ id: 's1', date: day }]),
        }),
        AttendanceRecord: attendanceRecord,
        GradeEntry: makeChain({
          aggregate: vi.fn().mockResolvedValue({ n: 0 }),
        }),
        AssignmentCompletion: makeChain({
          aggregate: vi.fn().mockResolvedValue({ n: 0 }),
        }),
      },
    };
    const service = new DashboardService(prisma as never);

    const result = await service.charts(admin);

    expect(attendanceRecord.all).not.toHaveBeenCalled();
    expect(attendanceRecord.groupBy).toHaveBeenCalledWith('sessionId', 'status');
    expect(attendanceRecord.aggregate).toHaveBeenCalled();
    const trendDay = result.attendanceTrend.find((d) => d.date === dayKey);
    expect(trendDay).toMatchObject({
      sessions: 1,
      present: 3,
      absent: 1,
      late: 0,
      excused: 0,
    });
  });
});

describe('DashboardService stats attention', () => {
  const admin: AuthUser = {
    id: 'admin-1',
    email: 'admin@example.com',
    role: Role.ADMIN,
    schoolId: 'school-a',
    firstName: 'Ada',
    lastName: 'Min',
  };

  it('returns attention counts for missing attendance and queues', async () => {
    const attendanceSession = makeChain({
      aggregate: vi.fn().mockResolvedValue({ n: 1 }),
      all: vi.fn().mockResolvedValue([{ classId: 'class-1' }]),
    });
    const prisma = {
      orm: {
        User: makeChain({
          aggregate: vi.fn().mockResolvedValue({ n: 40 }),
        }),
        ClassRoom: makeChain({
          aggregate: vi.fn().mockResolvedValue({ n: 2 }),
        }),
        AttendanceSession: attendanceSession,
        Assignment: makeChain({
          aggregate: vi
            .fn()
            .mockResolvedValueOnce({ n: 3 })
            .mockResolvedValueOnce({ n: 1 }),
        }),
      },
    };
    const service = new DashboardService(prisma as never);

    const result = await service.stats(admin);

    expect(result.attention).toEqual({
      classesMissingAttendance: 0,
      homeworkDueTomorrow: 3,
      testsThisWeek: 1,
      messagesToday: 5,
      commentsToday: 2,
    });
    expect(result.students).toBe(40);
    expect(result.classes).toBe(2);
    expect(countMessagesSinceForSchool).toHaveBeenCalledWith(
      prisma,
      'school-a',
      expect.any(Date),
    );
    expect(countCommentsSinceForSchool).toHaveBeenCalledWith(
      prisma,
      'school-a',
      expect.any(Date),
    );
  });
});
