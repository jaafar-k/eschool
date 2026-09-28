import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { RolesGuard } from '../common/roles.guard';
import { Roles, CurrentUser, AuthUser } from '../common/decorators';
import { UpdateSchoolBrandingDto } from './dto';

@Controller('schools')
@UseGuards(JwtAuthGuard, RolesGuard)
export class SchoolsController {
  constructor(private prisma: PrismaService) {}

  @Get()
  @Roles(Role.ADMIN)
  findAll() {
    return this.prisma.school.findMany({ orderBy: { name: 'asc' } });
  }

  @Get('mine')
  mine(@CurrentUser() user: AuthUser) {
    return this.prisma.school.findUniqueOrThrow({
      where: { id: user.schoolId },
    });
  }

  @Patch('mine')
  @Roles(Role.ADMIN)
  updateMine(
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateSchoolBrandingDto,
  ) {
    return this.prisma.school.update({
      where: { id: user.schoolId },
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
