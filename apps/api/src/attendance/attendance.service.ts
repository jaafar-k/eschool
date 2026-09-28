import { ForbiddenException, Injectable } from '@nestjs/common';
import { Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from '../common/decorators';
import { teacherOwnsClassOrCourse } from '../common/teacher-access';
import { AttendanceQueryDto, CreateAttendanceSessionDto } from './dto';

@Injectable()
export class AttendanceService {
  constructor(private prisma: PrismaService) {}

  private startOfDay(d: Date) {
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  }

  async upsertSession(dto: CreateAttendanceSessionDto, actor: AuthUser) {
    // Class-wide: homeroom teacher preferred; course teachers also allowed when assigned to class.
    const cls = await this.prisma.classRoom.findFirst({
      where: {
        id: dto.classId,
        schoolId: actor.schoolId,
        ...(actor.role === Role.TEACHER
          ? teacherOwnsClassOrCourse(actor.id)
          : {}),
      },
    });
    if (!cls) throw new ForbiddenException('Class not found');
    const date = this.startOfDay(new Date(dto.date));
    const session = await this.prisma.attendanceSession.upsert({
      where: { classId_date: { classId: dto.classId, date } },
      create: { classId: dto.classId, date },
      update: {},
    });
    await this.prisma.attendanceRecord.deleteMany({
      where: { sessionId: session.id },
    });
    await this.prisma.attendanceRecord.createMany({
      data: dto.records.map((r) => ({
        sessionId: session.id,
        studentId: r.studentId,
        status: r.status,
      })),
    });
    return this.prisma.attendanceSession.findUnique({
      where: { id: session.id },
      include: {
        records: {
          include: {
            student: {
              select: { id: true, firstName: true, lastName: true },
            },
          },
        },
      },
    });
  }

  async query(query: AttendanceQueryDto, actor: AuthUser) {
    let studentId: string | undefined;
    if (actor.role === Role.STUDENT) studentId = actor.id;
    if (actor.role === Role.PARENT) {
      if (!query.childId) throw new ForbiddenException('childId required');
      const link = await this.prisma.parentLink.findUnique({
        where: {
          parentId_childId: { parentId: actor.id, childId: query.childId },
        },
      });
      if (!link) throw new ForbiddenException('Not your child');
      studentId = query.childId;
    }

    const date = query.date ? this.startOfDay(new Date(query.date)) : undefined;

    if (studentId) {
      return this.prisma.attendanceRecord.findMany({
        where: {
          studentId,
          ...(date ? { session: { date } } : {}),
          ...(query.classId ? { session: { classId: query.classId, ...(date ? { date } : {}) } } : {}),
        },
        include: {
          session: { include: { class: true } },
        },
        orderBy: { session: { date: 'desc' } },
        take: 50,
      });
    }

    return this.prisma.attendanceSession.findMany({
      where: {
        ...(query.classId ? { classId: query.classId } : {}),
        ...(date ? { date } : {}),
        class: {
          schoolId: actor.schoolId,
          ...(actor.role === Role.TEACHER
            ? teacherOwnsClassOrCourse(actor.id)
            : {}),
        },
      },
      include: {
        class: true,
        records: {
          include: {
            student: {
              select: { id: true, firstName: true, lastName: true },
            },
          },
        },
      },
      orderBy: { date: 'desc' },
      take: 30,
    });
  }
}
