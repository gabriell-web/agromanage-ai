import { test } from 'node:test';
import assert from 'node:assert/strict';
import { packages, grams, milli, saleAmount } from '../harvest.ts';
test('quantidades decimais sem perda de gramas', () => {
  assert.equal(milli('1,025'), 1025);
  assert.equal(milli('0.001'), 1);
  for (const value of ['0', '0,0001', '-1', '1.000,1', '1000001', ''])
    assert.equal(milli(value), null);
});
test('soma sacos, caixas, kg e toneladas em gramas', () => {
  const rows = [
    ['saco', 2000, 60000],
    ['caixa', 3000, 12500],
    ['kg', 1200, null],
    ['t', 1500, null],
  ];
  assert.equal(
    rows.reduce(
      (sum, [unit, quantityMilli, unitGrams]) =>
        sum + grams({ unit, quantityMilli, unitGrams }),
      0,
    ),
    1658700,
  );
});
test('embalagens inteiras com peso', () => {
  assert.throws(() =>
    grams({ unit: 'saco', quantityMilli: 500, unitGrams: 1000 }),
  );
  assert.throws(() =>
    grams({ unit: 'caixa', quantityMilli: 1000, unitGrams: null }),
  );
});

test('venda calcula em centavos pelo preço da unidade escolhida', () => {
  assert.equal(saleAmount(60000, 350), 21000);
  assert.equal(saleAmount(1500, 301), 452);
  assert.equal(saleAmount(1, 1), null);
  assert.equal(saleAmount(1000000000, 99999999999), null);
});

test('só mostra a contagem se todas as embalagens forem compatíveis', () => {
  const item = { unit: 'saco', unitGrams: 60000 };
  assert.equal(packages(1200000, [item, item]), '20 sacos');
  assert.equal(packages(1200000, [item, { ...item, unitGrams: 50000 }]), null);
  assert.equal(
    packages(1200000, [item, { unit: 'kg', unitGrams: null }]),
    null,
  );
  assert.equal(packages(90000, [item]), null);
});
