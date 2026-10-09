import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { or } from '@prisma/orm-sqlite/orm-client';
import { CommentTargetType, Role } from '../prisma/enums.js';
import { isAdminRole } from '../common/roles.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { newId } from '../prisma/ids.js';
import { AuthUser } from '../common/decorators.js';
import {
  CreateCommentDto,
  ModerationQueryDto,
  UpdateCommentDto,
} from './dto.js';
import {
  blockedWordsByLang,
  findBlockedWords,
} from './blocked-words.js';

const authorFields = ['id', 'firstName', 'lastName', 'role', 'email'] as const;

function likeContains(q: string) {
  return `%${q}%`;
}

@Injectable()
export class CommentsService {
  constructor(private prisma: PrismaService) {}

  private assertCleanBody(body: string) {
    const hits = findBlockedWords(body);
    if (hits.length === 0) return;
    throw new BadRequestException({
      message: `Comment blocked: inappropriate language detected`,
      blockedWords: hits.slice(0, 5),
      code: 'BLOCKED_LANGUAGE',
    });
  }

  private async requireComment(id: string) {
    const row = await this.prisma.orm.Comment.where({ id })
      .include('author', (a) => a.select(...authorFields))
      .first();
    if (!row) throw new NotFoundException('Comment not found');
    return row;
  }

  async list(
    targetType: CommentTargetType,
    targetId: string,
    actor: AuthUser,
  ) {
    await this.assertCanAccess(targetType, targetId, actor);
    let q = this.prisma.orm.Comment.where({ targetType, targetId });
    if (!isAdminRole(actor.role)) {
      q = q.where((c) => c.hiddenAt.isNull());
    }
    return q
      .include('author', (a) => a.select(...authorFields))
      .orderBy((c) => c.createdAt.asc())
      .all();
  }

  async create(dto: CreateCommentDto, actor: AuthUser) {
    await this.assertCanAccess(dto.targetType, dto.targetId, actor);
    this.assertCleanBody(dto.body);
    const created = await this.prisma.orm.Comment.create({
      id: newId(),
      targetType: dto.targetType,
      targetId: dto.targetId,
      body: dto.body.trim(),
      authorId: actor.id,
    });
    return this.requireComment(created.id);
  }

  async update(id: string, dto: UpdateCommentDto, actor: AuthUser) {
    const comment = await this.prisma.orm.Comment.first({ id });
    if (!comment) throw new NotFoundException('Comment not found');
    if (comment.authorId !== actor.id && !isAdminRole(actor.role)) {
      throw new ForbiddenException();
    }
    this.assertCleanBody(dto.body);
    await this.assertCanAccess(
      comment.targetType as CommentTargetType,
      comment.targetId,
      actor,
    );
    await this.prisma.orm.Comment.where({ id }).update({
      body: dto.body.trim(),
    });
    return this.requireComment(id);
  }

  async remove(id: string, actor: AuthUser) {
    const comment = await this.prisma.orm.Comment.first({ id });
    if (!comment) throw new NotFoundException('Comment not found');
    if (
      comment.authorId !== actor.id &&
      !isAdminRole(actor.role) &&
      actor.role !== Role.TEACHER
    ) {
      throw new ForbiddenException();
    }
    if (
      isAdminRole(actor.role) ||
      (actor.role === Role.TEACHER && comment.authorId !== actor.id)
    ) {
      await this.assertCanAccess(
        comment.targetType as CommentTargetType,
        comment.targetId,
        actor,
      );
    }
    if (isAdminRole(actor.role)) {
      await this.assertCommentInSchool(comment.id, actor.schoolId);
    }
    await this.prisma.orm.Comment.where({ id }).delete();
    return { ok: true };
  }

