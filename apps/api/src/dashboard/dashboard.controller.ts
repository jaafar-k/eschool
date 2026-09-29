import { Controller, Get, UseGuards } from '@nestjs/common';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { RolesGuard } from '../common/roles.guard';
import { Roles, CurrentUser, AuthUser } from '../common/decorators';
import { DashboardService } from './dashboard.service';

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
