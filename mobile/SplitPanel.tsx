import {
  farmSplit,
  SplitConflict,
  type Farm,
  type SplitRule,
} from './auth-api';
import { useEffect, useRef, useState } from 'react';
import {
  AppState,
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
} from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { simulate, percentLabel } from './split';
import { s } from './farm-styles';
import { numericEdit } from './numeric';

const person = (id: number) => ({ id, name: '', percent: '' });
export function SplitPanel({
  result,
  money,
  farm,
  expired,
}: {
  farm: Farm;
  expired: () => void;
  result: number;
  money: (n: number) => string;
}) {
  const [open, setOpen] = useState(false);
  const [people, setPeople] = useState([person(1), person(2)]);
  const next = useRef(3);
  const [submitted, setSubmitted] = useState(false);
  const [rule, setRule] = useState<SplitRule | null>(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [conflict, setConflict] = useState(false);
  const owner = farm.role === 'owner' && !farm.archivedAt;
  const saved = !!rule?.version && !editing;
  const label = 'Partilha da roça';
  useEffect(() => {
    if (!open || editing || busy) return;
    let active = true,
      loading = false;
    async function load() {
      if (loading || !active) return;
      loading = true;
      try {
        const current = await farmSplit(farm.id);
        if (!active) return;
        if (!current) return expired();
        setRule(current);
        setError('');
      } catch (e) {
        if (active) {
          setRule(null);
          setError(
            e instanceof Error
              ? e.message
              : 'Não foi possível consultar a partilha.',
          );
        }
      } finally {
        loading = false;
      }
    }
    void load();
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') void load();
    }, 30000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [open, editing, busy, farm.id, expired, refresh]);
  function start() {
    setEditing(true);
    setSubmitted(false);
    setError('');
    const initial = rule?.shares.map(({ name, share }, index) => ({
      id: index + 1,
      name,
      percent: percentLabel(share).slice(0, -1),
    }));
    setPeople(initial?.length ? initial : [person(1), person(2)]);
    next.current = (initial?.length || 2) + 1;
  }
  function cancel() {
    setSubmitted(false);
    setError('');
    setConflict(false);
    setRule(null);
    setEditing(false);
  }
  async function save() {
    if (!owner || !rule || busy || typeof portions === 'string') return;
    setBusy(true);
    setError('');
    try {
      const updated = await farmSplit(farm.id, {
        version: rule.version,
        shares: portions.map(({ name, share }) => ({ name, share })),
      });
      if (!updated) return expired();
      setRule(updated);
      setEditing(false);
      setSubmitted(false);
    } catch (e) {
      setConflict(e instanceof SplitConflict);
      setError(
        e instanceof Error ? e.message : 'Não foi possível salvar a partilha.',
      );
    } finally {
      setBusy(false);
    }
  }
  const portions = simulate(
    result,
    saved
      ? rule!.shares.map(({ name, share }) => ({
          name,
          percent: percentLabel(share).slice(0, -1),
        }))
      : people,
  );
  function update(id: number, field: 'name' | 'percent', value: string) {
    setPeople(people.map((p) => (p.id === id ? { ...p, [field]: value } : p)));
    setSubmitted(false);
  }
  return (
    <View style={t.panel}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={label}
        onPress={() => {
          if (open && !editing) setRule(null);
          setOpen(!open);
        }}
        style={t.row}
      >
        <Feather name="pie-chart" color="#096342" size={18} />
        <Text style={[s.backLabel, { flex: 1 }]}>{label}</Text>
        <Feather
          name={open ? 'chevron-up' : 'chevron-down'}
          size={18}
          color="#096342"
        />
      </Pressable>
      {open && (
        <View style={t.body}>
          {error !== '' && (
            <Text accessibilityRole="alert" style={s.error}>
              {error}
            </Text>
          )}
          {!rule && !editing && !error && (
            <Text style={s.note}>Consultando partilha…</Text>
          )}
          {!rule && !editing && error !== '' && (
            <Pressable
              accessibilityRole="button"
              style={s.back}
              onPress={() => setRefresh((n) => n + 1)}
            >
              <Text style={s.backLabel}>Tentar novamente</Text>
            </Pressable>
          )}
          {saved && (
            <Text style={s.description}>
              Percentuais salvos pelo responsável. Os valores acompanham o
              período selecionado.
            </Text>
          )}
          {rule && !saved && !editing && (
            <Text style={s.note}>
              Esta roça ainda não tem percentuais salvos.
            </Text>
          )}
          {result <= 0 ? (
            <>
              <Text style={s.note}>
                Sem saldo positivo para dividir neste período.
              </Text>
              {saved &&
                rule?.shares.map((p) => (
                  <Text key={p.name} style={s.label}>
                    {p.name} · {percentLabel(p.share)}
                  </Text>
                ))}
            </>
          ) : (
            <>
              {!editing && !saved && (rule || error) && (
                <Pressable
                  accessibilityRole="button"
                  style={s.back}
                  onPress={start}
                >
                  <Text style={s.backLabel}>Simular partilha</Text>
                </Pressable>
              )}
              {editing && (
                <Text style={s.description}>
                  Simulação privada.{' '}
                  {owner && rule
                    ? 'Confira os nomes e percentuais antes de salvar.'
                    : 'As alterações ficam só nesta tela.'}
                </Text>
              )}
              {(saved || editing) &&
                ((saved || submitted) && typeof portions !== 'string' ? (
                  <>
                    {portions.map((p) => (
                      <View key={p.name} style={t.row}>
                        <View style={{ flex: 1, gap: 3 }}>
                          <Text style={s.label}>
                            {p.name} · {percentLabel(p.share)}
                          </Text>
                          <View style={t.track}>
                            <View
                              style={{
                                width: (p.share / 100 + '%') as `${number}%`,
                                height: 5,
                                backgroundColor: '#248059',
                              }}
                            />
                          </View>
                        </View>
                        <Text style={s.name}>{money(p.cents)}</Text>
                      </View>
                    ))}
                    <View
                      style={[
                        t.row,
                        { borderTopWidth: 1, borderColor: '#dde6e1' },
                      ]}
                    >
                      <Text style={[s.label, { flex: 1 }]}>Total</Text>
                      <Text style={s.name}>{money(result)}</Text>
                    </View>
                    {saved ? (
                      <Pressable
                        accessibilityRole="button"
                        style={s.back}
                        onPress={start}
                      >
                        <Text style={s.backLabel}>
                          {owner
                            ? 'Editar partilha'
                            : 'Simular outros percentuais'}
                        </Text>
                      </Pressable>
                    ) : (
                      <>
                        {owner && rule && !conflict && (
                          <>
                            <Text style={s.description}>
                              Ao salvar, todos com acesso à roça verão os nomes
                              e percentuais em qualquer período.
                            </Text>
                            <Pressable
                              accessibilityRole="button"
                              style={s.action}
                              disabled={busy}
                              onPress={save}
                            >
                              <Text style={s.actionLabel}>
                                {busy ? 'Salvando…' : 'Salvar partilha'}
                              </Text>
                            </Pressable>
                          </>
                        )}
                        {!conflict && (
                          <Pressable
                            accessibilityRole="button"
                            style={s.back}
                            disabled={busy}
                            onPress={() => setSubmitted(false)}
                          >
                            <Text style={s.backLabel}>Editar simulação</Text>
                          </Pressable>
                        )}
                      </>
                    )}
                  </>
                ) : (
                  <>
                    <View style={[t.row, { minHeight: 22 }]}>
                      <Text style={[s.label, { flex: 1 }]}>
                        Nome ou apelido
                      </Text>
                      <Text
                        style={[
                          s.label,
                          {
                            width: 78,
                            marginRight: people.length > 2 ? 40 : 0,
                          },
                        ]}
                      >
                        Parte (%)
                      </Text>
                    </View>
                    {people.map((p, i) => (
                      <View key={p.id} style={t.row}>
                        <TextInput
                          accessibilityLabel={'Nome da pessoa ' + (i + 1)}
                          style={[s.input, { flex: 1, minWidth: 0 }]}
                          maxLength={40}
                          value={p.name}
                          placeholder={'Pessoa ' + (i + 1)}
                          placeholderTextColor="#687a71"
                          onChangeText={(text) => update(p.id, 'name', text)}
                        />
                        <TextInput
                          accessibilityLabel={'Percentual da pessoa ' + (i + 1)}
                          keyboardType="decimal-pad"
                          style={[s.input, { width: 78 }]}
                          value={p.percent}
                          placeholder="%"
                          placeholderTextColor="#687a71"
                          onChangeText={(text) => {
                            const next = numericEdit(text, 'percent');
                            if (next !== null) update(p.id, 'percent', next);
                          }}
                        />
                        {people.length > 2 && (
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={'Remover pessoa ' + (i + 1)}
                            style={{
                              width: 32,
                              minHeight: 44,
                              justifyContent: 'center',
                              alignItems: 'center',
                            }}
                            onPress={() => {
                              setPeople(people.filter((x) => x.id !== p.id));
                              setSubmitted(false);
                            }}
                          >
                            <Feather name="x" color="#864539" size={20} />
                          </Pressable>
                        )}
                      </View>
                    ))}
                    <Pressable
                      accessibilityRole="button"
                      style={s.back}
                      onPress={() => {
                        setPeople([...people, person(next.current++)]);
                        setSubmitted(false);
                      }}
                    >
                      <Feather name="plus" color="#096342" size={18} />
                      <Text style={s.backLabel}>Adicionar pessoa</Text>
                    </Pressable>
                    {submitted && typeof portions === 'string' && (
                      <Text accessibilityRole="alert" style={s.error}>
                        {portions}
                      </Text>
                    )}
                    <Pressable
                      accessibilityRole="button"
                      style={[s.action, { marginTop: 0 }]}
                      onPress={() => setSubmitted(true)}
                    >
                      <Text style={s.actionLabel}>Calcular partilha</Text>
                    </Pressable>
                  </>
                ))}
            </>
          )}
          {editing && (
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              style={s.back}
              onPress={cancel}
            >
              <Text style={s.note}>
                {rule?.version || conflict
                  ? 'Voltar à partilha salva'
                  : 'Cancelar simulação'}
              </Text>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}
const t = StyleSheet.create({
  panel: {
    marginTop: 12,
    marginBottom: 12,
    borderRadius: 14,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: '#d5e5dc',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48 },
  body: { gap: 10, paddingBottom: 12 },
  track: {
    height: 5,
    borderRadius: 3,
    overflow: 'hidden',
    backgroundColor: '#e6eee9',
    marginTop: 4,
  },
});
