import { Controller, Get, UseGuards } from '@nestjs/common';
import { Role } from '../prisma/enums.js';
import { JwtAuthGuard } from '../common/jwt-auth.guard.js';
import { RolesGuard } from '../common/roles.guard.js';
import { Roles, CurrentUser, AuthUser } from '../common/decorators.js';
import { DashboardService } from './dashboard.service.js';

@Controller('dashboard')
@UseGuards(JwtAuthGuard, RolesGuard)
export class DashboardController {
  constructor(private dashboard: DashboardService) {}

  @Get('stats')
  @Roles(Role.ADMIN)
  stats(@CurrentUser() user: AuthUser) {
    return this.dashboard.stats(user);
  }

  @Get('charts')
  @Roles(Role.ADMIN)
  charts(@CurrentUser() user: AuthUser) {
    return this.dashboard.charts(user);
  }
}
