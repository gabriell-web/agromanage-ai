import { useRef, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { uuid } from 'expo';
import { CatalogField } from './CatalogField';
import { s } from './farm-styles';
import { numericEdit } from './numeric';
import { AmountInput } from './AmountInput';
import { cashDisplay } from './money';
import { money } from './FinancialSummary';
import { parseCents, isoDate, quickPeriod, dateText } from './money';
import { grams, milli, saleAmount, type Unit } from './harvest';
import {
  addSale,
  addHarvest,
  saveStockEvent,
  type Production,
  type StockWarning,
  type Sale,
} from './auth-api';

const decimal = (v: number) => String(v).replace('.', ',');
const display = (date: string) => date.split('-').reverse().join('/');
export const kg = (grams: number) =>
  (grams / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 3 }) + ' kg';
export const reasons = {
  perda: 'Perda',
  consumo: 'Consumo',
  doacao: 'Doação',
  ajuste: 'Ajuste de saída',
};
export const units = { kg: 'kg', saco: 'Sacos', caixa: 'Caixas', t: 't' };
export type Mode = 'Colhi' | 'Vendi' | 'Saída sem venda' | Sale;
const row = { flexDirection: 'row', flexWrap: 'wrap', gap: 6 } as const;
export function ProductionForm({
  mode,
  data,
  id,
  season,
  close,
  saved,
  expired,
}: {
  mode: Mode;
  data: Production;
  id: string;
  season: number;
  close: () => void;
  saved: (message: string, day: string) => void;
  expired: () => void;
}) {
  const pay = typeof mode === 'object' ? mode : null;
  const last =
    data.harvests.find((h) => h.kind === 'colheita') ?? data.sales[0];
  const today = quickPeriod('today').end;
  const [date, setDate] = useState(display(today)),
    [unit, setUnit] = useState<Unit>(last?.unit ?? 'kg');
  const [packKg, setPack] = useState(
    last?.unitGrams ? decimal(last.unitGrams / 1000) : '',
  );
  const [total, setTotal] = useState(''),
    [sold, setSold] = useState(''),
    [price, setPrice] = useState('');
  const [share, setShare] = useState(mode === 'Vendi' ? 'Parte' : 'Não');
  const [include, setInclude] = useState(mode === 'Colhi');
  const [payment, setPayment] = useState('');
  const [received, setReceived] = useState(
    pay ? cashDisplay(pay.amountCents - pay.receivedCents!) : '',
  );
  // Apenas durante esta edição. Um preço por kg não vale automaticamente por saco.
  const drafts = useRef<
    Partial<
      Record<
        Unit,
        {
          total: string;
          sold: string;
          price: string;
          packKg: string;
          received: string;
          payment: string;
        }
      >
    >
  >({});
  function switchUnit(next: Unit) {
    if (next === unit) return;
    drafts.current[unit] = { total, sold, price, packKg, received, payment };
    const draft = drafts.current[next];
    const previous =
      data.harvests.find((h) => h.kind === 'colheita' && h.unit === next) ??
      data.sales.find((r) => r.unit === next);
    setUnit(next);
    setTotal(draft?.total ?? '');
    setSold(draft?.sold ?? '');
    setPrice(draft?.price ?? '');
    setReceived(draft?.received ?? '');
    setPayment(draft?.payment ?? '');
    setPack(
      draft?.packKg ??
        (previous?.unitGrams ? decimal(previous.unitGrams / 1000) : ''),
    );
  }
  const [buyer, setBuyer] = useState(''),
    [due, setDue] = useState('');
  const [reason, setReason] = useState(''),
    [kind, setKind] = useState<keyof typeof reasons>('perda');
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [warning, setWarning] = useState<StockWarning | null>(null);
  const [extra, setExtra] = useState(false);
  const [duplicate, setDuplicate] = useState(false);
  const request = useRef<string | null>(null);
  const out = mode === 'Saída sem venda';
  const sale = !pay && !out && (!include || share !== 'Não');
  const day = isoDate(date),
    harvest = milli(total);
  const quantity =
    sale && (!include || share !== 'Tudo') ? milli(sold) : harvest;
  const pack = unit === 'saco' || unit === 'caixa',
    unitGrams = pack ? milli(packKg) : null;
  const cents = parseCents(price);
  const amount = sale && quantity && cents ? saleAmount(quantity, cents) : null;
  const paid =
    pay || payment === 'Parte'
      ? parseCents(received)
      : payment === 'Tudo'
        ? amount
        : payment === 'Depois'
          ? 0
          : null;
  const open = amount !== null && paid !== null ? amount - paid : null;
  const whole =
    unit === 'kg'
      ? data.stock
      : unit === 't'
        ? data.stock / 1000
        : unitGrams && data.stock % unitGrams === 0
          ? (data.stock / unitGrams) * 1000
          : 0;
  const validWeight =
    !pack ||
    (unitGrams &&
      unitGrams <= 1000000 &&
      !(quantity! % 1000) &&
      !(include && harvest! % 1000));
  const preview =
    quantity && validWeight && (!include || (harvest && harvest >= quantity))
      ? data.stock +
        grams({
          date: today,
          unit,
          unitGrams,
          quantityMilli: include ? harvest! - (sale ? quantity : 0) : -quantity,
        })
      : null;
  const invalid =
    !day || day > today || (pay && day < pay.date)
      ? 'Confira a data.'
      : pay
        ? !paid || paid > pay.amountCents - pay.receivedCents!
          ? 'Informe um valor até o saldo a receber.'
          : ''
        : !quantity || (include && !harvest)
          ? 'Informe a quantidade com até três casas decimais.'
          : !validWeight
            ? 'Use embalagens inteiras e peso de até 1.000 kg.'
            : include && sale && quantity > harvest!
              ? 'A venda imediata supera a colheita.'
              : out && kind === 'ajuste' && !reason.trim()
                ? 'Explique o motivo do ajuste.'
                : sale && (!amount || !cents)
                  ? 'Confira o preço e a quantidade.'
                  : sale && !data.legacy && !payment
                    ? 'Indique quanto recebeu.'
                    : sale &&
                        !data.legacy &&
                        (paid === null ||
                          open! < 0 ||
                          (payment === 'Parte' && !open))
                      ? 'Informe um valor maior que zero e menor que a venda.'
                      : sale &&
                          open &&
                          due &&
                          (!isoDate(due) || isoDate(due)! < day)
                        ? 'O vencimento deve ser na data da venda ou depois.'
                        : '';
  function change() {
    setWarning(null);
    setError('');
    setDuplicate(false);
  }
  async function save() {
    if (busy) return;
    if (invalid || !day) {
      setError(invalid);
      return;
    }
    if (
      include &&
      !duplicate &&
      data.harvests.some(
        (h) =>
          h.kind === 'colheita' &&
          h.date === day &&
          h.unit === unit &&
          h.unitGrams === unitGrams &&
          h.quantityMilli === harvest,
      )
    ) {
      setDuplicate(true);
      return;
    }
    setBusy(true);
    setError('');
    const requestId = (request.current ??= uuid.v4());
    try {
      const input = { unit, unitGrams, quantityMilli: quantity!, date: day };
      if (pay) {
        if (
          !(await saveStockEvent(id, season, {
            saleId: pay.id,
            amountCents: paid!,
            date: day,
            requestId,
          }))
        )
          return expired();
      } else if (out) {
        if (
          !(await saveStockEvent(id, season, {
            ...input,
            kind,
            requestId,
            ...(reason.trim() ? { reason: reason.trim() } : {}),
          }))
        )
          return expired();
      } else if (sale) {
        const result = await addSale(
          id,
          season,
          input,
          cents!,
          requestId,
          data.legacy
            ? null
            : {
                receivedCents: paid!,
                ...(include ? { harvestMilli: harvest! } : {}),
                ...(open && buyer.trim() ? { buyer: buyer.trim() } : {}),
                ...(open && due ? { dueDate: isoDate(due)! } : {}),
              },
          warning?.token,
        );
        if (!result) return expired();
        if ('warning' in result) {
          setWarning(result.warning);
          return;
        }
      } else if (!(await addHarvest(id, season, input, requestId)))
        return expired();
      saved(
        pay
          ? 'Recebimento registrado.'
          : out
            ? 'Saída registrada.'
            : sale
              ? include
                ? 'Colheita e venda registradas.'
                : 'Venda registrada.'
              : 'Colheita adicionada ao estoque.',
        day,
      );
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'Confira os registros e tente novamente.',
      );
    } finally {
      setBusy(false);
    }
  }

  function field(
    label: string,
    value: string,
    set: (v: string) => void,
    type: 'text' | 'date' | 'money' | 'weight' | 'integer' = 'money',
    max = 16,
  ) {
    return (
      <View style={{ gap: 5 }}>
        <Text style={s.label}>{label}</Text>
        {type === 'money' || type === 'integer' ? (
          <AmountInput
            key={unit + label}
            label={label}
            money={type === 'money'}
            value={value}
            disabled={busy}
            onChange={(next) => {
              change();
              set(next);
            }}
          />
        ) : (
          <TextInput
            style={s.input}
            editable={!busy}
            accessibilityLabel={label}
            maxLength={type === 'date' ? 10 : type === 'text' ? max : undefined}
            value={value}
            keyboardType={
              type === 'text'
                ? 'default'
                : type === 'date'
                  ? 'number-pad'
                  : 'decimal-pad'
            }
            placeholder={type === 'date' ? 'DD/MM/AAAA' : undefined}
            onChangeText={(v) => {
              const next =
                type === 'date'
                  ? dateText(v)
                  : type === 'text'
                    ? v
                    : numericEdit(v, type);
              if (next === null)
                return setError('Use números com até três casas decimais.');
              change();
              set(next);
            }}
          />
        )}
      </View>
    );
  }
  function pick<K extends string>(
    labels: Record<K, string>,
    selected: string,
    set: (v: K) => void,
  ) {
    return (
      <View style={row}>
        {(Object.keys(labels) as K[]).map((k) => (
          <Pressable
            key={k}
            accessibilityRole="button"
            accessibilityState={{ selected: selected === k }}
            disabled={busy}
            onPress={() => {
              change();
              set(k);
            }}
            style={{
              backgroundColor: selected === k ? '#096342' : '#edf3ef',
              borderRadius: 9,
              flexGrow: 1,
              alignItems: 'center',
              paddingHorizontal: 8,
              paddingVertical: 12,
            }}
          >
            <Text
              style={[
                s.label,
                { fontSize: 14, color: selected === k ? 'white' : '#305246' },
              ]}
            >
              {labels[k]}
            </Text>
          </Pressable>
        ))}
      </View>
    );
  }
  function link(title: string, action: () => void) {
    return (
      <Pressable
        disabled={busy}
        accessibilityRole="button"
        onPress={() => {
          change();
          action();
        }}
        style={{ paddingVertical: 8 }}
      >
        <Text style={s.backLabel}>{title}</Text>
      </Pressable>
    );
  }
  return (
    <View style={[s.farmSection, { padding: 14, gap: 12, marginBottom: 0 }]}>
      <View
        style={[row, { justifyContent: 'space-between', alignItems: 'center' }]}
      >
        <Text style={s.name}>
          {typeof mode === 'string' ? mode : 'Recebimento'}
        </Text>
        {link('Cancelar', close)}
      </View>
      {pay ? (
        <>
          <Text style={s.note}>
            {pay.buyer || 'Venda'} · {display(pay.date)} · Faltam{' '}
            {money(pay.amountCents - pay.receivedCents!)}
          </Text>
          {field('Valor recebido (R$)', received, setReceived)}
        </>
      ) : (
        <>
          {out && pick<keyof typeof reasons>(reasons, kind, setKind)}
          {pick(units, unit, switchUnit)}
          {pack &&
            field('Peso por ' + unit + ' (kg)', packKg, setPack, 'weight')}
          {(include || out) &&
            field(
              out ? 'Quantidade retirada' : 'Quantidade colhida',
              total,
              setTotal,
              pack ? 'integer' : 'weight',
            )}
          {mode === 'Colhi' && !data.legacy && (
            <>
              <Text style={s.label}>Vendeu na hora?</Text>
              {pick(
                { Não: 'Não', Parte: 'Parte', Tudo: 'Tudo' },
                share,
                setShare,
              )}
            </>
          )}
          {mode === 'Vendi' && (
            <Text style={s.note}>Em estoque · {kg(data.stock)}</Text>
          )}
          {mode === 'Vendi' &&
            !data.legacy &&
            link(include ? 'Usar só o estoque' : '+ Incluir colheita', () =>
              setInclude(!include),
            )}
          {sale && (
            <>
              {(!include || share !== 'Tudo') &&
                field(
                  'Quantidade vendida',
                  sold,
                  setSold,
                  pack ? 'integer' : 'weight',
                )}
              {!include &&
                whole > 0 &&
                Number.isInteger(whole) &&
                whole <= 1e9 &&
                link('Vender todo o saldo', () =>
                  setSold(decimal(whole / 1000)),
                )}
              {field('Preço por ' + unit + ' (R$)', price, setPrice)}
              {amount !== null && (
                <Text style={s.name}>Venda de {money(amount)}</Text>
              )}
              {data.legacy ? (
                <Text style={s.note}>
                  Pagamento a conferir após a atualização.
                </Text>
              ) : (
                <>
                  <Text style={s.label}>Quanto recebeu?</Text>
                  {pick(
                    { Tudo: 'Tudo', Parte: 'Parte', Depois: 'Depois' },
                    payment,
                    setPayment,
                  )}
                </>
              )}
              {payment === 'Parte' &&
                field('Valor recebido (R$)', received, setReceived)}
              {open !== null && open > 0 && (
                <>
                  <Text style={[s.label, { color: '#865109' }]}>
                    A receber · {money(open)}
                  </Text>
                  {!extra ? (
                    link('+ Comprador e vencimento', () => setExtra(true))
                  ) : (
                    <>
                      <CatalogField
                        kind="buyer"
                        label="Comprador (opcional)"
                        disabled={busy}
                        value={buyer}
                        onSelect={(v) => {
                          change();
                          setBuyer(v);
                        }}
                        history={data.sales.flatMap((sale) =>
                          sale.buyer ? [sale.buyer] : [],
                        )}
                      />
                      {field('Vencimento (opcional)', due, setDue, 'date')}
                    </>
                  )}
                </>
              )}
            </>
          )}
          {out &&
            field(
              kind === 'ajuste' ? 'Motivo do ajuste' : 'Observação (opcional)',
              reason,
              setReason,
              'text',
              120,
            )}
          {preview !== null && (
            <Text
              style={[s.label, { color: preview < 0 ? '#963a22' : '#096342' }]}
            >
              Estoque após salvar · {kg(preview)}
            </Text>
          )}
        </>
      )}
      {field('Data', date, setDate, 'date')}
      {warning && (
        <Text accessibilityRole="alert" style={s.error}>
          Faltam {kg(warning.missing)} em {display(warning.limitingDate)}.
          Confira a colheita ou confirme a venda com falta.
        </Text>
      )}
      {duplicate && (
        <Text accessibilityRole="alert" style={s.error}>
          Já existe uma colheita igual nesse dia. É outra colheita?
        </Text>
      )}
      {!!error && (
        <Text accessibilityRole="alert" style={s.error}>
          {error}
        </Text>
      )}
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={save}
        style={s.action}
      >
        <Text style={s.actionLabel}>
          {busy
            ? 'Salvando…'
            : duplicate
              ? 'Sim, é outra colheita'
              : warning
                ? 'Confirmar venda com falta'
                : pay
                  ? 'Salvar recebimento'
                  : out
                    ? 'Salvar saída'
                    : sale
                      ? include
                        ? 'Salvar colheita e venda'
                        : 'Salvar venda'
                      : 'Guardar no estoque'}
        </Text>
      </Pressable>
    </View>
  );
}
