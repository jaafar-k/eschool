import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { CreateUserDto, UpdateUserDto } from './dto';
import { AuthUser, sanitizeUser } from '../common/decorators';

@Injectable()
export class UsersService {
  constructor(private prisma: PrismaService) {}

  async findAll(actor: AuthUser) {
    const users = await this.prisma.user.findMany({
      where: { schoolId: actor.schoolId, deletedAt: null },
      orderBy: [{ role: 'asc' }, { lastName: 'asc' }],
    });
    return users.map(sanitizeUser);
  }

  async findOne(id: string, actor: AuthUser) {
    const user = await this.prisma.user.findFirst({
      where: { id, schoolId: actor.schoolId, deletedAt: null },
    });
    if (!user) throw new NotFoundException('User not found');
    return sanitizeUser(user);
  }

  async create(dto: CreateUserDto, actor: AuthUser) {
    // Admins may only provision users in their own school (ignore/reject foreign schoolId)
    if (dto.schoolId && dto.schoolId !== actor.schoolId) {
      throw new ForbiddenException('Cannot create users in another school');
    }
    const schoolId = actor.schoolId;
    const existing = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase() },
    });
    if (existing && !existing.deletedAt) {
      throw new BadRequestException('Email already in use');
    }
    // Soft-deleted email: free the unique slot so a new account can reuse it
    if (existing?.deletedAt) {
      await this.prisma.user.update({
        where: { id: existing.id },
        data: { email: `deleted.${existing.id}.${existing.email}` },
      });
    }
    const passwordHash = await bcrypt.hash(dto.password, 10);
    const user = await this.prisma.user.create({
      data: {
        email: dto.email.toLowerCase(),
        passwordHash,
        firstName: dto.firstName,
        lastName: dto.lastName,
        role: dto.role,
        phone: dto.phone,
        schoolId,
      },
    });
    return sanitizeUser(user);
  }

  async update(id: string, dto: UpdateUserDto, actor: AuthUser) {
    await this.findOne(id, actor);
    const data: Record<string, unknown> = { ...dto };
    delete data.password;
    if (dto.email) {
      const email = dto.email.toLowerCase();
      const existing = await this.prisma.user.findUnique({ where: { email } });
      if (existing && existing.id !== id && !existing.deletedAt) {
        throw new BadRequestException('Email already in use');
      }
      if (existing?.deletedAt && existing.id !== id) {
        await this.prisma.user.update({
          where: { id: existing.id },
          data: { email: `deleted.${existing.id}.${existing.email}` },
        });
      }
      data.email = email;
    }
    if (dto.password) {
      data.passwordHash = await bcrypt.hash(dto.password, 10);
    }
    const user = await this.prisma.user.update({ where: { id }, data });
    return sanitizeUser(user);
  }

  async remove(id: string, actor: AuthUser) {
    if (id === actor.id) {
      throw new ForbiddenException('Cannot delete your own account');
    }
    const user = await this.prisma.user.findFirst({
      where: { id, schoolId: actor.schoolId, deletedAt: null },
    });
    if (!user) throw new NotFoundException('User not found');
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.refreshToken.deleteMany({ where: { userId: id } }),
      this.prisma.user.update({
        where: { id },
        data: {
          deletedAt: now,
          email: `deleted.${id}.${user.email}`,
        },
      }),
    ]);
    return { ok: true };
  }

  async bulkRemove(ids: string[], actor: AuthUser) {
    const unique = [...new Set(ids)].filter((id) => id !== actor.id);
    if (!unique.length) {
      throw new BadRequestException('No deletable users selected');
    }
    const users = await this.prisma.user.findMany({
      where: {
        id: { in: unique },
        schoolId: actor.schoolId,
        deletedAt: null,
      },
    });
    if (!users.length) throw new NotFoundException('No users found');
    const now = new Date();
    await this.prisma.$transaction(
      users.flatMap((u) => [
        this.prisma.refreshToken.deleteMany({ where: { userId: u.id } }),
        this.prisma.user.update({
          where: { id: u.id },
          data: {
            deletedAt: now,
            email: `deleted.${u.id}.${u.email}`,
          },
        }),
      ]),
    );
    return { ok: true, count: users.length };
  }
}
