// Reglas del juego, sin three.js ni DOM. El anfitrión ejecuta `step`; los invitados solo `stepPlayer`, para predecirse.

export type Vec = { x: number; z: number };
/** Orden de un jugador para un paso. `a`: ángulo al que apunta, con dirección (sin a, cos a). `b`: botones.
 * `l`: parte del avance del golpe que se usa (0-1), para llegar al enemigo sin pasarse de largo. */
export type Cmd = { n: number; x: number; z: number; a: number; b: number; w: number; l: number };
export const ATTACK = 1, SPECIAL = 2, DODGE = 4;

export const STEP = 1 / 60;
export const ARENA = 20; // radio del claro
export const MAX_PLAYERS = 4;
export const MAX_HP = 100;
export const MAX_ST = 100;
export const PLAYER_R = 0.45;
const SPEED = 6.4;
const GRIP = 0.24; // cuánto se acerca la velocidad a la pedida en cada paso: arranca y frena en unas centésimas
export const ROLL = { dur: 0.34, speed: 14, safe: 0.28, cost: 22 };
const QUEUE = 0.25; // un botón pulsado un poco antes de tiempo se guarda
const COMBO_GAP = 0.45;
const RESPAWN = 8;

export type Move = {
  /** `free`: desde aquí se puede encadenar otro golpe o salir andando; `lunge`: metros de avance hasta el golpe. */
  dur: number; hits: number[]; free: number; dmg: number; range: number; arc: number;
  lunge: number; push: number; heavy?: boolean; arrows?: number; walk: number;
};
export type Weapon = { name: string; combo: Move[]; special: Move; cost: number };
const TAU = Math.PI * 2;
export const WEAPONS: Weapon[] = [
  {
    name: 'Gladius', cost: 35,
    combo: [
      { dur: 0.44, hits: [0.12], free: 0.25, dmg: 13, range: 2.3, arc: 2.2, lunge: 1.1, push: 3.5, walk: 0.3 },
      { dur: 0.44, hits: [0.11], free: 0.25, dmg: 13, range: 2.3, arc: 2.2, lunge: 1.1, push: 3.5, walk: 0.3 },
      { dur: 0.68, hits: [0.23], free: 0.46, dmg: 28, range: 2.6, arc: 2, lunge: 1.7, push: 11, heavy: true, walk: 0.1 },
    ],
    special: { dur: 0.66, hits: [0.16, 0.38], free: 0.52, dmg: 22, range: 2.9, arc: TAU, lunge: 0, push: 9, heavy: true, walk: 0.6 },
  },
  {
    name: 'Lanza', cost: 35,
    combo: [
      { dur: 0.5, hits: [0.15], free: 0.31, dmg: 17, range: 3.5, arc: 0.7, lunge: 0.9, push: 5, walk: 0.25 },
      { dur: 0.5, hits: [0.14], free: 0.31, dmg: 17, range: 3.5, arc: 0.7, lunge: 0.9, push: 5, walk: 0.25 },
      { dur: 0.76, hits: [0.26], free: 0.54, dmg: 32, range: 3.4, arc: 3.4, lunge: 0.8, push: 12, heavy: true, walk: 0.1 },
    ],
    special: { dur: 0.62, hits: [0.14, 0.23, 0.32, 0.41], free: 0.5, dmg: 15, range: 2.6, arc: 1.7, lunge: 6, push: 7, heavy: true, walk: 0 },
  },
  {
    name: 'Arco', cost: 40,
    combo: [
      { dur: 0.52, hits: [0.18], free: 0.34, dmg: 15, range: 0, arc: 0, lunge: 0, push: 3, arrows: 1, walk: 0.5 },
      { dur: 0.52, hits: [0.18], free: 0.34, dmg: 15, range: 0, arc: 0, lunge: 0, push: 3, arrows: 1, walk: 0.5 },
      { dur: 0.7, hits: [0.28], free: 0.5, dmg: 28, range: 0, arc: 0, lunge: 0, push: 10, arrows: 1, heavy: true, walk: 0.35 },
    ],
    special: { dur: 0.78, hits: [0.3], free: 0.56, dmg: 15, range: 0, arc: 0.8, lunge: 0, push: 7, arrows: 5, heavy: true, walk: 0.15 },
  },
];

