import { Role } from '../prisma/enums.js';
import { MessagesService } from './messages.service.js';
import { AuthUser } from '../common/decorators.js';

/** Chainable ORM collection mock - methods return `this` until a terminal. */
function makeChain(terminals: Record<string, unknown> = {}) {
  const chain: Record<string, unknown> = {};
  const self = () => chain;
  for (const m of [
    'where',
    'include',
    'select',
    'orderBy',
    'limit',
    'groupBy',
  ]) {
    chain[m] = vi.fn(self);
  }
  chain.first = vi.fn().mockResolvedValue(null);
  chain.firstOrThrow = vi.fn().mockResolvedValue(null);
  chain.all = vi.fn().mockResolvedValue([]);
  chain.create = vi.fn().mockResolvedValue({});
  chain.update = vi.fn().mockResolvedValue({});
  chain.updateAndCount = vi.fn().mockResolvedValue(0);
  chain.delete = vi.fn().mockResolvedValue({});
  chain.aggregate = vi.fn().mockResolvedValue({ n: 0 });
  Object.assign(chain, terminals);
  return chain;
}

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
    const conversation = makeChain({
      first: vi.fn().mockResolvedValue({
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
    });
    const message = makeChain({
      all: vi.fn().mockResolvedValue(rows),
      updateAndCount: vi.fn().mockResolvedValue(0),
    });
    const prisma = { orm: { Conversation: conversation, Message: message } };
    const blocked = {
      flatDictionary: vi.fn().mockResolvedValue([]),
      catalogForSchool: vi.fn(),
      addWord: vi.fn(),
      removeWord: vi.fn(),
    };
    const service = new MessagesService(prisma as never, blocked as never);

    const result = await service.listMessages('c1', student);

    expect(message.limit).toHaveBeenCalledWith(51);
    expect(message.orderBy).toHaveBeenCalled();
    expect(result.hasMore).toBe(true);
    expect(result.limit).toBe(50);
    expect(result.messages).toHaveLength(50);
  });

  it('respects custom limit and before cursor', async () => {
    const conversation = makeChain({
      first: vi.fn().mockResolvedValue({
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
    });
    const message = makeChain({
      all: vi.fn().mockResolvedValue(makeMessages(2)),
      updateAndCount: vi.fn(),
    });
    const prisma = { orm: { Conversation: conversation, Message: message } };
    const blocked = {
      flatDictionary: vi.fn().mockResolvedValue([]),
      catalogForSchool: vi.fn(),
      addWord: vi.fn(),
      removeWord: vi.fn(),
    };
    const service = new MessagesService(prisma as never, blocked as never);
    const before = '2026-01-02T00:00:00.000Z';

    const result = await service.listMessages('c1', student, {
      limit: 2,
      before,
    });

    expect(message.updateAndCount).not.toHaveBeenCalled();
    expect(message.limit).toHaveBeenCalledWith(3);
    expect(message.where).toHaveBeenCalled();
    expect(result.hasMore).toBe(false);
    expect(result.limit).toBe(2);
  });
});
