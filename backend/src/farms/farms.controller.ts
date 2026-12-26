import { CurrentUser } from '@nestjs/authentication';
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  Inject,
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

const fields = {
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
              ...(role === 'contributor' ? { canCreate: true } : {}),
            },
          ]
        : [];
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
