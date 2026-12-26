import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import type { App } from 'supertest/types.js';
import request from 'supertest';
import { vi } from 'vitest';
import { AuthModule } from '../src/auth/auth.module.js';
import { VerificationMail } from '../src/auth/verification-mail.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { allowLocalExpo } from '../src/local-expo.js';

describe('Password recovery', () => {
  let app: INestApplication<App>;
  const origin = 'http://localhost:8081';
  const email = 'owner@example.invalid';
  const user = {
    id: 'a',
    email,
    name: null,
    passwordHash: '',
    emailVerifiedAt: new Date(),
  };
  const sendRecovery = vi.fn();
  const updateManyAndReturn = vi.fn(({ where, data }) => {
    if (where.passwordHash !== user.passwordHash || where.email !== email)
      return [];
    user.passwordHash = data.passwordHash;
    return [{ id: user.id }];
  });
  const post = (path: string, body: object) =>
    request(app.getHttpServer())
      .post('/auth/' + path)
      .set('Origin', origin)
      .send(body);
  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AuthModule] })
      .overrideProvider(PrismaService)
      .useValue({
        user: {
          findUnique: ({ where }: { where: { email: string } }) =>
            where.email === email
              ? { ...user }
              : where.email === 'pending@example.invalid'
                ? { ...user, emailVerifiedAt: null }
                : null,
          findFirst: () => user,
          updateManyAndReturn,
        },
      })
      .overrideProvider(VerificationMail)
      .useValue({ checkConfig: vi.fn(), sendRecovery })
      .compile();
    app = mod.createNestApplication();
    allowLocalExpo(app);
    await app.init();
    user.passwordHash = await app.get(PasswordHasher).hash('original-123');
  });
  afterAll(async () => {
    await app.close();
  });
  it('responds uniformly without sending to missing or unverified accounts', async () => {
    for (const address of [
      'missing@example.invalid',
      'pending@example.invalid',
    ]) {
      const res = await post('forgot-password', { email: address }).expect(202);
      expect(res.body).toEqual({ attemptId: expect.any(String) });
      await post('forgot-password', { email: address }).expect(429);
    }
    expect(sendRecovery).not.toHaveBeenCalled();
  });
  it('accepts one recovery only, separates signup, changes login and revokes sessions', async () => {
    const login = await post('login', {
      email,
      password: 'original-123',
    }).expect(200);
    const cookie = login.headers['set-cookie'][0].split(';')[0];
    const me = () =>
      request(app.getHttpServer()).get('/auth/me').set('Cookie', cookie);
    await me().expect(200);
    const res = await post('forgot-password', {
      email: email.toUpperCase(),
    }).expect(202);
    expect(res.body).toEqual({ attemptId: expect.any(String) });
    expect(sendRecovery).toHaveBeenCalledWith(
      email,
      expect.stringMatching(/^\d{6}$/),
    );
    const code = sendRecovery.mock.calls[0][1] as string;
    const proof = { email, attemptId: res.body.attemptId, code };
    const body = { ...proof, password: 'updated-456' };
    await post('verify-email', proof).expect(400);
    await post('reset-password', { ...body, password: 'short' }).expect(400);
    await post('reset-password', {
      ...body,
      code: code === '111111' ? '222222' : '111111',
    }).expect(400);
    expect(updateManyAndReturn).not.toHaveBeenCalled();
    await post('reset-password', body).expect(204);
    await post('reset-password', body).expect(400);
    expect(updateManyAndReturn).toHaveBeenCalledTimes(1);
    await me().expect(401);
    await post('login', { email, password: 'original-123' }).expect(401);
    await post('login', { email, password: body.password }).expect(200);
  });
});
