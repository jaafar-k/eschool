import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, or } from '@prisma/orm-sqlite/orm-client';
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
import { findBlockedWords } from './blocked-words.js';
import { BlockedWordsService } from '../common/blocked-words.service.js';
import {
  commentIdsForSchool,
  type SchoolModerationVisibility,
} from '../prisma/query-helpers.js';

const authorFields = ['id', 'firstName', 'lastName', 'role', 'email'] as const;

function likeContains(q: string) {
  return `%${q}%`;
}

@Injectable()
export class CommentsService {
  constructor(
    private prisma: PrismaService,
    private blockedWords: BlockedWordsService,
  ) {}

  private async assertCleanBody(body: string, schoolId: string) {
    const dict = await this.blockedWords.flatDictionary(schoolId);
    const hits = findBlockedWords(body, dict);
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
    opts?: { limit?: number; offset?: number },
  ) {
    const limit = Math.min(Math.max(opts?.limit ?? 50, 1), 100);
    const offset = Math.max(opts?.offset ?? 0, 0);
    await this.assertCanAccess(targetType, targetId, actor);
    let q = this.prisma.orm.Comment.where({ targetType, targetId });
    if (!isAdminRole(actor.role)) {
      q = q.where((c) => c.hiddenAt.isNull());
    }
    const listQ = q
      .include('author', (a) => a.select(...authorFields))
      .orderBy((c) => c.createdAt.asc());
    const [countRow, comments] = await Promise.all([
      q.aggregate((a) => ({ n: a.count() })),
      listQ.limit(limit).offset(offset).all(),
    ]);
    const total = countRow.n;
    return {
      comments,
      total,
      hasMore: offset + comments.length < total,
      limit,
      offset,
    };
  }

  async create(dto: CreateCommentDto, actor: AuthUser) {
    await this.assertCanAccess(dto.targetType, dto.targetId, actor);
    await this.assertCleanBody(dto.body, actor.schoolId);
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
    await this.assertCleanBody(dto.body, actor.schoolId);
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

    const limit = Math.min(
      Math.max(query.limit ?? query.take ?? 50, 1),
      100,
    );
    const offset = Math.max(query.offset ?? 0, 0);
    const empty = {
      comments: [] as never[],
      total: 0,
      hasMore: false,
      limit,
      offset,
    };
    const visibility = (query.visibility || 'all').toLowerCase() as
      | SchoolModerationVisibility
      | string;
    const q = query.q?.trim();

    let authorIds: string[] | undefined;
    let bodyLike: string | undefined;

    if (q) {
      bodyLike = likeContains(q);
      const matchingAuthors = await this.prisma.orm.User.where({
        schoolId: actor.schoolId,
      })
        .where((u) =>
          or(
            u.firstName.like(bodyLike!),
            u.lastName.like(bodyLike!),
            u.email.like(bodyLike!),
          ),
        )
        .select('id')
        .all();
      authorIds = matchingAuthors.map((a) => a.id);
    }

    // JOIN User for school scope - no full-school author ID dump
    const { ids, total } = await commentIdsForSchool(this.prisma, {
      schoolId: actor.schoolId,
      take: limit,
      offset,
      visibility:
        visibility === 'hidden' || visibility === 'visible'
          ? visibility
          : 'all',
      targetType: query.targetType,
      from: query.from ? new Date(query.from) : undefined,
      to: query.to ? new Date(query.to) : undefined,
      bodyLike,
      authorIds,
    });
    if (ids.length === 0) return { ...empty, total };

    const rows = await this.prisma.orm.Comment.where((c) => c.id.in(ids))
      .include('author', (a) => a.select(...authorFields))
      .include('hiddenBy', (u) => u.select('id', 'firstName', 'lastName'))
      .all();

    const byId = new Map(rows.map((r) => [r.id, r]));
    const ordered = ids
      .map((id) => byId.get(id))
      .filter((row): row is NonNullable<typeof row> => !!row);

    const labelByKey = await this.resolveTargetLabelsBatch(
      ordered.map((r) => ({
        targetType: r.targetType as CommentTargetType,
        targetId: r.targetId,
      })),
    );

    const dict = await this.blockedWords.flatDictionary(actor.schoolId);

    const comments = ordered.map((row) => {
      const key = `${row.targetType}:${row.targetId}`;
      const blockedHits = findBlockedWords(row.body, dict);
      return {
        ...row,
        targetLabel: labelByKey.get(key) ?? row.targetId,
        blockedHits,
        hasBlockedLanguage: blockedHits.length > 0,
      };
    });
    return {
      comments,
      total,
      hasMore: offset + comments.length < total,
      limit,
      offset,
    };
  }

  blockedWordsCatalog(actor: AuthUser) {
    return this.blockedWords.catalogForSchool(actor.schoolId);
  }

  addBlockedWord(actor: AuthUser, lang: string, word: string) {
    if (!isAdminRole(actor.role)) throw new ForbiddenException();
    return this.blockedWords.addWord(actor.schoolId, lang, word);
  }

