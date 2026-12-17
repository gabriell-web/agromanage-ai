import { CurrentUser } from '@nestjs/authentication';
import {
  BadRequestException,
  Body,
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

const inputSchema = z.strictObject({
  type: z.enum(['receita', 'despesa']),
  amountCents: z.int().min(1).max(99_999_999_999),
  category: z
    .string()
    .trim()
    .min(1)
    .max(50)
    .regex(/[^\p{C}\p{Z}]/u),
  description: z.string().trim().max(100).optional(),
  date: z.iso.date().refine((date) => !date.startsWith('0000')),
});
const select = {
  id: true,
  type: true,
  amountCents: true,
  date: true,
  category: true,
  description: true,
} as const;

function serialize(row: {
  id: string;
  type: string;
  amountCents: bigint;
  date: Date;
  category: string;
  description: string | null;
}) {
  // A coluna tem limite inferior ao maior inteiro exato de JavaScript.
  return {
    ...row,
    amountCents: Number(row.amountCents),
    date: row.date.toISOString().slice(0, 10),
  };
}

@Controller('auth/farms/:farmId/movements')
@UseGuards(ThrottlerGuard)
export class MovementsController {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  private async checkOwner(id: string, ownerId: string) {
    const farm = await this.prisma.farm.findFirst({
      where: { id, ownerId },
      select: { id: true },
    });
    if (!farm) throw new NotFoundException('Roça não encontrada.');
  }

  @Get()
  @Header('Cache-Control', 'no-store')
  async list(@CurrentUser() account: Account, @Param('farmId') farmId: string) {
    await this.checkOwner(farmId, account.id);
    const rows = await this.prisma.movement.findMany({
      where: { farmId, farm: { ownerId: account.id } },
      select,
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
    });
    return rows.map(serialize);
  }

  @Post()
  @Header('Cache-Control', 'no-store')
  async create(
    @CurrentUser() account: Account,
    @Param('farmId') farmId: string,
    @Body() body: unknown,
  ) {
    const result = inputSchema.safeParse(body);
    if (!result.success)
      throw new BadRequestException('Confira o valor, a categoria e a data.');
    await this.checkOwner(farmId, account.id);
    const { type, date, amountCents, category, description } = result.data;
    const saved = await this.prisma.movement.create({
      data: {
        farm: { connect: { id: farmId, ownerId: account.id } },
        type,
        category,
        description: description || null,
        amountCents: BigInt(amountCents),
        date: new Date(date + 'T00:00:00.000Z'),
      },
      select,
    });
    return serialize(saved);
  }
}
