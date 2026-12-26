// El mercader: qué días viene y qué ofrece. Todo sale de la semilla y el día; lo vendido va en `Stall.left`.
import { GEAR, make, upgradeCost, type Gear } from './equipo.ts';
import { GEM_LIST, type Bag, type Gem, type Item } from './items.ts';
import { rand, type Vec } from './land.ts';

/** `left`: cuántas veces queda cada oferta. */
export type Stall = Vec & { day: number; left: number[] };
export type Offer = { get: { item: Item; n: number } | { gem: Gem } | { gear: Gear }; want: Bag; times: number };

const roll = (seed: number, day: number, salt: number) => { const s = { rng: Math.imul(seed ^ salt, 31) ^ Math.imul(day, 668265263) }; for (let i = 0; i < 4; i++) rand(s); return s; };
/** El segundo día viene siempre, para darse a conocer; luego, dos de cada cinco. */
export const comes = (seed: number, day: number) => day === 2 || (day > 3 && rand(roll(seed, day, 0x3e7ca)) < 0.4);

/** Lo que cuesta conseguir cada cosa, en «maderas». */
const WORTH: Record<Item, number> = {
  madera: 1, piedra: 1, fibra: 1.2, mineral: 2.5, hierro: 4, cuero: 4, higo: 1.5, carne: 2.5, pescado: 3,
  asado: 3.5, lubina: 4, guiso: 9, brocheta: 8, vino: 7, garum: 8,
};
const total = (b: Bag) => (Object.entries(b) as [Item, number][]).reduce((sum, [k, n]) => sum + WORTH[k] * n, 0);
const PAID: Item[] = ['madera', 'piedra', 'fibra', 'hierro', 'cuero', 'asado', 'lubina', 'guiso', 'vino', 'garum', 'brocheta'];
const SOLD: [Item, number][] = [['hierro', 4], ['cuero', 4], ['mineral', 6], ['garum', 2], ['guiso', 2], ['fibra', 12], ['carne', 6], ['piedra', 15]];

export function offersOf(seed: number, day: number): Offer[] {
  const s = roll(seed, day, 0x51a11), pick = <T>(from: T[]) => from.splice(Math.floor(rand(s) * from.length), 1)[0];
  /** Reparte el precio entre `kinds` cosas, con un quinto de ganancia para el mercader. */
  const price = (worth: number, kinds: number, not?: Item) => {
    const pool = PAID.filter((k) => k !== not), want: Bag = {};
    for (let i = 0; i < kinds; i++) { const k = pick(pool); want[k] = Math.max(1, Math.round((worth * 1.2) / kinds / WORTH[k])); }
    return want;
  };
  const goods = [...SOLD], arms = Object.keys(GEAR).filter((k) => !GEAR[k].rare), n = Math.min(3, 2 + Math.floor(day / 10)), gear = make(pick(arms), n);
  let worth = total(GEAR[gear.k].cost);
  for (let i = 1; i < n; i++) worth += total(upgradeCost({ ...gear, n: i })!);
  return [
    { get: { gem: pick([...GEM_LIST]) }, want: price(48, 2), times: 2 },
    { get: { gear }, want: price(worth, 2), times: 1 },
    ...[0, 1, 2].map(() => { const [item, count] = pick(goods); return { get: { item, n: count }, want: price(WORTH[item] * count, 1, item), times: 4 }; }),
  ];
}
