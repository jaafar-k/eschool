import { ForbiddenException, Injectable } from '@nestjs/common';
import { Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from '../common/decorators';
import { teacherOwnsClassOrCourse } from '../common/teacher-access';
import { AnnouncementQueryDto, CreateAnnouncementDto } from './dto';

@Injectable()
export class AnnouncementsService {
  constructor(private prisma: PrismaService) {}

  private async classIdsForViewer(actor: AuthUser, childId?: string) {
    if (actor.role === Role.ADMIN) {
      const classes = await this.prisma.classRoom.findMany({
        where: { schoolId: actor.schoolId },
        select: { id: true },
      });
      return classes.map((c) => c.id);
    }
    if (actor.role === Role.TEACHER) {
      const classes = await this.prisma.classRoom.findMany({
        where: {
          schoolId: actor.schoolId,
          ...teacherOwnsClassOrCourse(actor.id),
        },
        select: { id: true },
      });
      return classes.map((c) => c.id);
    }
    let studentId = actor.id;
    if (actor.role === Role.PARENT) {
      if (!childId) throw new ForbiddenException('childId required');
      const link = await this.prisma.parentLink.findUnique({
        where: {
          parentId_childId: { parentId: actor.id, childId },
        },
      });
      if (!link) throw new ForbiddenException('Not your child');
      studentId = childId;
    }
    const enrollments = await this.prisma.enrollment.findMany({
      where: { studentId },
      select: { classId: true },
    });
    return enrollments.map((e) => e.classId);
  }

  async create(dto: CreateAnnouncementDto, actor: AuthUser) {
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
    return this.prisma.announcement.create({
      data: {
        classId: dto.classId,
        authorId: actor.id,
        title: dto.title,
        body: dto.body,
      },
      include: {
        author: { select: { id: true, firstName: true, lastName: true } },
        class: true,
      },
    });
  }

  async list(query: AnnouncementQueryDto, actor: AuthUser) {
    const classIds = await this.classIdsForViewer(actor, query.childId);
    return this.prisma.announcement.findMany({
      where: {
        classId: query.classId
          ? query.classId
          : { in: classIds.length ? classIds : ['__none__'] },
      },
      include: {
        author: { select: { id: true, firstName: true, lastName: true } },
        class: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }
}
