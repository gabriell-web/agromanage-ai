import { useEffect, useState } from 'react';
import { AccountMenu, type AccountActions } from './AccountMenu';
import { s } from './farm-styles';
import { Movements } from './Movements';
import { Pressable, Text, TextInput, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { createFarm, listFarms, type Farm, type FarmInput } from './auth-api';

const fields = [
  ['name', 'Nome da roça', 'Roça do Alto'],
  ['crop', 'Cultura', 'Feijão'],
  ['municipality', 'Município', 'Salgueiro'],
  [
    'description',
    'Descrição (opcional)',
    'Uma referência para identificar a roça',
  ],
] as const;
const empty = { name: '', crop: '', municipality: '', description: '' };

export function Farms({
  expired,
  ...actions
}: AccountActions & { expired: () => void }) {
  const [menu, setMenu] = useState(false);
  const [selected, setSelected] = useState<Farm | null>(null);
  const [farms, setFarms] = useState<Farm[] | null>(null);
  const [form, setForm] = useState<FarmInput | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(0);
  const [focus, setFocus] = useState<keyof FarmInput | null>(null);

  useEffect(() => {
    let active = true;
    listFarms()
      .then((rows) => {
        if (!active) return;
        if (!rows) expired();
        else setFarms(rows);
      })
      .catch((error) => {
        if (active)
          setMessage(error.message || 'Não foi possível carregar as roças.');
      });
    return () => {
      active = false;
    };
  }, [retry, expired]);

  function goBack() {
    if (form) {
      setForm(null);
      setMessage('');
      setFocus(null);
    }
  }

  async function save() {
    if (!form || busy) return;
    if (!form.name.trim() || !form.crop.trim() || !form.municipality.trim()) {
      setMessage('Preencha o nome da roça, a cultura e o município.');
      return;
    }
    setMessage('');
    setBusy(true);
    try {
      const row = await createFarm(form);
      if (!row) {
        expired();
        return;
      }
      setFarms((rows) => [row, ...(rows ?? [])]);
      setForm(null);
      setFocus(null);
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'Confira se a roça foi salva antes de tentar de novo.',
      );
    } finally {
      setBusy(false);
    }
  }

  if (menu) return <AccountMenu {...actions} close={() => setMenu(false)} />;
  if (selected)
    return (
      <Movements
        farm={selected}
        expired={expired}
        back={() => setSelected(null)}
      />
    );
  return (
    <>
      {form ? (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Minhas roças"
            disabled={busy}
            style={s.back}
            onPress={goBack}
          >
            <Feather name="arrow-left" color="#096342" size={18} />
            <Text style={s.backLabel}>Minhas roças</Text>
          </Pressable>
          <Text accessibilityRole="header" style={s.title}>
            Nova roça
          </Text>
        </>
      ) : (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
            marginBottom: 18,
          }}
        >
          <View style={{ flex: 1 }}>
            <Text style={s.note}>Olá, {actions.account.name}!</Text>
            <Text
              accessibilityRole="header"
              style={[s.title, { marginBottom: 0 }]}
            >
              Minhas roças
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Menu da conta"
            onPress={() => setMenu(true)}
            style={({ pressed }) => ({
              width: 46,
              height: 46,
              borderRadius: 14,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: pressed ? '#d6e8dd' : '#edf5ef',
            })}
          >
            <Feather name="menu" size={23} color="#096342" />
          </Pressable>
        </View>
      )}
      {form ? (
        fields.map(([key, label, example]) => (
          <View key={key} style={s.group}>
            <Text style={s.label}>{label}</Text>
            <TextInput
              style={[s.input, focus === key && s.focus]}
              accessibilityLabel={label}
              placeholder={example}
              placeholderTextColor="#738279"
              value={form[key]}
              maxLength={key === 'description' ? 100 : 80}
              editable={!busy}
              autoCapitalize="sentences"
              onFocus={() => setFocus(key)}
              onBlur={() => setFocus(null)}
              onChangeText={(text) => {
                setMessage('');
                setForm({ ...form, [key]: text });
              }}
              onSubmitEditing={key === 'description' ? save : undefined}
            />
          </View>
        ))
      ) : farms === null ? (
        !message && <Text style={s.note}>Carregando roças…</Text>
      ) : farms.length === 0 ? (
        <Text style={s.note}>Cadastre sua primeira roça para começar.</Text>
      ) : (
        farms.map((row) => (
          <Pressable
            key={row.id}
            style={[s.row, { flexDirection: 'row', alignItems: 'center' }]}
            accessibilityRole="button"
            accessibilityLabel={'Abrir ' + row.name}
            onPress={() => setSelected(row)}
          >
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={s.name}>{row.name}</Text>
              <Text style={s.note}>
                {row.crop} · {row.municipality}
              </Text>
              {row.description && (
                <Text style={s.description}>{row.description}</Text>
              )}
            </View>
            <Feather name="chevron-right" size={22} color="#096342" />
          </Pressable>
        ))
      )}
      {message !== '' && (
        <Text accessibilityRole="alert" style={s.error}>
          {message}
        </Text>
      )}
      {(farms !== null || !!message) && (
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          style={[s.action, busy && { opacity: 0.65 }]}
          onPress={() => {
            if (form) void save();
            else if (farms === null) {
              setMessage('');
              setRetry((n) => n + 1);
            } else setForm(empty);
          }}
        >
          {!form && farms !== null && (
            <Feather name="plus" color="white" size={20} />
          )}
          <Text style={s.actionLabel}>
            {form
              ? busy
                ? 'Salvando…'
                : 'Salvar roça'
              : farms === null
                ? 'Tentar novamente'
                : 'Cadastrar roça'}
          </Text>
        </Pressable>
      )}
    </>
  );
}
