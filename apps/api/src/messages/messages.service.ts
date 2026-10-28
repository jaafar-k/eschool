import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, or } from '@prisma/orm-sqlite/orm-client';
import { Role } from '../prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { newId } from '../prisma/ids.js';
import { AuthUser } from '../common/decorators.js';
import { isAdminRole } from '../common/roles.js';
import { findBlockedWords } from '../common/blocked-words.js';
import { BlockedWordsService } from '../common/blocked-words.service.js';
import {
  MessageModerationQueryDto,
  SendMessageDto,
} from './dto.js';
import {
  messageIdsForSchool,
  type SchoolModerationVisibility,
} from '../prisma/query-helpers.js';

const userPublicFields = [
  'id',
  'firstName',
  'lastName',
  'email',
  'role',
] as const;

/** Hard cap while assembling eligibility - response still paginates below this. */
const CONTACTS_ASSEMBLE_CAP = 500;

type ContactUser = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: Role;
  reason?: string;
};

/** Normalize pair so participantAId < participantBId for unique lookup. */
function orderedPair(a: string, b: string): [string, string] {
  return a < b ? [a, b] : [b, a];
}

function likeContains(q: string) {
  return `%${q}%`;
}

@Injectable()
export class MessagesService {
  constructor(
    private prisma: PrismaService,
    private blockedWords: BlockedWordsService,
  ) {}

  private async assertCleanBody(body: string, schoolId: string) {
    const dict = await this.blockedWords.flatDictionary(schoolId);
    const hits = findBlockedWords(body, dict);
    if (hits.length === 0) return;
    throw new BadRequestException({
      message: 'Message blocked: inappropriate language detected',
      blockedWords: hits.slice(0, 5),
      code: 'BLOCKED_LANGUAGE',
    });
  }

  /** Eligible 1:1 recipients for the current user (school-scoped, paginated). */
  async contacts(
    actor: AuthUser,
    opts?: { limit?: number; offset?: number; q?: string },
  ) {
    if (actor.role !== Role.STUDENT && actor.role !== Role.TEACHER) {
      throw new ForbiddenException('Messaging is for students and teachers');
    }

    const limit = Math.min(Math.max(opts?.limit ?? 50, 1), 100);
    const offset = Math.max(opts?.offset ?? 0, 0);
    const all =
      actor.role === Role.STUDENT
        ? await this.contactsForStudent(actor)
        : await this.contactsForTeacher(actor);

    const q = opts?.q?.trim().toLowerCase();
    const filtered = q
      ? all.filter((c) => {
          const name = `${c.firstName} ${c.lastName}`.toLowerCase();
          return name.includes(q) || c.email.toLowerCase().includes(q);
        })
      : all;

    const page = filtered.slice(offset, offset + limit + 1);
    const hasMore = page.length > limit;
    return {
      contacts: hasMore ? page.slice(0, limit) : page,
      hasMore,
      limit,
      offset,
    };
  }

  private async contactsForStudent(actor: AuthUser): Promise<ContactUser[]> {
    const enrollments = await this.prisma.orm.Enrollment.where({
      studentId: actor.id,
    })
      .select('classId')
      .all();
    const enrolledClassIds = enrollments.map((e) => e.classId);
    if (!enrolledClassIds.length) return [];

    // Active classes only - soft-deleted rooms/courses must not seed contacts
    const classes = await this.prisma.orm.ClassRoom.where((c) =>
      c.id.in(enrolledClassIds),
    )
      .where({ schoolId: actor.schoolId })
      .where((c) => c.deletedAt.isNull())
      .include('teacher', (t) =>
        t.select(...userPublicFields, 'deletedAt'),
      )
      .include('courses', (course) =>
        course
          .where((c) => c.deletedAt.isNull())
          .include('teacher', (t) =>
            t.select(...userPublicFields, 'deletedAt'),
          ),
      )
      .all();
    const classIds = classes.map((c) => c.id);
    if (!classIds.length) return [];

    const classmateEnrollments = await this.prisma.orm.Enrollment.where((e) =>
      e.classId.in(classIds),
    )
      .where((e) => e.studentId.neq(actor.id))
      .include('student', (s) => s.select(...userPublicFields, 'deletedAt'))
      .limit(CONTACTS_ASSEMBLE_CAP)
      .all();

    const byId = new Map<string, ContactUser>();

    for (const e of classmateEnrollments) {
      if (!e.student || e.student.deletedAt) continue;
      const { deletedAt: _d, ...publicUser } = e.student;
      byId.set(e.student.id, {
        ...(publicUser as ContactUser),
        reason: 'classmate',
      });
    }
    for (const cls of classes) {
      if (cls.teacher && !cls.teacher.deletedAt) {
        const { deletedAt: _d, ...publicUser } = cls.teacher;
        byId.set(cls.teacher.id, {
          ...(publicUser as ContactUser),
          reason: 'homeroom',
        });
      }
      for (const course of cls.courses) {
        if (!course.teacher || course.teacher.deletedAt) continue;
        const existing = byId.get(course.teacher.id);
        const { deletedAt: _d, ...publicUser } = course.teacher;
        byId.set(course.teacher.id, {
          ...(publicUser as ContactUser),
          reason: existing?.reason ?? 'course',
        });
      }
    }

    return [...byId.values()].sort((a, b) =>
      `${a.firstName} ${a.lastName}`.localeCompare(
        `${b.firstName} ${b.lastName}`,
      ),
    );
  }

