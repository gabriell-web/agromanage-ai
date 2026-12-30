import {
  ConflictException,
  HttpException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { lockActiveFarm } from './farm-access.js';
import type { Account } from '../auth/account-session.js';
import { VerificationMail } from '../auth/verification-mail.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Prisma, FarmRole } from '../generated/prisma/client.js';

const details = {
  id: true,
  role: true,
  createdAt: true,
  expiresAt: true,
} as const;
const pending = () => ({
  status: 'pending' as const,
  expiresAt: { gt: new Date() },
});
const unavailable = () => new NotFoundException('Convite indisponível.');
const alreadyMember = () =>
  new ConflictException('Esta pessoa já participa da roça.');

@Injectable()
export class InvitationsService {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(VerificationMail) private readonly mail: VerificationMail,
  ) {}

  private async atomic<T>(work: (tx: Prisma.TransactionClient) => Promise<T>) {
    try {
      return await this.db.$transaction(work, {
        isolationLevel: 'Serializable',
      });
    } catch (e) {
      if (
        e &&
        typeof e === 'object' &&
        'code' in e &&
        (e.code === 'P2034' || e.code === 'P2002')
      )
        throw new ConflictException(
          'O convite mudou. Atualize a lista e tente novamente.',
        );
      throw e;
    }
  }

  async invite(
    account: Account,
    farmId: string,
    email: string,
    role: FarmRole,
  ) {
    const invitation = await this.atomic(async (tx) => {
      await lockActiveFarm(tx, farmId);
      const owner = await tx.farm.findFirst({
        where: { id: farmId, ownerId: account.id },
        select: { id: true },
      });
      if (!owner) throw new NotFoundException('Roça indisponível.');
      const member = await tx.farmMember.findFirst({
        where: { farmId, revokedAt: null, user: { email } },
        select: { userId: true },
      });
      if (member) throw alreadyMember();
      const now = new Date();
      const prior = await tx.farmInvitation.findFirst({
        where: { farmId, email },
        orderBy: { createdAt: 'desc' },
        select: { id: true, status: true, expiresAt: true, createdAt: true },
      });
      if (prior && now.getTime() - prior.createdAt.getTime() < 60000)
        throw new HttpException('Aguarde um minuto antes de reenviar.', 429);
      if (prior?.status === 'pending') {
        await tx.farmInvitation.update({
          where: { id: prior.id },
          data: {
            status: prior.expiresAt <= now ? 'expired' : 'cancelled',
            closedAt: now,
          },
        });
      }
      return tx.farmInvitation.create({
        data: {
          farmId,
          senderId: account.id,
          email,
          role,
          createdAt: now,
          expiresAt: new Date(now.getTime() + 7 * 86400000),
        },
        select: { ...details, email: true },
      });
    });
    // A caixa de convites continua disponível mesmo se o SMTP falhar.
    try {
      await this.mail.sendInvitation(email);
      return { ...invitation, notification: 'sent' as const };
    } catch {
      return { ...invitation, notification: 'failed' as const };
    }
  }

  // A mesma transação evita que um aceite entre as leituras deixe alguém fora das duas listas.
  async access(account: Account, farmId: string) {
    return this.atomic(async (tx) => {
      const farm = await tx.farm.findFirst({
        where: { id: farmId, ownerId: account.id },
        select: {
          members: {
            where: { revokedAt: null, userId: { not: account.id } },
            orderBy: [{ joinedAt: 'asc' }, { userId: 'asc' }],
            select: {
              role: true,
              userId: true,
              joinedAt: true,
              user: { select: { name: true, email: true } },
            },
          },
          invitations: {
            where: { ...pending(), senderId: account.id },
            select: { ...details, email: true },
            orderBy: { createdAt: 'desc' },
          },
        },
      });
      if (!farm) throw new NotFoundException('Roça indisponível.');
      return {
        participants: [
          { name: account.name, email: account.email, role: 'owner' as const },
          ...farm.members.map(({ user, role, userId, joinedAt }) => ({
            userId,
            joinedAt,
            name: user.name,
            email: user.email,
            role,
          })),
        ],
        invitations: farm.invitations,
      };
    });
  }

  async change(
    account: Account,
    farmId: string,
    request: {
      userId: string;
      joinedAt: string;
      currentRole: FarmRole;
      action: FarmRole | 'revoke';
    },
  ) {
    const { userId, joinedAt, currentRole, action } = request;
    return this.atomic(async (tx) => {
      if (action !== 'revoke') await lockActiveFarm(tx, farmId);
      const updated = await tx.farmMember.updateMany({
        where: {
          farmId,
          userId,
          joinedAt: new Date(joinedAt),
          role: currentRole,
          revokedAt: null,
          farm: { ownerId: account.id, NOT: { ownerId: userId } },
        },
        data:
          action === 'revoke' ? { revokedAt: new Date() } : { role: action },
      });
      if (updated.count !== 1)
        throw new NotFoundException(
          'Acesso indisponível ou alterado. Atualize a lista.',
        );
      return { action };
    });
  }

  async sent(account: Account, farmId: string) {
    const farm = await this.db.farm.findFirst({
      where: { id: farmId, ownerId: account.id },
      select: {
        invitations: {
          where: { ...pending(), senderId: account.id },
          select: { ...details, email: true },
          orderBy: { createdAt: 'desc' },
        },
      },
    });
    if (!farm) throw new NotFoundException('Roça indisponível.');
    return farm.invitations;
  }

  incoming(account: Account) {
    return this.db.farmInvitation.findMany({
      where: { ...pending(), email: account.email },
      select: {
        ...details,
        sender: { select: { name: true } },
        farm: { select: { name: true, crop: true, municipality: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  decide(
    account: Account,
    id: string,
    status: 'accepted' | 'declined' | 'cancelled',
  ) {
    return this.atomic(async (tx) => {
      const audience =
        status === 'cancelled'
          ? { senderId: account.id }
          : { email: account.email };
      const invitation = await tx.farmInvitation.findFirst({
        where: { id, ...pending(), ...audience },
        select: { farmId: true, role: true, senderId: true },
      });
      if (!invitation) throw unavailable();
      const { farmId, senderId, role } = invitation;
      if (status === 'accepted') await lockActiveFarm(tx, farmId);
      const changed = await tx.farmInvitation.updateMany({
        where: { id, ...pending(), ...audience, farm: { ownerId: senderId } },
        data: { status, closedAt: new Date() },
      });
      if (changed.count !== 1) throw unavailable();
      if (status !== 'accepted') return { status };
      const userId = account.id;
      const member = await tx.farmMember.findUnique({
        where: { farmId_userId: { farmId, userId } },
        select: { revokedAt: true },
      });
      if (member && !member.revokedAt) throw alreadyMember();
      if (member) {
        await tx.farmMember.update({
          where: { farmId_userId: { farmId, userId } },
          data: { role, revokedAt: null, joinedAt: new Date() },
        });
      } else {
        await tx.farmMember.create({ data: { farmId, userId, role } });
      }
      return { status, farmId, role };
    });
  }
}
