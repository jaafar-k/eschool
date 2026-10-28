import { BadRequestException, NotFoundException } from '@nestjs/common';
import { AttachmentTargetType, Role } from '../prisma/enums.js';
import { AttachmentsService } from './attachments.service.js';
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
  chain.upsert = vi.fn().mockResolvedValue({});
  Object.assign(chain, terminals);
  return chain;
}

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

  it('accepts pdf, png, and mp4', () => {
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
    expect(() =>
      service.assertSafeUpload(
        file({ originalname: 'clip.mp4', mimetype: 'video/mp4' }),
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
    const attachment = makeChain({
      first: vi.fn().mockResolvedValue({
        id: 'att-1',
        uploaderId: 'other',
        targetType: AttachmentTargetType.ASSIGNMENT,
        targetId: 'asg-1',
        storedName: 'file.bin',
        deletedAt: null,
      }),
      update: vi.fn(),
    });
    const assignment = makeChain({
      first: vi.fn().mockResolvedValue({
        id: 'asg-1',
        classId: 'class-b',
      }),
    });
    const classRoom = makeChain({
      first: vi.fn().mockResolvedValue(null), // not in school-a
    });
    const prisma = {
      orm: {
        Attachment: attachment,
        Assignment: assignment,
        ClassRoom: classRoom,
      },
    };
    const service = new AttachmentsService(prisma as never);

    await expect(service.remove('att-1', adminA)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(attachment.update).not.toHaveBeenCalled();
  });

  it('allows admin delete when attachment target is in their school', async () => {
    const attachment = makeChain({
      first: vi.fn().mockResolvedValue({
        id: 'att-1',
        uploaderId: 'other',
        targetType: AttachmentTargetType.ASSIGNMENT,
        targetId: 'asg-1',
        storedName: 'missing-on-disk.bin',
        deletedAt: null,
      }),
      update: vi
        .fn()
        .mockResolvedValue({ id: 'att-1', deletedAt: new Date() }),
    });
    const assignment = makeChain({
      first: vi.fn().mockResolvedValue({
        id: 'asg-1',
        classId: 'class-a',
      }),
    });
    const classRoom = makeChain({
      first: vi
        .fn()
        .mockResolvedValue({ id: 'class-a', schoolId: 'school-a' }),
    });
    const prisma = {
      orm: {
        Attachment: attachment,
        Assignment: assignment,
        ClassRoom: classRoom,
      },
    };
    const service = new AttachmentsService(prisma as never);

    await service.remove('att-1', adminA);

    expect(attachment.update).toHaveBeenCalled();
  });
});
