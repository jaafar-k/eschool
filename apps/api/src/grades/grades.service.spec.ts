import { ForbiddenException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { GradesService } from './grades.service';
import { AuthUser } from '../common/decorators';

describe('GradesService create authorization', () => {
  const teacher: AuthUser = {
    id: 'teacher-1',
    email: 't@example.com',
    role: Role.TEACHER,
    schoolId: 'school-a',
    firstName: 'Tea',
    lastName: 'Cher',
  };

  function makeService(prisma: Record<string, unknown>) {
    return new GradesService(prisma as never, { log: jest.fn() } as never);
  }

  it('rejects create when teacher cannot access the class', async () => {
    const prisma = {
      classRoom: { findFirst: jest.fn().mockResolvedValue(null) },
      gradeEntry: { create: jest.fn() },
    };
    const service = makeService(prisma);

    await expect(
      service.create(
        {
          classId: 'class-x',
          studentId: 'stu-1',
          subject: 'Math',
          score: 90,
        },
        teacher,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(prisma.gradeEntry.create).not.toHaveBeenCalled();
  });

  it('rejects create when student is not enrolled in the class', async () => {
    const prisma = {
      classRoom: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'class-1',
          courses: [{ teacherId: 'teacher-1' }],
        }),
      },
      enrollment: { findUnique: jest.fn().mockResolvedValue(null) },
      gradeEntry: { create: jest.fn() },
    };
    const service = makeService(prisma);

    await expect(
      service.create(
        {
          classId: 'class-1',
          studentId: 'stu-other',
          subject: 'Math',
          score: 90,
        },
        teacher,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(prisma.gradeEntry.create).not.toHaveBeenCalled();
  });

  it('rejects teacher grading against another teacher course', async () => {
    const prisma = {
      classRoom: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'class-1',
          courses: [{ teacherId: 'teacher-1' }],
        }),
      },
      course: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'course-other',
          teacherId: 'teacher-2',
          classId: 'class-1',
        }),
      },
      enrollment: { findUnique: jest.fn() },
      gradeEntry: { create: jest.fn() },
    };
    const service = makeService(prisma);

    await expect(
      service.create(
        {
          classId: 'class-1',
          studentId: 'stu-1',
          subject: 'Math',
          score: 90,
          courseId: 'course-other',
        },
        teacher,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(prisma.enrollment.findUnique).not.toHaveBeenCalled();
    expect(prisma.gradeEntry.create).not.toHaveBeenCalled();
  });

  it('creates a grade when class access and enrollment are valid', async () => {
    const created = { id: 'grade-1', score: 88, subject: 'Math' };
    const audit = { log: jest.fn().mockResolvedValue(undefined) };
    const prisma = {
      classRoom: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'class-1',
          courses: [{ teacherId: 'teacher-1' }],
        }),
      },
      enrollment: {
        findUnique: jest.fn().mockResolvedValue({
          classId: 'class-1',
          studentId: 'stu-1',
        }),
      },
      gradeEntry: { create: jest.fn().mockResolvedValue(created) },
    };
    const service = new GradesService(prisma as never, audit as never);

    const result = await service.create(
      {
        classId: 'class-1',
        studentId: 'stu-1',
        subject: 'Math',
        score: 88,
      },
      teacher,
    );

    expect(result).toEqual(created);
    expect(prisma.gradeEntry.create).toHaveBeenCalled();
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'GRADE_CREATE',
        entityId: 'grade-1',
      }),
    );
  });
});

describe('GradesService list scoping', () => {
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

  it('forces students to their own studentId even if another is requested', async () => {
    const prisma = {
      gradeEntry: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const service = new GradesService(prisma as never, { log: jest.fn() } as never);

    await service.list({ studentId: 'other-student' }, student);

    expect(prisma.gradeEntry.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ studentId: 'student-1' }),
      }),
    );
  });

  it('requires childId for parents', async () => {
    const service = new GradesService({} as never, { log: jest.fn() } as never);
    await expect(service.list({}, parent)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('rejects parents listing an unlinked child', async () => {
    const prisma = {
      parentLink: { findUnique: jest.fn().mockResolvedValue(null) },
      gradeEntry: { findMany: jest.fn() },
    };
    const service = new GradesService(prisma as never, { log: jest.fn() } as never);

    await expect(
      service.list({ childId: 'stranger' }, parent),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.gradeEntry.findMany).not.toHaveBeenCalled();
  });

  it('lists only the linked child grades for parents', async () => {
    const prisma = {
      parentLink: {
        findUnique: jest.fn().mockResolvedValue({
          parentId: 'parent-1',
          childId: 'student-1',
        }),
      },
      gradeEntry: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const service = new GradesService(prisma as never, { log: jest.fn() } as never);

    await service.list({ childId: 'student-1', studentId: 'other' }, parent);

    expect(prisma.gradeEntry.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ studentId: 'student-1' }),
      }),
    );
  });

  it('scopes teacher grade lists to owned/taught classes', async () => {
    const prisma = {
      gradeEntry: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const service = new GradesService(prisma as never, { log: jest.fn() } as never);

    await service.list({}, teacher);

    expect(prisma.gradeEntry.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          class: expect.objectContaining({
            schoolId: 'school-a',
            OR: expect.any(Array),
          }),
        }),
      }),
    );
  });
});
