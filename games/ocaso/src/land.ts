// El mundo: isla generada por semilla, lo que ha cambiado en ella y sus choques. Sin three.js ni DOM.
// Anfitrión e invitados generan la misma isla; por la red solo viajan los cambios (`Change`).
import { ruinAt, ruinOf, type Ruin } from './ruinas.ts';
import { CAVES, caveAt, dig, wallAt, type CaveState, type Den } from './cuevas.ts';
import type { Stall } from './mercader.ts';
import { BATCH, PIECES, isItem, isPiece, pieceInfo, timed, type Bag, type Item, type Job, type Piece } from './items.ts';

export type Vec = { x: number; z: number };
export const COAST = 112; // radio medio de la isla
export const CELL = 2; // lado de la cuadrícula de construcción
export const REACH = 9; // hasta dónde se construye
const GRID = 4; // lado de las casillas donde se buscan choques
const PAD = 0.7; // más que el radio del cuerpo más grande
export const SEEN = 8; // lado de las casillas exploradas
const TAU = Math.PI * 2;

/** Mulberry32 con el estado fuera, para poder guardarlo y repetirlo. */
export function rand(s: { rng: number }) {
  s.rng = (s.rng + 0x6d2b79f5) | 0;
  let t = Math.imul(s.rng ^ (s.rng >>> 15), 1 | s.rng);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.z - b.z);
export const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Metros de un punto al camino recto entre `a` y `b`. */
function toPath(x: number, z: number, a: Vec, b: Vec) {
  const dx = b.x - a.x, dz = b.z - a.z, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(a.x + dx * t - x, a.z + dz * t - z);
}

/** Ruido de valor suave y repetible, entre 0 y 1. */
export function noise(seed: number) {
  const h = (x: number, y: number) => {
    let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1274126177);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const one = (x: number, y: number) => {
    const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
    return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v;
  };
  return (x: number, y: number) => one(x, y) * 0.55 + one(x * 2.1 + 9, y * 2.1) * 0.3 + one(x * 4.3, y * 4.3 + 5) * 0.15;
}

export type NodeKind = 'cipres' | 'olivo' | 'roca' | 'veta' | 'mata' | 'higuera' | 'rama' | 'canto';
/** `r`: radio de choque; `soft`: no estorba el paso; `back`: segundos hasta que vuelve a crecer.
 * `tool`: 0 hacha, 1 pico, y `hits`, los golpes que cuesta; sin ella se coge a mano en `time` segundos. */
export const NODES: Record<NodeKind, { label: string; hits?: number; time?: number; tool?: number; r: number; soft?: boolean; back: number; gives: [Item, number][] }> = {
  cipres: { label: 'Ciprés', hits: 5, tool: 0, r: 0.42, back: 900, gives: [['madera', 5]] },
  olivo: { label: 'Olivo', hits: 5, tool: 0, r: 0.5, back: 900, gives: [['madera', 6], ['fibra', 1]] },
  roca: { label: 'Roca', hits: 5, tool: 1, r: 0.85, back: 1200, gives: [['piedra', 5]] },
  veta: { label: 'Veta de hierro', hits: 5, tool: 1, r: 0.9, back: 1500, gives: [['mineral', 3], ['piedra', 2]] },
  mata: { label: 'Mata de fibra', hits: 1, tool: 0, r: 0.5, soft: true, back: 600, gives: [['fibra', 2]] },
  higuera: { label: 'Higuera', time: 0.8, r: 0.6, soft: true, back: 480, gives: [['higo', 3], ['fibra', 1]] },
  rama: { label: 'Ramas', time: 0.4, r: 0.35, soft: true, back: 420, gives: [['madera', 2]] },
  canto: { label: 'Piedras sueltas', time: 0.4, r: 0.35, soft: true, back: 420, gives: [['piedra', 2]] },
};
export const STALL = 1.3; // radio del puesto del mercader
export type Node = Vec & { k: NodeKind; s: number; a: number };
export type Prop = Vec & { name: string; a: number; r: number };
export type Site = Vec & { name: string; r: number; ring: number; arca: Vec; /** Qué clase de ruina es; el laberinto no tiene. */ kind?: Ruin };
export type Solid = Vec & { r: number; hx?: number; hz?: number; node?: number; build?: string; soft?: boolean; door?: boolean; low?: boolean; stall?: boolean; cave?: number };
/** `hp`: lo que le queda a una pieza golpeada; sin él, está entera. */
export type Build = { piece: Piece; rot: number; bag?: Bag; hp?: number; /** Segundo en que el huerto está a punto. */ at?: number; /** Lo que se está haciendo en una hoguera o un horno. */ job?: Job };