  removeBlockedWord(actor: AuthUser, lang: string, word: string) {
    if (!isAdminRole(actor.role)) throw new ForbiddenException();
    return this.blockedWords.removeWord(actor.schoolId, lang, word);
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

  /** Batch-resolve target labels to avoid N+1 on moderation lists. */
  private async resolveTargetLabelsBatch(
    targets: { targetType: CommentTargetType; targetId: string }[],
  ): Promise<Map<string, string>> {
    const labels = new Map<string, string>();
    const assignmentIds = [
      ...new Set(
        targets
          .filter((t) => t.targetType === CommentTargetType.ASSIGNMENT)
          .map((t) => t.targetId),
      ),
    ];
    const lessonIds = [
      ...new Set(
        targets
          .filter((t) => t.targetType === CommentTargetType.LESSON)
          .map((t) => t.targetId),
      ),
    ];
    const chapterIds = [
      ...new Set(
        targets
          .filter((t) => t.targetType === CommentTargetType.CHAPTER)
          .map((t) => t.targetId),
      ),
    ];

    if (assignmentIds.length) {
      const rows = await this.prisma.orm.Assignment.where((a) =>
        a.id.in(assignmentIds),
      )
        .select('id', 'title', 'subject')
        .all();
      for (const a of rows) {
        labels.set(
          `${CommentTargetType.ASSIGNMENT}:${a.id}`,
          a.subject ? `${a.title} (${a.subject})` : a.title,
        );
      }
    }
    if (lessonIds.length) {
      const rows = await this.prisma.orm.Lesson.where((l) => l.id.in(lessonIds))
        .include('chapter', (ch) =>
          ch
            .select('title')
            .include('courseLinks', (cl) =>
              cl.include('course', (c) => c.select('name')),
            ),
        )
        .select('id', 'title')
        .all();
      for (const lesson of rows) {
        labels.set(
          `${CommentTargetType.LESSON}:${lesson.id}`,
          `${lesson.chapter?.courseLinks?.[0]?.course?.name ?? '?'} · ${lesson.chapter?.title ?? '?'} · ${lesson.title}`,
        );
      }
    }
    if (chapterIds.length) {
      const rows = await this.prisma.orm.Chapter.where((c) =>
        c.id.in(chapterIds),
      )
        .include('courseLinks', (cl) =>
          cl.include('course', (c) => c.select('name')),
        )
        .select('id', 'title')
        .all();
      for (const ch of rows) {
        labels.set(
          `${CommentTargetType.CHAPTER}:${ch.id}`,
          `${ch.courseLinks?.[0]?.course?.name ?? '?'} · ${ch.title}`,
        );
      }
    }

    for (const t of targets) {
      const key = `${t.targetType}:${t.targetId}`;
      if (!labels.has(key)) labels.set(key, t.targetId);
    }
    return labels;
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
      .where((c) => c.deletedAt.isNull())
      .first();
    if (!anyInSchool) throw new NotFoundException('Target not found');

    if (isAdminRole(actor.role)) return;

    if (actor.role === Role.TEACHER) {
      const owned = await this.prisma.orm.ClassRoom.where((c) =>
        c.id.in(classIds),
      )
        .where({ schoolId: actor.schoolId })
        .where((c) => c.deletedAt.isNull())
        .where((c) =>
          or(
            c.teacherId.eq(actor.id),
            c.courses.some((course) =>
              and(course.teacherId.eq(actor.id), course.deletedAt.isNull()),
            ),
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
   * All classIds behind a comment target. LESSON/CHAPTER may resolve to several - one
   * per section course the shared chapter is linked to.
   */
  private async resolveClassIds(
    targetType: CommentTargetType,
    targetId: string,
  ): Promise<string[]> {
    if (targetType === CommentTargetType.LESSON) {
      const lesson = await this.prisma.orm.Lesson.where({ id: targetId })
        .include('chapter', (ch) =>
          ch.include('courseLinks', (cl) =>
            cl.include('course', (c) => c.include('class')),
          ),
        )
        .first();
      const links = lesson?.chapter?.courseLinks ?? [];
      return [
        ...new Set(
          links
            .filter(
              (l) =>
                l.course &&
                !l.course.deletedAt &&
                !l.course.class?.deletedAt,
            )
            .map((l) => l.course!.classId),
        ),
      ];
    }
    if (targetType === CommentTargetType.CHAPTER) {
      const ch = await this.prisma.orm.Chapter.where({ id: targetId })
        .include('courseLinks', (cl) =>
          cl.include('course', (c) => c.include('class')),
        )
        .first();
      const links = ch?.courseLinks ?? [];
      return [
        ...new Set(
          links
            .filter(
              (l) =>
                l.course &&
                !l.course.deletedAt &&
                !l.course.class?.deletedAt,
            )
            .map((l) => l.course!.classId),
        ),
      ];
    }
    if (targetType === CommentTargetType.ASSIGNMENT) {
      const a = await this.prisma.orm.Assignment.where({
        id: targetId,
      })
        .where((asg) => asg.deletedAt.isNull())
        .first();
      return a ? [a.classId] : [];
    }
    return [];
  }
}
