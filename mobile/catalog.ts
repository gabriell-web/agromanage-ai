export type Library = 'municipality' | 'crop' | 'despesa' | 'receita' | 'buyer';

// Practical names for the form. Variants and local names are also accepted.
export const crops = [
  'Feijão',
  'Milho',
  'Mandioca',
  'Melancia',
  'Cebola',
  'Tomate',
  'Manga',
  'Uva',
  'Banana',
  'Arroz',
  'Soja',
  'Café',
  'Abacate',
  'Abacaxi',
  'Abóbora',
  'Abobrinha',
  'Açaí',
  'Acelga',
  'Acerola',
  'Agrião',
  'Alcachofra',
  'Alecrim',
  'Alface',
  'Alfafa',
  'Algodão',
  'Alho',
  'Alho-poró',
  'Almeirão',
  'Ameixa',
  'Amendoim',
  'Amora',
  'Araticum',
  'Aspargo',
  'Atemoia',
  'Aveia',
  'Azeitona',
  'Bacaba',
  'Bacuri',
  'Batata-doce',
  'Batata-inglesa',
  'Berinjela',
  'Beterraba',
  'Brócolis',
  'Bucha vegetal',
  'Cacau',
  'Café arábica',
  'Café conilon',
  'Cajá',
  'Caju',
  'Cana-de-açúcar',
  'Canola',
  'Caqui',
  'Cará',
  'Carambola',
  'Castanha-do-pará',
  'Cebolinha',
  'Cenoura',
  'Centeio',
  'Cevada',
  'Chia',
  'Chicória',
  'Chuchu',
  'Coco',
  'Coentro',
  'Couve',
  'Couve-flor',
  'Cumaru',
  'Cupuaçu',
  'Dendê',
  'Erva-mate',
  'Ervilha',
  'Espinafre',
  'Eucalipto',
  'Fava',
  'Feijão-carioca',
  'Feijão-caupi',
  'Feijão-preto',
  'Feijão-verde',
  'Feijão-vagem',
  'Figo',
  'Gengibre',
  'Gergelim',
  'Girassol',
  'Goiaba',
  'Grão-de-bico',
  'Graviola',
  'Guaraná',
  'Hortelã',
  'Inhame',
  'Jabuticaba',
  'Jiló',
  'Laranja',
  'Lentilha',
  'Limão',
  'Maçã',
  'Mamão',
  'Mamona',
  'Mandioca de mesa',
  'Mandioquinha',
  'Manjericão',
  'Maracujá',
  'Maxixe',
  'Melão',
  'Milho-verde',
  'Milheto',
  'Morango',
  'Mostarda',
  'Nabo',
  'Palma forrageira',
  'Palmito',
  'Pepino',
  'Pera',
  'Pêssego',
  'Pimenta',
  'Pimenta-do-reino',
  'Pimentão',
  'Pinha',
  'Pitaya',
  'Quiabo',
  'Rabanete',
  'Repolho',
  'Romã',
  'Rúcula',
  'Salsa',
  'Seringueira',
  'Sorgo',
  'Tangerina',
  'Trigo',
  'Urucum',
];
const defaults = {
  crop: crops,
  despesa: [
    'Insumos',
    'Sementes',
    'Fertilizantes',
    'Mão de obra',
    'Maquinário',
    'Transporte',
    'Irrigação',
    'Energia elétrica',
    'Água',
    'Mudas',
    'Defensivos',
    'Combustível',
    'Manutenção',
    'Embalagens',
    'Arrendamento',
    'Assistência técnica',
    'Aluguel de máquinas',
    'Análise de solo',
    'Preparo do solo',
    'Colheita',
    'Armazenamento',
    'Ferramentas',
    'Impostos e taxas',
  ],
  receita: [
    'Outra receita',
    'Prestação de serviços',
    'Aluguel de máquinas',
    'Arrendamento',
    'Reembolso',
    'Indenização',
    'Subsídio',
  ],
  buyer: [],
};
const synonyms: Partial<Record<Library, Record<string, string[]>>> = {
  crop: {
    Mandioca: ['aipim', 'macaxeira'],
    'Mandioca de mesa': ['macaxeira de mesa', 'aipim de mesa'],
    'Feijão-caupi': [
      'feijão de corda',
      'feijão fradinho',
      'feijão macassar',
      'feijão de macassar',
    ],
    Abóbora: ['jerimum'],
    Tangerina: ['mexerica', 'bergamota'],
    Pinha: ['fruta do conde', 'ata'],
    Mandioquinha: ['batata baroa'],
    'Batata-inglesa': ['batata comum'],
    Milho: ['milho em grão'],
  },
  despesa: {
    Fertilizantes: ['adubo', 'adubação'],
    'Mão de obra': ['diária', 'diarista', 'salário'],
    Defensivos: ['agrotóxico', 'inseticida', 'herbicida'],
    Transporte: ['frete'],
    Combustível: ['diesel', 'gasolina'],
    'Energia elétrica': ['luz'],
    Maquinário: ['trator', 'máquina'],
    Manutenção: ['conserto', 'reparo'],
  },
};
export function clean(value: string) {
  return value.trim().replace(/\s+/g, ' ');
}
export function key(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}
export type Choice = {
  value: string;
  name: string;
  uf?: string;
  aliases: string[];
  recent?: boolean;
};
export function cities(names: string[]): Choice[] {
  return names.map((value) => ({
    value,
    name: key(value.slice(0, -5)),
    uf: value.slice(-2).toLowerCase(),
    aliases: [],
  }));
}
export function choices(
  kind: Exclude<Library, 'municipality'>,
  history: string[] = [],
): Choice[] {
  const catalog = new Map<string, Choice>();
  for (const value of defaults[kind]) {
    catalog.set(key(value), {
      value,
      name: key(value),
      aliases: synonyms[kind]?.[value]?.map(key) ?? [],
    });
  }
  const recent = new Map<string, Choice>();
  for (const value of history) {
    const name = key(value);
    if (!name || recent.has(name) || (kind === 'receita' && name === 'venda'))
      continue;
    const known = catalog.get(name);
    recent.set(name, {
      value: known?.value ?? value,
      name,
      aliases: known?.aliases ?? [],
      recent: true,
    });
    catalog.delete(name);
  }
  return [...recent.values(), ...catalog.values()];
}

