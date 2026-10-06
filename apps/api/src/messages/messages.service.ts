import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { or } from '@prisma/orm-sqlite/orm-client';
import { Role } from '../prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { newId } from '../prisma/ids.js';
import { AuthUser } from '../common/decorators.js';
import { isAdminRole } from '../common/roles.js';
import {
  blockedWordsByLang,
  findBlockedWords,
} from '../common/blocked-words.js';
import {
  MessageModerationQueryDto,
  SendMessageDto,
} from './dto.js';

const userPublicFields = [
  'id',
  'firstName',
  'lastName',
  'email',
  'role',
] as const;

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
  constructor(private prisma: PrismaService) {}

  private assertCleanBody(body: string) {
    const hits = findBlockedWords(body);
    if (hits.length === 0) return;
    throw new BadRequestException({
      message: 'Message blocked: inappropriate language detected',
      blockedWords: hits.slice(0, 5),
      code: 'BLOCKED_LANGUAGE',
    });
  }

  /** Eligible 1:1 recipients for the current user (school-scoped). */
  async contacts(actor: AuthUser): Promise<ContactUser[]> {
    if (actor.role === Role.STUDENT) {
      return this.contactsForStudent(actor);
    }
    if (actor.role === Role.TEACHER) {
      return this.contactsForTeacher(actor);
    }
    throw new ForbiddenException('Messaging is for students and teachers');
  }

  private async contactsForStudent(actor: AuthUser): Promise<ContactUser[]> {
    const enrollments = await this.prisma.orm.Enrollment.where({
      studentId: actor.id,
    })
      .select('classId')
      .all();
    const classIds = enrollments.map((e) => e.classId);
    if (!classIds.length) return [];

    const classmateEnrollments = await this.prisma.orm.Enrollment.where((e) =>
      e.classId.in(classIds),
    )
      .where((e) => e.studentId.neq(actor.id))
      .include('student', (s) => s.select(...userPublicFields))
      .all();

    const classes = await this.prisma.orm.ClassRoom.where((c) =>
      c.id.in(classIds),
    )
      .where({ schoolId: actor.schoolId })
      .include('teacher', (t) => t.select(...userPublicFields))
      .include('courses', (course) =>
        course.include('teacher', (t) => t.select(...userPublicFields)),
      )
      .all();

    const byId = new Map<string, ContactUser>();

    for (const e of classmateEnrollments) {
      if (!e.student) continue;
      byId.set(e.student.id, {
        ...(e.student as ContactUser),
        reason: 'classmate',
      });
    }
    for (const cls of classes) {
      if (cls.teacher) {
        byId.set(cls.teacher.id, {
          ...(cls.teacher as ContactUser),
          reason: 'homeroom',
        });
      }
      for (const course of cls.courses) {
        if (!course.teacher) continue;
        const existing = byId.get(course.teacher.id);
        byId.set(course.teacher.id, {
          ...(course.teacher as ContactUser),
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
      .where((c) =>
        or(
          c.teacherId.eq(actor.id),
          c.courses.some((course) => course.teacherId.eq(actor.id)),
        ),
      )
      .include('enrollments', (e) =>
        e.include('student', (s) => s.select(...userPublicFields)),
      )
      .all();

    const byId = new Map<string, ContactUser>();

    for (const cls of classes) {
      for (const e of cls.enrollments) {
        if (!e.student) continue;
        byId.set(e.student.id, {
          ...(e.student as ContactUser),
          reason: 'student',
        });
      }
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
      .select(...userPublicFields)
      .first();
    if (!peer) throw new NotFoundException('User not found');

    const contacts = await this.contacts(actor);
    if (!contacts.some((c) => c.id === peerId)) {
      throw new ForbiddenException('Not allowed to message this user');
    }
    return peer;
  }

  async listConversations(actor: AuthUser) {
    if (actor.role !== Role.STUDENT && actor.role !== Role.TEACHER) {
      throw new ForbiddenException('Messaging is for students and teachers');
    }

    const conversations = await this.prisma.orm.Conversation.where({
      schoolId: actor.schoolId,
    })
      .where((c) =>
        or(c.participantAId.eq(actor.id), c.participantBId.eq(actor.id)),
      )
      .include('participantA', (u) => u.select(...userPublicFields))
      .include('participantB', (u) => u.select(...userPublicFields))
      .include('messages', (m) =>
        m
          .where((r) => r.hiddenAt.isNull())
          .orderBy((r) => r.createdAt.desc())
          .limit(1)
          .select('id', 'body', 'senderId', 'createdAt', 'readAt'),
      )
      .orderBy((c) => c.updatedAt.desc())
      .all();

    return conversations.map((c) => {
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
    this.assertCleanBody(body);

    const peer = await this.assertCanMessage(actor, dto.recipientId);
    const [aId, bId] = orderedPair(actor.id, peer.id);

    let conversation = await this.prisma.orm.Conversation.where({
      participantAId: aId,
      participantBId: bId,
    }).first();

    // Reject cross-school thread reuse if participants somehow share ids across schools
    if (conversation && conversation.schoolId !== actor.schoolId) {
      throw new ForbiddenException('Not allowed to message this user');
    }

    if (!conversation) {
      conversation = await this.prisma.orm.Conversation.create({
        id: newId(),
        schoolId: actor.schoolId,
        participantAId: aId,
        participantBId: bId,
      });
    }

    const created = await this.prisma.orm.Message.create({
      id: newId(),
      conversationId: conversation.id,
      senderId: actor.id,
      body,
    });

    const message = await this.prisma.orm.Message.where({ id: created.id })
      .include('sender', (u) => u.select(...userPublicFields))
      .first();
    if (!message) throw new NotFoundException('Message not found');

    // Touch conversation so updatedAt (temporal) advances for thread ordering
    await this.prisma.orm.Conversation.where({ id: conversation.id }).update({
      schoolId: conversation.schoolId,
    });

    return {
      conversationId: conversation.id,
      message,
      peer,
    };
  }

  async moderationList(query: MessageModerationQueryDto, actor: AuthUser) {
    if (!isAdminRole(actor.role)) throw new ForbiddenException();

    const take = query.take ?? 100;
    const visibility = (query.visibility || 'all').toLowerCase();
    const q = query.q?.trim();

    // Resolve school conversation IDs first — to-one conversation fields are Orderable-only
    const schoolConversations = await this.prisma.orm.Conversation.where({
      schoolId: actor.schoolId,
    })
      .select('id')
      .all();
    const conversationIds = schoolConversations.map((c) => c.id);
    if (conversationIds.length === 0) return [];

    let chain = this.prisma.orm.Message.where((m) =>
      m.conversationId.in(conversationIds),
    );

    if (visibility === 'hidden') {
      chain = chain.where((m) => m.hiddenAt.isNotNull());
    } else if (visibility === 'visible') {
      chain = chain.where((m) => m.hiddenAt.isNull());
    }

    if (query.from) {
      const from = new Date(query.from);
      chain = chain.where((m) => m.createdAt.gte(from));
    }
    if (query.to) {
      const to = new Date(query.to);
      chain = chain.where((m) => m.createdAt.lte(to));
    }

    if (q) {
      const pattern = likeContains(q);
      const matchingUsers = await this.prisma.orm.User.where({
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
      const userIds = matchingUsers.map((u) => u.id);
      const matchingConvs =
        userIds.length === 0
          ? []
          : await this.prisma.orm.Conversation.where({
              schoolId: actor.schoolId,
            })
              .where((c) =>
                or(
                  c.participantAId.in(userIds),
                  c.participantBId.in(userIds),
                ),
              )
              .select('id')
              .all();
      const matchConvIds = matchingConvs.map((c) => c.id);
      chain = chain.where((m) =>
        or(
          m.body.like(pattern),
          ...(userIds.length ? [m.senderId.in(userIds)] : []),
          ...(matchConvIds.length
            ? [m.conversationId.in(matchConvIds)]
            : []),
        ),
      );
    }

    const rows = await chain
      .include('sender', (u) => u.select(...userPublicFields))
      .include('hiddenBy', (u) => u.select('id', 'firstName', 'lastName'))
      .include('conversation', (c) =>
        c
          .select('id')
          .include('participantA', (u) => u.select(...userPublicFields))
          .include('participantB', (u) => u.select(...userPublicFields)),
      )
      .orderBy((m) => m.createdAt.desc())
      .limit(take)
      .all();

    return rows.map((row) => {
      const conv = row.conversation;
      const peer =
        conv && conv.participantA && conv.participantB
          ? row.senderId === conv.participantA.id
            ? conv.participantB
            : conv.participantA
          : null;
      const blockedHits = findBlockedWords(row.body);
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
  }

  blockedWordsCatalog() {
    return blockedWordsByLang();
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
