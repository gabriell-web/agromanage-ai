export type Unit = 'saco' | 'caixa' | 'kg' | 't';
export type HarvestInput = {
  unit: Unit;
  date: string;
  quantityMilli: number;
  unitGrams: number | null;
};
export type Harvest = HarvestInput & { id: string };
export function milli(raw: string) {
  const text = raw.trim();
  if (!/^\d{1,7}([,.]\d{1,3})?$/.test(text)) return null;
  const [whole, decimal = ''] = text.split(/[,.]/);
  const n = Number(whole) * 1000 + Number(decimal.padEnd(3, '0'));
  return n > 0 && n <= 1000000000 ? n : null;
}
export function saleAmount(quantityMilli: number, priceCents: number) {
  const n = (BigInt(quantityMilli) * BigInt(priceCents) + 500n) / 1000n;
  return n > 0n && n <= 99999999999n ? Number(n) : null;
}
export function grams(h: HarvestInput) {
  if (h.unit === 'kg') return h.quantityMilli;
  if (h.unit === 't') return h.quantityMilli * 1000;
  if (!h.unitGrams || h.unitGrams > 1000000 || h.quantityMilli % 1000 !== 0)
    throw new Error('Confira a quantidade e o peso.');
  return (h.quantityMilli / 1000) * h.unitGrams;
}

export function packages(stock: number, entries: HarvestInput[]) {
  const first = entries[0];
  if (
    stock <= 0 ||
    !first?.unitGrams ||
    stock % first.unitGrams ||
    entries.some(
      (e) => e.unit !== first.unit || e.unitGrams !== first.unitGrams,
    )
  )
    return null;
  const count = stock / first.unitGrams;
  return count + ' ' + first.unit + (count === 1 ? '' : 's');
}
