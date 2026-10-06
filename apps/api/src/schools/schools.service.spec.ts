import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { Role } from '../prisma/enums.js';
import { SchoolsService } from './schools.service.js';
import { AuthUser } from '../common/decorators.js';

/** Chainable mock for Prisma 8 `orm.Model` collections. */
function mockModel(terminal: {
  first?: unknown;
  all?: unknown;
  create?: unknown;
  update?: unknown;
}) {
  const api: Record<string, unknown> = {};
  const self = () => api;
  for (const m of ['where', 'include', 'orderBy', 'select', 'limit']) {
    api[m] = vi.fn(self);
  }
  api.first = vi.fn().mockResolvedValue(terminal.first ?? null);
  api.all = vi.fn().mockResolvedValue(terminal.all ?? []);
  api.create = vi.fn().mockResolvedValue(terminal.create ?? {});
  api.update = vi.fn().mockResolvedValue(terminal.update ?? {});
  return api;
}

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
    const School = mockModel({});
    const prisma = { orm: { School } };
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
    expect(School.update).not.toHaveBeenCalled();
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
    const School = mockModel({
      first: {
        id: 'school-a',
        organizationId: 'org-1',
        organization: { id: 'org-1', name: 'Org' },
      },
      all: [{ id: 'school-a', name: 'A', users: 1, classes: 0, classGroups: 0 }],
    });
    const prisma = { orm: { School } };
    const service = new SchoolsService(prisma as never);

    await service.listBranches(admin);

    expect(School.where).toHaveBeenCalledWith({ organizationId: 'org-1' });
  });

  it('rejects non-admin roles', async () => {
    const teacher: AuthUser = { ...admin, role: Role.TEACHER };
    const service = new SchoolsService({ orm: {} } as never);
    await expect(service.listBranches(teacher)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });
});
