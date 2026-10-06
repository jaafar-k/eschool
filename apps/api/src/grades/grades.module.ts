import { Module } from '@nestjs/common';
import { GradesService } from './grades.service.js';
import { GradesController } from './grades.controller.js';
import { AuditModule } from '../audit/audit.module.js';

@Module({
  imports: [AuditModule],
  controllers: [GradesController],
  providers: [GradesService],
})
export class GradesModule {}
