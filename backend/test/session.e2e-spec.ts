import { PHOTO_DIR } from '../src/auth/photo.controller.js';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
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

  let photos: string;
  beforeAll(async () => {
    photos = await mkdtemp(join(tmpdir(), 'agro-photos-'));
    const module = await Test.createTestingModule({ imports: [AuthModule] })
      .overrideProvider(PHOTO_DIR)
      .useValue(photos)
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
    await rm(photos, { recursive: true, force: true });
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

  it('stores a private thumbnail, rejects invalid changes and removes it', async () => {
    const url = '/auth/photo';
    const server = app.getHttpServer();
    await request(server).get(url).expect(401);
    const session = (await login().expect(200)).headers['set-cookie'][0].split(
      ';',
    )[0] as string;
    const save = (body: object) =>
      request(server)
        .post(url)
        .set('Origin', origin)
        .set('Cookie', session)
        .send(body);
    const read = () => request(server).get(url).set('Cookie', session);
    const photo = (
      await sharp({
        create: { width: 80, height: 120, channels: 3, background: 'green' },
      })
        .jpeg()
        .toBuffer()
    ).toString('base64');
    await save({ photo, id: 'other' }).expect(400);
    const result = await save({ photo }).expect(200);
    const image = await sharp(
      Buffer.from(result.body.photo, 'base64'),
    ).metadata();
    expect([image.width, image.height, image.format]).toEqual([
      224,
      224,
      'jpeg',
    ]);
    await save({ photo: '/9j/AAAA' }).expect(400);
    await read().expect('Cache-Control', 'no-store').expect(200, result.body);
    await save({ photo: null }).expect(200, { photo: null });
    await read().expect(200, { photo: null });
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
