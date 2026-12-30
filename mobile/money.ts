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

// Centavos que sobram (ou faltam) por R$ 100 de receita registrada.
export function marginPerHundred(income: number, expenses: number) {
  if (income === 0) return null;
  const result = income - expenses;
  const cents = Math.round((Math.abs(result) * 10000) / income);
  return { cents, sign: Math.sign(result) };
}

export type Entry = {
  id: string;
  date: string;
  category: string;
  type: 'receita' | 'despesa';
  amountCents: number;
  farmName?: string;
  description?: string | null;
};

export function byExpense(rows: Entry[]) {
  const groups = new Map<
    string,
    { category: string; amount: number; items: Entry[] }
  >();
  let total = 0;
  for (const row of rows) {
    if (row.type !== 'despesa') continue;
    const category = row.category.normalize('NFC').trim().replace(/\s+/g, ' ');
    const key = category.toLocaleLowerCase('pt-BR');
    const group = groups.get(key) ?? {
      category,
      amount: 0,
      items: [] as Entry[],
    };
    group.items.push(row);
    group.amount += row.amountCents;
    total += row.amountCents;
    groups.set(key, group);
  }
  return Array.from(groups.values(), (g) => ({
    ...g,
    percent: total ? (100 * g.amount) / total : 0,
  })).sort((a, b) => b.amount - a.amount);
}

export function summarizeFarms<
  T extends {
    name: string;
    role: string;
    archivedAt: string | null;
    movements: Entry[];
  },
>(farms: T[], period: Period, archived: boolean) {
  const visible = farms
    .filter((f) => archived || !f.archivedAt)
    .map((farm) => {
      const entries = farm.movements
        .filter((m) => inPeriod(m.date, period))
        .map((m) => ({ ...m, farmName: farm.name }));
      return { farm, entries, ...totals(entries) };
    });
  const own = visible.filter((r) => r.farm.role === 'owner');
  const shared = visible.filter((r) => r.farm.role !== 'owner');
  return { own, shared, entries: own.flatMap((r) => r.entries) };
}

// A entrada já respeita o filtro da roça. Datas civis não passam pelo fuso horário.
export function monthlyPage(rows: readonly Entry[], requestedPage = 0) {
  const buckets = new Map<number, Entry[]>();
  let first = Infinity,
    last = -Infinity;
  for (const row of rows) {
    const index =
      Number(row.date.slice(0, 4)) * 12 + Number(row.date.slice(5, 7)) - 1;
    first = Math.min(first, index);
    last = Math.max(last, index);
    const bucket = buckets.get(index) ?? [];
    bucket.push(row);
    buckets.set(index, bucket);
  }
  const size = 4;
  const pages = rows.length ? Math.ceil((last - first + 1) / size) : 0;
  const page = Math.max(0, Math.min(requestedPage, pages - 1));
  const end = last - page * size;
  const months = [];
  for (let i = Math.max(first, end - size + 1); i <= end; i++) {
    const items = buckets.get(i) ?? [];
    months.push({
      year: Math.floor(i / 12),
      month: i % 12,
      count: items.length,
      ...totals(items),
    });
  }
  return { months, page, pages };
}

export function changeAmount(now: number, before: number) {
  const delta = now - before;
  return {
    delta,
    percent: before > 0 ? (Math.abs(delta) * 100) / before : null,
  };
}

function expenseChanges(now: Entry[], before: Entry[]) {
  if (!now.length || !before.length) return [];
  const categories = new Map<
    string,
    { category: string; before: number; now: number }
  >();
  for (const [period, rows] of [
    ['before', before],
    ['now', now],
  ] as const) {
    for (const { category, amount } of byExpense(rows)) {
      const key = category.toLocaleLowerCase('pt-BR');
      const item = categories.get(key) ?? { category, before: 0, now: 0 };
      item[period] = amount;
      categories.set(key, item);
    }
  }
  return Array.from(categories.values(), (item) => ({
    ...item,
    delta: item.now - item.before,
  }))
    .filter((item) => item.delta !== 0)
    .sort(
      (a, b) =>
        Math.abs(b.delta) - Math.abs(a.delta) ||
        a.category.localeCompare(b.category, 'pt-BR'),
    );
}

