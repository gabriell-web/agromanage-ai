import { useEffect, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { createSeason, listSeasons, type Season } from './auth-api';
import { Movements } from './Movements';
import { CatalogField } from './CatalogField';
import { s } from './farm-styles';

type Props = Omit<Parameters<typeof Movements>[0], 'season' | 'picker'>;
export function Seasons(props: Props) {
  const { farm, expired, back } = props;
  const [legacy, setLegacy] = useState(false);
  const [items, setItems] = useState<Season[]>([]);
  const [selected, setSelected] = useState<number>();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState('');
  const [crop, setCrop] = useState('');
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const owner = farm.role === 'owner' && !farm.archivedAt;
  useEffect(() => {
    let active = true;
    listSeasons(farm.id)
      .then((rows) => {
        if (!active) return;
        if (!rows) return expired();
        if (rows === 'legacy') {
          setLegacy(true);
          return;
        }
        if (!rows.length) throw new Error('Nenhuma safra disponível.');
        setItems(rows);
        setSelected((n) => n ?? rows[0].number);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [farm.id, expired, reload]);
  const season = items.find((r) => r.number === selected);
  function choose(n: number) {
    setSelected(n);
    setOpen(false);
    setForm(false);
    setError('');
  }
  async function save() {
    if (busy || !owner) return;
    setBusy(true);
    setError('');
    try {
      const saved = await createSeason(farm.id, name.trim(), crop.trim());
      if (!saved) return expired();
      setItems((old) => [
        saved,
        ...old.filter((x) => x.number !== saved.number),
      ]);
      choose(saved.number);
      setReload((n) => n + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Confira as safras.');
    } finally {
      setBusy(false);
    }
  }
  if (legacy)
    return (
      <Movements
        {...props}
        picker={null}
        season={{ number: 1, name: 'Safra inicial', crop: farm.crop }}
      />
    );
  if (!season)
    return (
      <>
        <Pressable style={s.back} accessibilityRole="button" onPress={back}>
          <Feather name="arrow-left" size={18} color="#096342" />
          <Text style={s.backLabel}>Minhas roças</Text>
        </Pressable>
        <Text style={s.title}>{farm.name}</Text>
        <Text style={error ? s.error : s.note}>
          {error || 'Carregando safras…'}
        </Text>
        {!!error && (
          <Pressable
            style={s.back}
            accessibilityRole="button"
            onPress={() => {
              setError('');
              setReload((n) => n + 1);
            }}
          >
            <Text style={s.backLabel}>Atualizar</Text>
          </Pressable>
        )}
      </>
    );
  const picker = (
    <View style={s.farmSection}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={'Selecionar safra, ' + season.name}
        accessibilityState={{ expanded: open }}
        disabled={busy}
        style={s.sectionHeading}
        onPress={() => {
          setError('');
          setForm(false);
          setOpen(!open);
          if (!open) setReload((n) => n + 1);
        }}
      >
        <Feather name="layers" size={18} color="#096342" />
        <Text style={[s.sectionTitle, { flex: 1 }]}>{season.name}</Text>
        <Feather
          name={open ? 'chevron-up' : 'chevron-down'}
          color="#096342"
          size={18}
        />
      </Pressable>
      {open && (
        <View style={{ paddingHorizontal: 14, paddingVertical: 8, gap: 5 }}>
          {form && owner ? (
            <>
              <Text style={s.label}>Nome da safra</Text>
              <TextInput
                style={s.input}
                accessibilityLabel="Nome da safra"
                placeholder="Ex. Feijão de inverno 2026"
                value={name}
                maxLength={80}
                onChangeText={setName}
                editable={!busy}
              />
              <CatalogField
                kind="crop"
                label="Cultura da safra"
                value={crop}
                history={items.map((x) => x.crop)}
                disabled={busy}
                onSelect={(v) => {
                  setCrop(v);
                  setError('');
                }}
              />
              <Pressable
                accessibilityRole="button"
                disabled={busy || !name.trim() || !crop.trim()}
                style={[
                  s.action,
                  { opacity: name.trim() && crop.trim() ? 1 : 0.55 },
                ]}
                onPress={save}
              >
                <Text style={s.actionLabel}>
                  {busy ? 'Salvando…' : 'Criar safra'}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                style={s.back}
                disabled={busy}
                onPress={() => {
                  setForm(false);
                  setError('');
                }}
              >
                <Text style={s.backLabel}>Cancelar</Text>
              </Pressable>
            </>
          ) : (
            <>
              {items.map((item) => (
                <Pressable
                  key={item.number}
                  accessibilityRole="button"
                  accessibilityState={{ selected: item.number === selected }}
                  onPress={() => choose(item.number)}
                  style={[
                    s.farmItem,
                    { paddingHorizontal: 0, paddingVertical: 10 },
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={s.label}>{item.name}</Text>
                    <Text style={s.description}>{item.crop}</Text>
                  </View>
                  {item.number === selected && (
                    <Feather name="check" color="#096342" size={20} />
                  )}
                </Pressable>
              ))}
              {owner && (
                <Pressable
                  accessibilityRole="button"
                  style={s.back}
                  onPress={() => {
                    setName('');
                    setCrop(farm.crop);
                    setError('');
                    setForm(true);
                  }}
                >
                  <Feather name="plus" color="#096342" size={18} />
                  <Text style={s.backLabel}>Nova safra</Text>
                </Pressable>
              )}
            </>
          )}
          {!!error && (
            <Text accessibilityRole="alert" style={s.error}>
              {error}
            </Text>
          )}
        </View>
      )}
    </View>
  );
  return (
    <Movements key={season.number} {...props} season={season} picker={picker} />
  );
}