// One inserted, deleted or replaced letter, or a pair in reversed order.
// Never select a spelling suggestion automatically.
function near(a: string, b: string): boolean {
  if (a.length < 4 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length !== b.length)
    return a.length > b.length
      ? a.slice(i + 1) === b.slice(i)
      : b.slice(i + 1) === a.slice(i);
  return (
    a.slice(i + 1) === b.slice(i + 1) ||
    (a[i] === b[i + 1] &&
      a[i + 1] === b[i] &&
      a.slice(i + 2) === b.slice(i + 2))
  );
}
export function matches(options: Choice[], text: string) {
  const q = key(text);
  if (!q) return { items: options, approximate: false };
  if (options[0]?.uf && q.length === 2) {
    const state = options.filter((o) => o.uf === q);
    if (state.length) return { items: state, approximate: false };
  }
  const groups: Choice[][] = [[], [], [], [], []];
  const parts = q.split(' ');
  for (const item of options) {
    const { name, uf, aliases } = item;
    const nameAndState = uf ? name + ' ' + uf : name;
    if (name === q || nameAndState === q) groups[0].push(item);
    else if (aliases.includes(q) || nameAndState.startsWith(q))
      groups[1].push(item);
    else if (
      (' ' + nameAndState).includes(' ' + q) ||
      aliases.some((a) => a.startsWith(q))
    )
      groups[2].push(item);
    else if (
      parts.length > 1 &&
      parts.every((p) => (' ' + nameAndState).includes(' ' + p))
    )
      groups[3].push(item);
    else if (name.includes(q) || aliases.some((a) => a.includes(q)) || uf === q)
      groups[4].push(item);
  }
  const items = groups.flat();
  if (items.length || q.length < 4) return { items, approximate: false };
  const similar = options.filter(
    (o) => near(q, o.name) || o.aliases.some((a) => near(q, a)),
  );
  return { items: similar, approximate: similar.length > 0 };
}
export function customName(kind: Library, query: string, options: Choice[]) {
  const value = clean(query);
  const name = key(value);
  if (
    kind === 'municipality' ||
    !name ||
    (kind === 'receita' && name === 'venda')
  )
    return null;
  return options.some((item) => item.name === name) ? null : value;
}
