import { NotFoundException } from '@nestjs/common';
import { CommentTargetType, Role } from '../prisma/enums.js';
import { CommentsService } from './comments.service.js';
import { AuthUser } from '../common/decorators.js';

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
  chain.aggregate = vi.fn().mockResolvedValue({ n: 0 });
  chain.create = vi.fn().mockResolvedValue({});
  chain.update = vi.fn().mockResolvedValue({});
  chain.delete = vi.fn().mockResolvedValue({});
  Object.assign(chain, terminals);
  return chain;
}

describe('CommentsService admin mutation school scoping (H6)', () => {
  const adminA: AuthUser = {
    id: 'admin-a',
    email: 'a@example.com',
    role: Role.ADMIN,
    schoolId: 'school-a',
    firstName: 'Ada',
    lastName: 'Min',
  };

  it('rejects admin update when comment target is in another school', async () => {
    const comment = makeChain({
      first: vi.fn().mockResolvedValue({
        id: 'c1',
        authorId: 'user-b',
        targetType: CommentTargetType.ASSIGNMENT,
        targetId: 'asg-b',
        body: 'hi',
      }),
      update: vi.fn(),
    });
    const assignment = makeChain({
      first: vi.fn().mockResolvedValue({ id: 'asg-b', classId: 'class-b' }),
    });
    const classRoom = makeChain({
      first: vi.fn().mockResolvedValue(null),
    });
    const prisma = {
      orm: {
        Comment: comment,
        Assignment: assignment,
        ClassRoom: classRoom,
      },
    };
    const blocked = {
      flatDictionary: vi.fn().mockResolvedValue([]),
      catalogForSchool: vi.fn(),
      addWord: vi.fn(),
      removeWord: vi.fn(),
    };
    const service = new CommentsService(prisma as never, blocked as never);

    await expect(
      service.update('c1', { body: 'edited' }, adminA),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(comment.update).not.toHaveBeenCalled();
  });

  it('rejects admin delete when comment target is in another school', async () => {
    const comment = makeChain({
      first: vi.fn().mockResolvedValue({
        id: 'c1',
        authorId: 'user-b',
        targetType: CommentTargetType.ASSIGNMENT,
        targetId: 'asg-b',
        body: 'hi',
      }),
      delete: vi.fn(),
    });
    const assignment = makeChain({
      first: vi.fn().mockResolvedValue({ id: 'asg-b', classId: 'class-b' }),
    });
    const classRoom = makeChain({
      first: vi.fn().mockResolvedValue(null),
    });
    const prisma = {
      orm: {
        Comment: comment,
        Assignment: assignment,
        ClassRoom: classRoom,
      },
    };
    const blocked = {
      flatDictionary: vi.fn().mockResolvedValue([]),
      catalogForSchool: vi.fn(),
      addWord: vi.fn(),
      removeWord: vi.fn(),
    };
    const service = new CommentsService(prisma as never, blocked as never);

    await expect(service.remove('c1', adminA)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(comment.delete).not.toHaveBeenCalled();
  });

  it('allows admin update when comment target is in their school', async () => {
    const comment = makeChain({
      first: vi.fn().mockResolvedValue({
        id: 'c1',
        authorId: 'user-a',
        targetType: CommentTargetType.ASSIGNMENT,
        targetId: 'asg-a',
        body: 'hi',
      }),
      update: vi.fn().mockResolvedValue({}),
      firstOrThrow: vi.fn().mockResolvedValue({
        id: 'c1',
        body: 'edited',
        author: {
          id: 'user-a',
          firstName: 'U',
          lastName: 'A',
          role: Role.STUDENT,
        },
      }),
    });
    const assignment = makeChain({
      first: vi.fn().mockResolvedValue({ id: 'asg-a', classId: 'class-a' }),
    });
    const classRoom = makeChain({
      first: vi
        .fn()
        .mockResolvedValue({ id: 'class-a', schoolId: 'school-a' }),
    });
    const prisma = {
      orm: {
        Comment: comment,
        Assignment: assignment,
        ClassRoom: classRoom,
      },
    };
    const blocked = {
      flatDictionary: vi.fn().mockResolvedValue([]),
      catalogForSchool: vi.fn(),
      addWord: vi.fn(),
      removeWord: vi.fn(),
    };
    const service = new CommentsService(prisma as never, blocked as never);

    await service.update('c1', { body: 'edited' }, adminA);

    expect(comment.update).toHaveBeenCalled();
  });
});
