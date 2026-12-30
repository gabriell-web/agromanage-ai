export type NumericKind = 'integer' | 'weight' | 'money' | 'percent';

// A edição permite vazio e separador final. O formulário valida o valor completo.
// Rejeite a alteração inteira em vez de transformar, por exemplo, "-15" em "15".
export function numericEdit(raw: string, kind: NumericKind): string | null {
  let text = raw.trim();
  if (!text) return '';
  if (kind === 'money') {
    text = text.replace(/^R\$\s*/i, '');
    if (/^\d{1,3}(?:\.\d{3})+,\d{1,2}$/.test(text))
      text = text.replaceAll('.', '');
  } else if (kind === 'percent') text = text.replace(/\s*%$/, '');
  if (!text) return null;
  if (kind === 'integer') return /^\d{1,7}$/.test(text) ? text : null;
  const format =
    kind === 'weight'
      ? /^\d{1,7}(?:[.,]\d{0,3})?$/
      : kind === 'percent'
        ? /^\d{1,3}(?:[.,]\d{0,2})?$/
        : /^\d{0,9}(?:[.,]\d{0,2})?$/;
  return format.test(text) ? text.replace('.', ',') : null;
}
