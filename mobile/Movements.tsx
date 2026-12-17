import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import {
  addMovement,
  listMovements,
  type Farm,
  type Movement,
  type MovementInput,
} from './auth-api';
import { isoDate, parseCents, totals } from './money';
import { s } from './farm-styles';

const categories = {
  receita: ['Venda'],
  despesa: [
    'Insumos',
    'Sementes',
    'Fertilizantes',
    'Mão de obra',
    'Maquinário',
    'Transporte',
    'Irrigação',
    'Energia elétrica',
    'Água',
  ],
};
const brl = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});
const money = (value: number) => brl.format(value / 100);
const types = { receita: 'Receita', despesa: 'Despesa' };
type Kind = MovementInput['type'];

function dateText(value: string) {
  const d = value.replace(/\D/g, '').slice(0, 8);
  return [d.slice(0, 2), d.slice(2, 4), d.slice(4)].filter(Boolean).join('/');
}
function today() {
  const d = new Date();
  return [d.getDate(), d.getMonth() + 1, d.getFullYear()]
    .map((n) => String(n).padStart(2, '0'))
    .join('/');
}

export function Movements({
  farm,
  back,
  expired,
}: {
  farm: Farm;
  back: () => void;
  expired: () => void;
}) {
  const [rows, setRows] = useState<Movement[] | null>(null);
  const [kind, setKind] = useState<Kind | null>(null);
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(today);
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(0);
  const [focus, setFocus] = useState('');
  useEffect(() => {
    let active = true;
    listMovements(farm.id)
      .then((items) => {
        if (!active) return;
        if (!items) expired();
        else setRows(items);
      })
      .catch(() => {
        if (active) setError('Não foi possível carregar os lançamentos.');
      });
    return () => {
      active = false;
    };
  }, [farm.id, expired, retry]);

  function open(type: Kind | null) {
    setError('');
    setFocus('');
    setAmount('');
    setCategory(type === 'receita' ? 'Venda' : '');
    setDate(today());
    setDescription('');
    setKind(type);
  }

  async function save() {
    if (!kind || busy) return;
    const amountCents = parseCents(amount);
    const day = isoDate(date);
    if (!amountCents)
      return setError('Informe um valor maior que zero, como 120,50.');
    if (!day)
      return setError('Informe uma data válida no formato dia/mês/ano.');
    if (!category.trim()) return setError('Escolha ou digite uma categoria.');
    setBusy(true);
    setError('');
    try {
      const saved = await addMovement(farm.id, {
        type: kind,
        amountCents,
        date: day,
        category,
        description,
      });
      if (!saved) {
        expired();
        return;
      }
      setRows((current) =>
        [saved, ...(current ?? [])].sort((a, b) =>
          b.date.localeCompare(a.date),
        ),
      );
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
    keyboard: 'decimal-pad' | 'number-pad' | 'default' = 'default',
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
  const { income, expenses, result } = totals(rows ?? []);
  const suggestions = kind
    ? [
        ...new Set([
          ...categories[kind],
          ...(rows ?? []).filter((r) => r.type === kind).map((r) => r.category),
        ]),
      ]
    : [];
  const alert = error ? (
    <Text accessibilityRole="alert" style={s.error}>
      {error}
    </Text>
  ) : null;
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
        {kind ? 'Nova ' + kind : farm.name}
      </Text>
      <Text style={[s.note, { marginBottom: 18 }]}>
        {kind ? farm.name : farm.crop + ' · ' + farm.municipality}
      </Text>
      {kind ? (
        <>
          {input('Valor (R$)', amount, setAmount, 20, '0,00', 'decimal-pad')}
          {input(
            'Data',
            date,
            (text) => setDate(dateText(text)),
            10,
            'DD/MM/AAAA',
            'number-pad',
          )}
          {input(
            'Categoria',
            category,
            setCategory,
            50,
            'Escolha abaixo ou digite outra',
          )}
          <View style={t.chips}>
            {suggestions.map((item) => (
              <Pressable
                key={item}
                disabled={busy}
                accessibilityRole="button"
                accessibilityState={{ selected: item === category }}
                style={[t.chip, category === item && t.active]}
                onPress={() => {
                  setCategory(item);
                  setError('');
                }}
              >
                <Text
                  style={[s.backLabel, category === item && { color: 'white' }]}
                >
                  {item}
                </Text>
              </Pressable>
            ))}
          </View>
          {input(
            'Descrição (opcional)',
            description,
            setDescription,
            100,
            kind === 'receita' ? 'Venda da produção' : 'Compra de sementes',
          )}
          {alert}
          <Pressable
            accessibilityRole="button"
            style={s.action}
            disabled={busy}
            onPress={save}
          >
            <Text style={s.actionLabel}>
              {busy ? 'Salvando…' : 'Salvar ' + kind}
            </Text>
          </Pressable>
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
          <View style={t.summary}>
            <Text style={t.caption}>Resultado · Todo o período</Text>
            <Text style={t.result}>{money(result)}</Text>
            {(
              [
                ['Receitas', income],
                ['Despesas', expenses],
              ] as const
            ).map(([label, value]) => (
              <View key={label} style={t.line}>
                <Text style={t.caption}>{label}</Text>
                <Text style={s.actionLabel}>{money(value)}</Text>
              </View>
            ))}
          </View>
          <View style={t.actions}>
            {(['receita', 'despesa'] as const).map((type) => (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={'Nova ' + type}
                key={type}
                style={[t.add, type === 'despesa' && t.out]}
                onPress={() => open(type)}
              >
                <Feather
                  name={
                    type === 'receita' ? 'arrow-down-left' : 'arrow-up-right'
                  }
                  size={18}
                  color={type === 'receita' ? '#096342' : '#963a22'}
                />
                <Text
                  style={[
                    s.backLabel,
                    type === 'despesa' && { color: '#963a22' },
                  ]}
                >
                  {types[type]}
                </Text>
              </Pressable>
            ))}
          </View>
          <Text style={[s.name, { marginBottom: 12 }]}>Lançamentos</Text>
          {rows.length === 0 && (
            <Text style={s.note}>Nenhuma receita ou despesa registrada.</Text>
          )}
          {rows.map((row) => (
            <View key={row.id} style={[s.row, t.line]}>
              <View style={{ flex: 1, minWidth: 95 }}>
                <Text style={s.label}>{row.description || row.category}</Text>
                <Text style={s.description}>
                  {row.date.split('-').reverse().join('/')}
                  {row.description ? ' · ' + row.category : ''}
                </Text>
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
          ))}
        </>
      )}
    </>
  );
}
const t = StyleSheet.create({
  summary: {
    backgroundColor: '#163f32',
    padding: 20,
    borderRadius: 16,
    gap: 7,
  },
  result: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 29,
    color: 'white',
    letterSpacing: -0.7,
    marginBottom: 12,
  },
  caption: { ...s.note, color: '#dfede6' },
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
