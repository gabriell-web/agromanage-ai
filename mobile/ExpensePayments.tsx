import { useState, useRef } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { uuid } from 'expo';
import Feather from '@expo/vector-icons/Feather';
import { payExpense, type Movement, type Payer } from './auth-api';
import { s } from './farm-styles';
import { money } from './FinancialSummary';
import {
  cashDisplay,
  parseCents,
  quickPeriod,
  isoDate,
  dateText,
} from './money';
import { AmountInput } from './AmountInput';

const display = (iso: string) => iso.split('-').reverse().join('/');
const line = {
  flexDirection: 'row',
  gap: 8,
  alignItems: 'center',
  flexWrap: 'wrap',
} as const;
export function OriginPicker({
  payers,
  value,
  change,
  busy,
}: {
  payers: Payer[];
  value: string;
  change: (v: string) => void;
  busy: boolean;
}) {
  const [other, showOther] = useState(
    !!value && !['FARM', 'SELF'].includes(value),
  );
  function option(
    id: string,
    label: string,
    selected: boolean,
    action: () => void,
  ) {
    return (
      <Pressable
        key={id}
        accessibilityRole="button"
        accessibilityState={{ selected }}
        disabled={busy}
        onPress={action}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          paddingHorizontal: 12,
          minHeight: 44,
          borderRadius: 10,
          backgroundColor: selected ? '#096342' : '#edf3ef',
        }}
      >
        <Feather
          name={selected ? 'check-circle' : 'circle'}
          size={16}
          color={selected ? 'white' : '#305246'}
        />
        <Text
          style={[
            s.label,
            { flexShrink: 1, color: selected ? 'white' : '#305246' },
          ]}
        >
          {label}
        </Text>
      </Pressable>
    );
  }
  return (
    <View style={s.group}>
      <Text style={s.label}>De onde saiu o dinheiro?</Text>
      <View style={line}>
        {option('FARM', 'Da roça', value === 'FARM', () => {
          showOther(false);
          change('FARM');
        })}
        {option('SELF', 'Do meu bolso', value === 'SELF', () => {
          showOther(false);
          change('SELF');
        })}
        {payers.length > 0 &&
          option('OTHER', 'De outro participante', other, () => {
            if (!other) {
              showOther(true);
              change('');
            }
          })}
      </View>
      {other && payers.length > 0 && (
        <>
          <Text style={s.label}>Quem pagou?</Text>
          {payers.map((p, i) =>
            option(
              p.id,
              p.name || 'Participante ' + (i + 1),
              value === p.id,
              () => change(p.id),
            ),
          )}
        </>
      )}
    </View>
  );
}

