// Objetos, piezas de construcción y recetas. Solo datos y cuentas, sin estado.
export const ITEMS = {
  madera: 'Madera', piedra: 'Piedra', fibra: 'Fibra', mineral: 'Mineral de hierro', hierro: 'Lingotes de hierro', cuero: 'Cuero',
  higo: 'Higos', carne: 'Carne cruda', pescado: 'Pescado', asado: 'Carne asada', lubina: 'Pescado a la brasa', guiso: 'Guiso', brocheta: 'Brocheta de Marte', vino: 'Vino dulce', garum: 'Garum',
} as const;
export type Item = keyof typeof ITEMS;
export type Bag = Partial<Record<Item, number>>;
export const isItem = (k: unknown): k is Item => typeof k === 'string' && Object.hasOwn(ITEMS, k);

/** Lo que se puede comer: cura al momento y sube los máximos durante `time` segundos. `dmg`, `regen` y `speed`: daño, vuelta de la energía y velocidad, en tanto por uno. */
export const FOOD: Partial<Record<Item, { heal: number; hp: number; st: number; dmg?: number; regen?: number; speed?: number; time: number }>> = {
  higo: { heal: 12, hp: 10, st: 0, time: 240 },
  asado: { heal: 30, hp: 30, st: 10, time: 600 },
  lubina: { heal: 25, hp: 15, st: 30, time: 600 },
  guiso: { heal: 45, hp: 35, st: 40, time: 900 },
  brocheta: { heal: 20, hp: 15, st: 0, dmg: 0.12, time: 480 },
  vino: { heal: 5, hp: 0, st: 20, regen: 0.3, time: 480 },
  garum: { heal: 5, hp: 10, st: 0, speed: 0.08, time: 480 },
};
export function foodNote(k: Item) {
  const f = FOOD[k]!, parts = [f.hp && `+${f.hp} de vida`, f.st && `+${f.st} de energía`, f.dmg && `${Math.round(f.dmg * 100)} % más de daño`, f.regen && `la energía vuelve un ${Math.round(f.regen * 100)} % más rápido`, f.speed && `corres un ${Math.round(f.speed * 100)} % más`].filter(Boolean);
  return `${parts.join(' y ')} durante ${f.time / 60} min`;
}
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
  horno: { name: 'Horno', slot: 'mueble', hp: 160, cost: { piedra: 14, madera: 4 }, r: 0.75, use: 'Usar el horno', note: 'Funde el mineral en lingotes, con madera.' },
  cofre: { name: 'Cofre', slot: 'mueble', hp: 160, cost: { madera: 8 }, r: 0.55, use: 'Abrir el cofre', note: 'Lo guardado no se pierde al caer.' },
  cama: { name: 'Cama', slot: 'mueble', hp: 70, cost: { madera: 6, fibra: 6 }, r: 0.75, use: 'Usar la cama', note: 'Vuelves aquí al caer. De noche, duermes.' },
  sillar: { name: 'Muro de piedra', slot: 'borde', hp: 380, cost: { piedra: 7 }, note: 'Aguanta casi el triple que el de madera.' },
  escorpion: { name: 'Escorpión', slot: 'mueble', hp: 130, cost: { madera: 12, hierro: 4, cuero: 2 }, r: 0.6, note: 'Dispara solo a los enemigos que ve. Los muros altos lo tapan; las estacas, no.' },
  huerto: { name: 'Huerto', slot: 'mueble', hp: 60, cost: { madera: 6, fibra: 6 }, r: 0.9, use: 'Recoger la cosecha', note: 'Da higos y fibra cada medio día.' },
  estandarte: { name: 'Estandarte', slot: 'mueble', hp: 60, cost: { fibra: 8, madera: 3, hierro: 1 }, r: 0.18, note: 'Cerca de él pegáis un 10 % más fuerte.' },
  mesa: { name: 'Mesa', slot: 'mueble', hp: 80, cost: { madera: 10, fibra: 2 }, r: 0.85, note: 'Lo que comas a su lado dura la mitad más.' },
} satisfies Record<string, PieceInfo>;
export type Piece = keyof typeof PIECES;
export const PIECE_LIST = Object.keys(PIECES) as Piece[];
export const pieceInfo = (k: Piece): PieceInfo => PIECES[k];
export const isPiece = (k: unknown): k is Piece => typeof k === 'string' && Object.hasOwn(PIECES, k);

