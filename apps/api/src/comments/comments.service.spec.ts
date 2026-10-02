import { NotFoundException } from '@nestjs/common';
import { CommentTargetType, Role } from '@prisma/client';
import { CommentsService } from './comments.service';
import { AuthUser } from '../common/decorators';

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
    const prisma = {
      comment: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'c1',
          authorId: 'user-b',
          targetType: CommentTargetType.ASSIGNMENT,
          targetId: 'asg-b',
          body: 'hi',
        }),
        update: jest.fn(),
      },
      assignment: {
        findFirst: jest.fn().mockResolvedValue({ id: 'asg-b', classId: 'class-b' }),
      },
      classRoom: {
        findFirst: jest.fn().mockResolvedValue(null),
      },
    };
    const service = new CommentsService(prisma as never);

    await expect(
      service.update('c1', { body: 'edited' }, adminA),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(prisma.comment.update).not.toHaveBeenCalled();
  });

  it('rejects admin delete when comment target is in another school', async () => {
    const prisma = {
      comment: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'c1',
          authorId: 'user-b',
          targetType: CommentTargetType.ASSIGNMENT,
          targetId: 'asg-b',
          body: 'hi',
        }),
        delete: jest.fn(),
      },
      assignment: {
        findFirst: jest.fn().mockResolvedValue({ id: 'asg-b', classId: 'class-b' }),
      },
      classRoom: {
        findFirst: jest.fn().mockResolvedValue(null),
      },
    };
    const service = new CommentsService(prisma as never);

    await expect(service.remove('c1', adminA)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(prisma.comment.delete).not.toHaveBeenCalled();
  });

  it('allows admin update when comment target is in their school', async () => {
    const prisma = {
      comment: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'c1',
          authorId: 'user-a',
          targetType: CommentTargetType.ASSIGNMENT,
          targetId: 'asg-a',
          body: 'hi',
        }),
        update: jest.fn().mockResolvedValue({
          id: 'c1',
          body: 'edited',
          author: { id: 'user-a', firstName: 'U', lastName: 'A', role: Role.STUDENT },
        }),
      },
      assignment: {
        findFirst: jest.fn().mockResolvedValue({ id: 'asg-a', classId: 'class-a' }),
      },
      classRoom: {
        findFirst: jest.fn().mockResolvedValue({ id: 'class-a', schoolId: 'school-a' }),
      },
    };
    const service = new CommentsService(prisma as never);

    await service.update('c1', { body: 'edited' }, adminA);

    expect(prisma.comment.update).toHaveBeenCalled();
  });
});