// Meses completos usam o calendário inteiro. Recortes usam os dias em comum.
export function compareMonth(
  rows: readonly Entry[],
  selected: { year: number; month: number },
  period: Period,
  today = localDay(new Date()),
) {
  function calendar(index: number) {
    const year = Math.floor(index / 12),
      month = (index % 12) + 1;
    const prefix =
      String(year).padStart(4, '0') +
      '-' +
      String(month).padStart(2, '0') +
      '-';
    const last = new Date(prefix + '01T00:00:00Z');
    last.setUTCMonth(last.getUTCMonth() + 1, 0);
    return { prefix, last: last.getUTCDate() };
  }
  const index = selected.year * 12 + selected.month;
  if (index <= 12) return null;
  const current = calendar(index),
    previous = calendar(index - 1);
  if (today < current.prefix + '01') return null;
  const start = period.start.startsWith(current.prefix)
    ? Number(period.start.slice(-2))
    : 1;
  const end = Math.min(
    current.last,
    ...[today, period.end]
      .filter((d) => d.startsWith(current.prefix))
      .map((d) => Number(d.slice(-2))),
  );
  const full = start === 1 && end === current.last;
  const common = Math.min(end, previous.last);
  if (start > common) return null;
  function slice(prefix: string, last: number) {
    const range = {
      start: prefix + String(start).padStart(2, '0'),
      end: prefix + String(last).padStart(2, '0'),
    };
    const items = rows.filter((r) => inPeriod(r.date, range));
    return { ...range, items, count: items.length, ...totals(items) };
  }
  const now = slice(current.prefix, full ? current.last : common);
  const before = slice(previous.prefix, full ? previous.last : common);
  return { now, before, changes: expenseChanges(now.items, before.items) };
}

// O prefixo distingue a máscara em centavos da digitação explícita com separador.
export function cashDisplay(cents: number) {
  const whole = String(Math.floor(cents / 100)).replace(
    /\B(?=(\d{3})+(?!\d))/g,
    '.',
  );
  return 'R$ ' + whole + ',' + String(cents % 100).padStart(2, '0');
}
export function cashEdit(previous: string, raw: string): string | null {
  if (!raw.trim()) return '';
  const masked = previous.startsWith('R$ ');
  if (masked && raw === previous.slice(0, -1)) {
    const digits = previous.replace(/\D/g, '').replace(/^0+/, '');
    return digits.length <= 1 ? '' : cashDisplay(Number(digits.slice(0, -1)));
  }
  if (masked && raw.startsWith(previous)) {
    const added = raw.slice(previous.length);
    const digits = previous.replace(/\D/g, '').replace(/^0+/, '') || '0';
    if (/^\d+$/.test(added)) {
      const cents = Number(digits + added);
      return cents <= 99999999999 ? cashDisplay(cents) : null;
    }
    // Quem digita uma vírgula ou ponto quer indicar os reais manualmente.
    if (/^[.,]$/.test(added) && digits.length <= 9) return digits + added;
    return null;
  }
  const text = raw.trim();
  if (/^\d+$/.test(text) && (!previous || masked)) {
    const cents = Number(text);
    return cents <= 99999999999 ? cashDisplay(cents) : null;
  }
  if (
    previous &&
    !masked &&
    (/^\d{1,9}([.,]\d{0,2})?$/.test(text) ||
      /^\d{1,3}(\.\d{3}){1,2}(,\d{0,2}|\.\d{0,2})?$/.test(text))
  )
    return text;
  const cents = parseCents(text);
  return cents === null ? null : cashDisplay(cents);
}
