import { Role } from '@prisma/client';
import { DashboardService } from './dashboard.service';
import { AuthUser } from '../common/decorators';

describe('DashboardService charts aggregates', () => {
  const admin: AuthUser = {
    id: 'admin-1',
    email: 'admin@example.com',
    role: Role.ADMIN,
    schoolId: 'school-a',
    firstName: 'Ada',
    lastName: 'Min',
  };

  it('uses gradeEntry.count / assignmentCompletion.count — not findMany', async () => {
    const gradeEntry = {
      findMany: jest.fn(),
      count: jest.fn().mockResolvedValue(0),
    };
    const assignmentCompletion = {
      findMany: jest.fn(),
      count: jest.fn().mockResolvedValue(0),
    };
    const prisma = {
      user: {
        groupBy: jest.fn().mockResolvedValue([]),
      },
      assignment: {
        groupBy: jest.fn().mockResolvedValue([]),
      },
      attendanceSession: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      attendanceRecord: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      gradeEntry,
      assignmentCompletion,
    };
    const service = new DashboardService(prisma as never);

    const result = await service.charts(admin);

    expect(gradeEntry.findMany).not.toHaveBeenCalled();
    expect(assignmentCompletion.findMany).not.toHaveBeenCalled();
    expect(gradeEntry.count).toHaveBeenCalledTimes(5);
    expect(assignmentCompletion.count).toHaveBeenCalledTimes(2);
    expect(result.gradesDistribution).toHaveLength(5);
    expect(result.homeworkCompletion).toEqual({
      done: 0,
      pending: 0,
      total: 0,
    });
  });
});
