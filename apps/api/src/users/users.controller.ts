import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Role } from '../prisma/enums.js';
import { memoryStorage } from 'multer';
import type { Response } from 'express';
import { UsersService } from './users.service.js';
import { CreateUserDto, ListUsersQueryDto, UpdateUserDto } from './dto.js';
import { BulkIdsDto } from '../common/bulk-ids.dto.js';
import { JwtAuthGuard } from '../common/jwt-auth.guard.js';
import { RolesGuard } from '../common/roles.guard.js';
import { Roles, CurrentUser, AuthUser } from '../common/decorators.js';

@Controller('users')
@UseGuards(JwtAuthGuard, RolesGuard)
export class UsersController {
  constructor(private users: UsersService) {}

  @Get()
  @Roles(Role.ADMIN)
  findAll(@Query() query: ListUsersQueryDto, @CurrentUser() user: AuthUser) {
    return this.users.findAll(user, {
      limit: query.limit,
      offset: query.offset,
      q: query.q,
      role: query.role,
      sort: query.sort,
      dir: query.dir,
    });
  }

  @Get('export')
  @Roles(Role.ADMIN)
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="users.csv"')
  async exportCsv(@CurrentUser() user: AuthUser, @Res() res: Response) {
    const csv = await this.users.exportCsv(user);
    res.send(csv);
  }

  @Post('import')
  @Roles(Role.ADMIN)
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 1 * 1024 * 1024 },
    }),
  )
  importCsv(
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() user: AuthUser,
  ) {
    if (!file?.buffer?.length) {
      throw new BadRequestException('CSV file required');
    }
    return this.users.importCsv(file.buffer, user);
  }

  @Post()
  @Roles(Role.ADMIN)
  create(@Body() dto: CreateUserDto, @CurrentUser() user: AuthUser) {
    return this.users.create(dto, user);
  }

  @Post('bulk-delete')
  @Roles(Role.ADMIN)
  bulkRemove(@Body() dto: BulkIdsDto, @CurrentUser() user: AuthUser) {
    return this.users.bulkRemove(dto.ids, user);
  }

  @Get(':id')
  @Roles(Role.ADMIN)
  findOne(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.users.findOne(id, user);
  }

  @Patch(':id')
  @Roles(Role.ADMIN)
  update(
    @Param('id') id: string,
    @Body() dto: UpdateUserDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.users.update(id, dto, user);
  }

  @Delete(':id')
  @Roles(Role.ADMIN)
  remove(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.users.remove(id, user);
  }
}
