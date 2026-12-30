import { test, expect } from 'vitest';
import { expenseInfo, resolveOrigin } from './movements.controller.js';
test('não supõe que despesas antigas estejam em aberto', () => {
  expect(expenseInfo({ initialPaidCents: null })).toEqual({});
  expect(expenseInfo({ initialPaidCents: 0n }).expense?.paidCents).toBe(0);
});
test('soma o valor inicial e as parcelas sem alterar a despesa', () => {
  const expense = expenseInfo({
    initialPaidCents: 20000n,
    payments: [
      {
        id: 'p',
        amountCents: 30000n,
        date: new Date('2025-01-01'),
        author: { name: null },
      },
    ],
  }).expense;
  expect(expense?.paidCents).toBe(50000);
  expect(expense?.source).toBeNull();
  expect(expense?.payments[0].source).toBeNull();
  expect(expense?.payments[0].date).toBe('2025-01-01');
});

test('separa autor e pagador e exige vínculo ativo', async () => {
  const tx = {
    farm: { findFirst: async () => null },
    $queryRaw: async () => [] as { userId: string }[],
  };
  const resolve = (value: string) =>
    resolveOrigin(
      tx as unknown as Parameters<typeof resolveOrigin>[0],
      'farm',
      'writer',
      value,
    );
  expect(await resolve('FARM')).toEqual({ source: 'FARM', payerId: null });
  expect(await resolve('SELF')).toEqual({
    source: 'PERSONAL',
    payerId: 'writer',
  });
  await expect(resolve('other')).rejects.toThrow('participante');
  tx.$queryRaw = async () => [{ userId: 'other' }];
  expect(await resolve('other')).toEqual({
    source: 'PERSONAL',
    payerId: 'other',
  });
});
test('mostra a origem de cada parcela sem trocar o autor', () => {
  const info = expenseInfo({
    initialPaidCents: 100n,
    initialSource: 'FARM',
    payments: [
      {
        id: 'p',
        amountCents: 200n,
        date: new Date(),
        author: { name: 'Autor' },
        source: 'PERSONAL',
        payer: { name: 'Pagador' },
      },
    ],
  }).expense;
  expect(info?.source).toBe('FARM');
  expect(info?.payments[0]).toMatchObject({
    source: 'PERSONAL',
    authorName: 'Autor',
    payerName: 'Pagador',
  });
});
