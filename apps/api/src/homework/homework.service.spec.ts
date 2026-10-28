vi.mock('../prisma/query-helpers.js', () => ({
  classIdsForSchool: vi.fn(async () => [
    'class-1',
    'class-enrolled',
    'class-mine',
    'class-other',
    'class-x',
    'class-other-school',
  ]),
  classIdsForStudent: vi.fn(async (_prisma: unknown, studentId: string) => {
    void studentId;
    return ['class-1', 'class-enrolled', 'class-mine'];
  }),
  classIdsOwnedByTeacher: vi.fn(async () => ['class-1']),
}));

import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { AssignmentType, GradingMode, Role } from '../prisma/enums.js';
import { HomeworkService } from './homework.service.js';
import { AuthUser } from '../common/decorators.js';
import { classIdsForStudent } from '../prisma/query-helpers.js';

function ormModel(terminals: Record<string, unknown> = {}) {
  const chain: Record<string, unknown> = {
    first: vi.fn().mockResolvedValue(null),
    all: vi.fn().mockResolvedValue([]),
    create: vi.fn().mockResolvedValue({}),
    update: vi.fn().mockResolvedValue({}),
    upsert: vi.fn().mockResolvedValue({}),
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
    const assignAll = vi.fn();
    const prisma = {
      orm: {
        Assignment: ormModel({ all: assignAll }),
      },
    };
    const service = makeService(prisma);

    await expect(
      service.list({ classId: 'class-other-school' } as never, student),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(assignAll).not.toHaveBeenCalled();
  });

  it('allows student classId filter for an enrolled class', async () => {
    const assignAll = vi.fn().mockResolvedValue([]);
    const prisma = {
      orm: {
        Assignment: ormModel({ all: assignAll }),
      },
    };
    const service = makeService(prisma);

    await service.list({ classId: 'class-enrolled' } as never, student);

    expect(assignAll).toHaveBeenCalled();
  });
});

