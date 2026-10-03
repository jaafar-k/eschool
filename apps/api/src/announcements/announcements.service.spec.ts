import { ForbiddenException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { AnnouncementsService } from './announcements.service';
import { AuthUser } from '../common/decorators';

describe('AnnouncementsService list classId authorization (H2)', () => {
  const student: AuthUser = {
    id: 'student-1',
    email: 's@example.com',
    role: Role.STUDENT,
    schoolId: 'school-a',
    firstName: 'Stu',
    lastName: 'Dent',
  };

  it('rejects classId outside classIdsForViewer', async () => {
    const prisma = {
      enrollment: {
        findMany: jest.fn().mockResolvedValue([{ classId: 'class-allowed' }]),
      },
      announcement: { findMany: jest.fn() },
    };
    const service = new AnnouncementsService(prisma as never);

    await expect(
      service.list({ classId: 'class-forbidden' } as never, student),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(prisma.announcement.findMany).not.toHaveBeenCalled();
  });

  it('narrows to allowed classId when present in viewer set', async () => {
    const prisma = {
      enrollment: {
        findMany: jest.fn().mockResolvedValue([{ classId: 'class-allowed' }]),
      },
      announcement: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const service = new AnnouncementsService(prisma as never);

    await service.list({ classId: 'class-allowed' } as never, student);

    expect(prisma.announcement.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          classId: { in: ['class-allowed'] },
        }),
      }),
    );
  });
});
