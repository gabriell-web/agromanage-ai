import { useEffect, useState } from 'react';
import { AppState, Text, Pressable, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { getOverview, type OverviewFarm, type Farm } from './auth-api';
import { PeriodFilter } from './PeriodFilter';
import { ExpenseBreakdown, Summary, money } from './FinancialSummary';
import { summarizeFarms, type Period } from './money';
import { s } from './farm-styles';

export function FarmOverview({
  back,
  select,
  expired,
  period,
  change,
  archived,
  toggle,
}: {
  back: () => void;
  select: (farm: Farm) => void;
  expired: () => void;
  period: Period;
  change: (p: Period) => void;
  archived: boolean;
  toggle: () => void;
}) {
  const [rows, setRows] = useState<OverviewFarm[] | null>(null);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true,
      loading = false;
    async function refresh() {
      if (loading) return;
      loading = true;
      try {
        const data = await getOverview();
        if (!active) return;
        if (!data) return expired();
        setRows(data);
        setError(false);
      } catch {
        if (active) {
          setRows(null);
          setError(true);
        }
      } finally {
        loading = false;
      }
    }
    void refresh();
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') void refresh();
    }, 30000);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh();
    });
    return () => {
      active = false;
      clearInterval(timer);
      sub.remove();
    };
  }, [expired, retry]);
  const { entries, own, shared } = summarizeFarms(rows ?? [], period, archived);
  function list(items: typeof own) {
    return items.map(({ farm, entries, result }) => (
      <Pressable
        accessibilityRole="button"
        key={farm.id}
        onPress={() => select(farm)}
        style={[s.farmItem, { borderTopWidth: 1, paddingHorizontal: 0 }]}
      >
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={s.label}>{farm.name}</Text>
          <Text style={s.description}>
            {farm.crop}
            {farm.role === 'owner'
              ? ''
              : farm.role === 'reader'
                ? ' · Leitor'
                : ' · Colaborador'}
            {farm.archivedAt ? ' · Arquivada' : ''}
          </Text>
        </View>
        <Text
          style={[
            s.label,
            { maxWidth: '48%', color: result < 0 ? '#963a22' : '#163f32' },
          ]}
        >
          {entries.length ? money(result) : 'Sem lançamentos'}
        </Text>
        <Feather name="chevron-right" size={18} color="#096342" />
      </Pressable>
    ));
  }
  return (
    <>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Pressable accessibilityRole="button" style={s.back} onPress={back}>
          <Feather name="arrow-left" size={18} color="#096342" />
          <Text style={s.backLabel}>Minhas roças</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Atualizar painel"
          style={[s.back, { padding: 10 }]}
          onPress={() => {
            setError(false);
            setRows(null);
            setRetry((n) => n + 1);
          }}
        >
          <Feather name="refresh-cw" size={18} color="#096342" />
        </Pressable>
      </View>
      <Text accessibilityRole="header" style={s.title}>
        Painel geral
      </Text>
      <PeriodFilter period={period} onChange={change} />
      {!rows ? (
        <Text accessibilityRole="alert" style={error ? s.error : s.note}>
          {error
            ? 'Não foi possível carregar os dados. Atualize o painel.'
            : 'Carregando painel…'}
        </Text>
      ) : (
        <>
          {rows.some((f) => !!f.archivedAt) && (
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: archived }}
              onPress={toggle}
              style={s.back}
            >
              <Feather
                name={archived ? 'check-square' : 'square'}
                size={18}
                color="#096342"
              />
              <Text style={s.backLabel}>Incluir arquivadas</Text>
            </Pressable>
          )}
          <Text
            accessibilityRole="header"
            style={[s.name, { marginBottom: 10 }]}
          >
            Roças próprias ({own.length})
          </Text>
          {own.length ? (
            <>
              <Summary rows={entries} />
              <ExpenseBreakdown rows={entries} />
              <Text
                accessibilityRole="header"
                style={[s.name, { marginBottom: 12 }]}
              >
                Resultado por roça
              </Text>
              {list(own)}
            </>
          ) : (
            <Text style={s.note}>Nenhuma roça própria nesta seleção.</Text>
          )}
          {!!shared.length && (
            <View style={{ marginTop: 18, gap: 8 }}>
              <Text accessibilityRole="header" style={s.name}>
                Compartilhadas comigo
              </Text>
              <Text style={s.note}>
                Valores da roça inteira, fora do total das próprias.
              </Text>
              {list(shared)}
            </View>
          )}
        </>
      )}
    </>
  );
}
