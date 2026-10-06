import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import {
  ExpressAdapter,
  NestExpressApplication,
} from '@nestjs/platform-express';
import * as fs from 'fs';
import * as path from 'path';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(
    AppModule,
    new ExpressAdapter(),
  );
  app.setGlobalPrefix('api/v1');
  // Prefer explicit origins in production; open CORS only for local/dev.
  const corsOrigin = process.env.CORS_ORIGIN?.split(',').map((s) => s.trim());
  app.enableCors({
    origin: corsOrigin?.length ? corsOrigin : true,
    credentials: true,
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );
  const uploads = path.join(process.cwd(), 'uploads');
  const logos = path.join(uploads, 'logos');
  if (!fs.existsSync(uploads)) fs.mkdirSync(uploads, { recursive: true });
  if (!fs.existsSync(logos)) fs.mkdirSync(logos, { recursive: true });
  await app.listen(process.env.PORT ?? 3000);
}
bootstrap();
