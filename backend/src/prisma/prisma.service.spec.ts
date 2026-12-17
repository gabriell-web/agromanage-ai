import { Test } from '@nestjs/testing';
import { afterEach, expect, it, vi } from 'vitest';
import { PrismaModule } from './prisma.module.js';
import { PrismaService } from './prisma.service.js';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

it('rejects a missing database URL', () => {
  vi.stubEnv('DATABASE_URL', undefined);
  expect(() => new PrismaService()).toThrow('DATABASE_URL');
});

it('connects and disconnects with the Nest module', async () => {
  vi.stubEnv('DATABASE_URL', 'postgresql://localhost/test');
  const app = await Test.createTestingModule({
    imports: [PrismaModule],
  }).compile();
  const db = app.get(PrismaService);
  const connect = vi.spyOn(db, '$connect').mockResolvedValue(undefined);
  const disconnect = vi.spyOn(db, '$disconnect').mockResolvedValue(undefined);

  await app.init();
  expect(connect).toHaveBeenCalledTimes(1);
  await app.close();
  expect(disconnect).toHaveBeenCalledTimes(1);
});
