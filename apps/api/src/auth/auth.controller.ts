import {
  Body,
  Controller,
  Get,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { AuthService } from './auth.service.js';
import { LoginDto, RefreshDto } from './dto.js';
import { JwtAuthGuard } from '../common/jwt-auth.guard.js';
import { CurrentUser, AuthUser } from '../common/decorators.js';
import {
  assertCookieRefreshAllowed,
  clearRefreshCookie,
  readRefreshCookie,
  setRefreshCookie,
} from './refresh-cookie.js';

const authLimit = Number(process.env.AUTH_THROTTLE_LIMIT || 5);
const refreshLimit = Number(process.env.AUTH_THROTTLE_REFRESH_LIMIT || 10);

@Controller('auth')
export class AuthController {
  constructor(private auth: AuthService) {}

  // Brute-force protection (H8); limits overridable for e2e via env
  @SkipThrottle({ default: true })
  @Throttle({ auth: { limit: authLimit, ttl: 60_000 } })
  @Post('login')
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.auth.login(dto);
    setRefreshCookie(res, result.refreshToken);
    return result;
  }

  @SkipThrottle({ default: true })
  @Throttle({ auth: { limit: refreshLimit, ttl: 60_000 } })
  @Post('refresh')
  async refresh(
    @Req() req: Request,
    @Body() dto: RefreshDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const fromBody = dto?.refreshToken?.trim() || '';
    const fromCookie = readRefreshCookie(req);
    const token = fromBody || fromCookie;
    if (!token) {
      throw new UnauthorizedException('Invalid refresh token');
    }
    // Cookie-only refresh is CSRF-sensitive; body token (mobile) is not.
    if (!fromBody && fromCookie) {
      assertCookieRefreshAllowed(req);
    }
    try {
      const result = await this.auth.refresh(token);
      setRefreshCookie(res, result.refreshToken);
      return result;
    } catch (err) {
      clearRefreshCookie(res);
      throw err;
    }
  }

  @Post('logout')
  async logout(
    @Req() req: Request,
    @Body() dto: RefreshDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    // Body token (mobile) and/or httpOnly cookie (admin).
    const fromBody = dto?.refreshToken?.trim() || '';
    const fromCookie = readRefreshCookie(req);
    const tokens = [
      ...new Set(
        [fromBody, fromCookie].filter((token): token is string => Boolean(token)),
      ),
    ];
    for (const token of tokens) {
      try {
        await this.auth.revokeRefreshToken(token);
      } catch {
        // Still clear the cookie even if DB revoke fails.
      }
    }
    clearRefreshCookie(res);
    return { ok: true };
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.auth.me(user.id);
  }
}
