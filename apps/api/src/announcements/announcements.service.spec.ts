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

describe('AnnouncementsService parent + getOne scoping', () => {
  const parent: AuthUser = {
    id: 'parent-1',
    email: 'p@example.com',
    role: Role.PARENT,
    schoolId: 'school-a',
    firstName: 'Pat',
    lastName: 'Ent',
  };
  const student: AuthUser = {
    id: 'student-1',
    email: 's@example.com',
    role: Role.STUDENT,
    schoolId: 'school-a',
    firstName: 'Stu',
    lastName: 'Dent',
  };

  it('requires childId for parent list', async () => {
    const service = new AnnouncementsService({} as never);
    await expect(service.list({} as never, parent)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('rejects parent list for unlinked child', async () => {
    const prisma = {
      parentLink: { findUnique: jest.fn().mockResolvedValue(null) },
      announcement: { findMany: jest.fn() },
    };
    const service = new AnnouncementsService(prisma as never);

    await expect(
      service.list({ childId: 'x' } as never, parent),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('allows parent getOne with linked child enrolled in the class', async () => {
    const row = { id: 'a1', classId: 'class-1' };
    const prisma = {
      announcement: { findFirst: jest.fn().mockResolvedValue(row) },
      parentLink: {
        findUnique: jest.fn().mockResolvedValue({
          parentId: 'parent-1',
          childId: 'student-1',
        }),
      },
      enrollment: {
        findMany: jest.fn().mockResolvedValue([{ classId: 'class-1' }]),
      },
    };
    const service = new AnnouncementsService(prisma as never);

    await expect(
      service.getOne('a1', parent, 'student-1'),
    ).resolves.toEqual(row);
  });

  it('rejects student getOne when not enrolled in announcement class', async () => {
    const prisma = {
      announcement: {
        findFirst: jest.fn().mockResolvedValue({ id: 'a1', classId: 'class-x' }),
      },
      enrollment: {
        findMany: jest.fn().mockResolvedValue([{ classId: 'class-mine' }]),
      },
    };
    const service = new AnnouncementsService(prisma as never);

    await expect(service.getOne('a1', student)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });
});
