import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Role } from '../prisma/enums.js';
import { SemestersService } from './semesters.service.js';
import { CreateSemesterDto, UpdateSemesterDto } from './dto.js';
import { BulkIdsDto } from '../common/bulk-ids.dto.js';
import { JwtAuthGuard } from '../common/jwt-auth.guard.js';
import { RolesGuard } from '../common/roles.guard.js';
import { Roles, CurrentUser, AuthUser } from '../common/decorators.js';

@Controller('semesters')
@UseGuards(JwtAuthGuard, RolesGuard)
export class SemestersController {
  constructor(private semesters: SemestersService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.semesters.list(user);
  }

  @Post()
  @Roles(Role.ADMIN)
  create(@Body() dto: CreateSemesterDto, @CurrentUser() user: AuthUser) {
    return this.semesters.create(dto, user);
  }

  @Post('bulk-delete')
  @Roles(Role.ADMIN)
  bulkRemove(@Body() dto: BulkIdsDto, @CurrentUser() user: AuthUser) {
    return this.semesters.bulkRemove(dto.ids, user);
  }

  @Patch(':id')
  @Roles(Role.ADMIN)
  update(
    @Param('id') id: string,
    @Body() dto: UpdateSemesterDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.semesters.update(id, dto, user);
  }

  @Delete(':id')
  @Roles(Role.ADMIN)
  remove(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.semesters.remove(id, user);
  }
}
