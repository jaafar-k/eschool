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
    ]);

    return {
      students: studentsAgg.n,
      classes: classesAgg.n,
      attendanceToday: attendanceTodayAgg.n,
      homeworkTomorrow: homeworkTomorrowAgg.n,
      testsThisWeek: testsThisWeekAgg.n,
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
      // Bucket counts — never load every GradeEntry row into memory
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

    // Attendance records via session IDs (to-one session fields are Orderable-only)
    const sessionIds = attendanceSessions.map((s) => s.id);
    const attendanceRecords =
      sessionIds.length === 0
        ? []
        : await this.prisma.orm.AttendanceRecord.where((r) =>
            r.sessionId.in(sessionIds),
          )
            .include('session', (s) => s.select('date'))
            .select('status', 'sessionId')
            .all();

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
    const sessionByDay = new Map<string, number>();
    for (const s of attendanceSessions) {
      const key = utcDay(s.date).toISOString().slice(0, 10);
      sessionByDay.set(key, (sessionByDay.get(key) ?? 0) + 1);
    }
    const statusByDay = new Map<
      string,
      { present: number; absent: number; late: number; excused: number }
    >();
    for (const r of attendanceRecords) {
      const sessionDate = r.session?.date;
      if (!sessionDate) continue;
      const key = utcDay(sessionDate).toISOString().slice(0, 10);
      const bucket = statusByDay.get(key) ?? {
        present: 0,
        absent: 0,
        late: 0,
        excused: 0,
      };
      if (r.status === AttendanceStatus.PRESENT) bucket.present += 1;
      else if (r.status === AttendanceStatus.ABSENT) bucket.absent += 1;
      else if (r.status === AttendanceStatus.LATE) bucket.late += 1;
      else if (r.status === AttendanceStatus.EXCUSED) bucket.excused += 1;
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
