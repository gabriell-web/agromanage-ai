import {
  Controller,
  Get,
  Header,
  Inject,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { PrismaService } from './prisma/prisma.service.js';

@Controller('ready')
export class ReadyController {
  constructor(@Inject(PrismaService) private readonly db: PrismaService) {}

  @Public()
  @Get()
  @Header('Cache-Control', 'no-store')
  async ready() {
    try {
      await this.db
        .$queryRaw`SELECT 1 FROM "LoginSession" CROSS JOIN "ProfilePhoto" LIMIT 0`;
    } catch {
      throw new ServiceUnavailableException(
        'Serviço temporariamente indisponível.',
      );
    }
    return { status: 'ok' };
  }
}
