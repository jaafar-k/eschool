import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { LoginDto, RefreshDto } from './dto';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { CurrentUser, AuthUser } from '../common/decorators';

const authLimit = Number(process.env.AUTH_THROTTLE_LIMIT || 5);
const refreshLimit = Number(process.env.AUTH_THROTTLE_REFRESH_LIMIT || 10);

@Controller('auth')
export class AuthController {
  constructor(private auth: AuthService) {}

  // Brute-force protection (H8); limits overridable for e2e via env
  @Throttle({ auth: { limit: authLimit, ttl: 60_000 } })
  @UseGuards(ThrottlerGuard)
  @Post('login')
  login(@Body() dto: LoginDto) {
    return this.auth.login(dto);
  }

  @Throttle({ auth: { limit: refreshLimit, ttl: 60_000 } })
  @UseGuards(ThrottlerGuard)
  @Post('refresh')
  refresh(@Body() dto: RefreshDto) {
    return this.auth.refresh(dto.refreshToken);
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.auth.me(user.id);
  }
}
