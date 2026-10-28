import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, or } from '@prisma/orm-sqlite/orm-client';
import { Role } from '../prisma/enums.js';
import { isAdminRole } from '../common/roles.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { newId } from '../prisma/ids.js';
import {
  classIdsForSchool,
  classIdsForStudent,
  classIdsOwnedByTeacher,
} from '../prisma/query-helpers.js';
import { AuthUser } from '../common/decorators.js';
import { AttendanceQueryDto, CreateAttendanceSessionDto } from './dto.js';

@Injectable()
export class AttendanceService {
  constructor(private prisma: PrismaService) {}

  private startOfDay(d: Date) {
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  }

  private async teacherOwnedClassIds(actor: AuthUser) {
    return classIdsOwnedByTeacher(this.prisma, actor.id, actor.schoolId);
  }

  private async assertClassAccess(classId: string, actor: AuthUser) {
    let q = this.prisma.orm.ClassRoom.where({
      id: classId,
      schoolId: actor.schoolId,
    }).where((c) => c.deletedAt.isNull());
    if (actor.role === Role.TEACHER) {
      q = q.where((c) =>
        or(
          c.teacherId.eq(actor.id),
          c.courses.some((course) =>
            and(course.teacherId.eq(actor.id), course.deletedAt.isNull()),
          ),
        ),
      );
    }
    const cls = await q.first();
    if (!cls) throw new ForbiddenException('Class not found');
    return cls;
  }

  private sessionWithRecords(id: string) {
    return this.prisma.orm.AttendanceSession.where({ id })
      .include('records', (r) =>
        r.include('student', (s) => s.select('id', 'firstName', 'lastName')),
      )
      .first();
  }

  async upsertSession(dto: CreateAttendanceSessionDto, actor: AuthUser) {
    await this.assertClassAccess(dto.classId, actor);
    const date = this.startOfDay(new Date(dto.date));

    // Reject studentIds that are not enrolled in this class
    const studentIds = [...new Set(dto.records.map((r) => r.studentId))];
    if (studentIds.length) {
      const enrolled = await this.prisma.orm.Enrollment.where({
        classId: dto.classId,
      })
        .where((e) => e.studentId.in(studentIds))
        .select('studentId')
        .all();
      const enrolledSet = new Set(enrolled.map((e) => e.studentId));
      const missing = studentIds.filter((id) => !enrolledSet.has(id));
      if (missing.length) {
        throw new BadRequestException(
          `Students not enrolled in this class: ${missing.slice(0, 5).join(', ')}${
            missing.length > 5 ? ` (+${missing.length - 5} more)` : ''
          }`,
        );
      }
    }

    // Soft-reopen / create session + replace records atomically
    const sessionId = await this.prisma.transaction(async (tx) => {
      let session = await tx.orm.AttendanceSession.where({
        classId: dto.classId,
        date,
      }).first();
      if (session) {
        await tx.orm.AttendanceSession.where({ id: session.id }).update({
          deletedAt: null,
        });
      } else {
        session = await tx.orm.AttendanceSession.create({
          id: newId(),
          classId: dto.classId,
          date,
          createdAt: new Date(),
        });
      }

      await tx.orm.AttendanceRecord.where({ sessionId: session.id }).delete();
      if (dto.records.length) {
        await tx.orm.AttendanceRecord.createAll(
          dto.records.map((r) => ({
            id: newId(),
            sessionId: session!.id,
            studentId: r.studentId,
            status: r.status,
          })),
        );
      }
      return session.id;
    });

    return this.sessionWithRecords(sessionId);
  }

