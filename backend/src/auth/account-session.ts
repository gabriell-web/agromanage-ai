import { Inject, Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry,
  SessionCookieProvider,
  type SessionRecord,
} from '@nestjs/authentication';
import { PrismaService } from '../prisma/prisma.service.js';

export type Account = { id: string; email: string; name: string | null };

@Injectable()
export class AccountSession extends SessionCookieProvider<Account> {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuthenticationRegistry) registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerProvider(this);
  }

  validate(session: SessionRecord) {
    return this.prisma.user.findFirst({
      where: { id: session.userId, emailVerifiedAt: { not: null } },
      select: { id: true, email: true, name: true },
    });
  }
}