describe('HomeworkService parent + getOne access', () => {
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
  const teacher: AuthUser = {
    ...student,
    id: 'teacher-1',
    role: Role.TEACHER,
  };

  it('requires childId for parent list', async () => {
    const service = new HomeworkService({} as never);
    await expect(service.list({} as never, parent)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('rejects parent list for unlinked child', async () => {
    const first = vi.fn().mockResolvedValue(null);
    const assignAll = vi.fn();
    const prisma = {
      orm: {
        ParentLink: ormModel({ first }),
        Assignment: ormModel({ all: assignAll }),
      },
    };
    const service = new HomeworkService(prisma as never);

    await expect(
      service.list({ childId: 'stranger' } as never, parent),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('lists only the linked child enrolled classes for parents', async () => {
    const linkFirst = vi.fn().mockResolvedValue({
      parentId: 'parent-1',
      childId: 'student-1',
    });
    const assignAll = vi.fn().mockResolvedValue([]);
    const prisma = {
      orm: {
        ParentLink: ormModel({ first: linkFirst }),
        Assignment: ormModel({ all: assignAll }),
      },
    };
    const service = new HomeworkService(prisma as never);

    await service.list({ childId: 'student-1' } as never, parent);

    expect(assignAll).toHaveBeenCalled();
  });

  it('rejects student getOne when not enrolled', async () => {
    const assignFirst = vi.fn().mockResolvedValue({
      id: 'a1',
      classId: 'class-other',
      steps: [],
      questions: [],
      maxRetries: 0,
    });
    const enrollAll = vi.fn().mockResolvedValue([{ classId: 'class-mine' }]);
    const prisma = {
      orm: {
        Assignment: ormModel({ first: assignFirst }),
        Enrollment: ormModel({ all: enrollAll }),
      },
    };
    const service = new HomeworkService(prisma as never);

    await expect(service.getOne('a1', student)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('rejects teacher getOne for a class they do not teach', async () => {
    const assignFirst = vi.fn().mockResolvedValue({
      id: 'a1',
      classId: 'class-x',
      steps: [],
      questions: [],
      maxRetries: 0,
    });
    const classFirst = vi.fn().mockResolvedValue(null);
    const prisma = {
      orm: {
        Assignment: ormModel({ first: assignFirst }),
        ClassRoom: ormModel({ first: classFirst }),
      },
    };
    const service = new HomeworkService(prisma as never);

    await expect(service.getOne('a1', teacher)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  const quizDetail = {
    id: 'a1',
    classId: 'class-1',
    maxRetries: 2,
    steps: [],
    questions: [
      {
        id: 'q1',
        type: 'MC',
        prompt: '2+2?',
        points: 1,
        sortOrder: 0,
        options: [
          { id: 'o1', label: '4', isCorrect: 1, sortOrder: 0 },
          { id: 'o2', label: '5', isCorrect: 0, sortOrder: 1 },
        ],
      },
    ],
  };

  it('hides answer key on getOne while quiz retries remain', async () => {
    const assignFirst = vi.fn().mockResolvedValue(quizDetail);
    const completionFirst = vi.fn().mockResolvedValue({
      id: 'c1',
      done: 1,
      submissionText: null,
      submittedAt: new Date(),
      score: 0,
      feedback: null,
      gradedAt: new Date(),
      attemptCount: 1,
      answers: [
        {
          questionId: 'q1',
          optionId: 'o2',
          isCorrect: 0,
          pointsAwarded: 0,
        },
      ],
    });
    const prisma = {
      orm: {
        Assignment: ormModel({ first: assignFirst }),
        AssignmentCompletion: ormModel({ first: completionFirst }),
        Attachment: ormModel({ all: vi.fn().mockResolvedValue([]) }),
      },
    };
    const service = new HomeworkService(prisma as never);

    const result = await service.getOne('a1', student);

    expect(result.retriesRemaining).toBe(2);
    expect(result.questions[0].options[0]).not.toHaveProperty('isCorrect');
    expect(result.quizAnswers[0]).toMatchObject({
      questionId: 'q1',
      optionId: 'o2',
      isCorrect: null,
      pointsAwarded: null,
    });
  });

  it('reveals answer key on getOne when quiz retries are exhausted', async () => {
    const assignFirst = vi.fn().mockResolvedValue(quizDetail);
    const completionFirst = vi.fn().mockResolvedValue({
      id: 'c1',
      done: 1,
      submissionText: null,
      submittedAt: new Date(),
      score: 1,
      feedback: null,
      gradedAt: new Date(),
      attemptCount: 3,
      answers: [
        {
          questionId: 'q1',
          optionId: 'o1',
          isCorrect: 1,
          pointsAwarded: 1,
        },
      ],
    });
    const prisma = {
      orm: {
        Assignment: ormModel({ first: assignFirst }),
        AssignmentCompletion: ormModel({ first: completionFirst }),
        Attachment: ormModel({ all: vi.fn().mockResolvedValue([]) }),
      },
    };
    const service = new HomeworkService(prisma as never);

    const result = await service.getOne('a1', student);

    expect(result.retriesRemaining).toBe(0);
    expect(result.questions[0].options[0]).toMatchObject({ isCorrect: true });
    expect(result.quizAnswers[0]).toMatchObject({
      isCorrect: true,
      pointsAwarded: 1,
    });
  });
});

describe('HomeworkService setCompletion', () => {
  const student: AuthUser = {
    id: 'student-1',
    email: 's@example.com',
    role: Role.STUDENT,
    schoolId: 'school-a',
    firstName: 'Stu',
    lastName: 'Dent',
  };

  it('requires done or submissionText', async () => {
    const assignFirst = vi.fn().mockResolvedValue({
      id: 'a1',
      classId: 'class-1',
    });
    const upsert = vi.fn();
    const prisma = {
      orm: {
        Assignment: ormModel({ first: assignFirst }),
        AssignmentCompletion: ormModel({ upsert }),
      },
    };
    const service = new HomeworkService(prisma as never);

    await expect(
      service.setCompletion('a1', {}, student),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(upsert).not.toHaveBeenCalled();
  });

  it('rejects submission when student is not enrolled in the class', async () => {
    const assignFirst = vi.fn().mockResolvedValue({
      id: 'a1',
      classId: 'class-1',
    });
    const enrollFirst = vi.fn().mockResolvedValue(null);
    const upsert = vi.fn();
    const prisma = {
      orm: {
        Assignment: ormModel({ first: assignFirst }),
        Enrollment: ormModel({ first: enrollFirst }),
        AssignmentCompletion: ormModel({ upsert }),
      },
    };
    const service = new HomeworkService(prisma as never);

    await expect(
      service.setCompletion('a1', { done: true }, student),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(upsert).not.toHaveBeenCalled();
  });

  it('forces student submissions to self even if another studentId is sent', async () => {
    const completion = { id: 'c1', done: 1, studentId: 'student-1' };
    const assignFirst = vi.fn().mockResolvedValue({
      id: 'a1',
      classId: 'class-1',
    });
    const enrollFirst = vi.fn().mockResolvedValue({
      classId: 'class-1',
      studentId: 'student-1',
    });
    const completionFirst = vi.fn().mockResolvedValue(null);
    const upsert = vi.fn().mockResolvedValue(completion);
    const prisma = {
      orm: {
        Assignment: ormModel({ first: assignFirst }),
        Enrollment: ormModel({ first: enrollFirst }),
        AssignmentCompletion: ormModel({
          first: completionFirst,
          upsert,
        }),
      },
    };
    const service = new HomeworkService(prisma as never);

    await service.setCompletion(
      'a1',
      { done: true, studentId: 'other-student' },
      student,
    );

    expect(enrollFirst).toHaveBeenCalled();
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({ studentId: 'student-1' }),
      }),
    );
  });

  it('requires teacher to pass studentId when marking completion', async () => {
    const teacher: AuthUser = {
      ...student,
      id: 'teacher-1',
      role: Role.TEACHER,
    };
    const assignFirst = vi.fn().mockResolvedValue({
      id: 'a1',
      classId: 'class-1',
    });
    const upsert = vi.fn();
    const prisma = {
      orm: {
        Assignment: ormModel({ first: assignFirst }),
        AssignmentCompletion: ormModel({ upsert }),
      },
    };
    const service = new HomeworkService(prisma as never);

    await expect(
      service.setCompletion('a1', { done: true }, teacher),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('upserts completion for the authenticated student', async () => {
    const completion = { id: 'c1', done: 1, studentId: 'student-1' };
    const assignFirst = vi.fn().mockResolvedValue({
      id: 'a1',
      classId: 'class-1',
    });
    const enrollFirst = vi.fn().mockResolvedValue({
      classId: 'class-1',
      studentId: 'student-1',
    });
    const completionFirst = vi.fn().mockResolvedValue(null);
    const upsert = vi.fn().mockResolvedValue(completion);
    const prisma = {
      orm: {
        Assignment: ormModel({ first: assignFirst }),
        Enrollment: ormModel({ first: enrollFirst }),
        AssignmentCompletion: ormModel({
          first: completionFirst,
          upsert,
        }),
      },
    };
    const service = new HomeworkService(prisma as never);

    const result = await service.setCompletion(
      'a1',
      { done: true, submissionText: 'My work' },
      student,
    );

    expect(result).toMatchObject({ id: 'c1', done: true, studentId: 'student-1' });
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          assignmentId: 'a1',
          studentId: 'student-1',
          done: 1,
          submissionText: 'My work',
        }),
      }),
    );
  });

  it('clears grade fields when a submission is reopened', async () => {
    const assignFirst = vi.fn().mockResolvedValue({
      id: 'a1',
      classId: 'class-1',
    });
    const enrollFirst = vi.fn().mockResolvedValue({
      classId: 'class-1',
      studentId: 'student-1',
    });
    const completionFirst = vi.fn().mockResolvedValue({
      done: 1,
      submittedAt: new Date(),
      score: 90,
      feedback: 'ok',
    });
    const upsert = vi.fn().mockResolvedValue({ done: 0 });
    const prisma = {
      orm: {
        Assignment: ormModel({ first: assignFirst }),
        Enrollment: ormModel({ first: enrollFirst }),
        AssignmentCompletion: ormModel({
          first: completionFirst,
          upsert,
        }),
      },
    };
    const service = new HomeworkService(prisma as never);

    await service.setCompletion('a1', { done: false }, student);

    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        update: expect.objectContaining({
          done: 0,
          submittedAt: null,
          score: null,
          feedback: null,
          gradedAt: null,
          gradedById: null,
        }),
      }),
    );
  });
});

describe('HomeworkService gradeCompletion', () => {
  const teacher: AuthUser = {
    id: 'teacher-1',
    email: 't@example.com',
    role: Role.TEACHER,
    schoolId: 'school-a',
    firstName: 'Tea',
    lastName: 'Cher',
  };

  function editableAssignment(gradingMode: GradingMode, maxScore: number | null = 100) {
    return {
      id: 'a1',
      classId: 'class-1',
      gradingMode,
      maxScore,
      type: AssignmentType.HOMEWORK,
    };
  }

  it('rejects grading when gradingMode is NONE', async () => {
    const assignFirst = vi.fn().mockResolvedValue(editableAssignment(GradingMode.NONE));
    const classFirst = vi.fn().mockResolvedValue({ id: 'class-1' });
    const upsert = vi.fn();
    const prisma = {
      orm: {
        Assignment: ormModel({ first: assignFirst }),
        ClassRoom: ormModel({ first: classFirst }),
        AssignmentCompletion: ormModel({ upsert }),
      },
    };
    const service = new HomeworkService(prisma as never);

    await expect(
      service.gradeCompletion(
        'a1',
        { studentId: 'student-1', score: 80 },
        teacher,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(upsert).not.toHaveBeenCalled();
  });

  it('rejects manual grading when gradingMode is AUTO', async () => {
    const assignFirst = vi.fn().mockResolvedValue(editableAssignment(GradingMode.AUTO));
    const classFirst = vi.fn().mockResolvedValue({ id: 'class-1' });
    const upsert = vi.fn();
    const prisma = {
      orm: {
        Assignment: ormModel({ first: assignFirst }),
        ClassRoom: ormModel({ first: classFirst }),
        AssignmentCompletion: ormModel({ upsert }),
      },
    };
    const service = new HomeworkService(prisma as never);

    await expect(
      service.gradeCompletion(
        'a1',
        { studentId: 'student-1', score: 80 },
        teacher,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(upsert).not.toHaveBeenCalled();
  });

  it('rejects negative scores', async () => {
    const assignFirst = vi
      .fn()
      .mockResolvedValue(editableAssignment(GradingMode.MANUAL));
    const classFirst = vi.fn().mockResolvedValue({ id: 'class-1' });
    const enrollFirst = vi.fn().mockResolvedValue({
      classId: 'class-1',
      studentId: 'student-1',
    });
    const upsert = vi.fn();
    const prisma = {
      orm: {
        Assignment: ormModel({ first: assignFirst }),
        ClassRoom: ormModel({ first: classFirst }),
        User: ormModel({
          all: vi.fn().mockResolvedValue([{ id: 'student-1' }]),
        }),
        Enrollment: ormModel({ first: enrollFirst }),
        AssignmentCompletion: ormModel({ upsert }),
      },
    };
    const service = new HomeworkService(prisma as never);

    await expect(
      service.gradeCompletion(
        'a1',
        { studentId: 'student-1', score: -1 },
        teacher,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(upsert).not.toHaveBeenCalled();
  });

  it('rejects score above maxScore', async () => {
    const assignFirst = vi
      .fn()
      .mockResolvedValue(editableAssignment(GradingMode.MANUAL, 50));
    const classFirst = vi.fn().mockResolvedValue({ id: 'class-1' });
    const enrollFirst = vi.fn().mockResolvedValue({
      classId: 'class-1',
      studentId: 'student-1',
    });
    const upsert = vi.fn();
    const prisma = {
      orm: {
        Assignment: ormModel({ first: assignFirst }),
        ClassRoom: ormModel({ first: classFirst }),
        User: ormModel({
          all: vi.fn().mockResolvedValue([{ id: 'student-1' }]),
        }),
        Enrollment: ormModel({ first: enrollFirst }),
        AssignmentCompletion: ormModel({ upsert }),
      },
    };
    const service = new HomeworkService(prisma as never);

    await expect(
      service.gradeCompletion(
        'a1',
        { studentId: 'student-1', score: 51 },
        teacher,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(upsert).not.toHaveBeenCalled();
  });

  it('rejects grading a student who is not in the class', async () => {
    const assignFirst = vi
      .fn()
      .mockResolvedValue(editableAssignment(GradingMode.MANUAL));
    const classFirst = vi.fn().mockResolvedValue({ id: 'class-1' });
    const enrollFirst = vi.fn().mockResolvedValue(null);
    const upsert = vi.fn();
    const prisma = {
      orm: {
        Assignment: ormModel({ first: assignFirst }),
        ClassRoom: ormModel({ first: classFirst }),
        User: ormModel({
          all: vi.fn().mockResolvedValue([{ id: 'student-x' }]),
        }),
        Enrollment: ormModel({ first: enrollFirst }),
        AssignmentCompletion: ormModel({ upsert }),
      },
    };
    const service = new HomeworkService(prisma as never);

    await expect(
      service.gradeCompletion(
        'a1',
        { studentId: 'student-x', score: 80 },
        teacher,
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(upsert).not.toHaveBeenCalled();
  });

  it('rejects teacher grading when they do not own the class', async () => {
    const assignFirst = vi
      .fn()
      .mockResolvedValue(editableAssignment(GradingMode.MANUAL));
    const classFirst = vi.fn().mockResolvedValue(null);
    const upsert = vi.fn();
    const prisma = {
      orm: {
        Assignment: ormModel({ first: assignFirst }),
        ClassRoom: ormModel({ first: classFirst }),
        AssignmentCompletion: ormModel({ upsert }),
      },
    };
    const service = new HomeworkService(prisma as never);

    await expect(
      service.gradeCompletion(
        'a1',
        { studentId: 'student-1', score: 80 },
        teacher,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(upsert).not.toHaveBeenCalled();
  });

  it('stores score and feedback for MANUAL grading', async () => {
    const graded = { id: 'c1', score: 92, feedback: 'Nice', done: 1 };
    const assignFirst = vi
      .fn()
      .mockResolvedValue(editableAssignment(GradingMode.MANUAL));
    const classFirst = vi.fn().mockResolvedValue({ id: 'class-1' });
    const enrollFirst = vi.fn().mockResolvedValue({
      classId: 'class-1',
      studentId: 'student-1',
    });
    const upsert = vi.fn().mockResolvedValue(graded);
    const prisma = {
      orm: {
        Assignment: ormModel({ first: assignFirst }),
        ClassRoom: ormModel({ first: classFirst }),
        User: ormModel({
          all: vi.fn().mockResolvedValue([{ id: 'student-1' }]),
        }),
        Enrollment: ormModel({ first: enrollFirst }),
        AssignmentCompletion: ormModel({ upsert }),
      },
    };
    const service = new HomeworkService(prisma as never);

    const result = await service.gradeCompletion(
      'a1',
      { studentId: 'student-1', score: 92, feedback: 'Nice' },
      teacher,
    );

    expect(result).toMatchObject({ id: 'c1', score: 92, feedback: 'Nice', done: true });
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          studentId: 'student-1',
          score: 92,
          feedback: 'Nice',
          gradedById: 'teacher-1',
        }),
      }),
    );
  });
});

describe('HomeworkService submitQuiz', () => {
  const student: AuthUser = {
    id: 'student-1',
    email: 's@example.com',
    role: Role.STUDENT,
    schoolId: 'school-a',
    firstName: 'Stu',
    lastName: 'Dent',
  };

  const quizAssignment = {
    id: 'a1',
    classId: 'class-1',
    gradingMode: GradingMode.AUTO,
    maxScore: 2,
    maxRetries: 0,
    questions: [
      {
        id: 'q1',
        points: 1,
        options: [
          { id: 'o1', isCorrect: 1 },
          { id: 'o2', isCorrect: 0 },
        ],
      },
      {
        id: 'q2',
        points: 1,
        options: [
          { id: 'o3', isCorrect: 0 },
          { id: 'o4', isCorrect: 1 },
        ],
      },
    ],
  };

  it('rejects quiz submit on MANUAL assignments', async () => {
    const assignFirst = vi.fn().mockResolvedValue({
      ...quizAssignment,
      gradingMode: GradingMode.MANUAL,
    });
    const prisma = {
      orm: { Assignment: ormModel({ first: assignFirst }) },
    };
    const service = new HomeworkService(prisma as never);

    await expect(
      service.submitQuiz(
        'a1',
        { answers: [{ questionId: 'q1', optionId: 'o1' }] },
        student,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects quiz with no questions', async () => {
    const assignFirst = vi.fn().mockResolvedValue({
      ...quizAssignment,
      questions: [],
    });
    const prisma = {
      orm: { Assignment: ormModel({ first: assignFirst }) },
    };
    const service = new HomeworkService(prisma as never);

    await expect(
      service.submitQuiz('a1', { answers: [{ questionId: 'q1', optionId: 'o1' }] }, student),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects unenrolled students', async () => {
    vi.mocked(classIdsForStudent).mockResolvedValueOnce([]);
    const assignFirst = vi.fn().mockResolvedValue(quizAssignment);
    const prisma = {
      orm: {
        Assignment: ormModel({ first: assignFirst }),
      },
    };
    const service = new HomeworkService(prisma as never);

    await expect(
      service.submitQuiz(
        'a1',
        {
          answers: [
            { questionId: 'q1', optionId: 'o1' },
            { questionId: 'q2', optionId: 'o4' },
          ],
        },
        student,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects a second attempt when maxRetries is 0', async () => {
    const assignFirst = vi.fn().mockResolvedValue(quizAssignment);
    const enrollAll = vi.fn().mockResolvedValue([{ classId: 'class-1' }]);
    const completionFirst = vi.fn().mockResolvedValue({
      done: 1,
      gradedAt: new Date(),
      attemptCount: 1,
    });
    const prisma = {
      orm: {
        Assignment: ormModel({ first: assignFirst }),
        Enrollment: ormModel({ all: enrollAll }),
        AssignmentCompletion: ormModel({ first: completionFirst }),
      },
    };
    const service = new HomeworkService(prisma as never);

    await expect(
      service.submitQuiz(
        'a1',
        {
          answers: [
            { questionId: 'q1', optionId: 'o1' },
            { questionId: 'q2', optionId: 'o4' },
          ],
        },
        student,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects missing answers for a question', async () => {
    const assignFirst = vi.fn().mockResolvedValue(quizAssignment);
    const enrollAll = vi.fn().mockResolvedValue([{ classId: 'class-1' }]);
    const completionFirst = vi.fn().mockResolvedValue(null);
    const prisma = {
      orm: {
        Assignment: ormModel({ first: assignFirst }),
        Enrollment: ormModel({ all: enrollAll }),
        AssignmentCompletion: ormModel({ first: completionFirst }),
      },
    };
    const service = new HomeworkService(prisma as never);

    await expect(
      service.submitQuiz(
        'a1',
        { answers: [{ questionId: 'q1', optionId: 'o1' }] },
        student,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects an option that does not belong to the question', async () => {
    const assignFirst = vi.fn().mockResolvedValue(quizAssignment);
    const enrollAll = vi.fn().mockResolvedValue([{ classId: 'class-1' }]);
    const completionFirst = vi.fn().mockResolvedValue(null);
    const prisma = {
      orm: {
        Assignment: ormModel({ first: assignFirst }),
        Enrollment: ormModel({ all: enrollAll }),
        AssignmentCompletion: ormModel({ first: completionFirst }),
      },
    };
    const service = new HomeworkService(prisma as never);

    await expect(
      service.submitQuiz(
        'a1',
        {
          answers: [
            { questionId: 'q1', optionId: 'o1' },
            { questionId: 'q2', optionId: 'o1' },
          ],
        },
        student,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  function mockSubmitPrisma(
    assignment: typeof quizAssignment,
    priorAttemptCount: number | null,
  ) {
    const completion = {
      id: 'c1',
      done: 1,
      score: 1,
      attemptCount: (priorAttemptCount ?? 0) + 1,
      gradedAt: new Date(),
    };
    const upsert = vi.fn().mockResolvedValue(completion);
    const answerDelete = vi.fn().mockResolvedValue(undefined);
    const answerCreateAll = vi.fn().mockResolvedValue(undefined);
    const orm = {
      Assignment: ormModel({ first: vi.fn().mockResolvedValue(assignment) }),
      Enrollment: ormModel({
        all: vi.fn().mockResolvedValue([{ classId: 'class-1' }]),
      }),
      AssignmentCompletion: ormModel({
        first: vi.fn().mockResolvedValue(
          priorAttemptCount == null
            ? null
            : {
                done: 1,
                gradedAt: new Date(),
                attemptCount: priorAttemptCount,
              },
        ),
        upsert,
      }),
      QuizAnswer: ormModel({
        delete: answerDelete,
        createAll: answerCreateAll,
      }),
    };
    return {
      orm,
      transaction: vi.fn(async (fn: (tx: { orm: typeof orm }) => unknown) =>
        fn({ orm }),
      ),
    };
  }

  it('omits per-answer correctness from submitQuiz while retries remain', async () => {
    const prisma = mockSubmitPrisma(
      { ...quizAssignment, maxRetries: 2 },
      null,
    );
    const service = new HomeworkService(prisma as never);

    const result = await service.submitQuiz(
      'a1',
      {
        answers: [
          { questionId: 'q1', optionId: 'o1' },
          { questionId: 'q2', optionId: 'o3' },
        ],
      },
      student,
    );

    expect(result.retriesRemaining).toBe(2);
    expect(result.score).toBe(1);
    expect(result.answers).toEqual([
      { questionId: 'q1', optionId: 'o1' },
      { questionId: 'q2', optionId: 'o3' },
    ]);
  });

  it('returns per-answer correctness from submitQuiz on the final attempt', async () => {
    const prisma = mockSubmitPrisma(
      { ...quizAssignment, maxRetries: 1 },
      1,
    );
    const service = new HomeworkService(prisma as never);

    const result = await service.submitQuiz(
      'a1',
      {
        answers: [
          { questionId: 'q1', optionId: 'o1' },
          { questionId: 'q2', optionId: 'o4' },
        ],
      },
      student,
    );

    expect(result.retriesRemaining).toBe(0);
    expect(result.answers).toEqual([
      {
        questionId: 'q1',
        optionId: 'o1',
        isCorrect: true,
        pointsAwarded: 1,
      },
      {
        questionId: 'q2',
        optionId: 'o4',
        isCorrect: true,
        pointsAwarded: 1,
      },
    ]);
  });
});

describe('HomeworkService create course ownership', () => {
  const teacher: AuthUser = {
    id: 'teacher-1',
    email: 't@example.com',
    role: Role.TEACHER,
    schoolId: 'school-a',
    firstName: 'Mona',
    lastName: 'Math',
  };
  const admin: AuthUser = {
    ...teacher,
    id: 'admin-1',
    role: Role.ADMIN,
  };

  const dto = {
    type: AssignmentType.HOMEWORK,
    title: 'Read pages 20–25',
    subject: 'Math',
    classId: 'class-1',
    dueAt: '2026-10-10T12:00:00.000Z',
  };

  it('rejects teacher create when they do not teach that course', async () => {
    const classFirst = vi.fn().mockResolvedValue({ id: 'class-1' });
    const courseFirst = vi.fn().mockResolvedValue(null);
    const create = vi.fn();
    const prisma = {
      orm: {
        ClassRoom: ormModel({ first: classFirst }),
        Course: ormModel({ first: courseFirst }),
        Assignment: ormModel({ create }),
      },
    };
    const service = new HomeworkService(prisma as never);

    await expect(service.create(dto as never, teacher)).rejects.toBeInstanceOf(
      ForbiddenException,
    );

    expect(classFirst).toHaveBeenCalled();
    expect(courseFirst).toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
  });

  it('allows teacher create when they teach the class + subject course', async () => {
    const classFirst = vi.fn().mockResolvedValue({ id: 'class-1' });
    const courseFirst = vi.fn().mockResolvedValue({
      id: 'course-math',
      classId: 'class-1',
      name: 'Math',
      teacherId: 'teacher-1',
    });
    const created = { id: 'a1', ...dto };
    const create = vi.fn().mockResolvedValue(created);
    const assignFirst = vi.fn().mockResolvedValue(created);
    const prisma = {
      orm: {
        ClassRoom: ormModel({ first: classFirst }),
        Course: ormModel({ first: courseFirst }),
        Assignment: ormModel({ create, first: assignFirst }),
      },
    };
    const service = new HomeworkService(prisma as never);

    await expect(service.create(dto as never, teacher)).resolves.toEqual(
      created,
    );
    expect(create).toHaveBeenCalled();
  });

  it('allows admin create without a matching teacher course row', async () => {
    const classFirst = vi.fn().mockResolvedValue({ id: 'class-1' });
    const courseFirst = vi.fn();
    const created = { id: 'a1', ...dto };
    const create = vi.fn().mockResolvedValue(created);
    const assignFirst = vi.fn().mockResolvedValue(created);
    const prisma = {
      orm: {
        ClassRoom: ormModel({ first: classFirst }),
        Course: ormModel({ first: courseFirst }),
        Assignment: ormModel({ create, first: assignFirst }),
      },
    };
    const service = new HomeworkService(prisma as never);

    await expect(service.create(dto as never, admin)).resolves.toEqual(created);
    expect(courseFirst).not.toHaveBeenCalled();
    expect(create).toHaveBeenCalled();
  });
});
