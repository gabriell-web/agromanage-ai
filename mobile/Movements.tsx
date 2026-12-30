import {
  Payables,
  PaymentForm,
  OriginPicker,
  InitialPayment,
  ExpenseStatus,
  type Choice,
} from './ExpensePayments';
import { uuid } from 'expo';
import { useEffect, useRef, useState } from 'react';
import {
  AppState,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import {
  addMovement,
  correctMovement,
  deleteMovement,
  PaymentCheck,
  listMovements,
  type PaidBy,
  type Payer,
  type Farm,
  type Movement,
  type MovementInput,
} from './auth-api';
import {
  isoDate,
  parseCents,
  mergeMovement,
  withoutMovement,
  totals,
  dateText,
  quickPeriod,
  inPeriod,
  type Period,
} from './money';
import { HarvestPanel } from './HarvestPanel';
import { PaidByPanel } from './PaidByPanel';
import { MonthlyChart } from './MonthlyChart';
import { Summary, ExpenseBreakdown } from './FinancialSummary';
import { SplitPanel } from './SplitPanel';
import { PeriodFilter } from './PeriodFilter';
import { CatalogField } from './CatalogField';
import { s } from './farm-styles';
import { AmountInput } from './AmountInput';
import { cashDisplay } from './money';

const brl = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});
const money = (value: number) => brl.format(value / 100);
const types = { receita: 'Receita', despesa: 'Despesa' };
type Kind = MovementInput['type'];

function today() {
  const d = new Date();
  return [d.getDate(), d.getMonth() + 1, d.getFullYear()]
    .map((n) => String(n).padStart(2, '0'))
    .join('/');
}

