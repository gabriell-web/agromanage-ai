import { useMemo, useRef, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { s } from './farm-styles';
import {
  cities,
  choices,
  customName,
  matches,
  key,
  type Library,
  type Choice,
} from './catalog';
import municipalities from './municipios.json';

const hints = {
  municipality: 'Digite o município ou a UF',
  crop: 'Pesquise a cultura',
  despesa: 'Pesquise a despesa',
  receita: 'Pesquise a receita',
  buyer: 'Digite o nome do comprador',
};
let places: Choice[] | undefined;
type Props = {
  kind: Library;
  label: string;
  value: string;
  onSelect: (value: string) => void;
  history?: string[];
  disabled: boolean;
};
export function CatalogField(props: Props) {
  const [open, setOpen] = useState(false);
  const { label, value, kind, disabled } = props;
  return (
    <View style={{ gap: 6 }}>
      <Text style={s.label}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityValue={{ text: value || hints[kind] }}
        accessibilityHint="Abrir pesquisa"
        disabled={disabled}
        onPress={() => setOpen(true)}
        style={[s.input, t.row]}
      >
        <Feather name="search" size={17} color="#096342" />
        <Text
          style={[s.note, { flex: 1, color: value ? '#152d26' : '#617168' }]}
        >
          {value || hints[kind]}
        </Text>
        <Feather name="chevron-down" size={16} color="#53645c" />
      </Pressable>
      {open && <Search {...props} close={() => setOpen(false)} />}
    </View>
  );
}

function Search({
  kind,
  label,
  value,
  onSelect,
  history,
  close,
  disabled,
}: Props & { close: () => void }) {
  const [text, setText] = useState('');
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);
  const list = useRef<FlatList<Choice>>(null);
  const options = useMemo(
    () =>
      kind === 'municipality'
        ? (places ??= cities(municipalities))
        : choices(kind, history),
    [kind, history],
  );
  const { items, approximate } = useMemo(
    () => matches(options, text),
    [text, options],
  );
  const custom = customName(kind, text, options);
  const reserved = kind === 'receita' && key(text) === 'venda';
  function change(v: string) {
    setText(v);
    list.current?.scrollToOffset({ offset: 0, animated: false });
  }
  function pick(v: string) {
    if (disabled) return;
    onSelect(v);
    close();
  }
  function submit() {
    if (kind === 'buyer' && key(text) !== items[0]?.name) return;
    if (!approximate && key(text) && items.length === 1) pick(items[0].value);
    else if (
      key(text) &&
      items[0]?.name === key(text) &&
      items[0].uf === undefined
    )
      pick(items[0].value);
  }
  return (
    <Modal
      transparent
      visible
      animationType="fade"
      onShow={() => input.current?.focus()}
      onRequestClose={close}
    >
      <KeyboardAvoidingView
        style={t.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable
          accessibilityLabel="Fechar pesquisa"
          accessibilityRole="button"
          style={StyleSheet.absoluteFill}
          onPress={close}
        />
        <View style={t.frame} pointerEvents="box-none">
          <View style={t.sheet} accessibilityViewIsModal>
            <View style={[t.row, { paddingHorizontal: 17 }]}>
              <Text style={[s.name, { flex: 1 }]} accessibilityRole="header">
                {label}
              </Text>
              <Pressable
                accessibilityLabel="Cancelar pesquisa"
                accessibilityRole="button"
                style={t.icon}
                onPress={close}
              >
                <Feather name="x" size={23} color="#385248" />
              </Pressable>
            </View>
            <View
              style={[
                s.input,
                t.row,
                {
                  marginHorizontal: 16,
                  paddingVertical: 0,
                  borderColor: '#096342',
                  backgroundColor: '#f9fcfa',
                },
              ]}
            >
              <Feather name="search" size={18} color="#096342" />
              <TextInput
                ref={input}
                autoFocus
                autoCorrect={false}
                autoCapitalize="sentences"
                maxLength={kind === 'despesa' || kind === 'receita' ? 50 : 80}
                accessibilityLabel={'Pesquisar ' + label}
                style={t.query}
                placeholder={hints[kind]}
                placeholderTextColor="#617168"
                value={text}
                onChangeText={change}
                onSubmitEditing={submit}
                returnKeyType="search"
                submitBehavior="submit"
                onKeyPress={(e) => {
                  if (e.nativeEvent.key === 'Escape') close();
                }}
              />
              {!!text && (
                <Pressable
                  accessibilityLabel="Limpar pesquisa"
                  accessibilityRole="button"
                  style={t.icon}
                  onPress={() => {
                    change('');
                    input.current?.focus();
                  }}
                >
                  <Feather name="x-circle" size={18} color="#53645c" />
                </Pressable>
              )}
            </View>
            <Text
              accessibilityLiveRegion="polite"
              style={[
                s.description,
                { paddingVertical: 9, paddingHorizontal: 18 },
              ]}
            >
              {approximate
                ? 'Você quis dizer?'
                : reserved
                  ? 'Para vender produção, use Vendi.'
                  : text.trim()
                    ? items.length === 1
                      ? '1 resultado'
                      : items.length + ' resultados'
                    : kind === 'municipality'
                      ? 'Municípios do Brasil'
                      : kind === 'buyer'
                        ? 'Compradores desta safra'
                        : 'Sugestões'}
            </Text>
            <FlatList
              ref={list}
              data={items}
              style={{ flexShrink: 1, flexGrow: 0 }}
              keyboardShouldPersistTaps="handled"
              initialNumToRender={12}
              keyExtractor={(r) => r.value}
              ListEmptyComponent={
                <Text style={[s.note, { paddingHorizontal: 18 }]}>
                  {kind === 'municipality'
                    ? 'Confira o nome ou pesquise pela sigla do estado.'
                    : !text && kind === 'buyer'
                      ? 'Digite o primeiro nome ou apelido para começar.'
                      : reserved
                        ? 'A venda já cria uma receita.'
                        : 'Nenhuma opção encontrada.'}
                </Text>
              }
              renderItem={({ item }) => {
                const active = item.value === value;
                return (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={item.value}
                    accessibilityState={{ selected: active }}
                    onPress={() => pick(item.value)}
                    style={({ pressed }) => [
                      t.item,
                      (active || pressed) && { backgroundColor: '#eaf5ee' },
                    ]}
                  >
                    <Text
                      style={[
                        s.label,
                        { flex: 1, color: active ? '#096342' : '#152d26' },
                      ]}
                    >
                      {item.uf ? item.value.slice(0, -5) : item.value}
                    </Text>
                    {item.uf ? (
                      <Text style={t.uf}>{item.uf.toUpperCase()}</Text>
                    ) : item.recent && kind !== 'buyer' ? (
                      <Text style={s.description}>Já usada</Text>
                    ) : null}
                    {active && (
                      <Feather name="check" size={18} color="#096342" />
                    )}
                  </Pressable>
                );
              }}
            />
            {custom && (
              <Pressable
                accessibilityRole="button"
                onPress={() => pick(custom)}
                style={t.footer}
              >
                <Feather name="plus" size={18} color="#096342" />
                <Text style={[s.backLabel, { flex: 1 }]} numberOfLines={2}>
                  Usar “{custom}”
                </Text>
              </Pressable>
            )}
            {kind === 'buyer' && !!value && !text && (
              <Pressable
                accessibilityRole="button"
                style={t.footer}
                onPress={() => pick('')}
              >
                <Text style={s.backLabel}>Remover comprador</Text>
              </Pressable>
            )}
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const t = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  icon: {
    minWidth: 38,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(11,36,27,0.4)',
    paddingHorizontal: 12,
  },
  frame: {
    height: '84%',
    maxHeight: 536,
    width: '100%',
    maxWidth: 480,
  },
  sheet: {
    maxHeight: '100%',
    borderRadius: 19,
    overflow: 'hidden',
    paddingVertical: 10,
    backgroundColor: '#fff',
  },
  query: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    fontFamily: 'Inter_400Regular',
    fontSize: 16,
    color: '#152d26',
    outlineWidth: 0,
    ...(Platform.OS === 'web'
      ? { outlineStyle: 'solid' as const, outlineColor: 'transparent' }
      : {}),
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingHorizontal: 18,
    paddingVertical: 11,
    minHeight: 49,
    borderTopWidth: 1,
    borderColor: '#edf2ee',
  },
  uf: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
    color: '#355848',
    backgroundColor: '#eef4ef',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 52,
    paddingVertical: 9,
    paddingHorizontal: 18,
    borderTopWidth: 1,
    borderColor: '#dbe6df',
  },
});
