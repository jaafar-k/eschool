import { ForbiddenException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { CoursesService } from './courses.service';
import { AuthUser } from '../common/decorators';

describe('CoursesService create teacher ownership (H5)', () => {
  const teacher: AuthUser = {
    id: 'teacher-1',
    email: 't@example.com',
    role: Role.TEACHER,
    schoolId: 'school-a',
    firstName: 'Tea',
    lastName: 'Cher',
  };

  const admin: AuthUser = {
    id: 'admin-1',
    email: 'a@example.com',
    role: Role.ADMIN,
    schoolId: 'school-a',
    firstName: 'Ada',
    lastName: 'Min',
  };

  it('rejects teacher create on a class they do not own', async () => {
    const prisma = {
      classRoom: { findFirst: jest.fn().mockResolvedValue(null) },
      course: { create: jest.fn() },
    };
    const service = new CoursesService(prisma as never);

    await expect(
      service.create(
        { name: 'Math', classId: 'class-other', description: '' },
        teacher,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(prisma.classRoom.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: 'class-other',
          schoolId: 'school-a',
          OR: expect.any(Array),
        }),
      }),
    );
    expect(prisma.course.create).not.toHaveBeenCalled();
  });

  it('allows teacher create on an owned class and forces teacherId=self', async () => {
    const prisma = {
      classRoom: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'class-owned',
          teacherId: 'teacher-1',
        }),
      },
      course: {
        create: jest.fn().mockResolvedValue({ id: 'course-1' }),
      },
    };
    const service = new CoursesService(prisma as never);

    await service.create(
      {
        name: 'Science',
        classId: 'class-owned',
        description: '',
        teacherId: 'other-teacher',
      },
      teacher,
    );

    expect(prisma.course.create).toHaveBeenCalledWith({
      data: {
        name: 'Science',
        description: '',
        classId: 'class-owned',
        teacherId: 'teacher-1',
      },
    });
  });

  it('allows admin create without teacher ownership filter', async () => {
    const prisma = {
      classRoom: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'class-1',
          teacherId: 'teacher-9',
        }),
      },
      course: {
        create: jest.fn().mockResolvedValue({ id: 'course-2' }),
      },
    };
    const service = new CoursesService(prisma as never);

    await service.create(
      { name: 'Art', classId: 'class-1', teacherId: 'teacher-9' },
      admin,
    );

    expect(prisma.classRoom.findFirst).toHaveBeenCalledWith({
      where: {
        id: 'class-1',
        schoolId: 'school-a',
        deletedAt: null,
      },
    });
    expect(prisma.course.create).toHaveBeenCalled();
  });
});
