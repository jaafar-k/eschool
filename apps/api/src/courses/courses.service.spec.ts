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

describe('CoursesService list/getOne scoping', () => {
  const student: AuthUser = {
    id: 'student-1',
    email: 's@example.com',
    role: Role.STUDENT,
    schoolId: 'school-a',
    firstName: 'Stu',
    lastName: 'Dent',
  };
  const parent: AuthUser = {
    ...student,
    id: 'parent-1',
    role: Role.PARENT,
  };
  const teacher: AuthUser = {
    ...student,
    id: 'teacher-1',
    role: Role.TEACHER,
  };

  it('lists only courses on enrolled classes for students', async () => {
    const prisma = {
      enrollment: {
        findMany: jest.fn().mockResolvedValue([{ classId: 'class-enrolled' }]),
      },
      course: { findMany: jest.fn().mockResolvedValue([]) },
      assignment: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const service = new CoursesService(prisma as never);

    await service.list({}, student);

    expect(prisma.course.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          classId: { in: ['class-enrolled'] },
        }),
      }),
    );
  });

  it('requires childId for parents listing courses', async () => {
    const service = new CoursesService({} as never);
    await expect(service.list({}, parent)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('rejects parent listing for an unlinked child', async () => {
    const prisma = {
      parentLink: { findUnique: jest.fn().mockResolvedValue(null) },
    };
    const service = new CoursesService(prisma as never);

    await expect(
      service.list({ childId: 'not-my-child' }, parent),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects student getOne when not enrolled', async () => {
    const prisma = {
      course: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'course-1',
          classId: 'class-other',
          name: 'Math',
          teacherId: 't1',
        }),
      },
      enrollment: { findMany: jest.fn().mockResolvedValue([{ classId: 'class-mine' }]) },
    };
    const service = new CoursesService(prisma as never);

    await expect(service.getOne('course-1', student)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('rejects teacher getOne for another teacher course on a foreign class', async () => {
    const prisma = {
      course: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'course-1',
          classId: 'class-x',
          name: 'Math',
          teacherId: 'other-teacher',
        }),
      },
      classRoom: { findFirst: jest.fn().mockResolvedValue(null) },
    };
    const service = new CoursesService(prisma as never);

    await expect(service.getOne('course-1', teacher)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('allows teacher getOne for their own course', async () => {
    const course = {
      id: 'course-1',
      classId: 'class-x',
      name: 'Math',
      teacherId: 'teacher-1',
    };
    const prisma = {
      course: { findFirst: jest.fn().mockResolvedValue(course) },
      classRoom: { findFirst: jest.fn() },
    };
    const service = new CoursesService(prisma as never);

    await expect(service.getOne('course-1', teacher)).resolves.toEqual(course);
    expect(prisma.classRoom.findFirst).not.toHaveBeenCalled();
  });
});
