// Tipos de ruina: quién la guarda, quién acude cuando caen los primeros y qué guarda su arca. Solo datos.
import type { Family } from './equipo.ts';
import type { Item } from './items.ts';
import type { Kind } from './sim.ts';

type Lair = {
  name: string; /** Nombres propios, uno por cada vez que sale en la isla. */ places: string[]; call: string; /** Modelo que la distingue. */ decor: string; family: Family | null; /** Gemas de más por jugador. */ gems: number;
  /** Guardianes de las cercanas; de las lejanas, los que esperan y los que acuden después. */
  near: Kind[]; far: [Kind[], Kind[]];
  loot: (ring: number) => [Item, number][];
};
export const RUINS = {
  cuartel: {
    name: 'Cuartel de los muertos', places: ['Puesto de la Séptima', 'Foro hundido'], call: 'Se alza la segunda guardia', decor: 'signum', family: 'hierro', gems: 0,
    near: ['legionario', 'legionario', 'legionario'], far: [['legionario', 'legionario', 'satiro'], ['legionario', 'legionario', 'legionario']],
    loot: (r) => [['hierro', 6 + r * 4], ['cuero', 2], ['asado', 1]],
  },
  guarida: {
    name: 'Guarida de fieras', places: ['Villa de Druso', 'Mausoleo sin nombre'], call: 'Acude el resto de la manada', decor: 'osario', family: 'cuero', gems: 0,
    near: ['jabali', 'lobo', 'lobo', 'lobo'], far: [['jabali', 'lobo', 'lobo', 'lobo'], ['jabali', 'lobo', 'jabali', 'lobo']],
    loot: (r) => [['cuero', 4 + r * 3], ['carne', 3 + r], ['hierro', 2 + r * 2]],
  },
  bacanal: {
    name: 'Bacanal de sátiros', places: ['Santuario de Pan', 'Termas viejas'], call: 'Más sátiros se unen a la fiesta', decor: 'cratera', family: 'lino', gems: 0,
    near: ['satiro', 'satiro', 'satiro'], far: [['satiro', 'satiro', 'satiro'], ['satiro', 'satiro', 'jabali']],
    loot: (r) => [['vino', 1 + r], ['garum', r], ['higo', 4], ['hierro', 2 + r * 2], ['cuero', 2]],
  },
  nido: {
    name: 'Nido de arpías', places: ['Templo de Vesta'], call: 'Vuelven las madres al nido', decor: 'nido', family: null, gems: 1,
    near: ['arpia', 'arpia'], far: [['arpia', 'arpia', 'arpia'], ['arpia', 'arpia', 'arpia', 'satiro']],
    loot: (r) => [['fibra', 8], ['hierro', 3 + r * 2], ['cuero', 2]],
  },
} satisfies Record<string, Lair>;
export type Ruin = keyof typeof RUINS;
export const ruinOf = (k: Ruin): Lair => RUINS[k];
/** De las tres cercanas, una de cada; entre las lejanas siempre hay un nido y un cuartel. */
const NEAR: Ruin[] = ['cuartel', 'guarida', 'bacanal'], FAR: Ruin[] = ['nido', 'cuartel', 'guarida', 'bacanal'];
/** `i`: orden entre las de su distancia, sin contar el laberinto. */
export const ruinAt = (seed: number, ring: number, i: number): Ruin => (ring === 1 ? NEAR[(i + (Math.abs(seed) % 3)) % 3] : i < 2 ? FAR[(i + Math.abs(seed)) % 2] : FAR[2 + (Math.abs(seed >> 1) % 2)]);
