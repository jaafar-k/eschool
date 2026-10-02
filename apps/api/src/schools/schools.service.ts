import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from '../common/decorators';
import { UpdateSchoolBrandingDto } from './dto';

@Injectable()
export class SchoolsService {
  constructor(private prisma: PrismaService) {}

  /** Admin school directory — scoped to the caller's school only. */
  findAll(actor: AuthUser) {
    return this.prisma.school.findMany({
      where: { id: actor.schoolId },
      orderBy: { name: 'asc' },
    });
  }

  mine(actor: AuthUser) {
    return this.prisma.school.findUniqueOrThrow({
      where: { id: actor.schoolId },
    });
  }

  updateMine(actor: AuthUser, dto: UpdateSchoolBrandingDto) {
    return this.prisma.school.update({
      where: { id: actor.schoolId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.timezone !== undefined ? { timezone: dto.timezone } : {}),
        ...(dto.logoUrl !== undefined ? { logoUrl: dto.logoUrl || null } : {}),
        ...(dto.primaryColor !== undefined
          ? { primaryColor: dto.primaryColor || null }
          : {}),
        ...(dto.secondaryColor !== undefined
          ? { secondaryColor: dto.secondaryColor || null }
          : {}),
      },
    });
  }
}
