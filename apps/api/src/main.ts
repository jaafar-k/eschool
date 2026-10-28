import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import {
  ExpressAdapter,
  NestExpressApplication,
} from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { requireCorsOriginsForDeploy } from './common/cors-origin.js';
import { ensureRuntimePaths, sqlitePath } from './paths.js';

async function bootstrap() {
  ensureRuntimePaths();
  // PrismaService reads DATABASE_URL; default for Vercel/local if unset.
  if (!process.env.DATABASE_URL?.trim()) {
    process.env.DATABASE_URL = `file:${sqlitePath()}`;
  }
  // Deployed: require allowlist (also gates cookie CSRF). Local: open CORS ok.
  const corsOrigin = requireCorsOriginsForDeploy();
  const app = await NestFactory.create<NestExpressApplication>(
    AppModule,
    new ExpressAdapter(),
  );
  app.setGlobalPrefix('api/v1');
  app.enableCors({
    origin: corsOrigin.length ? corsOrigin : true,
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
