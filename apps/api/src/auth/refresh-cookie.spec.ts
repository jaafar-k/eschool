import { afterEach, describe, expect, it } from 'vitest';
import { UnauthorizedException } from '@nestjs/common';
import type { Request, Response } from 'express';
import {
  REFRESH_COOKIE_NAME,
  assertCookieRefreshAllowed,
  clearRefreshCookie,
  readRefreshCookie,
  setRefreshCookie,
} from './refresh-cookie.js';

function fakeReq(partial: {
  cookie?: string;
  origin?: string;
  referer?: string;
}): Request {
  return {
    headers: {
      cookie: partial.cookie,
      origin: partial.origin,
      referer: partial.referer,
    },
  } as Request;
}

describe('refresh-cookie', () => {
  const prevCors = process.env.CORS_ORIGIN;
  const prevSame = process.env.COOKIE_SAMESITE;
  const prevSecure = process.env.COOKIE_SECURE;
  const prevNode = process.env.NODE_ENV;

  afterEach(() => {
    process.env.CORS_ORIGIN = prevCors;
    process.env.COOKIE_SAMESITE = prevSame;
    process.env.COOKIE_SECURE = prevSecure;
    process.env.NODE_ENV = prevNode;
  });

  it('reads the refresh cookie from the Cookie header', () => {
    const req = fakeReq({
      cookie: `other=1; ${REFRESH_COOKIE_NAME}=abc%2Fxyz; x=y`,
    });
    expect(readRefreshCookie(req)).toBe('abc/xyz');
  });

  it('sets an httpOnly cookie with path scoped to /api/v1/auth', () => {
    process.env.NODE_ENV = 'development';
    process.env.COOKIE_SECURE = 'false';
    process.env.COOKIE_SAMESITE = 'lax';
    const calls: unknown[] = [];
    const res = {
      cookie: (...args: unknown[]) => calls.push(args),
    } as unknown as Response;
    setRefreshCookie(res, 'tok');
    expect(calls).toEqual([
      [
        REFRESH_COOKIE_NAME,
        'tok',
        expect.objectContaining({
          httpOnly: true,
          path: '/api/v1/auth',
          sameSite: 'lax',
        }),
      ],
    ]);
  });

  it('clearRefreshCookie drops the cookie', () => {
    const calls: unknown[] = [];
    const res = {
      clearCookie: (...args: unknown[]) => calls.push(args),
    } as unknown as Response;
    clearRefreshCookie(res);
    expect(calls[0]).toEqual([
      REFRESH_COOKIE_NAME,
      expect.objectContaining({ path: '/api/v1/auth', httpOnly: true }),
    ]);
  });

  it('skips Origin check when CORS_ORIGIN is unset (local/dev only)', () => {
    // Deployed boot refuses empty CORS_ORIGIN; this path is for local open CORS.
    delete process.env.CORS_ORIGIN;
    expect(() => assertCookieRefreshAllowed(fakeReq({}))).not.toThrow();
  });

  it('rejects cookie refresh from a foreign Origin when CORS_ORIGIN is set', () => {
    process.env.CORS_ORIGIN = 'https://admin.example.com';
    expect(() =>
      assertCookieRefreshAllowed(
        fakeReq({ origin: 'https://evil.example.com' }),
      ),
    ).toThrow(UnauthorizedException);
  });

  it('allows cookie refresh from a listed Origin', () => {
    process.env.CORS_ORIGIN = 'admin.example.com,https://other.example.com';
    expect(() =>
      assertCookieRefreshAllowed(
        fakeReq({ origin: 'https://admin.example.com' }),
      ),
    ).not.toThrow();
  });
});
