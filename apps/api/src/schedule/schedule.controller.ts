import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Role } from '../prisma/enums.js';
import { ScheduleService } from './schedule.service.js';
import {
  CreateHolidayDto,
  CreateSessionDto,
  HolidayQueryDto,
  ScheduleQueryDto,
  UpdateHolidayDto,
  UpdateSessionDto,
} from './dto.js';
import { BulkIdsDto } from '../common/bulk-ids.dto.js';
import { JwtAuthGuard } from '../common/jwt-auth.guard.js';
import { RolesGuard } from '../common/roles.guard.js';
import { Roles, CurrentUser, AuthUser } from '../common/decorators.js';

@Controller('schedule')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ScheduleController {
  constructor(private schedule: ScheduleService) {}

  @Get()
  list(@Query() query: ScheduleQueryDto, @CurrentUser() user: AuthUser) {
    return this.schedule.list(query, user);
  }

  @Post('bulk-delete')
  @Roles(Role.ADMIN, Role.TEACHER)
  bulkRemove(@Body() dto: BulkIdsDto, @CurrentUser() user: AuthUser) {
    return this.schedule.bulkRemove(dto.ids, user);
  }

  @Get('holidays')
  listHolidays(@Query() query: HolidayQueryDto, @CurrentUser() user: AuthUser) {
    return this.schedule.listHolidays(query, user);
  }

  @Post('holidays')
  @Roles(Role.ADMIN, Role.TEACHER)
  createHoliday(
    @Body() dto: CreateHolidayDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.schedule.createHoliday(dto, user);
  }

  @Patch('holidays/:id')
  @Roles(Role.ADMIN, Role.TEACHER)
  updateHoliday(
    @Param('id') id: string,
    @Body() dto: UpdateHolidayDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.schedule.updateHoliday(id, dto, user);
  }

  @Delete('holidays/:id')
  @Roles(Role.ADMIN, Role.TEACHER)
  removeHoliday(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.schedule.removeHoliday(id, user);
  }

  @Get(':id')
  getOne(
    @Param('id') id: string,
    @Query('childId') childId: string | undefined,
    @CurrentUser() user: AuthUser,
  ) {
    return this.schedule.getOne(id, user, childId);
  }

  @Post()
  @Roles(Role.ADMIN, Role.TEACHER)
  create(@Body() dto: CreateSessionDto, @CurrentUser() user: AuthUser) {
    return this.schedule.create(dto, user);
  }

  @Patch(':id')
  @Roles(Role.ADMIN, Role.TEACHER)
  update(
    @Param('id') id: string,
    @Body() dto: UpdateSessionDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.schedule.update(id, dto, user);
  }

  @Delete(':id')
  @Roles(Role.ADMIN, Role.TEACHER)
  remove(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.schedule.remove(id, user);
  }
}
