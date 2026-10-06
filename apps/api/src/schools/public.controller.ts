import {
  Controller,
  Get,
  NotFoundException,
  Param,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import * as fs from 'fs';
import * as path from 'path';
import { LOGOS_DIR } from './schools.service.js';

@Controller('public')
export class PublicController {
  @Get('logos/:filename')
  serveLogo(@Param('filename') filename: string, @Res() res: Response) {
    // Prevent path traversal — only a single basename under logos/
    const safe = path.basename(filename);
    if (!safe || safe !== filename || safe.includes('..')) {
      throw new NotFoundException();
    }
    const filePath = path.join(LOGOS_DIR, safe);
    if (!fs.existsSync(filePath)) {
      throw new NotFoundException();
    }
    const ext = path.extname(safe).toLowerCase();
    const mime =
      ext === '.png'
        ? 'image/png'
        : ext === '.jpg' || ext === '.jpeg'
          ? 'image/jpeg'
          : ext === '.webp'
            ? 'image/webp'
            : ext === '.gif'
              ? 'image/gif'
              : ext === '.svg'
                ? 'image/svg+xml'
                : 'application/octet-stream';
    res.setHeader('Content-Type', mime);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.sendFile(filePath);
  }
}
