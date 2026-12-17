import type { INestApplication } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { Test } from '@nestjs/testing';
import { vi } from 'vitest';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AuthModule } from '../src/auth/auth.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { allowLocalExpo } from '../src/local-expo.js';

describe('Farms by account', () => {
  const origin = 'http://localhost:8081';
  const farm = {
    name: 'Roça do Alto',
    crop: 'Feijão',
    municipality: 'Salgueiro',
  };
  const accounts = ['a', 'b'].map((id) => ({
    id,
    name: id,
    email: id + '@example.invalid',
    emailVerifiedAt: new Date(),
  }));
  const password = 'local fixture';
  type Farm = typeof farm & { description: string | null; ownerId: string };
  const rows: Farm[] = [];
  const sample = {
    type: 'despesa',
    category: 'Sementes',
    amountCents: 12005,
    date: '2026-11-23',
  };
  const stored = {
    ...sample,
    id: 'm',
    date: new Date(sample.date),
    amountCents: 12005n,
    description: null,
  };
  const saveEntry = vi.fn();
  const readEntries = vi.fn();
  let app: INestApplication<App>;
  let first: string;
  let second: string;

  beforeAll(async () => {
    const passwordHash = await new PasswordHasher().hash(password);
    const module = await Test.createTestingModule({ imports: [AuthModule] })
      .overrideProvider(PrismaService)
      .useValue({
        user: {
          findUnique: ({ where }: { where: { email: string } }) => ({
            ...accounts.find((u) => u.email === where.email),
            passwordHash,
          }),
          findFirst: ({ where }: { where: { id: string } }) =>
            accounts.find((u) => u.id === where.id),
        },
        movement: { create: saveEntry, findMany: readEntries },
        farm: {
          findFirst: ({ where }: { where: { ownerId: string; id: string } }) =>
            where.id === 'farm-a' && where.ownerId === 'a'
              ? { id: where.id }
              : null,
          create: ({ data }: { data: Farm }) => {
            rows.push(data);
            return {
              id: '1',
              name: data.name,
              crop: data.crop,
              municipality: data.municipality,
              description: data.description,
            };
          },
          findMany: ({ where }: { where: { ownerId: string } }) =>
            rows
              .filter((row) => row.ownerId === where.ownerId)
              .map((row) => ({
                id: '1',
                name: row.name,
                crop: row.crop,
                municipality: row.municipality,
                description: row.description,
              })),
        },
      })
      .compile();
    app = module.createNestApplication();
    allowLocalExpo(app);
    await app.init();
    const login = async (email: string) => {
      const result = await request(app.getHttpServer())
        .post('/auth/login')
        .set('Origin', origin)
        .send({ email, password })
        .expect(200);
      return result.headers['set-cookie'][0].split(';')[0] as string;
    };
    first = await login(accounts[0].email);
    second = await login(accounts[1].email);
  });
  afterAll(async () => {
    await app.close();
  });
  beforeEach(() => {
    rows.length = 0;
    saveEntry.mockReset().mockResolvedValue(stored);
    readEntries.mockReset().mockResolvedValue([stored]);
  });
  const create = () =>
    request(app.getHttpServer()).post('/auth/farms').set('Origin', origin);
  const list = () => request(app.getHttpServer()).get('/auth/farms');

  const path = '/auth/farms/farm-a/movements';
  const getEntries = () => request(app.getHttpServer()).get(path);
  const postEntry = () =>
    request(app.getHttpServer()).post(path).set('Origin', origin);
  it('requires an authenticated owner to read or write movements', async () => {
    await getEntries().expect(401);
    await postEntry().send(sample).expect(401);
    await getEntries().set('Cookie', second).expect(404);
    await postEntry().set('Cookie', second).send(sample).expect(404);
    expect(saveEntry).not.toHaveBeenCalled();
    expect(readEntries).not.toHaveBeenCalled();
  });
  it('validates cents, calendar dates, categories and rejects farm substitution', async () => {
    for (const change of [
      { amountCents: 0 },
      { amountCents: 1.2 },
      { date: '2026-02-29' },
      { category: '  ' },
      { farmId: 'farm-b' },
      { type: 'transferencia' },
    ]) {
      await postEntry()
        .set('Cookie', first)
        .send({ ...sample, ...change })
        .expect(400);
    }
    expect(saveEntry).not.toHaveBeenCalled();
  });
  it('retains cents and calendar date and restricts queries to the selected farm', async () => {
    const expected = { ...sample, id: 'm', description: null };
    await postEntry().set('Cookie', first).send(sample).expect(201, expected);
    expect(saveEntry).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          farm: { connect: { id: 'farm-a', ownerId: 'a' } },
          amountCents: 12005n,
          date: stored.date,
        }),
      }),
    );
    await getEntries().set('Cookie', first).expect(200, [expected]);
    expect(readEntries).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { farmId: 'farm-a', farm: { ownerId: 'a' } },
      }),
    );
  });

  it('requires login for both operations', async () => {
    await list().expect(401);
    await create().send(farm).expect(401);
    expect(rows).toHaveLength(0);
  });

  it('rejects owner injection, missing fields and overlong descriptions', async () => {
    for (const change of [
      { ownerId: 'b' },
      { name: ' ' },
      { crop: '' },
      { municipality: undefined },
      { description: 'x'.repeat(101) },
    ]) {
      await create()
        .set('Cookie', first)
        .send({ ...farm, ...change })
        .expect(400);
    }
    expect(rows).toHaveLength(0);
  });

  it('links the farm to the session and isolates two signed-in producers', async () => {
    const expected = { ...farm, id: '1', description: null };
    await create()
      .set('Cookie', first)
      .send({ ...farm, name: '  Roça do Alto  ' })
      .expect(201, expected);
    expect(rows[0].ownerId).toBe('a');
    await list().set('Cookie', second).expect(200, []);
    await list()
      .set('Cookie', first)
      .expect('Cache-Control', 'no-store')
      .expect(200, [expected]);
  });
});