export type Change =
  | ['t', number] | ['r', number] // recurso agotado, recurso de vuelta
  | ['b', string, Piece, number] | ['x', string] | ['c', string, Bag] // pieza puesta, quitada, contenido de un cofre
  | ['l', number] | ['e', number] // arca vaciada, casilla explorada
  | ['g', string, number] // cuándo da fruto un huerto
  | ['q', number, number, number] // cueva: veces vencida y cuándo reabre
  | ['p', Stall | null] // el mercader llega, vende o se va
  | ['j', string, Job | null] // tanda de una hoguera o un horno
  | ['h', string, number] // aguante que le queda a una pieza
  | ['v', number] // arca llena otra vez
  | ['m']; // el Minotauro ha caído
export type LandState = { g: [number, number][]; b: [string, Piece, number, Bag?, number?, number?][]; l: number[]; e: number[]; /** Veces que ha caído el Minotauro. */ m?: number; /** Tandas en marcha. */ j?: [string, Item, number, number][]; /** Puesto del mercader. */ p?: Stall | null; /** Cuevas. */ q?: [number, number][] };


/** Centro y forma de una casilla. `s|i|j` suelo, `t` techo, `m` mueble, `h` borde a lo largo de x, `v` a lo largo de z. */
export function spot(key: string) {
  const [layer, a, b] = key.split('|'), i = Number(a), j = Number(b);
  return {
    layer, i, j,
    x: (i + (layer === 'v' ? 0 : 0.5)) * CELL, z: (j + (layer === 'h' ? 0 : 0.5)) * CELL,
    hx: layer === 'v' ? 0.13 : CELL / 2, hz: layer === 'h' ? 0.13 : CELL / 2,
  };
}
const LAYER = { suelo: 's', techo: 't', mueble: 'm' } as const;
/** Casilla de una pieza al señalar un punto del suelo: la celda, o su borde más cercano. */
export function keyAt(piece: Piece, x: number, z: number) {
  const slot = PIECES[piece].slot, u = x / CELL, v = z / CELL;
  if (slot !== 'borde') return `${LAYER[slot]}|${Math.floor(u)}|${Math.floor(v)}`;
  return Math.abs(u - Math.round(u)) < Math.abs(v - Math.round(v)) ? `v|${Math.round(u)}|${Math.floor(v)}` : `h|${Math.floor(u)}|${Math.round(v)}`;
}
const KEY = /^[stmhv]\|-?\d{1,2}\|-?\d{1,2}$/;
export const fits = (piece: Piece, key: unknown): key is string => {
  if (typeof key !== 'string' || !KEY.test(key)) return false;
  const slot = PIECES[piece].slot;
  return slot === 'borde' ? key[0] === 'h' || key[0] === 'v' : key[0] === LAYER[slot];
};
export const ROOF_SIDES = (i: number, j: number) => ({
  cells: [`t|${i - 1}|${j}`, `t|${i + 1}|${j}`, `t|${i}|${j - 1}`, `t|${i}|${j + 1}`],
  edges: [`v|${i}|${j}`, `v|${i + 1}|${j}`, `h|${i}|${j}`, `h|${i}|${j + 1}`],
});

export class Land {
  seed: number;
  nodes: Node[] = [];
  props: Prop[] = [];
  sites: Site[] = [];
  paths: [Vec, Vec][] = [];
  gone = new Map<number, number>(); // recurso -> segundo en que vuelve
  builds = new Map<string, Build>();
  looted = new Set<number>();
  seen = new Set<number>();
  lair = 0; // ruina del Minotauro: la más alejada
  beaten = 0;
  stall: Stall | null = null;
  caves: CaveState[] = CAVES.map(() => ({ n: 0, at: 0 }));
  dens: Den[] = [];
  mouths: (Vec & { a: number })[] = []; // entradas, en la isla
  rev = 0; // cambia con las construcciones
  private grid = new Map<number, Solid[]>();
  private n: ReturnType<typeof noise>;

  constructor(seed: number, state?: LandState) {
    this.seed = seed;
    this.n = noise(seed);
    this.generate();
    if (state) this.load(state);
  }

