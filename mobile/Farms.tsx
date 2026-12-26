import { useEffect, useState } from 'react';
import { AccountMenu, type AccountActions } from './AccountMenu';
import { s } from './farm-styles';
import { Invitations, roleLabel } from './Invitations';
import { Movements } from './Movements';
import { AppState, Pressable, Text, TextInput, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import {
  createFarm,
  listInvitations,
  listFarms,
  type Farm,
  type FarmInput,
} from './auth-api';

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
  const [invites, setInvites] = useState(false);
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

  const [pending, setPending] = useState(0);
  const home = !invites && !menu && !selected && !form;
  useEffect(() => {
    if (!home) return;
    let active = true;
    let loading = false;
    async function refresh() {
      if (!active || loading) return;
      loading = true;
      try {
        const items = await listInvitations();
        if (!active) return;
        if (!items) return expired();
        setPending(items.length);
      } catch {
        // A lista de roças continua disponível mesmo se os convites falharem.
        if (active) setPending(0);
      } finally {
        loading = false;
      }
    }
    void refresh();
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') void refresh();
    }, 30000);
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh();
    });
    return () => {
      active = false;
      clearInterval(timer);
      listener.remove();
    };
  }, [home, expired]);

  // Revalida uma roça compartilhada mesmo quando a sessão continua aberta.
  const sharedId = selected && selected.role !== 'owner' ? selected.id : null;
  useEffect(() => {
    if (!sharedId) return;
    let active = true,
      loading = false;
    async function check() {
      if (!active || loading) return;
      loading = true;
      try {
        const rows = await listFarms();
        if (!active) return;
        if (!rows) return expired();
        const current = rows.find((row) => row.id === sharedId);
        setFarms(rows);
        setSelected(current ?? null);
        if (!current) setMessage('Você não tem mais acesso a essa roça.');
      } catch {
        if (!active) return;
        setSelected(null);
        setFarms(null);
        setMessage(
          'Não foi possível confirmar o acesso. Atualize a lista de roças.',
        );
      } finally {
        loading = false;
      }
    }
    void check();
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') void check();
    }, 15000);
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') void check();
    });
    return () => {
      active = false;
      clearInterval(timer);
      listener.remove();
    };
  }, [sharedId, expired]);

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

  if (invites)
    return (
      <Invitations
        farm={selected}
        expired={expired}
        back={() => {
          setInvites(false);
          if (!selected) {
            setFarms(null);
            setMessage('');
            setRetry((n) => n + 1);
          }
        }}
      />
    );
  if (menu)
    return (
      <AccountMenu
        expired={expired}
        {...actions}
        close={() => setMenu(false)}
      />
    );
  if (selected)
    return (
      <Movements
        farm={selected}
        people={() => setInvites(true)}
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
      {!form && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            pending
              ? 'Convites, ' +
                pending +
                (pending === 1 ? ' pendente' : ' pendentes')
              : 'Convites'
          }
          style={[s.back, { marginBottom: 10 }]}
          onPress={() => {
            setPending(0);
            setInvites(true);
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Feather name="mail" size={21} color="#096342" />
            {pending > 0 && (
              <View style={s.inviteBadge}>
                <Text style={s.inviteNumber}>{pending}</Text>
              </View>
            )}
          </View>
          <Text style={s.backLabel}>Convites</Text>
        </Pressable>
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
        (['owner', 'shared'] as const).map((group) => {
          const rows = farms.filter(
            (row) => (row.role === 'owner') === (group === 'owner'),
          );
          return (
            rows.length > 0 && (
              <View key={group} style={s.farmSection}>
                <View
                  style={[
                    s.sectionHeading,
                    group === 'shared' && { backgroundColor: '#f1f4f8' },
                  ]}
                >
                  <Feather
                    name={group === 'owner' ? 'home' : 'users'}
                    color={group === 'owner' ? '#096342' : '#38536b'}
                    size={17}
                  />
                  <Text
                    accessibilityRole="header"
                    style={[
                      s.sectionTitle,
                      group === 'shared' && { color: '#38536b' },
                    ]}
                  >
                    {group === 'owner'
                      ? 'Roças próprias'
                      : 'Compartilhadas comigo'}
                  </Text>
                </View>
                {rows.map((row, index) => (
                  <Pressable
                    key={row.id}
                    style={({ pressed }) => [
                      s.farmItem,
                      index > 0 && { borderTopWidth: 1 },
                      pressed && { backgroundColor: '#f7faf8' },
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel={
                      'Abrir ' +
                      row.name +
                      (row.role === 'owner' ? '' : ', ' + roleLabel(row.role))
                    }
                    onPress={() => {
                      setMessage('');
                      setSelected(row);
                    }}
                  >
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text style={s.name}>{row.name}</Text>
                      <Text style={s.note}>
                        {row.crop} · {row.municipality}
                      </Text>
                      {row.role !== 'owner' && (
                        <Text style={s.farmRole}>{roleLabel(row.role)}</Text>
                      )}
                      {row.description && (
                        <Text style={s.description}>{row.description}</Text>
                      )}
                    </View>
                    <Feather name="chevron-right" size={22} color="#096342" />
                  </Pressable>
                ))}
              </View>
            )
          );
        })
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
