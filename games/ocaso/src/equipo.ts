// Lo que se lleva puesto: armas, armadura y joyas. Reglas puras, sin combate.
import { ITEMS, give, type Bag, type Gem, type Item } from './items.ts';

export const SLOTS = ['casco', 'collar', 'hombreras', 'pecho', 'guantes', 'pantalones', 'botas', 'abalorio', 'arma1', 'arma2'] as const;
export type Slot = (typeof SLOTS)[number];
export const SLOT_NAMES: Record<Slot, string> = {
  casco: 'Casco', collar: 'Collar', hombreras: 'Hombreras', pecho: 'Pecho', guantes: 'Guantes', pantalones: 'Pantalones', botas: 'Botas',
  abalorio: 'Abalorio', arma1: 'Arma principal', arma2: 'Arma secundaria',
};
export const ARMS = ['arma1', 'arma2'] as const;
export const PACK = 24; // piezas sueltas que caben
export const MAX_GEAR = 3;

/** Una pieza concreta. `n`: nivel. `g`: gemas de un arma, una por nivel. */
export type Gear = { k: string; n: number; g?: (Gem | null)[] };
export type Outfit = Record<Slot, Gear | null>;
export type Stats = { armor: number; dmg: number; hp: number; st: number; regen: number; speed: number; luck: number };
type Info = { name: string; slot: 'arma' | Exclude<Slot, 'arma1' | 'arma2'>; note: string; cost: Bag; family?: Family; /** No se fabrica: solo se encuentra. */ rare?: boolean; /** Tipo de arma: índice en `WEAPONS`. */ w?: number; stats?: Partial<Stats> };

export const FAMILIES = {
  lino: { name: 'de lino', cost: { fibra: 5 } as Bag, stats: { armor: 0.008, regen: 0.04 } },
  cuero: { name: 'de cuero', cost: { cuero: 2, fibra: 1 } as Bag, stats: { armor: 0.018, dmg: 0.012 } },
  hierro: { name: 'de hierro', cost: { hierro: 2, cuero: 1 } as Bag, stats: { armor: 0.032 } },
} as const;
export type Family = keyof typeof FAMILIES;
/** Ranuras de armadura: nombre en cada familia y cuánto pesa en el total. */
const PARTS: Record<string, [names: Record<Family, string>, weight: number]> = {
  casco: [{ lino: 'Capucha', cuero: 'Gorro', hierro: 'Casco' }, 1.2],
  hombreras: [{ lino: 'Esclavina', cuero: 'Hombreras', hierro: 'Hombreras' }, 1],
  pecho: [{ lino: 'Túnica', cuero: 'Coraza', hierro: 'Coraza' }, 2],
  guantes: [{ lino: 'Vendas', cuero: 'Guantes', hierro: 'Guanteletes' }, 0.9],
  pantalones: [{ lino: 'Faldón', cuero: 'Faldar', hierro: 'Faldar' }, 1.5],
  botas: [{ lino: 'Sandalias', cuero: 'Botas', hierro: 'Grebas' }, 0.9],
};

