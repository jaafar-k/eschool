vi.mock('../prisma/query-helpers.js', () => ({
  classIdsForSchool: vi.fn(async () => [
    'class-1',
    'class-owned',
    'class-other',
    'class-x',
    'class-enrolled',
    'class-mine',
  ]),
  classIdsForStudent: vi.fn(async (_prisma: unknown, studentId: string) => {
    void studentId;
    return ['class-enrolled', 'class-mine', 'class-1'];
  }),
  classIdsOwnedByTeacher: vi.fn(async () => ['class-1', 'class-owned']),
}));

import { ForbiddenException } from '@nestjs/common';
import { Role } from '../prisma/enums.js';
import { CoursesService } from './courses.service.js';
import { AuthUser } from '../common/decorators.js';
import { classIdsOwnedByTeacher } from '../prisma/query-helpers.js';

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
    const courseAll = vi.fn().mockResolvedValue([]);
    const courseAggregate = vi.fn().mockResolvedValue({ n: 0 });
    const assignmentAll = vi.fn().mockResolvedValue([]);
    const prisma = {
      orm: {
        Course: ormModel({ all: courseAll, aggregate: courseAggregate }),
        Assignment: ormModel({ all: assignmentAll }),
      },
    };
    const service = new CoursesService(prisma as never);

    await service.list({}, student);

    expect(courseAll).toHaveBeenCalled();
  });

  it('lists only courses the teacher teaches (not all courses in owned classes)', async () => {
    vi.mocked(classIdsOwnedByTeacher).mockClear();
    const mine = {
      id: 'course-math',
      name: 'Math',
      teacherId: 'teacher-1',
      classId: 'class-1',
      chapterLinks: 0,
    };
    const courseAll = vi.fn().mockResolvedValue([mine]);
    const courseAggregate = vi.fn().mockResolvedValue({ n: 1 });
    const prisma = {
      orm: {
        Course: ormModel({ all: courseAll, aggregate: courseAggregate }),
      },
    };
    const service = new CoursesService(prisma as never);

    const result = await service.list({}, teacher);

    // Must not expand to every course in sections the teacher touches.
    expect(classIdsOwnedByTeacher).not.toHaveBeenCalled();
    expect(courseAll).toHaveBeenCalled();
    expect(result).toEqual({
      courses: [
        {
          id: 'course-math',
          name: 'Math',
          teacherId: 'teacher-1',
          classId: 'class-1',
          _count: { chapters: 0 },
        },
      ],
      total: 1,
      hasMore: false,
      limit: 50,
      offset: 0,
    });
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
    const prisma = {
      orm: {
        Course: ormModel({ first: courseFirst }),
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
      class: { id: 'class-x', name: 'Class X', groupId: null },
      chapterLinks: [],
    };
    const courseFirst = vi
      .fn()
      .mockResolvedValueOnce(course)
      // assertCanEdit inside siblingCourseRows
      .mockResolvedValueOnce({ ...course, deletedAt: null })
      // siblingCourseRows load with class (no group → only self)
      .mockResolvedValueOnce({
        ...course,
        deletedAt: null,
        class: { id: 'class-x', name: 'Class X', groupId: null },
      });
    const classFirst = vi.fn();
    const prisma = {
      orm: {
        Course: ormModel({ first: courseFirst }),
        ClassRoom: ormModel({ first: classFirst }),
      },
    };
    const service = new CoursesService(prisma as never);

    const { chapterLinks: _chapterLinks, ...rest } = course;
    await expect(service.getOne('course-1', teacher)).resolves.toEqual({
      ...rest,
      chapters: [],
      siblingCourseCount: 1,
      siblingCourseIds: ['course-1'],
      siblingCourses: [
        { id: 'course-1', classId: 'class-x', label: 'Class X' },
      ],
    });
    expect(classFirst).not.toHaveBeenCalled();
  });
});

