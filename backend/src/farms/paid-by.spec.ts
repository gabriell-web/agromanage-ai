import { test, expect } from 'vitest';
import { paidBy } from './paid-by.js';
const row = {
  type: 'despesa',
  revisions: [],
  initialPaidCents: 100n,
  initialSource: 'FARM' as const,
  initialPayer: null,
  initialPayerId: null,
  payments: [],
};
const part = (payerId: string) => ({
  source: 'PERSONAL' as const,
  payerId,
  payer: { name: 'Ana' },
  amountCents: 25n,
});
test('soma somente pagamentos, preserva homônimos e distingue a própria conta', () => {
  expect(
    paidBy(
      [
        { ...row, payments: [part('b'), part('a'), part('b'), part('self')] },
        { ...row, initialSource: null },
        { ...row, initialPaidCents: 0n },
      ],
      'self',
    ),
  ).toEqual({
    total: 300,
    farm: 100,
    unknown: 100,
    unchecked: 0,
    participants: [
      { name: 'Ana (2)', cents: 50 },
      { name: 'Ana (1)', cents: 25 },
      { name: 'Você', cents: 25 },
    ],
  });
});
test('não soma receitas, exclusões ou despesas sem confirmação', () => {
  expect(
    paidBy(
      [
        { ...row, type: 'receita' },
        { ...row, revisions: [{ deleted: true, type: 'despesa' }] },
        {
          ...row,
          initialPaidCents: null,
          revisions: [{ deleted: false, type: 'receita' }],
        },
        {
          ...row,
          type: 'receita',
          initialPaidCents: null,
          revisions: [{ deleted: false, type: 'despesa' }],
        },
      ],
      'self',
    ),
  ).toEqual({ total: 0, farm: 0, unknown: 0, unchecked: 1, participants: [] });
});
