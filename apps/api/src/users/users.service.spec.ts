import { ForbiddenException } from '@nestjs/common';
import { Role } from '../prisma/enums.js';
import { UsersService } from './users.service.js';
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
  api.delete = vi.fn().mockResolvedValue(undefined);
  return api;
}

describe('UsersService create school scoping (H3)', () => {
  const admin: AuthUser = {
    id: 'admin-1',
    email: 'admin@a.example.com',
    role: Role.ADMIN,
    schoolId: 'school-a',
    firstName: 'Ada',
    lastName: 'Min',
  };

  const audit = { log: vi.fn() };

  beforeEach(() => {
    audit.log.mockReset();
  });

  it('rejects create when dto.schoolId differs from actor.schoolId', async () => {
    const User = mockModel({});
    const prisma = { orm: { User } };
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

    expect(User.create).not.toHaveBeenCalled();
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
    const User = mockModel({ first: null, create: created });
    const prisma = {
      orm: { User },
      transaction: vi.fn(async (fn: (tx: { orm: { User: typeof User } }) => unknown) =>
        fn({ orm: { User } }),
      ),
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

    expect(User.create).toHaveBeenCalledWith(
      expect.objectContaining({ schoolId: 'school-a' }),
    );
  });

  it('blocks school ADMIN from creating ORG_ADMIN', async () => {
    const User = mockModel({});
    const prisma = { orm: { User } };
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

    expect(User.create).not.toHaveBeenCalled();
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
    const User = mockModel({ first: null, create: created });
    const prisma = {
      orm: { User },
      transaction: vi.fn(async (fn: (tx: { orm: { User: typeof User } }) => unknown) =>
        fn({ orm: { User } }),
      ),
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

    expect(User.create).toHaveBeenCalled();
  });
});

describe('UsersService update password revokes sessions', () => {
  const admin: AuthUser = {
    id: 'admin-1',
    email: 'admin@a.example.com',
    role: Role.ADMIN,
    schoolId: 'school-a',
    firstName: 'Ada',
    lastName: 'Min',
  };

  const existing = {
    id: 'u1',
    email: 'student@example.com',
    firstName: 'Stu',
    lastName: 'Dent',
    role: Role.STUDENT,
    phone: null,
    schoolId: 'school-a',
    deletedAt: null,
  };

  const audit = { log: vi.fn() };

  beforeEach(() => {
    audit.log.mockReset();
  });

  it('deletes RefreshToken rows when password is set', async () => {
    const updated = { ...existing, passwordHash: 'new-hash' };
    const User = mockModel({ first: existing, update: updated });
    const RefreshToken = mockModel({});
    const prisma = {
      orm: { User, RefreshToken },
      transaction: vi.fn(
        async (fn: (tx: {
          orm: { User: typeof User; RefreshToken: typeof RefreshToken };
        }) => unknown) => fn({ orm: { User, RefreshToken } }),
      ),
    };
    const service = new UsersService(prisma as never, audit as never);

    await service.update('u1', { password: 'NewPass1' }, admin);

    expect(RefreshToken.where).toHaveBeenCalledWith({ userId: 'u1' });
    expect(RefreshToken.delete).toHaveBeenCalled();
    expect(User.update).toHaveBeenCalled();
  });

  it('does not revoke sessions when password is omitted', async () => {
    const updated = { ...existing, firstName: 'Updated' };
    const User = mockModel({ first: existing, update: updated });
    const RefreshToken = mockModel({});
    const prisma = {
      orm: { User, RefreshToken },
      transaction: vi.fn(
        async (fn: (tx: {
          orm: { User: typeof User; RefreshToken: typeof RefreshToken };
        }) => unknown) => fn({ orm: { User, RefreshToken } }),
      ),
    };
    const service = new UsersService(prisma as never, audit as never);

    await service.update('u1', { firstName: 'Updated' }, admin);

    expect(RefreshToken.delete).not.toHaveBeenCalled();
    expect(User.update).toHaveBeenCalled();
  });
});
