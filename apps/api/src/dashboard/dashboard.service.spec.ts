vi.mock('../prisma/query-helpers.js', () => ({
  classIdsForSchool: vi.fn(async () => ['class-1']),
  classIdsOwnedByTeacher: vi.fn(async () => ['class-1']),
}));

import { Role } from '../prisma/enums.js';
import { DashboardService } from './dashboard.service.js';
import { AuthUser } from '../common/decorators.js';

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

  it('uses GradeEntry/AssignmentCompletion aggregate — not all()', async () => {
    const gradeEntry = makeChain({
      all: vi.fn(),
      aggregate: vi.fn().mockResolvedValue({ n: 0 }),
    });
    const assignmentCompletion = makeChain({
      all: vi.fn(),
      aggregate: vi.fn().mockResolvedValue({ n: 0 }),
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
        AttendanceRecord: makeChain({
          all: vi.fn().mockResolvedValue([]),
        }),
        GradeEntry: gradeEntry,
        AssignmentCompletion: assignmentCompletion,
      },
    };
    const service = new DashboardService(prisma as never);

    const result = await service.charts(admin);

    expect(gradeEntry.all).not.toHaveBeenCalled();
    expect(assignmentCompletion.all).not.toHaveBeenCalled();
    expect(gradeEntry.aggregate).toHaveBeenCalledTimes(5);
    expect(assignmentCompletion.aggregate).toHaveBeenCalledTimes(2);
    expect(result.gradesDistribution).toHaveLength(5);
    expect(result.homeworkCompletion).toEqual({
      done: 0,
      pending: 0,
      total: 0,
    });
  });
});
