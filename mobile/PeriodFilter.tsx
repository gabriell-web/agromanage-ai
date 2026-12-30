import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { customPeriod, dateText, quickPeriod, type Period } from './money';
import { s } from './farm-styles';

const options = [
  ['today', 'Hoje'],
  ['week', 'Esta semana'],
  ['month', 'Este mês'],
] as const;
const display = (iso: string) => iso.split('-').reverse().join('/');

function label({ start, end }: Period) {
  if (!start && !end) return 'Todo o período';
  if (!start) return 'Até ' + display(end);
  if (!end) return 'Desde ' + display(start);
  if (start === end) return display(start);
  return display(start) + ' a ' + display(end);
}

export function PeriodFilter({
  period,
  onChange,
}: {
  period: Period;
  onChange: (period: Period) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [error, setError] = useState('');
  const [focus, setFocus] = useState('');
  function toggle() {
    setFrom(display(period.start));
    setTo(display(period.end));
    setError('');
    setFocus('');
    setExpanded(!expanded);
  }
  function apply(next: Period | string) {
    if (typeof next === 'string') {
      setError(next);
      return;
    }
    onChange(next);
    setExpanded(false);
  }
  function input(title: string, text: string, update: (v: string) => void) {
    return (
      <View style={p.date}>
        <Text style={s.label}>{title}</Text>
        <TextInput
          accessibilityLabel={title}
          placeholder="DD/MM/AAAA"
          placeholderTextColor="#687c73"
          keyboardType="number-pad"
          value={text}
          maxLength={10}
          style={[s.input, p.input, focus === title && s.focus]}
          onFocus={() => setFocus(title)}
          onBlur={() => setFocus('')}
          onChangeText={(value) => {
            setError('');
            update(dateText(value));
          }}
        />
      </View>
    );
  }
  return (
    <View style={p.wrap}>
      <View style={p.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={'Filtrar por período, ' + label(period)}
          accessibilityState={{ expanded }}
          onPress={toggle}
          style={p.toggle}
        >
          <Feather name="calendar" color="#096342" size={17} />
          <Text style={[s.backLabel, { flexShrink: 1 }]}>{label(period)}</Text>
          <Feather
            name={expanded ? 'chevron-up' : 'chevron-down'}
            color="#096342"
            size={16}
          />
        </Pressable>
        {(!!period.start || !!period.end) && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Limpar filtro"
            onPress={() => apply(quickPeriod('all'))}
            style={p.reset}
          >
            <Feather name="x" color="#096342" size={17} />
            <Text style={s.backLabel}>Limpar</Text>
          </Pressable>
        )}
      </View>
      {expanded && (
        <View style={p.panel}>
          <View style={p.row}>
            {options.map(([value, title]) => (
              <Pressable
                key={value}
                accessibilityRole="button"
                style={p.choice}
                onPress={() => apply(quickPeriod(value))}
              >
                <Text style={s.backLabel}>{title}</Text>
              </Pressable>
            ))}
          </View>
          <View style={p.row}>
            {input('Data inicial', from, setFrom)}
            {input('Data final', to, setTo)}
          </View>
          {!!error && (
            <Text accessibilityRole="alert" style={s.error}>
              {error}
            </Text>
          )}
          <View style={p.row}>
            <Pressable
              accessibilityRole="button"
              onPress={toggle}
              style={p.cancel}
            >
              <Text style={s.backLabel}>Cancelar</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => apply(customPeriod(from, to))}
              style={[s.action, p.apply]}
            >
              <Text style={s.actionLabel}>Aplicar filtro</Text>
            </Pressable>
          </View>
        </View>
      )}
    </View>
  );
}

const p = StyleSheet.create({
  wrap: { marginTop: -8, marginBottom: 12 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  toggle: {
    flexDirection: 'row',
    gap: 7,
    alignItems: 'center',
    flex: 1,
    minHeight: 44,
  },
  reset: { flexDirection: 'row', minHeight: 44, alignItems: 'center', gap: 3 },
  panel: { gap: 14, marginTop: 5, marginBottom: 5 },
  choice: {
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 12,
    backgroundColor: '#e9f4ed',
    borderRadius: 10,
  },
  date: { flexGrow: 1, flexBasis: 136, gap: 6 },
  input: { paddingHorizontal: 9 },
  cancel: { minHeight: 44, paddingHorizontal: 14, justifyContent: 'center' },
  apply: {
    marginTop: 0,
    marginBottom: 0,
    flex: 1,
    minWidth: 132,
    minHeight: 46,
  },
});