  // --- Forma de la isla ---
  /** Metros hasta el agua: negativo dentro del mar. */
  shore(x: number, z: number) {
    const cave = caveAt({ x, z });
    if (cave >= 0) return this.dens[cave] ? wallAt(this.dens[cave], x, z, (this.n(x * 0.22, z * 0.22 + 40) - 0.45) * 3.4) : -9;
    const d = Math.hypot(x, z) || 1, a = x / d, b = z / d;
    return COAST + (this.n(a * 2.2 + 50, b * 2.2 + 50) - 0.5) * 34 + (this.n(a * 7 + 90, b * 7) - 0.5) * 7 - d;
  }
  /** El mismo punto si está en la isla; si está en una cueva, delante de su boca. */
  surface(p: Vec): Vec {
    const i = caveAt(p), m = this.mouths[i];
    return m ? { x: m.x + Math.sin(m.a) * 3.2, z: m.z + Math.cos(m.a) * 3.2 } : { x: p.x, z: p.z };
  }
  /** Cuánto hay de calzada en un punto, de 0 a 1. */
  road(x: number, z: number) {
    const w = (this.n(x * 0.35 + 40, z * 0.35) - 0.5) * 2.2;
    let k = 1 - smooth(5, 6.8, Math.hypot(x, z) + w);
    for (const s of this.sites) k = Math.max(k, 1 - smooth(s.r - 1.6, s.r, dist(s, { x, z }) + w));
    for (const [a, b] of this.paths) {
      const d = toPath(x, z, a, b);
      if (d > 5) continue;
      k = Math.max(k, (1 - smooth(1.3, 2.5, d + w * 0.8)) * smooth(0.3, 0.52, this.n(x * 0.11, z * 0.11 + 70)) );
    }
    return k;
  }
  /** Tierra pisada o arena frente a hierba. */
  bare(x: number, z: number, road = this.road(x, z), shore = this.shore(x, z)) {
    let trail = 0;
    for (const [a, b] of this.paths) trail = Math.max(trail, 1 - smooth(1.2, 3, toPath(x, z, a, b)));
    return Math.min(1, Math.max(road * 0.85, trail * 0.9, smooth(0.5, 0.74, this.n(x * 0.09, z * 0.09)) * 0.9, 1 - smooth(5, 10, shore)));
  }

