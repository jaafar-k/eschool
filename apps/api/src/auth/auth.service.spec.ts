jest.mock('@nestjs/jwt', () => ({
  JwtService: class JwtService {},
  JwtModule: {
    register: () => ({}),
    registerAsync: () => ({}),
  },
}));

jest.mock('@nestjs/config', () => ({
  ConfigService: class ConfigService {},
  ConfigModule: {
    forRoot: () => ({}),
    forFeature: () => ({}),
  },
}));

import { UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { AuthService } from './auth.service';

describe('AuthService login', () => {
  function makeService(prisma: Record<string, unknown>) {
    const jwt = { signAsync: jest.fn().mockResolvedValue('access.jwt') };
    const config = {
      get: jest.fn((key: string) =>
        key === 'JWT_SECRET' ? 'test-jwt-secret-min16' : '15m',
      ),
    };
    return new AuthService(prisma as never, jwt as never, config as never);
  }

  it('rejects unknown email without revealing that the user is missing', async () => {
    const prisma = {
      user: { findUnique: jest.fn().mockResolvedValue(null) },
      refreshToken: { create: jest.fn() },
    };
    const service = makeService(prisma);

    await expect(
      service.login({ email: 'missing@example.com', password: 'Password1' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(prisma.refreshToken.create).not.toHaveBeenCalled();
  });

  it('rejects wrong password', async () => {
    const hash = await bcrypt.hash('Password1', 4);
    const prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'u1',
          email: 'user@example.com',
          passwordHash: hash,
          deletedAt: null,
        }),
      },
      refreshToken: { create: jest.fn() },
    };
    const service = makeService(prisma);

    await expect(
      service.login({ email: 'user@example.com', password: 'WrongPass' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(prisma.refreshToken.create).not.toHaveBeenCalled();
  });

  it('rejects soft-deleted users', async () => {
    const hash = await bcrypt.hash('Password1', 4);
    const prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'u1',
          email: 'user@example.com',
          passwordHash: hash,
          deletedAt: new Date(),
        }),
      },
      refreshToken: { create: jest.fn() },
    };
    const service = makeService(prisma);

    await expect(
      service.login({ email: 'user@example.com', password: 'Password1' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('issues tokens for a valid login', async () => {
    const hash = await bcrypt.hash('Password1', 4);
    const user = {
      id: 'u1',
      email: 'user@example.com',
      passwordHash: hash,
      deletedAt: null,
      role: 'STUDENT',
      schoolId: 'school-a',
      firstName: 'Stu',
      lastName: 'Dent',
    };
    const prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue(user),
        findUniqueOrThrow: jest.fn().mockResolvedValue(user),
      },
      refreshToken: { create: jest.fn().mockResolvedValue({}) },
    };
    const service = makeService(prisma);

    const result = await service.login({
      email: 'User@example.com',
      password: 'Password1',
    });

    expect(result.accessToken).toBe('access.jwt');
    expect(result.refreshToken).toEqual(expect.any(String));
    expect(result.refreshToken.length).toBeGreaterThan(32);
    expect(result.user).not.toHaveProperty('passwordHash');
    expect(prisma.refreshToken.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ userId: 'u1' }),
      }),
    );
  });
});

describe('AuthService refresh', () => {
  function makeService(prisma: Record<string, unknown>) {
    const jwt = { signAsync: jest.fn().mockResolvedValue('access.jwt') };
    const config = {
      get: jest.fn((key: string) =>
        key === 'JWT_SECRET' ? 'test-jwt-secret-min16' : '15m',
      ),
    };
    return new AuthService(prisma as never, jwt as never, config as never);
  }

  it('rejects missing refresh tokens', async () => {
    const prisma = {
      refreshToken: {
        findUnique: jest.fn().mockResolvedValue(null),
        delete: jest.fn(),
        create: jest.fn(),
      },
    };
    const service = makeService(prisma);

    await expect(service.refresh('nope')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(prisma.refreshToken.create).not.toHaveBeenCalled();
  });

  it('rotates a valid refresh token', async () => {
    const user = {
      id: 'u1',
      email: 'user@example.com',
      passwordHash: 'hash',
      deletedAt: null,
      role: 'STUDENT',
      schoolId: 'school-a',
      firstName: 'Stu',
      lastName: 'Dent',
    };
    const prisma = {
      user: {
        findUniqueOrThrow: jest.fn().mockResolvedValue(user),
      },
      refreshToken: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'rt-1',
          token: 'old-token',
          userId: 'u1',
          expiresAt: new Date(Date.now() + 60_000),
          user,
        }),
        delete: jest.fn().mockResolvedValue({}),
        create: jest.fn().mockResolvedValue({}),
      },
    };
    const service = makeService(prisma);

    const result = await service.refresh('old-token');

    expect(prisma.refreshToken.delete).toHaveBeenCalledWith({
      where: { id: 'rt-1' },
    });
    expect(result.accessToken).toBe('access.jwt');
    expect(result.refreshToken).not.toBe('old-token');
  });
});
