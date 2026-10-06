import { ForbiddenException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { UsersService } from './users.service';
import { AuthUser } from '../common/decorators';

describe('UsersService create school scoping (H3)', () => {
  const admin: AuthUser = {
    id: 'admin-1',
    email: 'admin@a.example.com',
    role: Role.ADMIN,
    schoolId: 'school-a',
    firstName: 'Ada',
    lastName: 'Min',
  };

  const audit = { log: jest.fn() };

  beforeEach(() => {
    audit.log.mockReset();
  });

  it('rejects create when dto.schoolId differs from actor.schoolId', async () => {
    const prisma = {
      user: {
        findUnique: jest.fn(),
        create: jest.fn(),
      },
    };
    const service = new UsersService(prisma as never, audit as never);

    await expect(
      service.create(
        {
          email: 'new@example.com',
          password: 'Password1',
          firstName: 'New',
          lastName: 'User',
          role: Role.TEACHER,
          schoolId: 'school-b',
        },
        admin,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('forces actor.schoolId when creating a user', async () => {
    const created = {
      id: 'u1',
      email: 'new@example.com',
      passwordHash: 'hash',
      firstName: 'New',
      lastName: 'User',
      role: Role.TEACHER,
      phone: null,
      schoolId: 'school-a',
      deletedAt: null,
    };
    const prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue(created),
      },
    };
    const service = new UsersService(prisma as never, audit as never);

    await service.create(
      {
        email: 'new@example.com',
        password: 'Password1',
        firstName: 'New',
        lastName: 'User',
        role: Role.TEACHER,
      },
      admin,
    );

    expect(prisma.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ schoolId: 'school-a' }),
      }),
    );
  });

  it('blocks school ADMIN from creating ORG_ADMIN', async () => {
    const prisma = {
      user: {
        findUnique: jest.fn(),
        create: jest.fn(),
      },
    };
    const service = new UsersService(prisma as never, audit as never);

    await expect(
      service.create(
        {
          email: 'org@example.com',
          password: 'Password1',
          firstName: 'Org',
          lastName: 'Admin',
          role: Role.ORG_ADMIN,
        },
        admin,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('allows ORG_ADMIN to create ORG_ADMIN', async () => {
    const orgAdmin: AuthUser = { ...admin, role: Role.ORG_ADMIN };
    const created = {
      id: 'u2',
      email: 'org@example.com',
      passwordHash: 'hash',
      firstName: 'Org',
      lastName: 'Admin',
      role: Role.ORG_ADMIN,
      phone: null,
      schoolId: 'school-a',
      deletedAt: null,
    };
    const prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue(created),
      },
    };
    const service = new UsersService(prisma as never, audit as never);

    await service.create(
      {
        email: 'org@example.com',
        password: 'Password1',
        firstName: 'Org',
        lastName: 'Admin',
        role: Role.ORG_ADMIN,
      },
      orgAdmin,
    );

    expect(prisma.user.create).toHaveBeenCalled();
  });
});
