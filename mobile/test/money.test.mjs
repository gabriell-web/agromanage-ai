import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseCents,
  marginPerHundred,
  monthlyPage,
  compareMonth,
  changeAmount,
  byExpense,
  summarizeFarms,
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

test('groups expenses and excludes income', () => {
  const row = { type: 'despesa', amountCents: 123, category: 'Milho' };
  const rows = byExpense([
    row,
    { ...row, category: ' milho ' },
    { ...row, category: 'Água' },
    { ...row, type: 'receita' },
  ]);
  assert.deepEqual(
    rows.map((r) => r.amount),
    [246, 123],
  );
  assert.equal(rows[0].items.length, 2);
  assert.equal(Math.round(rows[0].percent), 67);
  assert.deepEqual(byExpense([]), []);
});
test('overview separates roles, period and archive', () => {
  const farm = {
    name: 'A',
    archivedAt: null,
    role: 'owner',
    movements: [
      { date: '2026-12-05', type: 'despesa', amountCents: 113 },
      { date: '2026-12-06', type: 'receita', amountCents: 500 },
    ],
  };
  const farms = [
    farm,
    { ...farm, role: 'reader' },
    { ...farm, role: 'contributor' },
    { ...farm, archivedAt: '2026-12-07' },
  ];
  const v = summarizeFarms(
    farms,
    { start: '2026-12-05', end: '2026-12-05' },
    false,
  );
  assert.equal(v.shared.length, 2);
  assert.equal(totals(v.entries).result, -113);
  assert.equal(
    totals(summarizeFarms(farms, quickPeriod('all'), true).entries).result,
    774,
  );
});

test('distingue empate e mês vazio na virada do ano', () => {
  const row = { type: 'receita', date: '2025-12-31', amountCents: 101 };
  const { months } = monthlyPage([
    { ...row, date: '2026-02-01', type: 'despesa' },
    row,
    { ...row, type: 'despesa' },
  ]);
  assert.deepEqual(
    months.map((m) => [m.year, m.month, m.count, m.result]),
    [
      [2025, 11, 2, 0],
      [2026, 0, 0, 0],
      [2026, 1, 1, -101],
    ],
  );
});
test('quatro meses por página sem sobreposição', () => {
  const rows = ['01', '02', '03', '04', '05'].map((month) => ({
    date: '2026-' + month + '-01',
    amountCents: 150,
    type: 'receita',
  }));
  assert.deepEqual(
    monthlyPage(rows).months.map((m) => m.month),
    [1, 2, 3, 4],
  );
  assert.deepEqual(
    monthlyPage(rows, 8).months.map((m) => m.month),
    [0],
  );
  assert.deepEqual(monthlyPage([]).months, []);
});
test('gráfico usa o recorte de dias', () => {
  const rows = ['01', '02', '03'].map((day) => ({
    date: '2026-01-' + day,
    amountCents: 50,
    type: 'despesa',
  }));
  const filtered = rows.filter((m) =>
    inPeriod(m.date, { start: '2026-01-02', end: '2026-01-03' }),
  );
  assert.equal(monthlyPage(filtered).months[0].result, -100);
});

