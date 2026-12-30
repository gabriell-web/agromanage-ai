import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  HttpCode,
  Inject,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  CurrentUser,
  PasswordHasher,
  SessionService,
} from '@nestjs/authentication';
import { ThrottlerGuard } from '@nestjs/throttler';
import { z } from 'zod';
import { rm } from 'node:fs/promises';
import { PrismaService } from '../prisma/prisma.service.js';
import { PHOTO_DIR, photoPath } from './photo.controller.js';
import type { Account } from './account-session.js';

@Controller('auth')
@UseGuards(ThrottlerGuard)
export class CloseAccountController {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(PasswordHasher) private readonly hasher: PasswordHasher,
    @Inject(SessionService) private readonly sessions: SessionService,
    @Inject(PHOTO_DIR) private readonly photos: string | null,
  ) {}
  @Post('close-account')
  @HttpCode(204)
  async close(@CurrentUser() account: Account, @Body() body: unknown) {
    const input = z
      .strictObject({
        password: z.string().min(1).max(4096),
        confirmation: z.literal('EXCLUIR'),
      })
      .safeParse(body);
    if (!input.success) throw new BadRequestException();
    const stored = await this.db.user.findUnique({
      where: { id: account.id },
      select: { passwordHash: true },
    });
    if (
      !stored ||
      !(await this.hasher.verify(input.data.password, stored.passwordHash))
    )
      throw new BadRequestException();
    await this.db.$transaction(async (tx) => {
      const invitation = await tx.farmInvitation.findFirst({
        where: { email: account.email },
        select: { id: true },
      });
      if (invitation) throw new ConflictException();
      const removed = await tx.user.deleteMany({
        where: {
          id: account.id,
          passwordHash: stored.passwordHash,
          farms: { none: {} },
          memberships: { none: {} },
          invitationsSent: { none: {} },
          movements: { none: {} },
          harvests: { none: {} },
          revisions: { none: {} },
          receipts: { none: {} },
          expensePayments: { none: {} },
          initialExpenses: { none: {} },
          paidExpenses: { none: {} },
        },
      });
      if (removed.count !== 1) throw new ConflictException();
      if (this.photos !== null)
        await rm(photoPath(this.photos, account.id), { force: true });
    });
    await this.sessions.revokeAll(account.id);
  }
}
