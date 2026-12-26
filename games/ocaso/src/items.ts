// Objetos, piezas de construcción y recetas. Solo datos y cuentas, sin estado.
export const ITEMS = {
  madera: 'Madera', piedra: 'Piedra', fibra: 'Fibra', hierro: 'Hierro', cuero: 'Cuero',
  higo: 'Higos', carne: 'Carne cruda', asado: 'Carne asada', guiso: 'Guiso',
} as const;
export type Item = keyof typeof ITEMS;
export type Bag = Partial<Record<Item, number>>;
export const isItem = (k: unknown): k is Item => typeof k === 'string' && Object.hasOwn(ITEMS, k);

/** Lo que se puede comer: cura al momento y sube los máximos durante `time` segundos. */
export const FOOD: Partial<Record<Item, { heal: number; hp: number; st: number; time: number }>> = {
  higo: { heal: 12, hp: 10, st: 0, time: 240 },
  asado: { heal: 30, hp: 30, st: 10, time: 600 },
  guiso: { heal: 45, hp: 35, st: 40, time: 900 },
};
export const MAX_FOOD = 2; // comidas distintas a la vez

export const has = (bag: Bag, cost: Bag) => Object.entries(cost).every(([k, n]) => (bag[k as Item] ?? 0) >= n);
export function give(bag: Bag, k: Item, n: number) {
  const left = (bag[k] ?? 0) + n;
  if (left > 0) bag[k] = left;
  else delete bag[k];
}
export function move(from: Bag, to: Bag) {
  for (const [k, n] of Object.entries(from)) { give(to, k as Item, n); delete from[k as Item]; }
}
export function pay(bag: Bag, cost: Bag) {
  for (const [k, n] of Object.entries(cost)) give(bag, k as Item, -n);
}

/** Dónde encaja cada pieza: ocupa una celda (suelo, techo, mueble) o el borde entre dos. */
export type Slot = 'suelo' | 'techo' | 'mueble' | 'borde';
export type PieceInfo = { name: string; slot: Slot; cost: Bag; /** Aguante; sin él, los enemigos no la atacan. */ hp?: number; r?: number; use?: string; note: string };
export const PIECES = {
  suelo: { name: 'Suelo', slot: 'suelo', cost: { madera: 2 }, note: 'Tarima de madera.' },
  muro: { name: 'Muro', slot: 'borde', hp: 140, cost: { madera: 3, piedra: 1 }, note: 'Cierra el paso. Aguanta un buen rato.' },
  puerta: { name: 'Puerta', slot: 'borde', hp: 110, cost: { madera: 5 }, note: 'Se abre sola para vosotros, no para ellos.' },
  tejado: { name: 'Tejado', slot: 'techo', cost: { madera: 2, fibra: 2 }, note: 'Se apoya en un muro o en otro tejado.' },
  estacas: { name: 'Estacas', slot: 'borde', hp: 90, cost: { madera: 3 }, note: 'Baja: se dispara por encima y pincha a quien la golpea.' },
  antorcha: { name: 'Antorcha', slot: 'mueble', hp: 30, cost: { madera: 1, fibra: 1 }, r: 0.16, note: 'Da luz.' },
  taller: { name: 'Taller', slot: 'mueble', hp: 120, cost: { madera: 10, piedra: 4 }, r: 0.8, use: 'Usar el taller', note: 'Para hacer y mejorar armas.' },
  hoguera: { name: 'Hoguera', slot: 'mueble', hp: 100, cost: { piedra: 5, madera: 3 }, r: 0.6, use: 'Cocinar', note: 'Para cocinar.' },
  cofre: { name: 'Cofre', slot: 'mueble', hp: 160, cost: { madera: 8 }, r: 0.55, use: 'Abrir el cofre', note: 'Lo guardado no se pierde al caer.' },
  cama: { name: 'Cama', slot: 'mueble', hp: 70, cost: { madera: 6, fibra: 6 }, r: 0.75, use: 'Usar la cama', note: 'Vuelves aquí al caer. De noche, duermes.' },
} satisfies Record<string, PieceInfo>;
export type Piece = keyof typeof PIECES;
export const PIECE_LIST = Object.keys(PIECES) as Piece[];
export const pieceInfo = (k: Piece): PieceInfo => PIECES[k];
export const isPiece = (k: unknown): k is Piece => typeof k === 'string' && Object.hasOwn(PIECES, k);

export const MAX_LEVEL = 3;
export const POWER = [0, 1, 1.3, 1.65]; // daño según el nivel del arma
export const ARMOR = [1, 0.8, 0.65]; // parte del daño que pasa

/** Herramientas, en el orden de sus ranuras. No ocupan sitio en la bolsa y se usan solas. */
export const TOOLS = [{ id: 'hacha', name: 'Hacha', use: 'Árboles y plantas' }, { id: 'pico', name: 'Pico', use: 'Piedra y hierro' }] as const;
export const TOOL_SPEED = [0, 1, 1.45, 2.1];
const TOOL_COSTS: (Bag | null)[][] = [
  [null, { madera: 3, piedra: 2 }, { hierro: 3, madera: 6 }, { hierro: 8, cuero: 4 }],
  [null, { madera: 3, piedra: 3 }, { hierro: 4, madera: 6 }, { hierro: 9, cuero: 4 }],
];

