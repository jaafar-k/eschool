import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, or } from '@prisma/orm-sqlite/orm-client';
import {
  AssignmentType,
  AttachmentTargetType,
  GradingMode,
  QuizQuestionType,
  Role,
} from '../prisma/enums.js';
import { isAdminRole } from '../common/roles.js';
import { PrismaService, type AppDb } from '../prisma/prisma.service.js';
import { newId } from '../prisma/ids.js';
import { asIntBool, fromIntBool } from '../prisma/dates.js';
import { AuthUser } from '../common/decorators.js';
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
} from './dto.js';
import {
  teacherOwnsClassRoom,
} from '../common/teacher-access.js';
import {
  classIdsForSchool,
  classIdsForStudent as activeClassIdsForStudent,
  classIdsOwnedByTeacher,
} from '../prisma/query-helpers.js';

@Injectable()
export class HomeworkService {
  constructor(private prisma: PrismaService) {}

  private async schoolClassIds(schoolId: string) {
    const ids = await classIdsForSchool(this.prisma, schoolId);
    return ids.length ? ids : ['__none__'];
  }

  private async teacherClassIds(actor: AuthUser) {
    const ids = await classIdsOwnedByTeacher(this.prisma, actor.id, actor.schoolId);
    return ids.length ? ids : ['__none__'];
  }

