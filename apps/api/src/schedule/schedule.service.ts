import { ForbiddenException, Injectable } from '@nestjs/common';
import { Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from '../common/decorators';
import { CreateSessionDto, ScheduleQueryDto } from './dto';
import { teacherOwnsClassOrCourse } from '../common/teacher-access';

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

  async list(query: ScheduleQueryDto, actor: AuthUser) {
    const { start, end } = this.bounds(query);

    let classFilter: Record<string, unknown> = {
      class: { schoolId: actor.schoolId },
    };

    if (actor.role === Role.STUDENT || actor.role === Role.PARENT) {
      const studentId = await this.resolveStudentId(actor, query.childId);
      const enrollments = await this.prisma.enrollment.findMany({
        where: { studentId: studentId! },
        select: { classId: true },
      });
      const classIds = enrollments.map((e) => e.classId);
      classFilter = {
        classId: { in: classIds.length ? classIds : ['__none__'] },
      };
    } else if (actor.role === Role.TEACHER) {
      classFilter = {
        class: {
          schoolId: actor.schoolId,
          ...teacherOwnsClassOrCourse(actor.id),
        },
      };
    }

    if (query.classId) {
      classFilter = { classId: query.classId };
    }

    const myCoursesOnly =
      actor.role === Role.TEACHER &&
      (query.myCourses === 'true' || query.myCourses === '1');

    const sessions = await this.prisma.scheduleSession.findMany({
      where: {
        ...classFilter,
        startsAt: { gte: start, lt: end },
        ...(myCoursesOnly
          ? {
              OR: [
                { course: { teacherId: actor.id } },
                {
                  AND: [
                    { courseId: null },
                    {
                      class: {
                        OR: [
                          { teacherId: actor.id },
                          { courses: { some: { teacherId: actor.id } } },
                        ],
                      },
                    },
                  ],
                },
              ],
            }
          : {}),
      },
      include: {
        class: { select: { id: true, name: true } },
        course: { select: { id: true, name: true } },
      },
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

  async create(dto: CreateSessionDto, actor: AuthUser) {
    const cls = await this.prisma.classRoom.findFirst({
      where: { id: dto.classId, schoolId: actor.schoolId },
    });
    if (!cls) throw new ForbiddenException('Class not found');
    return this.prisma.scheduleSession.create({
      data: {
        classId: dto.classId,
        courseId: dto.courseId,
        title: dto.title,
        subject: dto.subject,
        room: dto.room || '',
        startsAt: new Date(dto.startsAt),
        endsAt: new Date(dto.endsAt),
      },
    });
  }
}