  private async contactsForTeacher(actor: AuthUser): Promise<ContactUser[]> {
    const classes = await this.prisma.orm.ClassRoom.where({
      schoolId: actor.schoolId,
    })
      .where((c) => c.deletedAt.isNull())
      .where((c) =>
        or(
          c.teacherId.eq(actor.id),
          c.courses.some((course) =>
            and(course.teacherId.eq(actor.id), course.deletedAt.isNull()),
          ),
        ),
      )
      .select('id')
      .all();
    const classIds = classes.map((c) => c.id);
    if (!classIds.length) return [];

    // Separate enrollment query with hard cap - avoid unbounded include
    const enrollments = await this.prisma.orm.Enrollment.where((e) =>
      e.classId.in(classIds),
    )
      .include('student', (s) => s.select(...userPublicFields, 'deletedAt'))
      .limit(CONTACTS_ASSEMBLE_CAP)
      .all();

    const byId = new Map<string, ContactUser>();

    for (const e of enrollments) {
      if (!e.student || e.student.deletedAt) continue;
      const { deletedAt: _d, ...publicUser } = e.student;
      byId.set(e.student.id, {
        ...(publicUser as ContactUser),
        reason: 'student',
      });
    }

    return [...byId.values()].sort((a, b) =>
      `${a.firstName} ${a.lastName}`.localeCompare(
        `${b.firstName} ${b.lastName}`,
      ),
    );
  }

  /** True if actor may message peer under school messaging rules. */
  async assertCanMessage(actor: AuthUser, peerId: string) {
    if (peerId === actor.id) {
      throw new ForbiddenException('Cannot message yourself');
    }
    const peer = await this.prisma.orm.User.where({
      id: peerId,
      schoolId: actor.schoolId,
    })
      .where((u) => u.deletedAt.isNull())
      .select(...userPublicFields)
      .first();
    if (!peer) throw new NotFoundException('User not found');

    const allowed = await this.canMessagePeer(actor, peerId, peer.role as Role);
    if (!allowed) {
      throw new ForbiddenException('Not allowed to message this user');
    }
    return peer;
  }

  /** Targeted eligibility check - avoids materializing the full contacts list. */
  private async canMessagePeer(
    actor: AuthUser,
    peerId: string,
    peerRole: Role,
  ): Promise<boolean> {
    if (actor.role === Role.STUDENT) {
      const myEnrollments = await this.prisma.orm.Enrollment.where({
        studentId: actor.id,
      })
        .select('classId')
        .all();
      const enrolledClassIds = myEnrollments.map((e) => e.classId);
      if (!enrolledClassIds.length) return false;

      // Active classrooms only - parity with contactsForStudent
      const activeRooms = await this.prisma.orm.ClassRoom.where((c) =>
        c.id.in(enrolledClassIds),
      )
        .where({ schoolId: actor.schoolId })
        .where((c) => c.deletedAt.isNull())
        .select('id')
        .all();
      const classIds = activeRooms.map((c) => c.id);
      if (!classIds.length) return false;

      if (peerRole === Role.STUDENT) {
        const shared = await this.prisma.orm.Enrollment.where({
          studentId: peerId,
        })
          .where((e) => e.classId.in(classIds))
          .select('id')
          .first();
        return !!shared;
      }
      if (peerRole === Role.TEACHER) {
        const asHomeroom = await this.prisma.orm.ClassRoom.where({
          schoolId: actor.schoolId,
          teacherId: peerId,
        })
          .where((c) => c.id.in(classIds))
          .where((c) => c.deletedAt.isNull())
          .select('id')
          .first();
        if (asHomeroom) return true;
        const asCourse = await this.prisma.orm.Course.where({
          teacherId: peerId,
        })
          .where((c) => c.classId.in(classIds))
          .where((c) => c.deletedAt.isNull())
          .select('id')
          .first();
        return !!asCourse;
      }
      return false;
    }

    if (actor.role === Role.TEACHER) {
      if (peerRole !== Role.STUDENT) return false;
      const peerEnrollment = await this.prisma.orm.Enrollment.where({
        studentId: peerId,
      })
        .select('classId')
        .all();
      const peerClassIds = peerEnrollment.map((e) => e.classId);
      if (!peerClassIds.length) return false;
      const owned = await this.prisma.orm.ClassRoom.where({
        schoolId: actor.schoolId,
      })
        .where((c) => c.id.in(peerClassIds))
        .where((c) => c.deletedAt.isNull())
        .where((c) =>
          or(
            c.teacherId.eq(actor.id),
            c.courses.some((course) =>
              and(course.teacherId.eq(actor.id), course.deletedAt.isNull()),
            ),
          ),
        )
        .select('id')
        .first();
      return !!owned;
    }

    return false;
  }

