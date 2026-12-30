type Person = { name: string | null } | null;
type Source = 'PERSONAL' | 'FARM' | null;
type Entry = {
  type: string;
  revisions: { deleted: boolean; type: string }[];
  initialPaidCents: bigint | null;
  initialSource: Source;
  initialPayerId: string | null;
  initialPayer: Person;
  payments: {
    amountCents: bigint;
    source: Source;
    payerId: string | null;
    payer: Person;
  }[];
};

// Aggregate before returning to the app so the summary needs no user IDs.
export function paidBy(rows: Entry[], viewer: string) {
  let farm = 0n,
    unknown = 0n,
    total = 0n,
    unchecked = 0;
  const people = new Map<string, { name: string; cents: bigint }>();
  function add(
    amount: bigint,
    source: Source,
    id: string | null,
    person: Person,
  ) {
    if (amount <= 0n) return;
    total += amount;
    if (source === 'FARM') farm += amount;
    else if (source === 'PERSONAL' && id) {
      const current = people.get(id) ?? {
        name: id === viewer ? 'Você' : person?.name?.trim() || 'Sem nome',
        cents: 0n,
      };
      current.cents += amount;
      people.set(id, current);
    } else unknown += amount;
  }
  for (const row of rows) {
    const last = row.revisions.at(-1);
    if (last?.deleted || (last?.type ?? row.type) !== 'despesa') continue;
    if (row.initialPaidCents === null) {
      unchecked++;
      continue;
    }
    add(
      row.initialPaidCents,
      row.initialSource,
      row.initialPayerId,
      row.initialPayer,
    );
    for (const p of row.payments)
      add(p.amountCents, p.source, p.payerId, p.payer);
  }
  const counts = new Map<string, number>();
  const sorted = [...people].sort(([a], [b]) => a.localeCompare(b));
  for (const [, p] of sorted) counts.set(p.name, (counts.get(p.name) ?? 0) + 1);
  const sequence = new Map<string, number>();
  const participants = sorted
    .map(([, p]) => {
      const n = (sequence.get(p.name) ?? 0) + 1;
      sequence.set(p.name, n);
      return {
        name: counts.get(p.name) === 1 ? p.name : p.name + ' (' + n + ')',
        cents: Number(p.cents),
      };
    })
    .sort((a, b) => b.cents - a.cents);
  return {
    total: Number(total),
    farm: Number(farm),
    unknown: Number(unknown),
    unchecked,
    participants,
  };
}
