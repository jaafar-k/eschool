import { Injectable } from '@nestjs/common';
import { AssignmentType, AttendanceStatus, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from '../common/decorators';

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
    const [
      students,
      classes,
      attendanceToday,
      homeworkTomorrow,
      testsThisWeek,
    ] = await Promise.all([
      this.prisma.user.count({
        where: { schoolId, role: Role.STUDENT, deletedAt: null },
      }),
      this.prisma.classRoom.count({
        where: { schoolId, deletedAt: null },
      }),
      this.prisma.attendanceSession.count({
        where: { date: today, deletedAt: null, class: { schoolId } },
      }),
      this.prisma.assignment.count({
        where: {
          type: AssignmentType.HOMEWORK,
          deletedAt: null,
          dueAt: { gte: tomorrow, lt: dayAfter },
          class: { schoolId },
        },
      }),
      this.prisma.assignment.count({
        where: {
          type: AssignmentType.TEST,
          deletedAt: null,
          dueAt: { gte: weekStart, lt: weekEnd },
          class: { schoolId },
        },
      }),
    ]);

    return {
      students,
      classes,
      attendanceToday,
      homeworkTomorrow,
      testsThisWeek,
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

    const [
      usersByRoleRaw,
      assignmentsByTypeRaw,
      attendanceSessions,
      attendanceRecords,
      gradeScores,
      homeworkCompletions,
      assignmentsDueThisWeekRaw,
    ] = await Promise.all([
      this.prisma.user.groupBy({
        by: ['role'],
        where: { schoolId, deletedAt: null },
        _count: { _all: true },
      }),
      this.prisma.assignment.groupBy({
        by: ['type'],
        where: { deletedAt: null, class: { schoolId } },
        _count: { _all: true },
      }),
      this.prisma.attendanceSession.findMany({
        where: {
          deletedAt: null,
          date: { gte: trendStart, lt: trendEnd },
          class: { schoolId },
        },
        select: { id: true, date: true },
      }),
      this.prisma.attendanceRecord.findMany({
        where: {
          session: {
            deletedAt: null,
            date: { gte: trendStart, lt: trendEnd },
            class: { schoolId },
          },
        },
        select: {
          status: true,
          session: { select: { date: true } },
        },
      }),
      this.prisma.gradeEntry.findMany({
        where: { deletedAt: null, class: { schoolId } },
        select: { score: true },
      }),
      this.prisma.assignmentCompletion.findMany({
        where: {
          assignment: {
            deletedAt: null,
            type: AssignmentType.HOMEWORK,
            class: { schoolId },
          },
        },
        select: { done: true },
      }),
      this.prisma.assignment.groupBy({
        by: ['type'],
        where: {
          deletedAt: null,
          dueAt: { gte: weekMonday, lt: weekSundayEnd },
          class: { schoolId },
        },
        _count: { _all: true },
      }),
    ]);

    const roleOrder: Role[] = [
      Role.ADMIN,
      Role.TEACHER,
      Role.PARENT,
      Role.STUDENT,
    ];
    const roleCount = Object.fromEntries(
      usersByRoleRaw.map((r) => [r.role, r._count._all]),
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
      assignmentsByTypeRaw.map((r) => [r.type, r._count._all]),
    ) as Partial<Record<AssignmentType, number>>;
    const assignmentsByType = typeOrder.map((type) => ({
      type,
      count: typeCount[type] ?? 0,
    }));

    const dueWeekCount = Object.fromEntries(
      assignmentsDueThisWeekRaw.map((r) => [r.type, r._count._all]),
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
      const key = utcDay(r.session.date).toISOString().slice(0, 10);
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

    // Grade score buckets (assumes 0–100 scale)
    const buckets = [
      { range: '0-59', min: 0, max: 59.999, count: 0 },
      { range: '60-69', min: 60, max: 69.999, count: 0 },
      { range: '70-79', min: 70, max: 79.999, count: 0 },
      { range: '80-89', min: 80, max: 89.999, count: 0 },
      { range: '90-100', min: 90, max: 100, count: 0 },
    ];
    for (const g of gradeScores) {
      if (g.score == null) continue;
      const score = g.score;
      const bucket = buckets.find((b) => score >= b.min && score <= b.max);
      if (bucket) bucket.count += 1;
      else if (score > 100) buckets[buckets.length - 1].count += 1;
      else buckets[0].count += 1;
    }
    const gradesDistribution = buckets.map(({ range, count }) => ({
      range,
      count,
    }));

    const done = homeworkCompletions.filter((c) => c.done).length;
    const pending = homeworkCompletions.length - done;
    const homeworkCompletion = {
      done,
      pending,
      total: homeworkCompletions.length,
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
