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
import { HomeworkService } from './homework.service';
import {
  AssignmentQueryDto,
  CompletionDto,
  CreateAssignmentDto,
  CreateStepDto,
  FocusQueryDto,
  GradeCompletionDto,
  UpdateAssignmentDto,
  UpdateStepDto,
} from './dto';
import { BulkIdsDto } from '../common/bulk-ids.dto';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { RolesGuard } from '../common/roles.guard';
import { Roles, CurrentUser, AuthUser } from '../common/decorators';

@Controller('assignments')
@UseGuards(JwtAuthGuard, RolesGuard)
export class HomeworkController {
  constructor(private homework: HomeworkService) {}

  @Get('focus')
  focus(@Query() query: FocusQueryDto, @CurrentUser() user: AuthUser) {
    return this.homework.focus(query, user);
  }

  @Post('bulk-delete')
  @Roles(Role.ADMIN, Role.TEACHER)
  bulkRemove(@Body() dto: BulkIdsDto, @CurrentUser() user: AuthUser) {
    return this.homework.bulkRemove(dto.ids, user);
  }

  @Get()
  @Roles(Role.ADMIN, Role.TEACHER, Role.STUDENT, Role.PARENT)
  list(@Query() query: AssignmentQueryDto, @CurrentUser() user: AuthUser) {
    return this.homework.list(query, user);
  }

  @Get(':id/students')
  @Roles(Role.ADMIN, Role.TEACHER)
  listStudents(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.homework.listStudentStatuses(id, user);
  }

  @Get(':id')
  @Roles(Role.ADMIN, Role.TEACHER, Role.STUDENT, Role.PARENT)
  getOne(
    @Param('id') id: string,
    @Query('childId') childId: string | undefined,
    @CurrentUser() user: AuthUser,
  ) {
    return this.homework.getOne(id, user, childId);
  }

  @Post()
  @Roles(Role.ADMIN, Role.TEACHER)
  create(@Body() dto: CreateAssignmentDto, @CurrentUser() user: AuthUser) {
    return this.homework.create(dto, user);
  }

  @Patch(':id')
  @Roles(Role.ADMIN, Role.TEACHER)
  update(
    @Param('id') id: string,
    @Body() dto: UpdateAssignmentDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.homework.update(id, dto, user);
  }

  @Delete(':id')
  @Roles(Role.ADMIN, Role.TEACHER)
  remove(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.homework.remove(id, user);
  }

  @Post(':id/steps')
  @Roles(Role.ADMIN, Role.TEACHER)
  createStep(
    @Param('id') id: string,
    @Body() dto: CreateStepDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.homework.createStep(id, dto, user);
  }

  @Patch('steps/:stepId')
  @Roles(Role.ADMIN, Role.TEACHER)
  updateStep(
    @Param('stepId') stepId: string,
    @Body() dto: UpdateStepDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.homework.updateStep(stepId, dto, user);
  }

  @Delete('steps/:stepId')
  @Roles(Role.ADMIN, Role.TEACHER)
  deleteStep(
    @Param('stepId') stepId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.homework.deleteStep(stepId, user);
  }

  @Patch(':id/completion')
  @Roles(Role.STUDENT, Role.PARENT, Role.TEACHER, Role.ADMIN)
  completion(
    @Param('id') id: string,
    @Body() dto: CompletionDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.homework.setCompletion(id, dto, user);
  }

  @Patch(':id/grade')
  @Roles(Role.ADMIN, Role.TEACHER)
  grade(
    @Param('id') id: string,
    @Body() dto: GradeCompletionDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.homework.gradeCompletion(id, dto, user);
  }
}
