import { vi } from 'vitest';
import { SplitController } from './split.controller.js';
import type { PrismaService } from '../prisma/prisma.service.js';

describe('Farm split', () => {
  const findFirst = vi.fn(),
    create = vi.fn();
  const api = new SplitController({
    $transaction<T>(fn: (tx: unknown) => Promise<T>) {
      return fn(this);
    },
    $queryRaw: vi.fn().mockResolvedValue([{ id: 'f' }]),
    farm: { findFirst },
    farmSplit: { create },
  } as unknown as PrismaService);
  const account = { id: 'a', name: null, email: 'a@example.invalid' };
  const rule = {
    version: 0,
    shares: [
      { name: 'Ana', share: 6000 },
      { name: 'Bia', share: 4000 },
    ],
  };
  beforeEach(() => {
    findFirst.mockReset();
    create.mockReset();
  });
  it('checks the owner and initial version before writing', async () => {
    findFirst.mockResolvedValueOnce(null);
    await expect(api.save(account, 'f', rule)).rejects.toMatchObject({
      status: 404,
    });
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'f', ownerId: 'a' } }),
    );
    expect(create).not.toHaveBeenCalled();
  });
  it('rejects invalid input before saving', async () => {
    for (const change of [
      { name: ' ANA ' },
      { name: ' ' },
      { share: 3999 },
      { share: 4000.1 },
      { userId: 'b' },
    ]) {
      await expect(
        api.save(account, 'f', {
          ...rule,
          shares: [rule.shares[0], { ...rule.shares[1], ...change }],
        }),
      ).rejects.toMatchObject({ status: 400 });
    }
    expect(create).not.toHaveBeenCalled();
  });
  it('detects stale or concurrent updates', async () => {
    findFirst
      .mockResolvedValueOnce({ splits: [{ version: 1 }] })
      .mockResolvedValueOnce({ splits: [] });
    create.mockRejectedValueOnce({ code: 'P2002' });
    for (let i = 0; i < 2; i++)
      await expect(api.save(account, 'f', rule)).rejects.toMatchObject({
        status: 409,
      });
    expect(create).toHaveBeenCalledTimes(1);
  });
});
