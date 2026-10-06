import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { SchoolsService } from './schools.service';
import { AuthUser } from '../common/decorators';

describe('SchoolsService uploadLogo MIME', () => {
  const admin: AuthUser = {
    id: 'admin-1',
    email: 'admin@a.example.com',
    role: Role.ADMIN,
    schoolId: 'school-a',
    firstName: 'Ada',
    lastName: 'Min',
  };

  it('rejects SVG logos', async () => {
    const prisma = {
      school: {
        findUnique: jest.fn(),
        update: jest.fn(),
      },
    };
    const service = new SchoolsService(prisma as never);
    const file = {
      mimetype: 'image/svg+xml',
      size: 100,
      originalname: 'logo.svg',
      buffer: Buffer.from('<svg></svg>'),
    } as Express.Multer.File;

    await expect(service.uploadLogo(admin, file)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(prisma.school.update).not.toHaveBeenCalled();
  });
});

describe('SchoolsService listBranches org scoping (H4)', () => {
  const admin: AuthUser = {
    id: 'admin-1',
    email: 'admin@a.example.com',
    role: Role.ADMIN,
    schoolId: 'school-a',
    firstName: 'Ada',
    lastName: 'Min',
  };

  it('lists only branches in the admin organization', async () => {
    const prisma = {
      school: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'school-a',
          organizationId: 'org-1',
          organization: { id: 'org-1', name: 'Org' },
        }),
        findMany: jest.fn().mockResolvedValue([{ id: 'school-a', name: 'A' }]),
      },
    };
    const service = new SchoolsService(prisma as never);

    await service.listBranches(admin);

    expect(prisma.school.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { organizationId: 'org-1' },
      }),
    );
  });

  it('rejects non-admin roles', async () => {
    const teacher: AuthUser = { ...admin, role: Role.TEACHER };
    const service = new SchoolsService({} as never);
    await expect(service.listBranches(teacher)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });
});
