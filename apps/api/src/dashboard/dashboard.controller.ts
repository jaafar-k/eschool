import { Controller, Get, UseGuards } from '@nestjs/common';
import { Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { RolesGuard } from '../common/roles.guard';
import { Roles, CurrentUser, AuthUser } from '../common/decorators';
import { AssignmentType } from '@prisma/client';

@Controller('dashboard')
@UseGuards(JwtAuthGuard, RolesGuard)
export class DashboardController {
  constructor(private prisma: PrismaService) {}

  @Get('stats')
  @Roles(Role.ADMIN)
  async stats(@CurrentUser() user: AuthUser) {
    const now = new Date();
    const today = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
    );
    const tomorrow = new Date(today);
    tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
    const dayAfter = new Date(tomorrow);
    dayAfter.setUTCDate(dayAfter.getUTCDate() + 1);

    const day = today.getUTCDay();
    const daysFromMonday = (day + 6) % 7;
    const weekStart = new Date(today);
    weekStart.setUTCDate(weekStart.getUTCDate() - daysFromMonday);
    const weekEnd = new Date(weekStart);
    weekEnd.setUTCDate(weekEnd.getUTCDate() + 7);

    const schoolId = user.schoolId;
    const [
      students,
      classes,
      attendanceToday,
      homeworkTomorrow,
      testsThisWeek,
    ] = await Promise.all([
      this.prisma.user.count({ where: { schoolId, role: Role.STUDENT } }),
      this.prisma.classRoom.count({ where: { schoolId } }),
      this.prisma.attendanceSession.count({
        where: { date: today, class: { schoolId } },
      }),
      this.prisma.assignment.count({
        where: {
          type: AssignmentType.HOMEWORK,
          dueAt: { gte: tomorrow, lt: dayAfter },
          class: { schoolId },
        },
      }),
      this.prisma.assignment.count({
        where: {
          type: AssignmentType.TEST,
          dueAt: { gte: weekStart, lt: weekEnd },
          class: { schoolId },
        },
      }),
    ]);

    return {
      students,
      classes,
      attendanceToday,
      homeworkTomorrow,
      testsThisWeek,
    };
  }
}
