import { Query } from '@nestjs/common';
import { SeasonPipe, checkSeason } from './season.js';
import { createHash } from 'node:crypto';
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
import { lockActiveFarm, readableFarm } from './farm-access.js';

export const harvestInput = z
  .strictObject({
    requestId: z.uuidv4(),
    date: z.iso
      .date()
      .refine(
        (d) =>
          !d.startsWith('0000') && d <= new Date().toISOString().slice(0, 10),
      ),
    unit: z.enum(['saco', 'caixa', 'kg', 't']),
    quantityMilli: z.int().min(1).max(1000000000),
    unitGrams: z.int().min(1).max(1000000).nullable(),
  })
  .refine((x) =>
    x.unit === 'saco' || x.unit === 'caixa'
      ? x.unitGrams !== null && x.quantityMilli % 1000 === 0
      : x.unitGrams === null,
  );
const fields = {
  id: true,
  date: true,
  unit: true,
  quantityMilli: true,
  unitGrams: true,
} as const;
function serialize(row: {
  id: string;
  date: Date;
  unit: string;
  quantityMilli: bigint;
  unitGrams: number | null;
}) {
  return {
    ...row,
    date: row.date.toISOString().slice(0, 10),
    quantityMilli: Number(row.quantityMilli),
  };
}
@Controller('auth/farms/:farmId/harvests')
@UseGuards(ThrottlerGuard)
export class HarvestsController {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}
  @Get()
  @Header('Cache-Control', 'no-store')
  async list(
    @CurrentUser() account: Account,
    @Param('farmId') farmId: string,
    @Query('season', new SeasonPipe()) seasonNo = 1,
  ) {
    const farm = await this.prisma.farm.findFirst({
      where: { id: farmId, ...readableFarm(account.id) },
      select: {
        harvests: {
          where: { seasonNo, kind: 'colheita' },
          select: fields,
          orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
        },
      },
    });
    if (!farm) throw new NotFoundException();
    return farm.harvests.map(serialize);
  }
  @Post()
  @Header('Cache-Control', 'no-store')
  async create(
    @CurrentUser() account: Account,
    @Param('farmId') farmId: string,
    @Body() body: unknown,
    @Query('season', new SeasonPipe()) seasonNo = 1,
  ) {
    const parsed = harvestInput.safeParse(body);
    if (!parsed.success)
      throw new BadRequestException('Confira os dados da colheita.');
    const { requestId, date, unit, quantityMilli, unitGrams } = parsed.data;
    const id =
      'h_' +
      createHash('sha256')
        .update(JSON.stringify([farmId, account.id, requestId.toLowerCase()]))
        .digest('base64url');
    return this.prisma.$transaction(async (tx) => {
      await lockActiveFarm(tx, farmId);
      const owner = await tx.farm.findFirst({
        where: { id: farmId, ownerId: account.id },
        select: { id: true },
      });
      if (!owner) {
        const active = await tx.$queryRaw<
          { userId: string }[]
        >`SELECT "userId" FROM "FarmMember" WHERE "farmId"=${farmId} AND "userId"=${account.id} AND "role"='contributor' AND "revokedAt" IS NULL FOR SHARE`;
        if (!active.length) throw new NotFoundException();
      }
      await checkSeason(tx, farmId, seasonNo);
      const where = { id, farmId, seasonNo, authorId: account.id };
      await tx.harvest.createMany({
        data: [
          {
            ...where,
            date: new Date(date + 'T00:00:00Z'),
            unit,
            quantityMilli: BigInt(quantityMilli),
            unitGrams,
          },
        ],
        skipDuplicates: true,
      });
      const record = await tx.harvest.findFirst({ where, select: fields });
      if (!record) throw new ConflictException();
      const saved = serialize(record);
      if (
        saved.unit !== unit ||
        saved.quantityMilli !== quantityMilli ||
        saved.unitGrams !== unitGrams ||
        saved.date !== date
      )
        throw new ConflictException();
      return saved;
    });
  }
}