describe('CoursesService sectionCourseIds (shared chapters)', () => {
  const teacher: AuthUser = {
    id: 'teacher-1',
    email: 't@example.com',
    role: Role.TEACHER,
    schoolId: 'school-a',
    firstName: 'Tea',
    lastName: 'Cher',
  };

  it('creates one shared chapter and links it to all sibling section courses by default', async () => {
    const sourceCourse = {
      id: 'course-a',
      name: 'Math (G6)',
      teacherId: 'teacher-1',
      deletedAt: null,
      class: { id: 'class-a', groupId: 'group-6' },
    };
    const courseFirst = vi
      .fn()
      // assertCanEdit('course-a') at top of addChapter
      .mockResolvedValueOnce({
        id: 'course-a',
        teacherId: 'teacher-1',
        deletedAt: null,
      })
      // assertCanEdit inside siblingCourseRows
      .mockResolvedValueOnce({
        id: 'course-a',
        teacherId: 'teacher-1',
        deletedAt: null,
      })
      // siblingCourseRows direct course+class fetch
      .mockResolvedValueOnce(sourceCourse)
      // assertCanEdit('course-b') in addChapter's per-target loop
      .mockResolvedValueOnce({
        id: 'course-b',
        teacherId: 'teacher-1',
        deletedAt: null,
      });
    const classAll = vi
      .fn()
      .mockResolvedValue([{ id: 'class-a' }, { id: 'class-b' }]);
    const siblingAll = vi.fn().mockResolvedValue([
      {
        id: 'course-a',
        classId: 'class-a',
        class: {
          id: 'class-a',
          name: 'Class A',
          group: { id: 'group-6', name: 'Grade 6' },
        },
      },
      {
        id: 'course-b',
        classId: 'class-b',
        class: {
          id: 'class-b',
          name: 'Class B',
          group: { id: 'group-6', name: 'Grade 6' },
        },
      },
    ]);
    const chapterCourseAggregate = vi.fn().mockResolvedValue({ n: 0 });
    const chapterCourseCreateAll = vi.fn().mockResolvedValue([]);
    const chapterCreate = vi
      .fn()
      .mockResolvedValue({ id: 'ch-new', title: 'Unit 2', sortOrder: 0 });
    const prisma = {
      orm: {
        Course: ormModel({ first: courseFirst, all: siblingAll }),
        ClassRoom: ormModel({ all: classAll }),
        Chapter: ormModel({ create: chapterCreate }),
        ChapterCourse: ormModel({
          aggregate: chapterCourseAggregate,
          createAll: chapterCourseCreateAll,
        }),
      },
    };
    const service = new CoursesService(prisma as never);

    const result = await service.addChapter(
      'course-a',
      { title: 'Unit 2' },
      teacher,
    );

    expect(result.appliedToCourseCount).toBe(2);
    expect(chapterCreate).toHaveBeenCalledTimes(1);
    expect(chapterCourseCreateAll).toHaveBeenCalledWith([
      expect.objectContaining({ chapterId: 'ch-new', courseId: 'course-a' }),
      expect.objectContaining({ chapterId: 'ch-new', courseId: 'course-b' }),
    ]);
  });

  it('adds a chapter to only the current course when sectionCourseIds is empty', async () => {
    const courseFirst = vi.fn().mockResolvedValue({
      id: 'course-a',
      teacherId: 'teacher-1',
      deletedAt: null,
    });
    const chapterCourseAggregate = vi.fn().mockResolvedValue({ n: 0 });
    const chapterCourseCreateAll = vi.fn().mockResolvedValue([]);
    const chapterCreate = vi
      .fn()
      .mockResolvedValue({ id: 'ch-a', title: 'Unit 2', sortOrder: 0 });
    const prisma = {
      orm: {
        Course: ormModel({ first: courseFirst }),
        Chapter: ormModel({ create: chapterCreate }),
        ChapterCourse: ormModel({
          aggregate: chapterCourseAggregate,
          createAll: chapterCourseCreateAll,
        }),
      },
    };
    const service = new CoursesService(prisma as never);

    const result = await service.addChapter(
      'course-a',
      { title: 'Unit 2', sectionCourseIds: [] },
      teacher,
    );

    expect(result.appliedToCourseCount).toBe(1);
    expect(chapterCreate).toHaveBeenCalledTimes(1);
    expect(chapterCourseCreateAll).toHaveBeenCalledWith([
      expect.objectContaining({ chapterId: 'ch-a', courseId: 'course-a' }),
    ]);
  });

  it('addLesson links missing sectionCourseIds and creates one lesson', async () => {
    const chapterFirst = vi.fn().mockResolvedValue({
      id: 'ch-1',
      courseLinks: [
        {
          courseId: 'course-a',
          course: {
            id: 'course-a',
            teacherId: 'teacher-1',
            deletedAt: null,
            classId: 'class-1',
          },
        },
      ],
    });
    const courseFirst = vi.fn().mockResolvedValue({
      id: 'course-b',
      teacherId: 'teacher-1',
      deletedAt: null,
      classId: 'class-owned',
    });
    const chapterCourseCreateAll = vi.fn().mockResolvedValue([]);
    const lessonAggregate = vi.fn().mockResolvedValue({ n: 0 });
    const lessonCreate = vi.fn().mockResolvedValue({
      id: 'les-1',
      chapterId: 'ch-1',
      title: 'Intro',
      sortOrder: 0,
    });
    const prisma = {
      orm: {
        Chapter: ormModel({ first: chapterFirst }),
        Course: ormModel({ first: courseFirst }),
        ChapterCourse: ormModel({ createAll: chapterCourseCreateAll }),
        Lesson: ormModel({ create: lessonCreate, aggregate: lessonAggregate }),
      },
    };
    const service = new CoursesService(prisma as never);

    const result = await service.addLesson(
      'ch-1',
      { title: 'Intro', sectionCourseIds: ['course-b'] },
      teacher,
    );

    expect(result.appliedToCourseCount).toBe(2);
    expect(chapterCourseCreateAll).toHaveBeenCalledWith([
      expect.objectContaining({ chapterId: 'ch-1', courseId: 'course-b' }),
    ]);
    expect(lessonCreate).toHaveBeenCalledWith(
      expect.objectContaining({ chapterId: 'ch-1', title: 'Intro' }),
    );
  });

  it('rejects addLesson when the actor edits none of the chapter\'s linked courses', async () => {
    const chapterFirst = vi.fn().mockResolvedValue({
      id: 'ch-1',
      courseLinks: [
        {
          courseId: 'course-a',
          course: {
            id: 'course-a',
            teacherId: 'other-teacher',
            deletedAt: null,
            classId: 'class-1',
          },
        },
      ],
    });
    const prisma = { orm: { Chapter: ormModel({ first: chapterFirst }) } };
    const service = new CoursesService(prisma as never);

    await expect(
      service.addLesson('ch-1', { title: 'Intro' }, teacher),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
