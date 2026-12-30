import type { INestApplication } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { ThrottlerGuard } from '@nestjs/throttler';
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
  type Access = {
    OR: [
      { ownerId: string },
      { members: { some: { userId: string; revokedAt: null } } },
    ];
  };
  let shared = false;
  function canRead(where: Access, ownerId: string) {
    const [owner, member] = where.OR;
    const filter = member.members.some;
    return (
      owner.ownerId === ownerId ||
      (shared && filter.userId === 'b' && filter.revokedAt === null)
    );
  }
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
  const findEntry = vi.fn();
  const addRevision = vi.fn();
  const saveEntry = vi.fn();
  const checkWriter = vi.fn();
  const editFarm = vi.fn(),
    cancelPending = vi.fn();
  const insertOnce = vi.fn();
  const readEntries = vi.fn();
  let app: INestApplication<App>;
  let first: string;
  let second: string;

  beforeAll(async () => {
    const passwordHash = await new PasswordHasher().hash(password);
    const module = await Test.createTestingModule({ imports: [AuthModule] })
      // This suite exercises authorization independently of the shared IP request quota.
      .overrideGuard(ThrottlerGuard)
      .useValue({ canActivate: () => true })
      .overrideProvider(PrismaService)
      .useValue({
        $transaction<T>(work: (tx: unknown) => Promise<T>) {
          return work(this);
        },
        $queryRaw: (sql: TemplateStringsArray, ...args: unknown[]) =>
          sql[0].includes('FROM "Farm"')
            ? [{ id: 'farm-a' }]
            : checkWriter(sql, ...args),
        user: {
          findUnique: ({ where }: { where: { email: string } }) => ({
            ...accounts.find((u) => u.email === where.email),
            passwordHash,
          }),
          findFirst: ({ where }: { where: { id: string } }) =>
            accounts.find((u) => u.id === where.id),
        },
        movement: {
          create: saveEntry,
          createMany: insertOnce,
          findMany: readEntries,
          findFirst: findEntry,
        },
        movementRevision: { create: addRevision },
        farmInvitation: { updateMany: cancelPending },
        farm: {
          updateManyAndReturn: editFarm,
          findFirst: ({
            where,
          }: {
            where: { id: string } & (Access | { ownerId: string });
          }) =>
            where.id === 'farm-a' &&
            ('OR' in where ? canRead(where, 'a') : where.ownerId === 'a')
              ? { id: where.id, ownerId: 'a' }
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
          findMany: ({
            where,
            select,
          }: {
            where: Access;
            select: { members: { where: { userId: string } } };
          }) =>
            rows
              .filter((row) => canRead(where, row.ownerId))
              .map((row) => ({
                id: '1',
                ownerId: row.ownerId,
                members:
                  shared && select.members.where.userId === 'b'
                    ? [{ role: 'reader' }]
                    : [],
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
    shared = false;
    checkWriter.mockReset().mockResolvedValue([]);
    insertOnce.mockReset();
    findEntry.mockReset().mockResolvedValue({ ...stored, revisions: [] });
    addRevision.mockReset();
    saveEntry.mockReset().mockResolvedValue(stored);
    readEntries.mockReset().mockResolvedValue([{ ...stored, revisions: [] }]);
  });
  const create = () =>
    request(app.getHttpServer()).post('/auth/farms').set('Origin', origin);
  const list = () => request(app.getHttpServer()).get('/auth/farms');

  const path = '/auth/farms/farm-a/movements';
  const getEntries = () => request(app.getHttpServer()).get(path);
  const postEntry = () =>
    request(app.getHttpServer()).post(path).set('Origin', origin);
  const correct = () =>
    request(app.getHttpServer())
      .post(path + '/m/corrections')
      .set('Origin', origin);
  const change = { ...sample, version: 0, amountCents: 25500 };
  const remove = () =>
    request(app.getHttpServer())
      .post(path + '/m/deletions')
      .set('Origin', origin);
  it('protects farm settings, versions and pending invitations', async () => {
    const post = () =>
      request(app.getHttpServer())
        .post('/auth/farms/farm-a/settings')
        .set('Origin', origin);
    const archive = { action: 'archive', version: 0 };
    await post().send(archive).expect(401);
    await post()
      .set('Cookie', first)
      .send({ ...archive, ownerId: 'b' })
      .expect(400);
    editFarm
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ id: 'farm-a', version: 1 }]);
    await post().set('Cookie', second).send(archive).expect(404);
    expect(editFarm.mock.calls[0][0].where).toEqual({
      id: 'farm-a',
      ownerId: 'b',
      version: 0,
      archivedAt: null,
    });
    await post().set('Cookie', first).send(archive).expect(409);
    expect(cancelPending).not.toHaveBeenCalled();
    await post().set('Cookie', first).send(archive).expect(201);
    expect(cancelPending).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { farmId: 'farm-a', status: 'pending' },
      }),
    );
  });
  it('only lets the owner delete the current version', async () => {
    await remove().send({ version: 0 }).expect(401);
    findEntry.mockResolvedValueOnce(null);
    await remove().set('Cookie', second).send({ version: 0 }).expect(404);
    expect(findEntry).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          seasonNo: 1,
          farmId: 'farm-a',
          id: 'm',
          farm: { ownerId: 'b' },
        },
      }),
    );
    await remove().set('Cookie', first).send(change).expect(400);
    await remove().set('Cookie', first).send({ version: 1 }).expect(409);
    expect(addRevision).not.toHaveBeenCalled();
    addRevision.mockRejectedValueOnce({ code: 'P2002' });
    await remove().set('Cookie', first).send({ version: 0 }).expect(409);
  });
  it('preserves corrected values and hides deleted movements even after reload', async () => {
    const last = {
      ...stored,
      version: 1,
      amountCents: 25500n,
      changedAt: new Date(),
    };
    findEntry.mockResolvedValueOnce({ ...stored, revisions: [last] });
    await remove()
      .set('Cookie', first)
      .send({ version: 1 })
      .expect(201, { id: 'm', deleted: true });
    expect(addRevision).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          deleted: true,
          version: 2,
          amountCents: 25500n,
        }),
      }),
    );
    const removed = {
      ...stored,
      revisions: [last, { ...last, version: 2, deleted: true }],
    };
    readEntries.mockResolvedValueOnce([removed]);
    await getEntries().set('Cookie', first).expect(200, []);
    findEntry.mockResolvedValue(removed);
    await remove().set('Cookie', first).send({ version: 2 }).expect(404);
    await correct()
      .set('Cookie', first)
      .send({ ...change, version: 2 })
      .expect(404);
    expect(addRevision).toHaveBeenCalledTimes(1);
  });
  it('scopes corrections to the authenticated owner and selected farm', async () => {
    await correct().send(change).expect(401);
    findEntry.mockResolvedValueOnce(null);
    await correct().set('Cookie', second).send(change).expect(404);
    expect(findEntry).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          seasonNo: 1,
          farmId: 'farm-a',
          id: 'm',
          farm: { ownerId: 'b' },
        },
      }),
    );
    expect(addRevision).not.toHaveBeenCalled();
  });
  it('preserves earlier values and returns the same history on reload', async () => {
    const changedAt = new Date('2026-12-01T10:00:00Z');
    const revision = {
      ...stored,
      author: { name: 'Ana' },
      version: 1,
      amountCents: 25500n,
      changedAt,
    };
    addRevision.mockResolvedValueOnce(revision);
    const saved = await correct().set('Cookie', first).send(change).expect(201);
    expect(saved.body).toEqual({
      ...change,
      id: 'm',
      description: null,
      version: 1,
      authorName: null,
      history: [
        {
          ...sample,
          description: null,
          changedBy: 'Ana',
          changedAt: changedAt.toISOString(),
        },
      ],
    });
    readEntries.mockResolvedValueOnce([{ ...stored, revisions: [revision] }]);
    await getEntries().set('Cookie', first).expect(200, [saved.body]);
  });
  it('rejects incomplete, unchanged and stale corrections including concurrent writes', async () => {
    for (const input of [
      sample,
      { ...sample, version: 0 },
      { ...change, ownerId: 'b' },
      { ...change, amountCents: -1 },
    ]) {
      await correct().set('Cookie', first).send(input).expect(400);
    }
    await correct()
      .set('Cookie', first)
      .send({ ...change, version: 1 })
      .expect(409);
    expect(addRevision).not.toHaveBeenCalled();
    addRevision.mockRejectedValueOnce({ code: 'P2002' });
    await correct().set('Cookie', first).send(change).expect(409);
  });
  it('requires authentication and farm access to read or write movements', async () => {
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
  it('binds creation to a contributor session and rejects a forged author or a lost permission', async () => {
    await postEntry()
      .set('Cookie', second)
      .send({ ...sample, authorId: 'a' })
      .expect(400);
    checkWriter.mockResolvedValueOnce([{ userId: 'b' }]);
    saveEntry.mockResolvedValueOnce({ ...stored, author: { name: 'Bruno' } });
    const result = await postEntry()
      .set('Cookie', second)
      .send(sample)
      .expect(201);
    expect(result.body.authorName).toBe('Bruno');
    expect(result.body.version).toBeUndefined();
    expect(checkWriter).toHaveBeenCalledWith(expect.anything(), 'farm-a', 'b');
    expect(saveEntry).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ author: { connect: { id: 'b' } } }),
      }),
    );
    await postEntry().set('Cookie', second).send(sample).expect(404);
    expect(saveEntry).toHaveBeenCalledTimes(1);
  });
  it('scopes retries to the author and farm and rejects changes or deleted entries', async () => {
    const input = {
      ...sample,
      requestId: 'd44bb389-4de2-4d2b-94a0-18323e205721',
    };
    const send = (body: object) => postEntry().set('Cookie', first).send(body);
    await send({ ...input, requestId: 'bad' }).expect(400);
    await postEntry().set('Cookie', second).send(input).expect(404);
    expect(insertOnce).not.toHaveBeenCalled();
    await send(input).expect(201);
    await send(input).expect(201);
    expect(insertOnce.mock.calls[0][0]).toEqual(insertOnce.mock.calls[1][0]);
    expect(insertOnce).toHaveBeenCalledWith(
      expect.objectContaining({
        skipDuplicates: true,
        data: [expect.objectContaining({ farmId: 'farm-a', authorId: 'a' })],
      }),
    );
    await send({ ...input, amountCents: 100 }).expect(409);
    findEntry.mockResolvedValueOnce({
      ...stored,
      revisions: [{ ...stored, deleted: true }],
    });
    await send(input).expect(409);
  });
  it('retains cents and calendar date and restricts queries to the selected farm', async () => {
    const expected = {
      ...sample,
      id: 'm',
      description: null,
      version: 0,
      authorName: null,
      history: [],
    };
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
        where: { seasonNo: 1, farmId: 'farm-a', farm: { ownerId: 'a' } },
      }),
    );
  });

  it('lists the shared farm only while membership is active without exposing user identifiers', async () => {
    rows.push({ ...farm, description: null, ownerId: 'a' });
    shared = true;
    await list()
      .set('Cookie', second)
      .expect(200, [{ ...farm, id: '1', description: null, role: 'reader' }]);
    shared = false;
    await list().set('Cookie', second).expect(200, []);
  });

  it('shows active values to a reader without disclosing older or deleted values', async () => {
    shared = true;
    const latest = {
      ...stored,
      version: 1,
      amountCents: 13500n,
      changedAt: new Date(),
      deleted: false,
    };
    readEntries.mockResolvedValueOnce([
      { ...stored, revisions: [latest] },
      { ...stored, id: 'gone', revisions: [{ ...latest, deleted: true }] },
    ]);
    await getEntries()
      .set('Cookie', second)
      .expect(200, [
        {
          ...sample,
          amountCents: 13500,
          id: 'm',
          description: null,
          authorName: null,
          history: [],
        },
      ]);
    expect(readEntries).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          seasonNo: 1,
          farmId: 'farm-a',
          farm: {
            OR: [
              { ownerId: 'b' },
              { members: { some: { userId: 'b', revokedAt: null } } },
            ],
          },
        },
      }),
    );
    shared = false;
    await getEntries().set('Cookie', second).expect(404);
    expect(readEntries).toHaveBeenCalledTimes(1);
  });

  it('keeps creation and revisions restricted to the owner when a reader is active', async () => {
    shared = true;
    await postEntry().set('Cookie', second).send(sample).expect(404);
    findEntry.mockResolvedValue(null);
    await correct().set('Cookie', second).send(change).expect(404);
    await remove().set('Cookie', second).send({ version: 0 }).expect(404);
    expect(saveEntry).not.toHaveBeenCalled();
    expect(addRevision).not.toHaveBeenCalled();
    expect(findEntry).toHaveBeenCalledTimes(2);
    for (const [query] of findEntry.mock.calls)
      expect(query.where).toEqual({
        seasonNo: 1,
        farmId: 'farm-a',
        id: 'm',
        farm: { ownerId: 'b' },
      });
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
    const expected = { ...farm, id: '1', description: null, role: 'owner' };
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
