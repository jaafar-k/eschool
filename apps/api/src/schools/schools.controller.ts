import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { RolesGuard } from '../common/roles.guard';
import { Roles, CurrentUser, AuthUser } from '../common/decorators';
import { UpdateSchoolBrandingDto } from './dto';
import { SchoolsService } from './schools.service';

@Controller('schools')
@UseGuards(JwtAuthGuard, RolesGuard)
export class SchoolsController {
  constructor(private schools: SchoolsService) {}

  @Get()
  @Roles(Role.ADMIN)
  findAll(@CurrentUser() user: AuthUser) {
    return this.schools.findAll(user);
  }

  @Get('mine')
  mine(@CurrentUser() user: AuthUser) {
    return this.schools.mine(user);
  }

  @Patch('mine')
  @Roles(Role.ADMIN)
  updateMine(
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateSchoolBrandingDto,
  ) {
    return this.schools.updateMine(user, dto);
  }
}
