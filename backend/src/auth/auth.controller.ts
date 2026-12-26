import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Inject,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Public, CurrentUser, SignInService } from '@nestjs/authentication';
import type { Account } from './account-session.js';
import { ThrottlerGuard } from '@nestjs/throttler';
import { z } from 'zod';
import { PasswordRecovery } from './password-recovery.js';
import { AuthService } from './auth.service.js';

const registration = z.strictObject({
  email: z.string().trim().max(254).toLowerCase().pipe(z.email()),
  password: z.string().refine((value) => {
    const size = Array.from(value).length;
    return size >= 8 && size <= 128 && value.trim().length > 0;
  }),
});

const login = z.strictObject({
  email: registration.shape.email,
  password: z.string().min(1).max(4096),
});

const profile = z.strictObject({
  name: z
    .string()
    .regex(/^[^\p{Cc}\p{Zl}\p{Zp}]*$/u)
    .transform((value) => value.normalize('NFC').trim().replace(/\s+/gu, ' '))
    .refine(
      (value) =>
        /[\p{L}\p{N}\p{S}]/u.test(value) && Array.from(value).length <= 60,
    ),
});

const confirmation = z.strictObject({
  email: registration.shape.email,
  attemptId: z.uuid(),
  code: z.string().regex(/^[0-9]{6}$/),
});

const reset = confirmation.extend({ password: registration.shape.password });
@Controller('auth')
@UseGuards(ThrottlerGuard)
export class AuthController {
  constructor(
    @Inject(PasswordRecovery) private readonly recovery: PasswordRecovery,
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(SignInService) private readonly sessions: SignInService,
  ) {}

  @Public()
  @Post('forgot-password')
  @HttpCode(202)
  @Header('Cache-Control', 'no-store')
  forgotPassword(@Body() body: unknown) {
    const parsed = registration.pick({ email: true }).safeParse(body);
    if (!parsed.success)
      throw new BadRequestException('Informe um e-mail válido.');
    return this.recovery.request(parsed.data.email);
  }
  @Public()
  @Post('reset-password')
  @HttpCode(204)
  @Header('Cache-Control', 'no-store')
  async resetPassword(@Body() body: unknown) {
    const parsed = reset.safeParse(body);
    if (!parsed.success)
      throw new BadRequestException('Confira o código e a nova senha.');
    const { email, attemptId, code, password } = parsed.data;
    await this.recovery.reset(email, attemptId, code, password);
  }
  @Public()
  @Post('login')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async login(@Body() body: unknown) {
    const parsed = login.safeParse(body);
    if (!parsed.success)
      throw new BadRequestException('Confira o e-mail e a senha.');
    const user = await this.auth.login(parsed.data.email, parsed.data.password);
    await this.sessions.signIn(user.id, { method: 'password' });
    return { email: user.email, name: user.name };
  }

  @Get('me')
  @Header('Cache-Control', 'no-store')
  me(@CurrentUser() user: Account) {
    return { email: user.email, name: user.name };
  }

  @Post('profile')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  saveName(@CurrentUser() user: Account, @Body() body: unknown) {
    const parsed = profile.safeParse(body);
    if (!parsed.success)
      throw new BadRequestException(
        'Informe um nome ou apelido de até 60 caracteres.',
      );
    return this.auth.saveName(user.id, parsed.data.name);
  }

  @Post('logout')
  @HttpCode(204)
  async logout() {
    await this.sessions.signOut();
  }

  @Public()
  @Post('register')
  @HttpCode(202)
  async register(@Body() body: unknown) {
    const result = registration.safeParse(body);
    if (!result.success) {
      throw new BadRequestException(
        'Informe apenas um e-mail válido e uma senha de 8 a 128 caracteres.',
      );
    }
    const attemptId = await this.auth.register(
      result.data.email,
      result.data.password,
    );
    return { attemptId, message: 'Solicitação de cadastro recebida.' };
  }

  @Public()
  @Post('verify-email')
  @HttpCode(204)
  async verify(@Body() body: unknown) {
    const result = confirmation.safeParse(body);
    if (!result.success)
      throw new BadRequestException('Código inválido ou expirado.');
    const { email, attemptId, code } = result.data;
    await this.auth.verify(email, attemptId, code);
  }
}
