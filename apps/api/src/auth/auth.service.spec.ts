vi.mock('@nestjs/jwt', () => ({
  JwtService: class JwtService {},
  JwtModule: {
    register: () => ({}),
    registerAsync: () => ({}),
  },
}));

vi.mock('@nestjs/config', () => ({
  ConfigService: class ConfigService {},
  ConfigModule: {
    forRoot: () => ({}),
    forFeature: () => ({}),
  },
}));

import { UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { AuthService } from './auth.service.js';

function makeChain(terminals: Record<string, unknown> = {}) {
  const chain: Record<string, unknown> = {};
  const self = () => chain;
  for (const m of ['where', 'include', 'select', 'orderBy', 'limit']) {
    chain[m] = vi.fn(self);
  }
  chain.first = vi.fn().mockResolvedValue(null);
  chain.all = vi.fn().mockResolvedValue([]);
  chain.create = vi.fn().mockResolvedValue({});
  chain.update = vi.fn().mockResolvedValue({});
  chain.delete = vi.fn().mockResolvedValue({});
  Object.assign(chain, terminals);
  return chain;
}

describe('AuthService login', () => {
  function makeService(prisma: Record<string, unknown>) {
    const jwt = { signAsync: vi.fn().mockResolvedValue('access.jwt') };
    const config = {
      get: vi.fn((key: string) =>
        key === 'JWT_SECRET' ? 'test-jwt-secret-min16' : '15m',
      ),
    };
    return new AuthService(prisma as never, jwt as never, config as never);
  }

  it('rejects unknown email without revealing that the user is missing', async () => {
    const User = makeChain({ first: vi.fn().mockResolvedValue(null) });
    const RefreshToken = makeChain({ create: vi.fn() });
    const service = makeService({ orm: { User, RefreshToken } });

    await expect(
      service.login({ email: 'missing@example.com', password: 'Password1' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(RefreshToken.create).not.toHaveBeenCalled();
  });

  it('rejects wrong password', async () => {
    const hash = await bcrypt.hash('Password1', 4);
    const User = makeChain({
      first: vi.fn().mockResolvedValue({
        id: 'u1',
        email: 'user@example.com',
        passwordHash: hash,
        deletedAt: null,
      }),
    });
    const RefreshToken = makeChain({ create: vi.fn() });
    const service = makeService({ orm: { User, RefreshToken } });

    await expect(
      service.login({ email: 'user@example.com', password: 'WrongPass' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(RefreshToken.create).not.toHaveBeenCalled();
  });

  it('rejects soft-deleted users', async () => {
    const hash = await bcrypt.hash('Password1', 4);
    const User = makeChain({
      first: vi.fn().mockResolvedValue({
        id: 'u1',
        email: 'user@example.com',
        passwordHash: hash,
        deletedAt: new Date(),
      }),
    });
    const RefreshToken = makeChain({ create: vi.fn() });
    const service = makeService({ orm: { User, RefreshToken } });

    await expect(
      service.login({ email: 'user@example.com', password: 'Password1' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('issues tokens for a valid login', async () => {
    const hash = await bcrypt.hash('Password1', 4);
    const userWithHash = {
      id: 'u1',
      email: 'user@example.com',
      passwordHash: hash,
      deletedAt: null,
      role: 'STUDENT',
      schoolId: 'school-a',
      firstName: 'Stu',
      lastName: 'Dent',
    };
    const { passwordHash: _, ...safeUser } = userWithHash;
    const User = makeChain({
      // login needs hash; issueTokens re-fetches without it
      first: vi
        .fn()
        .mockResolvedValueOnce(userWithHash)
        .mockResolvedValueOnce(safeUser),
    });
    const RefreshToken = makeChain({
      create: vi.fn().mockResolvedValue({}),
    });
    const orm = { User, RefreshToken };
    const service = makeService({
      orm,
      transaction: vi.fn(async (fn: (tx: { orm: typeof orm }) => unknown) =>
        fn({ orm }),
      ),
    });

    const result = await service.login({
      email: 'User@example.com',
      password: 'Password1',
    });

    expect(result.accessToken).toBe('access.jwt');
    expect(result.refreshToken).toEqual(expect.any(String));
    expect(result.refreshToken.length).toBeGreaterThan(32);
    expect(result.user).not.toHaveProperty('passwordHash');
    expect(User.select).toHaveBeenCalled();
    expect(RefreshToken.create).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'u1' }),
    );
  });
});

describe('AuthService refresh', () => {
  function makeService(prisma: Record<string, unknown>) {
    const jwt = { signAsync: vi.fn().mockResolvedValue('access.jwt') };
    const config = {
      get: vi.fn((key: string) =>
        key === 'JWT_SECRET' ? 'test-jwt-secret-min16' : '15m',
      ),
    };
    return new AuthService(prisma as never, jwt as never, config as never);
  }

  it('rejects missing refresh tokens', async () => {
    const RefreshToken = makeChain({
      first: vi.fn().mockResolvedValue(null),
      create: vi.fn(),
      delete: vi.fn(),
    });
    const service = makeService({ orm: { RefreshToken } });

    await expect(service.refresh('nope')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(RefreshToken.create).not.toHaveBeenCalled();
  });

  it('rotates a valid refresh token', async () => {
    const safeUser = {
      id: 'u1',
      email: 'user@example.com',
      deletedAt: null,
      role: 'STUDENT',
      schoolId: 'school-a',
      firstName: 'Stu',
      lastName: 'Dent',
    };
    const User = makeChain({
      first: vi.fn().mockResolvedValue(safeUser),
    });
    const RefreshToken = makeChain({
      first: vi.fn().mockResolvedValue({
        id: 'rt-1',
        token: 'old-token',
        userId: 'u1',
        expiresAt: new Date(Date.now() + 60_000),
        user: { id: 'u1', deletedAt: null },
      }),
      delete: vi.fn().mockResolvedValue({}),
      create: vi.fn().mockResolvedValue({}),
    });
    const orm = { User, RefreshToken };
    const service = makeService({
      orm,
      transaction: vi.fn(async (fn: (tx: { orm: typeof orm }) => unknown) =>
        fn({ orm }),
      ),
    });

    const result = await service.refresh('old-token');

    expect(RefreshToken.delete).toHaveBeenCalled();
    expect(RefreshToken.include).toHaveBeenCalledWith('user', expect.any(Function));
    expect(User.select).toHaveBeenCalled();
    expect(result.accessToken).toBe('access.jwt');
    expect(result.refreshToken).not.toBe('old-token');
    expect(result.user).not.toHaveProperty('passwordHash');
  });

  it('revokes a refresh token by value', async () => {
    const RefreshToken = makeChain({
      delete: vi.fn().mockResolvedValue({}),
    });
    const service = makeService({ orm: { RefreshToken } });

    await service.revokeRefreshToken('body-token');

    expect(RefreshToken.where).toHaveBeenCalledWith({ token: 'body-token' });
    expect(RefreshToken.delete).toHaveBeenCalled();
  });
});
