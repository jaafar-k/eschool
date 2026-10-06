import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { AssignmentType, GradingMode, Role } from '@prisma/client';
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
    const prisma = {
      parentLink: { findUnique: jest.fn().mockResolvedValue(null) },
      assignment: { findMany: jest.fn() },
    };
    const service = new HomeworkService(prisma as never);

    await expect(
      service.list({ childId: 'stranger' } as never, parent),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('lists only the linked child enrolled classes for parents', async () => {
    const prisma = {
      parentLink: {
        findUnique: jest.fn().mockResolvedValue({
          parentId: 'parent-1',
          childId: 'student-1',
        }),
      },
      enrollment: {
        findMany: jest.fn().mockResolvedValue([{ classId: 'class-1' }]),
      },
      assignment: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const service = new HomeworkService(prisma as never);

    await service.list({ childId: 'student-1' } as never, parent);

    expect(prisma.assignment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          classId: { in: ['class-1'] },
        }),
      }),
    );
  });

  it('rejects student getOne when not enrolled', async () => {
    const prisma = {
      assignment: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'a1',
          classId: 'class-other',
          steps: [],
          questions: [],
          maxRetries: 0,
        }),
      },
      enrollment: {
        findMany: jest.fn().mockResolvedValue([{ classId: 'class-mine' }]),
      },
    };
    const service = new HomeworkService(prisma as never);

    await expect(service.getOne('a1', student)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('rejects teacher getOne for a class they do not teach', async () => {
    const prisma = {
      assignment: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'a1',
          classId: 'class-x',
          steps: [],
          questions: [],
          maxRetries: 0,
        }),
      },
      classRoom: { findFirst: jest.fn().mockResolvedValue(null) },
    };
    const service = new HomeworkService(prisma as never);

    await expect(service.getOne('a1', teacher)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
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
    const prisma = {
      assignment: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'a1',
          classId: 'class-1',
        }),
      },
      assignmentCompletion: { upsert: jest.fn() },
    };
    const service = new HomeworkService(prisma as never);

    await expect(
      service.setCompletion('a1', {}, student),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.assignmentCompletion.upsert).not.toHaveBeenCalled();
  });

  it('rejects submission when student is not enrolled in the class', async () => {
    const prisma = {
      assignment: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'a1',
          classId: 'class-1',
        }),
      },
      enrollment: { findFirst: jest.fn().mockResolvedValue(null) },
      assignmentCompletion: { upsert: jest.fn() },
    };
    const service = new HomeworkService(prisma as never);

    await expect(
      service.setCompletion('a1', { done: true }, student),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.assignmentCompletion.upsert).not.toHaveBeenCalled();
  });

  it('forces student submissions to self even if another studentId is sent', async () => {
    const completion = { id: 'c1', done: true, studentId: 'student-1' };
    const prisma = {
      assignment: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'a1',
          classId: 'class-1',
        }),
      },
      enrollment: {
        findFirst: jest.fn().mockResolvedValue({
          classId: 'class-1',
          studentId: 'student-1',
        }),
      },
      assignmentCompletion: {
        findUnique: jest.fn().mockResolvedValue(null),
        upsert: jest.fn().mockResolvedValue(completion),
      },
    };
    const service = new HomeworkService(prisma as never);

    await service.setCompletion(
      'a1',
      { done: true, studentId: 'other-student' },
      student,
    );

    expect(prisma.enrollment.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ studentId: 'student-1' }),
      }),
    );
    expect(prisma.assignmentCompletion.upsert).toHaveBeenCalledWith(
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
    const prisma = {
      assignment: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'a1',
          classId: 'class-1',
        }),
      },
      assignmentCompletion: { upsert: jest.fn() },
    };
    const service = new HomeworkService(prisma as never);

    await expect(
      service.setCompletion('a1', { done: true }, teacher),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('upserts completion for the authenticated student', async () => {
    const completion = { id: 'c1', done: true, studentId: 'student-1' };
    const prisma = {
      assignment: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'a1',
          classId: 'class-1',
        }),
      },
      enrollment: {
        findFirst: jest.fn().mockResolvedValue({
          classId: 'class-1',
          studentId: 'student-1',
        }),
      },
      assignmentCompletion: {
        findUnique: jest.fn().mockResolvedValue(null),
        upsert: jest.fn().mockResolvedValue(completion),
      },
    };
    const service = new HomeworkService(prisma as never);

    const result = await service.setCompletion(
      'a1',
      { done: true, submissionText: 'My work' },
      student,
    );

    expect(result).toEqual(completion);
    expect(prisma.assignmentCompletion.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          assignmentId: 'a1',
          studentId: 'student-1',
          done: true,
          submissionText: 'My work',
        }),
      }),
    );
  });

  it('clears grade fields when a submission is reopened', async () => {
    const prisma = {
      assignment: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'a1',
          classId: 'class-1',
        }),
      },
      enrollment: {
        findFirst: jest.fn().mockResolvedValue({
          classId: 'class-1',
          studentId: 'student-1',
        }),
      },
      assignmentCompletion: {
        findUnique: jest.fn().mockResolvedValue({
          done: true,
          submittedAt: new Date(),
          score: 90,
          feedback: 'ok',
        }),
        upsert: jest.fn().mockResolvedValue({ done: false }),
      },
    };
    const service = new HomeworkService(prisma as never);

    await service.setCompletion('a1', { done: false }, student);

    expect(prisma.assignmentCompletion.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        update: expect.objectContaining({
          done: false,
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
    const prisma = {
      assignment: {
        findFirst: jest.fn().mockResolvedValue(editableAssignment(GradingMode.NONE)),
      },
      classRoom: {
        findFirst: jest.fn().mockResolvedValue({ id: 'class-1' }),
      },
      assignmentCompletion: { upsert: jest.fn() },
    };
    const service = new HomeworkService(prisma as never);

    await expect(
      service.gradeCompletion(
        'a1',
        { studentId: 'student-1', score: 80 },
        teacher,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.assignmentCompletion.upsert).not.toHaveBeenCalled();
  });

  it('rejects manual grading when gradingMode is AUTO', async () => {
    const prisma = {
      assignment: {
        findFirst: jest.fn().mockResolvedValue(editableAssignment(GradingMode.AUTO)),
      },
      classRoom: {
        findFirst: jest.fn().mockResolvedValue({ id: 'class-1' }),
      },
      assignmentCompletion: { upsert: jest.fn() },
    };
    const service = new HomeworkService(prisma as never);

    await expect(
      service.gradeCompletion(
        'a1',
        { studentId: 'student-1', score: 80 },
        teacher,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.assignmentCompletion.upsert).not.toHaveBeenCalled();
  });

  it('rejects negative scores', async () => {
    const prisma = {
      assignment: {
        findFirst: jest
          .fn()
          .mockResolvedValue(editableAssignment(GradingMode.MANUAL)),
      },
      classRoom: {
        findFirst: jest.fn().mockResolvedValue({ id: 'class-1' }),
      },
      enrollment: {
        findFirst: jest.fn().mockResolvedValue({
          classId: 'class-1',
          studentId: 'student-1',
        }),
      },
      assignmentCompletion: { upsert: jest.fn() },
    };
    const service = new HomeworkService(prisma as never);

    await expect(
      service.gradeCompletion(
        'a1',
        { studentId: 'student-1', score: -1 },
        teacher,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.assignmentCompletion.upsert).not.toHaveBeenCalled();
  });

  it('rejects score above maxScore', async () => {
    const prisma = {
      assignment: {
        findFirst: jest
          .fn()
          .mockResolvedValue(editableAssignment(GradingMode.MANUAL, 50)),
      },
      classRoom: {
        findFirst: jest.fn().mockResolvedValue({ id: 'class-1' }),
      },
      enrollment: {
        findFirst: jest.fn().mockResolvedValue({
          classId: 'class-1',
          studentId: 'student-1',
        }),
      },
      assignmentCompletion: { upsert: jest.fn() },
    };
    const service = new HomeworkService(prisma as never);

    await expect(
      service.gradeCompletion(
        'a1',
        { studentId: 'student-1', score: 51 },
        teacher,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.assignmentCompletion.upsert).not.toHaveBeenCalled();
  });

  it('rejects grading a student who is not in the class', async () => {
    const prisma = {
      assignment: {
        findFirst: jest
          .fn()
          .mockResolvedValue(editableAssignment(GradingMode.MANUAL)),
      },
      classRoom: {
        findFirst: jest.fn().mockResolvedValue({ id: 'class-1' }),
      },
      enrollment: { findFirst: jest.fn().mockResolvedValue(null) },
      assignmentCompletion: { upsert: jest.fn() },
    };
    const service = new HomeworkService(prisma as never);

    await expect(
      service.gradeCompletion(
        'a1',
        { studentId: 'student-x', score: 80 },
        teacher,
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.assignmentCompletion.upsert).not.toHaveBeenCalled();
  });

  it('rejects teacher grading when they do not own the class', async () => {
    const prisma = {
      assignment: {
        findFirst: jest
          .fn()
          .mockResolvedValue(editableAssignment(GradingMode.MANUAL)),
      },
      classRoom: { findFirst: jest.fn().mockResolvedValue(null) },
      assignmentCompletion: { upsert: jest.fn() },
    };
    const service = new HomeworkService(prisma as never);

    await expect(
      service.gradeCompletion(
        'a1',
        { studentId: 'student-1', score: 80 },
        teacher,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.assignmentCompletion.upsert).not.toHaveBeenCalled();
  });

  it('stores score and feedback for MANUAL grading', async () => {
    const graded = { id: 'c1', score: 92, feedback: 'Nice' };
    const prisma = {
      assignment: {
        findFirst: jest
          .fn()
          .mockResolvedValue(editableAssignment(GradingMode.MANUAL)),
      },
      classRoom: {
        findFirst: jest.fn().mockResolvedValue({ id: 'class-1' }),
      },
      enrollment: {
        findFirst: jest.fn().mockResolvedValue({
          classId: 'class-1',
          studentId: 'student-1',
        }),
      },
      assignmentCompletion: { upsert: jest.fn().mockResolvedValue(graded) },
    };
    const service = new HomeworkService(prisma as never);

    const result = await service.gradeCompletion(
      'a1',
      { studentId: 'student-1', score: 92, feedback: 'Nice' },
      teacher,
    );

    expect(result).toEqual(graded);
    expect(prisma.assignmentCompletion.upsert).toHaveBeenCalledWith(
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
          { id: 'o1', isCorrect: true },
          { id: 'o2', isCorrect: false },
        ],
      },
      {
        id: 'q2',
        points: 1,
        options: [
          { id: 'o3', isCorrect: false },
          { id: 'o4', isCorrect: true },
        ],
      },
    ],
  };

  it('rejects quiz submit on MANUAL assignments', async () => {
    const prisma = {
      assignment: {
        findFirst: jest.fn().mockResolvedValue({
          ...quizAssignment,
          gradingMode: GradingMode.MANUAL,
        }),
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

  it('rejects quiz with no questions', async () => {
    const prisma = {
      assignment: {
        findFirst: jest.fn().mockResolvedValue({
          ...quizAssignment,
          questions: [],
        }),
      },
    };
    const service = new HomeworkService(prisma as never);

    await expect(
      service.submitQuiz('a1', { answers: [{ questionId: 'q1', optionId: 'o1' }] }, student),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects unenrolled students', async () => {
    const prisma = {
      assignment: {
        findFirst: jest.fn().mockResolvedValue(quizAssignment),
      },
      enrollment: { findMany: jest.fn().mockResolvedValue([]) },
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
    const prisma = {
      assignment: {
        findFirst: jest.fn().mockResolvedValue(quizAssignment),
      },
      enrollment: {
        findMany: jest.fn().mockResolvedValue([{ classId: 'class-1' }]),
      },
      assignmentCompletion: {
        findUnique: jest.fn().mockResolvedValue({
          done: true,
          gradedAt: new Date(),
          attemptCount: 1,
        }),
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
    const prisma = {
      assignment: {
        findFirst: jest.fn().mockResolvedValue(quizAssignment),
      },
      enrollment: {
        findMany: jest.fn().mockResolvedValue([{ classId: 'class-1' }]),
      },
      assignmentCompletion: { findUnique: jest.fn().mockResolvedValue(null) },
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
    const prisma = {
      assignment: {
        findFirst: jest.fn().mockResolvedValue(quizAssignment),
      },
      enrollment: {
        findMany: jest.fn().mockResolvedValue([{ classId: 'class-1' }]),
      },
      assignmentCompletion: { findUnique: jest.fn().mockResolvedValue(null) },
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
});