export type PlayerAct = 'idle' | 'atk' | 'esp' | 'roll' | 'down';
export type Player = Vec & {
  id: number; name: string; a: number; hp: number; st: number; w: number;
  act: PlayerAct; t: number; combo: number; gap: number; inv: number;
  q: number; qt: number; dx: number; dz: number; mx: number; mz: number; vx: number; vz: number; go: number; kills: number;
};
export type Kind = 'lobo' | 'satiro' | 'legionario';
export type EnemyAct = 'move' | 'wind' | 'atk' | 'rest' | 'stun';
export type Enemy = Vec & {
  id: number; k: Kind; a: number; hp: number; act: EnemyAct; t: number;
  hit: boolean; side: number; vx: number; vz: number;
};
export type Shot = Vec & { id: number; a: number; v: number; own: number; dmg: number; push: number; heavy: boolean; life: number };
export type Ev = {
  id: number; tick: number; k: 'hit' | 'block' | 'die' | 'hurt' | 'down' | 'wave' | 'clear' | 'spawn';
  x: number; z: number; n: number; who: string; by: number;
};
export type Obstacle = Vec & { r: number; kind: 'columna' | 'bloque' };
export type World = {
  seed: number; rng: number; tick: number; nextId: number; nextEv: number;
  players: Player[]; enemies: Enemy[]; shots: Shot[]; events: Ev[];
  obstacles: Obstacle[]; wave: number; rest: number; queue: Kind[]; spawnIn: number; over: boolean;
};

export const KINDS: Record<Kind, {
  hp: number; r: number; speed: number; near: number; wind: number; atk: number; rest: number; dmg: number; range: number; arc: number; dash: number;
}> = {
  lobo: { hp: 42, r: 0.55, speed: 5.4, near: 4.2, wind: 0.42, atk: 0.3, rest: 0.8, dmg: 12, range: 1.2, arc: TAU, dash: 15 },
  satiro: { hp: 48, r: 0.5, speed: 3.9, near: 10, wind: 0.65, atk: 0.15, rest: 1.3, dmg: 14, range: 0, arc: 0, dash: 0 },
  legionario: { hp: 105, r: 0.6, speed: 2.7, near: 2.3, wind: 0.68, atk: 0.22, rest: 0.9, dmg: 22, range: 2.8, arc: 2, dash: 0 },
};
const SHOT_SPEED = 13;

/** Mulberry32 con el estado en el mundo, para poder guardarlo y repetirlo. */
export function rand(s: { rng: number }) {
  s.rng = (s.rng + 0x6d2b79f5) | 0;
  let t = Math.imul(s.rng ^ (s.rng >>> 15), 1 | s.rng);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.z - b.z);
export const angleTo = (a: Vec, b: Vec) => Math.atan2(b.x - a.x, b.z - a.z);
export const angleDiff = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

export function makeObstacles(seed: number): Obstacle[] {
  const s = { rng: seed ^ 0x5eed };
  const list: Obstacle[] = [];
  for (let tries = 0; list.length < 12 && tries < 500; tries++) {
    const a = rand(s) * TAU, d = 6 + rand(s) * (ARENA - 9);
    const kind = list.length < 8 ? 'columna' : 'bloque';
    const o: Obstacle = { x: Math.sin(a) * d, z: Math.cos(a) * d, r: kind === 'columna' ? 0.7 : 1.05, kind };
    if (list.every((p) => dist(p, o) > p.r + o.r + 2.6)) list.push(o); // siempre se cabe entre dos
  }
  return list;
}

export function newWorld(seed: number): World {
  return {
    seed, rng: seed, tick: 0, nextId: 1, nextEv: 1, players: [], enemies: [], shots: [], events: [],
    obstacles: makeObstacles(seed), wave: 0, rest: 2, queue: [], spawnIn: 0, over: false,
  };
}

export function addPlayer(w: World, id: number, name: string): Player {
  const a = (id * TAU) / MAX_PLAYERS;
  const p: Player = {
    id, name, x: Math.sin(a) * 1.5, z: Math.cos(a) * 1.5, a: Math.PI / 4, hp: MAX_HP, st: MAX_ST, w: 0, act: 'idle', t: 0,
    combo: 0, gap: 0, inv: 2, q: 0, qt: 0, dx: 0, dz: 0, mx: 0, mz: 0, vx: 0, vz: 0, go: 0, kills: 0,
  };
  w.players.push(p);
  return p;
}

