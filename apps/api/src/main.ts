import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import {
  ExpressAdapter,
  NestExpressApplication,
} from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { ensureRuntimePaths, sqlitePath } from './paths.js';

async function bootstrap() {
  ensureRuntimePaths();
  // PrismaService reads DATABASE_URL; default for Vercel/local if unset.
  if (!process.env.DATABASE_URL?.trim()) {
    process.env.DATABASE_URL = `file:${sqlitePath()}`;
  }
  const app = await NestFactory.create<NestExpressApplication>(
    AppModule,
    new ExpressAdapter(),
  );
  app.setGlobalPrefix('api/v1');
  // Prefer explicit origins in production; open CORS only for local/dev.
  // Bare hosts (no scheme) are treated as https://… so Vercel env is harder to mis-set.
  const corsOrigin = process.env.CORS_ORIGIN?.split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((o) => (/^https?:\/\//i.test(o) ? o : `https://${o}`));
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
  await app.listen(process.env.PORT ?? 3000);
}
bootstrap();
