export type Partner = { name: string; percent: string };

function points(text: string) {
  const value = text.trim();
  if (!/^\d{1,3}(?:[.,]\d{1,2})?$/.test(value)) return null;
  const [whole, decimal = ''] = value.split(/[.,]/);
  const n = Number(whole) * 100 + Number(decimal.padEnd(2, '0'));
  return n <= 10000 ? n : null;
}

export function percentLabel(n: number) {
  return (
    (n / 100)
      .toFixed(2)
      .replace(/\.?0+$/, '')
      .replace('.', ',') + '%'
  );
}

export function simulate(result: number, partners: readonly Partner[]) {
  if (!Number.isSafeInteger(result)) return 'Confira os valores do período.';
  if (result <= 0) return 'Escolha um período com saldo positivo para dividir.';
  if (partners.length < 2) return 'Informe ao menos duas pessoas.';
  const names = new Set<string>();
  let total = 0;
  const portions = [];
  for (const partner of partners) {
    const name = partner.name.trim().replace(/\s+/gu, ' ');
    if (!name) return 'Preencha o nome de cada pessoa.';
    const key = name.normalize('NFC').toLocaleLowerCase('pt-BR');
    if (names.has(key))
      return 'Use nomes ou apelidos diferentes para cada pessoa.';
    names.add(key);
    const share = points(partner.percent);
    if (share === null)
      return 'Informe de 0 a 100%, com até duas casas decimais.';
    total += share;
    // Separa os múltiplos de 10.000 antes de multiplicar para manter centavos inteiros.
    const fraction = (result % 10000) * share;
    const cents =
      Math.floor(result / 10000) * share + Math.floor(fraction / 10000);
    portions.push({ name, share, cents, remainder: fraction % 10000 });
  }
  if (total !== 10000)
    return 'A soma é ' + percentLabel(total) + '. Ajuste para chegar a 100%.';
  const left = result - portions.reduce((sum, p) => sum + p.cents, 0);
  // A ordenação estável desempata pela ordem de entrada.
  const ranked = [...portions].sort((a, b) => b.remainder - a.remainder);
  for (const p of ranked.slice(0, left)) p.cents++;
  return portions;
}
