// La vida del arrecife: grupos que pasean y miembros que siguen a su grupo. Sin three.js ni DOM.
import { BASIN, KELP, RADIUS, height, pushOut, reefness, seededRandom, type Vec3, type World } from './world.ts';

type Zone = 'reef' | 'open' | 'kelp' | 'basin' | 'sand' | 'anemone';
export type Species = {
  name: string;
  groups: number; members: number;
  size: [number, number];
  speed: number;
  /** Altura del paseo sobre el fondo. */
  altitude: [number, number];
  /** Separación entre miembros y radio del territorio. */
  spread: number; roam: number;
  zone: Zone;
  /** swim: se orienta hacia donde va; drift: flota erguido; walk: camina de lado por el fondo. */
  gait: 'swim' | 'drift' | 'walk';
  /** Distancia a la que se aparta del jugador. 0: no se inmuta. */
  shy: number;
  /** Cuerpo sólido de los grandes, para un ejemplar de tamaño 1: [radio, media longitud]. */
  bulk?: [number, number];
};
export type Animal = Vec3 & {
  species: number; group: number;
  vx: number; vy: number; vz: number;
  yaw: number; pitch: number; bend: number;
  size: number; phase: number; seed: number;
  ox: number; oy: number; oz: number;
};
type Group = Vec3 & { species: number; homeX: number; homeZ: number; heading: number; vx: number; vz: number; seed: number; altitude: number };
export type Fauna = { animals: Animal[]; groups: Group[] };

const fish = (name: string, groups: number, members: number, size: [number, number], speed: number, altitude: [number, number], spread: number, roam: number, zone: Zone, shy: number, gait: Species['gait'] = 'swim', bulk?: [number, number]): Species =>
  ({ name, groups, members, size, speed, altitude, spread, roam, zone, shy, gait, bulk });

export const SPECIES: Species[] = [
  fish('cromis', 12, 24, [0.55, 0.75], 1.6, [2, 5], 2.2, 14, 'reef', 4),
  fish('anthias', 12, 22, [0.6, 0.85], 1.7, [2, 6], 2.4, 14, 'reef', 4),
  fish('sardina', 4, 80, [0.6, 0.75], 3.4, [7, 13], 3.4, 60, 'open', 5),
  fish('cirujano', 9, 5, [1.3, 1.8], 1.9, [2, 6], 3.2, 25, 'reef', 2.5),
  fish('amarillo', 9, 5, [1.0, 1.4], 1.6, [1.5, 5], 2.8, 20, 'reef', 2.5),
  fish('mariposa', 13, 2, [1.1, 1.4], 1.3, [1.5, 4], 1.4, 16, 'reef', 2.5),
  fish('idolo', 9, 3, [1.4, 1.8], 1.5, [2, 6], 2.4, 20, 'reef', 2.5),
  fish('loro', 9, 3, [2.0, 2.8], 1.8, [2, 5], 4, 26, 'reef', 3),
  fish('globo', 12, 1, [1.1, 1.6], 0.7, [1.5, 5], 0.5, 12, 'reef', 2),
  fish('leon', 10, 1, [1.6, 2.1], 0.6, [1.5, 4], 0.5, 9, 'reef', 0),
  fish('payaso', 16, 3, [0.6, 0.95], 0.8, [1.6, 2.6], 1.1, 1.6, 'anemone', 0),
  fish('tortuga', 7, 1, [1.2, 1.9], 1.8, [4, 9], 1, 55, 'open', 0, 'swim', [0.7, 0.5]),
  fish('manta', 3, 2, [1.7, 2.3], 2.8, [8, 14], 7, 90, 'open', 0, 'swim', [0.45, 0.6]),
  fish('raya', 9, 1, [1.2, 1.8], 1.4, [0.9, 1.8], 1, 26, 'sand', 3),
  fish('tiburon', 5, 1, [1.5, 2.0], 3.0, [5, 10], 1, 70, 'open', 0, 'swim', [0.45, 1.3]),
  fish('delfin', 2, 5, [1.5, 1.8], 5.5, [13, 20], 5, 100, 'open', 0, 'swim', [0.42, 0.9]),
  fish('ballena', 1, 1, [2.3, 2.3], 2.4, [28, 30], 1, 45, 'basin', 0, 'swim', [1.5, 3.6]),
  fish('ballena', 1, 1, [1.1, 1.1], 2.5, [24, 26], 1, 40, 'basin', 0, 'swim', [1.5, 3.6]),
  fish('medusa', 5, 10, [0.9, 1.9], 0.35, [7, 15], 8, 14, 'open', 0, 'drift'),
  fish('caballito', 14, 2, [0.9, 1.3], 0.35, [1.4, 2.6], 1.0, 4, 'kelp', 2, 'drift'),
  fish('cangrejo', 26, 1, [0.7, 1.1], 0.5, [0, 0], 0.1, 8, 'sand', 3, 'walk'),
];

