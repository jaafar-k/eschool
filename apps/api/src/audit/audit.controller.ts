import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { Role } from '../prisma/enums.js';
import { AuditService } from './audit.service.js';
import { AuditQueryDto } from './dto.js';
import { JwtAuthGuard } from '../common/jwt-auth.guard.js';
import { RolesGuard } from '../common/roles.guard.js';
import { Roles, CurrentUser, AuthUser } from '../common/decorators.js';

@Controller('audit-logs')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AuditController {
  constructor(private audit: AuditService) {}

  @Get()
  @Roles(Role.ADMIN)
  list(@Query() query: AuditQueryDto, @CurrentUser() user: AuthUser) {
    return this.audit.list(query, user);
  }
}
