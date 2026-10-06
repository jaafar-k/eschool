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
import { AnnouncementsService } from './announcements.service.js';
import {
  AnnouncementQueryDto,
  CreateAnnouncementDto,
  UpdateAnnouncementDto,
} from './dto.js';
import { BulkIdsDto } from '../common/bulk-ids.dto.js';
import { JwtAuthGuard } from '../common/jwt-auth.guard.js';
import { RolesGuard } from '../common/roles.guard.js';
import { Roles, CurrentUser, AuthUser } from '../common/decorators.js';

@Controller('announcements')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AnnouncementsController {
  constructor(private announcements: AnnouncementsService) {}

  @Post()
  @Roles(Role.ADMIN, Role.TEACHER)
  create(@Body() dto: CreateAnnouncementDto, @CurrentUser() user: AuthUser) {
    return this.announcements.create(dto, user);
  }

  @Post('bulk-delete')
  @Roles(Role.ADMIN, Role.TEACHER)
  bulkRemove(@Body() dto: BulkIdsDto, @CurrentUser() user: AuthUser) {
    return this.announcements.bulkRemove(dto.ids, user);
  }

  @Get()
  list(@Query() query: AnnouncementQueryDto, @CurrentUser() user: AuthUser) {
    return this.announcements.list(query, user);
  }

  @Get(':id')
  getOne(
    @Param('id') id: string,
    @Query('childId') childId: string | undefined,
    @CurrentUser() user: AuthUser,
  ) {
    return this.announcements.getOne(id, user, childId);
  }

  @Patch(':id')
  @Roles(Role.ADMIN, Role.TEACHER)
  update(
    @Param('id') id: string,
    @Body() dto: UpdateAnnouncementDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.announcements.update(id, dto, user);
  }

  @Delete(':id')
  @Roles(Role.ADMIN, Role.TEACHER)
  remove(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.announcements.remove(id, user);
  }
}
