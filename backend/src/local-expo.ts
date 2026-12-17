import { INestApplication } from '@nestjs/common';

export const localOrigins =
  process.env.NODE_ENV === 'production'
    ? []
    : ['http://localhost:8081', 'http://127.0.0.1:8081'];

export function allowLocalExpo(app: INestApplication) {
  app.enableCsrfProtection({ trustedOrigins: localOrigins });
  if (!localOrigins.length) return;
  app.enableCors({
    origin: localOrigins,
    credentials: true,
    methods: ['GET', 'POST'],
    allowedHeaders: ['Content-Type'],
  });
}
