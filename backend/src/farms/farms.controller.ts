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

import { activeMembership, readableFarm } from './farm-access.js';

const required = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .regex(/[^\p{C}\p{Z}]/u);
const farmInput = z.strictObject({
  name: required,
  crop: required,
  municipality: required,
  description: z.string().trim().max(100).optional(),
});

const version = z.int().min(0).max(2147483646);
const mutation = z.discriminatedUnion('action', [
  farmInput.extend({ action: z.literal('edit'), version }),
  z.strictObject({ action: z.literal('archive'), version }),
  z.strictObject({ action: z.literal('reopen'), version }),
]);
const fields = {
  archivedAt: true,
  version: true,
  id: true,
  name: true,
  crop: true,
  municipality: true,
  description: true,
} as const;

// The session cookie is scoped to /auth.
@Controller('auth/farms')
@UseGuards(ThrottlerGuard)
export class FarmsController {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async list(@CurrentUser() account: Account) {
    const farms = await this.prisma.farm.findMany({
      where: readableFarm(account.id),
      select: {
        ...fields,
        ownerId: true,
        members: {
          where: activeMembership(account.id),
          select: { role: true },
        },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    return farms.flatMap(({ ownerId, members, ...farm }) => {
      const role = ownerId === account.id ? 'owner' : members[0]?.role;
      return role
        ? [
            {
              ...farm,
              role,
              ...(role === 'contributor' && !farm.archivedAt
                ? { canCreate: true }
                : {}),
            },
          ]
        : [];
    });
  }

  @Get('overview')
  @Header('Cache-Control', 'no-store')
  async overview(@CurrentUser() account: Account) {
    const values = {
      type: true,
      date: true,
      category: true,
      amountCents: true,
    } as const;
    const farms = await this.prisma.farm.findMany({
      where: readableFarm(account.id),
      select: {
        ...fields,
        ownerId: true,
        members: {
          where: activeMembership(account.id),
          select: { role: true },
        },
        movements: {
          select: {
            id: true,
            ...values,
            revisions: {
              orderBy: { version: 'desc' },
              take: 1,
              select: { ...values, deleted: true },
            },
          },
        },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    return farms.flatMap(({ ownerId, members, movements, ...farm }) => {
      const role = ownerId === account.id ? 'owner' : members[0]?.role;
      if (!role) return [];
      return [
        {
          ...farm,
          role,
          ...(role === 'contributor' && !farm.archivedAt
            ? { canCreate: true }
            : {}),
          movements: movements.flatMap((row) => {
            const latest = row.revisions[0];
            if (latest?.deleted) return [];
            const { date, type, category, amountCents } = latest ?? row;
            return [
              {
                id: row.id,
                date: date.toISOString().slice(0, 10),
                type,
                category,
                amountCents: Number(amountCents),
              },
            ];
          }),
        },
      ];
    });
  }

  @Post(':farmId/settings')
  @Header('Cache-Control', 'no-store')
  async settings(
    @CurrentUser() account: Account,
    @Param('farmId') farmId: string,
    @Body() body: unknown,
  ) {
    const parsed = mutation.safeParse(body);
    if (!parsed.success)
      throw new BadRequestException('Confira os dados da roça.');
    const change = parsed.data;
    return this.prisma.$transaction(async (tx) => {
      const where = { id: farmId, ownerId: account.id };
      const rows = await tx.farm.updateManyAndReturn({
        where: {
          ...where,
          version: change.version,
          archivedAt: change.action === 'reopen' ? { not: null } : null,
        },
        data: {
          version: { increment: 1 },
          ...(change.action === 'edit'
            ? {
                name: change.name,
                crop: change.crop,
                municipality: change.municipality,
                description: change.description || null,
              }
            : { archivedAt: change.action === 'archive' ? new Date() : null }),
        },
        select: fields,
      });
      if (!rows.length) {
        if (!(await tx.farm.findFirst({ where, select: { id: true } })))
          throw new NotFoundException('Roça indisponível.');
        throw new ConflictException('Esta roça mudou. Atualize a lista.');
      }
      if (change.action === 'archive') {
        await tx.farmInvitation.updateMany({
          where: { farmId, status: 'pending' },
          data: { status: 'cancelled', closedAt: new Date() },
        });
      }
      return { ...rows[0], role: 'owner' };
    });
  }
  @Post()
  @Header('Cache-Control', 'no-store')
  async create(@CurrentUser() account: Account, @Body() input: unknown) {
    const result = farmInput.safeParse(input);
    if (!result.success)
      throw new BadRequestException('Confira os dados da roça.');
    const { name, crop, municipality, description } = result.data;
    const farm = await this.prisma.farm.create({
      data: {
        ownerId: account.id,
        name,
        crop,
        municipality,
        description: description || null,
      },
      select: fields,
    });
    return { ...farm, role: 'owner' };
  }
}
