import { beforeEach, describe, expect, it, vi } from 'vitest';

const queryPlan = vi.fn();

function makeSqlTable(name: string) {
  const state: Record<string, unknown> = { table: name };
  const chain: Record<string, unknown> = {};
  const self = () => chain;
  for (const m of [
    'innerJoin',
    'select',
    'where',
    'orderBy',
    'limit',
    'offset',
    'build',
  ]) {
    chain[m] = vi.fn((...args: unknown[]) => {
      state[m] = args;
      return m === 'build' ? { plan: name, state: { ...state } } : chain;
    });
  }
  return chain;
}

vi.mock('./prisma.service.js', () => ({}));

import {
  commentIdsForSchool,
  countCommentsSinceForSchool,
  countMessagesSinceForSchool,
  messageIdsForSchool,
} from './query-helpers.js';

describe('school-scope SQL helpers (no ID dumps)', () => {
  const Message = makeSqlTable('Message');
  const Conversation = makeSqlTable('Conversation');
  const Comment = makeSqlTable('Comment');
  const User = makeSqlTable('User');

  const prisma = {
    sql: { Message, Conversation, Comment, User },
    queryPlan,
  };

  beforeEach(() => {
    queryPlan.mockReset();
    for (const t of [Message, Conversation, Comment, User]) {
      for (const m of Object.keys(t)) {
        (t[m] as ReturnType<typeof vi.fn>).mockClear?.();
      }
    }
  });

  it('countMessagesSinceForSchool joins Conversation and aggregates', async () => {
    queryPlan.mockResolvedValueOnce([{ n: 7 }]);
    const n = await countMessagesSinceForSchool(
      prisma as never,
      'school-a',
      new Date('2026-10-27T00:00:00Z'),
    );
    expect(n).toBe(7);
    expect(Message.innerJoin).toHaveBeenCalled();
    expect(Message.select).toHaveBeenCalled();
    expect(queryPlan).toHaveBeenCalledTimes(1);
  });

  it('countCommentsSinceForSchool joins User and aggregates', async () => {
    queryPlan.mockResolvedValueOnce([{ n: 3 }]);
    const n = await countCommentsSinceForSchool(
      prisma as never,
      'school-a',
      new Date('2026-10-27T00:00:00Z'),
    );
    expect(n).toBe(3);
    expect(Comment.innerJoin).toHaveBeenCalled();
    expect(queryPlan).toHaveBeenCalledTimes(1);
  });

  it('messageIdsForSchool returns joined ids without Conversation.all', async () => {
    queryPlan
      .mockResolvedValueOnce([{ id: 'm1' }, { id: 'm2' }])
      .mockResolvedValueOnce([{ n: 2 }]);
    const result = await messageIdsForSchool(prisma as never, {
      schoolId: 'school-a',
      take: 50,
      offset: 10,
      visibility: 'visible',
    });
    expect(result).toEqual({ ids: ['m1', 'm2'], total: 2 });
    expect(Message.innerJoin).toHaveBeenCalled();
    expect(Message.orderBy).toHaveBeenCalled();
    expect(Message.limit).toHaveBeenCalledWith(50);
    expect(Message.offset).toHaveBeenCalledWith(10);
  });

  it('commentIdsForSchool returns joined ids without User.all', async () => {
    queryPlan
      .mockResolvedValueOnce([{ id: 'c1' }])
      .mockResolvedValueOnce([{ n: 1 }]);
    const result = await commentIdsForSchool(prisma as never, {
      schoolId: 'school-a',
      take: 25,
      offset: 5,
      visibility: 'hidden',
      bodyLike: '%spam%',
    });
    expect(result).toEqual({ ids: ['c1'], total: 1 });
    expect(Comment.innerJoin).toHaveBeenCalled();
    expect(Comment.limit).toHaveBeenCalledWith(25);
    expect(Comment.offset).toHaveBeenCalledWith(5);
  });
});
