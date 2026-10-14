import { Injectable } from '@nestjs/common';
import { AssignmentType, AttendanceStatus, Role } from '../prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { asIntBool } from '../prisma/dates.js';
import { classIdsForSchool } from '../prisma/query-helpers.js';
import { AuthUser } from '../common/decorators.js';

function utcDay(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

function addUtcDays(d: Date, n: number): Date {
  const next = new Date(d);
  next.setUTCDate(next.getUTCDate() + n);
  return next;
}

@Injectable()
export class DashboardService {
  constructor(private prisma: PrismaService) {}

  async stats(user: AuthUser) {
    const now = new Date();
    const today = utcDay(now);
    const tomorrow = addUtcDays(today, 1);
    const dayAfter = addUtcDays(tomorrow, 1);

    const day = today.getUTCDay();
    const daysFromMonday = (day + 6) % 7;
    const weekStart = addUtcDays(today, -daysFromMonday);
    const weekEnd = addUtcDays(weekStart, 7);

    const schoolId = user.schoolId;
    const classIds = await classIdsForSchool(this.prisma, schoolId);
    const scoped = classIds.length ? classIds : ['__none__'];

    const [
      studentsAgg,
      classesAgg,
      attendanceTodayAgg,
      homeworkTomorrowAgg,
      testsThisWeekAgg,
      sessionsToday,
      schoolConversations,
      schoolAuthors,
    ] = await Promise.all([
      this.prisma.orm.User.where({ schoolId, role: Role.STUDENT })
        .where((u) => u.deletedAt.isNull())
        .aggregate((a) => ({ n: a.count() })),
      this.prisma.orm.ClassRoom.where({ schoolId })
        .where((c) => c.deletedAt.isNull())
        .aggregate((a) => ({ n: a.count() })),
      this.prisma.orm.AttendanceSession.where({ date: today })
        .where((s) => s.deletedAt.isNull())
        .where((s) => s.classId.in(scoped))
        .aggregate((a) => ({ n: a.count() })),
      this.prisma.orm.Assignment.where({ type: AssignmentType.HOMEWORK })
        .where((a) => a.deletedAt.isNull())
        .where((a) => a.dueAt.gte(tomorrow))
        .where((a) => a.dueAt.lt(dayAfter))
        .where((a) => a.classId.in(scoped))
        .aggregate((a) => ({ n: a.count() })),
      this.prisma.orm.Assignment.where({ type: AssignmentType.TEST })
        .where((a) => a.deletedAt.isNull())
        .where((a) => a.dueAt.gte(weekStart))
        .where((a) => a.dueAt.lt(weekEnd))
        .where((a) => a.classId.in(scoped))
        .aggregate((a) => ({ n: a.count() })),
      this.prisma.orm.AttendanceSession.where({ date: today })
        .where((s) => s.deletedAt.isNull())
        .where((s) => s.classId.in(scoped))
        .select('classId')
        .all(),
      this.prisma.orm.Conversation.where({ schoolId }).select('id').all(),
      this.prisma.orm.User.where({ schoolId })
        .where((u) => u.deletedAt.isNull())
        .select('id')
        .all(),
    ]);

    const classesWithAttendance = new Set(sessionsToday.map((s) => s.classId));
    const classesMissingAttendance = Math.max(
      0,
      classIds.filter((id) => !classesWithAttendance.has(id)).length,
    );

    const conversationIds = schoolConversations.map((c) => c.id);
    const authorIds = schoolAuthors.map((u) => u.id);
    const conversationScoped = conversationIds.length
      ? conversationIds
      : ['__none__'];
    const authorScoped = authorIds.length ? authorIds : ['__none__'];

    const [messagesTodayAgg, commentsTodayAgg] = await Promise.all([
      this.prisma.orm.Message.where((m) =>
        m.conversationId.in(conversationScoped),
      )
        .where((m) => m.createdAt.gte(today))
        .aggregate((a) => ({ n: a.count() })),
      this.prisma.orm.Comment.where((c) => c.authorId.in(authorScoped))
        .where((c) => c.createdAt.gte(today))
        .aggregate((a) => ({ n: a.count() })),
    ]);

    return {
      students: studentsAgg.n,
      classes: classesAgg.n,
      attendanceToday: attendanceTodayAgg.n,
      homeworkTomorrow: homeworkTomorrowAgg.n,
      testsThisWeek: testsThisWeekAgg.n,
      attention: {
        classesMissingAttendance,
        homeworkDueTomorrow: homeworkTomorrowAgg.n,
        testsThisWeek: testsThisWeekAgg.n,
        messagesToday: messagesTodayAgg.n,
        commentsToday: commentsTodayAgg.n,
      },
    };
  }

  async charts(user: AuthUser) {
    const schoolId = user.schoolId;
    const today = utcDay(new Date());
    const trendDays = 14;
    const trendStart = addUtcDays(today, -(trendDays - 1));
    const trendEnd = addUtcDays(today, 1);

    // Monday-based week for "due this week"
    const dow = today.getUTCDay();
    const mondayOffset = (dow + 6) % 7;
    const weekMonday = addUtcDays(today, -mondayOffset);
    const weekSundayEnd = addUtcDays(weekMonday, 7);

    const classIds = await classIdsForSchool(this.prisma, schoolId);
    const scoped = classIds.length ? classIds : ['__none__'];

    // Resolve homework assignment IDs for completion aggregates
    const homeworkAssignments = await this.prisma.orm.Assignment.where({
      type: AssignmentType.HOMEWORK,
    })
      .where((a) => a.deletedAt.isNull())
      .where((a) => a.classId.in(scoped))
      .select('id')
      .all();
    const homeworkIds = homeworkAssignments.map((a) => a.id);
    const homeworkScoped = homeworkIds.length ? homeworkIds : ['__none__'];

    const [
      usersByRoleRaw,
      assignmentsByTypeRaw,
      attendanceSessions,
      gradeBucket0,
      gradeBucket60,
      gradeBucket70,
      gradeBucket80,
      gradeBucket90,
      homeworkDoneAgg,
      homeworkPendingAgg,
      assignmentsDueThisWeekRaw,
    ] = await Promise.all([
      this.prisma.orm.User.where({ schoolId })
        .where((u) => u.deletedAt.isNull())
        .groupBy('role')
        .aggregate((a) => ({ count: a.count() })),
      this.prisma.orm.Assignment.where((a) => a.deletedAt.isNull())
        .where((a) => a.classId.in(scoped))
        .groupBy('type')
        .aggregate((a) => ({ count: a.count() })),
      this.prisma.orm.AttendanceSession.where((s) => s.deletedAt.isNull())
        .where((s) => s.date.gte(trendStart))
        .where((s) => s.date.lt(trendEnd))
        .where((s) => s.classId.in(scoped))
        .select('id', 'date')
        .all(),
      // Bucket counts - never load every GradeEntry row into memory
      this.prisma.orm.GradeEntry.where((g) => g.deletedAt.isNull())
        .where((g) => g.classId.in(scoped))
        .where((g) => g.score.isNotNull())
        .where((g) => g.score.lt(60))
        .aggregate((a) => ({ n: a.count() })),
      this.prisma.orm.GradeEntry.where((g) => g.deletedAt.isNull())
        .where((g) => g.classId.in(scoped))
        .where((g) => g.score.gte(60))
        .where((g) => g.score.lt(70))
        .aggregate((a) => ({ n: a.count() })),
      this.prisma.orm.GradeEntry.where((g) => g.deletedAt.isNull())
        .where((g) => g.classId.in(scoped))
        .where((g) => g.score.gte(70))
        .where((g) => g.score.lt(80))
        .aggregate((a) => ({ n: a.count() })),
      this.prisma.orm.GradeEntry.where((g) => g.deletedAt.isNull())
        .where((g) => g.classId.in(scoped))
        .where((g) => g.score.gte(80))
        .where((g) => g.score.lt(90))
        .aggregate((a) => ({ n: a.count() })),
      this.prisma.orm.GradeEntry.where((g) => g.deletedAt.isNull())
        .where((g) => g.classId.in(scoped))
        .where((g) => g.score.gte(90))
        .aggregate((a) => ({ n: a.count() })),
      this.prisma.orm.AssignmentCompletion.where({ done: asIntBool(true) })
        .where((c) => c.assignmentId.in(homeworkScoped))
        .aggregate((a) => ({ n: a.count() })),
      this.prisma.orm.AssignmentCompletion.where({ done: asIntBool(false) })
        .where((c) => c.assignmentId.in(homeworkScoped))
        .aggregate((a) => ({ n: a.count() })),
      this.prisma.orm.Assignment.where((a) => a.deletedAt.isNull())
        .where((a) => a.dueAt.gte(weekMonday))
        .where((a) => a.dueAt.lt(weekSundayEnd))
        .where((a) => a.classId.in(scoped))
        .groupBy('type')
        .aggregate((a) => ({ count: a.count() })),
    ]);

    // Counts per session×status - avoids loading every AttendanceRecord row
    const sessionIds = attendanceSessions.map((s) => s.id);
    const attendanceStatusGroups =
      sessionIds.length === 0
        ? []
        : await this.prisma.orm.AttendanceRecord.where((r) =>
            r.sessionId.in(sessionIds),
          )
            .groupBy('sessionId', 'status')
            .aggregate((a) => ({ count: a.count() }));

    const roleOrder: Role[] = [
      Role.ADMIN,
      Role.TEACHER,
      Role.PARENT,
      Role.STUDENT,
    ];
    const roleCount = Object.fromEntries(
      usersByRoleRaw.map((r) => [r.role, r.count]),
    ) as Partial<Record<Role, number>>;
    const usersByRole = roleOrder.map((role) => ({
      role,
      count: roleCount[role] ?? 0,
    }));

    const typeOrder: AssignmentType[] = [
      AssignmentType.HOMEWORK,
      AssignmentType.TEST,
    ];
    const typeCount = Object.fromEntries(
      assignmentsByTypeRaw.map((r) => [r.type, r.count]),
    ) as Partial<Record<AssignmentType, number>>;
    const assignmentsByType = typeOrder.map((type) => ({
      type,
      count: typeCount[type] ?? 0,
    }));

    const dueWeekCount = Object.fromEntries(
      assignmentsDueThisWeekRaw.map((r) => [r.type, r.count]),
    ) as Partial<Record<AssignmentType, number>>;
    const assignmentsDueThisWeek = typeOrder.map((type) => ({
      type,
      count: dueWeekCount[type] ?? 0,
    }));

    // Attendance trend: sessions + present/absent counts per day
    const sessionDateById = new Map(
      attendanceSessions.map((s) => [s.id, utcDay(s.date)]),
    );
    const sessionByDay = new Map<string, number>();
    for (const s of attendanceSessions) {
      const key = utcDay(s.date).toISOString().slice(0, 10);
      sessionByDay.set(key, (sessionByDay.get(key) ?? 0) + 1);
    }
    const statusByDay = new Map<
      string,
      { present: number; absent: number; late: number; excused: number }
    >();
    for (const g of attendanceStatusGroups) {
      const sessionDate = sessionDateById.get(g.sessionId);
      if (!sessionDate) continue;
      const key = sessionDate.toISOString().slice(0, 10);
      const bucket = statusByDay.get(key) ?? {
        present: 0,
        absent: 0,
        late: 0,
        excused: 0,
      };
      const n = g.count;
      if (g.status === AttendanceStatus.PRESENT) bucket.present += n;
      else if (g.status === AttendanceStatus.ABSENT) bucket.absent += n;
      else if (g.status === AttendanceStatus.LATE) bucket.late += n;
      else if (g.status === AttendanceStatus.EXCUSED) bucket.excused += n;
      statusByDay.set(key, bucket);
    }

    const attendanceTrend = Array.from({ length: trendDays }, (_, i) => {
      const d = addUtcDays(trendStart, i);
      const key = d.toISOString().slice(0, 10);
      const statuses = statusByDay.get(key) ?? {
        present: 0,
        absent: 0,
        late: 0,
        excused: 0,
      };
      return {
        date: key,
        sessions: sessionByDay.get(key) ?? 0,
        ...statuses,
      };
    });

    const gradesDistribution = [
      { range: '0-59', count: gradeBucket0.n },
      { range: '60-69', count: gradeBucket60.n },
      { range: '70-79', count: gradeBucket70.n },
      { range: '80-89', count: gradeBucket80.n },
      { range: '90-100', count: gradeBucket90.n },
    ];

    const homeworkDone = homeworkDoneAgg.n;
    const homeworkPending = homeworkPendingAgg.n;
    const homeworkCompletion = {
      done: homeworkDone,
      pending: homeworkPending,
      total: homeworkDone + homeworkPending,
    };

    return {
      usersByRole,
      assignmentsByType,
      assignmentsDueThisWeek,
      attendanceTrend,
      gradesDistribution,
      homeworkCompletion,
    };
  }
}
