import {
  Body,
  Controller,
  Delete,
  Get,
  Patch,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Role } from '../prisma/enums.js';
import { memoryStorage } from 'multer';
import { SchoolsService } from './schools.service.js';
import { JwtAuthGuard } from '../common/jwt-auth.guard.js';
import { RolesGuard } from '../common/roles.guard.js';
import { Roles, CurrentUser, AuthUser } from '../common/decorators.js';
import {
  CreateBranchDto,
  SwitchBranchDto,
  UpdateSchoolBrandingDto,
} from './dto.js';

@Controller('schools')
@UseGuards(JwtAuthGuard, RolesGuard)
export class SchoolsController {
  constructor(private schools: SchoolsService) {}

  /** Org-scoped branch list (ADMIN / ORG_ADMIN). */
  @Get()
  @Roles(Role.ADMIN, Role.ORG_ADMIN)
  listBranches(@CurrentUser() user: AuthUser) {
    return this.schools.listBranches(user);
  }

  @Get('mine')
  mine(@CurrentUser() user: AuthUser) {
    return this.schools.mine(user.schoolId);
  }

  @Post()
  @Roles(Role.ORG_ADMIN)
  createBranch(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateBranchDto,
  ) {
    return this.schools.createBranch(user, dto);
  }

  @Post('active')
  @Roles(Role.ORG_ADMIN)
  switchBranch(
    @CurrentUser() user: AuthUser,
    @Body() dto: SwitchBranchDto,
  ) {
    return this.schools.switchBranch(user, dto);
  }

  @Patch('mine')
  @Roles(Role.ADMIN)
  updateMine(
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateSchoolBrandingDto,
  ) {
    return this.schools.updateMine(user.schoolId, dto);
  }

  @Post('mine/logo')
  @Roles(Role.ADMIN)
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 2 * 1024 * 1024 },
    }),
  )
  uploadLogo(
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() user: AuthUser,
  ) {
    return this.schools.uploadLogo(user, file);
  }

  @Delete('mine/logo')
  @Roles(Role.ADMIN)
  clearLogo(@CurrentUser() user: AuthUser) {
    return this.schools.clearLogo(user);
  }
}
