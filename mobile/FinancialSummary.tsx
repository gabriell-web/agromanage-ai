import { useState } from 'react';
import { Text, View, Pressable } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { s } from './farm-styles';
import { marginPerHundred, byExpense, type Entry, totals } from './money';

const currency = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});
export const money = (v: number) => currency.format(v / 100);
const line = {
  flexDirection: 'row',
  flexWrap: 'wrap',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 6,
} as const;
function Margin({ income, expenses }: { income: number; expenses: number }) {
  const margin = marginPerHundred(income, expenses);
  if (!margin)
    return expenses ? (
      <Text style={[s.description, { color: '#d6eadf' }]}>
        Margem indisponível sem receita
      </Text>
    ) : null;
  const { cents, sign } = margin;
  const small = sign !== 0 && cents === 0;
  const amount = small ? '< ' + money(1) : money(cents);
  const percent = small
    ? sign < 0
      ? '>−0,01'
      : '<0,01'
    : (cents / 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
  const color = sign < 0 ? '#ffbf98' : sign > 0 ? '#96f2bf' : '#fff';
  return (
    <View
      style={{
        marginTop: 5,
        paddingTop: 11,
        borderTopWidth: 1,
        borderTopColor: '#406356',
        gap: 5,
      }}
    >
      <View style={line}>
        <Text style={[s.label, { color: 'white' }]}>Margem</Text>
        <Text style={[s.name, { color }]}>
          {sign < 0 && !small ? '−' : ''}
          {percent}%
        </Text>
      </View>
      <Text style={[s.description, { color: '#e1f2e9' }]}>
        {sign === 0 ? (
          'Receitas e despesas iguais'
        ) : (
          <>
            {sign > 0 ? 'Sobra' : 'Falta'}{' '}
            <Text style={[s.label, { color }]}>{amount}</Text> por R$ 100 de
            receita
          </>
        )}
      </Text>
    </View>
  );
}

export function Summary({ rows }: { rows: Entry[] }) {
  const { income, expenses, result } = totals(rows);
  return (
    <View
      style={{
        backgroundColor: '#163f32',
        borderRadius: 16,
        padding: 18,
        gap: 8,
        marginBottom: 14,
      }}
    >
      <Text style={[s.note, { color: '#d6eadf' }]}>
        Resultado antes da partilha
      </Text>
      <Text
        style={[
          s.actionLabel,
          {
            fontSize: rows.length ? 28 : 17,
            marginBottom: 5,
            color: result < 0 ? '#ffceb5' : 'white',
          },
        ]}
      >
        {rows.length ? money(result) : 'Sem lançamentos no período'}
      </Text>
      {(
        [
          ['Receitas', income],
          ['Despesas', expenses],
        ] as const
      ).map(([label, value]) => (
        <View key={label} style={{ gap: 5 }}>
          <View style={line}>
            <Text style={[s.note, { color: 'white' }]}>{label}</Text>
            <Text style={s.actionLabel}>{money(value)}</Text>
          </View>
          <View
            style={{
              height: 7,
              borderRadius: 4,
              flexDirection: 'row',
              overflow: 'hidden',
              backgroundColor: '#345849',
            }}
          >
            <View
              style={{
                width: ((100 * value) / Math.max(1, income, expenses) +
                  '%') as `${number}%`,
                height: 7,
                backgroundColor: label === 'Receitas' ? '#76e6ac' : '#ffac78',
              }}
            />
            {value < Math.max(income, expenses) && income > 0 && (
              <View
                style={{
                  flex: 1,
                  backgroundColor: result > 0 ? '#76e6ac' : '#ffac78',
                  borderLeftWidth: value ? 2 : 0,
                  borderLeftColor: '#163f32',
                  opacity: 0.2,
                }}
              />
            )}
          </View>
        </View>
      ))}
      <Margin income={income} expenses={expenses} />
    </View>
  );
}

export function ExpenseBreakdown({ rows }: { rows: Entry[] }) {
  const [open, setOpen] = useState('');
  const groups = byExpense(rows);
  const [all, setAll] = useState(false);
  if (!groups.length)
    return rows.length ? (
      <Text style={[s.note, { marginBottom: 16 }]}>
        Nenhuma despesa no período.
      </Text>
    ) : null;
  return (
    <View style={{ marginVertical: 16, gap: 6 }}>
      <Text accessibilityRole="header" style={s.name}>
        Onde gastei mais?
      </Text>
      <Text style={s.description}>Despesas do período</Text>
      {(all ? groups : groups.slice(0, 3)).map(
        ({ category, amount, percent, items }) => {
          const expanded = open === category;
          return (
            <View key={category}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded }}
                onPress={() => setOpen(expanded ? '' : category)}
                style={{ paddingVertical: 11, gap: 9 }}
              >
                <View style={line}>
                  <Text style={[s.label, { flexShrink: 1 }]}>{category}</Text>
                  <View style={{ ...line, gap: 5 }}>
                    <Text style={s.label}>{money(amount)}</Text>
                    <Text
                      style={[
                        s.description,
                        { color: '#963c19', fontFamily: 'Inter_600SemiBold' },
                      ]}
                    >
                      {percent < 1 ? '<1' : Math.round(percent)}%
                    </Text>
                    <Feather
                      name={expanded ? 'chevron-up' : 'chevron-down'}
                      size={16}
                      color="#096342"
                    />
                  </View>
                </View>
                <View style={{ backgroundColor: '#eaf0ec', borderRadius: 5 }}>
                  <View
                    style={{
                      width: (percent + '%') as `${number}%`,
                      height: 7,
                      borderRadius: 5,
                      backgroundColor: '#bb5628',
                    }}
                  />
                </View>
              </Pressable>
              {expanded &&
                items
                  .sort((a, b) => b.date.localeCompare(a.date))
                  .map((m) => (
                    <View
                      key={m.id}
                      style={{
                        ...line,
                        padding: 10,
                        backgroundColor: '#f5f9f6',
                      }}
                    >
                      <View style={{ flexShrink: 1 }}>
                        <Text style={s.note}>
                          {m.date.split('-').reverse().join('/')}
                        </Text>
                        {!!(m.farmName || m.description) && (
                          <Text style={s.label}>
                            {m.farmName || m.description}
                          </Text>
                        )}
                      </View>
                      <Text style={s.label}>{money(m.amountCents)}</Text>
                    </View>
                  ))}
            </View>
          );
        },
      )}
      {groups.length > 3 && (
        <Pressable
          accessibilityRole="button"
          style={s.back}
          onPress={() => setAll(!all)}
        >
          <Text style={s.backLabel}>
            {all
              ? 'Mostrar menos'
              : 'Ver todas as categorias (' + groups.length + ')'}
          </Text>
        </Pressable>
      )}
    </View>
  );
}
