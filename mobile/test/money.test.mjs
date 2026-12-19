import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseCents,
  mergeMovement,
  withoutMovement,
  isoDate,
  totals,
  quickPeriod,
  customPeriod,
  inPeriod,
} from '../money.ts';

test('removing an expense or income recalculates the balance by id', () => {
  const entries = [
    { id: 'a', type: 'receita', amountCents: 65000 },
    { id: 'b', type: 'despesa', amountCents: 25500 },
  ];
  assert.equal(totals(withoutMovement(entries, 'a')).result, -25500);
  assert.equal(totals(withoutMovement(entries, 'b')).result, 65000);
  assert.equal(entries.length, 2);
});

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

test('week starts on Monday, includes Sunday and can span two years', () => {
  const week = { start: '2026-12-28', end: '2027-01-03' };
  assert.deepEqual(quickPeriod('week', new Date(2026, 11, 28)), week);
  assert.deepEqual(quickPeriod('week', new Date(2027, 0, 3)), week);
});
test('today uses local calendar and February includes leap day', () => {
  const now = new Date(2024, 1, 29, 23, 59);
  assert.deepEqual(quickPeriod('today', now), {
    start: '2024-02-29',
    end: '2024-02-29',
  });
  assert.deepEqual(quickPeriod('month', now), {
    start: '2024-02-01',
    end: '2024-02-29',
  });
});
test('invalid dates and inverted limits return an error', () => {
  for (const [start, end] of [
    ['31/11/2026', ''],
    ['', '1/12'],
    ['30/11/2026', '23/11/2026'],
  ]) {
    assert.equal(typeof customPeriod(start, end), 'string');
  }
});
test('corn ledger has inclusive limits, open dates, empty period and reset', () => {
  const rows = [
    [23, 12000],
    [25, 8000],
    [27, 5000],
    [30, 65000],
  ].map(([day, amountCents]) => ({
    date: '2026-11-' + day,
    amountCents,
    type: day === 30 ? 'receita' : 'despesa',
  }));
  function select(from, to) {
    const period = customPeriod(from, to);
    assert.equal(typeof period, 'object');
    return rows.filter((row) => inPeriod(row.date, period));
  }
  assert.deepEqual(totals(select('23/11/2026', '30/11/2026')), {
    income: 65000,
    expenses: 25000,
    result: 40000,
  });
  assert.deepEqual(totals(select('30/11/2026', '30/11/2026')), {
    income: 65000,
    expenses: 0,
    result: 65000,
  });
  assert.deepEqual(totals(select('25/11/2026', '27/11/2026')), {
    income: 0,
    expenses: 13000,
    result: -13000,
  });
  assert.equal(select('27/11/2026', '').length, 2);
  assert.equal(select('', '25/11/2026').length, 2);
  assert.deepEqual(totals(select('01/12/2026', '')), {
    income: 0,
    expenses: 0,
    result: 0,
  });
  assert.deepEqual(select('', ''), rows);
  assert.deepEqual(
    rows.filter((row) => inPeriod(row.date, quickPeriod('all'))),
    rows,
  );
});

test('correcting an expense changes the balance without counting both versions', () => {
  const sale = {
    id: 'sale',
    date: '2026-11-30',
    type: 'receita',
    amountCents: 65000,
  };
  const original = {
    id: 'cost',
    date: '2026-11-23',
    type: 'despesa',
    amountCents: 25000,
  };
  const rows = mergeMovement([original], sale);
  const correction = { ...original, amountCents: 25500 };
  const updated = mergeMovement(rows, correction);
  assert.deepEqual(updated, [sale, correction]);
  assert.equal(totals(rows).result, 40000);
  assert.equal(totals(updated).result, 39500);
  assert.deepEqual(mergeMovement(updated, correction), updated);
});
test('changing a date reorders the list and changes the filtered total', () => {
  const a = { id: 'a', date: '2026-11-25', type: 'despesa', amountCents: 8000 };
  const b = { ...a, id: 'b' };
  const original = mergeMovement([a], b);
  assert.deepEqual(original, [b, a]);
  const moved = { ...a, date: '2026-12-01' };
  const updated = mergeMovement(original, moved);
  assert.deepEqual(updated, [moved, b]);
  const november = customPeriod('01/11/2026', '30/11/2026');
  assert.equal(
    totals(updated.filter((row) => inPeriod(row.date, november))).result,
    -8000,
  );
});
