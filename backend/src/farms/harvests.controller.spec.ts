import { describe, it, expect, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { HarvestsController } from './harvests.controller.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { Account } from '../auth/account-session.js';
describe('Harvests', () => {
  const account = { id: 'test' } as Account;
  const data = {
    date: '2024-01-02',
    requestId: randomUUID(),
    unit: 'saco',
    quantityMilli: 1000,
    unitGrams: 60000,
  };
  it.each([
    { unitGrams: null },
    { quantityMilli: 500 },
    { unit: 'kg' },
    { unit: 't' },
    { date: '2024-02-31' },
    { quantityMilli: 0 },
    { date: '9999-01-01' },
    { amountCents: 100 },
  ])('rejects invalid or financial data %j', async (change) => {
    const db = { $transaction: vi.fn() };
    const c = new HarvestsController(db as unknown as PrismaService);
    await expect(
      c.create(account, 'a', { ...data, ...change }),
    ).rejects.toMatchObject({ status: 400 });
    expect(db.$transaction).not.toHaveBeenCalled();
  });
  it('blocks inaccessible farms', async () => {
    const c = new HarvestsController({
      farm: { findFirst: vi.fn().mockResolvedValue(null) },
    } as unknown as PrismaService);
    await expect(c.list(account, 'other')).rejects.toMatchObject({
      status: 404,
    });
  });
});