/** Empieza otra vez en el mismo mapa y con los mismos jugadores. */
export function restart(w: World) {
  const players = w.players;
  Object.assign(w, { players: [], enemies: [], shots: [], queue: [], wave: 0, rest: 2, over: false });
  for (const p of players) addPlayer(w, p.id, p.name).w = p.w;
}

function emit(w: World, k: Ev['k'], at: Vec, n = 0, who = '', by = -1) {
  w.events.push({ id: w.nextEv++, tick: w.tick, k, x: at.x, z: at.z, n, who, by });
}

/** Saca un cuerpo de los obstáculos y del borde. Devuelve la normal del último choque. */
function collide(b: Vec, r: number, obstacles: Obstacle[]): Vec | null {
  let normal: Vec | null = null;
  for (const o of obstacles) {
    const d = dist(b, o), min = r + o.r;
    if (d >= min) continue;
    normal = d > 1e-6 ? { x: (b.x - o.x) / d, z: (b.z - o.z) / d } : { x: 1, z: 0 };
    b.x = o.x + normal.x * min;
    b.z = o.z + normal.z * min;
  }
  const d = Math.hypot(b.x, b.z);
  if (d > ARENA - r) {
    b.x *= (ARENA - r) / d;
    b.z *= (ARENA - r) / d;
  }
  return normal;
}

export const moveOf = (p: Pick<Player, 'w' | 'act' | 'combo'>): Move =>
  p.act === 'esp' ? WEAPONS[p.w].special : WEAPONS[p.w].combo[p.combo];

function begin(p: Player, act: PlayerAct, cmd: Cmd) {
  p.act = act;
  p.t = 0;
  p.q = p.qt = 0;
  p.a = cmd.a;
  p.go = cmd.l;
}

/** Avanza a un jugador un paso y devuelve los golpes que suelta. Solo modifica `p`. */
export function stepPlayer(p: Player, cmd: Cmd, obstacles: Obstacle[]): Move[] {
  const out: Move[] = [];
  p.inv = Math.max(0, p.inv - STEP);
  if (p.act === 'down') return out;
  p.st = Math.min(MAX_ST, p.st + 30 * STEP);
  p.gap = Math.max(0, p.gap - STEP);

  const len = Math.hypot(cmd.x, cmd.z);
  const k = len > 1 ? 1 / len : 1;
  const mx = cmd.x * k, mz = cmd.z * k;

  const pressed = cmd.b & DODGE || cmd.b & SPECIAL || cmd.b & ATTACK;
  if (pressed) { p.q = pressed; p.qt = QUEUE; }
  else if ((p.qt -= STEP) <= 0) p.q = p.qt = 0;

  // Antes que los botones: con el ataque mantenido también se cambia de arma, entre golpe y golpe.
  const free = p.act === 'idle' || ((p.act === 'atk' || p.act === 'esp') && p.t >= moveOf(p).free);
  if (free && cmd.w !== p.w) {
    p.act = 'idle';
    p.t = 0;
    p.w = cmd.w;
    p.combo = p.gap = 0;
  }
  // La esquiva corta cualquier ataque: es lo que hace ágil el combate.
  if (p.q === DODGE && p.act !== 'roll' && p.st >= ROLL.cost) {
    begin(p, 'roll', cmd);
    p.st -= ROLL.cost;
    p.a = len > 0.2 ? Math.atan2(mx, mz) : cmd.a;
    p.dx = Math.sin(p.a);
    p.dz = Math.cos(p.a);
  } else if (free && p.q === SPECIAL && p.st >= WEAPONS[p.w].cost) {
    begin(p, 'esp', cmd);
    p.st -= WEAPONS[p.w].cost;
  } else if (free && p.q & (ATTACK | SPECIAL)) {
    p.combo = p.act === 'atk' || p.gap > 0 ? (p.combo + 1) % 3 : 0;
    begin(p, 'atk', cmd);
  }

  // La velocidad propia persigue a la pedida: da peso sin perder respuesta.
  p.mx += (mx * SPEED - p.mx) * GRIP;
  p.mz += (mz * SPEED - p.mz) * GRIP;
  let vx = p.mx, vz = p.mz;
  if (p.act === 'roll') {
    vx = p.dx * ROLL.speed;
    vz = p.dz * ROLL.speed;
    p.t += STEP;
    if (p.t >= ROLL.dur) { // sale corriendo, sin frenazo
      p.act = 'idle';
      p.t = 0;
      p.mx = mx * SPEED;
      p.mz = mz * SPEED;
    }
  } else if (p.act === 'atk' || p.act === 'esp') {
    const m = moveOf(p);
    const before = p.t;
    p.t += STEP;
    for (const h of m.hits) if (before < h && p.t >= h) out.push(m);
    // Avanza sobre todo justo antes de golpear.
    const end = m.hits[m.hits.length - 1], k = p.t / end;
    const lunge = k <= 1 ? ((m.lunge * (p.act === 'esp' ? 1 : p.go)) / end) * 2 * k : 0;
    vx = vx * m.walk + Math.sin(p.a) * lunge;
    vz = vz * m.walk + Math.cos(p.a) * lunge;
    if (p.t >= m.dur || (p.t >= m.free && len > 0.3)) {
      p.gap = p.act === 'atk' ? COMBO_GAP : 0;
      p.act = 'idle';
      p.t = 0;
    }
  } else if (len > 0.1) {
    p.a += angleDiff(Math.atan2(mx, mz), p.a) * 0.3;
  }
  p.x += (vx + p.vx) * STEP;
  p.z += (vz + p.vz) * STEP;
  p.vx *= 0.88;
  p.vz *= 0.88;
  collide(p, PLAYER_R, obstacles);
  return out;
}

