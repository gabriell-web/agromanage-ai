import { CurrentUser } from '@nestjs/authentication';
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  Inject,
  Param,
  ConflictException,
  NotFoundException,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { z } from 'zod';
import type { Account } from '../auth/account-session.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { readableFarm } from './farm-access.js';

const text = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .regex(/[^\p{C}\p{Z}]/u);
const input = z.strictObject({ name: text, crop: text });
const select = { number: true, name: true, crop: true } as const;

@Controller('auth/farms/:farmId/seasons')
@UseGuards(ThrottlerGuard)
export class SeasonsController {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}
  @Get()
  @Header('Cache-Control', 'no-store')
  async list(@CurrentUser() account: Account, @Param('farmId') farmId: string) {
    const farm = await this.prisma.farm.findFirst({
      where: { id: farmId, ...readableFarm(account.id) },
      select: { seasons: { select, orderBy: { number: 'desc' } } },
    });
    if (!farm) throw new NotFoundException();
    return farm.seasons;
  }
  @Post()
  @Header('Cache-Control', 'no-store')
  async create(
    @CurrentUser() account: Account,
    @Param('farmId') farmId: string,
    @Body() body: unknown,
  ) {
    const parsed = input.safeParse(body);
    if (!parsed.success) throw new BadRequestException();
    return this.prisma.$transaction(async (tx) => {
      const farms = await tx.$queryRaw<
        { id: string }[]
      >`SELECT "id" FROM "Farm" WHERE "id"=${farmId} AND "ownerId"=${account.id} AND "archivedAt" IS NULL FOR UPDATE`;
      if (!farms.length) throw new NotFoundException();
      const latest = await tx.season.findFirst({
        where: { farmId },
        orderBy: { number: 'desc' },
        select: { number: true },
      });
      if (!latest) throw new NotFoundException();
      if (
        await tx.season.findFirst({
          where: {
            farmId,
            name: { equals: parsed.data.name, mode: 'insensitive' },
          },
          select: { number: true },
        })
      )
        throw new ConflictException();
      return tx.season.create({
        data: { ...parsed.data, farmId, number: latest.number + 1 },
        select,
      });
    });
  }
}
