import { useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { money } from './FinancialSummary';
import { s } from './farm-styles';
import type { PaidBy } from './auth-api';

export function PaidByPanel({ data }: { data: PaidBy }) {
  const [open, setOpen] = useState(false);
  if (!data.total) return null;
  const parts = [
    { name: 'Dinheiro da roça', cents: data.farm, color: '#096342' },
    ...data.participants.map((p) => ({ ...p, color: '#31678a' })),
    { name: 'Origem não informada', cents: data.unknown, color: '#98601c' },
  ].filter((p) => p.cents > 0);
  return (
    <View style={s.farmSection}>
      <Pressable
        style={[s.sectionHeading, { flexWrap: 'wrap' }]}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
      >
        <Text style={[s.sectionTitle, { flexGrow: 1 }]}>
          Quem pagou · safra
        </Text>
        <Text style={s.label}>{money(data.total)}</Text>
        <Feather
          name={open ? 'chevron-up' : 'chevron-down'}
          size={17}
          color="#096342"
        />
      </Pressable>
      {open && (
        <View style={{ padding: 16, gap: 16 }}>
          {parts.map((part, index) => (
            <View key={index} style={{ gap: 6 }}>
              <View
                style={{
                  flexDirection: 'row',
                  flexWrap: 'wrap',
                  justifyContent: 'space-between',
                  gap: 4,
                }}
              >
                <Text style={[s.description, { flexShrink: 1 }]}>
                  {part.name}
                </Text>
                <Text style={s.label}>{money(part.cents)}</Text>
              </View>
              <View
                style={{
                  height: 7,
                  backgroundColor: '#edf1ef',
                  borderRadius: 4,
                }}
              >
                <View
                  style={{
                    height: 7,
                    borderRadius: 4,
                    backgroundColor: part.color,
                    width: `${(100 * part.cents) / data.total}%`,
                  }}
                />
              </View>
            </View>
          ))}
          {data.unchecked > 0 && (
            <Text style={s.note}>
              {data.unchecked === 1
                ? '1 despesa a conferir ficou fora do total.'
                : data.unchecked +
                  ' despesas a conferir ficaram fora do total.'}
            </Text>
          )}
        </View>
      )}
    </View>
  );
}
