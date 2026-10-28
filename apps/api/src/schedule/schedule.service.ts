import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, or } from '@prisma/orm-sqlite/orm-client';
import { Role, ScheduleSessionKind } from '../prisma/enums.js';
import { isAdminRole } from '../common/roles.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { newId } from '../prisma/ids.js';
import {
  classIdsForSchool,
  classIdsOwnedByTeacher,
} from '../prisma/query-helpers.js';
import { AuthUser } from '../common/decorators.js';
import { teacherOwnsClassRoom } from '../common/teacher-access.js';
import {
  CreateHolidayDto,
  CreateSessionDto,
  HolidayQueryDto,
  ScheduleQueryDto,
  UpdateHolidayDto,
  UpdateSessionDto,
} from './dto.js';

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

@Injectable()
export class ScheduleService {
  constructor(private prisma: PrismaService) {}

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

  private bounds(query: ScheduleQueryDto) {
    if (query.from && query.to) {
      const start = new Date(query.from);
      const end = new Date(query.to);
      if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
        throw new BadRequestException('Invalid from/to');
      }
      if (end <= start) {
        throw new BadRequestException('to must be after from');
      }
      const maxMs = 62 * 24 * 60 * 60 * 1000;
      if (end.getTime() - start.getTime() > maxMs) {
        throw new BadRequestException('Date range cannot exceed 62 days');
      }
      return { start, end };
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
    let q = this.prisma.orm.ClassRoom.where({
      id: classId,
      schoolId: actor.schoolId,
    }).where((c) => c.deletedAt.isNull());
    if (actor.role === Role.TEACHER) {
      q = q.where(teacherOwnsClassRoom(actor.id));
    }
    const cls = await q.first();
    if (!cls) throw new ForbiddenException('Class not found');
    return cls;
  }

  private async assertCanEditSession(id: string, actor: AuthUser) {
    const schoolClassIds = await classIdsForSchool(this.prisma, actor.schoolId);
    const existing = await this.prisma.orm.ScheduleSession.where({ id })
      .where((s) => s.deletedAt.isNull())
      .where((s) =>
        s.classId.in(schoolClassIds.length ? schoolClassIds : ['__none__']),
      )
      .first();
    if (!existing) throw new NotFoundException('Session not found');
    if (actor.role === Role.TEACHER) {
      await this.assertCanEditClass(existing.classId, actor);
    } else if (!isAdminRole(actor.role)) {
      throw new ForbiddenException();
    }
    return existing;
  }

  private async requireSession(id: string) {
    const row = await this.fetchSession(id).first();
    if (!row) throw new NotFoundException('Session not found');
    return row;
  }

  private async requireHoliday(id: string) {
    const row = await this.prisma.orm.ScheduleHoliday.where({ id })
      .include('class', (c) => c.select('id', 'name'))
      .first();
    if (!row) throw new NotFoundException('Holiday not found');
    return row;
  }

  private fetchSession(id: string) {
    return this.prisma.orm.ScheduleSession.where({ id })
      .include('class', (c) =>
        c
          .select('id', 'name', 'sectionCode')
          .include('group', (g) => g.select('id', 'name')),
      )
      .include('course', (course) => course.select('id', 'name'));
  }

