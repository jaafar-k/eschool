import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { ClassesService } from './classes.service';
import {
  CreateClassDto,
  CreateClassGroupDto,
  EnrollDto,
  ParentLinkDto,
  UpdateClassDto,
  UpdateClassGroupDto,
} from './dto';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { RolesGuard } from '../common/roles.guard';
import { Roles, CurrentUser, AuthUser } from '../common/decorators';

@Controller('classes')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ClassesController {
  constructor(private classes: ClassesService) {}

  @Get()
  @Roles(Role.ADMIN, Role.TEACHER)
  findAll(@CurrentUser() user: AuthUser) {
    return this.classes.findAll(user);
  }

  @Get('groups')
  @Roles(Role.ADMIN, Role.TEACHER)
  findGroups(@CurrentUser() user: AuthUser) {
    return this.classes.findGroups(user);
  }

  @Post('groups')
  @Roles(Role.ADMIN)
  createGroup(
    @Body() dto: CreateClassGroupDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.classes.createGroup(dto, user);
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

  @Post(':id/enrollments')
  @Roles(Role.ADMIN)
  enroll(
    @Param('id') id: string,
    @Body() dto: EnrollDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.classes.enroll(id, dto, user);
  }
}
