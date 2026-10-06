import { Role } from '@prisma/client';
import { MessagesService } from './messages.service';
import { AuthUser } from '../common/decorators';

describe('MessagesService listMessages pagination', () => {
  const student: AuthUser = {
    id: 'stu-1',
    email: 's@example.com',
    role: Role.STUDENT,
    schoolId: 'school-a',
    firstName: 'Stu',
    lastName: 'Dent',
  };

  const peer = {
    id: 'tea-1',
    firstName: 'Tea',
    lastName: 'Cher',
    email: 't@example.com',
    role: Role.TEACHER,
  };

  function makeMessages(n: number) {
    return Array.from({ length: n }, (_, i) => ({
      id: `m${i}`,
      conversationId: 'c1',
      senderId: peer.id,
      body: `msg ${i}`,
      createdAt: new Date(Date.UTC(2026, 0, 1, 0, i)),
      readAt: null,
      hiddenAt: null,
      sender: peer,
    }));
  }

  it('applies default limit and sets hasMore when more exist', async () => {
    const rows = makeMessages(51); // desc order from prisma mock
    const prisma = {
      conversation: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'c1',
          participantAId: student.id,
          participantBId: peer.id,
          participantA: {
            id: student.id,
            firstName: 'Stu',
            lastName: 'Dent',
            email: student.email,
            role: Role.STUDENT,
          },
          participantB: peer,
        }),
      },
      message: {
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
        findMany: jest.fn().mockResolvedValue(rows),
      },
    };
    const service = new MessagesService(prisma as never);

    const result = await service.listMessages('c1', student);

    expect(prisma.message.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        take: 51,
        orderBy: { createdAt: 'desc' },
      }),
    );
    expect(result.hasMore).toBe(true);
    expect(result.limit).toBe(50);
    expect(result.messages).toHaveLength(50);
  });

  it('respects custom limit and before cursor', async () => {
    const prisma = {
      conversation: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'c1',
          participantAId: student.id,
          participantBId: peer.id,
          participantA: {
            id: student.id,
            firstName: 'Stu',
            lastName: 'Dent',
            email: student.email,
            role: Role.STUDENT,
          },
          participantB: peer,
        }),
      },
      message: {
        updateMany: jest.fn(),
        findMany: jest.fn().mockResolvedValue(makeMessages(2)),
      },
    };
    const service = new MessagesService(prisma as never);
    const before = '2026-01-02T00:00:00.000Z';

    const result = await service.listMessages('c1', student, {
      limit: 2,
      before,
    });

    expect(prisma.message.updateMany).not.toHaveBeenCalled();
    expect(prisma.message.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        take: 3,
        where: expect.objectContaining({
          createdAt: { lt: new Date(before) },
        }),
      }),
    );
    expect(result.hasMore).toBe(false);
    expect(result.limit).toBe(2);
  });
});
