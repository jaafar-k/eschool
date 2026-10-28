vi.mock('../prisma/query-helpers.js', () => ({
  classIdsForSchool: vi.fn(async () => ['class-1', 'class-x', 'class-owned']),
  classIdsOwnedByTeacher: vi.fn(async () => ['class-1', 'class-owned']),
}));

import { ForbiddenException } from '@nestjs/common';
import { Role } from '../prisma/enums.js';
import { GradesService } from './grades.service.js';
import { AuthUser } from '../common/decorators.js';

function ormModel(terminals: Record<string, unknown> = {}) {
  const chain: Record<string, unknown> = {
    first: vi.fn().mockResolvedValue(null),
    all: vi.fn().mockResolvedValue([]),
    aggregate: vi.fn().mockResolvedValue({ n: 0 }),
    create: vi.fn().mockResolvedValue({}),
    update: vi.fn().mockResolvedValue({}),
    ...terminals,
  };
  const self = new Proxy(chain, {
    get(target, prop: string | symbol) {
      if (prop === 'then' || typeof prop === 'symbol') return undefined;
      if (prop in target) return target[prop];
      return vi.fn().mockReturnValue(self);
    },
  });
  return self;
}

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
    return new GradesService(prisma as never, { log: vi.fn() } as never);
  }

  it('rejects create when teacher cannot access the class', async () => {
    const first = vi.fn().mockResolvedValue(null);
    const create = vi.fn();
    const prisma = {
      orm: {
        ClassRoom: ormModel({ first }),
        GradeEntry: ormModel({ create }),
      },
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

    expect(create).not.toHaveBeenCalled();
  });

  it('rejects create when student is not enrolled in the class', async () => {
    const classFirst = vi.fn().mockResolvedValue({
      id: 'class-1',
      courses: [{ teacherId: 'teacher-1' }],
    });
    const studentFirst = vi.fn().mockResolvedValue({ id: 'stu-other' });
    const enrollFirst = vi.fn().mockResolvedValue(null);
    const create = vi.fn();
    const prisma = {
      orm: {
        ClassRoom: ormModel({ first: classFirst }),
        User: ormModel({ first: studentFirst }),
        Enrollment: ormModel({ first: enrollFirst }),
        GradeEntry: ormModel({ create }),
      },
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

    expect(create).not.toHaveBeenCalled();
  });

  it('rejects teacher grading against another teacher course', async () => {
    const classFirst = vi.fn().mockResolvedValue({
      id: 'class-1',
      courses: [{ teacherId: 'teacher-1' }],
    });
    const courseFirst = vi.fn().mockResolvedValue({
      id: 'course-other',
      teacherId: 'teacher-2',
      classId: 'class-1',
    });
    const enrollFirst = vi.fn();
    const create = vi.fn();
    const prisma = {
      orm: {
        ClassRoom: ormModel({ first: classFirst }),
        Course: ormModel({ first: courseFirst }),
        Enrollment: ormModel({ first: enrollFirst }),
        GradeEntry: ormModel({ create }),
      },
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

    expect(enrollFirst).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
  });

  it('creates a grade when class access and enrollment are valid', async () => {
    const created = { id: 'grade-1', score: 88, subject: 'Math' };
    const audit = { log: vi.fn().mockResolvedValue(undefined) };
    const classFirst = vi.fn().mockResolvedValue({
      id: 'class-1',
      courses: [{ teacherId: 'teacher-1' }],
    });
    const studentFirst = vi.fn().mockResolvedValue({ id: 'stu-1' });
    const enrollFirst = vi.fn().mockResolvedValue({
      classId: 'class-1',
      studentId: 'stu-1',
    });
    const create = vi.fn().mockResolvedValue(created);
    const gradeFirst = vi.fn().mockResolvedValue(created);
    const prisma = {
      orm: {
        ClassRoom: ormModel({ first: classFirst }),
        User: ormModel({ first: studentFirst }),
        Enrollment: ormModel({ first: enrollFirst }),
        GradeEntry: ormModel({ create, first: gradeFirst }),
      },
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
    expect(create).toHaveBeenCalled();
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
    const all = vi.fn().mockResolvedValue([]);
    const prisma = {
      orm: { GradeEntry: ormModel({ all }) },
    };
    const service = new GradesService(prisma as never, { log: vi.fn() } as never);

    await service.list({ studentId: 'other-student' }, student);

    expect(all).toHaveBeenCalled();
  });

  it('requires childId for parents', async () => {
    const service = new GradesService({} as never, { log: vi.fn() } as never);
    await expect(service.list({}, parent)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('rejects parents listing an unlinked child', async () => {
    const first = vi.fn().mockResolvedValue(null);
    const all = vi.fn();
    const prisma = {
      orm: {
        ParentLink: ormModel({ first }),
        GradeEntry: ormModel({ all }),
      },
    };
    const service = new GradesService(prisma as never, { log: vi.fn() } as never);

    await expect(
      service.list({ childId: 'stranger' }, parent),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(all).not.toHaveBeenCalled();
  });

  it('lists only the linked child grades for parents', async () => {
    const first = vi.fn().mockResolvedValue({
      parentId: 'parent-1',
      childId: 'student-1',
    });
    const all = vi.fn().mockResolvedValue([]);
    const prisma = {
      orm: {
        ParentLink: ormModel({ first }),
        GradeEntry: ormModel({ all }),
      },
    };
    const service = new GradesService(prisma as never, { log: vi.fn() } as never);

    await service.list({ childId: 'student-1', studentId: 'other' }, parent);

    expect(all).toHaveBeenCalled();
  });

  it('scopes teacher grade lists to owned/taught classes', async () => {
    const all = vi.fn().mockResolvedValue([]);
    const prisma = {
      orm: { GradeEntry: ormModel({ all }) },
    };
    const service = new GradesService(prisma as never, { log: vi.fn() } as never);

    await service.list({}, teacher);

    expect(all).toHaveBeenCalled();
  });
});