export function hurtPlayer(w: World, p: Player, dmg: number, a: number) {
  if (p.act === 'down' || p.inv > 0 || (p.act === 'roll' && p.t < ROLL.safe)) return false;
  p.hp = Math.max(0, p.hp - dmg);
  p.inv = 0.45;
  p.vx = Math.sin(a) * 7;
  p.vz = Math.cos(a) * 7;
  emit(w, 'hurt', p, dmg, String(p.id));
  if (p.hp === 0) {
    p.act = 'down';
    p.t = 0;
    emit(w, 'down', p, 0, String(p.id));
  }
  return true;
}

export function hurtEnemy(w: World, e: Enemy, hit: { dmg: number; push: number; heavy?: boolean }, a: number, p?: Player) {
  // El escudo para de frente los golpes ligeros: hay que rodearlo, usar un golpe pesado o pillarlo tras su ataque.
  const shielded = e.k === 'legionario' && (e.act === 'move' || e.act === 'wind') && !hit.heavy
    && Math.abs(angleDiff(a + Math.PI, e.a)) < 1.1;
  const dmg = shielded ? Math.ceil(hit.dmg * 0.2) : hit.dmg;
  e.hp -= dmg;
  emit(w, shielded ? 'block' : 'hit', e, dmg, e.k, p?.id);
  const push = hit.push * (e.k === 'legionario' ? 0.5 : 1) * (shielded ? 0.3 : 1);
  e.vx += Math.sin(a) * push;
  e.vz += Math.cos(a) * push;
  if (e.hp <= 0) {
    emit(w, 'die', e, a, e.k, p?.id);
    if (p) p.kills++;
  } else if (!shielded && (hit.heavy || e.k !== 'legionario')) {
    e.act = 'stun';
    e.t = hit.heavy ? -0.1 : -0.06; // hasta 0 se queda clavado: es la micropausa del impacto
  }
}

function strike(w: World, p: Player, m: Move) {
  if (m.arrows) {
    for (let i = 0; i < m.arrows; i++) {
      const a = p.a + (m.arrows > 1 ? (i / (m.arrows - 1) - 0.5) * m.arc : 0);
      w.shots.push({
        id: w.nextId++, x: p.x + Math.sin(a) * 0.7, z: p.z + Math.cos(a) * 0.7, a, v: 24,
        own: p.id, dmg: m.dmg, push: m.push, heavy: Boolean(m.heavy), life: 0.8,
      });
    }
    return;
  }
  for (const e of w.enemies) {
    const d = dist(p, e), r = KINDS[e.k].r;
    if (e.hp <= 0 || d > m.range + r) continue;
    const slack = Math.asin(Math.min(1, r / Math.max(d, r)));
    if (Math.abs(angleDiff(angleTo(p, e), p.a)) > m.arc / 2 + slack) continue;
    hurtEnemy(w, e, m, d > 0.01 ? angleTo(p, e) : p.a, p);
  }
}

