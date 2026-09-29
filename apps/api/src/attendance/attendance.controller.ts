import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { AttendanceService } from './attendance.service';
import { AttendanceQueryDto, CreateAttendanceSessionDto } from './dto';
import { BulkIdsDto } from '../common/bulk-ids.dto';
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

  @Post('bulk-delete')
  @Roles(Role.ADMIN, Role.TEACHER)
  bulkRemove(@Body() dto: BulkIdsDto, @CurrentUser() user: AuthUser) {
    return this.attendance.bulkRemove(dto.ids, user);
  }

  @Get()
  query(@Query() query: AttendanceQueryDto, @CurrentUser() user: AuthUser) {
    return this.attendance.query(query, user);
  }

  @Delete(':id')
  @Roles(Role.ADMIN, Role.TEACHER)
  remove(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.attendance.remove(id, user);
  }
}
