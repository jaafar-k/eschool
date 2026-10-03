import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CommentTargetType, Prisma, Role } from '@prisma/client';
import { isAdminRole } from '../common/roles';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from '../common/decorators';
import { teacherOwnsClassOrCourse } from '../common/teacher-access';
import {
  CreateCommentDto,
  ModerationQueryDto,
  UpdateCommentDto,
} from './dto';
import {
  blockedWordsByLang,
  findBlockedWords,
} from './blocked-words';

@Injectable()
export class CommentsService {
  constructor(private prisma: PrismaService) {}

  private authorSelect = {
    id: true,
    firstName: true,
    lastName: true,
    role: true,
    email: true,
  } as const;

  private assertCleanBody(body: string) {
    const hits = findBlockedWords(body);
    if (hits.length === 0) return;
    throw new BadRequestException({
      message: `Comment blocked: inappropriate language detected`,
      blockedWords: hits.slice(0, 5),
      code: 'BLOCKED_LANGUAGE',
    });
  }

  async list(
    targetType: CommentTargetType,
    targetId: string,
    actor: AuthUser,
  ) {
    await this.assertCanAccess(targetType, targetId, actor);
    return this.prisma.comment.findMany({
      where: {
        targetType,
        targetId,
        // Admins see hidden comments on the target; others do not
        ...(isAdminRole(actor.role) ? {} : { hiddenAt: null }),
      },
      include: { author: { select: this.authorSelect } },
      orderBy: { createdAt: 'asc' },
    });
  }

  async create(dto: CreateCommentDto, actor: AuthUser) {
    await this.assertCanAccess(dto.targetType, dto.targetId, actor);
    this.assertCleanBody(dto.body);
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
    if (comment.authorId !== actor.id && !isAdminRole(actor.role)) {
      throw new ForbiddenException();
    }
    this.assertCleanBody(dto.body);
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
      !isAdminRole(actor.role) &&
      actor.role !== Role.TEACHER
    ) {
      throw new ForbiddenException();
    }
    // School-scope admin/teacher mutations of others' comments
    if (
      isAdminRole(actor.role) ||
      (actor.role === Role.TEACHER && comment.authorId !== actor.id)
    ) {
      await this.assertCanAccess(comment.targetType, comment.targetId, actor);
    }
    if (isAdminRole(actor.role)) {
      // ensure school scope
      await this.assertCommentInSchool(comment.id, actor.schoolId);
    }
    await this.prisma.comment.delete({ where: { id } });
    return { ok: true };
  }

  async setVisibility(id: string, hidden: boolean, actor: AuthUser) {
    if (!isAdminRole(actor.role)) throw new ForbiddenException();
    await this.assertCommentInSchool(id, actor.schoolId);
    return this.prisma.comment.update({
      where: { id },
      data: hidden
        ? { hiddenAt: new Date(), hiddenById: actor.id }
        : { hiddenAt: null, hiddenById: null },
      include: {
        author: { select: this.authorSelect },
        hiddenBy: {
          select: { id: true, firstName: true, lastName: true },
        },
      },
    });
  }

  async moderationList(query: ModerationQueryDto, actor: AuthUser) {
    if (!isAdminRole(actor.role)) throw new ForbiddenException();

    const take = query.take ?? 100;
    const visibility = (query.visibility || 'all').toLowerCase();
    const q = query.q?.trim();

    const where: Prisma.CommentWhereInput = {
      author: { schoolId: actor.schoolId },
      ...(query.targetType ? { targetType: query.targetType } : {}),
      ...(visibility === 'hidden'
        ? { hiddenAt: { not: null } }
        : visibility === 'visible'
          ? { hiddenAt: null }
          : {}),
      ...(query.from || query.to
        ? {
            createdAt: {
              ...(query.from ? { gte: new Date(query.from) } : {}),
              ...(query.to ? { lte: new Date(query.to) } : {}),
            },
          }
        : {}),
      ...(q
        ? {
            OR: [
              { body: { contains: q } },
              { author: { firstName: { contains: q } } },
              { author: { lastName: { contains: q } } },
              { author: { email: { contains: q } } },
            ],
          }
        : {}),
    };

    const rows = await this.prisma.comment.findMany({
      where,
      include: {
        author: { select: this.authorSelect },
        hiddenBy: {
          select: { id: true, firstName: true, lastName: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      take,
    });

    // Enrich with target labels + blocked-word hits for triage
    const enriched = await Promise.all(
      rows.map(async (row) => {
        const targetLabel = await this.resolveTargetLabel(
          row.targetType,
          row.targetId,
        );
        const blockedHits = findBlockedWords(row.body);
        return {
          ...row,
          targetLabel,
          blockedHits,
          hasBlockedLanguage: blockedHits.length > 0,
        };
      }),
    );

    return enriched;
  }

  blockedWordsCatalog() {
    return blockedWordsByLang();
  }

  private async assertCommentInSchool(id: string, schoolId: string) {
    const row = await this.prisma.comment.findFirst({
      where: { id, author: { schoolId } },
      select: { id: true },
    });
    if (!row) throw new NotFoundException('Comment not found');
  }

  private async resolveTargetLabel(
    targetType: CommentTargetType,
    targetId: string,
  ): Promise<string> {
    if (targetType === CommentTargetType.ASSIGNMENT) {
      const a = await this.prisma.assignment.findFirst({
        where: { id: targetId },
        select: { title: true, subject: true },
      });
      if (!a) return targetId;
      return a.subject ? `${a.title} (${a.subject})` : a.title;
    }
    if (targetType === CommentTargetType.LESSON) {
      const lesson = await this.prisma.lesson.findFirst({
        where: { id: targetId },
        select: {
          title: true,
          chapter: { select: { title: true, course: { select: { name: true } } } },
        },
      });
      if (!lesson) return targetId;
      return `${lesson.chapter.course.name} · ${lesson.chapter.title} · ${lesson.title}`;
    }
    if (targetType === CommentTargetType.CHAPTER) {
      const ch = await this.prisma.chapter.findFirst({
        where: { id: targetId },
        select: { title: true, course: { select: { name: true } } },
      });
      if (!ch) return targetId;
      return `${ch.course.name} · ${ch.title}`;
    }
    return targetId;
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

    if (isAdminRole(actor.role)) return;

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
