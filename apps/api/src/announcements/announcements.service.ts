import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { isAdminRole } from '../common/roles';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from '../common/decorators';
import { teacherOwnsClassOrCourse } from '../common/teacher-access';
import {
  AnnouncementQueryDto,
  CreateAnnouncementDto,
  UpdateAnnouncementDto,
} from './dto';

@Injectable()
export class AnnouncementsService {
  constructor(private prisma: PrismaService) {}

  private async classIdsForViewer(actor: AuthUser, childId?: string) {
    if (isAdminRole(actor.role)) {
      const classes = await this.prisma.classRoom.findMany({
        where: { schoolId: actor.schoolId, deletedAt: null },
        select: { id: true },
      });
      return classes.map((c) => c.id);
    }
    if (actor.role === Role.TEACHER) {
      const classes = await this.prisma.classRoom.findMany({
        where: {
          schoolId: actor.schoolId,
          deletedAt: null,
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
      where: { studentId, class: { deletedAt: null } },
      select: { classId: true },
    });
    return enrollments.map((e) => e.classId);
  }

  async create(dto: CreateAnnouncementDto, actor: AuthUser) {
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
    // Intersect query.classId with the viewer's allowed set (never replace it)
    let scopedClassIds = classIds;
    if (query.classId) {
      if (!classIds.includes(query.classId)) {
        throw new ForbiddenException('Not allowed for this class');
      }
      scopedClassIds = [query.classId];
    }
    return this.prisma.announcement.findMany({
      where: {
        deletedAt: null,
        classId: { in: scopedClassIds.length ? scopedClassIds : ['__none__'] },
      },
      include: {
        author: { select: { id: true, firstName: true, lastName: true } },
        class: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  async getOne(id: string, actor: AuthUser, childId?: string) {
    const row = await this.prisma.announcement.findFirst({
      where: {
        id,
        deletedAt: null,
        class: { schoolId: actor.schoolId, deletedAt: null },
      },
      include: {
        author: { select: { id: true, firstName: true, lastName: true } },
        class: true,
      },
    });
    if (!row) throw new NotFoundException('Announcement not found');
    const classIds = await this.classIdsForViewer(actor, childId);
    if (!classIds.includes(row.classId) && !isAdminRole(actor.role)) {
      throw new ForbiddenException();
    }
    return row;
  }

  private async assertCanManage(id: string, actor: AuthUser) {
    const row = await this.prisma.announcement.findFirst({
      where: {
        id,
        deletedAt: null,
        class: { schoolId: actor.schoolId, deletedAt: null },
      },
    });
    if (!row) throw new NotFoundException('Announcement not found');
    if (isAdminRole(actor.role)) return row;
    if (actor.role === Role.TEACHER) {
      const cls = await this.prisma.classRoom.findFirst({
        where: {
          id: row.classId,
          schoolId: actor.schoolId,
          deletedAt: null,
          ...teacherOwnsClassOrCourse(actor.id),
        },
      });
      if (!cls) throw new ForbiddenException('Not your class');
      return row;
    }
    throw new ForbiddenException();
  }

  async update(id: string, dto: UpdateAnnouncementDto, actor: AuthUser) {
    const row = await this.assertCanManage(id, actor);
    if (dto.classId && dto.classId !== row.classId) {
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
    }
    return this.prisma.announcement.update({
      where: { id },
      data: {
        ...(dto.classId !== undefined ? { classId: dto.classId } : {}),
        ...(dto.title !== undefined ? { title: dto.title } : {}),
        ...(dto.body !== undefined ? { body: dto.body } : {}),
      },
      include: {
        author: { select: { id: true, firstName: true, lastName: true } },
        class: true,
      },
    });
  }

  async remove(id: string, actor: AuthUser) {
    await this.assertCanManage(id, actor);
    await this.prisma.announcement.update({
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
    const result = await this.prisma.announcement.updateMany({
      where,
      data: { deletedAt: new Date() },
    });
    return { ok: true, count: result.count };
  }
}
