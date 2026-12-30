import { CurrentUser } from '@nestjs/authentication';
import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Header,
  Inject,
  NotFoundException,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { z } from 'zod';
import type { Account } from '../auth/account-session.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { lockActiveFarm, readableFarm } from './farm-access.js';

const rule = z.strictObject({
  version: z.int().min(0).max(2147483646),
  shares: z
    .array(
      z.strictObject({
        name: z
          .string()
          .trim()
          .min(1)
          .max(40)
          .regex(/^[^\p{Cc}\p{Zl}\p{Zp}]+$/u)
          .regex(/[^\p{C}\p{Z}]/u)
          .transform((v) => v.normalize('NFC').replace(/\s+/gu, ' ')),
        share: z.int().min(0).max(10000),
      }),
    )
    .min(2)
    .refine(
      (rows) =>
        rows.reduce((sum, row) => sum + row.share, 0) === 10000 &&
        new Set(rows.map((r) => r.name.toLocaleLowerCase('pt-BR'))).size ===
          rows.length,
    ),
});
const fields = { version: true, shares: true } as const;
const stale = 'A partilha mudou. Confira a versão atual antes de salvar.';

@Controller('auth/farms/:farmId/split')
@UseGuards(ThrottlerGuard)
export class SplitController {
  constructor(@Inject(PrismaService) private readonly db: PrismaService) {}
  @Get()
  @Header('Cache-Control', 'no-store')
  async read(@CurrentUser() user: Account, @Param('farmId') farmId: string) {
    const farm = await this.db.farm.findFirst({
      where: { id: farmId, ...readableFarm(user.id) },
      select: {
        splits: { orderBy: { version: 'desc' }, take: 1, select: fields },
      },
    });
    if (!farm) throw new NotFoundException();
    return farm.splits[0] ?? { version: 0, shares: [] };
  }
  @Post()
  @Header('Cache-Control', 'no-store')
  async save(
    @CurrentUser() user: Account,
    @Param('farmId') farmId: string,
    @Body() body: unknown,
  ) {
    const parsed = rule.safeParse(body);
    if (!parsed.success)
      throw new BadRequestException('Confira os nomes e a soma de 100%.');
    const { version, shares } = parsed.data;
    return this.db.$transaction(async (tx) => {
      await lockActiveFarm(tx, farmId);
      const farm = await tx.farm.findFirst({
        where: { id: farmId, ownerId: user.id },
        select: {
          splits: {
            orderBy: { version: 'desc' },
            take: 1,
            select: { version: true },
          },
        },
      });
      if (!farm) throw new NotFoundException();
      if ((farm.splits[0]?.version ?? 0) !== version)
        throw new ConflictException(stale);
      try {
        return await tx.farmSplit.create({
          data: {
            farm: { connect: { id: farmId, ownerId: user.id } },
            version: version + 1,
            shares,
          },
          select: fields,
        });
      } catch (error) {
        if ((error as { code?: string }).code === 'P2002')
          throw new ConflictException(stale);
        throw error;
      }
    });
  }
}
