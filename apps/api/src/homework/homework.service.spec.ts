import { ForbiddenException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { HomeworkService } from './homework.service';
import { AuthUser } from '../common/decorators';

describe('HomeworkService list classId authorization (H1)', () => {
  const student: AuthUser = {
    id: 'student-1',
    email: 's@example.com',
    role: Role.STUDENT,
    schoolId: 'school-a',
    firstName: 'Stu',
    lastName: 'Dent',
  };

  function makeService(prisma: Record<string, unknown>) {
    return new HomeworkService(prisma as never);
  }

  it('rejects student classId filter outside enrolled classes', async () => {
    const prisma = {
      enrollment: {
        findMany: jest.fn().mockResolvedValue([{ classId: 'class-enrolled' }]),
      },
      assignment: { findMany: jest.fn() },
    };
    const service = makeService(prisma);

    await expect(
      service.list({ classId: 'class-other-school' } as never, student),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(prisma.assignment.findMany).not.toHaveBeenCalled();
  });

  it('allows student classId filter for an enrolled class', async () => {
    const prisma = {
      enrollment: {
        findMany: jest.fn().mockResolvedValue([{ classId: 'class-enrolled' }]),
      },
      assignment: {
        findMany: jest.fn().mockResolvedValue([]),
      },
    };
    const service = makeService(prisma);

    await service.list({ classId: 'class-enrolled' } as never, student);

    expect(prisma.assignment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ classId: 'class-enrolled' }),
      }),
    );
  });
});
