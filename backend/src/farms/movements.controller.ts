import { paidBy } from './paid-by.js';
import { Query } from '@nestjs/common';
import { SeasonPipe, checkSeason } from './season.js';
import { createHash } from 'node:crypto';
import { CurrentUser } from '@nestjs/authentication';
import {
  BadRequestException,
  ConflictException,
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

import { lockWriter, lockActiveFarm, readableFarm } from './farm-access.js';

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
import type { Prisma } from '../generated/prisma/client.js';

const origin = z.union([z.literal('FARM'), z.literal('SELF'), z.uuid()]);
export async function resolveOrigin(
  tx: Prisma.TransactionClient,
  farmId: string,
  authorId: string,
  value: string,
) {
  if (value === 'FARM') return { source: 'FARM' as const, payerId: null };
  const payerId = value === 'SELF' ? authorId : value;
  if (payerId !== authorId) {
    const owner = await tx.farm.findFirst({
      where: { id: farmId, ownerId: payerId },
      select: { id: true },
    });
    if (!owner) {
      const active = await tx.$queryRaw<{ userId: string }[]>`
        SELECT "userId" FROM "FarmMember" WHERE "farmId"=${farmId}
        AND "userId"=${payerId} AND "revokedAt" IS NULL FOR SHARE`;
      if (!active.length)
        throw new BadRequestException('Confira o participante da roça.');
    }
  }
  return { source: 'PERSONAL' as const, payerId };
}

type PaymentInfo = {
  initialSource?: string | null;
  initialPayer?: { name: string | null } | null;
  initialPaidCents?: bigint | null;
  payments?: {
    source?: string | null;
    payer?: { name: string | null } | null;
    id: string;
    amountCents: bigint;
    date: Date;
    author: { name: string | null };
  }[];
};
export function expenseInfo(row: PaymentInfo) {
  if (row.initialPaidCents == null) return {};
  const items = row.payments ?? [];
  return {
    expense: {
      initialPaidCents: Number(row.initialPaidCents),
      source: row.initialSource ?? null,
      payerName: row.initialPayer?.name ?? null,
      paidCents: Number(
        items.reduce((total, r) => total + r.amountCents, row.initialPaidCents),
      ),
      payments: items.map((r) => ({
        id: r.id,
        date: r.date.toISOString().slice(0, 10),
        amountCents: Number(r.amountCents),
        authorName: r.author.name,
        source: r.source ?? null,
        payerName: r.payer?.name ?? null,
      })),
    },
  };
}
const paymentInput = z.strictObject({
  origin,
  requestId: z.uuidv4(),
  date: inputSchema.shape.date,
  amountCents: inputSchema.shape.amountCents,
});
const creation = inputSchema.extend({
  origin: origin.optional(),
  requestId: z.uuidv4().optional(),
  initialPaidCents: z.int().min(0).max(99999999999).optional(),
});
const fields = {
  author: { select: { name: true } },
  type: true,
  amountCents: true,
  date: true,
  category: true,
  description: true,
} as const;
const select = {
  id: true,
  ...fields,
  initialPaidCents: true,
  initialSource: true,
  initialPayerId: true,
  initialPayer: fields.author,
  payments: {
    select: {
      id: true,
      date: true,
      amountCents: true,
      source: true,
      payerId: true,
      payer: fields.author,
      author: fields.author,
    },
    orderBy: { date: 'asc' },
  },
} as const;
const revisionSelect = {
  ...fields,
  deleted: true,
  version: true,
  changedAt: true,
} as const;
const withHistory = {
  ...select,
  revisions: { select: revisionSelect, orderBy: { version: 'asc' } },
} as const;
const correction = inputSchema.extend({
  version: z.int().min(0).max(2147483646),
});
const stale = 'Lançamento alterado. Reabra a roça antes de corrigir.';

type Values = {
  author: { name: string | null } | null;
  type: 'receita' | 'despesa';
  amountCents: bigint;
  date: Date;
  category: string;
  description: string | null;
};
type Revision = Values & { deleted: boolean; version: number; changedAt: Date };
function values(row: Values) {
  return {
    type: row.type,
    amountCents: Number(row.amountCents),
    date: row.date.toISOString().slice(0, 10),
    category: row.category,
    description: row.description,
  };
}

function serialize(
  row: PaymentInfo & Values & { id: string; revisions?: Revision[] },
) {
  const revisions = row.revisions ?? [];
  const latest = revisions.at(-1);
  const history = revisions
    .map((revision, i) => ({
      ...values(i === 0 ? row : revisions[i - 1]),
      changedAt: revision.changedAt.toISOString(),
      changedBy: revision.author?.name ?? null,
    }))
    .reverse();
  return {
    ...expenseInfo(row),
    id: row.id,
    authorName: row.author?.name ?? null,
    ...values(latest ?? row),
    version: latest?.version ?? 0,
    history,
  };
}

@Controller('auth/farms/:farmId/movements')
@UseGuards(ThrottlerGuard)
export class MovementsController {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  @Post(':movementId/payments')
  @Header('Cache-Control', 'no-store')
  async pay(
    @CurrentUser() account: Account,
    @Param('farmId') farmId: string,
    @Param('movementId') movementId: string,
    @Body() body: unknown,
    @Query('season', new SeasonPipe()) seasonNo = 1,
  ) {
    const parsed = paymentInput.safeParse(body);
    if (
      !parsed.success ||
      parsed.data.date > new Date().toISOString().slice(0, 10)
    )
      throw new BadRequestException();
    const { date, requestId, amountCents } = parsed.data;
    const id =
      'payment_' +
      createHash('sha256')
        .update(JSON.stringify([farmId, account.id, requestId.toLowerCase()]))
        .digest('base64url');
    return this.prisma.$transaction(async (tx) => {
      await lockWriter(tx, farmId, account, seasonNo);
      const row = await tx.movement.findFirst({
        where: { id: movementId, farmId, seasonNo },
        select: withHistory,
      });
      if (!row || row.revisions.at(-1)?.deleted) throw new NotFoundException();
      const current = serialize(row);
      if (current.type !== 'despesa' || !current.expense)
        throw new ConflictException();
      const funding = await resolveOrigin(
        tx,
        farmId,
        account.id,
        parsed.data.origin,
      );
      const prior = await tx.expensePayment.findUnique({ where: { id } });
      if (prior) {
        if (
          prior.source !== funding.source ||
          prior.payerId !== funding.payerId ||
          prior.movementId !== movementId ||
          prior.date.toISOString().slice(0, 10) !== date ||
          prior.amountCents !== BigInt(amountCents)
        )
          throw new ConflictException();
        return { id };
      }
      if (date < current.date) throw new BadRequestException();
      if (amountCents > current.amountCents - current.expense.paidCents)
        throw new ConflictException();
      await tx.expensePayment.create({
        data: {
          id,
          movementId,
          ...funding,
          date: new Date(date),
          amountCents: BigInt(amountCents),
          authorId: account.id,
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
    @Query('payments') payments?: string,
  ) {
    const access = readableFarm(account.id);
    const farm = await this.prisma.farm.findFirst({
      where: { id: farmId, ...access },
      select: {
        ownerId: true,
        archivedAt: true,
        owner: { select: { id: true, name: true } },
        members: {
          where: { revokedAt: null },
          select: { role: true, user: { select: { id: true, name: true } } },
        },
      },
    });
    if (!farm) throw new NotFoundException('Roça não encontrada.');
    const owner = farm.ownerId === account.id;
    const rows = await this.prisma.movement.findMany({
      where: {
        farmId,
        seasonNo,
        farm: owner ? { ownerId: account.id } : access,
      },
      select: withHistory,
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
    });
    const rowsOut = rows
      .filter((row) => !row.revisions.at(-1)?.deleted)
      .map((row) =>
        owner
          ? serialize(row)
          : {
              ...expenseInfo(row),
              id: row.id,
              authorName: row.author?.name ?? null,
              ...values(row.revisions.at(-1) ?? row),
              history: [],
            },
      )
      .sort((a, b) => b.date.localeCompare(a.date));
    if (payments !== '1') return rowsOut;
    const writer =
      owner ||
      farm.members.some(
        (m) => m.user.id === account.id && m.role === 'contributor',
      );
    const payers =
      writer && !farm.archivedAt
        ? [farm.owner, ...farm.members.map((m) => m.user)].filter(
            (u) => u.id !== account.id,
          )
        : [];
    return { rows: rowsOut, payers, paidBy: paidBy(rows, account.id) };
  }

  @Post(':movementId/deletions')
  @Header('Cache-Control', 'no-store')
  async remove(
    @CurrentUser() account: Account,
    @Param('farmId') farmId: string,
    @Param('movementId') id: string,
    @Body() body: unknown,
    @Query('season', new SeasonPipe()) seasonNo = 1,
  ) {
    const parsed = correction
      .pick({ version: true })
      .extend({ checkedCents: z.int().min(0).optional() })
      .safeParse(body);
    if (!parsed.success)
      throw new BadRequestException('Confira a versão do lançamento.');
    return this.revise(
      account,
      farmId,
      id,
      seasonNo,
      parsed.data.version,
      undefined,
      parsed.data.checkedCents,
    );
  }

  @Post(':movementId/corrections')
  @Header('Cache-Control', 'no-store')
  async correct(
    @CurrentUser() account: Account,
    @Param('farmId') farmId: string,
    @Param('movementId') id: string,
    @Body() body: unknown,
    @Query('season', new SeasonPipe()) seasonNo = 1,
  ) {
    const parsed = correction.safeParse(body);
    if (!parsed.success)
      throw new BadRequestException('Confira os dados da correção.');
    return this.revise(
      account,
      farmId,
      id,
      seasonNo,
      parsed.data.version,
      parsed.data,
    );
  }

  private async revise(
    account: Account,
    farmId: string,
    id: string,
    seasonNo: number,
    version: number,
    change?: z.infer<typeof correction>,
    checkedCents?: number,
  ) {
    return this.prisma.$transaction(async (tx) => {
      await lockActiveFarm(tx, farmId);
      const where = { id, farmId, seasonNo, farm: { ownerId: account.id } };
      const original = await tx.movement.findFirst({
        where,
        select: withHistory,
      });
      if (!original || original.revisions.at(-1)?.deleted)
        throw new NotFoundException('Lançamento não encontrado.');
      if (change && id.startsWith('sale_'))
        throw new ConflictException('Cancele a venda e registre novamente.');
      if (!change && id.startsWith('sale_')) {
        const sale = await tx.sale.findUniqueOrThrow({
          where: { movementId: id },
          include: { receipts: true },
        });
        const received = sale.receipts.reduce(
          (n, r) => n + r.amountCents,
          sale.initialReceivedCents ?? 0n,
        );
        if (received > 0n && Number(received) !== checkedCents)
          throw new ConflictException({ receivedCents: Number(received) });
      }
      const current = serialize(original);
      if (current.expense) {
        const paid = current.expense.paidCents;
        if (
          change &&
          (change.type !== 'despesa' ||
            change.amountCents < paid ||
            (paid > 0 && change.date !== current.date))
        )
          throw new ConflictException('Confira os pagamentos vinculados.');
        if (!change && paid > 0 && checkedCents !== paid)
          throw new ConflictException({ receivedCents: paid });
      }
      if (current.version !== version) throw new ConflictException(stale);
      const { date, type, amountCents, category, description } =
        change ?? current;
      const detail = description || null;
      if (
        change &&
        current.date === date &&
        current.type === type &&
        current.amountCents === amountCents &&
        current.category === category &&
        current.description === detail
      )
        throw new BadRequestException('Altere pelo menos um campo.');
      try {
        // A chave composta impede duas correções concorrentes da mesma versão.
        const next = await tx.movementRevision.create({
          data: {
            movement: { connect: where },
            author: { connect: { id: account.id } },
            version: version + 1,
            deleted: !change,
            type,
            category,
            description: detail,
            amountCents: BigInt(amountCents),
            date: new Date(date + 'T00:00:00Z'),
          },
          select: revisionSelect,
        });
        if (!change) return { id, deleted: true };
        return serialize({
          ...original,
          revisions: [...original.revisions, next],
        });
      } catch (error) {
        if (
          error &&
          typeof error === 'object' &&
          'code' in error &&
          error.code === 'P2002'
        )
          throw new ConflictException(stale);
        throw error;
      }
    });
  }

  @Post()
  @Header('Cache-Control', 'no-store')
  async create(
    @CurrentUser() account: Account,
    @Param('farmId') farmId: string,
    @Body() body: unknown,
    @Query('season', new SeasonPipe()) seasonNo = 1,
  ) {
    const result = creation.safeParse(body);
    if (!result.success)
      throw new BadRequestException('Confira o valor, a categoria e a data.');
    const initial = result.data.initialPaidCents;
    if (Boolean(initial) !== Boolean(result.data.origin))
      throw new BadRequestException('Confira a origem do pagamento.');
    if (
      initial !== undefined &&
      (!result.data.requestId ||
        result.data.type !== 'despesa' ||
        initial > result.data.amountCents ||
        (initial > 0 &&
          result.data.date > new Date().toISOString().slice(0, 10)))
    )
      throw new BadRequestException();
    const { type, date, amountCents, category, description, requestId } =
      result.data;
    return this.prisma.$transaction(async (tx) => {
      await lockActiveFarm(tx, farmId);
      const farm = await tx.farm.findFirst({
        where: { id: farmId, ownerId: account.id },
        select: { id: true },
      });
      if (!farm) {
        // A mudança de função ou revogação aguarda o fim desta gravação.
        const active = await tx.$queryRaw<{ userId: string }[]>`
          SELECT "userId" FROM "FarmMember"
          WHERE "farmId"=${farmId} AND "userId"=${account.id}
            AND "role"='contributor' AND "revokedAt" IS NULL FOR SHARE`;
        if (!active.length)
          throw new NotFoundException('Roça indisponível para lançamento.');
      }
      await checkSeason(tx, farmId, seasonNo);
      const funding = result.data.origin
        ? await resolveOrigin(tx, farmId, account.id, result.data.origin)
        : null;
      const entry = {
        ...(initial === undefined ? {} : { initialPaidCents: BigInt(initial) }),
        type,
        category,
        description: description || null,
        amountCents: BigInt(amountCents),
        date: new Date(date + 'T00:00:00.000Z'),
      };
      if (requestId) {
        // A chave primária resolve inclusive envios concorrentes da mesma operação.
        const id =
          'm_' +
          createHash('sha256')
            .update(
              JSON.stringify([farmId, account.id, requestId.toLowerCase()]),
            )
            .digest('base64url');
        await tx.movement.createMany({
          data: [
            {
              id,
              farmId,
              seasonNo,
              authorId: account.id,
              ...entry,
              initialSource: funding?.source,
              initialPayerId: funding?.payerId,
            },
          ],
          skipDuplicates: true,
        });
        const original = await tx.movement.findFirst({
          where: { id, farmId, seasonNo, authorId: account.id },
          select: withHistory,
        });
        if (
          !original ||
          original.revisions.at(-1)?.deleted ||
          (original.initialSource ?? null) !== (funding?.source ?? null) ||
          (original.initialPayerId ?? null) !== (funding?.payerId ?? null) ||
          (original.initialPaidCents ?? null) !==
            (entry.initialPaidCents ?? null) ||
          original.type !== entry.type ||
          original.amountCents !== entry.amountCents ||
          original.date.getTime() !== entry.date.getTime() ||
          original.category !== entry.category ||
          original.description !== entry.description
        ) {
          throw new ConflictException(
            'Confira a lista antes de registrar outro lançamento.',
          );
        }
        return farm
          ? serialize(original)
          : {
              ...expenseInfo(original),
              id: original.id,
              authorName: original.author?.name ?? null,
              ...values(original.revisions.at(-1) ?? original),
              history: [],
            };
      }
      // Compatibilidade com versões anteriores do aplicativo.
      const saved = await tx.movement.create({
        data: {
          farm: {
            connect: farm
              ? { id: farmId, ownerId: account.id }
              : { id: farmId },
          },
          author: { connect: { id: account.id } },
          season: { connect: { farmId_number: { farmId, number: seasonNo } } },
          ...entry,
        },
        select,
      });
      return farm
        ? serialize(saved)
        : {
            ...expenseInfo(saved),
            id: saved.id,
            authorName: saved.author?.name ?? null,
            ...values(saved),
            history: [],
          };
    });
  }
}