  async list(query: ScheduleQueryDto, actor: AuthUser) {
    const { start, end } = this.bounds(query);

    let classIds: string[] | null = null;
    if (actor.role === Role.STUDENT || actor.role === Role.PARENT) {
      const studentId = await this.resolveStudentId(actor, query.childId);
      const enrollments = await this.prisma.orm.Enrollment.where({
        studentId: studentId!,
      })
        .select('classId')
        .all();
      // Drop soft-deleted rooms (parity with getOne via classIdsForSchool)
      const schoolActive = await classIdsForSchool(this.prisma, actor.schoolId);
      const activeSet = new Set(schoolActive);
      classIds = enrollments
        .map((e) => e.classId)
        .filter((id) => activeSet.has(id));
    }

    if (query.classId) {
      if (actor.role === Role.STUDENT || actor.role === Role.PARENT) {
        if (!classIds?.includes(query.classId)) {
          throw new ForbiddenException('Not enrolled in this class');
        }
      } else if (actor.role === Role.TEACHER) {
        await this.assertCanEditClass(query.classId, actor);
      }
      classIds = [query.classId];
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
      if (isAdminRole(actor.role) || actor.role === Role.TEACHER) {
        const teacher = await this.prisma.orm.User.where({
          id: query.teacherId,
          schoolId: actor.schoolId,
          role: Role.TEACHER,
        })
          .where((u) => u.deletedAt.isNull())
          .select('id')
          .first();
        if (!teacher) throw new NotFoundException('Teacher not found');
        filterTeacherId = teacher.id;
      }
    } else if (myCoursesOnly) {
      filterTeacherId = actor.id;
    }

    let chain = this.prisma.orm.ScheduleSession.where((s) =>
      s.deletedAt.isNull(),
    )
      .where((s) => s.startsAt.gte(start))
      .where((s) => s.startsAt.lt(end));

    if (query.kind !== 'all') {
      const kind = query.kind ?? ScheduleSessionKind.LESSON;
      chain = chain.where({ kind });
    }

    if (classIds) {
      const ids = classIds.length ? classIds : ['__none__'];
      chain = chain.where((s) => s.classId.in(ids));
    } else if (actor.role === Role.TEACHER) {
      const owned = await classIdsOwnedByTeacher(
        this.prisma,
        actor.id,
        actor.schoolId,
      );
      chain = chain.where((s) =>
        s.classId.in(owned.length ? owned : ['__none__']),
      );
    } else {
      const schoolIds = await classIdsForSchool(this.prisma, actor.schoolId);
      chain = chain.where((s) =>
        s.classId.in(schoolIds.length ? schoolIds : ['__none__']),
      );
    }

    if (query.classGroupId) {
      const groupSections = await this.prisma.orm.ClassRoom.where({
        groupId: query.classGroupId,
        schoolId: actor.schoolId,
      })
        .where((c) => c.deletedAt.isNull())
        .select('id')
        .all();
      const sectionIds = groupSections.map((c) => c.id);
      chain = chain.where((s) =>
        s.classId.in(sectionIds.length ? sectionIds : ['__none__']),
      );
    }

    if (filterTeacherId) {
      const tid = filterTeacherId;
      const teacherCourses = await this.prisma.orm.Course.where({
        teacherId: tid,
      })
        .where((c) => c.deletedAt.isNull())
        .select('id')
        .all();
      const courseIds = teacherCourses.map((c) => c.id);
      const owned = await classIdsOwnedByTeacher(
        this.prisma,
        tid,
        actor.schoolId,
      );
      chain = chain.where((s) =>
        or(
          s.courseId.in(courseIds.length ? courseIds : ['__none__']),
          and(
            s.courseId.isNull(),
            s.classId.in(owned.length ? owned : ['__none__']),
          ),
        ),
      );
    }

    const limit = Math.min(Math.max(query.limit ?? 500, 1), 500);
    const offset = Math.max(query.offset ?? 0, 0);

    const listQ = chain
      .include('class', (c) =>
        c
          .select('id', 'name', 'sectionCode')
          .include('group', (g) => g.select('id', 'name')),
      )
      .include('course', (course) => course.select('id', 'name'))
      .orderBy((s) => s.startsAt.asc());

    const [countRow, sessions] = await Promise.all([
      chain.aggregate((a) => ({ n: a.count() })),
      listQ.limit(limit).offset(offset).all(),
    ]);
    const total = countRow.n;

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
      total,
      hasMore: offset + sessions.length < total,
      limit,
      offset,
      days: Object.entries(byDay).map(([date, items]) => ({
        date,
        sessions: items,
      })),
    };
  }

  async getOne(id: string, actor: AuthUser, childId?: string) {
    const schoolClassIds = await classIdsForSchool(this.prisma, actor.schoolId);
    const session = await this.prisma.orm.ScheduleSession.where({ id })
      .where((s) => s.deletedAt.isNull())
      .where((s) =>
        s.classId.in(schoolClassIds.length ? schoolClassIds : ['__none__']),
      )
      .include('class', (c) =>
        c
          .select('id', 'name', 'sectionCode')
          .include('group', (g) => g.select('id', 'name')),
      )
      .include('course', (course) => course.select('id', 'name'))
      .first();
    if (!session) throw new NotFoundException('Session not found');

    if (actor.role === Role.TEACHER) {
      await this.assertCanEditClass(session.classId, actor);
    } else if (
      actor.role === Role.STUDENT ||
      actor.role === Role.PARENT
    ) {
      const studentId = await this.resolveStudentId(actor, childId);
      if (!studentId) throw new ForbiddenException();
      const enrollment = await this.prisma.orm.Enrollment.where({
        classId: session.classId,
        studentId,
      }).first();
      if (!enrollment) throw new ForbiddenException();
    } else if (!isAdminRole(actor.role)) {
      throw new ForbiddenException();
    }

    return session;
  }

  private async assertCourseInClass(courseId: string, classId: string) {
    const course = await this.prisma.orm.Course.where({
      id: courseId,
      classId,
    })
      .where((c) => c.deletedAt.isNull())
      .first();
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
    const created = await this.prisma.orm.ScheduleSession.create({
      id: newId(),
      classId: dto.classId,
      kind,
      courseId: isBreak ? null : (dto.courseId ?? null),
      title: dto.title.trim(),
      subject,
      room: dto.room || '',
      startsAt,
      endsAt,
    });
    return this.requireSession(created.id);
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
    await this.prisma.orm.ScheduleSession.where({ id }).update({
      classId,
      kind,
      subject,
      ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
      ...(dto.room !== undefined ? { room: dto.room } : {}),
      ...(courseId !== undefined ? { courseId } : {}),
      startsAt,
      endsAt,
    });
    return this.requireSession(id);
  }

  async remove(id: string, actor: AuthUser) {
    await this.assertCanEditSession(id, actor);
    await this.prisma.orm.ScheduleSession.where({ id }).update({
      deletedAt: new Date(),
    });
    return { ok: true };
  }

  async bulkRemove(ids: string[], actor: AuthUser) {
    if (!isAdminRole(actor.role) && actor.role !== Role.TEACHER) {
      throw new ForbiddenException();
    }
    const schoolClassIds = await classIdsForSchool(this.prisma, actor.schoolId);
    let chain = this.prisma.orm.ScheduleSession.where((s) => s.id.in(ids))
      .where((s) => s.deletedAt.isNull())
      .where((s) =>
        s.classId.in(schoolClassIds.length ? schoolClassIds : ['__none__']),
      );
    if (!isAdminRole(actor.role)) {
      const owned = await classIdsOwnedByTeacher(
        this.prisma,
        actor.id,
        actor.schoolId,
      );
      chain = chain.where((s) =>
        s.classId.in(owned.length ? owned : ['__none__']),
      );
    }
    const count = await chain.updateAndCount({ deletedAt: new Date() });
    return { ok: true, count };
  }

  // -- Holidays --

  async listHolidays(query: HolidayQueryDto, actor: AuthUser) {
    // School-wide always visible; class holidays only for classes the viewer may see
    if (query.classId) {
      if (actor.role === Role.STUDENT || actor.role === Role.PARENT) {
        const studentId = await this.resolveStudentId(actor, query.childId);
        const enrollment = await this.prisma.orm.Enrollment.where({
          classId: query.classId,
          studentId: studentId!,
        }).first();
        if (!enrollment) throw new ForbiddenException('Not enrolled');
      } else if (actor.role === Role.TEACHER) {
        await this.assertCanEditClass(query.classId, actor);
      } else if (isAdminRole(actor.role)) {
        const cls = await this.prisma.orm.ClassRoom.where({
          id: query.classId,
          schoolId: actor.schoolId,
        })
          .where((c) => c.deletedAt.isNull())
          .select('id')
          .first();
        if (!cls) throw new ForbiddenException('Class not found');
      } else {
        throw new ForbiddenException();
      }
    }

    const from = utcDay(query.from);
    const to = utcDay(query.to);
    const classId = query.classId;

    return this.prisma.orm.ScheduleHoliday.where({
      schoolId: actor.schoolId,
    })
      .where((h) => h.deletedAt.isNull())
      .where((h) => h.date.gte(from))
      .where((h) => h.date.lte(to))
      .where((h) =>
        classId
          ? or(h.classId.isNull(), h.classId.eq(classId))
          : h.classId.isNull(),
      )
      .include('class', (c) => c.select('id', 'name'))
      .orderBy([(h) => h.date.asc(), (h) => h.createdAt.asc()])
      .all();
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
    let q = this.prisma.orm.ScheduleHoliday.where({
      schoolId,
      date,
    }).where((h) => h.deletedAt.isNull());
    q =
      classId === null
        ? q.where((h) => h.classId.isNull())
        : q.where({ classId });
    if (excludeId) {
      q = q.where((h) => h.id.neq(excludeId));
    }
    const dup = await q.first();
    if (dup) throw new ConflictException('A holiday already exists for this day');
  }

  async createHoliday(dto: CreateHolidayDto, actor: AuthUser) {
    const classId = dto.classId || null;
    await this.assertCanManageHolidayScope(classId, actor);
    const date = utcDay(dto.date);
    await this.assertNoDuplicateHoliday(actor.schoolId, date, classId);
    const created = await this.prisma.orm.ScheduleHoliday.create({
      id: newId(),
      schoolId: actor.schoolId,
      classId,
      date,
      name: dto.name.trim(),
    });
    return this.requireHoliday(created.id);
  }

  private async findHoliday(id: string, actor: AuthUser) {
    const existing = await this.prisma.orm.ScheduleHoliday.where({
      id,
      schoolId: actor.schoolId,
    })
      .where((h) => h.deletedAt.isNull())
      .first();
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
    await this.prisma.orm.ScheduleHoliday.where({ id }).update({
      classId,
      date,
      ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
    });
    return this.requireHoliday(id);
  }

  async removeHoliday(id: string, actor: AuthUser) {
    await this.findHoliday(id, actor);
    await this.prisma.orm.ScheduleHoliday.where({ id }).update({
      deletedAt: new Date(),
    });
    return { ok: true };
  }
}
