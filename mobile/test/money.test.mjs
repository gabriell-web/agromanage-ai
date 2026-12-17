import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCents, isoDate, totals } from '../money.ts';

test('Brazilian currency and mobile decimal separators', () => {
  for (const [text, expected] of [
    ['1.234,56', 123456],
    ['0,01', 1],
    ['0.2', 20],
    ['R$ 35', 3500],
    ['999.999.999,99', 99999999999],
  ])
    assert.equal(parseCents(text), expected);
  for (const text of ['', '0', '-12', '2,333', '1,,3', '1e2', '1000000000'])
    assert.equal(parseCents(text), null);
});
test('dates stay on the same calendar day', () => {
  assert.equal(isoDate('29/02/2024'), '2024-02-29');
  for (const text of ['29/02/2026', '31/04/2026', '30/20/2026', ''])
    assert.equal(isoDate(text), null);
});
test('corn scenario, negative result, and exact cents', () => {
  const expense = (amountCents) => ({ type: 'despesa', amountCents });
  const income = (amountCents) => ({ type: 'receita', amountCents });
  assert.deepEqual(
    totals([income(65000), expense(12000), expense(8000), expense(5000)]),
    { income: 65000, expenses: 25000, result: 40000 },
  );
  assert.equal(totals([expense(10)]).result, -10);
  assert.equal(totals([expense(10), expense(20), income(30)]).result, 0);
});