  async setVisibility(id: string, hidden: boolean, actor: AuthUser) {
    if (!isAdminRole(actor.role)) throw new ForbiddenException();
    await this.assertCommentInSchool(id, actor.schoolId);
    await this.prisma.orm.Comment.where({ id }).update(
      hidden
        ? { hiddenAt: new Date(), hiddenById: actor.id }
        : { hiddenAt: null, hiddenById: null },
    );
    const row = await this.prisma.orm.Comment.where({ id })
      .include('author', (a) => a.select(...authorFields))
      .include('hiddenBy', (u) => u.select('id', 'firstName', 'lastName'))
      .first();
    if (!row) throw new NotFoundException('Comment not found');
    return row;
  }

  async moderationList(query: ModerationQueryDto, actor: AuthUser) {
    if (!isAdminRole(actor.role)) throw new ForbiddenException();

    const take = query.take ?? 100;
    const visibility = (query.visibility || 'all').toLowerCase();
    const q = query.q?.trim();

    // Resolve school authors first — to-one author fields are Orderable-only
    const schoolAuthors = await this.prisma.orm.User.where({
      schoolId: actor.schoolId,
    })
      .select('id')
      .all();
    const authorIds = schoolAuthors.map((u) => u.id);
    if (authorIds.length === 0) return [];

    let chain = this.prisma.orm.Comment.where((c) => c.authorId.in(authorIds));

    if (query.targetType) {
      chain = chain.where({ targetType: query.targetType });
    }

    if (visibility === 'hidden') {
      chain = chain.where((c) => c.hiddenAt.isNotNull());
    } else if (visibility === 'visible') {
      chain = chain.where((c) => c.hiddenAt.isNull());
    }

    if (query.from) {
      const from = new Date(query.from);
      chain = chain.where((c) => c.createdAt.gte(from));
    }
    if (query.to) {
      const to = new Date(query.to);
      chain = chain.where((c) => c.createdAt.lte(to));
    }

    if (q) {
      const pattern = likeContains(q);
      const matchingAuthors = await this.prisma.orm.User.where({
        schoolId: actor.schoolId,
      })
        .where((u) =>
          or(
            u.firstName.like(pattern),
            u.lastName.like(pattern),
            u.email.like(pattern),
          ),
        )
        .select('id')
        .all();
      const matchAuthorIds = matchingAuthors.map((a) => a.id);
      chain = chain.where((c) =>
        or(
          c.body.like(pattern),
          ...(matchAuthorIds.length ? [c.authorId.in(matchAuthorIds)] : []),
        ),
      );
    }

    const rows = await chain
      .include('author', (a) => a.select(...authorFields))
      .include('hiddenBy', (u) => u.select('id', 'firstName', 'lastName'))
      .orderBy((c) => c.createdAt.desc())
      .limit(take)
      .all();

    const enriched = await Promise.all(
      rows.map(async (row) => {
        const targetLabel = await this.resolveTargetLabel(
          row.targetType as CommentTargetType,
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
    const comment = await this.prisma.orm.Comment.where({ id })
      .select('id', 'authorId')
      .first();
    if (!comment) throw new NotFoundException('Comment not found');
    const author = await this.prisma.orm.User.where({
      id: comment.authorId,
      schoolId,
    })
      .select('id')
      .first();
    if (!author) throw new NotFoundException('Comment not found');
  }

  private async resolveTargetLabel(
    targetType: CommentTargetType,
    targetId: string,
  ): Promise<string> {
    if (targetType === CommentTargetType.ASSIGNMENT) {
      const a = await this.prisma.orm.Assignment.where({ id: targetId })
        .select('title', 'subject')
        .first();
      if (!a) return targetId;
      return a.subject ? `${a.title} (${a.subject})` : a.title;
    }
    if (targetType === CommentTargetType.LESSON) {
      const lesson = await this.prisma.orm.Lesson.where({ id: targetId })
        .include('chapter', (ch) =>
          ch
            .select('title')
            .include('courseLinks', (cl) =>
              cl.include('course', (c) => c.select('name')),
            ),
        )
        .select('title')
        .first();
      if (!lesson) return targetId;
      const courseName = lesson.chapter?.courseLinks?.[0]?.course?.name ?? '?';
      return `${courseName} · ${lesson.chapter?.title ?? '?'} · ${lesson.title}`;
    }
    if (targetType === CommentTargetType.CHAPTER) {
      const ch = await this.prisma.orm.Chapter.where({ id: targetId })
        .include('courseLinks', (cl) =>
          cl.include('course', (c) => c.select('name')),
        )
        .select('title')
        .first();
      if (!ch) return targetId;
      const courseName = ch.courseLinks?.[0]?.course?.name ?? '?';
      return `${courseName} · ${ch.title}`;
    }
    return targetId;
  }

  /** Grant access if ANY classId behind the target matches (shared-chapter aware). */
  private async assertCanAccess(
    targetType: CommentTargetType,
    targetId: string,
    actor: AuthUser,
  ) {
    const classIds = await this.resolveClassIds(targetType, targetId);
    if (!classIds.length) throw new NotFoundException('Target not found');

    const anyInSchool = await this.prisma.orm.ClassRoom.where((c) =>
      c.id.in(classIds),
    )
      .where({ schoolId: actor.schoolId })
      .first();
    if (!anyInSchool) throw new NotFoundException('Target not found');

    if (isAdminRole(actor.role)) return;

    if (actor.role === Role.TEACHER) {
      const owned = await this.prisma.orm.ClassRoom.where((c) =>
        c.id.in(classIds),
      )
        .where({ schoolId: actor.schoolId })
        .where((c) =>
          or(
            c.teacherId.eq(actor.id),
            c.courses.some((course) => course.teacherId.eq(actor.id)),
          ),
        )
        .first();
      if (!owned) throw new ForbiddenException();
      return;
    }

    if (actor.role === Role.STUDENT) {
      const e = await this.prisma.orm.Enrollment.where({
        studentId: actor.id,
      })
        .where((en) => en.classId.in(classIds))
        .first();
      if (!e) throw new ForbiddenException();
      return;
    }

    if (actor.role === Role.PARENT) {
      const links = await this.prisma.orm.ParentLink.where({
        parentId: actor.id,
      })
        .select('childId')
        .all();
      const childIds = links.map((l) => l.childId);
      const enrollment = await this.prisma.orm.Enrollment.where((e) =>
        e.classId.in(classIds),
      )
        .where((e) => e.studentId.in(childIds.length ? childIds : ['__none__']))
        .first();
      if (!enrollment) throw new ForbiddenException();
      return;
    }

    throw new ForbiddenException();
  }

  /**
   * All classIds behind a comment target. LESSON/CHAPTER may resolve to several — one
   * per section course the shared chapter is linked to.
   */
  private async resolveClassIds(
    targetType: CommentTargetType,
    targetId: string,
  ): Promise<string[]> {
    if (targetType === CommentTargetType.LESSON) {
      const lesson = await this.prisma.orm.Lesson.where({ id: targetId })
        .include('chapter', (ch) =>
          ch.include('courseLinks', (cl) => cl.include('course')),
        )
        .first();
      const links = lesson?.chapter?.courseLinks ?? [];
      return [
        ...new Set(
          links
            .map((l) => l.course?.classId)
            .filter((x): x is string => !!x),
        ),
      ];
    }
    if (targetType === CommentTargetType.CHAPTER) {
      const ch = await this.prisma.orm.Chapter.where({ id: targetId })
        .include('courseLinks', (cl) => cl.include('course'))
        .first();
      const links = ch?.courseLinks ?? [];
      return [
        ...new Set(
          links
            .map((l) => l.course?.classId)
            .filter((x): x is string => !!x),
        ),
      ];
    }
    if (targetType === CommentTargetType.ASSIGNMENT) {
      const a = await this.prisma.orm.Assignment.where({
        id: targetId,
      }).first();
      return a ? [a.classId] : [];
    }
    return [];
  }
}
