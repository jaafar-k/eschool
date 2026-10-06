import { BadRequestException, NotFoundException } from '@nestjs/common';
import { AttachmentTargetType, Role } from '@prisma/client';
import { AttachmentsService } from './attachments.service';
import { AuthUser } from '../common/decorators';

describe('AttachmentsService MIME allowlist', () => {
  const service = new AttachmentsService({} as never);

  function file(partial: Partial<Express.Multer.File>): Express.Multer.File {
    return {
      fieldname: 'file',
      originalname: 'file.bin',
      encoding: '7bit',
      mimetype: 'application/octet-stream',
      size: 10,
      buffer: Buffer.from('x'),
      stream: undefined as never,
      destination: '',
      filename: '',
      path: '',
      ...partial,
    };
  }

  it('rejects svg and html mime types', () => {
    expect(() =>
      service.assertSafeUpload(
        file({ originalname: 'x.svg', mimetype: 'image/svg+xml' }),
      ),
    ).toThrow(BadRequestException);
    expect(() =>
      service.assertSafeUpload(
        file({ originalname: 'x.html', mimetype: 'text/html' }),
      ),
    ).toThrow(BadRequestException);
  });

  it('accepts pdf and png', () => {
    expect(() =>
      service.assertSafeUpload(
        file({ originalname: 'doc.pdf', mimetype: 'application/pdf' }),
      ),
    ).not.toThrow();
    expect(() =>
      service.assertSafeUpload(
        file({ originalname: 'pic.png', mimetype: 'image/png' }),
      ),
    ).not.toThrow();
  });
});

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
