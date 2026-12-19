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

export function dateText(value: string) {
  const d = value.replace(/\D/g, '').slice(0, 8);
  return [d.slice(0, 2), d.slice(2, 4), d.slice(4)].filter(Boolean).join('/');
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

export type Period = { start: string; end: string };
export type Shortcut = 'all' | 'today' | 'week' | 'month';

function localDay(date: Date) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate()),
  ].join('-');
}

export function quickPeriod(choice: Shortcut, now = new Date()): Period {
  const year = now.getFullYear();
  const month = now.getMonth();
  switch (choice) {
    case 'today':
      return { start: localDay(now), end: localDay(now) };
    case 'week': {
      const monday = now.getDate() - ((now.getDay() + 6) % 7);
      return {
        start: localDay(new Date(year, month, monday)),
        end: localDay(new Date(year, month, monday + 6)),
      };
    }
    case 'month':
      return {
        start: localDay(new Date(year, month, 1)),
        end: localDay(new Date(year, month + 1, 0)),
      };
    case 'all':
      return { start: '', end: '' };
  }
}

export function customPeriod(from: string, to: string): Period | string {
  const start = from ? isoDate(from) : '';
  const end = to ? isoDate(to) : '';
  if (start === null) return 'Confira a data inicial. Use dia/mês/ano.';
  if (end === null) return 'Confira a data final. Use dia/mês/ano.';
  if (end && start > end)
    return 'A data final precisa ser igual ou posterior à inicial.';
  return { start, end };
}

// Datas civis em AAAA-MM-DD já estão em ordem cronológica.
export function inPeriod(date: string, { start, end }: Period) {
  return (!start || date >= start) && (!end || date <= end);
}

// Uma resposta da API substitui a versão anterior do mesmo lançamento.
export function mergeMovement<T extends { id: string; date: string }>(
  rows: readonly T[],
  saved: T,
): T[] {
  const exists = rows.some((row) => row.id === saved.id);
  const updated = exists
    ? rows.map((row) => (row.id === saved.id ? saved : row))
    : [saved, ...rows];
  return updated.sort((a, b) => b.date.localeCompare(a.date));
}

export function withoutMovement<T extends { id: string }>(
  rows: readonly T[],
  id: string,
) {
  return rows.filter((row) => row.id !== id);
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
