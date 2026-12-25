// El arrecife: relieve, corales, plantas y rocas, generados con semilla. Sin three.js ni DOM.

export type Vec3 = { x: number; y: number; z: number };
export type Decor = {
  kind: string; x: number; y: number; z: number;
  yaw: number; scale: number;
  /** Inclinación siguiendo el terreno: componentes x, z de la normal, ya atenuadas. */
  tiltX: number; tiltZ: number;
  color: string;
};
export type Obstacle = Vec3 & { r: number };
export type World = {
  heights: Float32Array;
  decor: Decor[];
  obstacles: Obstacle[];
  cells: Map<number, Obstacle[]>;
  home: { x: number; z: number };
  /** Conchas para recoger, flotando a media agua. */
  shells: Vec3[];
};

export const RADIUS = 190; // radio nadable
export const SIZE = 588; // lado del terreno: sobra para que la bruma tape el borde
export const GRID = 420; // celdas por lado
const HALF = SIZE / 2;
const CELL = 8; // rejilla de colisiones

const SHELLS = 24;

export const KELP = { x: -105, z: -35, r: 48 };
export const BASIN = { x: 100, z: 95, r: 62 };
const TERRACE = { x: 70, z: -95, r: 55 };

/** Aleatoriedad con semilla (mulberry32). Usa esta y no Math.random para poder repetir partidas. */
export function seededRandom(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Ruido de gradiente 2D, aproximadamente entre -1 y 1. */
export function noise(x: number, z: number) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const corner = (i: number, j: number) => {
    let h = Math.imul(xi + i, 374761393) + Math.imul(zi + j, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    const a = ((h ^ (h >>> 16)) >>> 0) * 1.4629180792671596e-9; // 2π / 2^32
    return Math.cos(a) * (xf - i) + Math.sin(a) * (zf - j);
  };
  const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10), v = zf * zf * zf * (zf * (zf * 6 - 15) + 10);
  return 1.5 * mix(mix(corner(0, 0), corner(1, 0), u), mix(corner(0, 1), corner(1, 1), u), v);
}

const bump = (x: number, z: number, c: { x: number; z: number; r: number }) =>
  1 - smooth(c.r * 0.45, c.r * 1.2, Math.hypot(x - c.x, z - c.z));

/** Cuánto arrecife vivo hay en un punto, de 0 a 1. Manda en el relieve y en la densidad de coral. */
export function reefness(x: number, z: number) {
  const patches = smooth(0.02, 0.42, noise(x / 46 + 3.3, z / 46 - 8.1) + 0.25 * noise(x / 17, z / 17));
  const near = 1 - smooth(16, 60, Math.hypot(x, z)); // junto a casa siempre hay arrecife
  return Math.max(patches, near * 0.85, bump(x, z, TERRACE) * 0.9) * (1 - bump(x, z, KELP) * 0.85) * (1 - bump(x, z, BASIN))
    * (1 - smooth(RADIUS + 5, RADIUS + 45, Math.hypot(x, z)));
}

const canyonDistance = (x: number, z: number) => Math.abs(z - 58 - 26 * Math.sin(x / 36));

function elevation(x: number, z: number) {
  const r = Math.hypot(x, z);
  const reef = reefness(x, z);
  const ridges = 1 - Math.abs(noise(x / 15 + 7, z / 15)) * 2;
  let h = -25 + 4.5 * noise(x / 75, z / 75) + 1.2 * noise(x / 20, z / 20);
  h += reef * (5.5 + 3.2 * ridges + 1.2 * noise(x / 6, z / 6));
  h += bump(x, z, TERRACE) * 6;
  h -= bump(x, z, BASIN) * 30;
  const canyon = (1 - smooth(5.5, 15, canyonDistance(x, z))) * (1 - smooth(110, 150, Math.abs(x)));
  h = mix(h, Math.min(h, -36 + 1.5 * noise(x / 9, z / 9)), canyon);
  h = mix(h, -19 + 0.5 * noise(x / 7, z / 7), 1 - smooth(5, 17, r)); // claro llano en casa
  h -= smooth(RADIUS - 5, RADIUS + 80, r) * 38;
  return Math.min(h + 0.12 * noise(x / 2.3, z / 2.3), -5.5);
}

