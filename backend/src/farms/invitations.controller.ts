import { CurrentUser } from '@nestjs/authentication';
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Inject,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { z } from 'zod';
import type { Account } from '../auth/account-session.js';
import { InvitationsService } from './invitations.service.js';

const input = z.strictObject({
  email: z.string().trim().max(254).toLowerCase().pipe(z.email()),
  role: z.enum(['reader', 'contributor']).default('reader'),
});

const changeAccess = z.strictObject({
  userId: z.uuid(),
  joinedAt: z.iso.datetime(),
  currentRole: z.enum(['reader', 'contributor']),
  action: z.enum(['reader', 'contributor', 'revoke']),
});

@Controller('auth')
@UseGuards(ThrottlerGuard)
export class InvitationsController {
  constructor(
    @Inject(InvitationsService) private readonly service: InvitationsService,
  ) {}

  @Post('farms/:farmId/invitations')
  @Header('Cache-Control', 'no-store')
  invite(
    @CurrentUser() account: Account,
    @Param('farmId') farmId: string,
    @Body() body: unknown,
  ) {
    const parsed = input.safeParse(body);
    if (!parsed.success || parsed.data.email === account.email)
      throw new BadRequestException(
        'Confira a permissão e informe o e-mail de outra pessoa.',
      );
    return this.service.invite(
      account,
      farmId,
      parsed.data.email,
      parsed.data.role,
    );
  }

  @Post('farms/:farmId/access')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  change(
    @CurrentUser() account: Account,
    @Param('farmId') farmId: string,
    @Body() body: unknown,
  ) {
    const parsed = changeAccess.safeParse(body);
    if (
      !parsed.success ||
      parsed.data.userId === account.id ||
      parsed.data.action === parsed.data.currentRole
    )
      throw new BadRequestException(
        'Escolha outro participante e uma alteração válida.',
      );
    return this.service.change(account, farmId, parsed.data);
  }

  @Get('farms/:farmId/access')
  @Header('Cache-Control', 'no-store')
  access(@CurrentUser() account: Account, @Param('farmId') farmId: string) {
    return this.service.access(account, farmId);
  }

  @Get('farms/:farmId/invitations')
  @Header('Cache-Control', 'no-store')
  sent(@CurrentUser() account: Account, @Param('farmId') farmId: string) {
    return this.service.sent(account, farmId);
  }

  @Get('invitations')
  @Header('Cache-Control', 'no-store')
  incoming(@CurrentUser() account: Account) {
    return this.service.incoming(account);
  }

  @Post('invitations/:id/accept')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  accept(@CurrentUser() account: Account, @Param('id') id: string) {
    return this.service.decide(account, id, 'accepted');
  }

  @Post('invitations/:id/decline')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  decline(@CurrentUser() account: Account, @Param('id') id: string) {
    return this.service.decide(account, id, 'declined');
  }

  @Post('invitations/:id/cancel')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  cancel(@CurrentUser() account: Account, @Param('id') id: string) {
    return this.service.decide(account, id, 'cancelled');
  }
}
