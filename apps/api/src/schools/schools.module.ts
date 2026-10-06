import { Module } from '@nestjs/common';
import { SchoolsController } from './schools.controller.js';
import { PublicController } from './public.controller.js';
import { SchoolsService } from './schools.service.js';

@Module({
  controllers: [SchoolsController, PublicController],
  providers: [SchoolsService],
  exports: [SchoolsService],
})
export class SchoolsModule {}
