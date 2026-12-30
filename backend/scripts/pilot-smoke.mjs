import sharp from 'sharp';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { PasswordHasher } from '@nestjs/authentication';
import { PrismaService } from '../dist/prisma/prisma.service.js';
import { DatabaseSessions } from '../dist/auth/database-sessions.js';
const server = 'http://127.0.0.1:3108',
  origin = 'https://piloto.example.invalid';
assert.equal(
  process.env.DATABASE_URL,
  'postgresql://agromanage_app@127.0.0.1:53071/postgres',
);
assert.equal(process.env.NODE_ENV, 'production');
assert.equal(process.env.APP_ORIGIN, origin);
assert.equal(process.env.PORT, '3108');
assert.equal(process.env.HOST, '127.0.0.1');
const db = new PrismaService();
const password = randomUUID(),
  name = 'QA',
  passwordHash = await new PasswordHasher().hash(password);
const create = () =>
  db.user.create({
    data: {
      email: randomUUID() + '@example.invalid',
      name,
      passwordHash,
      emailVerifiedAt: new Date(),
    },
  });
let child;
async function start() {
  child = spawn(process.execPath, ['dist/pilot.js'], {
    stdio: ['ignore', 'pipe', 'inherit'],
    windowsHide: true,
  });
  await Promise.race([
    once(child.stdout, 'data'),
    once(child, 'exit').then(() => {
      throw Error('Startup failed');
    }),
  ]);
}
async function stop() {
  if (child?.exitCode === null) {
    const done = once(child, 'exit');
    child.kill();
    await done;
  }
  child = undefined;
}
async function call(route, token = '', body, expected = 200) {
  const r = await fetch(server + route, {
    method: body ? 'POST' : 'GET',
    headers: {
      Origin: origin,
      ...(token ? { Cookie: token } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  assert.equal(
    r.status,
    expected,
    route + ' returned ' + r.status + ' expected ' + expected,
  );
  return r;
}
async function login(user) {
  const r = await call('/auth/login', '', { email: user.email, password });
  const ck = r.headers.get('set-cookie');
  assert.ok(ck?.includes('Secure') && ck.includes('HttpOnly'));
  return ck.split(';')[0];
}
try {
  await start();
  assert.match(await (await call('/')).text(), /manifest.webmanifest/);
  await call('/health');
  await call('/ready');
  await call('/manifest.webmanifest');
  await call('/auth/me', '', undefined, 401);
  const a = await create(),
    b = await create();
  const session = await login(a);
  const makePhoto = async (background) => ({
    photo: (
      await sharp({
        create: { width: 16, height: 16, channels: 3, background },
      })
        .jpeg()
        .toBuffer()
    ).toString('base64'),
  });
  const photo = async (token, body) =>
    (await call('/auth/photo', token, body)).json();
  const green = await makePhoto('green');
  const first = await photo(session, green);
  assert.ok(first.photo);
  const saved = await photo(session, await makePhoto('blue'));
  assert.ok(saved.photo && saved.photo !== first.photo);
  assert.equal((await (await call('/auth/me', session)).json()).name, name);
  await stop();
  await start();
  await call('/auth/me', session);
  assert.deepEqual(await photo(session), saved);
  console.log('Web, secure cookie and restart OK');
  const farm = await (
    await call(
      '/auth/farms',
      session,
      { name: 'QA', crop: 'Milho', municipality: 'Recife' },
      201,
    )
  ).json();
  const other = await login(b);
  assert.deepEqual(await photo(other), { photo: null });
  await photo(other, green);
  await photo(other, { photo: null });
  assert.deepEqual(await photo(other), { photo: null });
  assert.deepEqual(await photo(other, green), first);
  await call(
    '/auth/farms/' + farm.id + '/movements?payments=1',
    other,
    undefined,
    404,
  );
  await call(
    '/auth/close-account',
    session,
    { password, confirmation: 'EXCLUIR' },
    409,
  );
  await call(
    '/auth/close-account',
    other,
    { password: 'different', confirmation: 'EXCLUIR' },
    400,
  );
  await call(
    '/auth/close-account',
    other,
    { password, confirmation: 'EXCLUIR' },
    204,
  );
  await call('/auth/me', other, undefined, 401);
  assert.equal(await db.user.count({ where: { id: b.id } }), 0);
  assert.equal(await db.profilePhoto.count({ where: { userId: b.id } }), 0);
  assert.deepEqual(await photo(session), saved);
  console.log('Photo persistence, isolation, replacement and removal OK');
  await call('/auth/logout', session, {}, 204);
  await call('/auth/me', session, undefined, 401);
  console.log('Isolation, linked account protection, deletion and logout OK');
  const store = new DatabaseSessions(db, { registerSource: () => {} });
  const id = randomUUID(),
    now = new Date();
  await store.createSession({
    id,
    userId: a.id,
    createdAt: now,
    lastActiveAt: now,
    expiresAt: new Date(+now + 60000),
  });
  await store.touchSession(id, new Date(+now - 10000));
  assert.equal(+(await store.getSession(id)).lastActiveAt, +now);
  assert.equal(
    (
      await Promise.all([store.deleteSession(id), store.deleteSession(id)])
    ).filter(Boolean).length,
    1,
  );
  await store.touchSession(id, new Date());
  assert.equal(await store.getSession(id), undefined);
  console.log('Concurrent session deletion OK');
} finally {
  await stop();
  await db.$disconnect();
}
