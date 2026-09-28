import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { Role } from '@prisma/client';
import { GradesService } from './grades.service';
import { CreateGradeDto, GradeQueryDto } from './dto';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { RolesGuard } from '../common/roles.guard';
import { Roles, CurrentUser, AuthUser } from '../common/decorators';

@Controller('grades')
@UseGuards(JwtAuthGuard, RolesGuard)
export class GradesController {
  constructor(private grades: GradesService) {}

  @Post()
  @Roles(Role.ADMIN, Role.TEACHER)
  create(@Body() dto: CreateGradeDto, @CurrentUser() user: AuthUser) {
    return this.grades.create(dto, user);
  }

  @Get()
  list(@Query() query: GradeQueryDto, @CurrentUser() user: AuthUser) {
    return this.grades.list(query, user);
  }
}