export const MAX_LEVEL = 3;
export const POWER = [0, 1, 1.3, 1.65]; // daño según el nivel del arma

/** Herramientas, en el orden de sus ranuras. No ocupan sitio en la bolsa y se usan solas. */
export const TOOLS = [{ id: 'hacha', name: 'Hacha', use: 'Árboles y plantas' }, { id: 'pico', name: 'Pico', use: 'Piedra y mineral' }, { id: 'cana', name: 'Caña', use: 'Pescar en la orilla' }] as const;
export const ROD = 2;
export const TOOL_SPEED = [0, 1, 1.45, 2.1];
const TOOL_COSTS: (Bag | null)[][] = [
  [null, { madera: 3, piedra: 2 }, { hierro: 3, madera: 6 }, { hierro: 8, cuero: 4 }],
  [null, { madera: 3, piedra: 3 }, { hierro: 4, madera: 6 }, { hierro: 9, cuero: 4 }],
  [null, { madera: 4, fibra: 4 }, { hierro: 2, fibra: 10 }, { hierro: 5, cuero: 4 }],
];

type Hands = { tools: number[] };
export type Station = 'taller' | 'hoguera' | 'horno' | 'mano';
export type Recipe = { id: string; name: string; note: string; icon: string; cost: Bag | null; /** Segundos por unidad: se hace sola en su estación, por tandas. */ secs?: number };
const ROMAN = ['', 'I', 'II', 'III'];

function toolRecipe(p: Hands, i: number): Recipe {
  const { id, name, use } = TOOLS[i], next = p.tools[i] + 1, max = next > MAX_LEVEL;
  return {
    id, icon: id, cost: max ? null : TOOL_COSTS[i][next], name: next === 1 ? name : `${name} ${ROMAN[Math.min(next, MAX_LEVEL)]}`,
    note: max ? 'Al máximo' : next === 1 ? `${use}` : i === ROD ? 'Pican antes y más veces salen dos' : `${Math.round((TOOL_SPEED[next] / TOOL_SPEED[next - 1] - 1) * 100)} % más rápido y +1 por recurso`,
  };
}
/** Recetas de una estación para un jugador (las de equipo están en `equipo.ts`); `mano`: sin estación, las primeras herramientas. Sin `cost`, ya está al máximo. */
export function recipes(at: Station, p: Hands): Recipe[] {
  if (at === 'mano') return TOOLS.flatMap((_, i) => (p.tools[i] ? [] : [toolRecipe(p, i)]));
  if (at === 'horno') return [{ id: 'hierro', name: ITEMS.hierro, note: 'Para armas, armaduras y herramientas', icon: 'hierro', cost: { mineral: 1, madera: 1 }, secs: 8 }];
  if (at === 'hoguera') return [
    ...([['asado', { carne: 1 }, 5], ['lubina', { pescado: 1 }, 5], ['guiso', { carne: 2, higo: 2 }, 12], ['brocheta', { carne: 2, madera: 1, fibra: 1 }, 8], ['vino', { higo: 4 }, 8], ['garum', { pescado: 2, fibra: 1 }, 10]] as [Item, Bag, number][])
      .map(([k, cost, secs]) => ({ id: k, name: ITEMS[k], note: foodNote(k), icon: k, cost, secs })),
  ];
  return TOOLS.map((_, i) => toolRecipe(p, i));
}
// --- Lo que se hace solo: hoguera y horno ---
export const BATCH = 20;
/** Tanda en marcha: qué, cuántas sin recoger (hechas o no) y en qué segundo empezó la primera. */
export type Job = { k: Item; n: number; at: number };
export const timed = (at: Station) => recipes(at, { tools: [] }).filter((r) => r.secs);
export const recipeOf = (at: Station, k: Item) => timed(at).find((r) => r.id === k)!;
/** Cuántas están ya hechas. */
export const readyOf = (j: Job, secs: number, time: number) => Math.max(0, Math.min(j.n, Math.floor((time - j.at) / secs)));
/** Aplica una receta ya pagada. */
export function finish(p: Hands & { bag: Bag }, id: string) {
  const t = TOOLS.findIndex((o) => o.id === id);
  if (t >= 0) p.tools[t]++;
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
export type GemBag = Partial<Record<Gem, number>>;
export const nameOf = (k: Item | Gem) => (isGem(k) ? GEMS[k].name : ITEMS[k]);
