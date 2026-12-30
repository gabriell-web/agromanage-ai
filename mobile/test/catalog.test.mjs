import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  choices,
  cities,
  matches,
  customName,
  crops,
  key,
} from '../catalog.ts';
import nomes from '../municipios.json' with { type: 'json' };
const locations = cities(nomes);
const names = (list, q) => matches(list, q).items.map((x) => x.value);
test('lista nacional única com 27 UFs e limite do formulário', () => {
  assert.ok(locations.length >= 5571);
  assert.equal(new Set(nomes).size, nomes.length);
  assert.equal(new Set(locations.map((x) => x.uf)).size, 27);
  assert.ok(nomes.every((n) => n.length <= 80 && / - [A-Z]{2}$/.test(n)));
  assert.ok(nomes.includes('Boa Esperança do Norte - MT'));
});
test('busca sem acento, UF, homônimos e parte do nome', () => {
  assert.equal(names(locations, 'caBRoBo')[0], 'Cabrobó - PE');
  assert.equal(
    names(locations, 'bom jesus')
      .slice(0, 5)
      .filter((n) => n.startsWith('Bom Jesus - ')).length,
    5,
  );
  assert.equal(names(locations, 'bonito pe')[0], 'Bonito - PE');
  assert.equal(names(locations, 'São Paulo / SP')[0], 'São Paulo - SP');
  const pe = names(locations, 'pe');
  assert.ok(pe.length > 0 && pe.every((n) => n.endsWith(' - PE')));
  assert.ok(names(locations, 'salgue').includes('Salgueiro - PE'));
  assert.equal(customName('municipality', 'Cabroboo', locations), null);
});
test('sugestão aproximada e nomes regionais', () => {
  const list = choices('crop');
  assert.equal(new Set(crops.map(key)).size, crops.length);
  assert.equal(names(list, 'feijao')[0], 'Feijão');
  assert.equal(names(list, 'macaxeira')[0], 'Mandioca');
  assert.equal(names(list, 'jerimum')[0], 'Abóbora');
  assert.equal(names(list, 'feijao de corda')[0], 'Feijão-caupi');
  assert.equal(matches(locations, 'Cabrobooo').approximate, false);
  assert.equal(matches(locations, 'Cabroboo').approximate, true);
  assert.ok(names(locations, 'Cabroboo').includes('Cabrobó - PE'));
  assert.ok(names(list, 'feijaoo').includes('Feijão'));
  assert.equal(customName('crop', ' feiJao ', list), null);
  assert.equal(customName('crop', ' Milho   local ', list), 'Milho local');
});
test('reutiliza categorias sem confundir vendas ou compradores de outra safra', () => {
  const list = choices('despesa', ['Cerca', 'cerca', 'Mao de obra']);
  assert.deepEqual(names(list, '').slice(0, 2), ['Cerca', 'Mão de obra']);
  assert.equal(names(list, 'adubo')[0], 'Fertilizantes');
  assert.equal(names(list, 'diaria')[0], 'Mão de obra');
  assert.equal(names(list, 'mao de obra').length, 1);
  assert.deepEqual(names(choices('receita', ['Venda']), 'venda'), []);
  assert.equal(customName('receita', 'venda', []), null);
  assert.deepEqual(names(choices('buyer', ['Central', 'Central']), 'cen'), [
    'Central',
  ]);
  assert.deepEqual(names(choices('buyer', []), 'cen'), []);
});
