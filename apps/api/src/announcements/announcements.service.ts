import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { and, or } from '@prisma/orm-sqlite/orm-client';
import { Role } from '../prisma/enums.js';
import { isAdminRole } from '../common/roles.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { newId } from '../prisma/ids.js';
import {
  classIdsForSchool,
  classIdsOwnedByTeacher,
} from '../prisma/query-helpers.js';
import { AuthUser } from '../common/decorators.js';
import {
  AnnouncementQueryDto,
  CreateAnnouncementDto,
  UpdateAnnouncementDto,
} from './dto.js';

@Injectable()
export class AnnouncementsService {
  constructor(private prisma: PrismaService) {}

  private announcementWithRelations(id: string) {
    return this.prisma.orm.Announcement.where({ id })
      .include('author', (a) => a.select('id', 'firstName', 'lastName'))
      .include('class')
      .first();
  }

  private async classIdsForViewer(actor: AuthUser, childId?: string) {
    if (isAdminRole(actor.role)) {
      return classIdsForSchool(this.prisma, actor.schoolId);
    }
    if (actor.role === Role.TEACHER) {
      return classIdsOwnedByTeacher(this.prisma, actor.id, actor.schoolId);
    }
    let studentId = actor.id;
    if (actor.role === Role.PARENT) {
      if (!childId) throw new ForbiddenException('childId required');
      const link = await this.prisma.orm.ParentLink.where({
        parentId: actor.id,
        childId,
      }).first();
      if (!link) throw new ForbiddenException('Not your child');
      studentId = childId;
    }
    const activeClassIds = await classIdsForSchool(this.prisma, actor.schoolId);
    if (activeClassIds.length === 0) return [];
    const enrollments = await this.prisma.orm.Enrollment.where({
      studentId,
    })
      .where((e) => e.classId.in(activeClassIds))
      .select('classId')
      .all();
    return enrollments.map((e) => e.classId);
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

  async create(dto: CreateAnnouncementDto, actor: AuthUser) {
    await this.assertClassAccess(dto.classId, actor);
    const created = await this.prisma.orm.Announcement.create({
      id: newId(),
      classId: dto.classId,
      authorId: actor.id,
      title: dto.title,
      body: dto.body,
      createdAt: new Date(),
    });
    return this.announcementWithRelations(created.id);
  }

  async list(query: AnnouncementQueryDto, actor: AuthUser) {
    const limit = Math.min(Math.max(query.limit ?? 50, 1), 100);
    const offset = Math.max(query.offset ?? 0, 0);
    const classIds = await this.classIdsForViewer(actor, query.childId);
    // Intersect query.classId with the viewer's allowed set (never replace it)
    let scopedClassIds = classIds;
    if (query.classId) {
      if (!classIds.includes(query.classId)) {
        throw new ForbiddenException('Not allowed for this class');
      }
      scopedClassIds = [query.classId];
    }
    let base = this.prisma.orm.Announcement.where((a) => a.deletedAt.isNull()).where(
      (a) => a.classId.in(scopedClassIds.length ? scopedClassIds : ['__none__']),
    );
    const q = query.q?.trim();
    if (q) {
      const like = `%${q}%`;
      base = base.where((a) => or(a.title.like(like), a.body.like(like)));
    }
    const listQ = base
      .include('author', (a) => a.select('id', 'firstName', 'lastName'))
      .include('class')
      .orderBy((a) => a.createdAt.desc());
    const [countRow, announcements] = await Promise.all([
      base.aggregate((a) => ({ n: a.count() })),
      listQ.limit(limit).offset(offset).all(),
    ]);
    const total = countRow.n;
    return {
      announcements,
      total,
      hasMore: offset + announcements.length < total,
      limit,
      offset,
    };
  }

  async getOne(id: string, actor: AuthUser, childId?: string) {
    const row = await this.prisma.orm.Announcement.where({ id })
      .where((a) => a.deletedAt.isNull())
      .include('author', (a) => a.select('id', 'firstName', 'lastName'))
      .include('class')
      .first();
    if (!row || row.class.schoolId !== actor.schoolId || row.class.deletedAt) {
      throw new NotFoundException('Announcement not found');
    }
    const classIds = await this.classIdsForViewer(actor, childId);
    if (!classIds.includes(row.classId) && !isAdminRole(actor.role)) {
      throw new ForbiddenException();
    }
    return row;
  }

  private async assertCanManage(id: string, actor: AuthUser) {
    const row = await this.prisma.orm.Announcement.where({ id })
      .where((a) => a.deletedAt.isNull())
      .include('class')
      .first();
    if (!row || row.class.schoolId !== actor.schoolId || row.class.deletedAt) {
      throw new NotFoundException('Announcement not found');
    }
    if (isAdminRole(actor.role)) return row;
    if (actor.role === Role.TEACHER) {
      await this.assertClassAccess(row.classId, actor);
      return row;
    }
    throw new ForbiddenException();
  }

  async update(id: string, dto: UpdateAnnouncementDto, actor: AuthUser) {
    const row = await this.assertCanManage(id, actor);
    if (dto.classId && dto.classId !== row.classId) {
      await this.assertClassAccess(dto.classId, actor);
    }
    await this.prisma.orm.Announcement.where({ id }).update({
      ...(dto.classId !== undefined ? { classId: dto.classId } : {}),
      ...(dto.title !== undefined ? { title: dto.title } : {}),
      ...(dto.body !== undefined ? { body: dto.body } : {}),
    });
    return this.announcementWithRelations(id);
  }

  async remove(id: string, actor: AuthUser) {
    await this.assertCanManage(id, actor);
    await this.prisma.orm.Announcement.where({ id }).update({
      deletedAt: new Date(),
    });
    return { ok: true };
  }

  async bulkRemove(ids: string[], actor: AuthUser) {
    if (!isAdminRole(actor.role) && actor.role !== Role.TEACHER) {
      throw new ForbiddenException();
    }
    let allowedClassIds: string[] | null = null;
    if (!isAdminRole(actor.role)) {
      allowedClassIds = await this.classIdsForViewer(actor);
    }
    let q = this.prisma.orm.Announcement.where((a) => a.id.in(ids)).where((a) =>
      a.deletedAt.isNull(),
    );
    if (allowedClassIds) {
      q = q.where((a) =>
        a.classId.in(allowedClassIds!.length ? allowedClassIds! : ['__none__']),
      );
    } else {
      const schoolClassIds = await classIdsForSchool(
        this.prisma,
        actor.schoolId,
      );
      q = q.where((a) =>
        a.classId.in(schoolClassIds.length ? schoolClassIds : ['__none__']),
      );
    }
    const count = await q.updateAndCount({ deletedAt: new Date() });
    return { ok: true, count };
  }
}
