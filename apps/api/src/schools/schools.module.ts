import { Module } from '@nestjs/common';
import { SchoolsController } from './schools.controller';
import { PublicController } from './public.controller';
import { SchoolsService } from './schools.service';

@Module({
  controllers: [SchoolsController, PublicController],
  providers: [SchoolsService],
  exports: [SchoolsService],
})
export class SchoolsModule {}
