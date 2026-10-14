import {
  Body,
  Controller,
  INestApplication,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test, TestingModule } from '@nestjs/testing';
import { Throttle, ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import * as fs from 'fs';
import * as path from 'path';
import request from 'supertest';

// Same limits as AuthController login/refresh (H8) - Nest JWT/passport are ESM and awkward under Vitest here.
@Controller('auth')
class AuthThrottleProbeController {
  @Throttle({ auth: { limit: 5, ttl: 60_000 } })
  @UseGuards(ThrottlerGuard)
  @Post('login')
  login(@Body() _body: unknown) {
    return { ok: true };
  }

  @Throttle({ auth: { limit: 10, ttl: 60_000 } })
  @UseGuards(ThrottlerGuard)
  @Post('refresh')
  refresh(@Body() _body: unknown) {
    return { ok: true };
  }
}

describe('Auth rate limiting (H8)', () => {
  it('wires auth throttle limits on AuthController (APP_GUARD in AppModule)', () => {
    const src = fs.readFileSync(
      path.join(import.meta.dirname, 'auth.controller.ts'),
      'utf8',
    );
    const appSrc = fs.readFileSync(
      path.join(import.meta.dirname, '..', 'app.module.ts'),
      'utf8',
    );
    expect(appSrc).toContain('ThrottlerGuard');
    expect(appSrc).toContain('APP_GUARD');
    // auth named limit must not apply school-wide (Nest applies every named throttler globally)
    expect(appSrc).toContain('skipAuthThrottleUnlessLoginOrRefresh');
    expect(src).toContain('AUTH_THROTTLE_LIMIT');
    expect(src).toContain('@Throttle({ auth: { limit: authLimit, ttl: 60_000 } })');
    expect(src).toContain(
      '@Throttle({ auth: { limit: refreshLimit, ttl: 60_000 } })',
    );
    expect(src).toMatch(/@Post\('login'\)/);
    expect(src).toMatch(/@Post\('refresh'\)/);
  });

  // Nest TestingModule + ThrottlerGuard cannot resolve Reflector under Vitest ESM.
  describe.skip('HTTP throttle probe', () => {
    let app: INestApplication;

    beforeAll(async () => {
      const moduleRef: TestingModule = await Test.createTestingModule({
        imports: [
          ThrottlerModule.forRoot([{ name: 'auth', ttl: 60_000, limit: 5 }]),
        ],
        controllers: [AuthThrottleProbeController],
        providers: [Reflector, ThrottlerGuard],
      }).compile();

      app = moduleRef.createNestApplication();
      await app.init();
    });

    afterAll(async () => {
      await app.close();
    });

    it('returns 429 after exceeding login rate limit', async () => {
      const server = app.getHttpServer();
      for (let i = 0; i < 5; i++) {
        await request(server)
          .post('/auth/login')
          .send({ email: 'a@b.com', password: 'secret1' })
          .expect(201);
      }

      await request(server)
        .post('/auth/login')
        .send({ email: 'a@b.com', password: 'secret1' })
        .expect(429);
    });

    it('returns 429 after exceeding refresh rate limit', async () => {
      const server = app.getHttpServer();
      for (let i = 0; i < 10; i++) {
        await request(server)
          .post('/auth/refresh')
          .send({ refreshToken: 'token' })
          .expect(201);
      }

      await request(server)
        .post('/auth/refresh')
        .send({ refreshToken: 'token' })
        .expect(429);
    });
  });
});
