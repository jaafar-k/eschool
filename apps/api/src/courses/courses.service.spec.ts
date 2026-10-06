vi.mock('../prisma/query-helpers.js', () => ({
  classIdsForSchool: vi.fn(async () => [
    'class-1',
    'class-owned',
    'class-other',
    'class-x',
    'class-enrolled',
    'class-mine',
  ]),
  classIdsOwnedByTeacher: vi.fn(async () => ['class-1', 'class-owned']),
}));

import { ForbiddenException } from '@nestjs/common';
import { Role } from '../prisma/enums.js';
import { CoursesService } from './courses.service.js';
import { AuthUser } from '../common/decorators.js';

function ormModel(terminals: Record<string, unknown> = {}) {
  const chain: Record<string, unknown> = {
    first: vi.fn().mockResolvedValue(null),
    all: vi.fn().mockResolvedValue([]),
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
    const first = vi.fn().mockResolvedValue(null);
    const create = vi.fn();
    const prisma = {
      orm: {
        ClassRoom: ormModel({ first }),
        Course: ormModel({ create }),
      },
    };
    const service = new CoursesService(prisma as never);

    await expect(
      service.create(
        { name: 'Math', classId: 'class-other', description: '' },
        teacher,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(first).toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
  });

  it('allows teacher create on an owned class and forces teacherId=self', async () => {
    const first = vi.fn().mockResolvedValue({
      id: 'class-owned',
      teacherId: 'teacher-1',
    });
    const create = vi.fn().mockResolvedValue({ id: 'course-1' });
    const prisma = {
      orm: {
        ClassRoom: ormModel({ first }),
        Course: ormModel({ create }),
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

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Science',
        description: '',
        classId: 'class-owned',
        teacherId: 'teacher-1',
        id: expect.any(String),
      }),
    );
  });

  it('allows admin create without teacher ownership filter', async () => {
    const first = vi.fn().mockResolvedValue({
      id: 'class-1',
      teacherId: 'teacher-9',
    });
    const create = vi.fn().mockResolvedValue({ id: 'course-2' });
    const prisma = {
      orm: {
        ClassRoom: ormModel({ first }),
        Course: ormModel({ create }),
        User: ormModel({
          first: vi.fn().mockResolvedValue({ id: 'teacher-9' }),
        }),
      },
    };
    const service = new CoursesService(prisma as never);

    await service.create(
      { name: 'Art', classId: 'class-1', teacherId: 'teacher-9' },
      admin,
    );

    expect(first).toHaveBeenCalled();
    expect(create).toHaveBeenCalled();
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
    const enrollAll = vi.fn().mockResolvedValue([{ classId: 'class-enrolled' }]);
    const courseAll = vi.fn().mockResolvedValue([]);
    const assignmentAll = vi.fn().mockResolvedValue([]);
    const prisma = {
      orm: {
        Enrollment: ormModel({ all: enrollAll }),
        Course: ormModel({ all: courseAll }),
        Assignment: ormModel({ all: assignmentAll }),
      },
    };
    const service = new CoursesService(prisma as never);

    await service.list({}, student);

    expect(enrollAll).toHaveBeenCalled();
    expect(courseAll).toHaveBeenCalled();
  });

  it('requires childId for parents listing courses', async () => {
    const service = new CoursesService({} as never);
    await expect(service.list({}, parent)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('rejects parent listing for an unlinked child', async () => {
    const first = vi.fn().mockResolvedValue(null);
    const prisma = {
      orm: { ParentLink: ormModel({ first }) },
    };
    const service = new CoursesService(prisma as never);

    await expect(
      service.list({ childId: 'not-my-child' }, parent),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects student getOne when not enrolled', async () => {
    const courseFirst = vi.fn().mockResolvedValue({
      id: 'course-1',
      classId: 'class-other',
      name: 'Math',
      teacherId: 't1',
    });
    const enrollAll = vi.fn().mockResolvedValue([{ classId: 'class-mine' }]);
    const prisma = {
      orm: {
        Course: ormModel({ first: courseFirst }),
        Enrollment: ormModel({ all: enrollAll }),
      },
    };
    const service = new CoursesService(prisma as never);

    await expect(service.getOne('course-1', student)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('rejects teacher getOne for another teacher course on a foreign class', async () => {
    const courseFirst = vi.fn().mockResolvedValue({
      id: 'course-1',
      classId: 'class-x',
      name: 'Math',
      teacherId: 'other-teacher',
    });
    const classFirst = vi.fn().mockResolvedValue(null);
    const prisma = {
      orm: {
        Course: ormModel({ first: courseFirst }),
        ClassRoom: ormModel({ first: classFirst }),
      },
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
    const courseFirst = vi.fn().mockResolvedValue(course);
    const classFirst = vi.fn();
    const prisma = {
      orm: {
        Course: ormModel({ first: courseFirst }),
        ClassRoom: ormModel({ first: classFirst }),
      },
    };
    const service = new CoursesService(prisma as never);

    await expect(service.getOne('course-1', teacher)).resolves.toEqual(course);
    expect(classFirst).not.toHaveBeenCalled();
  });
});