type Gear = { up: number[]; armor: number; tools: number[] };
export type Station = 'taller' | 'hoguera' | 'mano';
export type Recipe = { id: string; name: string; note: string; icon: string; cost: Bag | null };
const WEAPON_COSTS: (Bag | null)[][] = [
  [null, null, { hierro: 4, cuero: 2 }, { hierro: 10, cuero: 5 }],
  [null, { madera: 8, cuero: 2, hierro: 1 }, { hierro: 5, madera: 6 }, { hierro: 11, cuero: 4 }],
  [null, { madera: 10, fibra: 8, cuero: 2 }, { madera: 12, cuero: 4, hierro: 3 }, { hierro: 8, cuero: 8 }],
];
const WEAPON_IDS = ['gladius', 'lanza', 'arco'];
const WEAPON_NAMES = ['Gladius', 'Lanza', 'Arco'];
const ROMAN = ['', 'I', 'II', 'III'];

function toolRecipe(p: Gear, i: number): Recipe {
  const { id, name, use } = TOOLS[i], next = p.tools[i] + 1, max = next > MAX_LEVEL;
  return {
    id, icon: id, cost: max ? null : TOOL_COSTS[i][next], name: next === 1 ? name : `${name} ${ROMAN[Math.min(next, MAX_LEVEL)]}`,
    note: max ? 'Al máximo' : next === 1 ? `${use}` : `${Math.round((TOOL_SPEED[next] / TOOL_SPEED[next - 1] - 1) * 100)} % más rápido y +1 por recurso`,
  };
}
/** Recetas de una estación para un jugador; `mano`: sin estación, las primeras herramientas. Sin `cost`, ya está al máximo. */
export function recipes(at: Station, p: Gear): Recipe[] {
  if (at === 'mano') return TOOLS.flatMap((_, i) => (p.tools[i] ? [] : [toolRecipe(p, i)]));
  if (at === 'hoguera') return [
    { id: 'asado', name: 'Carne asada', note: '+30 de vida y +10 de energía durante 10 min', icon: 'asado', cost: { carne: 1 } },
    { id: 'guiso', name: 'Guiso', note: '+35 de vida y +40 de energía durante 15 min', icon: 'guiso', cost: { carne: 2, higo: 2 } },
  ];
  return [
    ...WEAPON_IDS.map((id, w): Recipe => {
      const next = p.up[w] + 1, max = next > MAX_LEVEL;
      return {
        id, icon: id, cost: max ? null : WEAPON_COSTS[w][next],
        name: max ? `${WEAPON_NAMES[w]} ${ROMAN[MAX_LEVEL]}` : next === 1 ? WEAPON_NAMES[w] : `${WEAPON_NAMES[w]} ${ROMAN[next]}`,
        note: max ? 'Al máximo' : next === 1 ? 'Arma nueva' : `Daño +${Math.round((POWER[next] / POWER[next - 1] - 1) * 100)} %`,
      };
    }),
    {
      id: 'armadura', icon: 'cuero', cost: p.armor >= 2 ? null : p.armor ? { cuero: 8, hierro: 8 } : { cuero: 6, fibra: 6 },
      name: p.armor ? 'Coraza reforzada' : 'Coraza de cuero', note: p.armor >= 2 ? 'Al máximo' : `Recibes un ${p.armor ? 35 : 20} % menos de daño`,
    },
    ...TOOLS.map((_, i) => toolRecipe(p, i)),
  ];
}
/** Aplica una receta ya pagada. */
export function finish(p: Gear & { bag: Bag }, id: string) {
  const w = WEAPON_IDS.indexOf(id), t = TOOLS.findIndex((o) => o.id === id);
  if (t >= 0) p.tools[t]++;
  else if (w >= 0) p.up[w]++;
  else if (id === 'armadura') p.armor++;
  else give(p.bag, id as Item, 1);
}

// --- Gemas ---
/** Se engarzan en las armas: un hueco por nivel. Se ponen y se quitan sin coste. */
export const GEMS = {
  fuego: { name: 'Gema de fuego', note: 'Tus golpes queman: un 40 % más de daño en 3 segundos', color: '#ff7a2a' },
  hielo: { name: 'Gema de hielo', note: 'Tus golpes frenan al enemigo a la mitad durante 2 segundos', color: '#8fdcff' },
  rayo: { name: 'Gema de rayo', note: 'Cada segundo, un golpe salta a otros tres enemigos cercanos', color: '#ffe36a' },
  sangre: { name: 'Gema de sangre', note: 'Recuperas de vida un 7 % del daño que haces', color: '#ff4a5e' },
  doble: { name: 'Gema del doble golpe', note: 'Uno de cada cuatro golpes se repite con un 70 % del daño', color: '#7dffa6' },
  onda: { name: 'Gema de la onda', note: 'Los golpes fuertes sueltan una onda que empuja a todos alrededor', color: '#b890ff' },
} as const;
export type Gem = keyof typeof GEMS;
export const GEM_LIST = Object.keys(GEMS) as Gem[];
export const isGem = (k: unknown): k is Gem => typeof k === 'string' && Object.hasOwn(GEMS, k);
/** Las que hay sueltas, y las engarzadas en cada arma por orden de hueco. */
export type GemBag = Partial<Record<Gem, number>>;
export type Sockets = (Gem | null)[][];
export const nameOf = (k: Item | Gem) => (isGem(k) ? GEMS[k].name : ITEMS[k]);
