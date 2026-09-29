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
import { Role } from '@prisma/client';
import { GradesService } from './grades.service';
import {
  CreateGradeDto,
  GradeQueryDto,
  StudentSheetQueryDto,
  UpdateGradeDto,
} from './dto';
import { BulkIdsDto } from '../common/bulk-ids.dto';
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

  @Post('bulk-delete')
  @Roles(Role.ADMIN, Role.TEACHER)
  bulkRemove(@Body() dto: BulkIdsDto, @CurrentUser() user: AuthUser) {
    return this.grades.bulkRemove(dto.ids, user);
  }

  @Get('students')
  @Roles(Role.ADMIN, Role.TEACHER)
  listStudents(@CurrentUser() user: AuthUser) {
    return this.grades.listStudents(user);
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
