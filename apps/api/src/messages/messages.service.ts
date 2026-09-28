import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from '../common/decorators';
import { teacherOwnsClassOrCourse } from '../common/teacher-access';
import { SendMessageDto } from './dto';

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

  async listMessages(conversationId: string, actor: AuthUser) {
    const conversation = await this.findOwnedConversation(conversationId, actor);

    // Mark unread messages from peer as read
    await this.prisma.message.updateMany({
      where: {
        conversationId,
        senderId: { not: actor.id },
        readAt: null,
      },
      data: { readAt: new Date() },
    });

    const messages = await this.prisma.message.findMany({
      where: { conversationId },
      orderBy: { createdAt: 'asc' },
      include: {
        sender: { select: userPublicSelect },
      },
    });

    const peer =
      conversation.participantAId === actor.id
        ? conversation.participantB
        : conversation.participantA;

    return {
      id: conversation.id,
      peer,
      messages,
    };
  }

  async send(dto: SendMessageDto, actor: AuthUser) {
    if (actor.role !== Role.STUDENT && actor.role !== Role.TEACHER) {
      throw new ForbiddenException('Messaging is for students and teachers');
    }

    const body = dto.body.trim();
    if (!body) throw new BadRequestException('Message body required');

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