export function Movements({
  season,
  picker,
  farm,
  back,
  people,
  settings,
  expired,
}: {
  season: import('./auth-api').Season;
  picker: import('react').ReactNode;
  farm: Farm;
  back: () => void;
  people: () => void;
  settings: () => void;
  expired: () => void;
}) {
  const [rows, setRows] = useState<Movement[] | null>(null);
  const [period, setPeriod] = useState<Period>(() => quickPeriod('all'));
  const [outside, setOutside] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [paying, setPaying] = useState<Movement | null>(null);
  const [editing, setEditing] = useState<Movement | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [kind, setKind] = useState<Kind | null>(null);
  const [paidBy, setPaidBy] = useState<PaidBy>();
  const [payers, setPayers] = useState<Payer[]>([]);
  const [origin, setOrigin] = useState('');
  const [payments, enablePayments] = useState(false);
  const [choice, choose] = useState<Choice>(''),
    [partial, setPartial] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(today);
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [checked, setChecked] = useState<number>();
  const [retry, setRetry] = useState(0);
  const [focus, setFocus] = useState('');
  const canCreate =
    !farm.archivedAt &&
    (farm.role === 'owner' ||
      (farm.role === 'contributor' && farm.canCreate === true));
  useEffect(() => {
    if (kind || busy) return;
    let active = true,
      loading = false;
    async function load() {
      if (!active || loading) return;
      loading = true;
      try {
        const items = await listMovements(farm.id, season.number);
        if (!active) return;
        if (!items) expired();
        else {
          enablePayments(items.enabled);
          setPayers(items.payers ?? []);
          setPaidBy(items.paidBy);
          setRows(items.rows);
          setError('');
        }
      } catch {
        if (active) {
          setRows(null);
          setError('Não foi possível carregar os lançamentos.');
        }
      } finally {
        loading = false;
      }
    }
    void load();
    const interval = setInterval(() => {
      if (AppState.currentState === 'active') void load();
    }, 30000);
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') void load();
    });
    return () => {
      active = false;
      clearInterval(interval);
      listener.remove();
    };
  }, [farm.id, expired, retry, kind, busy]);

  // A mesma tentativa pode ser reenviada até o usuário sair do formulário.
  const requestId = useRef<string | null>(null);
  function open(type: Kind | null, row: Movement | null = null) {
    requestId.current = null;
    setConfirming(false);
    setEditing(row);
    choose('');
    setOrigin('');
    setPartial('');
    setChecked(undefined);
    setError('');
    setFocus('');
    setAmount(row ? cashDisplay(row.amountCents) : '');
    setCategory(row?.category ?? (type === 'receita' ? 'Outra receita' : ''));
    setDate(row ? row.date.split('-').reverse().join('/') : today());
    setDescription(row?.description ?? '');
    setKind(type);
  }

  async function remove() {
    if (!editing || !confirming || busy) return;
    setBusy(true);
    setError('');
    try {
      const id = await deleteMovement(farm.id, season.number, editing, checked);
      if (!id) return expired();
      setPaidBy(undefined);
      setRows((current) => withoutMovement(current ?? [], id));
      setExpandedId(null);
      setOutside(false);
      open(null);
    } catch (e) {
      if (e instanceof PaymentCheck) {
        setChecked(e.received);
        return;
      }
      setError(
        e instanceof Error
          ? e.message
          : 'Reabra a roça para conferir a exclusão.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!kind || busy) return;
    if (!canCreate)
      return setError('Seu acesso mudou. Você só pode consultar esta roça.');
    const amountCents = parseCents(amount);
    const day = isoDate(date);
    if (!amountCents)
      return setError('Informe um valor maior que zero, como 120,50.');
    if (!day)
      return setError('Informe uma data válida no formato dia/mês/ano.');
    let initialPaidCents: number | undefined;
    if (payments && kind === 'despesa' && !editing) {
      if (!choice) return setError('Indique quanto pagou.');
      const cents =
        choice === 'Tudo'
          ? amountCents
          : choice === 'Depois'
            ? 0
            : parseCents(partial);
      if (cents === null || (choice === 'Parte' && cents >= amountCents))
        return setError('Informe um pagamento parcial menor que a despesa.');
      if (cents > 0 && day > quickPeriod('today').end)
        return setError('Confira a data do pagamento.');
      if (cents && !origin) return setError('Escolha de onde saiu o dinheiro.');
      initialPaidCents = cents;
    }
    if (editing?.expense) {
      const paid = editing.expense.paidCents;
      if (
        kind !== 'despesa' ||
        amountCents < paid ||
        (paid > 0 && day !== editing.date)
      )
        return setError(
          'Preserve o tipo da despesa, a data de pagamento e o total já pago.',
        );
    }
    if (!category.trim()) return setError('Escolha ou digite uma categoria.');
    setBusy(true);
    setError('');
    try {
      const input: MovementInput = {
        type: kind,
        amountCents,
        date: day,
        category,
        description,
      };
      const saved = editing
        ? await correctMovement(farm.id, season.number, editing, input)
        : await addMovement(
            farm.id,
            season.number,
            input,
            (requestId.current ??= uuid.v4()),
            initialPaidCents,
            initialPaidCents ? origin : undefined,
          );
      if (!saved) {
        expired();
        return;
      }
      setPaidBy(undefined);
      setRows((current) => mergeMovement(current ?? [], saved));
      setOutside(!inPeriod(saved.date, period));
      setExpandedId(null);
      open(null);
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'Confira a lista antes de tentar de novo.',
      );
    } finally {
      setBusy(false);
    }
  }

  function input(
    label: string,
    value: string,
    change: (v: string) => void,
    max: number,
    example: string,
    keyboard: 'number-pad' | 'default' = 'default',
  ) {
    return (
      <View style={s.group}>
        <Text style={s.label}>{label}</Text>
        <TextInput
          accessibilityLabel={label}
          value={value}
          onChangeText={(v) => {
            change(v);
            setError('');
          }}
          style={[s.input, focus === label && s.focus]}
          editable={!busy}
          maxLength={max}
          keyboardType={keyboard}
          placeholder={example}
          placeholderTextColor="#738279"
          onFocus={() => setFocus(label)}
          onBlur={() => setFocus('')}
        />
      </View>
    );
  }
  const filtered = (rows ?? []).filter((row) => inPeriod(row.date, period));
  const { result } = totals(filtered);
  const alert = error ? (
    <Text accessibilityRole="alert" style={s.error}>
      {error}
    </Text>
  ) : null;
  function paymentButton(row: Movement) {
    if (
      !payments ||
      !canCreate ||
      row.type !== 'despesa' ||
      !row.expense ||
      row.expense.paidCents >= row.amountCents
    )
      return null;
    const changed =
      editing &&
      (amount !== cashDisplay(row.amountCents) ||
        date !== row.date.split('-').reverse().join('/') ||
        category !== row.category ||
        description !== (row.description ?? ''));
    if (changed)
      return (
        <Text style={s.note}>
          Salve ou cancele a correção antes de registrar um pagamento.
        </Text>
      );
    return (
      <Pressable
        accessibilityRole="button"
        style={s.back}
        disabled={busy}
        onPress={() => setPaying(row)}
      >
        <Feather name="plus-circle" size={17} color="#096342" />
        <Text style={s.backLabel}>Pagar dívida</Text>
      </Pressable>
    );
  }

  if (paying && canCreate && payments && paying.expense)
    return (
      <>
        <Text accessibilityRole="header" style={s.title}>
          Pagar dívida
        </Text>
        <Text style={s.label}>
          {paying.category}
          {paying.description ? ' · ' + paying.description : ''}
        </Text>
        <Text style={s.note}>
          Faltam {money(paying.amountCents - paying.expense.paidCents)}
        </Text>
        <PaymentForm
          payers={payers}
          row={paying}
          farmId={farm.id}
          season={season.number}
          expired={expired}
          close={(saved) => {
            setPaying(null);
            if (saved) {
              open(null);
              setRows(null);
              setRetry((n) => n + 1);
            }
          }}
        />
      </>
    );

  if (editing && confirming)
    return (
      <>
        <Text accessibilityRole="header" style={s.title}>
          {editing.id.startsWith('sale_')
            ? 'Cancelar venda?'
            : 'Excluir lançamento?'}
        </Text>
        <Text style={s.label}>
          {types[editing.type]} de {money(editing.amountCents)}
        </Text>
        <Text style={s.note}>
          {editing.description || editing.category} ·{' '}
          {editing.date.split('-').reverse().join('/')}
        </Text>
        <Text style={[s.note, { marginVertical: 18 }]}>
          {editing.id.startsWith('sale_')
            ? 'A receita será retirada e a quantidade voltará ao estoque.'
            : 'O lançamento sairá da lista e do saldo de ' +
              farm.name +
              '.'}{' '}
          O histórico ficará guardado. Não é possível desfazer pelo aplicativo.
        </Text>
        {checked !== undefined && (
          <Text style={s.error}>
            {editing.type === 'despesa'
              ? 'Já foram pagos'
              : 'Já foram recebidos'}{' '}
            {money(checked)}. Confirme apenas se o dinheiro foi devolvido ou o
            registro estava errado. Os pagamentos ficam no histórico. O app não
            transfere dinheiro.
          </Text>
        )}
        {alert}
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          style={[s.action, { backgroundColor: '#a62924' }]}
          onPress={remove}
        >
          <Text style={s.actionLabel}>
            {busy
              ? 'Excluindo…'
              : checked !== undefined
                ? 'Conferi o pagamento, cancelar venda'
                : 'Confirmar exclusão'}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          style={[s.back, { alignSelf: 'center' }]}
          onPress={() => {
            setError('');
            if (editing.id.startsWith('sale_')) open(null);
            setConfirming(false);
          }}
        >
          <Text style={s.backLabel}>Cancelar</Text>
        </Pressable>
      </>
    );
  const backLabel = kind ? 'Voltar ao resumo' : 'Minhas roças';
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={backLabel}
        style={s.back}
        disabled={busy}
        onPress={() => (kind ? open(null) : back())}
      >
        <Feather name="arrow-left" size={18} color="#096342" />
        <Text style={s.backLabel}>{backLabel}</Text>
      </Pressable>
      <Text accessibilityRole="header" style={[s.title, { marginBottom: 4 }]}>
        {editing ? 'Corrigir lançamento' : kind ? 'Nova ' + kind : farm.name}
      </Text>
      <Text style={[s.note, { marginBottom: 18 }]}>
        {kind
          ? farm.name + ' · ' + season.name
          : season.crop + ' · ' + farm.municipality}
      </Text>
      {!kind && picker}
      {kind ? (
        <>
          {editing && !editing.expense && (
            <View style={t.chips}>
              {(['receita', 'despesa'] as const).map((type) => (
                <Pressable
                  key={type}
                  disabled={busy}
                  accessibilityRole="button"
                  accessibilityState={{ selected: type === kind }}
                  style={[t.chip, type === kind && t.active]}
                  onPress={() => {
                    if (type !== kind) {
                      setKind(type);
                      setCategory('');
                      setError('');
                    }
                  }}
                >
                  <Text
                    style={[s.backLabel, type === kind && { color: 'white' }]}
                  >
                    {types[type]}
                  </Text>
                </Pressable>
              ))}
            </View>
          )}
          <View style={s.group}>
            <Text style={s.label}>Valor (R$)</Text>
            <AmountInput
              label="Valor (R$)"
              money
              value={amount}
              disabled={busy}
              onChange={(v) => {
                setAmount(v);
                setError('');
              }}
            />
          </View>
          {input(
            'Data',
            date,
            (text) => setDate(dateText(text)),
            10,
            'DD/MM/AAAA',
            'number-pad',
          )}
          {payments && kind === 'despesa' && !editing && (
            <InitialPayment
              choice={choice}
              choose={(v) => {
                choose(v);
                setError('');
              }}
              partial={partial}
              change={(v) => {
                setPartial(v);
                setError('');
              }}
              busy={busy}
              total={parseCents(amount)}
            />
          )}
          {payments &&
            kind === 'despesa' &&
            !editing &&
            (choice === 'Tudo' || choice === 'Parte') && (
              <OriginPicker
                payers={payers}
                value={origin}
                busy={busy}
                change={(v) => {
                  setOrigin(v);
                  setError('');
                }}
              />
            )}
          {editing?.expense && (
            <Text style={s.note}>
              Já pago · {money(editing.expense.paidCents)}
            </Text>
          )}
          {editing && paymentButton(editing)}
          {kind === 'receita' && !editing && (
            <Text style={s.description}>
              Para baixar estoque, use Vendi. A receita já entra
              automaticamente.
            </Text>
          )}
          <View style={s.group}>
            <CatalogField
              kind={kind}
              label="Categoria"
              disabled={busy}
              value={category}
              history={(rows ?? [])
                .filter((r) => r.type === kind && !r.id.startsWith('sale_'))
                .map((r) => r.category)}
              onSelect={(v) => {
                setCategory(v);
                setError('');
              }}
            />
          </View>
          {input(
            'Descrição (opcional)',
            description,
            setDescription,
            100,
            kind === 'receita' ? 'Serviço prestado' : 'Compra de sementes',
          )}
          {alert}
          <Pressable
            accessibilityRole="button"
            style={s.action}
            disabled={busy || !canCreate}
            onPress={save}
          >
            <Text style={s.actionLabel}>
              {!canCreate
                ? 'Somente consulta'
                : busy
                  ? 'Salvando…'
                  : editing
                    ? 'Salvar correção'
                    : 'Salvar ' + kind}
            </Text>
          </Pressable>
          {editing && (
            <>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Excluir lançamento"
                disabled={busy}
                style={[s.back, { alignSelf: 'center', marginTop: 12 }]}
                onPress={() => {
                  setError('');
                  setConfirming(true);
                }}
              >
                <Feather name="trash-2" size={17} color="#a62924" />
                <Text style={[s.backLabel, { color: '#a62924' }]}>
                  Excluir lançamento
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                style={[s.back, { alignSelf: 'center' }]}
                onPress={() => open(null)}
              >
                <Text style={s.backLabel}>Cancelar</Text>
              </Pressable>
            </>
          )}
        </>
      ) : rows === null ? (
        <>
          {alert ?? <Text style={s.note}>Carregando lançamentos…</Text>}
          {!!error && (
            <Pressable
              accessibilityRole="button"
              style={s.action}
              onPress={() => {
                setError('');
                setRetry((n) => n + 1);
              }}
            >
              <Text style={s.actionLabel}>Tentar novamente</Text>
            </Pressable>
          )}
        </>
      ) : (
        <>
          {!!farm.archivedAt && (
            <Text style={[s.backLabel, { marginBottom: 12 }]}>
              Arquivada · Somente consulta
            </Text>
          )}
          {farm.role === 'owner' ? (
            <View
              style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                columnGap: 12,
              }}
            >
              {Number.isInteger(farm.version) && (
                <Pressable
                  accessibilityRole="button"
                  style={s.back}
                  onPress={settings}
                >
                  <Feather
                    name={farm.archivedAt ? 'rotate-ccw' : 'edit-2'}
                    size={17}
                    color="#096342"
                  />
                  <Text style={s.backLabel}>
                    {farm.archivedAt ? 'Reabrir roça' : 'Editar roça'}
                  </Text>
                </Pressable>
              )}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Pessoas e acessos"
                onPress={people}
                style={[s.back, { marginBottom: 10 }]}
              >
                <Feather name="users" size={18} color="#096342" />
                <Text style={s.backLabel}>Pessoas e acessos</Text>
              </Pressable>
            </View>
          ) : (
            <Text style={[s.note, { marginBottom: 14 }]}>
              {farm.role === 'contributor'
                ? canCreate
                  ? 'Colaborador · Pode registrar lançamentos e colheitas'
                  : 'Colaborador · Somente consulta'
                : 'Leitor · Somente consulta'}
            </Text>
          )}
          <PeriodFilter
            period={period}
            onChange={(next) => {
              setPeriod(next);
              setOutside(false);
            }}
          />
          {outside && (
            <Text
              accessibilityRole="alert"
              style={[s.note, { marginBottom: 12 }]}
            >
              Lançamento salvo fora do período selecionado. Limpe o filtro para
              vê-lo.
            </Text>
          )}
          <Summary rows={filtered} />
          <SplitPanel
            farm={farm}
            expired={expired}
            key={farm.id}
            result={result}
            money={money}
          />
          <HarvestPanel
            key={farm.id + season.number}
            season={season.number}
            id={farm.id}
            expired={expired}
            canCreate={canCreate}
            period={period}
            rows={rows ?? []}
            open={open}
            refresh={() => setRetry((n) => n + 1)}
          />
          {payments && (
            <Payables
              payers={payers}
              rows={rows}
              farmId={farm.id}
              season={season.number}
              expired={expired}
              canCreate={canCreate}
              refresh={() => setRetry((n) => n + 1)}
            />
          )}
          {payments && paidBy && <PaidByPanel data={paidBy} />}
          <MonthlyChart
            key={period.start + '|' + period.end}
            rows={filtered}
            history={rows}
            period={period}
          />
          <ExpenseBreakdown rows={filtered} />
          <View style={[t.line, { marginBottom: 12 }]}>
            <Text style={s.name}>Lançamentos</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Atualizar lançamentos"
              hitSlop={8}
              onPress={() => {
                setRows(null);
                setRetry((n) => n + 1);
              }}
            >
              <Text style={s.backLabel}>Atualizar</Text>
            </Pressable>
          </View>
          {filtered.length === 0 && (
            <Text style={s.note}>
              {rows.length
                ? 'Nenhum lançamento neste período.'
                : 'Nenhuma receita ou despesa registrada.'}
            </Text>
          )}
          {filtered.map((row) => (
            <View key={row.id} style={s.row}>
              <View style={t.line}>
                <View style={{ flex: 1, minWidth: 95 }}>
                  <Text style={s.label}>{row.description || row.category}</Text>
                  <Text style={s.description}>
                    {row.date.split('-').reverse().join('/')}
                    {row.description ? ' · ' + row.category : ''}
                  </Text>
                  {row.authorName && (
                    <Text style={s.description}>
                      Registrado por {row.authorName}
                    </Text>
                  )}
                </View>
                <Text
                  style={[
                    s.label,
                    { color: row.type === 'receita' ? '#096342' : '#963a22' },
                  ]}
                >
                  {row.type === 'receita' ? '+ ' : '− '}
                  {money(row.amountCents)}
                </Text>
              </View>
              {payments && row.type === 'despesa' && (
                <ExpenseStatus row={row} />
              )}
              {paymentButton(row)}
              {farm.role === 'owner' && Number.isInteger(row.version) && (
                <View style={t.line}>
                  {!farm.archivedAt && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={
                        (row.id.startsWith('sale_')
                          ? 'Cancelar venda '
                          : 'Corrigir ') + (row.description || row.category)
                      }
                      style={s.back}
                      onPress={() => {
                        open(row.type, row);
                        if (row.id.startsWith('sale_')) setConfirming(true);
                      }}
                    >
                      <Feather name="edit-2" size={15} color="#096342" />
                      <Text style={s.backLabel}>
                        {row.id.startsWith('sale_')
                          ? 'Cancelar venda'
                          : 'Corrigir'}
                      </Text>
                    </Pressable>
                  )}
                  {row.history.length > 0 && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ expanded: expandedId === row.id }}
                      style={s.back}
                      onPress={() =>
                        setExpandedId(expandedId === row.id ? null : row.id)
                      }
                    >
                      <Text style={s.backLabel}>
                        Histórico ({row.history.length})
                      </Text>
                    </Pressable>
                  )}
                </View>
              )}
              {expandedId === row.id &&
                row.history.map((old, index) => (
                  <View
                    key={(row.version ?? 0) - index}
                    style={{
                      padding: 12,
                      backgroundColor: '#f2f6f3',
                      borderRadius: 10,
                      gap: 4,
                    }}
                  >
                    {old.changedBy && (
                      <Text style={s.description}>
                        Correção por {old.changedBy}
                      </Text>
                    )}
                    <Text style={s.description}>
                      Antes da correção de{' '}
                      {new Date(old.changedAt).toLocaleString('pt-BR', {
                        dateStyle: 'short',
                        timeStyle: 'short',
                      })}
                    </Text>
                    <Text style={s.label}>
                      {types[old.type]} · {money(old.amountCents)}
                    </Text>
                    <Text style={s.description}>
                      {old.date.split('-').reverse().join('/')} · {old.category}
                    </Text>
                    {!!old.description && (
                      <Text style={s.note}>{old.description}</Text>
                    )}
                  </View>
                ))}
            </View>
          ))}
        </>
      )}
    </>
  );
}
const t = StyleSheet.create({
  line: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  actions: { flexDirection: 'row', gap: 12, marginTop: 12, marginBottom: 25 },
  add: {
    flex: 1,
    backgroundColor: '#e5f4eb',
    minHeight: 50,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  out: { backgroundColor: '#fcf0e9' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 18 },
  chip: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: '#eff5f0',
    justifyContent: 'center',
  },
  active: { backgroundColor: '#096342' },
});
