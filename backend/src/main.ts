// Loads backend/.env locally. On Vercel there is no .env file and env vars come from the project.
import 'dotenv/config';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    // The LINE webhook verifies its signature over the raw body.
    rawBody: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // Production goes through the same-site /api rewrite, so CORS is only for local dev.
  if (process.env.NODE_ENV !== 'production' && process.env.FRONTEND_URL) {
    app.enableCors({ origin: process.env.FRONTEND_URL, credentials: true });
  }

  const config = new DocumentBuilder()
    .setTitle('Financial Management System API')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  SwaggerModule.setup('docs', app, () =>
    SwaggerModule.createDocument(app, config),
  );

  await app.listen(process.env.PORT ?? 3001);
}
// Do not top-level await: on Vercel the module must finish loading while listen()
// is still pending, or function init hits its ~10 s limit and every request
// fails with FUNCTION_INVOCATION_FAILED (and no runtime logs).
bootstrap().catch((err: unknown) => {
  console.error('Bootstrap failed', err);
  process.exit(1);
});