/** Altura del fondo, interpolada en los mismos triángulos que se dibujan. */
export function height({ heights }: Pick<World, 'heights'>, x: number, z: number) {
  const gx = Math.max(0, Math.min(GRID - 1e-6, ((x + HALF) / SIZE) * GRID));
  const gz = Math.max(0, Math.min(GRID - 1e-6, ((z + HALF) / SIZE) * GRID));
  const i = Math.floor(gx), j = Math.floor(gz), u = gx - i, v = gz - j;
  const at = j * (GRID + 1) + i;
  const a = heights[at], b = heights[at + 1], c = heights[at + GRID + 1], d = heights[at + GRID + 2];
  return u + v < 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
}

export function normal(world: Pick<World, 'heights'>, x: number, z: number): Vec3 {
  const e = 1.4;
  const nx = height(world, x - e, z) - height(world, x + e, z), nz = height(world, x, z - e) - height(world, x, z + e);
  const l = Math.hypot(nx, 2 * e, nz);
  return { x: nx / l, y: (2 * e) / l, z: nz / l };
}

const cellKey = (x: number, z: number) => Math.floor(x / CELL) * 4096 + Math.floor(z / CELL);

/** Saca una esfera de los obstáculos que toca. Devuelve la última normal de choque, o null. */
export function pushOut(world: Pick<World, 'cells'>, p: Vec3, radius: number): Vec3 | null {
  let hit: Vec3 | null = null;
  for (const o of world.cells.get(cellKey(p.x, p.z)) ?? []) {
    const dx = p.x - o.x, dy = p.y - o.y, dz = p.z - o.z, min = o.r + radius;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 >= min * min || d2 === 0) continue;
    const d = Math.sqrt(d2);
    hit = { x: dx / d, y: dy / d, z: dz / d };
    p.x = o.x + hit.x * min;
    p.y = o.y + hit.y * min;
    p.z = o.z + hit.z * min;
  }
  return hit;
}

const PALETTES: Record<string, string[]> = {
  cerebro: ['#ffb84d', '#a9e05a', '#ff8f7a', '#5fd6b0', '#e6a3ff'],
  cuerno: ['#ff8a5c', '#5aa9ff', '#ffd257', '#c98bff', '#ff7fb2'],
  abanico: ['#ff4f8b', '#b04dff', '#ff7a2e', '#ffcf3f'],
  mesa: ['#5fd0c0', '#f2a65a', '#c78bff', '#8fd45f'],
  esponja: ['#ffd02e', '#ff6fae', '#9a6bff', '#ff8436', '#3fc9e0'],
  dedos: ['#ff6f91', '#ffc13d', '#7a7dff', '#4fd6a0'],
  lechuga: ['#ff9f5a', '#79d66a', '#ff7fc0', '#59c4e8', '#c58cff'],
  anemona: ['#ffffff', '#ffd9a8', '#c4ffd9', '#ffc4e4'],
};

/** Radio que ocupan los corales con los que se choca, a escala 1. */
const WIDTH: Record<string, number> = { mesa: 1.45, cerebro: 1, esponja: 0.7 };

