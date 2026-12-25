import { useState, useEffect } from 'react';
import {
  AppState,
  Pressable,
  Text,
  View,
  TextInput,
  StyleSheet,
} from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { s } from './farm-styles';
import {
  invite,
  listInvitations,
  listAccess,
  changeAccess,
  type Member,
  type Participant,
  decideInvitation,
  type Farm,
  type InviteRole,
  type Received,
  type Sent,
} from './auth-api';

export const roleLabel = (role: InviteRole) =>
  role === 'contributor' ? 'Colaborador' : 'Leitor';

export function Invitations({
  farm,
  expired,
  back,
}: {
  farm: Farm | null;
  expired: () => void;
  back: () => void;
}) {
  const [rows, setRows] = useState<(Sent | Received)[] | null>(null);
  const [people, setPeople] = useState<Participant[]>([]);
  const [syncError, setSyncError] = useState('');
  const [retry, setRetry] = useState(0);
  const [role, setRole] = useState<InviteRole>('reader');
  const [email, setEmail] = useState('');
  const [target, setTarget] = useState<Member | null>(null);
  const [change, setChange] = useState<InviteRole | 'revoke' | null>(null);
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const address = email.trim().toLowerCase();
  const needsList = rows === null;
  useEffect(() => {
    if (busy || review || target) return;
    let active = true,
      loading = false;
    async function load() {
      if (loading || !active) return;
      loading = true;
      try {
        if (farm) {
          const data = await listAccess(farm.id);
          if (!active) return;
          if (!data) return expired();
          setPeople(data.participants);
          setRows(data.invitations);
        } else {
          const items = await listInvitations();
          if (!active) return;
          if (!items) return expired();
          setRows(items);
        }
        setSyncError('');
      } catch (e) {
        if (active)
          setSyncError(
            e instanceof Error
              ? e.message
              : 'Não foi possível atualizar a lista.',
          );
      } finally {
        loading = false;
      }
    }
    if (needsList) void load();
    const timer = farm
      ? setInterval(() => {
          if (AppState.currentState === 'active') void load();
        }, 15000)
      : undefined;
    const subscription = farm
      ? AppState.addEventListener('change', (state) => {
          if (state === 'active') void load();
        })
      : undefined;
    return () => {
      active = false;
      clearInterval(timer);
      subscription?.remove();
    };
  }, [expired, farm, retry, busy, review, target, needsList]);

  function refresh() {
    setRows(null);
    setPeople([]);
    setSyncError('');
    setError('');
    setNotice('');
    setRetry((n) => n + 1);
  }
  async function run(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await work();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'Confira seus convites antes de tentar novamente.',
      );
    } finally {
      setBusy(false);
    }
  }
  function send() {
    if (!farm || !review) return;
    void run(async () => {
      const result = await invite(farm.id, address, role);
      if (!result) return expired();
      setRows((items) => [
        result,
        ...(items ?? []).filter(
          (item) => !('email' in item) || item.email !== result.email,
        ),
      ]);
      setReview(false);
      setEmail('');
      setRole('reader');
      setNotice(
        result.notification === 'sent'
          ? 'Convite enviado. O acesso começa após o aceite.'
          : 'Convite criado, mas o aviso por e-mail falhou. A pessoa pode abrir Convites no aplicativo.',
      );
    });
  }
  function decide(id: string, action: 'accept' | 'decline' | 'cancel') {
    void run(async () => {
      if (!(await decideInvitation(id, action))) return expired();
      if (action === 'accept') return back();
      setRows((items) => items?.filter((item) => item.id !== id) ?? []);
      setNotice(
        action === 'cancel' ? 'Convite cancelado.' : 'Convite recusado.',
      );
    });
  }
  function button(label: string, press: () => void, primary = false) {
    return (
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        style={[primary ? s.action : s.back, busy && { opacity: 0.55 }]}
        onPress={press}
      >
        <Text style={primary ? s.actionLabel : s.backLabel}>{label}</Text>
      </Pressable>
    );
  }
  if (farm && target) {
    const next = target.role === 'reader' ? 'contributor' : 'reader';
    const remove = change === 'revoke';
    const name = target.name?.trim() || target.email;
    function closeMenu() {
      setTarget(null);
      setChange(null);
      setError('');
    }
    const confirm = () => {
      if (!change) return;
      void run(async () => {
        if (!(await changeAccess(farm.id, target, change))) return expired();
        setPeople((current) =>
          current.flatMap((person): Participant[] => {
            if (person.role === 'owner' || person.userId !== target.userId)
              return [person];
            return change === 'revoke' ? [] : [{ ...person, role: change }];
          }),
        );
        setNotice(
          change === 'revoke' ? 'Acesso removido.' : 'Permissão atualizada.',
        );
        closeMenu();
      });
    };
    return (
      <>
        <Text style={s.note}>
          {farm.name} · {farm.municipality}
        </Text>
        <Text accessibilityRole="header" style={s.title}>
          {!change
            ? 'Gerenciar acesso'
            : remove
              ? 'Remover acesso?'
              : 'Alterar função?'}
        </Text>
        <View style={s.row}>
          <Text style={s.name}>{name}</Text>
          {target.name?.trim() && <Text style={s.note}>{target.email}</Text>}
          <Text style={s.backLabel}>
            Função atual · {roleLabel(target.role)}
          </Text>
        </View>
        {change ? (
          <>
            <Text style={s.note}>
              {remove
                ? 'Esta pessoa perderá o acesso a esta roça. Os lançamentos e o histórico serão preservados. Para voltar, ela precisará aceitar outro convite.'
                : change === 'reader'
                  ? 'Como Leitor, poderá apenas consultar os lançamentos e os resultados desta roça.'
                  : 'Como Colaborador, poderá registrar receitas e despesas quando a função de lançamento for liberada. Por enquanto, terá acesso de consulta.'}
            </Text>
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              style={[s.action, remove && { backgroundColor: '#a62924' }]}
              onPress={confirm}
            >
              <Text style={s.actionLabel}>
                {busy
                  ? 'Salvando…'
                  : remove
                    ? 'Confirmar remoção'
                    : 'Confirmar alteração'}
              </Text>
            </Pressable>
          </>
        ) : (
          <>
            {button(
              'Alterar para ' + roleLabel(next),
              () => setChange(next),
              true,
            )}
            <Pressable
              accessibilityRole="button"
              style={s.back}
              accessibilityLabel="Remover acesso"
              onPress={() => setChange('revoke')}
            >
              <Feather name="user-minus" size={18} color="#a62924" />
              <Text style={[s.backLabel, { color: '#a62924' }]}>
                Remover acesso
              </Text>
            </Pressable>
          </>
        )}
        {!!error && (
          <Text style={s.error} accessibilityRole="alert">
            {error}
          </Text>
        )}
        {button('Cancelar', closeMenu)}
      </>
    );
  }
  const backText = farm ? 'Voltar à roça' : 'Minhas roças';
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={backText}
        style={s.back}
        disabled={busy}
        onPress={back}
      >
        <Feather name="arrow-left" size={18} color="#096342" />
        <Text style={s.backLabel}>{backText}</Text>
      </Pressable>
      {farm && (
        <Text style={s.note}>
          {farm.name} · {farm.municipality}
        </Text>
      )}
      <Text accessibilityRole="header" style={s.title}>
        {farm ? 'Pessoas e acessos' : 'Convites'}
      </Text>
      {farm && !review && (
        <View style={{ marginBottom: 18 }}>
          <View style={[t.line, { marginTop: 0 }]}>
            <Text accessibilityRole="header" style={s.name}>
              Participantes{rows ? ' (' + people.length + ')' : ''}
            </Text>
            {(rows || !!syncError) && button('Atualizar', refresh)}
          </View>
          {people.map((person) => {
            const owner = person.role === 'owner';
            const name = person.name?.trim() || person.email;
            return (
              <View
                key={person.email}
                style={[
                  s.row,
                  { flexDirection: 'row', gap: 12, alignItems: 'center' },
                ]}
              >
                <View style={t.avatar}>
                  <Feather
                    name={owner ? 'star' : 'user'}
                    size={18}
                    color="#096342"
                  />
                </View>
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={s.label}>
                    {name}
                    {owner ? ' (você)' : ''}
                  </Text>
                  {!owner && !!person.name?.trim() && (
                    <Text selectable style={s.description}>
                      {person.email}
                    </Text>
                  )}
                  <Text style={s.backLabel}>
                    {person.role === 'owner'
                      ? 'Responsável'
                      : roleLabel(person.role)}
                  </Text>
                </View>
                {person.role !== 'owner' && person.userId && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={'Gerenciar acesso de ' + name}
                    disabled={busy}
                    style={{
                      width: 44,
                      height: 44,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                    onPress={() => {
                      setError('');
                      setNotice('');
                      setChange(null);
                      setTarget(person);
                    }}
                  >
                    <Feather name="more-vertical" size={22} color="#096342" />
                  </Pressable>
                )}
              </View>
            );
          })}
          {!!rows && (
            <Text
              accessibilityRole="header"
              style={[s.name, { marginTop: 12 }]}
            >
              Convidar participante
            </Text>
          )}
        </View>
      )}
      {!!syncError && (
        <Text accessibilityRole="alert" style={s.error}>
          {syncError}
        </Text>
      )}
      {farm &&
        rows &&
        (review ? (
          <View style={s.group}>
            <Text style={s.name}>Confirmar convite</Text>
            <Text selectable style={s.label}>
              {address}
            </Text>
            <Text style={s.backLabel}>{roleLabel(role)}</Text>
            <Text style={s.note}>
              Após aceitar, a pessoa verá todos os lançamentos de {farm.name},
              inclusive os anteriores ao convite. O convite vale por sete dias.
            </Text>
            {role === 'contributor' && (
              <Text style={s.note}>
                Por enquanto, o colaborador só poderá consultar.
              </Text>
            )}
            {rows.some((item) => 'email' in item && item.email === address) && (
              <Text style={s.note}>O novo convite substituirá o anterior.</Text>
            )}
            {button('Enviar convite por e-mail', send, true)}
            {button('Voltar e editar', () => {
              setError('');
              setReview(false);
            })}
          </View>
        ) : (
          <>
            <View style={s.group}>
              <Text style={s.label}>E-mail do convidado</Text>
              <TextInput
                accessibilityLabel="E-mail do convidado"
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                style={s.input}
                value={email}
                editable={!busy}
                maxLength={254}
                placeholder="nome@exemplo.com"
                onChangeText={(text) => {
                  setEmail(text);
                  setError('');
                  setNotice('');
                }}
              />
            </View>
            <Text style={s.label}>Permissão</Text>
            {(['reader', 'contributor'] as const).map((value) => (
              <Pressable
                key={value}
                accessibilityRole="radio"
                accessibilityLabel={roleLabel(value)}
                accessibilityState={{ checked: role === value }}
                disabled={busy}
                onPress={() => setRole(value)}
                style={[t.choice, role === value && t.selected]}
              >
                <Feather
                  name={role === value ? 'check-circle' : 'circle'}
                  color="#096342"
                  size={20}
                />
                <View style={{ flex: 1 }}>
                  <Text style={s.label}>{roleLabel(value)}</Text>
                  <Text style={s.description}>
                    {value === 'reader'
                      ? 'Consulta lançamentos e filtra resultados.'
                      : 'Consulta agora. O registro de receitas e despesas será liberado em outra etapa.'}
                  </Text>
                </View>
              </Pressable>
            ))}
            {button(
              'Revisar convite',
              () => {
                setNotice('');
                if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address))
                  return setError('Informe um e-mail válido.');
                setError('');
                setReview(true);
              },
              true,
            )}
          </>
        ))}
      {busy && <Text style={s.note}>Aguarde…</Text>}
      {!!error && (
        <Text accessibilityRole="alert" style={s.error}>
          {error}
        </Text>
      )}
      {!!notice && (
        <Text accessibilityRole="alert" style={s.note}>
          {notice}
        </Text>
      )}
      {!review && (
        <>
          <View style={t.line}>
            <Text style={s.label}>
              {farm ? 'Convites pendentes' : 'Recebidos'}
            </Text>
            {!farm && (rows || !!syncError) && button('Atualizar', refresh)}
          </View>
          {!rows && !syncError && <Text style={s.note}>Carregando…</Text>}
          {rows?.length === 0 && (
            <Text style={s.note}>Nenhum convite pendente.</Text>
          )}
          {rows?.map((row) => (
            <View key={row.id} style={s.row}>
              {'email' in row ? (
                <Text selectable style={s.label}>
                  {row.email}
                </Text>
              ) : (
                <>
                  <Text style={s.name}>{row.farm.name}</Text>
                  <Text style={s.note}>
                    {row.farm.crop} · {row.farm.municipality}
                  </Text>
                  <Text style={s.note}>
                    Convite de {row.sender.name || 'responsável pela roça'}
                  </Text>
                </>
              )}
              <Text style={s.backLabel}>{roleLabel(row.role)}</Text>
              <Text style={s.description}>
                Válido até {new Date(row.expiresAt).toLocaleString('pt-BR')}
              </Text>
              {'email' in row ? (
                button('Cancelar convite', () => decide(row.id, 'cancel'))
              ) : (
                <>
                  <Text style={s.note}>
                    Você poderá consultar todos os lançamentos desta roça.
                    {row.role === 'contributor'
                      ? ' Os lançamentos por colaboradores ainda não estão liberados.'
                      : ''}
                  </Text>
                  {button(
                    'Aceitar convite',
                    () => decide(row.id, 'accept'),
                    true,
                  )}
                  {button('Recusar', () => decide(row.id, 'decline'))}
                </>
              )}
            </View>
          ))}
        </>
      )}
    </>
  );
}
const t = StyleSheet.create({
  avatar: {
    height: 40,
    width: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#e7f3eb',
  },
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    marginTop: 9,
    borderWidth: 1,
    borderColor: '#cbd6cf',
    borderRadius: 12,
  },
  selected: { backgroundColor: '#edf6ef', borderColor: '#096342' },
  line: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 16,
    marginBottom: 8,
    flexWrap: 'wrap',
  },
});
