import { test, expect } from 'vitest';
import { paid, available, totalPrice, weight } from './sales.controller.js';
test('mixed units', () => {
  expect(weight({ unit: 'saco', unitGrams: 60000, quantityMilli: 2000n })).toBe(
    120000n,
  );
  expect(weight({ unit: 't', unitGrams: null, quantityMilli: 120n })).toBe(
    120000n,
  );
});
test('rounds half cents once', () => {
  expect(totalPrice(1500n, 301n)).toBe(452n);
  expect(() => totalPrice(1n, 1n)).toThrow();
});
test('later harvest cannot cover an earlier sale', () => {
  expect(
    available([{ date: '2025-01-14', grams: 200n }], '2025-01-13').limit,
  ).toBe(0n);
});
test('protects later sales when backdating', () => {
  expect(
    available(
      [
        { date: '2025-01-01', grams: 200n },
        { date: '2025-01-10', grams: -160n },
        { date: '2025-01-14', grams: 300n },
      ],
      '2025-01-05',
    ),
  ).toEqual({ limit: 40n, limitingDate: '2025-01-10', balance: 340n });
});

test('mantém o pagamento antigo desconhecido e soma parcelas em centavos', () => {
  expect(paid({ initialReceivedCents: null, receipts: [] })).toBeNull();
  expect(
    paid({
      initialReceivedCents: 200000n,
      receipts: [{ amountCents: 400000n }],
    }),
  ).toBe(600000n);
});