  async listConversations(
    actor: AuthUser,
    opts?: { limit?: number; offset?: number; q?: string },
  ) {
    if (actor.role !== Role.STUDENT && actor.role !== Role.TEACHER) {
      throw new ForbiddenException('Messaging is for students and teachers');
    }

    const limit = Math.min(Math.max(opts?.limit ?? 50, 1), 100);
    const offset = Math.max(opts?.offset ?? 0, 0);
    const empty = {
      conversations: [] as never[],
      total: 0,
      hasMore: false,
      limit,
      offset,
    };

    let base = this.prisma.orm.Conversation.where({
      schoolId: actor.schoolId,
    }).where((c) =>
      or(c.participantAId.eq(actor.id), c.participantBId.eq(actor.id)),
    );

    const needle = opts?.q?.trim();
    if (needle) {
      const like = `%${needle}%`;
      const matchingUsers = await this.prisma.orm.User.where({
        schoolId: actor.schoolId,
      })
        .where((u) =>
          or(
            u.firstName.like(like),
            u.lastName.like(like),
            u.email.like(like),
          ),
        )
        .select('id')
        .all();
      const peerIds = matchingUsers
        .map((u) => u.id)
        .filter((id) => id !== actor.id);
      if (!peerIds.length) return empty;
      base = base.where((c) =>
        or(
          and(c.participantAId.eq(actor.id), c.participantBId.in(peerIds)),
          and(c.participantBId.eq(actor.id), c.participantAId.in(peerIds)),
        ),
      );
    }

    const listQ = base
      .include('participantA', (u) => u.select(...userPublicFields))
      .include('participantB', (u) => u.select(...userPublicFields))
      .include('messages', (m) =>
        m
          .where((r) => r.hiddenAt.isNull())
          .orderBy((r) => r.createdAt.desc())
          .limit(1)
          .select('id', 'body', 'senderId', 'createdAt', 'readAt'),
      )
      .orderBy((c) => c.updatedAt.desc());

    const [countRow, rows] = await Promise.all([
      base.aggregate((a) => ({ n: a.count() })),
      listQ.limit(limit).offset(offset).all(),
    ]);
    const total = countRow.n;
    const conversations = rows.map((c) => {
      const peer =
        c.participantAId === actor.id ? c.participantB : c.participantA;
      const lastMessage = c.messages[0] ?? null;
      return {
        id: c.id,
        peer,
        lastMessage,
        updatedAt: c.updatedAt,
        createdAt: c.createdAt,
      };
    });
    return {
      conversations,
      total,
      hasMore: offset + conversations.length < total,
      limit,
      offset,
    };
  }

