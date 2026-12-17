import { INestApplication } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { vi } from 'vitest';
import { VerificationMail } from '../src/auth/verification-mail.js';
import { AuthModule } from '../src/auth/auth.module.js';
import { allowLocalExpo } from '../src/local-expo.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('POST /auth/register', () => {
  let app: INestApplication<App>;
  const send = vi.fn();
  const findUniqueOrThrow = vi.fn();
  const updateMany = vi.fn();
  const createMany = vi.fn();
  const email = 'test@example.com';
  const password = 'test-123';

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AuthModule] })
      .overrideProvider(PrismaService)
      .useValue({ user: { createMany, findUniqueOrThrow, updateMany } })
      .overrideProvider(VerificationMail)
      .useValue({ send, checkConfig: vi.fn() })
      .compile();
    app = module.createNestApplication();
    allowLocalExpo(app);
    await app.init();
  });

  it('allows the local Expo origin but not unrelated sites', async () => {
    const preflight = (origin: string) =>
      request(app.getHttpServer())
        .options('/auth/register')
        .set('Origin', origin)
        .set('Access-Control-Request-Method', 'POST')
        .set('Access-Control-Request-Headers', 'content-type');
    await preflight('http://localhost:8081')
      .expect(204)
      .expect('Access-Control-Allow-Origin', 'http://localhost:8081');
    const other = await preflight('https://example.invalid');
    expect(other.headers['access-control-allow-origin']).toBeUndefined();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    createMany.mockReset();
  });

  it.each([
    { email: 'invalid', password },
    { email, password: 'a'.repeat(7) },
    { email, password: ' '.repeat(8) },
    { email, password: 'a'.repeat(129) },
    { email, password, emailVerifiedAt: new Date().toISOString() },
    { email },
  ])('rejects invalid input %# before writing', async (body) => {
    await request(app.getHttpServer())
      .post('/auth/register')
      .send(body)
      .expect(400);
    expect(createMany).not.toHaveBeenCalled();
  });

  it('accepts an 8-character password and confirms only the matching attempt once', async () => {
    findUniqueOrThrow.mockResolvedValue({ emailVerifiedAt: null });
    updateMany.mockResolvedValue({ count: 1 });
    const first = await request(app.getHttpServer())
      .post('/auth/register')
      .send({ email: ' TEST@example.com ', password })
      .expect(202);
    expect(send).toHaveBeenCalledWith(
      email,
      expect.stringMatching(/^[0-9]{6}$/),
    );
    const code = send.mock.calls[0][1] as string;
    const { attemptId } = first.body;
    expect(first.body).toEqual({
      attemptId: expect.any(String),
      message: 'Solicitação de cadastro recebida.',
    });
    const hash = createMany.mock.calls[0][0].data[0].passwordHash as string;
    expect(await app.get(PasswordHasher).verify(password, hash)).toBe(true);
    const confirm = () =>
      request(app.getHttpServer())
        .post('/auth/verify-email')
        .send({ email, attemptId, code });
    await confirm().expect(204);
    expect(updateMany).toHaveBeenCalledWith({
      where: { email, emailVerifiedAt: null },
      data: { passwordHash: hash, emailVerifiedAt: expect.any(Date) },
    });
    await confirm().expect(400);
    expect(updateMany).toHaveBeenCalledTimes(1);
  });

  it('leaves verified accounts untouched', async () => {
    send.mockClear();
    updateMany.mockClear();
    findUniqueOrThrow.mockResolvedValue({ emailVerifiedAt: new Date() });
    await request(app.getHttpServer())
      .post('/auth/register')
      .send({ email: 'existing@example.com', password: 'x'.repeat(128) })
      .expect(202);
    expect(createMany).toHaveBeenCalledWith({
      data: [
        { email: 'existing@example.com', passwordHash: expect.any(String) },
      ],
      skipDuplicates: true,
    });
    expect(send).not.toHaveBeenCalled();
    expect(updateMany).not.toHaveBeenCalled();
  });
});
