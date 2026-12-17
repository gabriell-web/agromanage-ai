export function parseCents(source: string) {
  const text = source.trim().replace(/^R\$\s*/i, '');
  const grouped = /^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/.test(text);
  if (!grouped && !/^(?:\d+(?:[.,]\d{1,2})?|[.,]\d{1,2})$/.test(text))
    return null;
  const [whole, fraction = ''] = (grouped ? text.replaceAll('.', '') : text)
    .replace(',', '.')
    .split('.');
  const value = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  return Number.isSafeInteger(value) && value > 0 && value <= 99_999_999_999
    ? value
    : null;
}

export function isoDate(text: string) {
  if (!/^\d{2}\/\d{2}\/\d{4}$/.test(text)) return null;
  const iso = text.split('/').reverse().join('-');
  const date = new Date(iso + 'T00:00:00Z');
  if (
    iso.startsWith('0000') ||
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== iso
  )
    return null;
  return iso;
}

export function totals(
  rows: ReadonlyArray<{ type: 'receita' | 'despesa'; amountCents: number }>,
) {
  let income = 0,
    expenses = 0;
  for (const row of rows) {
    if (row.type === 'receita') income += row.amountCents;
    else expenses += row.amountCents;
  }
  return { income, expenses, result: income - expenses };
}
