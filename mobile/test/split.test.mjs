import { test } from 'node:test';
import assert from 'node:assert/strict';
import { simulate, percentLabel } from '../split.ts';

const people = (...values) =>
  values.map((percent, i) => ({ name: 'Pessoa ' + i, percent }));
const divide = (total, ...values) =>
  simulate(total, people(...values)).map((p) => p.cents);

test('partilha acompanha o saldo corrigido', () => {
  assert.deepEqual(divide(40000, '60', '40'), [24000, 16000]);
  assert.deepEqual(divide(39500, '60', '40'), [23700, 15800]);
});
test('maiores frações primeiro, empates pela ordem de entrada', () => {
  assert.deepEqual(divide(1, '33,33', '33.33', '33,34'), [0, 0, 1]);
  assert.deepEqual(divide(3, '50', '50'), [2, 1]);
  assert.deepEqual(divide(101, '0', '100'), [0, 101]);
  for (const amount of [1, 17, 9999, 10000, 1234567, Number.MAX_SAFE_INTEGER]) {
    const parts = divide(amount, '12,05', '75,9', '12,05');
    assert.equal(
      parts.reduce((a, b) => a + b),
      amount,
    );
  }
});
test('impede partilha de prejuízo ou de saldo zero', () => {
  for (const total of [-1, 0, Infinity])
    assert.equal(typeof simulate(total, people('50', '50')), 'string');
});
test('rejeita valores inválidos, nomes repetidos ou ausentes', () => {
  for (const pair of [
    ['0', '101'],
    ['50', '49,99'],
    ['50', '50,01'],
    ['50', '50.000'],
    ['-1', '101'],
    ['', '100'],
    ['100'],
  ])
    assert.equal(typeof simulate(100, people(...pair)), 'string');
  for (const name of ['  ', '  PESSOA 0 '])
    assert.equal(
      typeof simulate(100, [...people('50'), { name, percent: '50' }]),
      'string',
    );
  assert.equal(percentLabel(10000), '100%');
  assert.equal(percentLabel(5050), '50,5%');
});