  private generate() {
    const s = { rng: this.seed ^ 0x5eed }, spin = rand(s) * TAU;
    // Tres ruinas cerca y cuatro lejos, unidas por caminos.
    for (let i = 0; i < 7; i++) {
      const ring = i < 3 ? 1 : 2, a = spin + (ring === 1 ? (i / 3) * TAU : ((i - 3) / 4) * TAU + 0.5) + (rand(s) - 0.5) * 0.5;
      const d = ring === 1 ? 42 + rand(s) * 10 : 74 + rand(s) * 10, x = Math.sin(a) * d, z = Math.cos(a) * d;
      const from = ring === 1 ? { x: 0, z: 0 } : this.sites.slice(0, 3).reduce((p, q) => (dist(p, { x, z }) < dist(q, { x, z }) ? p : q));
      this.paths.push([{ x: from.x, z: from.z }, { x, z }]);
      this.sites.push({ x, z, name: '', r: 7.5 + ring, ring, arca: { x, z } });
    }
    for (const _ of this.sites) rand(s); // antes sorteaba los nombres: sin esto cambiaría la isla de las partidas guardadas
    this.lair = this.sites.reduce((far, o, i) => (Math.hypot(o.x, o.z) > Math.hypot(this.sites[far].x, this.sites[far].z) ? i : far), 0);
    this.sites[this.lair].name = 'El laberinto';
    const count = [0, 0, 0];
    this.sites.forEach((site, i) => {
      if (i === this.lair) return;
      site.kind = ruinAt(this.seed, site.ring, count[site.ring]++);
      site.name = ruinOf(site.kind).places[this.sites.filter((o) => o.kind === site.kind).length - 1];
    });

    const prop = (name: string, x: number, z: number, a: number, r: number) => { this.props.push({ name, x, z, a, r }); if (r) this.add({ x, z, r }); };
    const onPath = (x: number, z: number) => this.paths.some(([a, b]) => toPath(x, z, a, b) < 2.4);
    const columns = (c: Vec, count: number, near: number, far: number) => {
      const placed: Vec[] = [];
      for (let tries = 0; placed.length < count && tries < 200; tries++) {
        const a = rand(s) * TAU, d = near + rand(s) * (far - near), p = { x: c.x + Math.sin(a) * d, z: c.z + Math.cos(a) * d };
        if (onPath(p.x, p.z) || placed.some((q) => dist(p, q) < 3.6)) continue; // siempre se cabe entre dos
        placed.push(p);
        const k = rand(s), square = Math.floor(rand(s) * 4) * (Math.PI / 2) + (rand(s) - 0.5) * 0.3;
        if (k < 0.28) prop(`caida${1 + Math.floor(rand(s) * 2)}`, p.x, p.z, rand(s) * TAU, 1.05);
        else prop(k < 0.55 ? 'columna' : `columna_rota${1 + Math.floor(rand(s) * 3)}`, p.x, p.z, square, 0.7);
        if (rand(s) < 0.35) prop(rand(s) < 0.5 ? 'anfora' : 'anfora_rota', p.x + 1, p.z + 0.5, rand(s) * TAU, 0);
      }
    };
    const fire = (x: number, z: number) => prop('brasero', x, z, 0, 0.5);
    // Plaza de partida: despejada, con dos braseros.
    columns({ x: 0, z: 0 }, 5, 6.5, 8.5);
    for (const [x, z] of [[-3.6, -3.6], [3.6, 3.6]]) fire(x, z);
    this.sites.forEach((site, i) => {
      const a = Math.atan2(this.paths[i][0].x - site.x, this.paths[i][0].z - site.z); // hacia donde llega el camino
      const back = { x: site.x - Math.sin(a) * 3.4, z: site.z - Math.cos(a) * 3.4 };
      site.arca = back;
      this.props.push({ name: 'arca', ...back, a: a - Math.PI / 2, r: 0 });
      this.add({ ...back, r: 0.7 });
      for (const side of [-1, 1]) {
        const p = { x: back.x + side * 1.45, z: back.z - side * 1.45 }; // a izquierda y derecha en pantalla: si no, uno taparía el arca
        fire(p.x, p.z);
      }
      // Arco por el que entra el camino: sus dos pilares chocan.
      const g = { x: site.x + Math.sin(a) * site.r, z: site.z + Math.cos(a) * site.r };
      this.props.push({ name: 'arco_ruina', ...g, a: a - Math.PI / 2, r: 0 });
      for (const side of [-1, 1]) this.add({ x: g.x + Math.cos(a) * side * 1.75, z: g.z - Math.sin(a) * side * 1.75, r: 0.72 });
      columns(site, 6 + site.ring * 2, 5.2, site.r + 1.5);
    });

    // --- Recursos: una rejilla con cada punto movido, más densa donde el ruido dice bosque ---
    const S = 3.8, half = Math.ceil((COAST + 22) / S);
    const put = (k: NodeKind, x: number, z: number) => {
      const i = this.nodes.length;
      this.nodes.push({ k, x, z, s: 0.85 + rand(s) * 0.35, a: rand(s) * TAU });
      this.add({ x, z, r: NODES[k].r, node: i, soft: NODES[k].soft });
    };
    const clear = (x: number, z: number, gap: number) => !this.near(x, z).some((o) => dist(o, { x, z }) < o.r + gap);
    for (const site of this.sites) for (let i = 0, tries = 0; i < 2 + site.ring && tries < 60; tries++) {
      const a = rand(s) * TAU, d = site.r + 1 + rand(s) * 4, x = site.x + Math.sin(a) * d, z = site.z + Math.cos(a) * d;
      if (onPath(x, z) || !clear(x, z, 1.4) || this.shore(x, z) < 6) continue;
      put('veta', x, z);
      i++;
    }
    for (let j = -half; j <= half; j++) for (let i = -half; i <= half; i++) {
      const x = (i + 0.5 + (rand(s) - 0.5) * 0.6) * S, z = (j + 0.5 + (rand(s) - 0.5) * 0.6) * S, k = rand(s), t = rand(s), d = Math.hypot(x, z);
      if (d < 11 || this.shore(x, z) < 7 || onPath(x, z) || this.sites.some((o) => dist(o, { x, z }) < o.r + 0.5) || !clear(x, z, 1)) continue;
      const wood = this.n(x * 0.035 + 11, z * 0.035 + 23), dense = smooth(0.36, 0.6, wood) * smooth(12, 30, d);
      if (k < 0.1 + dense * 0.62) put(t < 0.52 ? 'cipres' : 'olivo', x, z);
      else if (k > 0.94) put('roca', x, z);
      else if (k > 0.8) put(t < 0.24 ? 'higuera' : 'mata', x, z);
    }
    // Ramas y cantos sueltos, para las primeras herramientas. Al final: así no cambia el número de los demás en las partidas guardadas.
    const loose = (count: number, from: number, to: number) => {
      for (let i = 0, tries = 0; i < count && tries < count * 8; tries++) {
        const a = rand(s) * TAU, d = from + rand(s) * (to - from), x = Math.sin(a) * d, z = Math.cos(a) * d;
        if (this.shore(x, z) < 6 || !clear(x, z, 0.8)) continue;
        put(i % 2 ? 'canto' : 'rama', x, z);
        i++;
      }
    };
    loose(14, 5, 17);
    loose(130, 18, COAST);
    // Lo que distingue a cada ruina, a los lados del arca. Al final: si chocara antes, movería los recursos de las partidas guardadas.
    this.sites.forEach((site, i) => {
      if (!site.kind) return;
      const a = Math.atan2(this.paths[i][0].x - site.x, this.paths[i][0].z - site.z);
      for (const side of [-1, 1]) prop(ruinOf(site.kind).decor, site.x + Math.sin(a + side * 1.75) * 4.1, site.z + Math.cos(a + side * 1.75) * 4.1, a + side * 0.6, 0.6);
    });
    // Bocas de las cuevas, con su propio azar y en claros: así tampoco cambia nada de lo anterior.
    const own = { rng: this.seed ^ 0xb0ca };
    for (let k = 0; k < 4; k++) rand(own);
    CAVES.forEach((_, i) => {
      for (let tries = 0; ; tries++) {
        const a = rand(own) * TAU, d = [34, 60, 84][i] + rand(own) * 14, x = Math.sin(a) * d, z = Math.cos(a) * d, gap = tries < 300 ? 3.4 : tries < 600 ? 1.5 : -99;
        if (this.shore(x, z) < 10 || (tries < 600 && (this.sites.some((o) => dist(o, { x, z }) < o.r + 10) || this.mouths.some((o) => dist(o, { x, z }) < 30) || onPath(x, z)))) continue;
        if (this.nodes.some((o) => dist(o, { x, z }) < NODES[o.k].r + (NODES[o.k].soft ? gap - 1.2 : gap))) continue;
        this.mouths.push({ x, z, a: Math.PI / 4 }); // de cara a la cámara
        prop('boca', x, z, -Math.PI / 4, 2);
        break;
      }
      this.dig(i);
    });
  }

