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
import { GradesService } from './grades.service.js';
import {
  CreateGradeDto,
  GradeQueryDto,
  ListGradeStudentsQueryDto,
  StudentSheetQueryDto,
  UpdateGradeDto,
} from './dto.js';
import { BulkIdsDto } from '../common/bulk-ids.dto.js';
import { JwtAuthGuard } from '../common/jwt-auth.guard.js';
import { RolesGuard } from '../common/roles.guard.js';
import { Roles, CurrentUser, AuthUser } from '../common/decorators.js';

@Controller('grades')
@UseGuards(JwtAuthGuard, RolesGuard)
export class GradesController {
  constructor(private grades: GradesService) {}

  @Post()
  @Roles(Role.ADMIN, Role.TEACHER)
  create(@Body() dto: CreateGradeDto, @CurrentUser() user: AuthUser) {
    return this.grades.create(dto, user);
  }

  @Post('bulk-delete')
  @Roles(Role.ADMIN, Role.TEACHER)
  bulkRemove(@Body() dto: BulkIdsDto, @CurrentUser() user: AuthUser) {
    return this.grades.bulkRemove(dto.ids, user);
  }

  @Get('export')
  @Roles(Role.ADMIN)
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="grades.csv"')
  async exportCsv(@CurrentUser() user: AuthUser, @Res() res: Response) {
    const csv = await this.grades.exportCsv(user);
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
    return this.grades.importCsv(file.buffer, user);
  }

  @Get('students')
  @Roles(Role.ADMIN, Role.TEACHER)
  listStudents(
    @Query() query: ListGradeStudentsQueryDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.grades.listStudents(query, user);
  }

  @Get('students/:studentId/sheet')
  @Roles(Role.ADMIN, Role.TEACHER)
  studentSheet(
    @Param('studentId') studentId: string,
    @Query() query: StudentSheetQueryDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.grades.getStudentSheet(studentId, user, query.classId);
  }

  @Get()
  list(@Query() query: GradeQueryDto, @CurrentUser() user: AuthUser) {
    return this.grades.list(query, user);
  }

  @Get(':id')
  @Roles(Role.ADMIN, Role.TEACHER)
  getOne(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.grades.getOne(id, user);
  }

  @Patch(':id')
  @Roles(Role.ADMIN, Role.TEACHER)
  update(
    @Param('id') id: string,
    @Body() dto: UpdateGradeDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.grades.update(id, dto, user);
  }

  @Delete(':id')
  @Roles(Role.ADMIN, Role.TEACHER)
  remove(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.grades.remove(id, user);
  }
}