export function createWorld(seed: number): World {
  const random = seededRandom(seed);
  const between = (a: number, b: number) => a + (b - a) * random();
  const heights = new Float32Array((GRID + 1) ** 2);
  for (let j = 0; j <= GRID; j++)
    for (let i = 0; i <= GRID; i++) heights[j * (GRID + 1) + i] = elevation((i / GRID) * SIZE - HALF, (j / GRID) * SIZE - HALF);

  const world: World = { heights, decor: [], obstacles: [], cells: new Map(), home: { x: 0, z: 0 }, shells: [] };
  const { decor, obstacles } = world;

  function solid(d: Decor, lx: number, ly: number, lz: number, r: number) {
    if (d.scale < 0.65) return; // lo menudo no estorba el paso
    const c = Math.cos(d.yaw) * d.scale, s = Math.sin(d.yaw) * d.scale;
    obstacles.push({ x: d.x + lx * c + lz * s, y: d.y + ly * d.scale, z: d.z - lx * s + lz * c, r: r * d.scale });
  }

  function place(kind: string, x: number, z: number, scale: number, tilt = 0.6, sink = 0) {
    const n = normal(world, x, z);
    if (n.y < 0.8) tilt = 1; // en pared, los corales crecen hacia fuera
    const palette = PALETTES[kind];
    const d: Decor = {
      kind, x, y: height(world, x, z) - sink * scale, z, scale,
      yaw: between(0, Math.PI * 2), tiltX: n.x * tilt, tiltZ: n.z * tilt,
      // El color va por manchas: los corales vecinos se parecen, como en colonias reales.
      color: palette ? palette[Math.floor((noise(x / 13 + kind.length * 9, z / 13) * 0.5 + 0.5 + between(-0.2, 0.2) + 1) * palette.length) % palette.length] : '#ffffff',
    };
    decor.push(d);
    if (kind === 'cerebro') solid(d, 0, 0.25, 0, 0.88);
    if (kind === 'roca1') solid(d, 0, 0.05, 0, 0.92);
    if (kind === 'roca2') { solid(d, 0, 0.0, 0, 0.8); solid(d, 0, 0.6, 0, 0.6); }
    if (kind === 'roca3') { solid(d, 0.4, -0.1, 0, 0.65); solid(d, -0.4, -0.1, 0, 0.65); }
    if (kind === 'esponja') { solid(d, 0, 0.4, 0, 0.45); solid(d, 0, 1.1, 0, 0.4); }
    if (kind === 'mesa') {
      solid(d, 0, 0.4, 0, 0.3);
      solid(d, 0, 0.8, 0, 0.35);
      for (let i = 0; i < 8; i++) solid(d, Math.cos(i * 0.785) * 0.9, 0.85, Math.sin(i * 0.785) * 0.9, 0.32);
    }
    if (kind === 'arco') for (let i = 0; i <= 14; i++) {
      const a = (i / 14) * Math.PI;
      solid(d, 1.25 * Math.cos(a), 1.25 * Math.sin(a), 0, 0.4 + 0.1 * Math.cos(a) ** 2);
    }
    return d;
  }

  const clear = (x: number, z: number, r: number) => Math.hypot(x, z) > r;
  function scatter(tries: number, put: (x: number, z: number, reef: number) => void, limit = RADIUS + 25) {
    for (let i = 0; i < tries; i++) {
      const r = limit * Math.sqrt(random()), a = random() * Math.PI * 2;
      const x = r * Math.cos(a), z = r * Math.sin(a);
      put(x, z, reefness(x, z));
    }
  }

  // Arcos de roca: puntos de referencia por los que se puede cruzar.
  for (const [x, z, s, yaw] of [[34, -20, 6.5, 0.9], [-30, 36, 5.5, 2.2], [-14, 74, 9, 0.2], [70, -82, 7, 1.4], [-62, -78, 6, 0.4], [118, -10, 7.5, 2.0]]) {
    const d = place('arco', x, z, s, 0, 0.12);
    // place() ya ha creado los obstáculos con un giro al azar: se rehacen con el elegido.
    obstacles.length -= 15;
    d.yaw = yaw;
    for (let i = 0; i <= 14; i++) {
      const a = (i / 14) * Math.PI;
      solid(d, 1.25 * Math.cos(a), 1.25 * Math.sin(a), 0, 0.4 + 0.1 * Math.cos(a) ** 2);
    }
  }

  const rocks = ['roca1', 'roca2', 'roca3'];
  scatter(1500, (x, z, reef) => {
    if (!clear(x, z, 13)) return;
    const wall = 1 - smooth(9, 17, Math.abs(canyonDistance(x, z) - 11));
    if (random() < 0.12 + reef * 0.35 + wall * 0.25) place(rocks[Math.floor(random() * 3)], x, z, between(0.8, 2.2) + (random() < 0.14 ? between(1.5, 4.5) : 0), 0.4, 0.1);
  });

  // Corales: cada especie domina en su mancha, y todas se mezclan un poco.
  const corals: [string, number, number][] = [
    ['cuerno', 1.2, 2.8], ['mesa', 0.8, 1.9], ['cerebro', 0.7, 2.2], ['lechuga', 1.0, 2.4],
    ['dedos', 1.0, 2.2], ['esponja', 0.7, 1.5], ['abanico', 1.0, 2.3],
  ];
  const big: { x: number; z: number; r: number }[] = [];
  scatter(12500, (x, z, reef) => {
    if (!clear(x, z, 7) || random() > reef * (0.35 + 0.65 * smooth(-0.35, 0.25, noise(x / 11 - 5, z / 11)))) return;
    let best = corals[0], score = -9;
    corals.forEach((c, i) => {
      const s = noise(x / 19 + i * 31.7, z / 19 - i * 17.3) + random() * 0.7;
      if (s > score) { score = s; best = c; }
    });
    const scale = between(best[1], best[2]);
    // Los macizos no se amontonan: quedaría feo y el pez se encajaría entre ellos.
    const reach = WIDTH[best[0]];
    if (reach) {
      if (big.some((b) => Math.hypot(b.x - x, b.z - z) < (b.r + reach * scale) * 0.95)) return;
      big.push({ x, z, r: reach * scale });
    }
    place(best[0], x, z, scale, best[0] === 'mesa' ? 0.25 : 0.7);
  });

  // Cobertura menuda: brotes de coral y guijarros que visten el suelo entre las colonias.
  scatter(16000, (x, z, reef) => {
    if (!clear(x, z, 4) || random() > reef * 0.62) return;
    const kind = random() < 0.16 ? rocks[Math.floor(random() * 3)] : corals[Math.floor(random() * corals.length)][0];
    place(kind, x, z, between(0.22, 0.62), 0.8);
  });

  // La anémona de casa y sus vecinas.
  place('anemona', 2.6, -1.4, 2.2, 0.3);
  place('anemona', -3.4, -3.2, 1.5, 0.3);
  scatter(800, (x, z, reef) => {
    if (clear(x, z, 9) && random() < reef * 0.28) place('anemona', x, z, between(1.1, 2.1), 0.5);
  });

  scatter(9000, (x, z) => {
    if (random() < bump(x, z, KELP) * 0.6) place('alga', x, z, Math.min(between(12, 19), -height(world, x, z) - 1), 0);
  });
  // Praderas en la arena.
  scatter(15000, (x, z, reef) => {
    const meadow = smooth(0.12, 0.35, noise(x / 30 + 40, z / 30)) * (1 - reef) + bump(x, z, KELP) * 0.35;
    if (clear(x, z, 6) && height(world, x, z) > -33 && random() < meadow * 0.75) place('hierba', x, z, between(0.9, 2.1), 0.4);
  });
  scatter(2600, (x, z, reef) => {
    const k = random();
    if (!clear(x, z, 4) || height(world, x, z) < -45) return;
    if (k < 0.07) place('almeja', x, z, between(1, 2.2), 0.7);
    else if (k < 0.2) place('estrella', x, z, between(0.7, 1.3), 1);
    else if (k < 0.3 && reef > 0.2) place('erizo', x, z, between(0.7, 1.2), 0.8);
    else if (k < 0.312 && reef > 0.25) place('pulpo', x, z, between(1.2, 1.7), 0.6);
  });
  // Colonias de anguilas jardineras en claros de arena.
  for (let n = 0; n < 9;) {
    const a = random() * Math.PI * 2, r = between(18, RADIUS - 20), cx = r * Math.cos(a), cz = r * Math.sin(a);
    if (reefness(cx, cz) > 0.08 || height(world, cx, cz) < -34) continue;
    for (let i = 0; i < 26; i++) place('anguila', cx + between(-5, 5), cz + between(-5, 5), between(0.8, 1.25), 0);
    n++;
  }

  for (const o of obstacles) {
    const reach = o.r + 2.5; // margen: el mayor radio que se consulta con pushOut
    for (let i = Math.floor((o.x - reach) / CELL); i <= Math.floor((o.x + reach) / CELL); i++)
      for (let j = Math.floor((o.z - reach) / CELL); j <= Math.floor((o.z + reach) / CELL); j++) {
        const key = i * 4096 + j;
        const list = world.cells.get(key);
        if (list) list.push(o);
        else world.cells.set(key, [o]);
      }
  }

  // Conchas: la primera, delante de la salida para que se descubran solas; el resto, bien separadas por todo el mapa.
  world.shells.push({ x: 12.3, y: height(world, 0, 0) + 3.2, z: -6.7 });
  while (world.shells.length < SHELLS) {
    const r = (RADIUS - 12) * Math.sqrt(random()), a = random() * Math.PI * 2, x = r * Math.cos(a), z = r * Math.sin(a);
    const shell = { x, y: Math.min(-2, height(world, x, z) + between(2.5, 7)), z };
    if (world.shells.some((s) => Math.hypot(s.x - x, s.z - z) < 28) || pushOut(world, { ...shell }, 1.2)) continue;
    world.shells.push(shell);
  }
  return world;
}
