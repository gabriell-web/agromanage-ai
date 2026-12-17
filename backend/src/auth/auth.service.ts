import {
  UnauthorizedException,
  ForbiddenException,
  BadRequestException,
  Inject,
  Injectable,
} from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { PrismaService } from '../prisma/prisma.service.js';
import { VerificationCodes } from './verification-codes.js';
import { VerificationMail } from './verification-mail.js';

@Injectable()
export class AuthService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(PasswordHasher) private readonly hasher: PasswordHasher,
    @Inject(VerificationCodes) private readonly codes: VerificationCodes,
    @Inject(VerificationMail) private readonly mail: VerificationMail,
  ) {}

  async login(email: string, password: string) {
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        email: true,
        name: true,
        passwordHash: true,
        emailVerifiedAt: true,
      },
    });
    const valid = await this.hasher.verify(password, user?.passwordHash);
    if (!valid || !user)
      throw new UnauthorizedException('E-mail ou senha incorretos.');
    if (!user.emailVerifiedAt)
      throw new ForbiddenException('Confirme seu e-mail antes de entrar.');
    return { id: user.id, email: user.email, name: user.name };
  }

  saveName(userId: string, name: string) {
    return this.prisma.user.update({
      where: { id: userId, emailVerifiedAt: { not: null } },
      data: { name },
      select: { email: true, name: true },
    });
  }

  async register(email: string, password: string) {
    this.mail.checkConfig();
    const { id, code } = this.codes.begin(email);
    try {
      const passwordHash = await this.hasher.hash(password);
      await this.prisma.user.createMany({
        data: [{ email, passwordHash }],
        skipDuplicates: true,
      });
      const user = await this.prisma.user.findUniqueOrThrow({
        where: { email },
        select: { emailVerifiedAt: true },
      });
      if (!user.emailVerifiedAt) {
        await this.mail.send(email, code);
        this.codes.activate(email, id, passwordHash);
      }
      return id;
    } catch (error) {
      this.codes.cancel(email, id);
      throw error;
    }
  }

  async verify(email: string, id: string, code: string) {
    // Bind the confirmed password to this attempt, even after a prior signup.
    const passwordHash = this.codes.consume(email, id, code);
    const { count } = await this.prisma.user.updateMany({
      where: { email, emailVerifiedAt: null },
      data: { passwordHash, emailVerifiedAt: new Date() },
    });
    if (!count) throw new BadRequestException('Código inválido ou expirado.');
  }
}
