import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { cashEdit, cashDisplay, parseCents } from './money';
import { numericEdit } from './numeric';
import { s } from './farm-styles';

type Props = {
  money: boolean;
  label: string;
  value: string;
  disabled: boolean;
  onChange: (next: string) => void;
};
export function AmountInput({
  money,
  label,
  value,
  disabled,
  onChange,
}: Props) {
  const [focus, setFocus] = useState(false);
  const [rejected, setRejected] = useState<string | null>(null);
  // O valor anterior fica apenas visível. Não pode ser salvo por engano.
  const blocked = rejected !== null && !value;
  function clear() {
    setRejected(null);
    onChange('');
  }
  function edit(raw: string) {
    if (!raw) {
      clear();
      return;
    }
    if (blocked) {
      if (raw.length < rejected!.length) clear();
      return;
    }
    const next = money ? cashEdit(value, raw) : numericEdit(raw, 'integer');
    if (next === null) {
      setRejected(value);
      onChange('');
      return;
    }
    setRejected(null);
    onChange(next);
  }
  return (
    <View style={{ gap: 4 }}>
      <TextInput
        accessibilityLabel={label}
        value={blocked ? rejected! : value}
        editable={!disabled}
        keyboardType="number-pad"
        placeholder={money ? 'R$ 0,00' : '0'}
        placeholderTextColor="#738279"
        style={[
          s.input,
          focus && s.focus,
          blocked && { borderColor: '#a32e20' },
        ]}
        onFocus={() => setFocus(true)}
        onBlur={() => {
          setFocus(false);
          if (money && !blocked && value && !value.startsWith('R$ ')) {
            const cents = parseCents(value);
            if (cents !== null) onChange(cashDisplay(cents));
          }
        }}
        onChangeText={edit}
      />
      {blocked ? (
        <View>
          <Text accessibilityRole="alert" style={s.error}>
            {money
              ? 'Valor inválido. Digite os números com os centavos.'
              : 'Use apenas sacos ou caixas inteiros.'}
          </Text>
          <Pressable
            accessibilityRole="button"
            disabled={disabled}
            style={s.back}
            onPress={clear}
          >
            <Text style={s.backLabel}>Limpar e corrigir</Text>
          </Pressable>
        </View>
      ) : money ? (
        <Text style={s.description}>Ex. 1250 vira R$ 12,50.</Text>
      ) : null}
    </View>
  );
}
