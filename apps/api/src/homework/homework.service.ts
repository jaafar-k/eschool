import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AssignmentType,
  GradingMode,
  QuizQuestionType,
  Role,
} from '@prisma/client';
import { isAdminRole } from '../common/roles';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from '../common/decorators';
import {
  AssignmentQueryDto,
  CompletionDto,
  CreateAssignmentDto,
  CreateQuizQuestionDto,
  CreateStepDto,
  FocusQueryDto,
  GradeCompletionDto,
  SubmitQuizDto,
  UpdateAssignmentDto,
  UpdateQuizQuestionDto,
  UpdateStepDto,
} from './dto';
import { teacherOwnsClassOrCourse } from '../common/teacher-access';

@Injectable()
export class HomeworkService {
  constructor(private prisma: PrismaService) {}

  private dayBounds(d: Date) {
    const start = new Date(
      Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()),
    );
    const end = new Date(start);
    end.setUTCDate(end.getUTCDate() + 1);
    return { start, end };
  }

  /** Monday 00:00 UTC through next Monday 00:00 of the week containing `now` */
  private weekBounds(now: Date) {
    const start = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
    );
    const day = start.getUTCDay(); // 0 Sun .. 6 Sat
    const daysFromMonday = (day + 6) % 7;
    start.setUTCDate(start.getUTCDate() - daysFromMonday);
    const end = new Date(start);
    end.setUTCDate(end.getUTCDate() + 7);
    return { start, end };
  }

  private async resolveStudentId(actor: AuthUser, childId?: string) {
    if (actor.role === Role.STUDENT) return actor.id;
    if (actor.role === Role.PARENT) {
      if (!childId) throw new ForbiddenException('childId required');
      const link = await this.prisma.parentLink.findUnique({
        where: {
          parentId_childId: { parentId: actor.id, childId },
        },
      });
      if (!link) throw new ForbiddenException('Not your child');
      return childId;
    }
    return null;
  }

  private async classIdsForStudent(studentId: string) {
    const enrollments = await this.prisma.enrollment.findMany({
      where: { studentId },
      select: { classId: true },
    });
    return enrollments.map((e) => e.classId);
  }

  async create(dto: CreateAssignmentDto, actor: AuthUser) {
    const cls = await this.prisma.classRoom.findFirst({
      where: {
        id: dto.classId,
        schoolId: actor.schoolId,
        deletedAt: null,
        ...(actor.role === Role.TEACHER
          ? teacherOwnsClassOrCourse(actor.id)
          : {}),
      },
    });
    if (!cls) throw new ForbiddenException('Class not found');
    const gradingMode = dto.gradingMode ?? GradingMode.NONE;
    const maxScore =
      gradingMode === GradingMode.NONE
        ? null
        : dto.maxScore !== undefined
          ? dto.maxScore
          : null;
    const maxRetries =
      gradingMode === GradingMode.AUTO || gradingMode === GradingMode.MIXED
        ? dto.maxRetries ?? 0
        : 0;
    return this.prisma.assignment.create({
      data: {
        type: dto.type,
        title: dto.title,
        description: dto.description || '',
        subject: dto.subject,
        classId: dto.classId,
        createdById: actor.id,
        dueAt: new Date(dto.dueAt),
        expectedMinutes: dto.expectedMinutes ?? null,
        gradingMode,
        maxScore,
        maxRetries,
      },
      include: { class: true },
    });
  }

  async update(id: string, dto: UpdateAssignmentDto, actor: AuthUser) {
    const existing = await this.prisma.assignment.findFirst({
      where: { id, deletedAt: null, class: { schoolId: actor.schoolId } },
    });
    if (!existing) throw new NotFoundException('Assignment not found');
    if (actor.role === Role.TEACHER) {
      const cls = await this.prisma.classRoom.findFirst({
        where: {
          id: existing.classId,
          schoolId: actor.schoolId,
          deletedAt: null,
          ...teacherOwnsClassOrCourse(actor.id),
        },
      });
      if (!cls) throw new ForbiddenException('Not your class');
    }
    const { dueAt, expectedMinutes, gradingMode, maxScore, maxRetries, ...rest } =
      dto;
    const nextMode = gradingMode ?? existing.gradingMode;
    const quizMode =
      nextMode === GradingMode.AUTO || nextMode === GradingMode.MIXED;
    return this.prisma.assignment.update({
      where: { id },
      data: {
        ...rest,
        ...(gradingMode !== undefined ? { gradingMode } : {}),
        ...(maxScore !== undefined
          ? { maxScore: nextMode === GradingMode.NONE ? null : maxScore }
          : gradingMode === GradingMode.NONE
            ? { maxScore: null }
            : {}),
        ...(maxRetries !== undefined
          ? { maxRetries: quizMode ? maxRetries : 0 }
          : gradingMode !== undefined && !quizMode
            ? { maxRetries: 0 }
            : {}),
        ...(dueAt !== undefined ? { dueAt: new Date(dueAt) } : {}),
        ...(expectedMinutes !== undefined
          ? { expectedMinutes }
          : {}),
      },
      include: { class: true },
    });
  }

  async remove(id: string, actor: AuthUser) {
    await this.assertCanEditAssignment(id, actor);
    await this.prisma.assignment.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
    return { ok: true };
  }

  async bulkRemove(ids: string[], actor: AuthUser) {
    if (!isAdminRole(actor.role) && actor.role !== Role.TEACHER) {
      throw new ForbiddenException();
    }
    const where =
      isAdminRole(actor.role)
        ? {
            id: { in: ids },
            deletedAt: null,
            class: { schoolId: actor.schoolId },
          }
        : {
            id: { in: ids },
            deletedAt: null,
            class: {
              schoolId: actor.schoolId,
              ...teacherOwnsClassOrCourse(actor.id),
            },
          };
    const result = await this.prisma.assignment.updateMany({
      where,
      data: { deletedAt: new Date() },
    });
    return { ok: true, count: result.count };
  }

  async getOne(id: string, actor: AuthUser, childId?: string) {
    const assignment = await this.prisma.assignment.findFirst({
      where: {
        id,
        deletedAt: null,
        class: { schoolId: actor.schoolId },
      },
      include: {
        class: {
          select: {
            id: true,
            name: true,
            group: { select: { id: true, name: true } },
          },
        },
        createdBy: {
          select: { id: true, firstName: true, lastName: true },
        },
        steps: { orderBy: { sortOrder: 'asc' } },
        questions: {
          orderBy: { sortOrder: 'asc' },
          include: {
            options: { orderBy: { sortOrder: 'asc' } },
          },
        },
      },
    });
    if (!assignment) throw new NotFoundException('Assignment not found');

    let studentId: string | null = null;
    if (actor.role === Role.STUDENT || actor.role === Role.PARENT) {
      studentId = await this.resolveStudentId(actor, childId);
      const classIds = await this.classIdsForStudent(studentId!);
      if (!classIds.includes(assignment.classId)) {
        throw new ForbiddenException('Not enrolled');
      }
    } else if (actor.role === Role.TEACHER) {
      const cls = await this.prisma.classRoom.findFirst({
        where: {
          id: assignment.classId,
          schoolId: actor.schoolId,
          deletedAt: null,
          ...teacherOwnsClassOrCourse(actor.id),
        },
      });
      if (!cls) throw new ForbiddenException('Not your class');
    }

    let done = false;
    let submissionId: string | null = null;
    let submissionText: string | null = null;
    let submittedAt: Date | null = null;
    let score: number | null = null;
    let feedback: string | null = null;
    let gradedAt: Date | null = null;
    let attemptCount = 0;
    let quizAnswers: {
      questionId: string;
      optionId: string | null;
      isCorrect: boolean | null;
      pointsAwarded: number | null;
    }[] = [];
    if (studentId) {
      const completion = await this.prisma.assignmentCompletion.findUnique({
        where: {
          assignmentId_studentId: {
            assignmentId: id,
            studentId,
          },
        },
        include: {
          answers: {
            select: {
              questionId: true,
              optionId: true,
              isCorrect: true,
              pointsAwarded: true,
            },
          },
        },
      });
      done = completion?.done ?? false;
      submissionId = completion?.id ?? null;
      submissionText = completion?.submissionText ?? null;
      submittedAt = completion?.submittedAt ?? null;
      score = completion?.score ?? null;
      feedback = completion?.feedback ?? null;
      gradedAt = completion?.gradedAt ?? null;
      attemptCount = completion?.attemptCount ?? 0;
      quizAnswers = completion?.answers ?? [];
    }

    const maxAttempts = (assignment.maxRetries ?? 0) + 1;
    const retriesRemaining = Math.max(0, maxAttempts - attemptCount);

    const revealCorrect =
      isAdminRole(actor.role) ||
      actor.role === Role.TEACHER ||
      (!!studentId && done && gradedAt != null);

    const stepIds = assignment.steps.map((s) => s.id);
    const stepAttachments = stepIds.length
      ? await this.prisma.attachment.findMany({
          where: {
            targetType: 'STEP',
            targetId: { in: stepIds },
            deletedAt: null,
          },
          orderBy: { createdAt: 'asc' },
        })
      : [];
    const byStep = new Map<string, typeof stepAttachments>();
    for (const att of stepAttachments) {
      (byStep.get(att.targetId) ?? byStep.set(att.targetId, []).get(att.targetId)!).push(
        att,
      );
    }

    const steps = assignment.steps.map((s) => ({
      ...s,
      attachments: byStep.get(s.id) ?? [],
    }));

    const { steps: _s, questions: rawQuestions, ...rest } = assignment;
    const questions = rawQuestions.map((q) => ({
      id: q.id,
      type: q.type,
      prompt: q.prompt,
      points: q.points,
      sortOrder: q.sortOrder,
      options: q.options.map((o) => ({
        id: o.id,
        label: o.label,
        sortOrder: o.sortOrder,
        ...(revealCorrect ? { isCorrect: o.isCorrect } : {}),
      })),
    }));
    return {
      ...rest,
      steps,
      questions,
      questionCount: questions.length,
      done,
      submissionId,
      submissionText,
      submittedAt,
      score,
      feedback,
      gradedAt,
      attemptCount,
      retriesRemaining,
      quizAnswers,
    };
  }

  private validateQuestionOptions(
    type: QuizQuestionType,
    options: { label: string; isCorrect: boolean }[],
  ) {
    if (options.length < 2) {
      throw new BadRequestException('At least two options required');
    }
    const correct = options.filter((o) => o.isCorrect);
    if (correct.length !== 1) {
      throw new BadRequestException('Exactly one correct option required');
    }
    if (type === QuizQuestionType.TRUE_FALSE && options.length !== 2) {
      throw new BadRequestException('True/False must have exactly two options');
    }
  }

  private async syncMaxScoreFromQuestions(assignmentId: string) {
    const agg = await this.prisma.quizQuestion.aggregate({
      where: { assignmentId },
      _sum: { points: true },
    });
    await this.prisma.assignment.update({
      where: { id: assignmentId },
      data: { maxScore: agg._sum.points ?? 0 },
    });
  }

  async createQuestion(
    assignmentId: string,
    dto: CreateQuizQuestionDto,
    actor: AuthUser,
  ) {
    const assignment = await this.assertCanEditAssignment(assignmentId, actor);
    if (
      assignment.gradingMode !== GradingMode.AUTO &&
      assignment.gradingMode !== GradingMode.MIXED
    ) {
      throw new BadRequestException(
        'Set gradingMode to AUTO (or MIXED) before adding quiz questions',
      );
    }
    this.validateQuestionOptions(dto.type, dto.options);
    const max = await this.prisma.quizQuestion.aggregate({
      where: { assignmentId },
      _max: { sortOrder: true },
    });
    const question = await this.prisma.quizQuestion.create({
      data: {
        assignmentId,
        type: dto.type,
        prompt: dto.prompt.trim(),
        points: dto.points ?? 1,
        sortOrder: dto.sortOrder ?? (max._max.sortOrder ?? -1) + 1,
        options: {
          create: dto.options.map((o, i) => ({
            label: o.label.trim(),
            isCorrect: o.isCorrect,
            sortOrder: o.sortOrder ?? i,
          })),
        },
      },
      include: { options: { orderBy: { sortOrder: 'asc' } } },
    });
    await this.syncMaxScoreFromQuestions(assignmentId);
    return question;
  }

  async updateQuestion(
    questionId: string,
    dto: UpdateQuizQuestionDto,
    actor: AuthUser,
  ) {
    const existing = await this.prisma.quizQuestion.findUnique({
      where: { id: questionId },
    });
    if (!existing) throw new NotFoundException('Question not found');
    await this.assertCanEditAssignment(existing.assignmentId, actor);
    const type = dto.type ?? existing.type;
    if (dto.options) this.validateQuestionOptions(type, dto.options);

    const question = await this.prisma.$transaction(async (tx) => {
      if (dto.options) {
        await tx.quizOption.deleteMany({ where: { questionId } });
      }
      return tx.quizQuestion.update({
        where: { id: questionId },
        data: {
          ...(dto.type !== undefined ? { type: dto.type } : {}),
          ...(dto.prompt !== undefined ? { prompt: dto.prompt.trim() } : {}),
          ...(dto.points !== undefined ? { points: dto.points } : {}),
          ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
          ...(dto.options
            ? {
                options: {
                  create: dto.options.map((o, i) => ({
                    label: o.label.trim(),
                    isCorrect: o.isCorrect,
                    sortOrder: o.sortOrder ?? i,
                  })),
                },
              }
            : {}),
        },
        include: { options: { orderBy: { sortOrder: 'asc' } } },
      });
    });
    await this.syncMaxScoreFromQuestions(existing.assignmentId);
    return question;
  }

  async deleteQuestion(questionId: string, actor: AuthUser) {
    const existing = await this.prisma.quizQuestion.findUnique({
      where: { id: questionId },
    });
    if (!existing) throw new NotFoundException('Question not found');
    await this.assertCanEditAssignment(existing.assignmentId, actor);
    await this.prisma.quizQuestion.delete({ where: { id: questionId } });
    await this.syncMaxScoreFromQuestions(existing.assignmentId);
    return { ok: true };
  }

  async submitQuiz(
    assignmentId: string,
    dto: SubmitQuizDto,
    actor: AuthUser,
  ) {
    const assignment = await this.prisma.assignment.findFirst({
      where: {
        id: assignmentId,
        deletedAt: null,
        class: { schoolId: actor.schoolId },
      },
      include: {
        questions: {
          include: { options: true },
        },
      },
    });
    if (!assignment) throw new NotFoundException('Assignment not found');
    if (
      assignment.gradingMode !== GradingMode.AUTO &&
      assignment.gradingMode !== GradingMode.MIXED
    ) {
      throw new BadRequestException('This assignment is not an auto-graded quiz');
    }
    if (!assignment.questions.length) {
      throw new BadRequestException('Quiz has no questions');
    }

    const studentId = await this.resolveStudentId(actor, dto.childId);
    if (!studentId) throw new ForbiddenException('Students only');
    const classIds = await this.classIdsForStudent(studentId);
    if (!classIds.includes(assignment.classId)) {
      throw new ForbiddenException('Not enrolled');
    }

    const existing = await this.prisma.assignmentCompletion.findUnique({
      where: {
        assignmentId_studentId: { assignmentId, studentId },
      },
    });
    const maxRetries = assignment.maxRetries ?? 0;
    const maxAttempts = maxRetries + 1;
    const usedAttempts = existing?.attemptCount ?? 0;
    if (existing?.done && existing.gradedAt && usedAttempts >= maxAttempts) {
      throw new BadRequestException(
        maxRetries === 0
          ? 'Quiz already submitted'
          : 'No quiz retries remaining',
      );
    }

    const byQuestion = new Map(
      dto.answers.map((a) => [a.questionId, a.optionId]),
    );
    let total = 0;
    const answerRows: {
      questionId: string;
      optionId: string;
      isCorrect: boolean;
      pointsAwarded: number;
    }[] = [];

    for (const q of assignment.questions) {
      const optionId = byQuestion.get(q.id);
      if (!optionId) {
        throw new BadRequestException(`Missing answer for question ${q.id}`);
      }
      const opt = q.options.find((o) => o.id === optionId);
      if (!opt) {
        throw new BadRequestException(`Invalid option for question ${q.id}`);
      }
      const isCorrect = opt.isCorrect;
      const pointsAwarded = isCorrect ? q.points : 0;
      total += pointsAwarded;
      answerRows.push({ questionId: q.id, optionId, isCorrect, pointsAwarded });
    }

    const now = new Date();
    const maxScore =
      assignment.maxScore ??
      assignment.questions.reduce((s, q) => s + q.points, 0);
    const nextAttempt = usedAttempts + 1;

    const completion = await this.prisma.$transaction(async (tx) => {
      const c = await tx.assignmentCompletion.upsert({
        where: {
          assignmentId_studentId: { assignmentId, studentId },
        },
        create: {
          assignmentId,
          studentId,
          done: true,
          submittedAt: now,
          score: total,
          gradedAt: now,
          feedback: null,
          attemptCount: 1,
        },
        update: {
          done: true,
          submittedAt: now,
          score: total,
          gradedAt: now,
          attemptCount: nextAttempt,
        },
      });
      await tx.quizAnswer.deleteMany({ where: { completionId: c.id } });
      await tx.quizAnswer.createMany({
        data: answerRows.map((r) => ({
          completionId: c.id,
          questionId: r.questionId,
          optionId: r.optionId,
          isCorrect: r.isCorrect,
          pointsAwarded: r.pointsAwarded,
        })),
      });
      if (assignment.maxScore == null) {
        await tx.assignment.update({
          where: { id: assignmentId },
          data: { maxScore },
        });
      }
      return c;
    });

    return {
      completion,
      score: total,
      maxScore,
      attemptCount: nextAttempt,
      retriesRemaining: Math.max(0, maxAttempts - nextAttempt),
      answers: answerRows,
    };
  }

  private async assertCanEditAssignment(id: string, actor: AuthUser) {
    const existing = await this.prisma.assignment.findFirst({
      where: { id, deletedAt: null, class: { schoolId: actor.schoolId } },
    });
    if (!existing) throw new NotFoundException('Assignment not found');
    if (isAdminRole(actor.role)) return existing;
    if (actor.role === Role.TEACHER) {
      const cls = await this.prisma.classRoom.findFirst({
        where: {
          id: existing.classId,
          schoolId: actor.schoolId,
          deletedAt: null,
          ...teacherOwnsClassOrCourse(actor.id),
        },
      });
      if (!cls) throw new ForbiddenException('Not your class');
      return existing;
    }
    throw new ForbiddenException();
  }

  async createStep(assignmentId: string, dto: CreateStepDto, actor: AuthUser) {
    await this.assertCanEditAssignment(assignmentId, actor);
    const max = await this.prisma.assignmentStep.aggregate({
      where: { assignmentId },
      _max: { sortOrder: true },
    });
    return this.prisma.assignmentStep.create({
      data: {
        assignmentId,
        body: dto.body.trim(),
        sortOrder: dto.sortOrder ?? (max._max.sortOrder ?? -1) + 1,
      },
    });
  }

  async updateStep(stepId: string, dto: UpdateStepDto, actor: AuthUser) {
    const step = await this.prisma.assignmentStep.findFirst({
      where: { id: stepId },
    });
    if (!step) throw new NotFoundException('Step not found');
    await this.assertCanEditAssignment(step.assignmentId, actor);
    return this.prisma.assignmentStep.update({
      where: { id: stepId },
      data: {
        ...(dto.body !== undefined ? { body: dto.body.trim() } : {}),
        ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
      },
    });
  }

  async deleteStep(stepId: string, actor: AuthUser) {
    const step = await this.prisma.assignmentStep.findFirst({
      where: { id: stepId },
    });
    if (!step) throw new NotFoundException('Step not found');
    await this.assertCanEditAssignment(step.assignmentId, actor);
    await this.prisma.attachment.updateMany({
      where: { targetType: 'STEP', targetId: stepId, deletedAt: null },
      data: { deletedAt: new Date() },
    });
    await this.prisma.assignmentStep.delete({ where: { id: stepId } });
    return { ok: true };
  }

  /** Per-student completion status for an assignment (teacher/admin). */
  async listStudentStatuses(id: string, actor: AuthUser) {
    const assignment = await this.prisma.assignment.findFirst({
      where: { id, deletedAt: null, class: { schoolId: actor.schoolId } },
    });
    if (!assignment) throw new NotFoundException('Assignment not found');

    if (actor.role === Role.TEACHER) {
      const cls = await this.prisma.classRoom.findFirst({
        where: {
          id: assignment.classId,
          schoolId: actor.schoolId,
          deletedAt: null,
          ...teacherOwnsClassOrCourse(actor.id),
        },
      });
      if (!cls) throw new ForbiddenException('Not your class');
    } else if (!isAdminRole(actor.role)) {
      throw new ForbiddenException('Teachers only');
    }

    const enrollments = await this.prisma.enrollment.findMany({
      where: { classId: assignment.classId, student: { deletedAt: null } },
      include: {
        student: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
          },
        },
      },
      orderBy: { student: { lastName: 'asc' } },
    });

    const completions = await this.prisma.assignmentCompletion.findMany({
      where: { assignmentId: id },
      select: {
        id: true,
        studentId: true,
        done: true,
        submissionText: true,
        submittedAt: true,
        score: true,
        feedback: true,
        gradedAt: true,
        updatedAt: true,
      },
    });
    const byStudent = new Map(completions.map((c) => [c.studentId, c]));

    return enrollments.map((e) => {
      const c = byStudent.get(e.studentId);
      return {
        student: e.student,
        done: c?.done ?? false,
        submissionId: c?.id ?? null,
        submissionText: c?.submissionText ?? null,
        submittedAt: c?.submittedAt ?? null,
        score: c?.score ?? null,
        feedback: c?.feedback ?? null,
        gradedAt: c?.gradedAt ?? null,
        updatedAt: c?.updatedAt ?? null,
      };
    });
  }

  async list(query: AssignmentQueryDto, actor: AuthUser) {
    let studentId: string | null = null;
    const where: Record<string, unknown> = { deletedAt: null };

    if (actor.role === Role.STUDENT || actor.role === Role.PARENT) {
      studentId = await this.resolveStudentId(actor, query.childId);
      const classIds = await this.classIdsForStudent(studentId!);
      where.classId = { in: classIds.length ? classIds : ['__none__'] };
    } else if (actor.role === Role.TEACHER) {
      where.class = {
        schoolId: actor.schoolId,
        deletedAt: null,
        ...teacherOwnsClassOrCourse(actor.id),
      };
    } else {
      where.class = { schoolId: actor.schoolId, deletedAt: null };
    }

    // Only narrow to classId when the viewer is already allowed to see that class
    if (query.classId) {
      if (actor.role === Role.STUDENT || actor.role === Role.PARENT) {
        const allowed = (where.classId as { in: string[] }).in;
        if (!allowed.includes(query.classId)) {
          throw new ForbiddenException('Not enrolled in this class');
        }
      } else if (actor.role === Role.TEACHER) {
        const owned = await this.prisma.classRoom.findFirst({
          where: {
            id: query.classId,
            schoolId: actor.schoolId,
            deletedAt: null,
            ...teacherOwnsClassOrCourse(actor.id),
          },
          select: { id: true },
        });
        if (!owned) throw new ForbiddenException('Not your class');
      } else {
        const cls = await this.prisma.classRoom.findFirst({
          where: {
            id: query.classId,
            schoolId: actor.schoolId,
            deletedAt: null,
          },
          select: { id: true },
        });
        if (!cls) throw new ForbiddenException('Class not found');
      }
      where.classId = query.classId;
    }
    if (query.classGroupId) {
      where.class = {
        ...(typeof where.class === 'object' && where.class !== null
          ? (where.class as object)
          : { schoolId: actor.schoolId, deletedAt: null }),
        groupId: query.classGroupId,
      };
    }
    if (query.type) where.type = query.type;
    if (query.subject) where.subject = query.subject;
    if (
      (actor.role === Role.TEACHER || isAdminRole(actor.role)) &&
      (query.mine === 'true' || query.mine === '1')
    ) {
      where.createdById = actor.id;
    }

    if (query.courseId) {
      const course = await this.prisma.course.findFirst({
        where: { id: query.courseId, class: { schoolId: actor.schoolId } },
      });
      if (course) {
        where.classId = course.classId;
        where.subject = course.name;
      }
    }

    if (query.from || query.to) {
      where.dueAt = {
        ...(query.from ? { gte: new Date(query.from) } : {}),
        ...(query.to ? { lt: new Date(query.to) } : {}),
      };
    } else if (query.upcoming === 'true' || query.upcoming === '1') {
      const today = this.dayBounds(new Date()).start;
      where.dueAt = { gte: today };
    }

    const assignments = await this.prisma.assignment.findMany({
      where,
      include: {
        class: {
          select: {
            id: true,
            name: true,
            sectionCode: true,
            group: { select: { id: true, name: true, gradeLevel: true } },
          },
        },
        createdBy: {
          select: { id: true, firstName: true, lastName: true },
        },
        completions: studentId
          ? { where: { studentId }, select: { done: true, updatedAt: true } }
          : false,
      },
      orderBy: { dueAt: 'asc' },
      take: 200,
    });

    let mapped = assignments.map((a) => {
      const { completions, ...rest } = a as typeof a & {
        completions?: { done: boolean }[];
      };
      return {
        ...rest,
        done: completions?.[0]?.done ?? false,
      };
    });

    if (studentId && query.status === 'done') {
      mapped = mapped.filter((a) => a.done);
    } else if (studentId && query.status === 'undone') {
      mapped = mapped.filter((a) => !a.done);
    }

    return mapped;
  }

  async focus(query: FocusQueryDto, actor: AuthUser) {
    const now = new Date();
    const today = this.dayBounds(now).start;
    const tomorrowDate = new Date(today);
    tomorrowDate.setUTCDate(tomorrowDate.getUTCDate() + 1);
    const tomorrow = this.dayBounds(tomorrowDate);
    const week = this.weekBounds(now);

    let classIds: string[] | undefined;
    let studentId: string | null = null;

    if (actor.role === Role.STUDENT || actor.role === Role.PARENT) {
      studentId = await this.resolveStudentId(actor, query.childId);
      classIds = await this.classIdsForStudent(studentId!);
      if (!classIds.length) {
        return {
          tomorrow: { homework: [], tests: [] },
          thisWeek: { homework: [], tests: [] },
        };
      }
    } else if (actor.role === Role.TEACHER) {
      const classes = await this.prisma.classRoom.findMany({
        where: {
          schoolId: actor.schoolId,
          deletedAt: null,
          ...teacherOwnsClassOrCourse(actor.id),
        },
        select: { id: true },
      });
      classIds = classes.map((c) => c.id);
    }

    const classFilter = classIds
      ? { classId: { in: classIds }, deletedAt: null }
      : { class: { schoolId: actor.schoolId, deletedAt: null }, deletedAt: null };

    const include = {
      class: true,
      completions: studentId
        ? { where: { studentId } }
        : false,
    } as const;

    const [tomorrowHw, tomorrowTests, weekHw, weekTests] = await Promise.all([
      this.prisma.assignment.findMany({
        where: {
          ...classFilter,
          type: AssignmentType.HOMEWORK,
          dueAt: { gte: tomorrow.start, lt: tomorrow.end },
        },
        include,
        orderBy: { dueAt: 'asc' },
      }),
      this.prisma.assignment.findMany({
        where: {
          ...classFilter,
          type: AssignmentType.TEST,
          dueAt: { gte: tomorrow.start, lt: tomorrow.end },
        },
        include,
        orderBy: { dueAt: 'asc' },
      }),
      // Full week (incl. tomorrow) for the swipeable "This Week" page
      this.prisma.assignment.findMany({
        where: {
          ...classFilter,
          type: AssignmentType.HOMEWORK,
          dueAt: { gte: today, lt: week.end },
        },
        include,
        orderBy: { dueAt: 'asc' },
      }),
      this.prisma.assignment.findMany({
        where: {
          ...classFilter,
          type: AssignmentType.TEST,
          dueAt: { gte: today, lt: week.end },
        },
        include,
        orderBy: { dueAt: 'asc' },
      }),
    ]);

    const mapDone = <T extends { completions?: { done: boolean }[] }>(
      items: T[],
    ) =>
      items.map((item) => {
        const { completions, ...rest } = item as T & {
          completions?: { done: boolean }[];
        };
        return {
          ...rest,
          done: completions?.[0]?.done ?? false,
        };
      });

    return {
      tomorrow: {
        homework: mapDone(tomorrowHw),
        tests: mapDone(tomorrowTests),
      },
      thisWeek: {
        homework: mapDone(weekHw),
        tests: mapDone(weekTests),
      },
    };
  }

  private async resolveCompletionStudentId(
    assignment: { classId: string },
    actor: AuthUser,
    requestedStudentId?: string,
  ) {
    let studentId = requestedStudentId;
    if (actor.role === Role.STUDENT) studentId = actor.id;
    else if (actor.role === Role.PARENT) {
      if (!requestedStudentId) throw new ForbiddenException('studentId required');
      const link = await this.prisma.parentLink.findUnique({
        where: {
          parentId_childId: {
            parentId: actor.id,
            childId: requestedStudentId,
          },
        },
      });
      if (!link) throw new ForbiddenException('Not your child');
      studentId = requestedStudentId;
    } else if (actor.role === Role.TEACHER) {
      if (!requestedStudentId) throw new ForbiddenException('studentId required');
      const cls = await this.prisma.classRoom.findFirst({
        where: {
          id: assignment.classId,
          schoolId: actor.schoolId,
          deletedAt: null,
          ...teacherOwnsClassOrCourse(actor.id),
        },
      });
      if (!cls) throw new ForbiddenException('Not your class');
      studentId = requestedStudentId;
    } else if (isAdminRole(actor.role)) {
      if (!requestedStudentId) throw new ForbiddenException('studentId required');
      studentId = requestedStudentId;
    } else if (!studentId) {
      throw new ForbiddenException('studentId required');
    }
    return studentId!;
  }

  async setCompletion(
    assignmentId: string,
    dto: CompletionDto,
    actor: AuthUser,
  ) {
    const assignment = await this.prisma.assignment.findFirst({
      where: {
        id: assignmentId,
        deletedAt: null,
        class: { schoolId: actor.schoolId },
      },
    });
    if (!assignment) throw new NotFoundException('Assignment not found');

    if (
      dto.done === undefined &&
      dto.submissionText === undefined
    ) {
      throw new BadRequestException('done or submissionText required');
    }

    const studentId = await this.resolveCompletionStudentId(
      assignment,
      actor,
      dto.studentId,
    );

    // Same-school alone is not enough — must be enrolled in the assignment's class
    const enrolled = await this.prisma.enrollment.findFirst({
      where: {
        classId: assignment.classId,
        studentId,
        student: { deletedAt: null },
      },
    });
    if (!enrolled) throw new ForbiddenException('Not enrolled');

    const existing = await this.prisma.assignmentCompletion.findUnique({
      where: {
        assignmentId_studentId: { assignmentId, studentId },
      },
    });

    const done = dto.done ?? existing?.done ?? false;
    const submissionText =
      dto.submissionText !== undefined
        ? dto.submissionText?.trim() || null
        : existing?.submissionText ?? null;

    const submittedAt =
      done && !existing?.submittedAt
        ? new Date()
        : !done
          ? null
          : existing?.submittedAt ?? null;

    return this.prisma.assignmentCompletion.upsert({
      where: {
        assignmentId_studentId: {
          assignmentId,
          studentId,
        },
      },
      create: {
        assignmentId,
        studentId,
        done,
        submissionText,
        submittedAt: done ? new Date() : null,
      },
      update: {
        done,
        ...(dto.submissionText !== undefined ? { submissionText } : {}),
        submittedAt,
        // Re-open clears prior grade so the teacher must re-score
        ...(!done
          ? {
              score: null,
              feedback: null,
              gradedAt: null,
              gradedById: null,
            }
          : {}),
      },
    });
  }

  async gradeCompletion(
    assignmentId: string,
    dto: GradeCompletionDto,
    actor: AuthUser,
  ) {
    const assignment = await this.assertCanEditAssignment(assignmentId, actor);
    if (assignment.gradingMode === GradingMode.NONE) {
      throw new BadRequestException(
        'This assignment is not graded (gradingMode is NONE)',
      );
    }
    if (
      assignment.gradingMode !== GradingMode.MANUAL &&
      assignment.gradingMode !== GradingMode.MIXED
    ) {
      throw new BadRequestException(
        'Manual grading is not enabled for this assignment',
      );
    }

    const enrollment = await this.prisma.enrollment.findFirst({
      where: {
        classId: assignment.classId,
        studentId: dto.studentId,
        student: { deletedAt: null },
      },
    });
    if (!enrollment) throw new NotFoundException('Student not in class');

    if (dto.score != null && dto.score < 0) {
      throw new BadRequestException('Score cannot be negative');
    }
    if (
      dto.score != null &&
      assignment.maxScore != null &&
      dto.score > assignment.maxScore
    ) {
      throw new BadRequestException(
        `Score cannot exceed maxScore (${assignment.maxScore})`,
      );
    }

    const feedback =
      dto.feedback !== undefined ? dto.feedback?.trim() || null : undefined;
    const now = new Date();

    return this.prisma.assignmentCompletion.upsert({
      where: {
        assignmentId_studentId: {
          assignmentId,
          studentId: dto.studentId,
        },
      },
      create: {
        assignmentId,
        studentId: dto.studentId,
        done: true,
        submittedAt: now,
        score: dto.score,
        feedback: feedback ?? null,
        gradedAt: dto.score == null && !feedback ? null : now,
        gradedById: dto.score == null && !feedback ? null : actor.id,
      },
      update: {
        score: dto.score,
        ...(feedback !== undefined ? { feedback } : {}),
        gradedAt: dto.score == null && feedback === null ? null : now,
        gradedById:
          dto.score == null && feedback === null ? null : actor.id,
      },
    });
  }
}
