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
import { ClassesService } from './classes.service.js';
import {
  CreateClassDto,
  CreateClassGroupDto,
  EnrollDto,
  ListClassesQueryDto,
  ListClassGroupsQueryDto,
  ParentLinkDto,
  UpdateClassDto,
  UpdateClassGroupDto,
} from './dto.js';
import { BulkIdsDto } from '../common/bulk-ids.dto.js';
import { JwtAuthGuard } from '../common/jwt-auth.guard.js';
import { RolesGuard } from '../common/roles.guard.js';
import { Roles, CurrentUser, AuthUser } from '../common/decorators.js';

@Controller('classes')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ClassesController {
  constructor(private classes: ClassesService) {}

  @Get()
  @Roles(Role.ADMIN, Role.TEACHER)
  findAll(
    @Query() query: ListClassesQueryDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.classes.findAll(query, user);
  }

  @Get('groups')
  @Roles(Role.ADMIN, Role.TEACHER)
  findGroups(
    @Query() query: ListClassGroupsQueryDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.classes.findGroups(query, user);
  }

  @Get('enrollments/export')
  @Roles(Role.ADMIN)
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="enrollments.csv"')
  async exportEnrollments(
    @CurrentUser() user: AuthUser,
    @Res() res: Response,
  ) {
    const csv = await this.classes.exportEnrollmentsCsv(user);
    res.send(csv);
  }

  @Post('enrollments/import')
  @Roles(Role.ADMIN)
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 1 * 1024 * 1024 },
    }),
  )
  importEnrollments(
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() user: AuthUser,
  ) {
    if (!file?.buffer?.length) {
      throw new BadRequestException('CSV file required');
    }
    return this.classes.importEnrollmentsCsv(file.buffer, user);
  }

  @Post('groups')
  @Roles(Role.ADMIN)
  createGroup(
    @Body() dto: CreateClassGroupDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.classes.createGroup(dto, user);
  }

  @Post('groups/bulk-delete')
  @Roles(Role.ADMIN)
  bulkRemoveGroups(@Body() dto: BulkIdsDto, @CurrentUser() user: AuthUser) {
    return this.classes.bulkRemoveGroups(dto.ids, user);
  }

  @Patch('groups/:id')
  @Roles(Role.ADMIN)
  updateGroup(
    @Param('id') id: string,
    @Body() dto: UpdateClassGroupDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.classes.updateGroup(id, dto, user);
  }

  @Delete('groups/:id')
  @Roles(Role.ADMIN)
  removeGroup(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.classes.removeGroup(id, user);
  }

  @Get('my-children')
  @Roles(Role.PARENT)
  myChildren(@CurrentUser() user: AuthUser) {
    return this.classes.myChildren(user);
  }

  @Post('parent-links')
  @Roles(Role.ADMIN)
  linkParent(@Body() dto: ParentLinkDto, @CurrentUser() user: AuthUser) {
    return this.classes.linkParent(dto, user);
  }

  @Post('bulk-delete')
  @Roles(Role.ADMIN)
  bulkRemove(@Body() dto: BulkIdsDto, @CurrentUser() user: AuthUser) {
    return this.classes.bulkRemove(dto.ids, user);
  }

  @Get(':id/students')
  @Roles(Role.ADMIN, Role.TEACHER)
  listStudents(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.classes.listStudents(id, user);
  }

  @Get(':id/students/:studentId/progress')
  @Roles(Role.ADMIN, Role.TEACHER)
  studentProgress(
    @Param('id') id: string,
    @Param('studentId') studentId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.classes.studentProgress(id, studentId, user);
  }

  @Get(':id')
  @Roles(Role.ADMIN, Role.TEACHER)
  findOne(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.classes.findOne(id, user);
  }

  @Post()
  @Roles(Role.ADMIN)
  create(@Body() dto: CreateClassDto, @CurrentUser() user: AuthUser) {
    return this.classes.create(dto, user);
  }

  @Patch(':id')
  @Roles(Role.ADMIN)
  update(
    @Param('id') id: string,
    @Body() dto: UpdateClassDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.classes.update(id, dto, user);
  }

  @Delete(':id')
  @Roles(Role.ADMIN)
  remove(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.classes.remove(id, user);
  }

  @Post(':id/enrollments')
  @Roles(Role.ADMIN)
  enroll(
    @Param('id') id: string,
    @Body() dto: EnrollDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.classes.enroll(id, dto, user);
  }

  @Delete(':id/enrollments/:studentId')
  @Roles(Role.ADMIN)
  unenroll(
    @Param('id') id: string,
    @Param('studentId') studentId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.classes.unenroll(id, studentId, user);
  }
}
