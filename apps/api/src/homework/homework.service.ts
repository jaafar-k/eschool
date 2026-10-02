import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AssignmentType, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from '../common/decorators';
import {
  AssignmentQueryDto,
  CompletionDto,
  CreateAssignmentDto,
  CreateStepDto,
  FocusQueryDto,
  UpdateAssignmentDto,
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
    const { dueAt, expectedMinutes, ...rest } = dto;
    return this.prisma.assignment.update({
      where: { id },
      data: {
        ...rest,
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
    if (actor.role !== Role.ADMIN && actor.role !== Role.TEACHER) {
      throw new ForbiddenException();
    }
    const where =
      actor.role === Role.ADMIN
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
    if (studentId) {
      const completion = await this.prisma.assignmentCompletion.findUnique({
        where: {
          assignmentId_studentId: {
            assignmentId: id,
            studentId,
          },
        },
      });
      done = completion?.done ?? false;
      submissionId = completion?.id ?? null;
    }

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

    const { steps: _s, ...rest } = assignment;
    return { ...rest, steps, done, submissionId };
  }

  private async assertCanEditAssignment(id: string, actor: AuthUser) {
    const existing = await this.prisma.assignment.findFirst({
      where: { id, deletedAt: null, class: { schoolId: actor.schoolId } },
    });
    if (!existing) throw new NotFoundException('Assignment not found');
    if (actor.role === Role.ADMIN) return existing;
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
    } else if (actor.role !== Role.ADMIN) {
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
      select: { id: true, studentId: true, done: true, updatedAt: true },
    });
    const byStudent = new Map(completions.map((c) => [c.studentId, c]));

    return enrollments.map((e) => {
      const c = byStudent.get(e.studentId);
      return {
        student: e.student,
        done: c?.done ?? false,
        submissionId: c?.id ?? null,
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
      (actor.role === Role.TEACHER || actor.role === Role.ADMIN) &&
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
    const testsEnd = new Date(today);
    testsEnd.setUTCDate(testsEnd.getUTCDate() + 30);

    let classIds: string[] | undefined;
    let studentId: string | null = null;

    if (actor.role === Role.STUDENT || actor.role === Role.PARENT) {
      studentId = await this.resolveStudentId(actor, query.childId);
      classIds = await this.classIdsForStudent(studentId!);
      if (!classIds.length) {
        return { tomorrow: [], thisWeek: [], upcomingTests: [] };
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

    const [tomorrowHw, thisWeekHw, upcomingTests] = await Promise.all([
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
          type: AssignmentType.HOMEWORK,
          dueAt: { gte: today, lt: week.end },
          NOT: { dueAt: { gte: tomorrow.start, lt: tomorrow.end } },
        },
        include,
        orderBy: { dueAt: 'asc' },
      }),
      this.prisma.assignment.findMany({
        where: {
          ...classFilter,
          type: AssignmentType.TEST,
          dueAt: { gte: today, lt: testsEnd },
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
      tomorrow: mapDone(tomorrowHw),
      thisWeek: mapDone(thisWeekHw),
      upcomingTests: mapDone(upcomingTests),
    };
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

    let studentId = dto.studentId;
    if (actor.role === Role.STUDENT) studentId = actor.id;
    else if (actor.role === Role.PARENT) {
      if (!dto.studentId) throw new ForbiddenException('studentId required');
      const link = await this.prisma.parentLink.findUnique({
        where: {
          parentId_childId: {
            parentId: actor.id,
            childId: dto.studentId,
          },
        },
      });
      if (!link) throw new ForbiddenException('Not your child');
      studentId = dto.studentId;
    } else if (actor.role === Role.TEACHER) {
      if (!dto.studentId) throw new ForbiddenException('studentId required');
      const cls = await this.prisma.classRoom.findFirst({
        where: {
          id: assignment.classId,
          schoolId: actor.schoolId,
          deletedAt: null,
          ...teacherOwnsClassOrCourse(actor.id),
        },
      });
      if (!cls) throw new ForbiddenException('Not your class');
      studentId = dto.studentId;
    } else if (!studentId) {
      throw new ForbiddenException('studentId required');
    }

    return this.prisma.assignmentCompletion.upsert({
      where: {
        assignmentId_studentId: {
          assignmentId,
          studentId: studentId!,
        },
      },
      create: {
        assignmentId,
        studentId: studentId!,
        done: dto.done,
      },
      update: { done: dto.done },
    });
  }
}
