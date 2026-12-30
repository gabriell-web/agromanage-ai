import { useEffect, useState } from 'react';
import { AccountMenu, type AccountActions } from './AccountMenu';
import { CatalogField } from './CatalogField';
import { s } from './farm-styles';
import { Invitations, roleLabel } from './Invitations';
import { Seasons } from './Seasons';
import { AppState, Pressable, Text, TextInput, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import {
  createFarm,
  changeFarm,
  FarmChanged,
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
  const [confirmArchive, setConfirmArchive] = useState(false);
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
    setConfirmArchive(false);
    setMessage('');
    if (form) {
      setForm(null);
      setMessage('');
      setFocus(null);
    }
  }

  async function update(action: 'edit' | 'archive' | 'reopen') {
    if (!selected || busy) return;
    setBusy(true);
    setMessage('');
    try {
      const updated = await changeFarm(
        selected,
        action,
        action === 'edit' ? (form ?? undefined) : undefined,
      );
      if (!updated) return expired();
      setFarms(
        (rows) =>
          rows?.map((row) => (row.id === updated.id ? updated : row)) ?? null,
      );
      setSelected(updated);
      goBack();
    } catch (e) {
      if (e instanceof FarmChanged) {
        goBack();
        setSelected(null);
        setFarms(null);
        setRetry((n) => n + 1);
      }
      setMessage(e instanceof Error ? e.message : 'Confira os dados da roça.');
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    if (!form || busy) return;
    if (!form.name.trim() || !form.crop.trim() || !form.municipality.trim()) {
      setMessage('Preencha o nome da roça, a cultura e o município.');
      return;
    }
    if (selected) return update('edit');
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
  if (selected && confirmArchive) {
    const archived = !!selected.archivedAt;
    return (
      <>
        <Text style={s.title}>
          {archived ? 'Reabrir roça?' : 'Arquivar roça?'}
        </Text>
        <Text style={[s.name, { marginBottom: 10 }]}>{selected.name}</Text>
        <Text style={s.note}>
          {archived
            ? 'Os participantes atuais voltam a ter as permissões anteriores. Convites cancelados continuam cancelados.'
            : 'O histórico continuará disponível para os participantes. Novos lançamentos e alterações ficarão suspensos. Os convites pendentes serão cancelados. Você pode reabrir a roça depois.'}
        </Text>
        {!!message && (
          <Text style={s.error} accessibilityRole="alert">
            {message}
          </Text>
        )}
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          style={s.action}
          onPress={() => update(archived ? 'reopen' : 'archive')}
        >
          <Text style={s.actionLabel}>
            {busy
              ? 'Salvando…'
              : archived
                ? 'Confirmar reabertura'
                : 'Confirmar arquivamento'}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          style={s.back}
          onPress={() => {
            setConfirmArchive(false);
            setMessage('');
          }}
        >
          <Text style={s.backLabel}>Cancelar</Text>
        </Pressable>
      </>
    );
  }
  if (selected && !form)
    return (
      <Seasons
        key={selected.id}
        farm={selected}
        settings={() => {
          setMessage('');
          if (selected.archivedAt) return setConfirmArchive(true);
          const { name, crop, municipality, description } = selected;
          setForm({ name, crop, municipality, description: description ?? '' });
        }}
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
            accessibilityLabel={selected ? 'Voltar à roça' : 'Minhas roças'}
            disabled={busy}
            style={s.back}
            onPress={goBack}
          >
            <Feather name="arrow-left" color="#096342" size={18} />
            <Text style={s.backLabel}>
              {selected ? 'Voltar à roça' : 'Minhas roças'}
            </Text>
          </Pressable>
          <Text accessibilityRole="header" style={s.title}>
            {selected ? 'Editar roça' : 'Nova roça'}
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
        fields.map(([key, label, example]) =>
          key === 'crop' || key === 'municipality' ? (
            <View key={key} style={s.group}>
              <CatalogField
                kind={key}
                label={label}
                value={form[key]}
                disabled={busy}
                history={key === 'crop' ? farms?.map((r) => r.crop) : undefined}
                onSelect={(text) => {
                  setMessage('');
                  setForm({ ...form, [key]: text });
                }}
              />
            </View>
          ) : (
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
          ),
        )
      ) : farms === null ? (
        !message && <Text style={s.note}>Carregando roças…</Text>
      ) : farms.length === 0 ? (
        <Text style={s.note}>Cadastre sua primeira roça para começar.</Text>
      ) : (
        (['owner', 'shared', 'archived'] as const).map((group) => {
          const rows = farms.filter((row) =>
            group === 'archived'
              ? !!row.archivedAt
              : !row.archivedAt &&
                (row.role === 'owner') === (group === 'owner'),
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
                    name={
                      group === 'archived'
                        ? 'archive'
                        : group === 'owner'
                          ? 'home'
                          : 'users'
                    }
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
                    {group === 'archived'
                      ? 'Arquivadas'
                      : group === 'owner'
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
                      {row.archivedAt && row.role === 'owner' && (
                        <Text style={s.farmRole}>Responsável</Text>
                      )}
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
                : selected
                  ? 'Salvar alterações'
                  : 'Salvar roça'
              : farms === null
                ? 'Tentar novamente'
                : 'Cadastrar roça'}
          </Text>
        </Pressable>
      )}
      {form && selected && (
        <Pressable
          accessibilityRole="button"
          style={[s.back, { alignSelf: 'center', marginTop: 12 }]}
          disabled={busy}
          onPress={() => {
            setMessage('');
            setConfirmArchive(true);
          }}
        >
          <Feather name="archive" size={17} color="#53645c" />
          <Text style={s.note}>Arquivar roça</Text>
        </Pressable>
      )}
    </>
  );
}
