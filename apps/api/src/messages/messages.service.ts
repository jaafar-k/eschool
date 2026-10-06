import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from '../common/decorators';
import { isAdminRole } from '../common/roles';
import { teacherOwnsClassOrCourse } from '../common/teacher-access';
import {
  blockedWordsByLang,
  findBlockedWords,
} from '../common/blocked-words';
import {
  MessageModerationQueryDto,
  SendMessageDto,
} from './dto';

const userPublicSelect = {
  id: true,
  firstName: true,
  lastName: true,
  email: true,
  role: true,
} as const;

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
    const enrollments = await this.prisma.enrollment.findMany({
      where: { studentId: actor.id },
      select: { classId: true },
    });
    const classIds = enrollments.map((e) => e.classId);
    if (!classIds.length) return [];

    // Classmates: other students sharing any enrolled class
    const classmateEnrollments = await this.prisma.enrollment.findMany({
      where: {
        classId: { in: classIds },
        studentId: { not: actor.id },
      },
      select: {
        student: { select: userPublicSelect },
      },
    });

    // Teachers: course teachers + homeroom teachers of enrolled classes
    const classes = await this.prisma.classRoom.findMany({
      where: { id: { in: classIds }, schoolId: actor.schoolId },
      select: {
        teacher: { select: userPublicSelect },
        courses: {
          select: {
            teacher: { select: userPublicSelect },
          },
        },
      },
    });

    const byId = new Map<string, ContactUser>();

    for (const e of classmateEnrollments) {
      byId.set(e.student.id, { ...e.student, reason: 'classmate' });
    }
    for (const cls of classes) {
      if (cls.teacher) {
        byId.set(cls.teacher.id, { ...cls.teacher, reason: 'homeroom' });
      }
      for (const course of cls.courses) {
        const existing = byId.get(course.teacher.id);
        byId.set(course.teacher.id, {
          ...course.teacher,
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
    const classes = await this.prisma.classRoom.findMany({
      where: {
        schoolId: actor.schoolId,
        ...teacherOwnsClassOrCourse(actor.id),
      },
      select: {
        enrollments: {
          select: {
            student: { select: userPublicSelect },
          },
        },
      },
    });

    const byId = new Map<string, ContactUser>();

    for (const cls of classes) {
      for (const e of cls.enrollments) {
        byId.set(e.student.id, { ...e.student, reason: 'student' });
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
    const peer = await this.prisma.user.findFirst({
      where: { id: peerId, schoolId: actor.schoolId },
      select: userPublicSelect,
    });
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

    const conversations = await this.prisma.conversation.findMany({
      where: {
        schoolId: actor.schoolId,
        OR: [
          { participantAId: actor.id },
          { participantBId: actor.id },
        ],
      },
      include: {
        participantA: { select: userPublicSelect },
        participantB: { select: userPublicSelect },
        messages: {
          where: { hiddenAt: null },
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: {
            id: true,
            body: true,
            senderId: true,
            createdAt: true,
            readAt: true,
          },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });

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
      await this.prisma.message.updateMany({
        where: {
          conversationId,
          senderId: { not: actor.id },
          readAt: null,
          hiddenAt: null,
        },
        data: { readAt: new Date() },
      });
    }

    // Fetch newest-first (+1) so we can page older via `before` without unbounded loads
    const rows = await this.prisma.message.findMany({
      where: {
        conversationId,
        hiddenAt: null,
        ...(beforeDate ? { createdAt: { lt: beforeDate } } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: limit + 1,
      include: {
        sender: { select: userPublicSelect },
      },
    });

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

    let conversation = await this.prisma.conversation.findUnique({
      where: {
        participantAId_participantBId: {
          participantAId: aId,
          participantBId: bId,
        },
      },
    });

    // Reject cross-school thread reuse if participants somehow share ids across schools
    if (conversation && conversation.schoolId !== actor.schoolId) {
      throw new ForbiddenException('Not allowed to message this user');
    }

    if (!conversation) {
      conversation = await this.prisma.conversation.create({
        data: {
          schoolId: actor.schoolId,
          participantAId: aId,
          participantBId: bId,
        },
      });
    }

    const message = await this.prisma.message.create({
      data: {
        conversationId: conversation.id,
        senderId: actor.id,
        body,
      },
      include: {
        sender: { select: userPublicSelect },
      },
    });

    await this.prisma.conversation.update({
      where: { id: conversation.id },
      data: { updatedAt: new Date() },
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

    const where: Prisma.MessageWhereInput = {
      conversation: { schoolId: actor.schoolId },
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
              { sender: { firstName: { contains: q } } },
              { sender: { lastName: { contains: q } } },
              { sender: { email: { contains: q } } },
              {
                conversation: {
                  participantA: { firstName: { contains: q } },
                },
              },
              {
                conversation: {
                  participantA: { lastName: { contains: q } },
                },
              },
              {
                conversation: {
                  participantB: { firstName: { contains: q } },
                },
              },
              {
                conversation: {
                  participantB: { lastName: { contains: q } },
                },
              },
            ],
          }
        : {}),
    };

    const rows = await this.prisma.message.findMany({
      where,
      include: {
        sender: { select: userPublicSelect },
        hiddenBy: {
          select: { id: true, firstName: true, lastName: true },
        },
        conversation: {
          select: {
            id: true,
            participantA: { select: userPublicSelect },
            participantB: { select: userPublicSelect },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take,
    });

    return rows.map((row) => {
      const peer =
        row.senderId === row.conversation.participantA.id
          ? row.conversation.participantB
          : row.conversation.participantA;
      const blockedHits = findBlockedWords(row.body);
      return {
        id: row.id,
        body: row.body,
        createdAt: row.createdAt,
        readAt: row.readAt,
        hiddenAt: row.hiddenAt,
        sender: row.sender,
        peer,
        conversationId: row.conversation.id,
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
    const updated = await this.prisma.message.update({
      where: { id },
      data: hidden
        ? { hiddenAt: new Date(), hiddenById: actor.id }
        : { hiddenAt: null, hiddenById: null },
      include: {
        sender: { select: userPublicSelect },
        hiddenBy: {
          select: { id: true, firstName: true, lastName: true },
        },
        conversation: {
          select: {
            id: true,
            participantA: { select: userPublicSelect },
            participantB: { select: userPublicSelect },
          },
        },
      },
    });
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
    await this.prisma.message.delete({ where: { id } });
    return { ok: true };
  }

  /** Ensure message belongs to actor's active school (prevents cross-branch IDOR). */
  private async assertMessageInSchool(id: string, schoolId: string) {
    const row = await this.prisma.message.findFirst({
      where: { id, conversation: { schoolId } },
      select: { id: true },
    });
    if (!row) throw new NotFoundException('Message not found');
  }

  private async findOwnedConversation(id: string, actor: AuthUser) {
    const conversation = await this.prisma.conversation.findFirst({
      where: {
        id,
        schoolId: actor.schoolId,
        OR: [
          { participantAId: actor.id },
          { participantBId: actor.id },
        ],
      },
      include: {
        participantA: { select: userPublicSelect },
        participantB: { select: userPublicSelect },
      },
    });
    if (!conversation) throw new NotFoundException('Conversation not found');
    return conversation;
  }
}