  // --- Choques ---
  private cells(o: Solid) {
    const rx = (o.hx ?? o.r) + PAD, rz = (o.hz ?? o.r) + PAD, out: number[] = [];
    for (let i = Math.floor((o.x - rx) / GRID); i <= Math.floor((o.x + rx) / GRID); i++)
      for (let j = Math.floor((o.z - rz) / GRID); j <= Math.floor((o.z + rz) / GRID); j++) out.push(i * 1000 + j);
    return out;
  }
  /** Abre por dentro una cueva: sala a sala, y sus rocas. */
  private dig(i: number) {
    const s = { rng: Math.imul(this.seed ^ 0xca7e, 31) ^ Math.imul(i + 1, 374761393) ^ Math.imul(this.caves[i].n + 1, 668265263) };
    for (let k = 0; k < 4; k++) rand(s);
    for (const [cell, list] of this.grid) if (list.some((o) => o.cave === i)) this.grid.set(cell, list.filter((o) => o.cave !== i));
    const den = this.dens[i] = dig(i, this.caves[i].n, () => rand(s));
    for (const o of den.rocks) this.add({ ...o, cave: i });
    for (const o of [...den.fires, ...den.decor]) this.add({ x: o.x, z: o.z, r: 0.5, cave: i });
    this.rev++;
  }
  private add(o: Solid) {
    for (const c of this.cells(o)) {
      const list = this.grid.get(c);
      if (list) list.push(o); else this.grid.set(c, [o]);
    }
  }
  /** Lo que hay cerca de un punto, también lo que no estorba. No incluye recursos agotados. */
  near(x: number, z: number): Solid[] {
    const list = this.grid.get(Math.floor(x / GRID) * 1000 + Math.floor(z / GRID)) ?? [];
    return this.gone.size ? list.filter((o) => o.node === undefined || !this.gone.has(o.node)) : list;
  }
  /** Recursos a menos de `r` metros de un punto. */
  nodesNear(x: number, z: number, r: number) {
    const found = new Set<number>();
    for (let i = Math.floor((x - r) / GRID); i <= Math.floor((x + r) / GRID); i++) for (let j = Math.floor((z - r) / GRID); j <= Math.floor((z + r) / GRID); j++)
      for (const o of this.grid.get(i * 1000 + j) ?? []) if (o.node !== undefined && !this.gone.has(o.node) && dist(o, { x, z }) < r + o.r) found.add(o.node);
    return [...found];
  }
  /** Saca un cuerpo de los obstáculos y del agua. Devuelve la normal del último choque. */
  collide(b: Vec, r: number, friend: boolean): Vec | null {
    let normal: Vec | null = null;
    for (let pass = 0; pass < 2; pass++) for (const o of this.near(b.x, b.z)) { // dos pasadas: las esquinas de un muro
      if (o.soft || (o.door && friend)) continue;
      const p = nearest(o, b), dx = b.x - p.x, dz = b.z - p.z, d = Math.hypot(dx, dz), min = r + (o.hx ? 0 : o.r);
      if (d >= min) continue;
      if (d > 1e-6) normal = { x: dx / d, z: dz / d };
      else normal = o.hx && o.hx < o.hz! ? { x: Math.sign(b.x - o.x) || 1, z: 0 } : o.hx ? { x: 0, z: Math.sign(b.z - o.z) || 1 } : { x: 1, z: 0 };
      b.x = p.x + normal.x * min;
      b.z = p.z + normal.z * min;
    }
    if (caveAt(b) >= 0) { // en una cueva se aparta de la pared hacia donde haya más sitio
      for (let pass = 0; pass < 3; pass++) {
        const out = r + 0.25 - this.shore(b.x, b.z);
        if (out <= 0) break;
        const x = this.shore(b.x + 0.2, b.z) - this.shore(b.x - 0.2, b.z), z = this.shore(b.x, b.z + 0.2) - this.shore(b.x, b.z - 0.2), d = Math.hypot(x, z) || 1;
        normal = { x: x / d, z: z / d };
        b.x += normal.x * Math.min(out, 1);
        b.z += normal.z * Math.min(out, 1);
      }
      return normal;
    }
    const d = Math.hypot(b.x, b.z), out = 1.2 + r - (d > 80 ? this.shore(b.x, b.z) : 99);
    if (out > 0) {
      b.x -= (b.x / d) * out;
      b.z -= (b.z / d) * out;
    }
    return normal;
  }
  /** Distancia de un punto al borde de una pieza. */
  gap(key: string, p: Vec) {
    const c = spot(key), r = pieceInfo(this.builds.get(key)!.piece).r;
    return r ? dist(c, p) - r : dist(nearest({ ...c, r: 0 }, p), p);
  }
  /** ¿Choca ahí una flecha? Pasan por encima de las estacas y de las matas. */
  blocks(p: Vec) {
    if (caveAt(p) >= 0 && this.shore(p.x, p.z) < 0) return true;
    return this.near(p.x, p.z).some((o) => !o.soft && !o.low && (dist(nearest(o, p), p) < (o.hx ? 0.05 : o.r)));
  }
  roofed(p: Vec) { return this.builds.has(`t|${Math.floor(p.x / CELL)}|${Math.floor(p.z / CELL)}`); }
  private rooms = { rev: -1, at: new Map<number, number>() };
  /** Recinto cerrado por muros y puertas en el que está un punto; 0: al aire libre. Las estacas no cierran. */
  room(p: Vec): number {
    const W = 1000, cell = (i: number, j: number) => i * W + j;
    if (this.rooms.rev !== this.rev) { // las celdas a las que no se llega desde fuera son interiores
      const at = new Map<number, number>(), sides = new Set<string>(), all: [number, number][] = [];
      for (const [k, b] of this.builds) if (b.piece !== 'estacas' && (k[0] === 'h' || k[0] === 'v')) { sides.add(k); const { i, j } = spot(k); all.push([i, j]); }
      const is = all.map(([i]) => i), js = all.map(([, j]) => j), i0 = Math.min(...is) - 1, i1 = Math.max(...is) + 1, j0 = Math.min(...js) - 1, j1 = Math.max(...js) + 1;
      const flood = (i: number, j: number, id: number) => {
        const todo = [[i, j]];
        at.set(cell(i, j), id);
        while (todo.length) {
          const [a, b] = todo.pop()!;
          for (const [x, y, side] of [[a - 1, b, `v|${a}|${b}`], [a + 1, b, `v|${a + 1}|${b}`], [a, b - 1, `h|${a}|${b}`], [a, b + 1, `h|${a}|${b + 1}`]] as [number, number, string][]) {
            if (x < i0 || x > i1 || y < j0 || y > j1 || at.has(cell(x, y)) || sides.has(side)) continue;
            at.set(cell(x, y), id);
            todo.push([x, y]);
          }
        }
      };
      if (all.length > 3) {
        flood(i0, j0, 0);
        let id = 0;
        for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) if (!at.has(cell(i, j))) flood(i, j, ++id);
      }
      this.rooms = { rev: this.rev, at };
    }
    return this.rooms.at.get(cell(Math.floor(p.x / CELL), Math.floor(p.z / CELL))) ?? 0;
  }
  /** ¿Hay un muro entre dos cuerpos? Sin esto se pegaría a través de las paredes. Con `hand`, para usar cosas: no cuentan las puertas, que se abren solas, ni la pieza `hand`. */
  walled(a: Vec, b: Vec, hand?: string) {
    if (!this.builds.size) return false;
    const steps = Math.ceil(dist(a, b) / 0.2);
    for (let i = 1; i < steps; i++) {
      const p = { x: a.x + ((b.x - a.x) * i) / steps, z: a.z + ((b.z - a.z) * i) / steps };
      if (this.near(p.x, p.z).some((o) => o.hx && !o.low && (hand === undefined || (!o.door && o.build !== hand)) && Math.abs(p.x - o.x) < o.hx && Math.abs(p.z - o.z) < o.hz!)) return true;
    }
    return false;
  }
  /** ¿Cabe un cuerpo sin tocar nada? */
  free(p: Vec, r: number) {
    return this.shore(p.x, p.z) > (caveAt(p) < 0 ? 4 : r + 0.4) && !this.near(p.x, p.z).some((o) => !o.soft && dist(nearest(o, p), p) < r + (o.hx ? 0 : o.r));
  }

  // --- Construcción ---
  /** Por qué no se puede poner una pieza ahí, o null si se puede. No mira el coste. */
  problem(piece: Piece, key: string, bodies: Vec[]): string | null {
    const c = spot(key), info = pieceInfo(piece);
    if (caveAt(c) >= 0) return 'Bajo tierra no se construye';
    if (this.builds.has(key)) return 'Ya hay algo ahí';
    if (this.shore(c.x, c.z) < 4) return 'Demasiado cerca del agua';
    const edge = info.slot === 'borde', box: Solid = { x: c.x, z: c.z, r: 0, hx: edge ? c.hx : CELL / 2 - 0.1, hz: edge ? c.hz : CELL / 2 - 0.1 };
    const around = new Set([[-1, -1], [-1, 1], [1, -1], [1, 1]].flatMap(([i, j]) => this.near(c.x + i * 0.9, c.z + j * 0.9)));
    if (info.slot !== 'techo') for (const o of around) {
      if (o.build || o.soft) continue; // las plantas se quitan al construir
      const hit = info.slot === 'mueble' ? dist(o, c) < o.r + info.r! : dist(nearest(box, o), o) < o.r - 0.05;
      if (hit) return o.stall ? 'Ahí está el mercader' : o.node === undefined ? 'Hay una ruina en medio' : 'Hay que despejar el terreno antes';
    }
    if (info.slot === 'mueble' && bodies.some((b) => dist(b, c) < info.r! + 0.5)) return 'Hay alguien en medio';
    if (info.slot === 'techo') {
      const { cells, edges } = ROOF_SIDES(c.i, c.j);
      if (!cells.some((k) => this.builds.has(k)) && !edges.some((k) => this.builds.has(k) && this.builds.get(k)!.piece !== 'estacas')) return 'Necesita un muro o un tejado al lado';
    }
    return null;
  }
  /** Pieza que se quitaría al señalar un punto: primero la del tipo elegido, luego lo que haya encima. */
  pieceAt(x: number, z: number, piece: Piece) {
    const cell = `${Math.floor(x / CELL)}|${Math.floor(z / CELL)}`;
    return [keyAt(piece, x, z), `m|${cell}`, keyAt('muro', x, z), `t|${cell}`, `s|${cell}`].find((k) => this.builds.has(k)) ?? null;
  }

  /** Tejados que se han quedado sin ningún muro que los sujete, ni directamente ni a través de otros. */
  loose() {
    const left = new Set([...this.builds.keys()].filter((k) => k[0] === 't'));
    const held = [...left].filter((k) => { const c = spot(k); return ROOF_SIDES(c.i, c.j).edges.some((e) => this.builds.has(e) && this.builds.get(e)!.piece !== 'estacas'); });
    held.forEach((k) => left.delete(k));
    while (held.length) { const c = spot(held.pop()!); for (const k of ROOF_SIDES(c.i, c.j).cells) if (left.delete(k)) held.push(k); }
    return [...left];
  }

  // --- Cambios y guardado ---
  apply(c: Change) {
    switch (c[0]) {
      case 't': this.gone.set(c[1], Infinity); break;
      case 'r': this.gone.delete(c[1]); break;
      case 'b': this.place(c[1], { piece: c[2], rot: c[3], bag: c[2] === 'cofre' ? {} : undefined }); break;
      case 'x': {
        this.builds.delete(c[1]);
        for (const [cell, list] of this.grid) if (list.some((o) => o.build === c[1])) this.grid.set(cell, list.filter((o) => o.build !== c[1]));
        this.rev++;
        break;
      }
      case 'c': { const b = this.builds.get(c[1]); if (b) b.bag = c[2]; break; }
      case 'h': { const b = this.builds.get(c[1]); if (b) b.hp = c[2] < (pieceInfo(b.piece).hp ?? 0) ? c[2] : undefined; break; }
      case 'g': { const b = this.builds.get(c[1]); if (b) b.at = c[2]; break; }
      case 'q': { const again = this.caves[c[1]].n !== c[2]; this.caves[c[1]] = { n: c[2], at: c[3] }; if (again) this.dig(c[1]); break; }
      case 'p': {
        if (this.stall?.day !== c[1]?.day) {
          for (const [cell, list] of this.grid) if (list.some((o) => o.stall)) this.grid.set(cell, list.filter((o) => !o.stall));
          if (c[1]) this.add({ x: c[1].x, z: c[1].z, r: STALL, stall: true });
        }
        this.stall = c[1];
        break;
      }
      case 'j': { const b = this.builds.get(c[1]); if (b) b.job = c[2] ?? undefined; break; }
      case 'l': this.looted.add(c[1]); break;
      case 'v': this.looted.delete(c[1]); break;
      case 'e': this.seen.add(c[1]); break;
      case 'm': this.beaten++; break;
    }
  }
  private place(key: string, b: Build) {
    const c = spot(key), info = pieceInfo(b.piece);
    this.builds.set(key, b);
    this.rev++;
    if (info.slot === 'borde') this.add({ x: c.x, z: c.z, r: 0, hx: c.hx, hz: c.hz, build: key, door: b.piece === 'puerta', low: b.piece === 'estacas' });
    else if (info.slot === 'mueble') this.add({ x: c.x, z: c.z, r: info.r!, build: key, low: b.piece === 'huerto' });
  }
  save(): LandState {
    return {
      g: [...this.gone], l: [...this.looted], e: [...this.seen], m: this.beaten, p: this.stall, q: this.caves.map(({ n, at }) => [n, Math.round(at)]),
      j: [...this.builds].flatMap(([k, { job }]) => (job ? [[k, job.k, job.n, Math.round(job.at)] as [string, Item, number, number]] : [])),
      b: [...this.builds].map(([k, b]) => (b.at !== undefined ? [k, b.piece, b.rot, {}, b.hp ?? 0, Math.round(b.at)] : b.hp ? [k, b.piece, b.rot, b.bag ?? {}, b.hp] : b.bag ? [k, b.piece, b.rot, b.bag] : [k, b.piece, b.rot])),
    };
  }
  /** Admite datos de un archivo o de la red: lo que no encaja se ignora. */
  private load(s: LandState) {
    const list = (v: unknown): any[] => (Array.isArray(v) ? v : []);
    for (const g of list(s.g)) if (this.nodes[g?.[0]]) this.gone.set(g[0], Number.isFinite(g[1]) ? g[1] : Infinity);
    for (const b of list(s.b)) if (isPiece(b?.[1]) && fits(b[1], b[0]) && !this.builds.has(b[0])) {
      this.place(b[0], { piece: b[1], rot: Math.abs(Math.trunc(Number(b[2]) || 0)) % 4, bag: b[1] === 'cofre' ? cleanBag(b[3]) : undefined });
      if (b[1] === 'huerto') this.apply(['g', b[0], Number.isFinite(b[5]) ? b[5] : 0]);
      if (Number(b[4]) > 0) this.apply(['h', b[0], Number(b[4])]);
    }
    for (const j of list(s.j)) {
      const b = this.builds.get(j?.[0]), at = b?.piece;
      if ((at === 'hoguera' || at === 'horno') && timed(at).some((r) => r.id === j[1]) && Number.isInteger(j[2]) && j[2] > 0 && Number.isFinite(j[3])) b!.job = { k: j[1], n: Math.min(BATCH, j[2]), at: j[3] };
    }
    list(s.q).slice(0, CAVES.length).forEach((q, i) => { if (Number.isInteger(q?.[0]) && q[0] >= 0 && Number.isFinite(q[1])) this.apply(['q', i, Math.min(99, q[0]), Math.max(0, q[1])]); });
    if (s.p && [s.p.x, s.p.z, s.p.day].every(Number.isFinite)) this.apply(['p', { x: s.p.x, z: s.p.z, day: s.p.day, left: list(s.p.left).map((n) => (Number.isInteger(n) ? Math.max(0, n) : 0)) }]);
    for (const i of list(s.l)) if (this.sites[i]) this.looted.add(i);
    this.beaten = Number.isInteger(s.m) ? Math.max(0, Math.min(99, s.m!)) : 0;
    for (const i of list(s.e)) if (Number.isInteger(i)) this.seen.add(i);
  }
}

export function cleanBag(raw: unknown): Bag {
  const bag: Bag = {};
  if (raw && typeof raw === 'object') for (const [k, n] of Object.entries(raw)) if (isItem(k) && Number.isInteger(n) && n > 0) bag[k] = Math.min(n, 9999);
  return bag;
}
export const seenAt = (x: number, z: number) => (Math.floor(x / SEEN) + 50) * 100 + Math.floor(z / SEEN) + 50;

function nearest(o: Solid, p: Vec): Vec {
  if (!o.hx) return o;
  return { x: Math.max(o.x - o.hx, Math.min(o.x + o.hx, p.x)), z: Math.max(o.z - o.hz!, Math.min(o.z + o.hz!, p.z)) };
}
