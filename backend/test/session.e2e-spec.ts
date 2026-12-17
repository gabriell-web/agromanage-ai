import type { INestApplication } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { vi } from 'vitest';
import { AuthModule } from '../src/auth/auth.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { allowLocalExpo } from '../src/local-expo.js';

describe('Browser session', () => {
  const email = 'test@example.invalid';
  const password = 'sample test password';
  const origin = 'http://localhost:8081';
  const user = { id: 'test', name: null, email };
  const findUnique = vi.fn();
  const findFirst = vi.fn();
  const update = vi.fn();
  let app: INestApplication<App>;
  let passwordHash: string;
  const login = (pass = password) =>
    request(app.getHttpServer())
      .post('/auth/login')
      .set('Origin', origin)
      .send({ email, password: pass });

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AuthModule] })
      .overrideProvider(PrismaService)
      .useValue({ user: { findUnique, findFirst, update } })
      .compile();
    app = module.createNestApplication();
    allowLocalExpo(app);
    await app.init();
    passwordHash = await app.get(PasswordHasher).hash(password);
  });
  afterAll(async () => {
    await app.close();
  });
  beforeEach(() => {
    findUnique.mockResolvedValue({
      ...user,
      passwordHash,
      emailVerifiedAt: new Date(),
    });
    findFirst.mockResolvedValue(user);
    update.mockReset();
  });

  it('does not distinguish a wrong password from an unknown email', async () => {
    const wrong = await login('incorrect').expect(401);
    findUnique.mockResolvedValueOnce(null);
    const absent = await login().expect(401);
    expect(absent.body).toEqual(wrong.body);
    expect(absent.headers['set-cookie']).toBeUndefined();
  });
  it('requires email confirmation after password verification', async () => {
    findUnique.mockResolvedValue({
      ...user,
      passwordHash,
      emailVerifiedAt: null,
    });
    await login('incorrect').expect(401);
    const pending = await login().expect(403);
    expect(pending.headers['set-cookie']).toBeUndefined();
  });
  it('rejects unrelated origins', async () => {
    await login().set('Origin', 'https://example.invalid').expect(403);
  });
  it('requires a session and accepts only a valid preferred name', async () => {
    const save = (body: object) =>
      request(app.getHttpServer())
        .post('/auth/profile')
        .set('Origin', origin)
        .send(body);
    await save({ name: 'Ana' }).expect(401);
    const result = await login().expect(200);
    const session = result.headers['set-cookie'][0].split(';')[0];
    for (const body of [
      { name: '  ' },
      { name: '\u200B' },
      { name: 'Ana\nMaria' },
      { name: 'A'.repeat(61) },
      { name: 'Ana', id: 'other' },
    ]) {
      await save(body).set('Cookie', session).expect(400);
    }
    expect(update).not.toHaveBeenCalled();
  });

  it('saves the name on the signed-in account and reloads it with the session', async () => {
    const result = await login().expect(200);
    const session = result.headers['set-cookie'][0].split(';')[0];
    const name = 'João Luís';
    update.mockImplementationOnce(({ data }) => {
      findFirst.mockResolvedValue({ ...user, name: data.name });
      return Promise.resolve({ email, name: data.name });
    });
    const server = app.getHttpServer();
    await request(server)
      .post('/auth/profile')
      .set('Origin', origin)
      .set('Cookie', session)
      .send({ name: '  João   Luís  ' })
      .expect(200, { email, name });
    expect(update).toHaveBeenCalledWith({
      where: { id: user.id, emailVerifiedAt: { not: null } },
      data: { name },
      select: { email: true, name: true },
    });
    await request(server)
      .get('/auth/me')
      .set('Cookie', session)
      .expect(200, { email, name });
  });

  it('protects the account endpoint, restores a session and revokes it on logout', async () => {
    const server = app.getHttpServer();
    await request(server).get('/auth/me').expect(401);
    const result = await login().expect(200, { email, name: null });
    expect(result.headers['access-control-allow-credentials']).toBe('true');
    const cookie = result.headers['set-cookie'][0];
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toMatch(/SameSite=Strict/i);
    const session = cookie.split(';')[0];
    const me = () => request(server).get('/auth/me').set('Cookie', session);
    await me().expect(200, { email, name: null });
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: user.id, emailVerifiedAt: { not: null } },
      }),
    );
    await request(server)
      .post('/auth/logout')
      .set('Origin', origin)
      .set('Cookie', session)
      .send({})
      .expect(204);
    await me().expect(401);
  });
});
