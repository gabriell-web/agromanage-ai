// Run from mobile with node scripts/update-municipalities.mjs
// IBGE public locality codes. The first two digits identify the state.
import { readFile, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const url =
  'https://servicodados.ibge.gov.br/api/v1/localidades/municipios?orderBy=nome';
async function download() {
  const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error('IBGE ' + response.status);
  return response.json();
}
const source = process.argv[2];
const list = source
  ? JSON.parse((await readFile(source, 'utf8')).replace(/^\uFEFF/, ''))
  : await download();
const states = {
  11: 'RO',
  12: 'AC',
  13: 'AM',
  14: 'RR',
  15: 'PA',
  16: 'AP',
  17: 'TO',
  21: 'MA',
  22: 'PI',
  23: 'CE',
  24: 'RN',
  25: 'PB',
  26: 'PE',
  27: 'AL',
  28: 'SE',
  29: 'BA',
  31: 'MG',
  32: 'ES',
  33: 'RJ',
  35: 'SP',
  41: 'PR',
  42: 'SC',
  43: 'RS',
  50: 'MS',
  51: 'MT',
  52: 'GO',
  53: 'DF',
};
assert(Array.isArray(list) && list.length >= 5571);
assert.equal(new Set(list.map((c) => c.id)).size, list.length);
const names = list
  .map(({ id, nome }) => {
    const uf = states[String(id).slice(0, 2)];
    assert(
      uf &&
        /^\d{7}$/.test(String(id)) &&
        typeof nome === 'string' &&
        nome.trim() &&
        !/[\uFFFD\u0000-\u001F]/.test(nome) &&
        nome.length <= 75,
    );
    return nome.trim().normalize('NFC') + ' - ' + uf;
  })
  .sort((a, b) => a.localeCompare(b, 'pt-BR'));
assert.equal(new Set(names).size, names.length);
assert.equal(new Set(names.map((n) => n.slice(-2))).size, 27);
assert(
  names.includes('Cabrobó - PE') &&
    names.includes('Boa Esperança do Norte - MT'),
);
await writeFile(
  new URL('../municipios.json', import.meta.url),
  JSON.stringify(names, null, 2) + '\n',
);
console.log(names.length, 'localidades do IBGE, 27 UFs.');