  async listMessages(
    conversationId: string,
    actor: AuthUser,
    opts?: { limit?: number; before?: string },
  ) {
    const conversation = await this.findOwnedConversation(conversationId, actor);

    const limit = Math.min(Math.max(opts?.limit ?? 50, 1), 100);
    let beforeDate: Date | undefined;
    if (opts?.before) {
      beforeDate = new Date(opts.before);
      if (Number.isNaN(beforeDate.getTime())) {
        throw new BadRequestException('Invalid before cursor');
      }
    }

    // Mark unread visible messages from peer as read (latest page only)
    if (!beforeDate) {
      await this.prisma.orm.Message.where({ conversationId })
        .where((m) => m.senderId.neq(actor.id))
        .where((m) => m.readAt.isNull())
        .where((m) => m.hiddenAt.isNull())
        .updateAndCount({ readAt: new Date() });
    }

    let q = this.prisma.orm.Message.where({ conversationId }).where((m) =>
      m.hiddenAt.isNull(),
    );
    if (beforeDate) {
      const before = beforeDate;
      q = q.where((m) => m.createdAt.lt(before));
    }

    // Fetch newest-first (+1) so we can page older via `before` without unbounded loads
    const rows = await q
      .orderBy((m) => m.createdAt.desc())
      .limit(limit + 1)
      .include('sender', (u) => u.select(...userPublicFields))
      .all();

    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    const messages = page.reverse();

    const peer =
      conversation.participantAId === actor.id
        ? conversation.participantB
        : conversation.participantA;

    return {
      id: conversation.id,
      peer,
      messages,
      hasMore,
      limit,
    };
  }

  async send(dto: SendMessageDto, actor: AuthUser) {
    if (actor.role !== Role.STUDENT && actor.role !== Role.TEACHER) {
      throw new ForbiddenException('Messaging is for students and teachers');
    }

    const body = dto.body.trim();
    if (!body) throw new BadRequestException('Message body required');
    await this.assertCleanBody(body, actor.schoolId);

    const peer = await this.assertCanMessage(actor, dto.recipientId);
    const [aId, bId] = orderedPair(actor.id, peer.id);
    const messageId = newId();

    const conversationId = await this.prisma.transaction(async (tx) => {
      let conversation = await tx.orm.Conversation.where({
        participantAId: aId,
        participantBId: bId,
      }).first();

      if (conversation && conversation.schoolId !== actor.schoolId) {
        throw new ForbiddenException('Not allowed to message this user');
      }

      if (!conversation) {
        try {
          conversation = await tx.orm.Conversation.create({
            id: newId(),
            schoolId: actor.schoolId,
            participantAId: aId,
            participantBId: bId,
          });
        } catch {
          // Concurrent first-message race on unique pair - re-fetch
          conversation = await tx.orm.Conversation.where({
            participantAId: aId,
            participantBId: bId,
          }).first();
          if (!conversation || conversation.schoolId !== actor.schoolId) {
            throw new ForbiddenException('Not allowed to message this user');
          }
        }
      }

      await tx.orm.Message.create({
        id: messageId,
        conversationId: conversation.id,
        senderId: actor.id,
        body,
      });

      // Touch conversation so updatedAt advances for thread ordering
      await tx.orm.Conversation.where({ id: conversation.id }).update({
        schoolId: conversation.schoolId,
      });

      return conversation.id;
    });

    const message = await this.prisma.orm.Message.where({ id: messageId })
      .include('sender', (u) => u.select(...userPublicFields))
      .first();
    if (!message) throw new NotFoundException('Message not found');

    return {
      conversationId,
      message,
      peer,
    };
  }

