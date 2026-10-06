import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { isAdminRole } from '../common/roles.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { newId } from '../prisma/ids.js';
import { AuthUser } from '../common/decorators.js';
import { CreateSemesterDto, UpdateSemesterDto } from './dto.js';

@Injectable()
export class SemestersService {
  constructor(private prisma: PrismaService) {}

  list(actor: AuthUser) {
    return this.prisma.orm.Semester.where({ schoolId: actor.schoolId })
      .where((s) => s.deletedAt.isNull())
      .orderBy([(s) => s.sortOrder.asc(), (s) => s.name.asc()])
      .all();
  }

  async create(dto: CreateSemesterDto, actor: AuthUser) {
    if (!isAdminRole(actor.role)) throw new ForbiddenException();
    return this.prisma.orm.Semester.create({
      id: newId(),
      schoolId: actor.schoolId,
      name: dto.name,
      sortOrder: dto.sortOrder ?? 0,
      startsAt: dto.startsAt ? new Date(dto.startsAt) : null,
      endsAt: dto.endsAt ? new Date(dto.endsAt) : null,
    });
  }

  async update(id: string, dto: UpdateSemesterDto, actor: AuthUser) {
    if (!isAdminRole(actor.role)) throw new ForbiddenException();
    const existing = await this.prisma.orm.Semester.where({
      id,
      schoolId: actor.schoolId,
    })
      .where((s) => s.deletedAt.isNull())
      .first();
    if (!existing) throw new NotFoundException('Semester not found');

    return this.prisma.orm.Semester.where({ id }).update({
      ...(dto.name !== undefined ? { name: dto.name } : {}),
      ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
      ...(dto.startsAt !== undefined
        ? { startsAt: dto.startsAt ? new Date(dto.startsAt) : null }
        : {}),
      ...(dto.endsAt !== undefined
        ? { endsAt: dto.endsAt ? new Date(dto.endsAt) : null }
        : {}),
    });
  }

  async remove(id: string, actor: AuthUser) {
    if (!isAdminRole(actor.role)) throw new ForbiddenException();
    const existing = await this.prisma.orm.Semester.where({
      id,
      schoolId: actor.schoolId,
    })
      .where((s) => s.deletedAt.isNull())
      .first();
    if (!existing) throw new NotFoundException('Semester not found');
    await this.prisma.orm.Semester.where({ id }).update({
      deletedAt: new Date(),
    });
    return { ok: true };
  }

  async bulkRemove(ids: string[], actor: AuthUser) {
    if (!isAdminRole(actor.role)) throw new ForbiddenException();
    const count = await this.prisma.orm.Semester.where((s) => s.id.in(ids))
      .where({ schoolId: actor.schoolId })
      .where((s) => s.deletedAt.isNull())
      .updateAndCount({ deletedAt: new Date() });
    return { ok: true, count };
  }
}