export const times = (b: Bag, k: number): Bag => Object.fromEntries(Object.entries(b).map(([i, n]) => [i, Math.max(1, Math.round(n * k))]));
export const GEAR: Record<string, Info> = {
  espada: { slot: 'arma', w: 0, name: 'Espada y escudo', note: 'El secundario te cubre: mantenlo, y levántalo justo a tiempo para aturdir', cost: { hierro: 2, madera: 6, cuero: 1 } },
  dobles: { slot: 'arma', w: 3, name: 'Doble espada', note: 'La más rápida. El secundario es un torbellino', cost: { hierro: 5, cuero: 3 } },
  espadon: { slot: 'arma', w: 4, name: 'Espadón', note: 'Lento y demoledor. El secundario golpea el suelo a tu alrededor', cost: { hierro: 7, cuero: 2, madera: 4 } },
  lanza: { slot: 'arma', w: 1, name: 'Lanza', note: 'Llega más lejos. El secundario embiste', cost: { madera: 8, cuero: 2, hierro: 1 } },
  arco: { slot: 'arma', w: 2, name: 'Arco', note: 'Dispara de lejos. El secundario suelta cinco flechas', cost: { madera: 10, fibra: 8, cuero: 2 } },
  baston: { slot: 'arma', w: 5, name: 'Bastón', note: 'Lanza orbes de luz. El secundario, uno enorme que estalla', cost: { madera: 8, fibra: 6, hierro: 2 } },
  colmillos: { slot: 'collar', name: 'Collar de colmillos', note: '', cost: { cuero: 4, fibra: 3 }, stats: { hp: 15 } },
  sol: { slot: 'collar', name: 'Collar del sol', note: '', cost: { hierro: 3, fibra: 4 }, stats: { st: 15 } },
  pluma: { slot: 'abalorio', name: 'Pluma de Mercurio', note: '', cost: { fibra: 6, cuero: 2 }, stats: { speed: 0.05 } },
  fortuna: { slot: 'abalorio', name: 'Moneda de Fortuna', note: '', cost: { hierro: 4 }, stats: { luck: 1 } },
  cuerno: { slot: 'abalorio', name: 'Cuerno del Minotauro', note: '', cost: { hierro: 6, cuero: 4 }, stats: { dmg: 0.08, hp: 15 }, rare: true },
  erimanto: { slot: 'abalorio', name: 'Colmillo de Erimanto', note: '', cost: { cuero: 8, fibra: 4 }, stats: { hp: 25, speed: 0.04 }, rare: true },
  sello: { slot: 'collar', name: 'Sello del centurión', note: '', cost: { hierro: 6, cuero: 2 }, stats: { armor: 0.06, st: 15 }, rare: true },
  celeno: { slot: 'collar', name: 'Collar de Celeno', note: '', cost: { fibra: 10, hierro: 3 }, stats: { dmg: 0.06, regen: 0.12 }, rare: true },
};
for (const [slot, [names, weight]] of Object.entries(PARTS)) for (const f of Object.keys(FAMILIES) as Family[]) {
  GEAR[`${slot}_${f}`] = {
    slot: slot as 'casco', family: f, name: `${names[f]} ${FAMILIES[f].name}`, note: '', cost: times(FAMILIES[f].cost, weight),
    stats: Object.fromEntries(Object.entries(FAMILIES[f].stats).map(([k, v]) => [k, v * weight])),
  };
}
export const isGear = (k: unknown): k is string => typeof k === 'string' && Object.hasOwn(GEAR, k);
export const fitsSlot = (k: string, slot: Slot) => (slot === 'arma1' || slot === 'arma2' ? GEAR[k].slot === 'arma' : GEAR[k].slot === slot);

const GROW = [0, 1, 1.4, 1.8]; // lo que da una pieza según su nivel
export const NONE: Stats = { armor: 0, dmg: 0, hp: 0, st: 0, regen: 0, speed: 0, luck: 0 };
export const statsOf = (g: Gear): Partial<Stats> => Object.fromEntries(Object.entries(GEAR[g.k].stats ?? {}).map(([k, v]) => [k, v * GROW[g.n]]));
/** Suma de todo lo puesto. */
export function total(eq: Outfit): Stats {
  const out = { ...NONE };
  for (const s of SLOTS) if (eq[s]) { const one = GEAR[eq[s].k].stats; for (const k in one) out[k as keyof Stats] += one[k as keyof Stats]! * GROW[eq[s].n]; }
  return out;
}
const pct = (v: number) => `${Math.max(1, Math.round(v * 100))} %`;
const WORDS: Record<keyof Stats, (v: number) => string> = {
  armor: (v) => `${pct(v)} menos de daño recibido`, dmg: (v) => `${pct(v)} más de daño`, hp: (v) => `+${Math.round(v)} de vida`, st: (v) => `+${Math.round(v)} de energía`,
  regen: (v) => `la energía vuelve un ${pct(v)} más rápido`, speed: (v) => `corres un ${pct(v)} más`, luck: (v) => `encuentras un ${pct(v)} más de gemas`,
};
export const tellStats = (s: Partial<Stats>) => Object.entries(s).filter(([, v]) => v).map(([k, v]) => WORDS[k as keyof Stats](v)).join(', ');
const SHORT: Record<keyof Stats, string> = { armor: 'protección', dmg: 'daño', hp: 'vida', st: 'energía', regen: 'vuelta de la energía', speed: 'velocidad', luck: 'gemas' };
/** Lo que cambia al pasar de unas cualidades a otras: texto y si es para mejor. */
export function compare(from: Stats, to: Stats): [string, boolean][] {
  return (Object.keys(SHORT) as (keyof Stats)[]).flatMap((k) => {
    const flat = k === 'hp' || k === 'st', d = Math.round((to[k] - from[k]) * (flat ? 1 : 100));
    return d ? [[`${d > 0 ? '+' : '−'}${Math.abs(d)}${flat ? '' : ' %'} de ${SHORT[k]}`, d > 0] as [string, boolean]] : [];
  });
}
export const ROMAN = ['', 'I', 'II', 'III'];
export const gearName = (g: Gear) => `${GEAR[g.k].name} ${ROMAN[g.n]}`;
/** Parte del daño que para el escudo al cubrirse, según el nivel del arma. */
export const blockOf = (g: Gear) => [0, 0.5, 0.6, 0.7][g.n];
export const gearNote = (g: Gear) => { const s = tellStats(statsOf(g)); if (g.k === 'espada') return `${GEAR.espada.note}. Bloquea el ${pct(blockOf(g))} del daño`; return GEAR[g.k].note || s[0].toUpperCase() + s.slice(1); };

