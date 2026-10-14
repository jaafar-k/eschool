import { Module, type ExecutionContext } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { PrismaModule } from './prisma/prisma.module.js';
import { AuthModule } from './auth/auth.module.js';
import { UsersModule } from './users/users.module.js';
import { SchoolsModule } from './schools/schools.module.js';
import { ClassesModule } from './classes/classes.module.js';
import { AttendanceModule } from './attendance/attendance.module.js';
import { AnnouncementsModule } from './announcements/announcements.module.js';
import { GradesModule } from './grades/grades.module.js';
import { SemestersModule } from './semesters/semesters.module.js';
import { HomeworkModule } from './homework/homework.module.js';
import { DashboardModule } from './dashboard/dashboard.module.js';
import { CoursesModule } from './courses/courses.module.js';
import { ScheduleModule } from './schedule/schedule.module.js';
import { MessagesModule } from './messages/messages.module.js';
import { AttachmentsModule } from './attachments/attachments.module.js';
import { CommentsModule } from './comments/comments.module.js';
import { AuditModule } from './audit/audit.module.js';

/** Named "auth" throttler must not apply school-wide - Nest runs every named limit on every route. */
function skipAuthThrottleUnlessLoginOrRefresh(context: ExecutionContext) {
  const req = context.switchToHttp().getRequest<{ url?: string }>();
  const path = (req.url ?? '').split('?')[0];
  return !(path.endsWith('/auth/login') || path.endsWith('/auth/refresh'));
}

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    // default: general API; auth: login/refresh only (stricter via @Throttle on AuthController).
    ThrottlerModule.forRoot([
      { name: 'default', ttl: 60_000, limit: 120 },
      {
        name: 'auth',
        ttl: 60_000,
        limit: 5,
        skipIf: skipAuthThrottleUnlessLoginOrRefresh,
      },
    ]),
    PrismaModule,
    AuthModule,
    UsersModule,
    SchoolsModule,
    ClassesModule,
    AttendanceModule,
    AnnouncementsModule,
    GradesModule,
    SemestersModule,
    HomeworkModule,
    DashboardModule,
    CoursesModule,
    ScheduleModule,
    MessagesModule,
    AttachmentsModule,
    CommentsModule,
    AuditModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule {}
