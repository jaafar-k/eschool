import type { Request, Response } from 'express';
import { UnauthorizedException } from '@nestjs/common';
import { parseCorsOrigins } from '../common/cors-origin.js';

/** httpOnly refresh cookie — readable only by the API, not by JS/XSS. */
export const REFRESH_COOKIE_NAME = 'eschool_rt';

const REFRESH_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export function refreshCookieOptions() {
  const raw = (process.env.COOKIE_SAMESITE || 'lax').toLowerCase();
  const sameSite =
    raw === 'none' ? 'none' : raw === 'strict' ? 'strict' : 'lax';
  // SameSite=None requires Secure; production defaults to Secure.
  const secure =
    sameSite === 'none' ||
    process.env.COOKIE_SECURE === 'true' ||
    process.env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    secure,
    sameSite: sameSite as 'lax' | 'strict' | 'none',
    path: '/api/v1/auth',
    maxAge: REFRESH_MAX_AGE_MS,
  };
}

export function setRefreshCookie(res: Response, token: string) {
  res.cookie(REFRESH_COOKIE_NAME, token, refreshCookieOptions());
}

export function clearRefreshCookie(res: Response) {
  const { maxAge: _maxAge, ...opts } = refreshCookieOptions();
  res.clearCookie(REFRESH_COOKIE_NAME, opts);
}

export function readRefreshCookie(req: Request): string | undefined {
  const header = req.headers.cookie;
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key !== REFRESH_COOKIE_NAME) continue;
    return decodeURIComponent(part.slice(idx + 1).trim());
  }
  return undefined;
}

/** CSRF guard when the refresh token is taken from the cookie (not JSON body). */
export function assertCookieRefreshAllowed(req: Request) {
  const allowed = parseCorsOrigins();
  // Local/dev only: deployed boot refuses empty CORS_ORIGIN (see cors-origin.ts).
  if (!allowed.length) return;

  const origin = req.headers.origin;
  let refererOrigin: string | undefined;
  if (typeof req.headers.referer === 'string') {
    try {
      refererOrigin = new URL(req.headers.referer).origin;
    } catch {
      refererOrigin = undefined;
    }
  }
  const candidate = origin || refererOrigin;
  if (!candidate || !allowed.includes(candidate)) {
    throw new UnauthorizedException('Invalid refresh origin');
  }
}