function sourceLabel(info: {
  source?: string | null;
  payerName?: string | null;
}) {
  if (info.source === 'FARM') return 'Dinheiro da roça';
  if (info.source === 'PERSONAL')
    return 'Pago por ' + (info.payerName || 'participante sem nome');
  return 'Origem não informada';
}
export type Choice = 'Tudo' | 'Parte' | 'Depois' | '';
export function InitialPayment({
  choice,
  choose,
  partial,
  change,
  total,
  busy,
}: {
  choice: Choice;
  choose: (v: Choice) => void;
  partial: string;
  change: (v: string) => void;
  total: number | null;
  busy: boolean;
}) {
  const paid =
    choice === 'Parte' ? parseCents(partial) : choice === 'Depois' ? 0 : null;
  return (
    <View style={s.group}>
      <Text style={s.label}>Quanto pagou?</Text>
      <View style={line}>
        {(['Tudo', 'Parte', 'Depois'] as const).map((v) => (
          <Pressable
            key={v}
            accessibilityRole="button"
            accessibilityState={{ selected: v === choice }}
            disabled={busy}
            onPress={() => choose(v)}
            style={{
              flex: 1,
              alignItems: 'center',
              paddingVertical: 13,
              borderRadius: 10,
              backgroundColor: choice === v ? '#096342' : '#edf3ef',
            }}
          >
            <Text
              style={[s.label, { color: choice === v ? 'white' : '#305246' }]}
            >
              {v}
            </Text>
          </Pressable>
        ))}
      </View>
      {choice === 'Parte' && (
        <>
          <Text style={s.label}>Valor pago (R$)</Text>
          <AmountInput
            label="Valor pago (R$)"
            value={partial}
            onChange={change}
            disabled={busy}
            money
          />
        </>
      )}
      {paid !== null && total !== null && paid < total && (
        <Text style={[s.label, { color: '#963a22' }]}>
          A pagar · {money(total - paid)}
        </Text>
      )}
    </View>
  );
}
export function ExpenseStatus({ row }: { row: Movement }) {
  const [expanded, show] = useState(false);
  const e = row.expense;
  if (!e) return <Text style={s.description}>Pagamento a conferir</Text>;
  const left = row.amountCents - e.paidCents;
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        style={s.back}
        onPress={() => show(!expanded)}
        accessibilityState={{ expanded }}
      >
        <Text
          style={[
            s.backLabel,
            { flexShrink: 1, color: left ? '#963a22' : '#096342' },
          ]}
        >
          {left ? 'A pagar · ' + money(left) : 'Pago'}
        </Text>
        <Feather
          name={expanded ? 'chevron-up' : 'chevron-down'}
          size={16}
          color="#53645c"
        />
      </Pressable>
      {expanded && (
        <>
          <Text style={s.label}>Total pago · {money(e.paidCents)}</Text>
          {e.initialPaidCents > 0 && (
            <Text style={s.description}>
              {display(row.date)} · {money(e.initialPaidCents)}
              {' · ' + sourceLabel(e)}
              {row.authorName ? '\nRegistrado por ' + row.authorName : ''}
            </Text>
          )}
          {e.payments.map((p) => (
            <Text key={p.id} style={s.description}>
              {display(p.date)} · {money(p.amountCents)}
              {' · ' + sourceLabel(p)}
              {p.authorName ? '\nRegistrado por ' + p.authorName : ''}
            </Text>
          ))}
        </>
      )}
    </View>
  );
}
type Props = {
  payers: Payer[];
  rows: Movement[];
  farmId: string;
  season: number;
  canCreate: boolean;
  expired: () => void;
  refresh: () => void;
};
function expenseTitle(row: Movement) {
  const detail = row.description?.trim();
  return detail &&
    detail.toLocaleLowerCase('pt-BR') !==
      row.category.toLocaleLowerCase('pt-BR')
    ? row.category + ' · ' + detail
    : row.category;
}
export function Payables(props: Props) {
  const [open, setOpen] = useState(false),
    [selected, select] = useState(''),
    [message, note] = useState('');
  const expenses = props.rows.filter((r) => r.type === 'despesa');
  if (!expenses.length) return null;
  const unchecked = expenses.filter((r) => !r.expense);
  const unknown = unchecked.length;
  const pending = expenses.filter(
    (r) => r.expense && r.expense.paidCents < r.amountCents,
  );
  const sum = pending.reduce(
    (n, r) => n + r.amountCents - r.expense!.paidCents,
    0,
  );
  return (
    <View style={s.farmSection}>
      <Pressable
        style={[
          s.sectionHeading,
          {
            backgroundColor: '#fcf3ed',
            minHeight: 48,
            flexDirection: 'column',
            alignItems: 'stretch',
            gap: 6,
          },
        ]}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => {
          setOpen(!open);
          note('');
          select('');
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={[s.label, { flex: 1 }]}>A pagar · safra</Text>
          <Text style={[s.label, { color: '#963a22' }]}>
            {unknown && !sum
              ? 'A conferir'
              : money(sum) + (unknown ? ' *' : '')}
          </Text>
          <Feather
            name={open ? 'chevron-up' : 'chevron-down'}
            size={17}
            color="#963a22"
          />
        </View>
        {!open &&
          pending.slice(0, 2).map((r) => (
            <View
              key={r.id}
              style={{ flexDirection: 'row', gap: 8, alignItems: 'baseline' }}
            >
              <Text numberOfLines={2} style={[s.description, { flex: 1 }]}>
                {expenseTitle(r)}
              </Text>
              {pending.length > 1 && (
                <Text style={s.description}>
                  {money(r.amountCents - r.expense!.paidCents)}
                </Text>
              )}
            </View>
          ))}
        {!open && pending.length > 2 && (
          <Text style={s.description}>
            + {pending.length - 2}{' '}
            {pending.length === 3 ? 'outra despesa' : 'outras despesas'}
          </Text>
        )}
        {!open && unknown > 0 && (
          <Text style={s.description}>
            {!pending.length && unknown === 1
              ? expenseTitle(unchecked[0])
              : '* ' +
                unknown +
                (unknown === 1
                  ? ' despesa a conferir'
                  : ' despesas a conferir')}
          </Text>
        )}
      </Pressable>
      {open && (
        <View style={{ paddingHorizontal: 14, paddingVertical: 8, gap: 6 }}>
          {!!message && <Text style={s.backLabel}>{message}</Text>}
          {!!unknown && (
            <Text style={s.note}>
              * Fora da soma · {unknown}{' '}
              {unknown === 1 ? 'despesa a conferir' : 'despesas a conferir'}
            </Text>
          )}
          {unchecked.map((r) => (
            <Text key={r.id} style={s.description}>
              {expenseTitle(r)} · {display(r.date)}
            </Text>
          ))}
          {!unknown && !pending.length && (
            <Text style={s.note}>Nenhuma despesa em aberto.</Text>
          )}
          {pending.map((r) => (
            <View key={r.id} style={s.row}>
              <Text style={s.label}>
                {expenseTitle(r)} · {display(r.date)}
              </Text>
              <Text style={s.description}>
                Pago {money(r.expense!.paidCents)} de {money(r.amountCents)}
              </Text>
              <Text style={s.name}>
                Faltam {money(r.amountCents - r.expense!.paidCents)}
              </Text>
              {props.canCreate &&
                (selected === r.id ? (
                  <PaymentForm
                    {...props}
                    row={r}
                    close={(ok) => {
                      select('');
                      if (ok) {
                        note('Pagamento registrado.');
                        props.refresh();
                      }
                    }}
                  />
                ) : !selected || !pending.some((p) => p.id === selected) ? (
                  <Pressable
                    style={s.back}
                    accessibilityRole="button"
                    onPress={() => {
                      note('');
                      select(r.id);
                    }}
                  >
                    <Text style={s.backLabel}>Pagar dívida</Text>
                  </Pressable>
                ) : null)}
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

export function PaymentForm({
  payers,
  row,
  farmId,
  season,
  expired,
  close,
}: Pick<Props, 'payers' | 'farmId' | 'season' | 'expired'> & {
  row: Movement;
  close: (ok: boolean) => void;
}) {
  const [origin, setOrigin] = useState('');
  const balance = row.amountCents - row.expense!.paidCents;
  const [amount, setAmount] = useState(() => cashDisplay(balance)),
    [date, setDate] = useState(() => display(quickPeriod('today').end));
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const request = useRef<string | null>(null);
  async function save() {
    if (busy) return;
    const amountCents = parseCents(amount),
      day = isoDate(date);
    if (!amountCents || amountCents > balance)
      return setError('Informe um valor até o saldo da despesa.');
    if (!origin) return setError('Escolha de onde saiu o dinheiro.');
    if (!day || day < row.date || day > quickPeriod('today').end)
      return setError('Escolha uma data entre a despesa e hoje.');
    setBusy(true);
    try {
      if (
        !(await payExpense(farmId, season, row.id, {
          origin,
          requestId: (request.current ??= uuid.v4()),
          amountCents,
          date: day,
        }))
      )
        return expired();
      close(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Confira o pagamento.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <View style={{ gap: 8, paddingTop: 8 }}>
      <Text style={s.label}>Valor pago (R$)</Text>
      <AmountInput
        label="Valor pago (R$)"
        disabled={busy}
        money
        value={amount}
        onChange={(v) => {
          setAmount(v);
          setError('');
        }}
      />
      <OriginPicker
        payers={payers}
        busy={busy}
        value={origin}
        change={(v) => {
          setOrigin(v);
          setError('');
        }}
      />
      <Text style={s.label}>Data do pagamento</Text>
      <TextInput
        style={s.input}
        keyboardType="number-pad"
        editable={!busy}
        accessibilityLabel="Data do pagamento"
        value={date}
        onChangeText={(v) => {
          setDate(dateText(v));
          setError('');
        }}
      />
      {!!error && (
        <Text style={s.error} accessibilityRole="alert">
          {error}
        </Text>
      )}
      <Pressable
        style={s.action}
        accessibilityRole="button"
        disabled={busy}
        onPress={save}
      >
        <Text style={s.actionLabel}>
          {busy ? 'Salvando…' : 'Salvar pagamento'}
        </Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        style={s.back}
        onPress={() => close(false)}
      >
        <Text style={s.backLabel}>Cancelar</Text>
      </Pressable>
    </View>
  );
}
