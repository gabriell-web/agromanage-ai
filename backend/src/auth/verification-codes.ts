import {
  BadRequestException,
  HttpException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  createHmac,
  randomBytes,
  randomInt,
  randomUUID,
  timingSafeEqual,
} from 'node:crypto';

type Attempt = {
  id: string;
  digest: Buffer;
  created: number;
  remaining: number;
  passwordHash?: string;
};

@Injectable()
export class VerificationCodes {
  private readonly key = randomBytes(32);
  private readonly pending = new Map<string, Attempt>();

  private digest(id: string, code: string) {
    return createHmac('sha256', this.key).update(id).update(code).digest();
  }

  private prune(now: number) {
    for (const [email, entry] of this.pending) {
      if (now - entry.created < 600000) break;
      this.pending.delete(email);
    }
  }

  begin(email: string) {
    const now = Date.now();
    this.prune(now);
    const prior = this.pending.get(email);
    if (prior && now - prior.created < 60000) {
      throw new HttpException('Aguarde um minuto antes de reenviar.', 429);
    }
    if (!prior && this.pending.size >= 5000) {
      throw new ServiceUnavailableException();
    }
    const id = randomUUID();
    const code = randomInt(1000000).toString().padStart(6, '0');
    this.pending.delete(email);
    this.pending.set(email, {
      id,
      created: now,
      remaining: 5,
      digest: this.digest(id, code),
    });
    return { id, code };
  }

  activate(email: string, id: string, passwordHash: string) {
    const entry = this.pending.get(email);
    if (entry?.id === id) entry.passwordHash = passwordHash;
  }

  cancel(email: string, id: string) {
    if (this.pending.get(email)?.id === id) this.pending.delete(email);
  }

  consume(email: string, id: string, code: string) {
    this.prune(Date.now());
    const entry = this.pending.get(email);
    if (entry?.id === id && entry.passwordHash && entry.remaining > 0) {
      entry.remaining--;
      if (timingSafeEqual(entry.digest, this.digest(id, code))) {
        this.pending.delete(email);
        return entry.passwordHash;
      }
    }
    throw new BadRequestException('Código inválido ou expirado.');
  }
}