function setAct(e: Enemy, act: EnemyAct) {
  e.act = act;
  e.t = 0;
  e.hit = false;
}

function stepEnemy(w: World, e: Enemy) {
  const K = KINDS[e.k];
  let target: Player | null = null;
  for (const p of w.players) if (p.act !== 'down' && (!target || dist(p, e) < dist(target, e))) target = p;
  e.t += STEP;
  let vx = 0, vz = 0;

  if (e.act === 'stun') {
    if (e.t < 0) return;
    if (e.t > 0.3) setAct(e, 'move');
  } else if (e.act === 'rest') {
    if (e.t > K.rest) setAct(e, 'move');
  } else if (e.act === 'wind') {
    // Apunta hasta poco antes de soltar el golpe: después ya se puede esquivar.
    if (target && e.t < K.wind * 0.65) e.a += angleDiff(angleTo(e, target), e.a) * 0.15;
    if (e.t >= K.wind) {
      setAct(e, 'atk');
      if (e.k === 'satiro') {
        w.shots.push({
          id: w.nextId++, x: e.x + Math.sin(e.a) * 0.7, z: e.z + Math.cos(e.a) * 0.7, a: e.a, v: SHOT_SPEED,
          own: -1, dmg: K.dmg, push: 0, heavy: false, life: 1.4,
        });
      }
    }
  } else if (e.act === 'atk') {
    if (!e.hit) { // al morder se para en seco, no te atraviesa
      vx = Math.sin(e.a) * K.dash;
      vz = Math.cos(e.a) * K.dash;
    }
    if (K.range && !e.hit) {
      for (const p of w.players) {
        if (dist(p, e) > K.range + PLAYER_R || Math.abs(angleDiff(angleTo(e, p), e.a)) > K.arc / 2 + 0.2) continue;
        if (hurtPlayer(w, p, K.dmg, angleTo(e, p))) e.hit = true;
      }
    }
    if (e.t >= K.atk) setAct(e, 'rest');
  } else if (target) {
    const d = dist(e, target), a = angleTo(e, target);
    // Como mucho dos atacan a la vez por jugador; el resto rodea, para que se pueda leer la pelea.
    const busy = w.enemies.filter((o) => o.act === 'wind' || o.act === 'atk').length;
    const free = busy < 2 * w.players.filter((p) => p.act !== 'down').length;
    const ring = K.near * (free ? 0.85 : 1.15);
    const away = e.k === 'satiro' && d < 5.5;
    const along = away ? -1 : d > ring ? 1 : 0;
    const around = d < ring + 2 ? e.side * 0.55 : 0;
    vx = (Math.sin(a) * along + Math.cos(a) * around) * K.speed;
    vz = (Math.cos(a) * along - Math.sin(a) * around) * K.speed;
    // El lobo corre hacia donde mira; los demás no te quitan ojo.
    const run = e.k === 'lobo' && !(free && d < K.near);
    e.a += angleDiff(run && (vx || vz) ? Math.atan2(vx, vz) : a, e.a) * 0.14;
    if (free && d < K.near && e.t > 0.35 && Math.abs(angleDiff(a, e.a)) < 0.6) setAct(e, 'wind');
  }

  for (const o of w.enemies) {
    if (o === e) continue;
    const d = dist(e, o), min = K.r + KINDS[o.k].r + 0.25;
    if (d < min && d > 1e-6) {
      vx += ((e.x - o.x) / d) * (min - d) * 9;
      vz += ((e.z - o.z) / d) * (min - d) * 9;
    }
  }
  // Los cuerpos no se atraviesan: cede el enemigo, para no quitarle el control al jugador.
  for (const p of w.players) {
    const d = dist(e, p), min = K.r + PLAYER_R + 0.1;
    if (p.act === 'down' || p.act === 'roll' || d >= min || d < 1e-6) continue;
    e.x += ((e.x - p.x) / d) * (min - d) * 0.5;
    e.z += ((e.z - p.z) / d) * (min - d) * 0.5;
  }
  e.x += (vx + e.vx) * STEP;
  e.z += (vz + e.vz) * STEP;
  e.vx *= 0.88;
  e.vz *= 0.88;
  const n = collide(e, K.r, w.obstacles);
  if (n && e.act === 'move') { // rodea el obstáculo en vez de empujarlo
    e.x += n.z * e.side * K.speed * STEP;
    e.z -= n.x * e.side * K.speed * STEP;
  }
}

