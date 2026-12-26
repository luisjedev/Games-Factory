// Las cuevas: cómo es cada una por dentro, quién la habita y qué guarda su jefe. Solo datos y cuentas.
// El interior está en el mismo mundo, muy lejos de la isla, y se mide como ella: metros hasta la pared.
import type { Family } from './equipo.ts';
import type { Item } from './items.ts';
import type { Vec } from './land.ts';
import type { Kind } from './sim.ts';

const FAR = 1000, GAP = 600, HALL = 2.7; // dónde empiezan, separación entre ellas y medio ancho de los pasillos
/** `n`: veces vencida; `at`: segundo en que reabre, o 0 si su jefe sigue dentro. */
export type CaveState = { n: number; at: number };
export type Room = Vec & { r: number };
export type Den = { i: number; level: number; rooms: Room[]; rocks: Room[]; fires: (Vec & { a: number })[]; decor: (Vec & { a: number })[] };
type Info = { name: string; boss: Extract<Kind, 'erimanto' | 'centurion' | 'celeno'>; bossName: string; mob: Kind[]; prize: string; family: Family; decor: string; loot: Item };
export const CAVES: Info[] = [
  { name: 'Cubil de Erimanto', boss: 'erimanto', bossName: 'Jabalí de Erimanto', mob: ['lobo', 'lobo', 'jabali'], prize: 'erimanto', family: 'cuero', decor: 'osario', loot: 'cuero' },
  { name: 'Cripta de la legión', boss: 'centurion', bossName: 'Centurión maldito', mob: ['legionario', 'satiro', 'legionario'], prize: 'sello', family: 'hierro', decor: 'signum', loot: 'hierro' },
  { name: 'Sima de Celeno', boss: 'celeno', bossName: 'Celeno, reina de las arpías', mob: ['arpia', 'arpia', 'satiro', 'lobo'], prize: 'celeno', family: 'lino', decor: 'nido', loot: 'fibra' },
];
export const levelIn = (i: number, n: number) => Math.min(12, 1 + i * 2 + n);
/** Vida y daño de más según el nivel. */
export const tough = (level: number) => 1 + 0.2 * (level - 1);
export const fierce = (level: number) => 1 + 0.09 * (level - 1);

/** Qué cueva hay en un punto, o -1 si es la isla. */
export const caveAt = (p: Vec) => (p.x < FAR / 2 ? -1 : Math.max(0, Math.min(CAVES.length - 1, Math.round((p.x - FAR) / GAP))));

/** Salas en cadena, cada una lejos de las demás para que no se toquen. `next`: azar de 0 a 1. */
export function dig(i: number, n: number, next: () => number): Den {
  const level = levelIn(i, n), many = 4 + Math.min(3, Math.floor(level / 2)), rooms: Room[] = [{ x: FAR + i * GAP, z: 0, r: 6.5 }];
  let a = -Math.PI * 0.75 + (next() - 0.5) * 0.8; // hacia el fondo de la pantalla
  while (rooms.length <= many) {
    const last = rooms[rooms.length - 1], boss = rooms.length === many, r = boss ? 13 : 8 + next() * 3;
    for (let tries = 0; ; tries++) {
      const b = a + (next() - 0.5) * (2 + tries * 0.1), d = last.r + r + 6 + next() * 5, o = { x: last.x + Math.sin(b) * d, z: last.z + Math.cos(b) * d, r };
      if (tries < 60 && rooms.some((q) => q !== last && Math.hypot(q.x - o.x, q.z - o.z) < q.r + r + 7)) continue;
      a = b;
      rooms.push(o);
      break;
    }
  }
  const den: Den = { i, level, rooms, rocks: [], fires: [], decor: [] };
  rooms.forEach((o, k) => {
    const doors = [rooms[k - 1], rooms[k + 1]].filter(Boolean).map((q) => Math.atan2(q.x - o.x, q.z - o.z));
    const place = (d: number, clear: number) => { // un punto de la sala lejos de las puertas
      for (let t = 0; t < 20; t++) {
        const b = next() * Math.PI * 2;
        if (doors.every((q) => Math.abs(Math.atan2(Math.sin(b - q), Math.cos(b - q))) > clear)) return { x: o.x + Math.sin(b) * d, z: o.z + Math.cos(b) * d, a: b };
      }
      return null;
    };
    for (let t = 0; t < (o.r > 12 ? 6 : 3); t++) { const f = place(o.r - 1.5, 0.6); if (f && den.fires.every((q) => Math.hypot(q.x - f.x, q.z - f.z) > 6)) den.fires.push(f); }
    if (!k) return;
    const taken = (p: Vec, gap: number) => [...den.fires, ...den.rocks, ...den.decor].some((q) => Math.hypot(q.x - p.x, q.z - p.z) < gap);
    const d = place(o.r - 2.3, 0.6);
    if (d && !taken(d, 3)) den.decor.push(d);
    for (let t = 0; t < (o.r > 12 ? 4 : 2); t++) { const q = place(o.r * (0.45 + next() * 0.25), 0.45); if (q && !taken(q, 3.4)) den.rocks.push({ x: q.x, z: q.z, r: 0.6 + next() * 0.35 }); }
  });
  return den;
}
/** Metros hasta la pared: negativo dentro de la roca. `rough` la hace irregular, sin estrechar los pasillos. */
export function wallAt(den: Den, x: number, z: number, rough: number): number {
  let best = -99;
  den.rooms.forEach((o, k) => {
    best = Math.max(best, o.r - Math.hypot(x - o.x, z - o.z) + rough * Math.min(1, o.r / 9));
    const q = den.rooms[k + 1];
    if (!q) return;
    const dx = q.x - o.x, dz = q.z - o.z, t = Math.max(0, Math.min(1, ((x - o.x) * dx + (z - o.z) * dz) / (dx * dx + dz * dz)));
    best = Math.max(best, HALL - Math.hypot(x - o.x - dx * t, z - o.z - dz * t) + Math.max(0, rough) * 0.6);
  });
  return best;
}
/** Quién hay en una sala: más cuanto más honda, más nivel y más jugadores. */
export function crowd(den: Den, room: number, players: number): Kind[] {
  const { mob } = CAVES[den.i], n = 3 + Math.min(3, Math.floor((den.level + room) / 3)) + (players - 1);
  return Array.from({ length: n }, (_, k) => mob[(k + room) % mob.length]);
}
