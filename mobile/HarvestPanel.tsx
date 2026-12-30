import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { s } from './farm-styles';
import { money } from './FinancialSummary';
import { inPeriod, type Period } from './money';
import {
  listSales,
  type Sale,
  type StockRecord,
  type Production,
  type Movement,
} from './auth-api';
import { kg, reasons, ProductionForm, type Mode } from './ProductionForm';
import { packages, grams, type Harvest } from './harvest';

const display = (d: string) => d.split('-').reverse().join('/');
const row = {
  flexDirection: 'row',
  alignItems: 'center',
  gap: 7,
  flexWrap: 'wrap',
} as const;
const label = (r: Harvest) =>
  (r.quantityMilli / 1000).toLocaleString('pt-BR', {
    maximumFractionDigits: 3,
  }) +
  ' ' +
  r.unit +
  (r.quantityMilli > 1000 && r.unitGrams ? 's' : '');
const balance = (r: Sale) =>
  r.receivedCents === null ? null : r.amountCents - r.receivedCents;
type ViewName = 'stock' | 'pending' | 'journal' | 'more';
function SaleDetails({
  sale: r,
  receive,
}: {
  sale: Sale;
  receive?: (r: Sale) => void;
}) {
  const left = balance(r);
  return (
    <View style={{ gap: 5 }}>
      <Text style={s.label}>
        {label(r)} × {money(r.priceCents)} · {money(r.amountCents)}
      </Text>
      {r.unitGrams !== null && !r.harvestId && (
        <Text style={s.note}>
          {kg(r.unitGrams)} por {r.unit}
        </Text>
      )}
      {r.confirmedShortage && (
        <Text style={s.description}>Venda confirmada com falta de estoque</Text>
      )}
      {!!r.buyer && <Text style={s.note}>{r.buyer}</Text>}
      {left === null ? (
        <Text style={s.note}>Pagamento a conferir</Text>
      ) : (
        <>
          {!!r.initialReceivedCents && (
            <Text style={s.note}>
              Na hora · {money(r.initialReceivedCents)}
            </Text>
          )}
          {r.receipts.map((p) => (
            <Text key={p.id} style={s.note}>
              {display(p.date)} · + {money(p.amountCents)}
              {p.authorName ? ' · ' + p.authorName : ''}
            </Text>
          ))}
          <Text style={[s.label, { color: left ? '#865109' : '#096342' }]}>
            {left
              ? 'A receber · ' +
                money(left) +
                (r.dueDate ? ' até ' + display(r.dueDate) : '')
              : 'Recebido · ' + money(r.amountCents)}
          </Text>
          {left > 0 && receive && (
            <Pressable
              accessibilityRole="button"
              onPress={() => receive(r)}
              style={s.back}
            >
              <Text style={s.backLabel}>Registrar recebimento</Text>
            </Pressable>
          )}
        </>
      )}
    </View>
  );
}
function History({
  data,
  rows,
  period,
  stock,
  receive,
}: {
  data: Production;
  rows: Movement[];
  period: Period;
  stock: boolean;
  receive?: (r: Sale) => void;
}) {
  const [expanded, setExpanded] = useState('');
  const linked = new Map(
    data.sales.filter((r) => r.harvestId).map((r) => [r.harvestId, r]),
  );
  type Item = {
    id: string;
    date: string;
    title: string;
    author?: string | null;
    h?: StockRecord;
    sale?: Sale;
    movement?: Movement;
  };
  const events: Item[] = data.harvests.map((h) => {
    const sale = linked.get(h.id);
    return {
      id: h.id,
      date: h.date,
      author: h.authorName,
      title:
        (h.kind === 'colheita' ? 'Colheu ' : reasons[h.kind] + ' · ') +
        label(h) +
        (sale ? ' · Vendeu ' + label(sale) : ''),
      sale,
      h,
    };
  });
  for (const sale of data.sales)
    if (!sale.harvestId)
      events.push({
        id: sale.id,
        date: sale.date,
        author: sale.authorName,
        title: 'Vendeu ' + label(sale),
        sale,
      });
  if (!stock)
    for (const m of rows)
      if (!m.id.startsWith('sale_'))
        events.push({
          id: m.id,
          date: m.date,
          title: m.category + ' · ' + money(m.amountCents),
          author: m.authorName,
          movement: m,
        });
  const visible = events
    .filter((e) => stock || inPeriod(e.date, period))
    .sort((a, b) => b.date.localeCompare(a.date));
  return (
    <>
      {stock && (
        <Text style={s.label}>Estoque da safra · {kg(data.stock)}</Text>
      )}
      {!stock && (
        <View style={row}>
          <Text style={s.description}>
            Colhido ·{' '}
            {kg(
              visible.reduce(
                (n, e) => n + (e.h?.kind === 'colheita' ? grams(e.h) : 0),
                0,
              ),
            )}
          </Text>
          <Text style={s.description}>
            Vendido ·{' '}
            {kg(visible.reduce((n, e) => n + (e.sale ? grams(e.sale) : 0), 0))}
          </Text>
        </View>
      )}
      {!visible.length && <Text style={s.note}>Nenhum registro.</Text>}
      {visible.map(({ id, date, title, author, h, sale, movement }) => {
        const delta =
          (h ? (h.kind === 'colheita' ? 1 : -1) * grams(h) : 0) -
          (sale ? grams(sale) : 0);
        return (
          <View key={id} style={s.row}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: id === expanded }}
              onPress={() => setExpanded(id === expanded ? '' : id)}
              style={row}
            >
              <View style={{ flex: 1 }}>
                <Text style={s.label}>{title}</Text>
                <Text style={s.description}>
                  {display(date)}
                  {author ? ' · ' + author : ''}
                </Text>
              </View>
              {stock && (
                <Text
                  style={[
                    s.label,
                    { color: delta < 0 ? '#963a22' : '#096342' },
                  ]}
                >
                  {delta > 0 ? '+' : ''}
                  {kg(delta)}
                </Text>
              )}
              <Feather
                name={id === expanded ? 'chevron-up' : 'chevron-down'}
                size={16}
                color="#096342"
              />
            </Pressable>
            {id === expanded && (
              <>
                {h && (
                  <Text style={s.note}>
                    {sale ? 'Guardou ' + kg(delta) : kg(grams(h))}
                    {h.unitGrams
                      ? ' · ' + kg(h.unitGrams) + ' por ' + h.unit
                      : ''}
                    {h.reason ? ' · ' + h.reason : ''}
                  </Text>
                )}
                {sale && <SaleDetails sale={sale} receive={receive} />}
                {movement && (
                  <Text style={s.note}>
                    {movement.description || movement.type}
                    {movement.history.length ? ' · Corrigido' : ''}
                  </Text>
                )}
              </>
            )}
          </View>
        );
      })}
    </>
  );
}