  async moderationList(query: MessageModerationQueryDto, actor: AuthUser) {
    if (!isAdminRole(actor.role)) throw new ForbiddenException();

    const limit = Math.min(
      Math.max(query.limit ?? query.take ?? 50, 1),
      100,
    );
    const offset = Math.max(query.offset ?? 0, 0);
    const empty = {
      messages: [] as never[],
      total: 0,
      hasMore: false,
      limit,
      offset,
    };
    const visibility = (query.visibility || 'all').toLowerCase() as
      | SchoolModerationVisibility
      | string;
    const q = query.q?.trim();

    let senderIds: string[] | undefined;
    let conversationIds: string[] | undefined;
    let bodyLike: string | undefined;

    if (q) {
      bodyLike = likeContains(q);
      const matchingUsers = await this.prisma.orm.User.where({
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
      senderIds = matchingUsers.map((u) => u.id);
      if (senderIds.length) {
        const matchingConvs = await this.prisma.orm.Conversation.where({
          schoolId: actor.schoolId,
        })
          .where((c) =>
            or(
              c.participantAId.in(senderIds!),
              c.participantBId.in(senderIds!),
            ),
          )
          .select('id')
          .all();
        conversationIds = matchingConvs.map((c) => c.id);
      }
    }

    // JOIN Conversation for school scope - no full-school conversation ID dump
    const { ids, total } = await messageIdsForSchool(this.prisma, {
      schoolId: actor.schoolId,
      take: limit,
      offset,
      visibility:
        visibility === 'hidden' || visibility === 'visible'
          ? visibility
          : 'all',
      from: query.from ? new Date(query.from) : undefined,
      to: query.to ? new Date(query.to) : undefined,
      bodyLike,
      senderIds,
      conversationIds,
    });
    if (ids.length === 0) return { ...empty, total };

    const rows = await this.prisma.orm.Message.where((m) => m.id.in(ids))
      .include('sender', (u) => u.select(...userPublicFields))
      .include('hiddenBy', (u) => u.select('id', 'firstName', 'lastName'))
      .include('conversation', (c) =>
        c
          .select('id')
          .include('participantA', (u) => u.select(...userPublicFields))
          .include('participantB', (u) => u.select(...userPublicFields)),
      )
      .all();

    const byId = new Map(rows.map((r) => [r.id, r]));
    const dict = await this.blockedWords.flatDictionary(actor.schoolId);

    const messages = ids
      .map((id) => byId.get(id))
      .filter((row): row is NonNullable<typeof row> => !!row)
      .map((row) => {
        const conv = row.conversation;
        const peer =
          conv && conv.participantA && conv.participantB
            ? row.senderId === conv.participantA.id
              ? conv.participantB
              : conv.participantA
            : null;
        const blockedHits = findBlockedWords(row.body, dict);
        return {
          id: row.id,
          body: row.body,
          createdAt: row.createdAt,
          readAt: row.readAt,
          hiddenAt: row.hiddenAt,
          sender: row.sender,
          peer,
          conversationId: conv?.id ?? row.conversationId,
          hiddenBy: row.hiddenBy,
          blockedHits,
          hasBlockedLanguage: blockedHits.length > 0,
        };
      });
    return {
      messages,
      total,
      hasMore: offset + messages.length < total,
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

  async setVisibility(id: string, hidden: boolean, actor: AuthUser) {
    if (!isAdminRole(actor.role)) throw new ForbiddenException();
    await this.assertMessageInSchool(id, actor.schoolId);
    await this.prisma.orm.Message.where({ id }).update(
      hidden
        ? { hiddenAt: new Date(), hiddenById: actor.id }
        : { hiddenAt: null, hiddenById: null },
    );
    const updated = await this.prisma.orm.Message.where({ id })
      .include('sender', (u) => u.select(...userPublicFields))
      .include('hiddenBy', (u) => u.select('id', 'firstName', 'lastName'))
      .include('conversation', (c) =>
        c
          .select('id')
          .include('participantA', (u) => u.select(...userPublicFields))
          .include('participantB', (u) => u.select(...userPublicFields)),
      )
      .first();
    if (!updated?.conversation?.participantA || !updated.conversation.participantB) {
      throw new NotFoundException('Message not found');
    }
    const peer =
      updated.senderId === updated.conversation.participantA.id
        ? updated.conversation.participantB
        : updated.conversation.participantA;
    return {
      id: updated.id,
      body: updated.body,
      createdAt: updated.createdAt,
      hiddenAt: updated.hiddenAt,
      sender: updated.sender,
      peer,
      conversationId: updated.conversation.id,
      hiddenBy: updated.hiddenBy,
    };
  }

  async remove(id: string, actor: AuthUser) {
    if (!isAdminRole(actor.role)) throw new ForbiddenException();
    await this.assertMessageInSchool(id, actor.schoolId);
    await this.prisma.orm.Message.where({ id }).delete();
    return { ok: true };
  }

  /** Ensure message belongs to actor's active school (prevents cross-branch IDOR). */
  private async assertMessageInSchool(id: string, schoolId: string) {
    const row = await this.prisma.orm.Message.where({ id })
      .include('conversation', (c) => c.select('schoolId'))
      .first();
    if (!row?.conversation || row.conversation.schoolId !== schoolId) {
      throw new NotFoundException('Message not found');
    }
  }

  private async findOwnedConversation(id: string, actor: AuthUser) {
    const conversation = await this.prisma.orm.Conversation.where({
      id,
      schoolId: actor.schoolId,
    })
      .where((c) =>
        or(c.participantAId.eq(actor.id), c.participantBId.eq(actor.id)),
      )
      .include('participantA', (u) => u.select(...userPublicFields))
      .include('participantB', (u) => u.select(...userPublicFields))
      .first();
    if (!conversation) throw new NotFoundException('Conversation not found');
    return conversation;
  }
}
