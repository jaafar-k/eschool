import { NotFoundException } from '@nestjs/common';
import { AttachmentTargetType, Role } from '@prisma/client';
import { AttachmentsService } from './attachments.service';
import { AuthUser } from '../common/decorators';

describe('AttachmentsService admin delete school scoping (H6)', () => {
  const adminA: AuthUser = {
    id: 'admin-a',
    email: 'a@example.com',
    role: Role.ADMIN,
    schoolId: 'school-a',
    firstName: 'Ada',
    lastName: 'Min',
  };

  it('rejects admin delete when attachment target is in another school', async () => {
    const prisma = {
      attachment: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'att-1',
          uploaderId: 'other',
          targetType: AttachmentTargetType.ASSIGNMENT,
          targetId: 'asg-1',
          storedName: 'file.bin',
          deletedAt: null,
        }),
        update: jest.fn(),
      },
      assignment: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'asg-1',
          classId: 'class-b',
        }),
      },
      classRoom: {
        findFirst: jest.fn().mockResolvedValue(null), // not in school-a
      },
    };
    const service = new AttachmentsService(prisma as never);

    await expect(service.remove('att-1', adminA)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(prisma.attachment.update).not.toHaveBeenCalled();
  });

  it('allows admin delete when attachment target is in their school', async () => {
    const prisma = {
      attachment: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'att-1',
          uploaderId: 'other',
          targetType: AttachmentTargetType.ASSIGNMENT,
          targetId: 'asg-1',
          storedName: 'missing-on-disk.bin',
          deletedAt: null,
        }),
        update: jest.fn().mockResolvedValue({ id: 'att-1', deletedAt: new Date() }),
      },
      assignment: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'asg-1',
          classId: 'class-a',
        }),
      },
      classRoom: {
        findFirst: jest.fn().mockResolvedValue({ id: 'class-a', schoolId: 'school-a' }),
      },
    };
    const service = new AttachmentsService(prisma as never);

    await service.remove('att-1', adminA);

    expect(prisma.attachment.update).toHaveBeenCalled();
  });
});
