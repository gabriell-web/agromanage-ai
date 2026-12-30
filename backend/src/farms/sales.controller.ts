import { lockWriter } from './farm-access.js';
import { Query } from '@nestjs/common';
import { SeasonPipe } from './season.js';
import { createHash, createHmac, randomBytes } from 'node:crypto';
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
import type { Prisma } from '../generated/prisma/client.js';
import { readableFarm } from './farm-access.js';
import { harvestInput } from './harvests.controller.js';

const input = harvestInput.safeExtend({
  priceCents: z.int().min(1).max(99999999999),
  harvestMilli: z.int().min(1).max(1000000000).optional(),
  receivedCents: z.int().min(0).max(99999999999).optional(),
  buyer: z.string().trim().min(1).max(80).optional(),
  dueDate: z.iso.date().optional(),
  confirmation: z.string().length(64).optional(),
});
const key = randomBytes(32);
type Weight = { quantityMilli: bigint; unit: string; unitGrams: number | null };
export function weight(r: Weight) {
  if (r.unit === 'kg') return r.quantityMilli;
  if (r.unit === 't') return r.quantityMilli * 1000n;
  return (r.quantityMilli / 1000n) * BigInt(r.unitGrams!);
}
export function totalPrice(quantity: bigint, price: bigint) {
  const total = (quantity * price + 500n) / 1000n;
  if (total < 1n || total > 99999999999n)
    throw new BadRequestException('Valor fora do limite.');
  return total;
}
const author = { select: { name: true } } as const;
const select = {
  id: true,
  date: true,
  amountCents: true,
  author,
  sale: {
    include: {
      harvest: { select: { quantityMilli: true } },
      receipts: {
        include: { author },
        orderBy: [{ date: 'asc' }, { createdAt: 'asc' }],
      },
    },
  },
} satisfies Prisma.MovementSelect;
function iso(date: Date) {
  return date.toISOString().slice(0, 10);
}
export function paid(s: {
  initialReceivedCents: bigint | null;
  receipts: { amountCents: bigint }[];
}) {
  return s.initialReceivedCents === null
    ? null
    : s.receipts.reduce((a, r) => a + r.amountCents, s.initialReceivedCents);
}
type Row = Prisma.MovementGetPayload<{ select: typeof select }>;
function output(row: Row) {
  const sale = row.sale!;
  return {
    id: row.id,
    authorName: row.author?.name ?? null,
    harvestId: sale.harvestId,
    buyer: sale.buyer,
    dueDate: sale.dueDate ? iso(sale.dueDate) : null,
    initialReceivedCents:
      sale.initialReceivedCents === null
        ? null
        : Number(sale.initialReceivedCents),
    receivedCents:
      sale.initialReceivedCents === null ? null : Number(paid(sale)),
    receipts: sale.receipts.map((r) => ({
      id: r.id,
      date: iso(r.date),
      authorName: r.author.name,
      amountCents: Number(r.amountCents),
    })),
    date: row.date.toISOString().slice(0, 10),
    unit: sale.unit,
    unitGrams: sale.unitGrams,
    quantityMilli: Number(sale.quantityMilli),
    priceCents: Number(sale.priceCents),
    amountCents: Number(row.amountCents),
    confirmedShortage: sale.confirmedShortage,
  };
}
const live = { sale: { isNot: null }, revisions: { none: { deleted: true } } };

export function available(
  events: { date: string; grams: bigint }[],
  day: string,
) {
  // Uma venda retroativa também pode comprometer saídas posteriores.
  const days = new Map<string, bigint>([[day, 0n]]);
  for (const e of events) days.set(e.date, (days.get(e.date) ?? 0n) + e.grams);
  let balance = 0n,
    limit: bigint | undefined;
  let limitingDate = day;
  for (const date of [...days.keys()].sort()) {
    balance += days.get(date)!;
    if (date >= day && (limit === undefined || balance < limit)) {
      limit = balance;
      limitingDate = date;
    }
  }
  return { limit: limit!, limitingDate, balance };
}

type Tx = Prisma.TransactionClient;
function delta(h: Weight & { kind: string }) {
  return h.kind === 'colheita' ? weight(h) : -weight(h);
}
async function inventory(
  tx: Tx,
  farmId: string,
  seasonNo: number,
  date: string,
) {
  const harvests = await tx.harvest.findMany({
    where: { farmId, seasonNo },
    select: {
      date: true,
      kind: true,
      unit: true,
      unitGrams: true,
      quantityMilli: true,
    },
  });
  const sales = await tx.movement.findMany({
    where: { farmId, seasonNo, ...live },
    select: { date: true, sale: true },
  });
  return available(
    [
      ...harvests.map((h) => ({
        date: h.date.toISOString().slice(0, 10),
        grams: delta(h),
      })),
      ...sales.map((m) => ({
        date: iso(m.date),
        grams: -weight(m.sale!),
      })),
    ],
    date,
  );
}

