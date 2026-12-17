import { NestFactory } from '@nestjs/core';
import helmet from 'helmet';
import { AppModule, ObserveInstrument } from './app.module.js';

import { allowLocalExpo } from './local-expo.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    instrument: ObserveInstrument,
  });

  app.enableShutdownHooks();
  app.use(helmet());
  allowLocalExpo(app);

  await app.listen(process.env.PORT ?? 3000, process.env.HOST ?? '127.0.0.1');
}

await bootstrap();