  private async activeStudentIds(schoolId: string) {
    const rows = await this.prisma.orm.User.where({
      schoolId,
      role: Role.STUDENT,
    })
      .where((u) => u.deletedAt.isNull())
      .select('id')
      .all();
    const ids = rows.map((r) => r.id);
    return ids.length ? ids : ['__none__'];
  }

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
      const link = await this.prisma.orm.ParentLink.where({
        parentId: actor.id,
        childId,
      }).first();
      if (!link) throw new ForbiddenException('Not your child');
      return childId;
    }
    return null;
  }

  private async classIdsForStudent(studentId: string) {
    return activeClassIdsForStudent(this.prisma, studentId);
  }

  async create(dto: CreateAssignmentDto, actor: AuthUser) {
    const cls = await this.prisma.orm.ClassRoom.where({
      id: dto.classId,
      schoolId: actor.schoolId,
    })
      .where((r) => r.deletedAt.isNull())
      .first();
    if (!cls) throw new ForbiddenException('Class not found');
    // Teachers may only assign for courses they teach (class + subject).
    if (actor.role === Role.TEACHER) {
      const course = await this.prisma.orm.Course.where({
        classId: dto.classId,
        name: dto.subject,
        teacherId: actor.id,
      })
        .where((c) => c.deletedAt.isNull())
        .first();
      if (!course) throw new ForbiddenException('Not your course');
    }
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
    const created = await this.prisma.orm.Assignment.create({
      id: newId(),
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
    });
    return this.prisma.orm.Assignment.where({ id: created.id })
      .include('class')
      .first();
  }

  async update(id: string, dto: UpdateAssignmentDto, actor: AuthUser) {
    const schoolClassIds = await this.schoolClassIds(actor.schoolId);
    const existing = await this.prisma.orm.Assignment.where({ id })
      .where((a) => a.deletedAt.isNull())
      .where((a) => a.classId.in(schoolClassIds))
      .first();
    if (!existing) throw new NotFoundException('Assignment not found');
    if (actor.role === Role.TEACHER) {
      const cls = await this.prisma.orm.ClassRoom.where({
        id: existing.classId,
        schoolId: actor.schoolId,
      })
        .where((r) => r.deletedAt.isNull())
        .where(teacherOwnsClassRoom(actor.id))
        .first();
      if (!cls) throw new ForbiddenException('Not your class');
    }
    const { dueAt, expectedMinutes, gradingMode, maxScore, maxRetries, ...rest } =
      dto;
    const nextMode = gradingMode ?? existing.gradingMode;
    const quizMode =
      nextMode === GradingMode.AUTO || nextMode === GradingMode.MIXED;
    await this.prisma.orm.Assignment.where({ id }).update({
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
      ...(expectedMinutes !== undefined ? { expectedMinutes } : {}),
    });
    return this.prisma.orm.Assignment.where({ id }).include('class').first();
  }

  async remove(id: string, actor: AuthUser) {
    await this.assertCanEditAssignment(id, actor);
    await this.prisma.orm.Assignment.where({ id }).update({
      deletedAt: new Date(),
    });
    return { ok: true };
  }

  async bulkRemove(ids: string[], actor: AuthUser) {
    if (!isAdminRole(actor.role) && actor.role !== Role.TEACHER) {
      throw new ForbiddenException();
    }
    const schoolClassIds = await this.schoolClassIds(actor.schoolId);
    let q = this.prisma.orm.Assignment.where((a) => a.id.in(ids))
      .where((a) => a.deletedAt.isNull())
      .where((a) => a.classId.in(schoolClassIds));
    if (!isAdminRole(actor.role)) {
      const teacherClassIds = await this.teacherClassIds(actor);
      q = q
        .where((a) => a.classId.in(teacherClassIds));
    }
    const count = await q.updateAndCount({ deletedAt: new Date() });
    return { ok: true, count };
  }

  async getOne(id: string, actor: AuthUser, childId?: string) {
    const schoolClassIds = await this.schoolClassIds(actor.schoolId);
    const assignment = await this.prisma.orm.Assignment.where({ id })
      .where((a) => a.deletedAt.isNull())
      .where((a) => a.classId.in(schoolClassIds))
      .include('class', (cl) =>
        cl
          .select('id', 'name')
          .include('group', (g) => g.select('id', 'name')),
      )
      .include('createdBy', (u) =>
        u.select('id', 'firstName', 'lastName'),
      )
      .include('steps', (s) => s.orderBy((x) => x.sortOrder.asc()))
      .include('questions', (q) =>
        q
          .orderBy((x) => x.sortOrder.asc())
          .include('options', (o) => o.orderBy((x) => x.sortOrder.asc())),
      )
      .first();
    if (!assignment) throw new NotFoundException('Assignment not found');

    let studentId: string | null = null;
    if (actor.role === Role.STUDENT || actor.role === Role.PARENT) {
      studentId = await this.resolveStudentId(actor, childId);
      const classIds = await this.classIdsForStudent(studentId!);
      if (!classIds.includes(assignment.classId)) {
        throw new ForbiddenException('Not enrolled');
      }
    } else if (actor.role === Role.TEACHER) {
      const cls = await this.prisma.orm.ClassRoom.where({
        id: assignment.classId,
        schoolId: actor.schoolId,
      })
        .where((r) => r.deletedAt.isNull())
        .where(teacherOwnsClassRoom(actor.id))
        .first();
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
      const completion = await this.prisma.orm.AssignmentCompletion.where({
        assignmentId: id,
        studentId,
      })
        .include('answers', (a) =>
          a.select('questionId', 'optionId', 'isCorrect', 'pointsAwarded'),
        )
        .first();
      done = fromIntBool(completion?.done) ?? false;
      submissionId = completion?.id ?? null;
      submissionText = completion?.submissionText ?? null;
      submittedAt = completion?.submittedAt ?? null;
      score = completion?.score ?? null;
      feedback = completion?.feedback ?? null;
      gradedAt = completion?.gradedAt ?? null;
      attemptCount = completion?.attemptCount ?? 0;
      quizAnswers =
        completion?.answers.map((a) => ({
          questionId: a.questionId,
          optionId: a.optionId,
          isCorrect:
            a.isCorrect == null ? null : fromIntBool(a.isCorrect),
          pointsAwarded: a.pointsAwarded,
        })) ?? [];
    }

    const maxAttempts = (assignment.maxRetries ?? 0) + 1;
    const retriesRemaining = Math.max(0, maxAttempts - attemptCount);

    // Hide answer key while retries remain so students cannot probe then perfect.
    const revealCorrect =
      isAdminRole(actor.role) ||
      actor.role === Role.TEACHER ||
      (!!studentId && done && gradedAt != null && retriesRemaining === 0);

    if (!revealCorrect) {
      quizAnswers = quizAnswers.map(({ questionId, optionId }) => ({
        questionId,
        optionId,
        isCorrect: null,
        pointsAwarded: null,
      }));
    }

    const stepIds = assignment.steps.map((s) => s.id);
    const stepAttachments = stepIds.length
      ? await this.prisma.orm.Attachment.where({
          targetType: AttachmentTargetType.STEP,
        })
          .where((a) => a.targetId.in(stepIds))
          .where((a) => a.deletedAt.isNull())
          .orderBy((a) => a.createdAt.asc())
          .all()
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
        ...(revealCorrect
          ? { isCorrect: fromIntBool(o.isCorrect) }
          : {}),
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

  /** Recalculate Assignment.maxScore from question points (call inside the same tx). */
  private async syncMaxScoreFromQuestions(
    assignmentId: string,
    orm: AppDb['orm'] = this.prisma.orm,
  ) {
    const agg = await orm.QuizQuestion.where({
      assignmentId,
    }).aggregate((a) => ({ points: a.sum('points') }));
    await orm.Assignment.where({ id: assignmentId }).update({
      maxScore: agg.points ?? 0,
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
    const max = await this.prisma.orm.QuizQuestion.where({
      assignmentId,
    }).aggregate((a) => ({ sortOrder: a.max('sortOrder') }));
    const questionId = newId();
    await this.prisma.transaction(async (tx) => {
      await tx.orm.QuizQuestion.create({
        id: questionId,
        assignmentId,
        type: dto.type,
        prompt: dto.prompt.trim(),
        points: dto.points ?? 1,
        sortOrder: dto.sortOrder ?? (max.sortOrder ?? -1) + 1,
      });
      await tx.orm.QuizOption.createAll(
        dto.options.map((o, i) => ({
          id: newId(),
          questionId,
          label: o.label.trim(),
          isCorrect: asIntBool(o.isCorrect),
          sortOrder: o.sortOrder ?? i,
        })),
      );
      await this.syncMaxScoreFromQuestions(assignmentId, tx.orm);
    });
    const question = await this.prisma.orm.QuizQuestion.where({
      id: questionId,
    })
      .include('options', (o) => o.orderBy((x) => x.sortOrder.asc()))
      .first();
    return {
      ...question!,
      options: question!.options.map((o) => ({
        ...o,
        isCorrect: fromIntBool(o.isCorrect),
      })),
    };
  }

  async updateQuestion(
    questionId: string,
    dto: UpdateQuizQuestionDto,
    actor: AuthUser,
  ) {
    const existing = await this.prisma.orm.QuizQuestion.first({
      id: questionId,
    });
    if (!existing) throw new NotFoundException('Question not found');
    await this.assertCanEditAssignment(existing.assignmentId, actor);
    const type = (dto.type ?? existing.type) as QuizQuestionType;
    if (dto.options) this.validateQuestionOptions(type, dto.options);

    await this.prisma.transaction(async (tx) => {
      if (dto.options) {
        await tx.orm.QuizOption.where({ questionId }).delete();
      }
      await tx.orm.QuizQuestion.where({ id: questionId }).update({
        ...(dto.type !== undefined ? { type: dto.type } : {}),
        ...(dto.prompt !== undefined ? { prompt: dto.prompt.trim() } : {}),
        ...(dto.points !== undefined ? { points: dto.points } : {}),
        ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
      });
      if (dto.options) {
        await tx.orm.QuizOption.createAll(
          dto.options.map((o, i) => ({
            id: newId(),
            questionId,
            label: o.label.trim(),
            isCorrect: asIntBool(o.isCorrect),
            sortOrder: o.sortOrder ?? i,
          })),
        );
      }
      await this.syncMaxScoreFromQuestions(existing.assignmentId, tx.orm);
    });
    const question = await this.prisma.orm.QuizQuestion.where({
      id: questionId,
    })
      .include('options', (o) => o.orderBy((x) => x.sortOrder.asc()))
      .first();
    return {
      ...question!,
      options: question!.options.map((o) => ({
        ...o,
        isCorrect: fromIntBool(o.isCorrect),
      })),
    };
  }

  async deleteQuestion(questionId: string, actor: AuthUser) {
    const existing = await this.prisma.orm.QuizQuestion.first({
      id: questionId,
    });
    if (!existing) throw new NotFoundException('Question not found');
    await this.assertCanEditAssignment(existing.assignmentId, actor);
    await this.prisma.transaction(async (tx) => {
      await tx.orm.QuizQuestion.where({ id: questionId }).delete();
      await this.syncMaxScoreFromQuestions(existing.assignmentId, tx.orm);
    });
    return { ok: true };
  }

  async submitQuiz(
    assignmentId: string,
    dto: SubmitQuizDto,
    actor: AuthUser,
  ) {
    const schoolClassIds = await this.schoolClassIds(actor.schoolId);
    const assignment = await this.prisma.orm.Assignment.where({
      id: assignmentId,
    })
      .where((a) => a.deletedAt.isNull())
      .where((a) => a.classId.in(schoolClassIds))
      .include('questions', (q) => q.include('options'))
      .first();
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

    const maxRetries = assignment.maxRetries ?? 0;
    const maxAttempts = maxRetries + 1;

    // Fast-fail before scoring; authoritative check runs inside the transaction
    const existing = await this.prisma.orm.AssignmentCompletion.where({
      assignmentId,
      studentId,
    }).first();
    const usedAttemptsEarly = existing?.attemptCount ?? 0;
    if (
      existing &&
      fromIntBool(existing.done) &&
      existing.gradedAt &&
      usedAttemptsEarly >= maxAttempts
    ) {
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
      const isCorrect = fromIntBool(opt.isCorrect);
      const pointsAwarded = isCorrect ? q.points : 0;
      total += pointsAwarded;
      answerRows.push({ questionId: q.id, optionId, isCorrect, pointsAwarded });
    }

    const now = new Date();
    const maxScore =
      assignment.maxScore ??
      assignment.questions.reduce((s, q) => s + q.points, 0);

    const { completion, nextAttempt } = await this.prisma.transaction(
      async (tx) => {
        const current = await tx.orm.AssignmentCompletion.where({
          assignmentId,
          studentId,
        }).first();
        const usedAttempts = current?.attemptCount ?? 0;
        if (
          current &&
          fromIntBool(current.done) &&
          current.gradedAt &&
          usedAttempts >= maxAttempts
        ) {
          throw new BadRequestException(
            maxRetries === 0
              ? 'Quiz already submitted'
              : 'No quiz retries remaining',
          );
        }
        const attempt = usedAttempts + 1;
        const c = await tx.orm.AssignmentCompletion.where({
          assignmentId,
          studentId,
        }).upsert({
          create: {
            id: newId(),
            assignmentId,
            studentId,
            done: asIntBool(true),
            submittedAt: now,
            score: total,
            gradedAt: now,
            feedback: null,
            attemptCount: 1,
          },
          update: {
            done: asIntBool(true),
            submittedAt: now,
            score: total,
            gradedAt: now,
            attemptCount: attempt,
          },
        });
        await tx.orm.QuizAnswer.where({ completionId: c.id }).delete();
        await tx.orm.QuizAnswer.createAll(
          answerRows.map((r) => ({
            id: newId(),
            completionId: c.id,
            questionId: r.questionId,
            optionId: r.optionId,
            isCorrect: asIntBool(r.isCorrect),
            pointsAwarded: r.pointsAwarded,
          })),
        );
        if (assignment.maxScore == null) {
          await tx.orm.Assignment.where({ id: assignmentId }).update({
            maxScore,
          });
        }
        return { completion: c, nextAttempt: attempt };
      },
    );

    const retriesRemaining = Math.max(0, maxAttempts - nextAttempt);
    return {
      completion: {
        ...completion,
        done: fromIntBool(completion.done),
      },
      score: total,
      maxScore,
      attemptCount: nextAttempt,
      retriesRemaining,
      // Per-answer correctness only after the final attempt (no probe-then-perfect).
      answers:
        retriesRemaining > 0
          ? answerRows.map(({ questionId, optionId }) => ({
              questionId,
              optionId,
            }))
          : answerRows,
    };
  }

  private async assertCanEditAssignment(id: string, actor: AuthUser) {
    const schoolClassIds = await this.schoolClassIds(actor.schoolId);
    const existing = await this.prisma.orm.Assignment.where({ id })
      .where((a) => a.deletedAt.isNull())
      .where((a) => a.classId.in(schoolClassIds))
      .first();
    if (!existing) throw new NotFoundException('Assignment not found');
    if (isAdminRole(actor.role)) return existing;
    if (actor.role === Role.TEACHER) {
      const cls = await this.prisma.orm.ClassRoom.where({
        id: existing.classId,
        schoolId: actor.schoolId,
      })
        .where((r) => r.deletedAt.isNull())
        .where(teacherOwnsClassRoom(actor.id))
        .first();
      if (!cls) throw new ForbiddenException('Not your class');
      return existing;
    }
    throw new ForbiddenException();
  }

  async createStep(assignmentId: string, dto: CreateStepDto, actor: AuthUser) {
    await this.assertCanEditAssignment(assignmentId, actor);
    const max = await this.prisma.orm.AssignmentStep.where({
      assignmentId,
    }).aggregate((a) => ({ sortOrder: a.max('sortOrder') }));
    return this.prisma.orm.AssignmentStep.create({
      id: newId(),
      assignmentId,
      body: dto.body.trim(),
      sortOrder: dto.sortOrder ?? (max.sortOrder ?? -1) + 1,
    });
  }

  async updateStep(stepId: string, dto: UpdateStepDto, actor: AuthUser) {
    const step = await this.prisma.orm.AssignmentStep.first({ id: stepId });
    if (!step) throw new NotFoundException('Step not found');
    await this.assertCanEditAssignment(step.assignmentId, actor);
    return this.prisma.orm.AssignmentStep.where({ id: stepId }).update({
      ...(dto.body !== undefined ? { body: dto.body.trim() } : {}),
      ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
    });
  }

  async deleteStep(stepId: string, actor: AuthUser) {
    const step = await this.prisma.orm.AssignmentStep.first({ id: stepId });
    if (!step) throw new NotFoundException('Step not found');
    await this.assertCanEditAssignment(step.assignmentId, actor);
    const now = new Date();
    await this.prisma.transaction(async (tx) => {
      await tx.orm.Attachment.where({
        targetType: AttachmentTargetType.STEP,
        targetId: stepId,
      })
        .where((a) => a.deletedAt.isNull())
        .update({ deletedAt: now });
      await tx.orm.AssignmentStep.where({ id: stepId }).delete();
    });
    return { ok: true };
  }

  /** Per-student completion status for an assignment (teacher/admin). */
  async listStudentStatuses(id: string, actor: AuthUser) {
    const schoolClassIds = await this.schoolClassIds(actor.schoolId);
    const assignment = await this.prisma.orm.Assignment.where({ id })
      .where((a) => a.deletedAt.isNull())
      .where((a) => a.classId.in(schoolClassIds))
      .first();
    if (!assignment) throw new NotFoundException('Assignment not found');

    if (actor.role === Role.TEACHER) {
      const cls = await this.prisma.orm.ClassRoom.where({
        id: assignment.classId,
        schoolId: actor.schoolId,
      })
        .where((r) => r.deletedAt.isNull())
        .where(teacherOwnsClassRoom(actor.id))
        .first();
      if (!cls) throw new ForbiddenException('Not your class');
    } else if (!isAdminRole(actor.role)) {
      throw new ForbiddenException('Teachers only');
    }

    const activeStudentIds = await this.activeStudentIds(actor.schoolId);
    const enrollments = await this.prisma.orm.Enrollment.where({
      classId: assignment.classId,
    })
      .where((e) => e.studentId.in(activeStudentIds))
      .include('student', (s) =>
        s.select('id', 'firstName', 'lastName', 'email'),
      )
      .all();
    enrollments.sort((a, b) =>
      (a.student?.lastName ?? '').localeCompare(b.student?.lastName ?? ''),
    );

    const completions = await this.prisma.orm.AssignmentCompletion.where({
      assignmentId: id,
    })
      .select(
        'id',
        'studentId',
        'done',
        'submissionText',
        'submittedAt',
        'score',
        'feedback',
        'gradedAt',
        'updatedAt',
      )
      .all();
    const byStudent = new Map(completions.map((c) => [c.studentId, c]));

    return enrollments.map((e) => {
      const c = byStudent.get(e.studentId);
      return {
        student: e.student,
        done: fromIntBool(c?.done) ?? false,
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
    let studentClassIds: string[] | null = null;
    const schoolClassIds = await this.schoolClassIds(actor.schoolId);

    if (actor.role === Role.STUDENT || actor.role === Role.PARENT) {
      studentId = await this.resolveStudentId(actor, query.childId);
      const classIds = await this.classIdsForStudent(studentId!);
      studentClassIds = classIds.length ? classIds : ['__none__'];
    }

    let q = this.prisma.orm.Assignment.where((a) => a.deletedAt.isNull());

    if (studentClassIds) {
      const ids = studentClassIds;
      q = q.where((a) => a.classId.in(ids));
    } else if (actor.role === Role.TEACHER) {
      const teacherClassIds = await this.teacherClassIds(actor);
      q = q.where((a) => a.classId.in(teacherClassIds));
    } else {
      const schoolClassIds = await this.schoolClassIds(actor.schoolId);
      q = q.where((a) => a.classId.in(schoolClassIds));
    }

    if (query.classId) {
      if (actor.role === Role.STUDENT || actor.role === Role.PARENT) {
        if (!studentClassIds!.includes(query.classId)) {
          throw new ForbiddenException('Not enrolled in this class');
        }
      } else if (actor.role === Role.TEACHER) {
        const owned = await this.prisma.orm.ClassRoom.where({
          id: query.classId,
          schoolId: actor.schoolId,
        })
          .where((r) => r.deletedAt.isNull())
          .where(teacherOwnsClassRoom(actor.id))
          .select('id')
          .first();
        if (!owned) throw new ForbiddenException('Not your class');
      } else {
        const cls = await this.prisma.orm.ClassRoom.where({
          id: query.classId,
          schoolId: actor.schoolId,
        })
          .where((r) => r.deletedAt.isNull())
          .select('id')
          .first();
        if (!cls) throw new ForbiddenException('Class not found');
      }
      q = q.where({ classId: query.classId });
    }
    if (query.classGroupId) {
      const _groupSections = await this.prisma.orm.ClassRoom.where({
        groupId: query.classGroupId!,
        schoolId: actor.schoolId,
      })
        .where((c) => c.deletedAt.isNull())
        .select('id')
        .all();
      const groupClassIds = _groupSections.length ? _groupSections.map((c) => c.id) : ['__none__'];
      q = q.where((a) => a.classId.in(groupClassIds));
    }
    if (query.type) q = q.where({ type: query.type });
    if (query.subject) q = q.where({ subject: query.subject });
    if (
      (actor.role === Role.TEACHER || isAdminRole(actor.role)) &&
      (query.mine === 'true' || query.mine === '1')
    ) {
      q = q.where({ createdById: actor.id });
    }

    if (query.courseId) {
      const course = await this.prisma.orm.Course.where({ id: query.courseId })
        .where((c) => c.classId.in(schoolClassIds))
        .where((c) => c.deletedAt.isNull())
        .first();
      if (course) {
        q = q.where({ classId: course.classId, subject: course.name });
      }
    }

    if (query.from || query.to) {
      if (query.from) q = q.where((a) => a.dueAt.gte(new Date(query.from!)));
      if (query.to) q = q.where((a) => a.dueAt.lt(new Date(query.to!)));
    } else if (query.upcoming === 'true' || query.upcoming === '1') {
      const today = this.dayBounds(new Date()).start;
      q = q.where((a) => a.dueAt.gte(today));
    }

    // Apply completion status in the query (before limit) so pages are complete
    if (studentId && query.status === 'done') {
      const sid = studentId;
      q = q.where((a) =>
        a.completions.some((c) =>
          and(c.studentId.eq(sid), c.done.eq(asIntBool(true))),
        ),
      );
    } else if (studentId && query.status === 'undone') {
      const sid = studentId;
      q = q.where((a) =>
        a.completions.none((c) =>
          and(c.studentId.eq(sid), c.done.eq(asIntBool(true))),
        ),
      );
    }

    const search = query.q?.trim();
    if (search) {
      const like = `%${search}%`;
      q = q.where((a) => or(a.title.like(like), a.subject.like(like)));
    }

    const limit = Math.min(Math.max(query.limit ?? 50, 1), 100);
    const offset = Math.max(query.offset ?? 0, 0);
    const desc = query.dir === 'desc';
    const sort = query.sort ?? 'due';

    let listQ = q
      .include('class', (cl) =>
        cl
          .select('id', 'name', 'sectionCode')
          .include('group', (g) =>
            g.select('id', 'name', 'gradeLevel'),
          ),
      )
      .include('createdBy', (u) =>
        u.select('id', 'firstName', 'lastName'),
      );
    if (studentId) {
      listQ = listQ.include('completions', (c) =>
        c.where({ studentId }).select('done', 'updatedAt'),
      );
    }

    if (sort === 'title') {
      listQ = listQ.orderBy((a) => (desc ? a.title.desc() : a.title.asc()));
    } else if (sort === 'subject') {
      listQ = listQ.orderBy((a) =>
        desc ? a.subject.desc() : a.subject.asc(),
      );
    } else if (sort === 'type') {
      listQ = listQ.orderBy([
        (a) => (desc ? a.type.desc() : a.type.asc()),
        (a) => a.dueAt.asc(),
      ]);
    } else {
      listQ = listQ.orderBy((a) => (desc ? a.dueAt.desc() : a.dueAt.asc()));
    }

    const [countRow, rows] = await Promise.all([
      q.aggregate((a) => ({ n: a.count() })),
      listQ.limit(limit).offset(offset).all(),
    ]);

    const assignments = rows.map((a) => {
      const { completions, ...rest } = a as typeof a & {
        completions?: { done: number }[];
      };
      return {
        ...rest,
        done: fromIntBool(completions?.[0]?.done) ?? false,
      };
    });
    const total = countRow.n;
    return {
      assignments,
      total,
      hasMore: offset + assignments.length < total,
      limit,
      offset,
    };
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
      const classes = await this.prisma.orm.ClassRoom.where({
        schoolId: actor.schoolId,
      })
        .where((r) => r.deletedAt.isNull())
        .where(teacherOwnsClassRoom(actor.id))
        .select('id')
        .all();
      classIds = classes.map((c) => c.id);
    }

    const schoolClassIds = await this.schoolClassIds(actor.schoolId);
    const applyClassFilter = (
      base: ReturnType<typeof this.prisma.orm.Assignment.where>,
    ) => {
      let q = base.where((a) => a.deletedAt.isNull());
      if (classIds) {
        q = q.where((a) => a.classId.in(classIds!));
      } else {
        q = q.where((a) => a.classId.in(schoolClassIds));
      }
      return q;
    };

    const withIncludes = (
      base: ReturnType<typeof this.prisma.orm.Assignment.where>,
    ) => {
      let q = base.include('class');
      if (studentId) {
        q = q.include('completions', (c) => c.where({ studentId: studentId! }));
      }
      return q;
    };

    // Same 200 cap as list() - focus buckets must not dump the school
    const focusLimit = 200;
    const [tomorrowHw, tomorrowTests, weekHw, weekTests] = await Promise.all([
      withIncludes(
        applyClassFilter(
          this.prisma.orm.Assignment.where({
            type: AssignmentType.HOMEWORK,
          }),
        )
          .where((a) => a.dueAt.gte(tomorrow.start))
          .where((a) => a.dueAt.lt(tomorrow.end)),
      )
        .orderBy((a) => a.dueAt.asc())
        .limit(focusLimit)
        .all(),
      withIncludes(
        applyClassFilter(
          this.prisma.orm.Assignment.where({ type: AssignmentType.TEST }),
        )
          .where((a) => a.dueAt.gte(tomorrow.start))
          .where((a) => a.dueAt.lt(tomorrow.end)),
      )
        .orderBy((a) => a.dueAt.asc())
        .limit(focusLimit)
        .all(),
      withIncludes(
        applyClassFilter(
          this.prisma.orm.Assignment.where({
            type: AssignmentType.HOMEWORK,
          }),
        )
          .where((a) => a.dueAt.gte(today))
          .where((a) => a.dueAt.lt(week.end)),
      )
        .orderBy((a) => a.dueAt.asc())
        .limit(focusLimit)
        .all(),
      withIncludes(
        applyClassFilter(
          this.prisma.orm.Assignment.where({ type: AssignmentType.TEST }),
        )
          .where((a) => a.dueAt.gte(today))
          .where((a) => a.dueAt.lt(week.end)),
      )
        .orderBy((a) => a.dueAt.asc())
        .limit(focusLimit)
        .all(),
    ]);

    const mapDone = <T extends { completions?: { done: number }[] }>(
      items: T[],
    ) =>
      items.map((item) => {
        const { completions, ...rest } = item as T & {
          completions?: { done: number }[];
        };
        return {
          ...rest,
          done: fromIntBool(completions?.[0]?.done) ?? false,
        };
      });

    return {
      tomorrow: {
        homework: mapDone(tomorrowHw as { completions?: { done: number }[] }[]),
        tests: mapDone(tomorrowTests as { completions?: { done: number }[] }[]),
      },
      thisWeek: {
        homework: mapDone(weekHw as { completions?: { done: number }[] }[]),
        tests: mapDone(weekTests as { completions?: { done: number }[] }[]),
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
      const link = await this.prisma.orm.ParentLink.where({
        parentId: actor.id,
        childId: requestedStudentId,
      }).first();
      if (!link) throw new ForbiddenException('Not your child');
      studentId = requestedStudentId;
    } else if (actor.role === Role.TEACHER) {
      if (!requestedStudentId) throw new ForbiddenException('studentId required');
      const cls = await this.prisma.orm.ClassRoom.where({
        id: assignment.classId,
        schoolId: actor.schoolId,
      })
        .where((r) => r.deletedAt.isNull())
        .where(teacherOwnsClassRoom(actor.id))
        .first();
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
    const schoolClassIds = await this.schoolClassIds(actor.schoolId);
    const assignment = await this.prisma.orm.Assignment.where({
      id: assignmentId,
    })
      .where((a) => a.deletedAt.isNull())
      .where((a) => a.classId.in(schoolClassIds))
      .first();
    if (!assignment) throw new NotFoundException('Assignment not found');

    if (dto.done === undefined && dto.submissionText === undefined) {
      throw new BadRequestException('done or submissionText required');
    }

    const studentId = await this.resolveCompletionStudentId(
      assignment,
      actor,
      dto.studentId,
    );

    const enrolled = await this.prisma.orm.Enrollment.where({
      classId: assignment.classId,
      studentId,
    }).first();
    if (!enrolled) throw new ForbiddenException('Not enrolled');

    const existing = await this.prisma.orm.AssignmentCompletion.where({
      assignmentId,
      studentId,
    }).first();

    const done = dto.done ?? fromIntBool(existing?.done) ?? false;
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

    const row = await this.prisma.orm.AssignmentCompletion.where({
      assignmentId,
      studentId,
    }).upsert({
      create: {
        id: newId(),
        assignmentId,
        studentId,
        done: asIntBool(done),
        submissionText,
        submittedAt: done ? new Date() : null,
      },
      update: {
        done: asIntBool(done),
        ...(dto.submissionText !== undefined ? { submissionText } : {}),
        submittedAt,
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
    return { ...row, done: fromIntBool(row.done) };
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

    const activeStudentIds = await this.activeStudentIds(actor.schoolId);
    const enrollment = await this.prisma.orm.Enrollment.where({
      classId: assignment.classId,
      studentId: dto.studentId,
    })
      .where((e) => e.studentId.in(activeStudentIds))
      .first();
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

    const row = await this.prisma.orm.AssignmentCompletion.where({
      assignmentId,
      studentId: dto.studentId,
    }).upsert({
      create: {
        id: newId(),
        assignmentId,
        studentId: dto.studentId,
        done: asIntBool(true),
        submittedAt: now,
        score: dto.score ?? null,
        feedback: feedback ?? null,
        gradedAt: dto.score == null && !feedback ? null : now,
        gradedById: dto.score == null && !feedback ? null : actor.id,
      },
      update: {
        score: dto.score ?? null,
        ...(feedback !== undefined ? { feedback } : {}),
        gradedAt: dto.score == null && feedback === null ? null : now,
        gradedById:
          dto.score == null && feedback === null ? null : actor.id,
      },
    });
    return { ...row, done: fromIntBool(row.done) };
  }
}