function findHome(world: World, zone: Zone, random: () => number) {
  if (zone === 'basin') return { x: BASIN.x, z: BASIN.z };
  if (zone === 'anemone') {
    const all = world.decor.filter((d) => d.kind === 'anemona');
    // Las dos primeras son las de casa: siempre tienen inquilinos.
    const d = all[Math.floor(random() * all.length)];
    return { x: d.x, z: d.z };
  }
  for (let i = 0; ; i++) {
    const r = (RADIUS - 20) * Math.sqrt(random()), a = random() * Math.PI * 2;
    const x = zone === 'kelp' ? KELP.x + r * 0.25 * Math.cos(a) : r * Math.cos(a);
    const z = zone === 'kelp' ? KELP.z + r * 0.25 * Math.sin(a) : r * Math.sin(a);
    const reef = reefness(x, z);
    if (i > 400 || zone === 'open' || zone === 'kelp' || (zone === 'reef' ? reef > 0.5 : reef < 0.15 && height(world, x, z) > -34)) return { x, z };
  }
}

export function createFauna(world: World, seed: number): Fauna {
  const random = seededRandom(seed);
  const between = ([a, b]: [number, number]) => a + (b - a) * random();
  const fauna: Fauna = { animals: [], groups: [] };
  const anemones = world.decor.filter((d) => d.kind === 'anemona');
  SPECIES.forEach((s, species) => {
    for (let g = 0; g < s.groups; g++) {
      const home = s.zone === 'anemone' && g < 2 ? anemones[g] : findHome(world, s.zone, random);
      const heading = random() * Math.PI * 2;
      const altitude = between(s.altitude);
      const start = s.zone === 'basin' ? s.roam : 0;
      const group: Group = {
        species, homeX: home.x, homeZ: home.z, x: home.x + start, z: home.z, y: 0,
        heading, vx: 0, vz: 0, seed: random() * 100, altitude,
      };
      group.y = height(world, group.x, group.z) + altitude;
      fauna.groups.push(group);
      const mates: { ox: number; oy: number; oz: number }[] = [];
      for (let m = 0; m < s.members; m++) {
        // Posición en el grupo, dentro de una esfera achatada; a solas, en el centro.
        // De varias al azar se queda la más alejada de sus compañeros, para que no naden encimados.
        let ox = 0, oy = 0, oz = 0, best = -1;
        for (let k = 0; k < (s.members > 1 ? 10 : 0); k++) {
          const a = random() * Math.PI * 2, r = s.spread * Math.cbrt(random()), h = random() * 2 - 1;
          const [x, y, z] = [r * Math.cos(a), r * h * 0.7, r * Math.sin(a)];
          const gap = Math.min(99, ...mates.map((o) => Math.hypot(x - o.ox, y - o.oy, z - o.oz)));
          if (gap > best) [best, ox, oy, oz] = [gap, x, y, z];
        }
        mates.push({ ox, oy, oz });
        fauna.animals.push({
          species, group: fauna.groups.length - 1, x: group.x + ox, y: group.y + oy, z: group.z + oz,
          vx: Math.cos(heading) * s.speed, vy: 0, vz: Math.sin(heading) * s.speed, yaw: -heading, pitch: 0, bend: 0,
          size: between(s.size), phase: random() * 10, seed: random() * 100, ox, oy, oz,
        });
      }
    }
  });
  return fauna;
}

/** Los animales grandes apartan al jugador en vez de dejarse atravesar. */
export function bumpInto(fauna: Fauna, p: Vec3, radius: number) {
  for (const a of fauna.animals) {
    const { bulk } = SPECIES[a.species];
    if (!bulk) continue;
    const reach = (bulk[0] + bulk[1]) * a.size + radius;
    if (Math.abs(p.x - a.x) > reach || Math.abs(p.z - a.z) > reach || Math.abs(p.y - a.y) > reach) continue;
    // Punto del eje del cuerpo más cercano al jugador.
    const fx = Math.cos(a.yaw) * Math.cos(a.pitch), fy = Math.sin(a.pitch), fz = -Math.sin(a.yaw) * Math.cos(a.pitch);
    const half = bulk[1] * a.size;
    const t = Math.max(-half, Math.min(half, (p.x - a.x) * fx + (p.y - a.y) * fy + (p.z - a.z) * fz));
    const dx = p.x - a.x - fx * t, dy = p.y - a.y - fy * t, dz = p.z - a.z - fz * t;
    const d = Math.hypot(dx, dy, dz), min = bulk[0] * a.size + radius;
    if (d >= min || d === 0) continue;
    p.x += dx * (min / d - 1);
    p.y += dy * (min / d - 1);
    p.z += dz * (min / d - 1);
  }
}

