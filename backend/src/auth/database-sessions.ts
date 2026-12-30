import { Inject, Injectable } from '@nestjs/common';
import {
  AuthenticationStorage,
  type SessionRecord,
  type SessionStore,
} from '@nestjs/authentication';
import type { LoginSession } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

function unpack(row: LoginSession): SessionRecord {
  const { mfa, metadata, ...values } = row;
  if (mfa !== null && mfa !== 'pending' && mfa !== 'verified')
    throw new Error('Invalid session state');
  return {
    ...values,
    ...(mfa === null ? {} : { mfa }),
    ...(metadata === null
      ? {}
      : { metadata: JSON.parse(metadata) as Record<string, unknown> }),
  };
}

@Injectable()
export class DatabaseSessions implements SessionStore {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(AuthenticationStorage) storage: AuthenticationStorage,
  ) {
    storage.registerSource({ sessions: this });
  }
  async getSession(id: string) {
    const row = await this.db.loginSession.findUnique({ where: { id } });
    return row ? unpack(row) : undefined;
  }
  async createSession(record: SessionRecord) {
    const { id, userId, createdAt, expiresAt, lastActiveAt, mfa, metadata } =
      record;
    await this.db.$transaction([
      this.db.loginSession.deleteMany({
        where: { expiresAt: { lte: lastActiveAt } },
      }),
      this.db.loginSession.create({
        data: {
          id,
          userId,
          createdAt,
          expiresAt,
          lastActiveAt,
          mfa,
          metadata: JSON.stringify(metadata),
        },
      }),
    ]);
  }
  async touchSession(id: string, lastActiveAt: Date) {
    await this.db.loginSession.updateMany({
      where: { id, lastActiveAt: { lt: lastActiveAt } },
      data: { lastActiveAt },
    });
  }
  async deleteSession(id: string) {
    return (
      (await this.db.loginSession.deleteMany({ where: { id } })).count === 1
    );
  }
  async listUserSessions(userId: string) {
    return (await this.db.loginSession.findMany({ where: { userId } })).map(
      unpack,
    );
  }
  async deleteUserSessions(userId: string) {
    await this.db.loginSession.deleteMany({ where: { userId } });
  }
}
