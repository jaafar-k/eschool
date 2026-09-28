import {
  BadRequestException,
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
      where: { schoolId: actor.schoolId },
      orderBy: [{ role: 'asc' }, { lastName: 'asc' }],
    });
    return users.map(sanitizeUser);
  }

  async findOne(id: string, actor: AuthUser) {
    const user = await this.prisma.user.findFirst({
      where: { id, schoolId: actor.schoolId },
    });
    if (!user) throw new NotFoundException('User not found');
    return sanitizeUser(user);
  }

  async create(dto: CreateUserDto, actor: AuthUser) {
    const schoolId = dto.schoolId || actor.schoolId;
    const existing = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase() },
    });
    if (existing) throw new BadRequestException('Email already in use');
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
    if (dto.password) {
      data.passwordHash = await bcrypt.hash(dto.password, 10);
    }
    const user = await this.prisma.user.update({ where: { id }, data });
    return sanitizeUser(user);
  }
}
