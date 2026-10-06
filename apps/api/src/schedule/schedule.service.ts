import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, Role, ScheduleSessionKind } from '@prisma/client';
import { isAdminRole } from '../common/roles';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from '../common/decorators';
import {
  CreateHolidayDto,
  CreateSessionDto,
  HolidayQueryDto,
  ScheduleQueryDto,
  UpdateHolidayDto,
  UpdateSessionDto,
} from './dto';
import { teacherOwnsClassOrCourse } from '../common/teacher-access';

const holidayInclude = {
  class: { select: { id: true, name: true } },
} as const;

/** YYYY-MM-DD → UTC midnight. */
function utcDay(ymd: string) {
  const d = new Date(`${ymd}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime())) throw new BadRequestException('Invalid date');
  return d;
}

function assertRange(startsAt: Date, endsAt: Date) {
  if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime())) {
    throw new BadRequestException('Invalid start/end');
  }
  if (endsAt <= startsAt) {
    throw new BadRequestException('End must be after start');
  }
}

const sessionInclude = {
  class: {
    select: {
      id: true,
      name: true,
      sectionCode: true,
      group: { select: { id: true, name: true } },
    },
  },
  course: { select: { id: true, name: true } },
} as const;

@Injectable()
export class ScheduleService {
  constructor(private prisma: PrismaService) {}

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

  private bounds(query: ScheduleQueryDto) {
    if (query.from && query.to) {
      return { start: new Date(query.from), end: new Date(query.to) };
    }
    if (query.date) {
      const start = new Date(query.date);
      start.setUTCHours(0, 0, 0, 0);
      const end = new Date(start);
      end.setUTCDate(end.getUTCDate() + 1);
      return { start, end };
    }
    const now = new Date();
    const start = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
    );
    const end = new Date(start);
    if (query.range === 'month') {
      end.setUTCDate(end.getUTCDate() + 30);
    } else if (query.range === 'day') {
      end.setUTCDate(end.getUTCDate() + 1);
    } else {
      end.setUTCDate(end.getUTCDate() + 7);
    }
    return { start, end };
  }

  private async assertCanEditClass(classId: string, actor: AuthUser) {
    const cls = await this.prisma.classRoom.findFirst({
      where: {
        id: classId,
        schoolId: actor.schoolId,
        deletedAt: null,
        ...(actor.role === Role.TEACHER
          ? teacherOwnsClassOrCourse(actor.id)
          : {}),
      },
    });
    if (!cls) throw new ForbiddenException('Class not found');
    return cls;
  }

  private async assertCanEditSession(id: string, actor: AuthUser) {
    const existing = await this.prisma.scheduleSession.findFirst({
      where: {
        id,
        deletedAt: null,
        class: { schoolId: actor.schoolId, deletedAt: null },
      },
    });
    if (!existing) throw new NotFoundException('Session not found');
    if (actor.role === Role.TEACHER) {
      await this.assertCanEditClass(existing.classId, actor);
    } else if (!isAdminRole(actor.role)) {
      throw new ForbiddenException();
    }
    return existing;
  }

  async list(query: ScheduleQueryDto, actor: AuthUser) {
    const { start, end } = this.bounds(query);

    const where: Record<string, unknown> = {
      deletedAt: null,
      startsAt: { gte: start, lt: end },
      ...(query.kind === 'all'
        ? {}
        : { kind: query.kind ?? ScheduleSessionKind.LESSON }),
    };

    if (actor.role === Role.STUDENT || actor.role === Role.PARENT) {
      const studentId = await this.resolveStudentId(actor, query.childId);
      const enrollments = await this.prisma.enrollment.findMany({
        where: { studentId: studentId! },
        select: { classId: true },
      });
      const classIds = enrollments.map((e) => e.classId);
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

    if (query.classId) {
      if (actor.role === Role.STUDENT || actor.role === Role.PARENT) {
        const allowed = where.classId as { in: string[] } | undefined;
        if (!allowed?.in?.includes(query.classId)) {
          throw new ForbiddenException('Not enrolled in this class');
        }
      } else if (actor.role === Role.TEACHER) {
        await this.assertCanEditClass(query.classId, actor);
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

    // Teachers default to their own course sessions across all sections they
    // teach. Passing classId / classGroupId (or myCourses=false) returns the
    // full section/group timetable instead.
    const explicitMine =
      query.myCourses === 'true' || query.myCourses === '1';
    const explicitFull =
      query.myCourses === 'false' || query.myCourses === '0';
    const myCoursesOnly =
      actor.role === Role.TEACHER &&
      !query.teacherId &&
      (explicitMine ||
        (!explicitFull && !query.classId && !query.classGroupId));

    let filterTeacherId: string | null = null;
    if (query.teacherId) {
      if (actor.role === Role.TEACHER && query.teacherId !== actor.id) {
        throw new ForbiddenException('Cannot view another teacher schedule');
      }
      if (actor.role === Role.STUDENT || actor.role === Role.PARENT) {
        throw new ForbiddenException('teacherId not allowed');
      }
      if (actor.role === Role.ADMIN || actor.role === Role.TEACHER) {
        const teacher = await this.prisma.user.findFirst({
          where: {
            id: query.teacherId,
            schoolId: actor.schoolId,
            role: Role.TEACHER,
            deletedAt: null,
          },
          select: { id: true },
        });
        if (!teacher) throw new NotFoundException('Teacher not found');
        filterTeacherId = teacher.id;
      }
    } else if (myCoursesOnly) {
      filterTeacherId = actor.id;
    }

    if (filterTeacherId) {
      where.OR = [
        { course: { teacherId: filterTeacherId, deletedAt: null } },
        // Homeroom / unassigned slots on classes they own or teach in.
        {
          AND: [
            { courseId: null },
            {
              class: {
                OR: [
                  { teacherId: filterTeacherId },
                  {
                    courses: {
                      some: { teacherId: filterTeacherId, deletedAt: null },
                    },
                  },
                ],
              },
            },
          ],
        },
      ];
    }

    const sessions = await this.prisma.scheduleSession.findMany({
      where,
      include: sessionInclude,
      orderBy: { startsAt: 'asc' },
    });

    const byDay: Record<string, typeof sessions> = {};
    for (const s of sessions) {
      const key = s.startsAt.toISOString().slice(0, 10);
      (byDay[key] ||= []).push(s);
    }

    return {
      range: query.date ? 'day' : query.range || 'week',
      date: query.date || start.toISOString().slice(0, 10),
      from: start.toISOString(),
      to: end.toISOString(),
      sessions,
      days: Object.entries(byDay).map(([date, items]) => ({
        date,
        sessions: items,
      })),
    };
  }

  async getOne(id: string, actor: AuthUser, childId?: string) {
    const session = await this.prisma.scheduleSession.findFirst({
      where: {
        id,
        deletedAt: null,
        class: { schoolId: actor.schoolId, deletedAt: null },
      },
      include: sessionInclude,
    });
    if (!session) throw new NotFoundException('Session not found');

    if (actor.role === Role.TEACHER) {
      await this.assertCanEditClass(session.classId, actor);
    } else if (
      actor.role === Role.STUDENT ||
      actor.role === Role.PARENT
    ) {
      const studentId = await this.resolveStudentId(actor, childId);
      if (!studentId) throw new ForbiddenException();
      const enrollment = await this.prisma.enrollment.findUnique({
        where: {
          classId_studentId: {
            classId: session.classId,
            studentId,
          },
        },
      });
      if (!enrollment) throw new ForbiddenException();
    } else if (!isAdminRole(actor.role)) {
      throw new ForbiddenException();
    }

    return session;
  }

  private async assertCourseInClass(courseId: string, classId: string) {
    const course = await this.prisma.course.findFirst({
      where: { id: courseId, classId, deletedAt: null },
    });
    if (!course) throw new ForbiddenException('Course not found');
  }

  async create(dto: CreateSessionDto, actor: AuthUser) {
    await this.assertCanEditClass(dto.classId, actor);
    const kind = dto.kind ?? ScheduleSessionKind.LESSON;
    const isBreak = kind === ScheduleSessionKind.BREAK;
    const startsAt = new Date(dto.startsAt);
    const endsAt = new Date(dto.endsAt);
    assertRange(startsAt, endsAt);
    const subject = isBreak ? '' : (dto.subject ?? '').trim();
    if (!isBreak && !subject) {
      throw new BadRequestException('subject is required for lessons');
    }
    if (!isBreak && dto.courseId) {
      await this.assertCourseInClass(dto.courseId, dto.classId);
    }
    return this.prisma.scheduleSession.create({
      data: {
        classId: dto.classId,
        kind,
        courseId: isBreak ? null : dto.courseId,
        title: dto.title.trim(),
        subject,
        room: dto.room || '',
        startsAt,
        endsAt,
      },
      include: sessionInclude,
    });
  }

  async update(id: string, dto: UpdateSessionDto, actor: AuthUser) {
    const existing = await this.assertCanEditSession(id, actor);
    const classId = dto.classId ?? existing.classId;
    if (dto.classId && dto.classId !== existing.classId) {
      await this.assertCanEditClass(dto.classId, actor);
    }
    const kind = dto.kind ?? existing.kind;
    const isBreak = kind === ScheduleSessionKind.BREAK;
    const subject = isBreak ? '' : (dto.subject ?? existing.subject).trim();
    if (!isBreak && !subject) {
      throw new BadRequestException('subject is required for lessons');
    }
    const startsAt =
      dto.startsAt !== undefined ? new Date(dto.startsAt) : existing.startsAt;
    const endsAt =
      dto.endsAt !== undefined ? new Date(dto.endsAt) : existing.endsAt;
    assertRange(startsAt, endsAt);
    if (!isBreak && dto.courseId) {
      await this.assertCourseInClass(dto.courseId, classId);
    }
    const courseId = isBreak ? null : dto.courseId;
    return this.prisma.scheduleSession.update({
      where: { id },
      data: {
        classId,
        kind,
        subject,
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.room !== undefined ? { room: dto.room } : {}),
        ...(courseId !== undefined ? { courseId } : {}),
        startsAt,
        endsAt,
      },
      include: sessionInclude,
    });
  }

  async remove(id: string, actor: AuthUser) {
    await this.assertCanEditSession(id, actor);
    await this.prisma.scheduleSession.update({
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
    const result = await this.prisma.scheduleSession.updateMany({
      where,
      data: { deletedAt: new Date() },
    });
    return { ok: true, count: result.count };
  }

  // —— Holidays ——

  async listHolidays(query: HolidayQueryDto, actor: AuthUser) {
    // School-wide always visible; class holidays only for classes the viewer may see
    if (query.classId) {
      if (actor.role === Role.STUDENT || actor.role === Role.PARENT) {
        const studentId = await this.resolveStudentId(actor, query.childId);
        const enrollment = await this.prisma.enrollment.findUnique({
          where: {
            classId_studentId: {
              classId: query.classId,
              studentId: studentId!,
            },
          },
        });
        if (!enrollment) throw new ForbiddenException('Not enrolled');
      } else if (actor.role === Role.TEACHER) {
        await this.assertCanEditClass(query.classId, actor);
      } else if (isAdminRole(actor.role)) {
        const cls = await this.prisma.classRoom.findFirst({
          where: {
            id: query.classId,
            schoolId: actor.schoolId,
            deletedAt: null,
          },
          select: { id: true },
        });
        if (!cls) throw new ForbiddenException('Class not found');
      } else {
        throw new ForbiddenException();
      }
    }

    const scope: Prisma.ScheduleHolidayWhereInput[] = [{ classId: null }];
    if (query.classId) scope.push({ classId: query.classId });
    return this.prisma.scheduleHoliday.findMany({
      where: {
        schoolId: actor.schoolId,
        deletedAt: null,
        date: { gte: utcDay(query.from), lte: utcDay(query.to) },
        OR: scope,
      },
      include: holidayInclude,
      orderBy: [{ date: 'asc' }, { createdAt: 'asc' }],
    });
  }

  /** School-wide holidays are admin-only; class holidays follow class edit rights. */
  private async assertCanManageHolidayScope(
    classId: string | null,
    actor: AuthUser,
  ) {
    if (classId) {
      await this.assertCanEditClass(classId, actor);
    } else if (!isAdminRole(actor.role)) {
      throw new ForbiddenException('Only admins can manage school holidays');
    }
  }

  private async assertNoDuplicateHoliday(
    schoolId: string,
    date: Date,
    classId: string | null,
    excludeId?: string,
  ) {
    const dup = await this.prisma.scheduleHoliday.findFirst({
      where: {
        schoolId,
        date,
        classId,
        deletedAt: null,
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
    });
    if (dup) throw new ConflictException('A holiday already exists for this day');
  }

  async createHoliday(dto: CreateHolidayDto, actor: AuthUser) {
    const classId = dto.classId || null;
    await this.assertCanManageHolidayScope(classId, actor);
    const date = utcDay(dto.date);
    await this.assertNoDuplicateHoliday(actor.schoolId, date, classId);
    return this.prisma.scheduleHoliday.create({
      data: {
        schoolId: actor.schoolId,
        classId,
        date,
        name: dto.name.trim(),
      },
      include: holidayInclude,
    });
  }

  private async findHoliday(id: string, actor: AuthUser) {
    const existing = await this.prisma.scheduleHoliday.findFirst({
      where: { id, schoolId: actor.schoolId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException('Holiday not found');
    await this.assertCanManageHolidayScope(existing.classId, actor);
    return existing;
  }

  async updateHoliday(id: string, dto: UpdateHolidayDto, actor: AuthUser) {
    const existing = await this.findHoliday(id, actor);
    const classId =
      dto.classId !== undefined ? dto.classId || null : existing.classId;
    if (classId !== existing.classId) {
      await this.assertCanManageHolidayScope(classId, actor);
    }
    const date = dto.date ? utcDay(dto.date) : existing.date;
    await this.assertNoDuplicateHoliday(actor.schoolId, date, classId, id);
    return this.prisma.scheduleHoliday.update({
      where: { id },
      data: {
        classId,
        date,
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
      },
      include: holidayInclude,
    });
  }

  async removeHoliday(id: string, actor: AuthUser) {
    await this.findHoliday(id, actor);
    await this.prisma.scheduleHoliday.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
    return { ok: true };
  }
}