const wrap = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));

export function stepFauna(fauna: Fauna, world: World, player: Vec3, time: number, dt: number) {
  for (const g of fauna.groups) {
    const s = SPECIES[g.species];
    const dx = g.homeX - g.x, dz = g.homeZ - g.z, away = Math.hypot(dx, dz);
    // Paseo sin rumbo fijo; al alejarse del territorio, gira poco a poco hacia casa.
    let turn = Math.sin(time * 0.23 + g.seed) * 0.5 + Math.sin(time * 0.11 + g.seed * 2.7) * 0.4;
    turn *= Math.min(1, (s.speed * 3) / s.roam);
    if (away > s.roam * 0.7) turn += wrap(Math.atan2(dz, dx) - g.heading) * Math.min(1.5, away / s.roam) * Math.min(1.2, (4 * s.speed) / s.roam);
    g.heading += turn * dt;
    const pace = s.gait === 'walk' ? Math.max(0, Math.sin(time * 0.4 + g.seed)) : 1;
    g.vx = Math.cos(g.heading) * s.speed * pace;
    g.vz = Math.sin(g.heading) * s.speed * pace;
    g.x += g.vx * dt;
    g.z += g.vz * dt;
    const top = -2 - s.size[1] * 0.9;
    const target = Math.min(height(world, g.x, g.z) + g.altitude + (s.gait === 'drift' ? 2 : 0.8) * Math.sin(time * 0.3 + g.seed), top);
    g.y += (target - g.y) * 0.5 * dt;
  }

  for (const a of fauna.animals) {
    const s = SPECIES[a.species], g = fauna.groups[a.group];
    if (s.gait === 'walk') {
      a.x = g.x;
      a.z = g.z;
      a.y = height(world, g.x, g.z);
      a.vx = g.vx;
      a.vz = g.vz;
      a.yaw = Math.PI / 2 - g.heading; // los cangrejos van de lado
      a.phase += Math.hypot(g.vx, g.vz) * 14 * dt;
      continue;
    }
    const wobble = s.spread * 0.25;
    let wx = g.vx + (g.x + a.ox + Math.sin(time * 0.7 + a.seed) * wobble - a.x) * 0.8;
    let wy = (g.y + a.oy + Math.sin(time * 0.9 + a.seed * 1.7) * wobble * 0.5 - a.y) * 0.8;
    let wz = g.vz + (g.z + a.oz + Math.cos(time * 0.6 + a.seed) * wobble - a.z) * 0.8;
    let limit = s.speed * 1.7, agility = s.gait === 'drift' ? 1.5 : 2.5 / Math.max(1, a.size * 0.8);

    const px = a.x - player.x, py = a.y - player.y, pz = a.z - player.z, near = Math.hypot(px, py, pz);
    if (near < s.shy && near > 0) {
      const scare = ((s.shy - near) / s.shy) * s.speed * 6 / near;
      wx += px * scare;
      wy += py * scare;
      wz += pz * scare;
      limit *= 2.6;
      agility *= 3;
    }
    const floor = height(world, a.x, a.z) + a.size * 0.55;
    if (a.y < floor + 0.6) wy += (floor + 0.6 - a.y) * 3;

    const want = Math.hypot(wx, wy, wz);
    const k = want > limit ? limit / want : 1;
    a.vx += (wx * k - a.vx) * agility * dt;
    a.vy += (wy * k * 0.8 - a.vy) * agility * dt;
    a.vz += (wz * k - a.vz) * agility * dt;
    a.x += a.vx * dt;
    a.y += a.vy * dt;
    a.z += a.vz * dt;
    if (a.y < floor) a.y = floor;
    if (a.size < 3) pushOut(world, a, a.size * 0.35);

    const flat = Math.hypot(a.vx, a.vz);
    if (s.gait === 'swim') {
      const delta = flat > 0.05 ? wrap(Math.atan2(-a.vz, a.vx) - a.yaw) : 0;
      a.yaw += delta * Math.min(1, 5 * dt);
      a.pitch += (Math.max(-0.7, Math.min(0.7, Math.atan2(a.vy, flat + 0.3))) - a.pitch) * Math.min(1, 4 * dt);
      a.bend += (Math.max(-0.25, Math.min(0.25, delta * 0.8)) - a.bend) * Math.min(1, 4 * dt);
    } else a.yaw += Math.sin(time * 0.3 + a.seed) * 0.3 * dt;
    // Los grandes mueven la cola despacio; los pequeños, deprisa.
    a.phase += ((3 + Math.hypot(flat, a.vy) * 2.4) / Math.max(0.7, a.size)) * dt;
  }
}
