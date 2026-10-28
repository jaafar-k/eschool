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
    'offset',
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

describe('MessagesService contacts pagination', () => {
  const student: AuthUser = {
    id: 'stu-1',
    email: 's@example.com',
    role: Role.STUDENT,
    schoolId: 'school-a',
    firstName: 'Stu',
    lastName: 'Dent',
  };

  function classmate(i: number) {
    return {
      studentId: `peer-${i}`,
      classId: 'class-1',
      student: {
        id: `peer-${i}`,
        firstName: `Peer`,
        lastName: `${String(i).padStart(2, '0')}`,
        email: `peer${i}@example.com`,
        role: Role.STUDENT,
        deletedAt: null,
      },
    };
  }

  it('pages contacts and sets hasMore', async () => {
    const myEnrollments = makeChain({
      all: vi.fn().mockResolvedValue([{ classId: 'class-1' }]),
    });
    const classes = makeChain({
      all: vi.fn().mockResolvedValue([
        {
          id: 'class-1',
          teacher: {
            id: 'tea-1',
            firstName: 'Tea',
            lastName: 'Cher',
            email: 't@example.com',
            role: Role.TEACHER,
            deletedAt: null,
          },
          courses: [],
        },
      ]),
    });
    // First Enrollment.where is my enrollments; second is classmates
    let enrollmentCalls = 0;
    const Enrollment = {
      where: vi.fn(() => {
        enrollmentCalls += 1;
        return enrollmentCalls === 1
          ? myEnrollments
          : makeChain({
              all: vi
                .fn()
                .mockResolvedValue(
                  Array.from({ length: 60 }, (_, i) => classmate(i)),
                ),
            });
      }),
    };
    const ClassRoom = { where: vi.fn(() => classes) };
    const prisma = { orm: { Enrollment, ClassRoom } };
    const blocked = {
      flatDictionary: vi.fn().mockResolvedValue([]),
      catalogForSchool: vi.fn(),
      addWord: vi.fn(),
      removeWord: vi.fn(),
    };
    const service = new MessagesService(prisma as never, blocked as never);

    const first = await service.contacts(student, { limit: 50, offset: 0 });
    expect(first.contacts).toHaveLength(50);
    expect(first.hasMore).toBe(true);
    expect(first.limit).toBe(50);

    const second = await service.contacts(student, { limit: 50, offset: 50 });
    // 60 classmates + 1 teacher = 61 total → second page has 11
    expect(second.contacts).toHaveLength(11);
    expect(second.hasMore).toBe(false);
  });

  it('filters by q before paging', async () => {
    const myEnrollments = makeChain({
      all: vi.fn().mockResolvedValue([{ classId: 'class-1' }]),
    });
    const classes = makeChain({
      all: vi.fn().mockResolvedValue([
        { id: 'class-1', teacher: null, courses: [] },
      ]),
    });
    let enrollmentCalls = 0;
    const Enrollment = {
      where: vi.fn(() => {
        enrollmentCalls += 1;
        return enrollmentCalls === 1
          ? myEnrollments
          : makeChain({
              all: vi.fn().mockResolvedValue([
                classmate(1),
                {
                  ...classmate(2),
                  student: {
                    ...classmate(2).student,
                    firstName: 'Ada',
                    lastName: 'Lovelace',
                    email: 'ada@example.com',
                  },
                },
              ]),
            });
      }),
    };
    const prisma = {
      orm: { Enrollment, ClassRoom: { where: vi.fn(() => classes) } },
    };
    const blocked = {
      flatDictionary: vi.fn().mockResolvedValue([]),
      catalogForSchool: vi.fn(),
      addWord: vi.fn(),
      removeWord: vi.fn(),
    };
    const service = new MessagesService(prisma as never, blocked as never);

    const result = await service.contacts(student, { q: 'ada', limit: 50 });
    expect(result.contacts).toHaveLength(1);
    expect(result.contacts[0]?.firstName).toBe('Ada');
    expect(result.hasMore).toBe(false);
  });
});

