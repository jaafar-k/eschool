import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { isAdminRole } from '../common/roles';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from '../common/decorators';
import { CreateSemesterDto, UpdateSemesterDto } from './dto';

@Injectable()
export class SemestersService {
  constructor(private prisma: PrismaService) {}

  list(actor: AuthUser) {
    return this.prisma.semester.findMany({
      where: { schoolId: actor.schoolId, deletedAt: null },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
  }

  async create(dto: CreateSemesterDto, actor: AuthUser) {
    if (!isAdminRole(actor.role)) throw new ForbiddenException();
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
    if (!isAdminRole(actor.role)) throw new ForbiddenException();
    const existing = await this.prisma.semester.findFirst({
      where: { id, schoolId: actor.schoolId, deletedAt: null },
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
    if (!isAdminRole(actor.role)) throw new ForbiddenException();
    const existing = await this.prisma.semester.findFirst({
      where: { id, schoolId: actor.schoolId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException('Semester not found');
    await this.prisma.semester.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
    return { ok: true };
  }

  async bulkRemove(ids: string[], actor: AuthUser) {
    if (!isAdminRole(actor.role)) throw new ForbiddenException();
    const result = await this.prisma.semester.updateMany({
      where: {
        id: { in: ids },
        schoolId: actor.schoolId,
        deletedAt: null,
      },
      data: { deletedAt: new Date() },
    });
    return { ok: true, count: result.count };
  }
}
