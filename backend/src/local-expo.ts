import { INestApplication } from '@nestjs/common';

export function pilotOrigin(input: string | undefined) {
  if (
    !input ||
    !input.startsWith('https://') ||
    new URL(input).origin !== input
  )
    throw new Error('APP_ORIGIN deve conter a origem HTTPS sem barra final.');
  return input;
}

export const localOrigins =
  process.env.NODE_ENV === 'production'
    ? []
    : ['http://localhost:8081', 'http://127.0.0.1:8081'];

export const trustedOrigins =
  process.env.NODE_ENV === 'production'
    ? [pilotOrigin(process.env.APP_ORIGIN)]
    : localOrigins;

export function allowLocalExpo(app: INestApplication) {
  app.enableCsrfProtection({ trustedOrigins });
  if (!localOrigins.length) return;
  app.enableCors({
    origin: localOrigins,
    credentials: true,
    methods: ['GET', 'POST'],
    allowedHeaders: ['Content-Type'],
  });
}
