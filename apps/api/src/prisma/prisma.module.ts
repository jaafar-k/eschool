import { Global, Module } from '@nestjs/common';
import { BlockedWordsService } from '../common/blocked-words.service.js';
import { PrismaService } from './prisma.service.js';

@Global()
@Module({
  providers: [PrismaService, BlockedWordsService],
  exports: [PrismaService, BlockedWordsService],
})
export class PrismaModule {}
