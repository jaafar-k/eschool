import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { Role } from '@prisma/client';
import { ScheduleService } from './schedule.service';
import { CreateSessionDto, ScheduleQueryDto } from './dto';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { RolesGuard } from '../common/roles.guard';
import { Roles, CurrentUser, AuthUser } from '../common/decorators';

@Controller('schedule')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ScheduleController {
  constructor(private schedule: ScheduleService) {}

  @Get()
  list(@Query() query: ScheduleQueryDto, @CurrentUser() user: AuthUser) {
    return this.schedule.list(query, user);
  }

  @Post()
  @Roles(Role.ADMIN, Role.TEACHER)
  create(@Body() dto: CreateSessionDto, @CurrentUser() user: AuthUser) {
    return this.schedule.create(dto, user);
  }
}
