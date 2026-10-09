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
import { CoursesService } from './courses.service.js';
import {
  CourseQueryDto,
  CreateChapterDto,
  CreateCourseDto,
  CreateLessonDto,
  UpdateChapterDto,
  UpdateCourseDto,
  UpdateLessonDto,
} from './dto.js';
import { BulkIdsDto } from '../common/bulk-ids.dto.js';
import { JwtAuthGuard } from '../common/jwt-auth.guard.js';
import { RolesGuard } from '../common/roles.guard.js';
import { Roles, CurrentUser, AuthUser } from '../common/decorators.js';

@Controller('courses')
@UseGuards(JwtAuthGuard, RolesGuard)
export class CoursesController {
  constructor(private courses: CoursesService) {}

  @Get()
  list(@Query() query: CourseQueryDto, @CurrentUser() user: AuthUser) {
    return this.courses.list(query, user);
  }

  @Post('bulk-delete')
  @Roles(Role.ADMIN)
  bulkRemove(@Body() dto: BulkIdsDto, @CurrentUser() user: AuthUser) {
    return this.courses.bulkRemove(dto.ids, user);
  }

  @Get(':id')
  getOne(
    @Param('id') id: string,
    @Query('childId') childId: string | undefined,
    @CurrentUser() user: AuthUser,
  ) {
    return this.courses.getOne(id, user, childId);
  }

  @Post()
  @Roles(Role.ADMIN, Role.TEACHER)
  create(@Body() dto: CreateCourseDto, @CurrentUser() user: AuthUser) {
    return this.courses.create(dto, user);
  }

  @Patch(':id')
  @Roles(Role.ADMIN, Role.TEACHER)
  update(
    @Param('id') id: string,
    @Body() dto: UpdateCourseDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.courses.update(id, dto, user);
  }

  @Delete(':id')
  @Roles(Role.ADMIN, Role.TEACHER)
  remove(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.courses.remove(id, user);
  }

  @Post(':id/chapters')
  @Roles(Role.ADMIN, Role.TEACHER)
  addChapter(
    @Param('id') id: string,
    @Body() dto: CreateChapterDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.courses.addChapter(id, dto, user);
  }

  @Patch('chapters/:chapterId')
  @Roles(Role.ADMIN, Role.TEACHER)
  updateChapter(
    @Param('chapterId') chapterId: string,
    @Body() dto: UpdateChapterDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.courses.updateChapter(chapterId, dto, user);
  }

  @Post('chapters/:chapterId/lessons')
  @Roles(Role.ADMIN, Role.TEACHER)
  addLesson(
    @Param('chapterId') chapterId: string,
    @Body() dto: CreateLessonDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.courses.addLesson(chapterId, dto, user);
  }

  @Patch('lessons/:lessonId')
  @Roles(Role.ADMIN, Role.TEACHER)
  updateLesson(
    @Param('lessonId') lessonId: string,
    @Body() dto: UpdateLessonDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.courses.updateLesson(lessonId, dto, user);
  }

}
