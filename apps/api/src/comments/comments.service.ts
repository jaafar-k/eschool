import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CommentTargetType, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from '../common/decorators';
import { teacherOwnsClassOrCourse } from '../common/teacher-access';
import { CreateCommentDto, UpdateCommentDto } from './dto';

@Injectable()
export class CommentsService {
  constructor(private prisma: PrismaService) {}

  private authorSelect = {
    id: true,
    firstName: true,
    lastName: true,
    role: true,
  } as const;

  async list(
    targetType: CommentTargetType,
    targetId: string,
    actor: AuthUser,
  ) {
    await this.assertCanAccess(targetType, targetId, actor);
    return this.prisma.comment.findMany({
      where: { targetType, targetId },
      include: { author: { select: this.authorSelect } },
      orderBy: { createdAt: 'asc' },
    });
  }

  async create(dto: CreateCommentDto, actor: AuthUser) {
    await this.assertCanAccess(dto.targetType, dto.targetId, actor);
    // Students, parents, teachers, admins can all comment
    return this.prisma.comment.create({
      data: {
        targetType: dto.targetType,
        targetId: dto.targetId,
        body: dto.body.trim(),
        authorId: actor.id,
      },
      include: { author: { select: this.authorSelect } },
    });
  }

  async update(id: string, dto: UpdateCommentDto, actor: AuthUser) {
    const comment = await this.prisma.comment.findUnique({ where: { id } });
    if (!comment) throw new NotFoundException('Comment not found');
    if (comment.authorId !== actor.id && actor.role !== Role.ADMIN) {
      throw new ForbiddenException();
    }
    // School-scope admin (and confirm author still has access to target)
    await this.assertCanAccess(comment.targetType, comment.targetId, actor);
    return this.prisma.comment.update({
      where: { id },
      data: { body: dto.body.trim() },
      include: { author: { select: this.authorSelect } },
    });
  }

  async remove(id: string, actor: AuthUser) {
    const comment = await this.prisma.comment.findUnique({ where: { id } });
    if (!comment) throw new NotFoundException('Comment not found');
    if (
      comment.authorId !== actor.id &&
      actor.role !== Role.ADMIN &&
      actor.role !== Role.TEACHER
    ) {
      throw new ForbiddenException();
    }
    // School-scope admin/teacher mutations of others' comments
    if (
      actor.role === Role.ADMIN ||
      (actor.role === Role.TEACHER && comment.authorId !== actor.id)
    ) {
      await this.assertCanAccess(comment.targetType, comment.targetId, actor);
    }
    await this.prisma.comment.delete({ where: { id } });
    return { ok: true };
  }

  private async assertCanAccess(
    targetType: CommentTargetType,
    targetId: string,
    actor: AuthUser,
  ) {
    const classId = await this.resolveClassId(targetType, targetId);
    if (!classId) throw new NotFoundException('Target not found');

    const cls = await this.prisma.classRoom.findFirst({
      where: { id: classId, schoolId: actor.schoolId },
    });
    if (!cls) throw new NotFoundException('Target not found');

    if (actor.role === Role.ADMIN) return;

    if (actor.role === Role.TEACHER) {
      const owned = await this.prisma.classRoom.findFirst({
        where: {
          id: classId,
          schoolId: actor.schoolId,
          ...teacherOwnsClassOrCourse(actor.id),
        },
      });
      if (!owned) throw new ForbiddenException();
      return;
    }

    if (actor.role === Role.STUDENT) {
      const e = await this.prisma.enrollment.findUnique({
        where: { classId_studentId: { classId, studentId: actor.id } },
      });
      if (!e) throw new ForbiddenException();
      return;
    }

    if (actor.role === Role.PARENT) {
      const links = await this.prisma.parentLink.findMany({
        where: { parentId: actor.id },
        select: { childId: true },
      });
      const enrollment = await this.prisma.enrollment.findFirst({
        where: {
          classId,
          studentId: { in: links.map((l) => l.childId) },
        },
      });
      if (!enrollment) throw new ForbiddenException();
      return;
    }

    throw new ForbiddenException();
  }

  private async resolveClassId(
    targetType: CommentTargetType,
    targetId: string,
  ): Promise<string | null> {
    if (targetType === CommentTargetType.LESSON) {
      const lesson = await this.prisma.lesson.findFirst({
        where: { id: targetId },
        include: { chapter: { include: { course: true } } },
      });
      return lesson?.chapter.course.classId ?? null;
    }
    if (targetType === CommentTargetType.CHAPTER) {
      const ch = await this.prisma.chapter.findFirst({
        where: { id: targetId },
        include: { course: true },
      });
      return ch?.course.classId ?? null;
    }
    if (targetType === CommentTargetType.ASSIGNMENT) {
      const a = await this.prisma.assignment.findFirst({
        where: { id: targetId },
      });
      return a?.classId ?? null;
    }
    return null;
  }
}
