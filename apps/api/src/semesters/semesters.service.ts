import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from '../common/decorators';
import { CreateSemesterDto, UpdateSemesterDto } from './dto';

@Injectable()
export class SemestersService {
  constructor(private prisma: PrismaService) {}

  list(actor: AuthUser) {
    return this.prisma.semester.findMany({
      where: { schoolId: actor.schoolId },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
  }

  async create(dto: CreateSemesterDto, actor: AuthUser) {
    if (actor.role !== Role.ADMIN) throw new ForbiddenException();
    return this.prisma.semester.create({
      data: {
        schoolId: actor.schoolId,
        name: dto.name,
        sortOrder: dto.sortOrder ?? 0,
        startsAt: dto.startsAt ? new Date(dto.startsAt) : null,
        endsAt: dto.endsAt ? new Date(dto.endsAt) : null,
      },
    });
  }

  async update(id: string, dto: UpdateSemesterDto, actor: AuthUser) {
    if (actor.role !== Role.ADMIN) throw new ForbiddenException();
    const existing = await this.prisma.semester.findFirst({
      where: { id, schoolId: actor.schoolId },
    });
    if (!existing) throw new NotFoundException('Semester not found');

    return this.prisma.semester.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
        ...(dto.startsAt !== undefined
          ? { startsAt: dto.startsAt ? new Date(dto.startsAt) : null }
          : {}),
        ...(dto.endsAt !== undefined
          ? { endsAt: dto.endsAt ? new Date(dto.endsAt) : null }
          : {}),
      },
    });
  }

  async remove(id: string, actor: AuthUser) {
    if (actor.role !== Role.ADMIN) throw new ForbiddenException();
    const existing = await this.prisma.semester.findFirst({
      where: { id, schoolId: actor.schoolId },
    });
    if (!existing) throw new NotFoundException('Semester not found');
    await this.prisma.semester.delete({ where: { id } });
    return { ok: true };
  }
}