/** Enemigos de una oleada según su número y cuántos jugadores hay. */
export function waveOf(wave: number, players: number): Kind[] {
  const n = Math.round((2 + wave * 1.4) * (1 + 0.6 * (players - 1)));
  return Array.from({ length: n }, (_, i): Kind =>
    wave >= 3 && i % 4 === 3 ? 'legionario' : wave >= 2 && i % 3 === 2 ? 'satiro' : 'lobo');
}

export function spawnEnemy(w: World, k: Kind, at?: Vec): Enemy {
  const a = rand(w) * TAU;
  const p = at ?? { x: Math.sin(a) * (ARENA - 1), z: Math.cos(a) * (ARENA - 1) };
  const e: Enemy = {
    id: w.nextId++, k, x: p.x, z: p.z, a: angleTo(p, { x: 0, z: 0 }), hp: KINDS[k].hp, act: 'move', t: 0,
    hit: false, side: rand(w) < 0.5 ? -1 : 1, vx: 0, vz: 0,
  };
  w.enemies.push(e);
  emit(w, 'spawn', e, 0, k);
  return e;
}

function stepWaves(w: World) {
  if (w.queue.length) {
    if ((w.spawnIn -= STEP) <= 0 && w.enemies.length < 14) {
      spawnEnemy(w, w.queue.shift()!);
      w.spawnIn = 0.45;
    }
  } else if (!w.enemies.length) {
    if (w.rest <= 0) {
      w.rest = 4;
      emit(w, 'clear', { x: 0, z: 0 }, w.wave);
      for (const p of w.players) {
        if (p.act === 'down') revive(p);
        else p.hp = Math.min(MAX_HP, p.hp + 35);
      }
    } else if ((w.rest -= STEP) <= 0) {
      w.rest = 0;
      w.queue = waveOf(++w.wave, w.players.length);
      emit(w, 'wave', { x: 0, z: 0 }, w.wave);
    }
  }
}

function revive(p: Player) {
  Object.assign(p, { x: 0, z: 0, act: 'idle', t: 0, hp: MAX_HP * 0.6, st: MAX_ST, inv: 2, mx: 0, mz: 0, vx: 0, vz: 0, q: 0, qt: 0 });
}

/** Avanza el mundo un paso. `cmds` trae las órdenes de cada jugador; puede traer varias o ninguna. */
export function step(w: World, cmds: Map<number, Cmd[]>) {
  w.tick++;
  while (w.events.length && w.tick - w.events[0].tick > 40) w.events.shift();
  if (w.over || !w.players.length) return;

  for (const p of w.players) {
    for (const cmd of cmds.get(p.id) ?? []) for (const m of stepPlayer(p, cmd, w.obstacles)) strike(w, p, m);
    if (p.act === 'down' && (p.t += STEP) > RESPAWN) revive(p);
  }
  for (const e of w.enemies) if (e.hp > 0) stepEnemy(w, e);

  for (const s of w.shots) {
    s.x += Math.sin(s.a) * s.v * STEP;
    s.z += Math.cos(s.a) * s.v * STEP;
    s.life -= STEP;
    if (w.obstacles.some((o) => dist(o, s) < o.r)) s.life = 0;
    if (s.life <= 0) continue;
    if (s.own < 0) {
      for (const p of w.players) if (s.life > 0 && dist(p, s) < PLAYER_R + 0.2 && hurtPlayer(w, p, s.dmg, s.a)) s.life = 0;
    } else {
      const e = w.enemies.find((o) => o.hp > 0 && dist(o, s) < KINDS[o.k].r + 0.3);
      if (e) {
        hurtEnemy(w, e, s, s.a, w.players.find((p) => p.id === s.own));
        s.life = 0;
      }
    }
  }
  w.shots = w.shots.filter((s) => s.life > 0);
  w.enemies = w.enemies.filter((e) => e.hp > 0);
  stepWaves(w);
  if (w.players.every((p) => p.act === 'down')) w.over = true;
}
