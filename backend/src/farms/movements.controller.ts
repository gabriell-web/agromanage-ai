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

import { readableFarm } from './farm-access.js';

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
const creation = inputSchema.extend({ requestId: z.uuidv4().optional() });
const fields = {
  author: { select: { name: true } },
  type: true,
  amountCents: true,
  date: true,
  category: true,
  description: true,
} as const;
const select = { id: true, ...fields } as const;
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

function serialize(row: Values & { id: string; revisions?: Revision[] }) {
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

  @Get()
  @Header('Cache-Control', 'no-store')
  async list(@CurrentUser() account: Account, @Param('farmId') farmId: string) {
    const access = readableFarm(account.id);
    const farm = await this.prisma.farm.findFirst({
      where: { id: farmId, ...access },
      select: { ownerId: true },
    });
    if (!farm) throw new NotFoundException('Roça não encontrada.');
    const owner = farm.ownerId === account.id;
    const rows = await this.prisma.movement.findMany({
      where: { farmId, farm: owner ? { ownerId: account.id } : access },
      select: withHistory,
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
    });
    return rows
      .filter((row) => !row.revisions.at(-1)?.deleted)
      .map((row) =>
        owner
          ? serialize(row)
          : {
              id: row.id,
              authorName: row.author?.name ?? null,
              ...values(row.revisions.at(-1) ?? row),
              history: [],
            },
      )
      .sort((a, b) => b.date.localeCompare(a.date));
  }

  @Post(':movementId/deletions')
  @Header('Cache-Control', 'no-store')
  async remove(
    @CurrentUser() account: Account,
    @Param('farmId') farmId: string,
    @Param('movementId') id: string,
    @Body() body: unknown,
  ) {
    const parsed = correction.pick({ version: true }).safeParse(body);
    if (!parsed.success)
      throw new BadRequestException('Confira a versão do lançamento.');
    return this.revise(account, farmId, id, parsed.data.version);
  }

  @Post(':movementId/corrections')
  @Header('Cache-Control', 'no-store')
  async correct(
    @CurrentUser() account: Account,
    @Param('farmId') farmId: string,
    @Param('movementId') id: string,
    @Body() body: unknown,
  ) {
    const parsed = correction.safeParse(body);
    if (!parsed.success)
      throw new BadRequestException('Confira os dados da correção.');
    return this.revise(account, farmId, id, parsed.data.version, parsed.data);
  }

  private async revise(
    account: Account,
    farmId: string,
    id: string,
    version: number,
    change?: z.infer<typeof correction>,
  ) {
    const where = { id, farmId, farm: { ownerId: account.id } };
    const original = await this.prisma.movement.findFirst({
      where,
      select: withHistory,
    });
    if (!original || original.revisions.at(-1)?.deleted)
      throw new NotFoundException('Lançamento não encontrado.');
    const current = serialize(original);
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
      const next = await this.prisma.movementRevision.create({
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
  }

  @Post()
  @Header('Cache-Control', 'no-store')
  async create(
    @CurrentUser() account: Account,
    @Param('farmId') farmId: string,
    @Body() body: unknown,
  ) {
    const result = creation.safeParse(body);
    if (!result.success)
      throw new BadRequestException('Confira o valor, a categoria e a data.');
    const { type, date, amountCents, category, description, requestId } =
      result.data;
    return this.prisma.$transaction(async (tx) => {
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
      const entry = {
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
          data: [{ id, farmId, authorId: account.id, ...entry }],
          skipDuplicates: true,
        });
        const original = await tx.movement.findFirst({
          where: { id, farmId, authorId: account.id },
          select: withHistory,
        });
        if (
          !original ||
          original.revisions.at(-1)?.deleted ||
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
          ...entry,
        },
        select,
      });
      return farm
        ? serialize(saved)
        : {
            id: saved.id,
            authorName: saved.author?.name ?? null,
            ...values(saved),
            history: [],
          };
    });
  }
}
