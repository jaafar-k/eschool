import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { isAdminRole } from '../common/roles';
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
    const date = this.startOfDay(new Date(dto.date));

    // Reopen soft-deleted session for the same class/date if present
    let session = await this.prisma.attendanceSession.findUnique({
      where: { classId_date: { classId: dto.classId, date } },
    });
    if (session) {
      session = await this.prisma.attendanceSession.update({
        where: { id: session.id },
        data: { deletedAt: null },
      });
    } else {
      session = await this.prisma.attendanceSession.create({
        data: { classId: dto.classId, date },
      });
    }

    await this.prisma.attendanceRecord.deleteMany({
      where: { sessionId: session.id },
    });
    await this.prisma.attendanceRecord.createMany({
      data: dto.records.map((r) => ({
        sessionId: session!.id,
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
          session: {
            deletedAt: null,
            ...(date ? { date } : {}),
            ...(query.classId ? { classId: query.classId } : {}),
          },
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
        deletedAt: null,
        ...(query.classId ? { classId: query.classId } : {}),
        ...(date ? { date } : {}),
        class: {
          schoolId: actor.schoolId,
          deletedAt: null,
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

  async remove(id: string, actor: AuthUser) {
    const session = await this.prisma.attendanceSession.findFirst({
      where: {
        id,
        deletedAt: null,
        class: {
          schoolId: actor.schoolId,
          deletedAt: null,
          ...(actor.role === Role.TEACHER
            ? teacherOwnsClassOrCourse(actor.id)
            : {}),
        },
      },
    });
    if (!session) throw new NotFoundException('Attendance session not found');
    if (!isAdminRole(actor.role) && actor.role !== Role.TEACHER) {
      throw new ForbiddenException();
    }
    await this.prisma.attendanceSession.update({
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
    const result = await this.prisma.attendanceSession.updateMany({
      where,
      data: { deletedAt: new Date() },
    });
    return { ok: true, count: result.count };
  }
}
