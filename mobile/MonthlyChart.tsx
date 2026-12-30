import { useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import {
  compareMonth,
  changeAmount,
  type Period,
  monthlyPage,
  type Entry,
} from './money';
import { money } from './FinancialSummary';
import { s } from './farm-styles';

const names = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];
const green = '#107450',
  clay = '#bb5628';
type ComparisonData = NonNullable<ReturnType<typeof compareMonth>>;
const compact = { ...s.label, fontSize: 13 };
const rust = '#9a401b';
function Delta({
  value,
  expense = false,
  percent,
}: {
  value: number;
  expense?: boolean;
  percent?: number | null;
}) {
  const good = expense ? value < 0 : value > 0;
  const color = !value ? '#50645b' : good ? green : rust;
  const label = !value
    ? 'Igual'
    : percent == null
      ? money(Math.abs(value))
      : (percent < 0.1
          ? '<0,1'
          : percent.toLocaleString('pt-BR', { maximumFractionDigits: 1 })) +
        '%';
  return (
    <View
      style={{
        backgroundColor: !value ? '#eef1ef' : good ? '#e3f5eb' : '#fcece3',
        paddingVertical: 4,
        paddingHorizontal: 5,
        borderRadius: 7,
      }}
    >
      <Text
        accessibilityLabel={
          (value > 0 ? 'Aumento de ' : value < 0 ? 'Queda de ' : '') + label
        }
        style={[compact, { color, fontSize: 12 }]}
      >
        {value > 0 ? '↑ ' : value < 0 ? '↓ ' : ''}
        {label}
      </Text>
    </View>
  );
}
function rangeLabel({ start, end }: Period) {
  const day = (v: string) => v.slice(8) + '/' + v.slice(5, 7);
  return (
    (start === end ? '' : start.slice(8) + '–') +
    day(end) +
    '/' +
    end.slice(2, 4)
  );
}
function Comparison({ data }: { data: ReturnType<typeof compareMonth> }) {
  const [open, setOpen] = useState(false);
  if (!data || !data.now.count || !data.before.count)
    return (
      <Text style={s.description}>
        {data?.now.count
          ? 'Sem registros no período anterior'
          : 'Sem período equivalente'}
      </Text>
    );
  const { now, before, changes } = data;
  const peak = changes[0]?.delta ? Math.abs(changes[0].delta) : 1;
  return (
    <View
      style={{
        borderTopColor: '#dae5de',
        borderTopWidth: 1,
        paddingTop: 10,
        gap: 8,
      }}
    >
      <View style={[t.line, { flexWrap: 'wrap', gap: 5 }]}>
        <Text style={compact}>Variação</Text>
        <Text style={[s.description, { fontSize: 12 }]}>
          {rangeLabel(now)} vs. {rangeLabel(before)}
        </Text>
      </View>
      <View style={[t.line, { flexWrap: 'wrap', gap: 4 }]}>
        {(['income', 'expenses', 'result'] as const).map((key, i) => {
          const { delta, percent } = changeAmount(now[key], before[key]);
          return (
            <View key={key} style={{ alignItems: 'flex-start', gap: 4 }}>
              <Text style={[s.description, { fontSize: 13 }]}>
                {['Receitas', 'Despesas', 'Resultado'][i]}
              </Text>
              <Delta
                value={delta}
                expense={i === 1}
                percent={i === 2 ? null : percent}
              />
            </View>
          );
        })}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        style={[t.line, { minHeight: 44 }]}
        onPress={() => setOpen(!open)}
      >
        <Text style={s.backLabel}>
          {open ? 'Ocultar detalhes' : 'Detalhar variação'}
        </Text>
        <Feather
          name={open ? 'chevron-up' : 'chevron-down'}
          color={green}
          size={18}
        />
      </Pressable>
      {open && (
        <View style={{ gap: 10, paddingBottom: 10 }}>
          {(['income', 'expenses', 'result'] as const).map((key, i) => (
            <View key={key} style={{ gap: 2 }}>
              <View style={[t.line, { flexWrap: 'wrap', gap: 4 }]}>
                <Text style={s.label}>
                  {['Receitas', 'Despesas', 'Resultado'][i]}
                </Text>
                <Delta value={now[key] - before[key]} expense={i === 1} />
              </View>
              <Text style={s.description}>
                {money(before[key])} → {money(now[key])}
              </Text>
            </View>
          ))}
          {!!changes.length && (
            <Text style={[s.label, { marginTop: 6 }]}>
              Gastos por categoria
            </Text>
          )}
          {changes.map((item) => {
            const up = item.delta > 0;
            return (
              <View key={item.category} style={{ gap: 4 }}>
                <View style={[t.line, { flexWrap: 'wrap', gap: 4 }]}>
                  <Text style={[s.label, { flexShrink: 1 }]}>
                    {item.category}
                  </Text>
                  <Delta value={item.delta} expense />
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  {[false, true].map((right) => (
                    <View
                      key={String(right)}
                      style={{
                        flex: 1,
                        backgroundColor: '#e9efeb',
                        height: 7,
                        alignItems: right ? 'flex-start' : 'flex-end',
                        borderRightWidth: right ? 0 : 1,
                        borderColor: '#75887e',
                      }}
                    >
                      {right === up && (
                        <View
                          style={{
                            height: 7,
                            borderRadius: 3,
                            backgroundColor: up ? clay : green,
                            width: ((Math.abs(item.delta) * 100) / peak +
                              '%') as `${number}%`,
                          }}
                        />
                      )}
                    </View>
                  ))}
                </View>
                <Text style={s.description}>
                  {money(item.before)} → {money(item.now)}
                </Text>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}
export function MonthlyChart({
  rows,
  history,
  period,
}: {
  rows: Entry[];
  history: Entry[];
  period: Period;
}) {
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState('');
  const { months, page, pages } = monthlyPage(rows, offset);
  if (!months.length) return null;
  const max = Math.max(1, ...months.flatMap((m) => [m.income, m.expenses]));
  const title = (m: (typeof months)[number]) =>
    names[m.month] + ' de ' + m.year;
  const current =
    months.find((m) => title(m) === selected) ?? months[months.length - 1];
  const income = money(current.income),
    expenses = money(current.expenses);
  function arrow(previous: boolean) {
    const disabled = previous ? page + 1 >= pages : page === 0;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={previous ? 'Meses anteriores' : 'Meses seguintes'}
        disabled={disabled}
        onPress={() => {
          setSelected('');
          setOffset(page + (previous ? 1 : -1));
        }}
        style={t.arrow}
      >
        <Feather
          name={previous ? 'chevron-left' : 'chevron-right'}
          size={20}
          color={disabled ? '#b8c6bf' : green}
        />
      </Pressable>
    );
  }
  return (
    <View style={{ gap: 10, marginVertical: 12 }}>
      <View style={t.line}>
        <Text accessibilityRole="header" style={[s.name, { flexShrink: 1 }]}>
          Evolução mensal
        </Text>
        {pages > 1 && (
          <View style={t.line}>
            {arrow(true)}
            {arrow(false)}
          </View>
        )}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16 }}>
        {['Receitas', 'Despesas'].map((label, i) => (
          <View
            key={label}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
          >
            <View
              style={{
                width: 10,
                height: 10,
                backgroundColor: i ? clay : green,
                borderRadius: 2,
              }}
            />
            <Text style={s.description}>{label}</Text>
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: 4 }}>
        {months.map((m) => {
          const active = m === current;
          return (
            <Pressable
              key={title(m)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={
                title(m) +
                (m.count
                  ? ', receitas ' +
                    money(m.income) +
                    ', despesas ' +
                    money(m.expenses)
                  : ', sem lançamentos')
              }
              onPress={() => setSelected(title(m))}
              style={[
                t.column,
                active && {
                  backgroundColor: '#e8f5ed',
                  borderBottomWidth: 3,
                  borderBottomColor: green,
                },
              ]}
            >
              <View style={t.bars}>
                {m.count ? (
                  [m.income, m.expenses].map((v, i) => (
                    <View
                      key={i}
                      style={{
                        width: 17,
                        borderTopLeftRadius: 4,
                        borderTopRightRadius: 4,
                        backgroundColor: i ? clay : green,
                        height: v ? Math.max(1, (96 * v) / max) : 0,
                      }}
                    />
                  ))
                ) : (
                  <Text style={s.note}>—</Text>
                )}
              </View>
              <Text style={[s.label, active && { color: green }]}>
                {names[m.month].slice(0, 3)}
              </Text>
              <Text style={s.description}>{m.year}</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={t.details} accessibilityLiveRegion="polite">
        <Text style={s.label}>{title(current)}</Text>
        {current.count ? (
          <>
            {(['Receitas', 'Despesas'] as const).map((label, i) => (
              <View key={label} style={[t.line, { flexWrap: 'wrap', gap: 4 }]}>
                <View
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}
                >
                  <View
                    style={{
                      width: 10,
                      height: 10,
                      backgroundColor: i ? clay : green,
                      borderRadius: 2,
                    }}
                  />
                  <Text style={s.note}>{label}</Text>
                </View>
                <Text style={s.label}>{i ? expenses : income}</Text>
              </View>
            ))}
            <View style={[t.line, { flexWrap: 'wrap' }]}>
              <Text style={s.label}>Resultado</Text>
              <Text
                style={[s.name, { color: current.result < 0 ? rust : green }]}
              >
                {money(current.result)}
              </Text>
            </View>
            <Comparison
              key={title(current)}
              data={compareMonth(history, current, period)}
            />
          </>
        ) : (
          <Text style={s.note}>Sem lançamentos</Text>
        )}
      </View>
    </View>
  );
}
const t = StyleSheet.create({
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  arrow: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  column: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: 10,
  },
  bars: {
    height: 104,
    width: '90%',
    flexDirection: 'row',
    gap: 4,
    alignItems: 'flex-end',
    justifyContent: 'center',
    borderBottomWidth: 1,
    borderColor: '#b8c9be',
    marginBottom: 6,
  },
  details: {
    padding: 14,
    borderColor: '#dae5de',
    borderWidth: 1,
    borderRadius: 14,
    gap: 8,
  },
});