@Controller('auth/farms/:farmId/sales')
@UseGuards(ThrottlerGuard)
export class SalesController {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  @Post('receipts')
  async receive(
    @CurrentUser() account: Account,
    @Param('farmId') farmId: string,
    @Body() body: unknown,
    @Query('season', new SeasonPipe()) seasonNo = 1,
  ) {
    const parsed = z
      .strictObject({
        requestId: z.uuidv4(),
        saleId: z.string().max(80),
        date: harvestInput.shape.date,
        amountCents: z.int().min(1).max(99999999999),
      })
      .safeParse(body);
    if (!parsed.success) throw new BadRequestException();
    const { requestId, date, saleId, amountCents } = parsed.data;
    const id =
      'pay_' +
      createHash('sha256')
        .update(JSON.stringify([farmId, account.id, requestId.toLowerCase()]))
        .digest('base64url');
    return this.prisma.$transaction(async (tx) => {
      await lockWriter(tx, farmId, account, seasonNo);
      const row = await tx.movement.findFirst({
        where: { id: saleId, farmId, seasonNo, ...live },
        select,
      });
      if (!row?.sale) throw new NotFoundException();
      const prior = await tx.receipt.findUnique({ where: { id } });
      if (prior) {
        if (
          prior.saleId !== saleId ||
          iso(prior.date) !== date ||
          prior.amountCents !== BigInt(amountCents)
        )
          throw new ConflictException();
        return { id };
      }
      const received = paid(row.sale);
      if (date < iso(row.date)) throw new BadRequestException();
      if (received === null || received + BigInt(amountCents) > row.amountCents)
        throw new ConflictException();
      await tx.receipt.create({
        data: {
          id,
          saleId,
          date: new Date(date),
          amountCents: BigInt(amountCents),
          authorId: account.id,
        },
      });
      return { id };
    });
  }
  @Post('outflows')
  async outflow(
    @CurrentUser() account: Account,
    @Param('farmId') farmId: string,
    @Body() body: unknown,
    @Query('season', new SeasonPipe()) seasonNo = 1,
  ) {
    const parsed = harvestInput
      .safeExtend({
        kind: z.enum(['perda', 'consumo', 'doacao', 'ajuste']),
        reason: z.string().trim().min(1).max(120).optional(),
      })
      .safeParse(body);
    if (
      !parsed.success ||
      (parsed.data.kind === 'ajuste' && !parsed.data.reason)
    )
      throw new BadRequestException();
    const { requestId, date, unit, unitGrams, quantityMilli, kind, reason } =
      parsed.data;
    const id =
      'out_' +
      createHash('sha256')
        .update(JSON.stringify([farmId, account.id, requestId.toLowerCase()]))
        .digest('base64url');
    return this.prisma.$transaction(async (tx) => {
      await lockWriter(tx, farmId, account, seasonNo);
      const prior = await tx.harvest.findUnique({ where: { id } });
      if (prior) {
        if (
          prior.seasonNo !== seasonNo ||
          iso(prior.date) !== date ||
          prior.kind !== kind ||
          prior.reason !== (reason ?? null) ||
          prior.unit !== unit ||
          prior.unitGrams !== unitGrams ||
          prior.quantityMilli !== BigInt(quantityMilli)
        )
          throw new ConflictException();
        return { id };
      }
      const { limit } = await inventory(tx, farmId, seasonNo, date);
      const entry = { unit, unitGrams, quantityMilli: BigInt(quantityMilli) };
      if (weight(entry) > limit) throw new ConflictException();
      await tx.harvest.create({
        data: {
          id,
          farmId,
          seasonNo,
          date: new Date(date),
          authorId: account.id,
          kind,
          reason,
          ...entry,
        },
      });
      return { id };
    });
  }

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
        movements: {
          where: { ...live, seasonNo },
          select,
          orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
        },
        harvests: {
          where: { seasonNo },
          select: {
            id: true,
            author,
            date: true,
            kind: true,
            reason: true,
            unit: true,
            unitGrams: true,
            quantityMilli: true,
          },
          orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
        },
      },
    });
    if (!farm) throw new NotFoundException();
    const stock =
      farm.harvests.reduce((s, r) => s + delta(r), 0n) -
      farm.movements.reduce((s, r) => s + weight(r.sale!), 0n);
    return {
      harvests: farm.harvests.map(({ author, ...h }) => ({
        ...h,
        date: iso(h.date),
        authorName: author.name,
        quantityMilli: Number(h.quantityMilli),
      })),
      stock: Number(stock),
      sales: farm.movements.map(output),
    };
  }
  @Post()
  @Header('Cache-Control', 'no-store')
  async create(
    @CurrentUser() account: Account,
    @Param('farmId') farmId: string,
    @Body() body: unknown,
    @Query('season', new SeasonPipe()) seasonNo = 1,
  ) {
    const parsed = input.safeParse(body);
    if (!parsed.success) throw new BadRequestException();
    const { unit, date, unitGrams, requestId, confirmation } = parsed.data;
    const quantityMilli = BigInt(parsed.data.quantityMilli),
      priceCents = BigInt(parsed.data.priceCents);
    const amountCents = totalPrice(quantityMilli, priceCents);
    const { harvestMilli, receivedCents, buyer, dueDate } = parsed.data;
    const initialReceivedCents =
      receivedCents === undefined ? null : BigInt(receivedCents);
    if (
      (harvestMilli !== undefined &&
        (harvestMilli < parsed.data.quantityMilli ||
          (unitGrams !== null && harvestMilli % 1000 !== 0))) ||
      (initialReceivedCents !== null && initialReceivedCents > amountCents) ||
      (initialReceivedCents === null && (harvestMilli || buyer || dueDate)) ||
      (dueDate && (dueDate < date || initialReceivedCents === amountCents))
    )
      throw new BadRequestException();
    const id =
      'sale_' +
      createHash('sha256')
        .update(JSON.stringify([farmId, account.id, requestId.toLowerCase()]))
        .digest('base64url');
    const sold = weight({ unit, quantityMilli, unitGrams });
    return this.prisma.$transaction(async (tx) => {
      await lockWriter(tx, farmId, account, seasonNo);
      const prior = await tx.movement.findUnique({
        where: { id },
        select: {
          ...select,
          seasonNo: true,
          revisions: { select: { deleted: true } },
        },
      });
      if (prior) {
        const s = prior.sale;
        if (
          !s ||
          prior.seasonNo !== seasonNo ||
          prior.revisions.length ||
          s.unit !== unit ||
          s.quantityMilli !== quantityMilli ||
          s.unitGrams !== unitGrams ||
          s.priceCents !== priceCents ||
          (s.harvest ? Number(s.harvest.quantityMilli) : undefined) !==
            harvestMilli ||
          s.initialReceivedCents !== initialReceivedCents ||
          s.buyer !== (buyer ?? null) ||
          (s.dueDate ? iso(s.dueDate) : undefined) !== dueDate ||
          output(prior).date !== date
        )
          throw new ConflictException();
        return { sale: output(prior) };
      }
      const { limit, limitingDate, balance } = await inventory(
        tx,
        farmId,
        seasonNo,
        date,
      );
      const harvestId = harvestMilli ? 'h_' + id.slice(5) : null;
      if (harvestId && harvestMilli) {
        const inserted = await tx.harvest.createMany({
          data: [
            {
              id: harvestId,
              farmId,
              seasonNo,
              authorId: account.id,
              date: new Date(date),
              unit,
              unitGrams,
              quantityMilli: BigInt(harvestMilli),
            },
          ],
          skipDuplicates: true,
        });
        if (!inserted.count) throw new ConflictException();
      }
      const shortage = !harvestId && sold > limit;
      if (shortage) {
        const token = createHmac('sha256', key)
          .update(
            JSON.stringify([
              id,
              date,
              unit,
              unitGrams,
              String(quantityMilli),
              String(priceCents),
              receivedCents,
              buyer,
              dueDate,
              String(limit),
              seasonNo,
              limitingDate,
              String(balance),
            ]),
          )
          .digest('hex');
        if (confirmation !== token)
          throw new ConflictException({
            warning: {
              token,
              seasonNo,
              limitingDate,
              available: Number(limit),
              missing: Number(sold - limit),
            },
          });
      }
      const desc =
        Number(quantityMilli) / 1000 +
        ' ' +
        unit +
        (unitGrams ? ' × ' + unitGrams / 1000 + ' kg' : '');
      const saved = await tx.movement.create({
        data: {
          id,
          farmId,
          authorId: account.id,
          seasonNo,
          type: 'receita',
          category: 'Venda',
          description: desc.replaceAll('.', ','),
          amountCents,
          date: new Date(date + 'T00:00:00Z'),
        },
        select: { id: true },
      });
      await tx.sale.create({
        data: {
          movementId: saved.id,
          harvestId,
          initialReceivedCents,
          buyer,
          dueDate: dueDate ? new Date(dueDate) : null,
          unit,
          unitGrams,
          quantityMilli,
          priceCents,
          confirmedShortage: shortage,
        },
      });
      return {
        sale: output(
          await tx.movement.findUniqueOrThrow({ where: { id }, select }),
        ),
      };
    });
  }
}
