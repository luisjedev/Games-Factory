// Las cinco rarezas y la de cada objeto. De `RARE` en adelante, en grupo se reparte a dados.
import { GEAR, MAX_GEAR, isGear, type Gear } from './equipo.ts';
import type { Gem, Item } from './items.ts';

export const RARITIES = [
  { name: 'Normal', color: '#aaa69d' }, { name: 'Poco común', color: '#5cc04a' }, { name: 'Raro', color: '#4c96ff' },
  { name: 'Especial', color: '#f7d838' }, { name: 'Legendario', color: '#ff8b22' },
] as const;
export const RARE = 2;
const LOOSE: Partial<Record<Item | Gem, number>> = {
  mineral: 1, hierro: 1, guiso: 1, brocheta: 1, vino: 1, garum: 1,
  fuego: 2, hielo: 2, sangre: 2, rayo: 3, doble: 3, onda: 3,
};
/** Rareza de una pieza: sube con su nivel; las joyas van un paso por delante y las reliquias de los jefes tienen la suya. */
export function gearRarity({ k, n }: Pick<Gear, 'k' | 'n'>): number {
  const { rare, slot } = GEAR[k];
  if (rare) return k === 'cuerno' ? 4 : 3;
  return Math.min(MAX_GEAR, n - (slot === 'collar' || slot === 'abalorio' ? 0 : 1));
}
export const rarityOf = (o: { k: string; gear?: Pick<Gear, 'k' | 'n'> }): number => (o.gear && isGear(o.gear.k) ? gearRarity(o.gear) : LOOSE[o.k as Item] ?? 0);
