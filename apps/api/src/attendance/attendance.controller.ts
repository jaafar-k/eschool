import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { Role } from '@prisma/client';
import { AttendanceService } from './attendance.service';
import { AttendanceQueryDto, CreateAttendanceSessionDto } from './dto';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { RolesGuard } from '../common/roles.guard';
import { Roles, CurrentUser, AuthUser } from '../common/decorators';

@Controller('attendance')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AttendanceController {
  constructor(private attendance: AttendanceService) {}

  @Post('sessions')
  @Roles(Role.ADMIN, Role.TEACHER)
  upsert(
    @Body() dto: CreateAttendanceSessionDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.attendance.upsertSession(dto, user);
  }

  @Get()
  query(@Query() query: AttendanceQueryDto, @CurrentUser() user: AuthUser) {
    return this.attendance.query(query, user);
  }
}