  async query(query: AttendanceQueryDto, actor: AuthUser) {
    const limit = Math.min(Math.max(query.limit ?? 50, 1), 100);
    const offset = Math.max(query.offset ?? 0, 0);
    const emptyRecords = {
      records: [] as never[],
      total: 0,
      hasMore: false,
      limit,
      offset,
    };
    const emptySessions = {
      sessions: [] as never[],
      total: 0,
      hasMore: false,
      limit,
      offset,
    };

    let studentId: string | undefined;
    if (actor.role === Role.STUDENT) studentId = actor.id;
    if (actor.role === Role.PARENT) {
      if (!query.childId) throw new ForbiddenException('childId required');
      const link = await this.prisma.orm.ParentLink.where({
        parentId: actor.id,
        childId: query.childId,
      }).first();
      if (!link) throw new ForbiddenException('Not your child');
      studentId = query.childId;
    }

    const date = query.date ? this.startOfDay(new Date(query.date)) : undefined;

    if (studentId) {
      // Scope to enrolled + active school classes before date/order/limit
      const enrolledIds = await classIdsForStudent(this.prisma, studentId);
      const schoolClassIds = await classIdsForSchool(this.prisma, actor.schoolId);
      const schoolSet = new Set(schoolClassIds);
      let allowedClassIds = enrolledIds.filter((id) => schoolSet.has(id));
      if (query.classId) {
        if (!allowedClassIds.includes(query.classId)) return emptyRecords;
        allowedClassIds = [query.classId];
      }
      if (allowedClassIds.length === 0) return emptyRecords;

      const needle = query.q?.trim();
      if (needle) {
        const like = `%${needle}%`;
        const matching = await this.prisma.orm.ClassRoom.where((c) =>
          c.id.in(allowedClassIds),
        )
          .where((c) => c.name.like(like))
          .select('id')
          .all();
        allowedClassIds = matching.map((c) => c.id);
        if (allowedClassIds.length === 0) return emptyRecords;
      }

      // Resolve session IDs first - to-one session fields are Orderable-only
      let sessionsQ = this.prisma.orm.AttendanceSession.where((s) =>
        s.deletedAt.isNull(),
      ).where((s) => s.classId.in(allowedClassIds));
      if (date) sessionsQ = sessionsQ.where({ date });
      const [countRow, sessions] = await Promise.all([
        sessionsQ.aggregate((a) => ({ n: a.count() })),
        sessionsQ
          .select('id', 'date')
          .orderBy((s) => s.date.desc())
          .limit(limit)
          .offset(offset)
          .all(),
      ]);
      const total = countRow.n;
      const sessionIds = sessions.map((s) => s.id);
      if (sessionIds.length === 0) {
        return { records: [], total, hasMore: false, limit, offset };
      }
      const rows = await this.prisma.orm.AttendanceRecord.where({ studentId })
        .where((r) => r.sessionId.in(sessionIds))
        .include('session', (s) => s.include('class'))
        .all();
      const order = new Map(sessionIds.map((id, i) => [id, i]));
      const records = rows.sort(
        (a, b) => (order.get(a.sessionId) ?? 0) - (order.get(b.sessionId) ?? 0),
      );
      return {
        records,
        total,
        hasMore: offset + records.length < total,
        limit,
        offset,
      };
    }

    let activeClassIds = await classIdsForSchool(this.prisma, actor.schoolId);
    if (activeClassIds.length === 0) return emptySessions;

    const needle = query.q?.trim();
    if (needle) {
      const like = `%${needle}%`;
      const matching = await this.prisma.orm.ClassRoom.where((c) =>
        c.id.in(activeClassIds),
      )
        .where((c) => c.name.like(like))
        .select('id')
        .all();
      activeClassIds = matching.map((c) => c.id);
      if (activeClassIds.length === 0) return emptySessions;
    }

    let q = this.prisma.orm.AttendanceSession.where((s) =>
      s.deletedAt.isNull(),
    ).where((s) => s.classId.in(activeClassIds));

    if (query.classId) q = q.where({ classId: query.classId });
    if (date) q = q.where({ date });

    if (actor.role === Role.TEACHER) {
      const owned = await this.teacherOwnedClassIds(actor);
      q = q.where((s) => s.classId.in(owned.length ? owned : ['__none__']));
    }

    const listQ = q
      .include('class')
      .include('records', (r) =>
        r.include('student', (s) => s.select('id', 'firstName', 'lastName')),
      )
      .orderBy((s) => s.date.desc());
    const [countRow, sessions] = await Promise.all([
      q.aggregate((a) => ({ n: a.count() })),
      listQ.limit(limit).offset(offset).all(),
    ]);
    const total = countRow.n;
    return {
      sessions,
      total,
      hasMore: offset + sessions.length < total,
      limit,
      offset,
    };
  }

  async remove(id: string, actor: AuthUser) {
    const session = await this.prisma.orm.AttendanceSession.where({ id })
      .where((s) => s.deletedAt.isNull())
      .include('class')
      .first();
    if (
      !session ||
      !session.class ||
      session.class.schoolId !== actor.schoolId ||
      session.class.deletedAt
    ) {
      throw new NotFoundException('Attendance session not found');
    }
    if (actor.role === Role.TEACHER) {
      const owned = await this.teacherOwnedClassIds(actor);
      if (!owned.includes(session.classId)) {
        throw new NotFoundException('Attendance session not found');
      }
    }
    if (!isAdminRole(actor.role) && actor.role !== Role.TEACHER) {
      throw new ForbiddenException();
    }
    await this.prisma.orm.AttendanceSession.where({ id }).update({
      deletedAt: new Date(),
    });
    return { ok: true };
  }

  async bulkRemove(ids: string[], actor: AuthUser) {
    if (!isAdminRole(actor.role) && actor.role !== Role.TEACHER) {
      throw new ForbiddenException();
    }
    let q = this.prisma.orm.AttendanceSession.where((s) => s.id.in(ids)).where(
      (s) => s.deletedAt.isNull(),
    );
    if (isAdminRole(actor.role)) {
      const schoolClassIds = await classIdsForSchool(
        this.prisma,
        actor.schoolId,
      );
      q = q.where((s) =>
        s.classId.in(schoolClassIds.length ? schoolClassIds : ['__none__']),
      );
    } else {
      const owned = await this.teacherOwnedClassIds(actor);
      q = q.where((s) => s.classId.in(owned.length ? owned : ['__none__']));
    }
    const count = await q.updateAndCount({ deletedAt: new Date() });
    return { ok: true, count };
  }
}