export function HarvestPanel({
  id,
  season,
  canCreate,
  expired,
  period,
  rows,
  open,
  refresh,
}: {
  id: string;
  season: number;
  canCreate: boolean;
  expired: () => void;
  period: Period;
  rows: Movement[];
  open: (type: 'receita' | 'despesa') => void;
  refresh: () => void;
}) {
  const [data, setData] = useState<Production | null>(null),
    [error, setError] = useState('');
  const [view, setView] = useState<ViewName | null>(null),
    [form, setForm] = useState<Mode | null>(null),
    [note, setNote] = useState('');
  const [reload, retry] = useState(0);
  useEffect(() => {
    let active = true;
    listSales(id, season)
      .then((items) => {
        if (!active) return;
        if (!items) return expired();
        if (!items.harvests)
          throw new Error('Aguardando atualização da produção.');
        setData(items);
        setError('');
      })
      .catch((e) => {
        if (active)
          setError(e.message || 'Não foi possível atualizar a produção.');
      });
    return () => {
      active = false;
    };
  }, [id, season, rows, reload, expired]);
  function start(mode: Mode) {
    setNote('');
    setForm(mode);
  }
  function toggle(name: ViewName) {
    setView(view === name ? null : name);
    setNote('');
  }
  const pending = data?.sales.filter((r) => balance(r)! > 0) ?? [];
  const unknown = data?.sales.filter((r) => r.receivedCents === null) ?? [];
  const due = pending.reduce((n, r) => n + balance(r)!, 0);
  const receive = canCreate ? (r: Sale) => start(r) : undefined;
  const actions = [
    ['Colhi', 'package', '#096342', '#e8f5ec'],
    ['Vendi', 'shopping-bag', '#155d83', '#ecf4fb'],
    ['Gastei', 'arrow-up-right', '#963a22', '#fcf0e9'],
    ['Mais', 'more-horizontal', '#40544a', '#f0f3f1'],
  ] as const;
  const card = (
    v: 'stock' | 'pending',
    title: string,
    value: string,
    color: string,
  ) => (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded: view === v }}
      onPress={() => toggle(v)}
      style={{
        flexGrow: 1,
        flexBasis: 125,
        gap: 5,
        padding: 12,
        borderRadius: 13,
        borderColor: view === v ? color : '#dce6df',
        borderWidth: 1,
        backgroundColor: '#fff',
      }}
    >
      <View style={[row, { justifyContent: 'space-between' }]}>
        <Text style={s.description}>{title}</Text>
        <Feather
          name={view === v ? 'chevron-up' : 'chevron-down'}
          size={15}
          color={color}
        />
      </View>
      <Text style={[s.name, { color }]}>{value}</Text>
      {v === 'stock' &&
        data &&
        packages(data.stock, [...data.harvests, ...data.sales]) && (
          <Text style={s.description}>
            {packages(data.stock, [...data.harvests, ...data.sales])}
          </Text>
        )}
      {v === 'pending' && pending.length > 0 && (
        <Text style={s.description}>
          {pending.length === 1 ? '1 venda' : pending.length + ' vendas'}
        </Text>
      )}
    </Pressable>
  );
  return (
    <View style={{ gap: 10, marginTop: 8, marginBottom: 20 }}>
      {!!error && (
        <Pressable
          accessibilityRole="button"
          onPress={() => retry((n) => n + 1)}
        >
          <Text style={s.error}>{error} Tentar novamente</Text>
        </Pressable>
      )}
      {form && data && canCreate ? (
        <ProductionForm
          mode={form}
          id={id}
          season={season}
          data={data}
          expired={expired}
          close={() => setForm(null)}
          saved={(message, day) => {
            setNote(
              message +
                (inPeriod(day, period) ? '' : ' Fora do período filtrado.'),
            );
            setForm(null);
            setView(null);
            refresh();
          }}
        />
      ) : (
        <>
          {data && (
            <>
              <View style={[row, { justifyContent: 'space-between' }]}>
                <Text style={s.label}>Safra inteira</Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => toggle('journal')}
                  style={s.back}
                >
                  <Feather name="book-open" size={16} color="#096342" />
                  <Text style={s.backLabel}>Diário da safra</Text>
                </Pressable>
              </View>
              <View style={[row, { alignItems: 'stretch' }]}>
                {card(
                  'stock',
                  'Em estoque',
                  kg(data.stock),
                  data.stock < 0 ? '#963a22' : '#096342',
                )}
                {card(
                  'pending',
                  unknown.length ? 'A receber*' : 'A receber',
                  data.legacy
                    ? 'Indisponível'
                    : unknown.length && !pending.length
                      ? 'A conferir'
                      : money(due),
                  '#865109',
                )}
              </View>
              {data.legacy && (
                <Text style={s.description}>
                  Até atualizar o banco, registre colheitas e vendas
                  separadamente. Pagamentos ficam a conferir.
                </Text>
              )}
              {!!unknown.length && (
                <Text style={s.description}>
                  * {unknown.length}{' '}
                  {unknown.length === 1
                    ? 'venda a conferir'
                    : 'vendas a conferir'}{' '}
                  fora da soma.
                </Text>
              )}
              {data.stock < 0 && (
                <Text style={s.error}>
                  Faltam {kg(-data.stock)} no estoque. Confira o diário.
                </Text>
              )}
            </>
          )}
          {canCreate && (
            <View style={[row, { gap: 5 }]}>
              {actions.map(([name, icon, color, backgroundColor]) => (
                <Pressable
                  accessibilityRole="button"
                  key={name}
                  disabled={!data && (name === 'Colhi' || name === 'Vendi')}
                  onPress={() =>
                    name === 'Gastei'
                      ? open('despesa')
                      : name === 'Mais'
                        ? toggle('more')
                        : start(name)
                  }
                  style={{
                    backgroundColor,
                    borderRadius: 11,
                    paddingVertical: 12,
                    alignItems: 'center',
                    flex: 1,
                    gap: 6,
                    opacity:
                      !data && ['Colhi', 'Vendi'].includes(name) ? 0.5 : 1,
                  }}
                >
                  <Feather name={icon} size={19} color={color} />
                  <Text style={[s.label, { color, fontSize: 14 }]}>{name}</Text>
                </Pressable>
              ))}
            </View>
          )}
          {!!note && (
            <Text accessibilityRole="alert" style={s.backLabel}>
              {note}
            </Text>
          )}
          {view && (
            <View
              style={[s.farmSection, { padding: 13, gap: 5, marginBottom: 0 }]}
            >
              <View style={[row, { justifyContent: 'space-between' }]}>
                <Text style={s.label}>
                  {
                    {
                      journal: 'Diário da safra',
                      more: 'Mais opções',
                      pending: 'Recebimentos',
                      stock: 'Movimentações',
                    }[view]
                  }
                </Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setView(null)}
                  style={s.back}
                >
                  <Text style={s.backLabel}>Fechar</Text>
                </Pressable>
              </View>
              {view === 'more' && canCreate && (
                <>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => open('receita')}
                    style={s.back}
                  >
                    <Text style={s.backLabel}>Outra receita</Text>
                  </Pressable>
                  {data && !data.legacy && (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => start('Saída sem venda')}
                      style={s.back}
                    >
                      <Text style={s.backLabel}>Saída sem venda</Text>
                    </Pressable>
                  )}
                </>
              )}
              {data && view === 'pending' && (
                <>
                  {!pending.length && !unknown.length && (
                    <Text style={s.note}>Nenhum pagamento pendente.</Text>
                  )}
                  {[...pending, ...unknown].map((r) => (
                    <View style={s.row} key={r.id}>
                      <Text style={s.note}>Venda · {display(r.date)}</Text>
                      <SaleDetails sale={r} receive={receive} />
                    </View>
                  ))}
                </>
              )}
              {data && (view === 'journal' || view === 'stock') && (
                <History
                  key={view}
                  data={data}
                  stock={view === 'stock'}
                  period={period}
                  rows={rows}
                  receive={receive}
                />
              )}
            </View>
          )}
        </>
      )}
    </View>
  );
}
