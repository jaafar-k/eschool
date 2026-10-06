import { ConfigService } from '@nestjs/config';
import { requireJwtSecret } from './jwt-secret.js';

describe('requireJwtSecret', () => {
  const prev = process.env.JWT_SECRET;

  afterEach(() => {
    if (prev === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prev;
  });

  function configWith(secret: string | undefined): ConfigService {
    return {
      get: vi.fn((key: string) => (key === 'JWT_SECRET' ? secret : undefined)),
    } as unknown as ConfigService;
  }

  it('rejects missing JWT_SECRET', () => {
    delete process.env.JWT_SECRET;
    expect(() => requireJwtSecret(configWith(undefined))).toThrow(/JWT_SECRET/);
  });

  it('rejects empty JWT_SECRET', () => {
    delete process.env.JWT_SECRET;
    expect(() => requireJwtSecret(configWith('   '))).toThrow(/JWT_SECRET/);
  });

  it('rejects short JWT_SECRET', () => {
    delete process.env.JWT_SECRET;
    expect(() => requireJwtSecret(configWith('short-secret'))).toThrow(
      /min 16/,
    );
  });

  it('accepts a valid JWT_SECRET from ConfigService', () => {
    const secret = 'long-enough-secret';
    expect(requireJwtSecret(configWith(secret))).toBe(secret);
  });

  it('falls back to process.env when ConfigService is missing', () => {
    process.env.JWT_SECRET = 'env-fallback-secret';
    expect(requireJwtSecret(undefined)).toBe('env-fallback-secret');
  });
});
