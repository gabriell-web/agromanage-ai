import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { join } from 'node:path';
import { access, mkdir, writeFile, unlink } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { AuthModule } from './auth/auth.module.js';
import { VerificationMail } from './auth/verification-mail.js';
import { ReadyController } from './ready.controller.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { allowLocalExpo } from './local-expo.js';

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [AppController, ReadyController],
  providers: [AppService],
})
class PilotModule {}

async function start() {
  const photos = process.env.PHOTO_DIR;
  if (process.env.NODE_ENV !== 'production' || !photos)
    throw new Error('Configure o ambiente de produção e PHOTO_DIR.');
  const web = join(process.cwd(), 'web');
  await access(join(web, 'index.html'));
  await mkdir(photos, { recursive: true, mode: 0o700 });
  const probe = join(photos, randomUUID());
  await writeFile(probe, '', { flag: 'wx' });
  await unlink(probe);
  const app = await NestFactory.create<NestExpressApplication>(PilotModule, {
    logger: false,
    abortOnError: false,
  });
  app.get(VerificationMail).checkConfig();
  app.enableShutdownHooks();
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: { 'img-src': ["'self'", 'data:', 'blob:'] },
      },
    }),
  );
  allowLocalExpo(app);
  app.useStaticAssets(web, { dotfiles: 'deny', index: 'index.html' });
  await app.listen(
    Number(process.env.PORT || 3000),
    process.env.HOST || '127.0.0.1',
  );
  console.log('AgroManage AI disponível.');
}
start().catch(() => {
  console.error(
    'Falha ao iniciar o piloto. Confira a origem, arquivos, e-mail, fotos e banco.',
  );
  process.exit(1);
});
