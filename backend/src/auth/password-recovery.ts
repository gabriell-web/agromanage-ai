import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
} from '@nestjs/common';
import { PasswordHasher, SessionService } from '@nestjs/authentication';
import { PrismaService } from '../prisma/prisma.service.js';
import { VerificationCodes } from './verification-codes.js';
import { VerificationMail } from './verification-mail.js';

@Injectable()
export class PasswordRecovery {
  // Esta instância tem chave e tentativas independentes das de cadastro.
  private readonly codes = new VerificationCodes();
  private readonly logger = new Logger(PasswordRecovery.name);
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(PasswordHasher) private readonly hasher: PasswordHasher,
    @Inject(SessionService) private readonly sessions: SessionService,
    @Inject(VerificationMail) private readonly mail: VerificationMail,
  ) {}

  request(email: string) {
    this.mail.checkConfig();
    const { id, code } = this.codes.begin(email);
    // A resposta HTTP não aguarda o SMTP nem revela a existência da conta.
    void this.deliver(email, id, code).catch(() => {
      this.logger.warn(
        'Não foi possível concluir o envio do código de recuperação.',
      );
    });
    return { attemptId: id };
  }

  private async deliver(email: string, id: string, code: string) {
    const user = await this.db.user.findUnique({
      where: { email },
      select: { passwordHash: true, emailVerifiedAt: true },
    });
    if (!user?.emailVerifiedAt) return;
    await this.mail.sendRecovery(email, code);
    this.codes.activate(email, id, user.passwordHash);
  }

  async reset(email: string, id: string, code: string, password: string) {
    const previous = this.codes.consume(email, id, code);
    const passwordHash = await this.hasher.hash(password);
    const updated = await this.db.user.updateManyAndReturn({
      where: { email, passwordHash: previous, emailVerifiedAt: { not: null } },
      data: { passwordHash },
      select: { id: true },
    });
    if (!updated.length)
      throw new BadRequestException('Código inválido ou expirado.');
    await this.sessions.revokeAll(updated[0].id);
  }
}