/** Coste de subir una pieza al nivel siguiente, o null si está al máximo. */
export function upgradeCost(g: Gear): Bag | null {
  if (g.n >= MAX_GEAR) return null;
  const { cost, slot } = GEAR[g.k], more: Bag = times(cost, g.n === 1 ? 0.8 : 1.5);
  more.hierro = (more.hierro ?? 0) + (slot === 'arma' ? 2 : 1) * g.n;
  return more;
}
/** Lo que se recupera al deshacer una pieza: la mitad, si no se dice otra parte. */
export const scrap = (g: Gear, part = 0.5) => times(GEAR[g.k].cost, part);
export const bare = (): Outfit => ({ casco: null, collar: null, hombreras: null, pecho: null, guantes: null, pantalones: null, botas: null, abalorio: null, arma1: { k: 'espada', n: 1, g: [] }, arma2: null });
export const make = (k: string, n = 1): Gear => (GEAR[k].slot === 'arma' ? { k, n, g: [] } : { k, n });

type Wearer = { eq: Outfit; pack: Gear[]; hand: number; w: number; bag: Bag };
/** Pone en la mano el arma pedida; si esa ranura está vacía, la otra. */
export function wield(p: Wearer, hand: number) {
  p.hand = p.eq[ARMS[hand]] ? hand : 1 - hand;
  p.w = GEAR[p.eq[ARMS[p.hand]]!.k].w!;
}
/** Equipa una pieza suelta. Lo que hubiera en la ranura pasa a su sitio. */
export function equip(p: Wearer, i: number, slot: Slot) {
  const old = p.eq[slot];
  p.eq = { ...p.eq, [slot]: p.pack[i] };
  p.pack = p.pack.flatMap((g, n) => (n === i ? (old ? [old] : []) : [g]));
  wield(p, p.hand);
}
export function unequip(p: Wearer, slot: Slot) {
  const old = p.eq[slot]!;
  p.eq = { ...p.eq, [slot]: null };
  p.pack = [...p.pack, old];
  wield(p, p.hand);
}
export function dismantle(p: Wearer, i: number, part?: number) {
  for (const [k, n] of Object.entries(scrap(p.pack[i], part))) give(p.bag, k as Item, n);
  p.pack = p.pack.filter((_, n) => n !== i);
}
/** Dónde iría una pieza: su ranura, o para un arma la primera libre y, si no, la que está en la mano. */
export const homeOf = (p: Pick<Wearer, 'eq' | 'hand'>, k: string): Slot => (GEAR[k].slot !== 'arma' ? GEAR[k].slot as Slot : !p.eq.arma1 ? 'arma1' : !p.eq.arma2 ? 'arma2' : ARMS[p.hand]);
export const bagText = (b: Bag) => Object.entries(b).map(([k, n]) => `${n} de ${ITEMS[k as Item].toLowerCase()}`).join(' y ');