test('mês corrente compara até hoje mesmo com filtro e registros futuros', () => {
  const rows = [
    '2025-12-09',
    '2025-12-10',
    '2025-12-15',
    '2026-01-10',
    '2026-01-12',
  ].map((date) => ({ date, type: 'receita', amountCents: 500 }));
  const { now, before } = compareMonth(
    rows,
    { year: 2026, month: 0 },
    { start: '2026-01-10', end: '2026-01-31' },
    '2026-01-11',
  );
  assert.equal(now.end, '2026-01-11');
  assert.equal(before.start, '2025-12-10');
  assert.equal(before.end, '2025-12-11');
  assert.equal(now.income, 500);
  assert.equal(before.income, 500);
});
test('meses completos respeitam duração e ano bissexto', () => {
  const { now, before } = compareMonth(
    [],
    { year: 2024, month: 2 },
    quickPeriod('all'),
    '2024-04-01',
  );
  assert.equal(now.end, '2024-03-31');
  assert.equal(before.end, '2024-02-29');
  assert.equal(before.count, 0);
});
test('mês menor limita comparação parcial aos dias comuns', () => {
  const march = { year: 2026, month: 2 };
  const data = compareMonth([], march, quickPeriod('all'), '2026-03-30');
  assert.equal(data.now.end, '2026-03-28');
  assert.equal(data.before.end, '2026-02-28');
  assert.equal(
    compareMonth([], march, { start: '2026-03-29', end: '' }, '2026-03-30'),
    null,
  );
  assert.equal(compareMonth([], march, quickPeriod('all'), '2026-02-01'), null);
});
test('variação preserva centavos e evita divisão por zero', () => {
  assert.deepEqual(changeAmount(8200, 10000), { delta: -1800, percent: 18 });
  assert.deepEqual(changeAmount(1, 0), { delta: 1, percent: null });
  assert.equal(changeAmount(450, 300).percent, 50);
});

function categoryComparison(entries) {
  const rows = entries.map(
    ([date, category, amountCents, type = 'despesa']) => ({
      date,
      category,
      amountCents,
      type,
    }),
  );
  return compareMonth(
    rows,
    { year: 2026, month: 8 },
    { start: '2026-09-02', end: '2026-09-15' },
    '2026-10-01',
  );
}
test('variações por categoria explicam a diferença e respeitam o filtro', () => {
  const { changes, now, before } = categoryComparison([
    ['2026-08-02', 'Adubo', 200],
    ['2026-08-05', 'Frete', 150],
    ['2026-08-06', 'Água', 90],
    ['2026-09-15', ' ADUBO ', 300],
    ['2026-09-12', 'Adubo', 101],
    ['2026-09-12', 'Água', 90],
    ['2026-09-10', 'Mudas', 80],
    ['2026-09-12', 'Venda', 350, 'receita'],
    ['2026-08-16', 'Frete', 10000],
    ['2026-09-01', 'Mudas', 2000],
  ]);
  assert.deepEqual(
    changes.map((c) => [c.category, c.delta]),
    [
      ['Adubo', 201],
      ['Frete', -150],
      ['Mudas', 80],
    ],
  );
  assert.equal(
    changes.reduce((sum, c) => sum + c.delta, 0),
    now.expenses - before.expenses,
  );
});
test('despesas iguais podem esconder mudanças que se compensam', () => {
  const { changes } = categoryComparison([
    ['2026-08-02', 'A', 500],
    ['2026-09-02', 'B', 500],
  ]);
  assert.deepEqual(
    changes.map((c) => c.delta),
    [-500, 500],
  );
});
test('sem referência ou sem variação não há destaques', () => {
  assert.deepEqual(categoryComparison([['2026-09-02', 'A', 200]]).changes, []);
  assert.deepEqual(
    categoryComparison([
      ['2026-08-03', 'A', 200],
      ['2026-09-02', 'A', 200],
    ]).changes,
    [],
  );
});

test('margem em centavos por R$ 100 antes da partilha', () => {
  assert.deepEqual(marginPerHundred(30000, 20000), { cents: 3333, sign: 1 });
  assert.deepEqual(marginPerHundred(20000, 0), { cents: 10000, sign: 1 });
  assert.deepEqual(marginPerHundred(20000, 20000), { cents: 0, sign: 0 });
});
test('sem receita não há margem e perdas podem superar 100%', () => {
  assert.equal(marginPerHundred(0, 0), null);
  assert.equal(marginPerHundred(0, 20000), null);
  assert.deepEqual(marginPerHundred(20000, 50000), { cents: 15000, sign: -1 });
});
test('margem mantém sinal em diferenças menores que um centavo por cem', () => {
  assert.deepEqual(marginPerHundred(100000, 100001), { cents: 0, sign: -1 });
  assert.deepEqual(marginPerHundred(100000, 99999), { cents: 0, sign: 1 });
});
