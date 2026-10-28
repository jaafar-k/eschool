import {
  Injectable,
  UnauthorizedException,
  BadRequestException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import { newId } from '../prisma/ids.js';
import { LoginDto } from './dto.js';
import { userSafeFields } from '../common/decorators.js';

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwt: JwtService,
    private config: ConfigService,
  ) {}

  async login(dto: LoginDto) {
    const user = await this.prisma.orm.User.where({
      email: dto.email.toLowerCase(),
    }).first();
    if (
      !user ||
      user.deletedAt ||
      !(await bcrypt.compare(dto.password, user.passwordHash))
    ) {
      throw new UnauthorizedException('Invalid email or password');
    }
    return this.issueTokens(user.id);
  }

  async refresh(refreshToken: string) {
    const stored = await this.prisma.orm.RefreshToken.where({
      token: refreshToken,
    })
      .include('user', (u) => u.select('id', 'deletedAt'))
      .first();
    if (
      !stored ||
      !stored.user ||
      stored.expiresAt < new Date() ||
      stored.user.deletedAt
    ) {
      if (stored) {
        await this.prisma.orm.RefreshToken.where({ id: stored.id }).delete();
      }
      throw new UnauthorizedException('Invalid refresh token');
    }
    await this.prisma.orm.RefreshToken.where({ id: stored.id }).delete();
    return this.issueTokens(stored.userId);
  }

  /** Best-effort revoke (logout). Missing tokens are ignored. */
  async revokeRefreshToken(refreshToken: string) {
    await this.prisma.orm.RefreshToken.where({ token: refreshToken }).delete();
  }

  async me(userId: string) {
    const user = await this.prisma.orm.User.where({ id: userId })
      .select(...userSafeFields)
      .first();
    if (!user || user.deletedAt) throw new BadRequestException('User not found');
    return user;
  }

  private async issueTokens(userId: string) {
    const user = await this.prisma.orm.User.where({ id: userId })
      .select(...userSafeFields)
      .first();
    if (!user || user.deletedAt)
      throw new UnauthorizedException('Invalid email or password');
    const payload = { sub: user.id, email: user.email, role: user.role };
    const accessToken = await this.jwt.signAsync(payload, {
      secret: this.config.get('JWT_SECRET'),
      expiresIn: this.config.get('JWT_EXPIRES_IN') || '15m',
    });
    const refreshToken = randomBytes(48).toString('hex');
    const days = 7;
    const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
    const now = new Date();
    // Purge expired tokens so login does not grow RefreshToken unboundedly
    await this.prisma.transaction(async (tx) => {
      await tx.orm.RefreshToken.where({ userId: user.id })
        .where((t) => t.expiresAt.lt(now))
        .delete();
      await tx.orm.RefreshToken.create({
        id: newId(),
        token: refreshToken,
        userId: user.id,
        expiresAt,
      });
    });
    return {
      accessToken,
      refreshToken,
      user,
    };
  }
}
