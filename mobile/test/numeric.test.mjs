import { test } from 'node:test';
import assert from 'node:assert/strict';
import { numericEdit } from '../numeric.ts';
test('não converte texto misturado, sinais ou expoentes em outro valor', () => {
  for (const type of ['money', 'integer', 'weight', 'percent']) {
    for (const v of ['abc', '2a3', '-15', '+15', '1e3', '1,2,3', '2 kg', '1 2'])
      assert.equal(numericEdit(v, type), null);
    assert.equal(numericEdit('', type), '');
  }
});
test('embalagens inteiras e peso com precisão de gramas', () => {
  assert.equal(numericEdit('12', 'integer'), '12');
  assert.equal(numericEdit('1,5', 'integer'), null);
  assert.equal(numericEdit('2.125', 'weight'), '2,125');
  assert.equal(numericEdit('2,1256', 'weight'), null);
});
test('valores monetários colados e percentuais', () => {
  assert.equal(numericEdit('R$ 1.250,90', 'money'), '1250,90');
  assert.equal(numericEdit('32.50', 'money'), '32,50');
  assert.equal(numericEdit('10,', 'money'), '10,');
  assert.equal(numericEdit('10,555', 'money'), null);
  assert.equal(numericEdit('50,50%', 'percent'), '50,50');
  assert.equal(numericEdit('50,501', 'percent'), null);
});

import { cashDisplay, cashEdit, parseCents } from '../money.ts';
function typeMoney(sequence) {
  let text = '';
  for (const k of sequence) {
    const next = cashEdit(text, text + k);
    assert.notEqual(next, null, sequence);
    text = next;
  }
  return text;
}
test('máscara de reais tecla a tecla, colagem e exclusão', () => {
  for (const digits of ['1', '125', '1250', '125090', '99999999999']) {
    const result = typeMoney(digits);
    assert.equal(result, cashDisplay(Number(digits)));
    assert.equal(parseCents(result), Number(digits));
  }
  for (const text of ['1.250,90', '1250,90', '1250.90']) {
    assert.equal(parseCents(typeMoney(text)), 125090);
    assert.equal(cashEdit('', text), 'R$ 1.250,90');
  }
  assert.equal(cashEdit('R$ 0,01', 'R$ 0,0'), '');
  assert.equal(cashEdit('R$ 12,50', 'R$ 12,5'), 'R$ 1,25');
  for (const v of ['-500', '2e3', '100000000000', '20a'])
    assert.equal(cashEdit('', v), null);
});
