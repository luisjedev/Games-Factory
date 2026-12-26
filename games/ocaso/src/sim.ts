// Reglas del juego, sin three.js ni DOM. El anfitrión ejecuta `step`; los invitados solo `stepPlayer`, para predecirse.
import { ruinOf } from './ruinas.ts';
import { TALENT_LIST, TREE_LIST, levelOf, treeOf, whyNot, type Talent, type Tree } from './talentos.ts';
import { DAWN, DAY, DUSK, NIGHT, dayOf, hour, raidOn } from './noche.ts';
import { ARMS, GEAR, MAX_GEAR, PACK, SLOTS, bare, blockOf, dismantle, equip, fitsSlot, homeOf, isGear, make, times, total, unequip, upgradeCost, wield, type Gear, type Outfit, type Slot, type Stats } from './equipo.ts';
import { BATCH, FOOD, ITEMS, MAX_FOOD, POWER, ROD, ROD_SPEED, GEM_LIST, finish, give, has, isGem, isItem, isPiece, move, pay, pieceInfo, readyOf, recipeOf, recipes, timed, type Bag, type Gem, type GemBag, type Item, type Piece } from './items.ts';
import { CAVES, caveAt, crowd, fierce, tough } from './cuevas.ts';
import { comes, offersOf } from './mercader.ts';
import { RARE, rarityOf } from './rareza.ts';
import { CELL, Land, NODES, REACH, STALL, dist, fits, rand, seenAt, spot, type Build, type Change, type LandState, type NodeKind, type Vec } from './land.ts';

export { rand, type Vec };
/** Orden de un jugador para un paso. `a`: ángulo al que apunta, con dirección (sin a, cos a). `b`: botones.
 * `l`: parte del avance del golpe que se usa (0-1), para llegar al enemigo sin pasarse de largo. */
export type Cmd = { n: number; x: number; z: number; a: number; b: number; w: number; l: number };
export const ATTACK = 1, SPECIAL = 2, DODGE = 4, GATHER = 8, GUARD = 16, RUN = 32; // `GUARD`: el secundario, mientras se mantiene; `RUN`: esprintar, también mantenido

export const STEP = 1 / 60;
export const MAX_PLAYERS = 4;
export const MAX_HP = 100;
export const MAX_ST = 100;
export const PLAYER_R = 0.45;
const SPEED = 3.2, SPRINT = 2; // andando, y cuánto más rápido se corre
const TIRING = 9, WINDED = 20; // energía por segundo que gasta correr, y la que hace falta para echar a correr
const GRIP = 0.24; // cuánto se acerca la velocidad a la pedida en cada paso: arranca y frena en unas centésimas
export const ROLL = { dur: 0.46, speed: 7.2, safe: 0.35, cost: 22 };
const QUEUE = 0.4; // un botón pulsado un poco antes de tiempo se guarda
const COMBO_GAP = 0.45;
const REGEN = 13, WAIT = 0.9; // energía por segundo, y segundos sin recuperarla tras gastarla
/** Segundos de cada golpe de hacha o pico: siempre los mismos, lo que cambia es cuántos hacen falta (`gatherHits`). */
export const SWING = 0.78;
const SWING_REST = 0.3; // lo que sigue la animación tras el último, para que se vea clavarse
const SWING_ROOM = 1; // sitio que pide la herramienta delante del recurso
export const SWING_HIT = 0.62; // en qué parte de cada uno llega el golpe
/** Segundos en el suelo hasta poder pedir `revivir` (nunca es automático), y los que tarda en levantarte un compañero a tu lado. */
export const RESPAWN = 3, AID = 2.5;

export type Move = {
  /** `free`: desde aquí se puede encadenar otro golpe o salir andando; `lunge`: metros de avance. */
  dur: number; hits: number[]; free: number; dmg: number; range: number; arc: number;
  lunge: number; push: number; heavy?: boolean; arrows?: number; walk: number;
  /** El proyectil es un orbe que estalla con este radio; el golpe sacude el suelo. */
  orb?: number; quake?: boolean;
};
/** `guard`: el secundario no golpea: cubre mientras se mantiene. */
export type Weapon = { name: string; combo: Move[]; special: Move; cost: number; guard?: boolean };
const TAU = Math.PI * 2;
const sword: Move[] = [
  { dur: 0.65, hits: [0.15], free: 0.36, dmg: 16, range: 2.3, arc: 2.2, lunge: 0.6, push: 2, walk: 0.3 },
  { dur: 0.65, hits: [0.15], free: 0.36, dmg: 16, range: 2.3, arc: 2.2, lunge: 0.6, push: 2, walk: 0.3 },
  { dur: 1, hits: [0.3], free: 0.67, dmg: 35, range: 2.6, arc: 2, lunge: 0.9, push: 6, heavy: true, walk: 0.1 },
];
const far = { range: 0, arc: 0, lunge: 0, arrows: 1 };
export const WEAPONS: Weapon[] = [
  { name: 'Espada y escudo', cost: 0, guard: true, combo: sword, special: sword[0] },
  {
    name: 'Lanza', cost: 45,
    combo: [
      { dur: 0.73, hits: [0.19], free: 0.46, dmg: 22, range: 3.5, arc: 0.7, lunge: 0.5, push: 2.5, walk: 0.25 },
      { dur: 0.73, hits: [0.18], free: 0.46, dmg: 22, range: 3.5, arc: 0.7, lunge: 0.5, push: 2.5, walk: 0.25 },
      { dur: 1.11, hits: [0.34], free: 0.79, dmg: 40, range: 3.4, arc: 3.4, lunge: 0.4, push: 6.5, heavy: true, walk: 0.1 },
    ],
    special: { dur: 0.96, hits: [0.23, 0.41, 0.58], free: 0.79, dmg: 19, range: 3.2, arc: 0.95, lunge: 2.2, push: 3, heavy: true, walk: 0 },
  },
  {
    name: 'Arco', cost: 45,
    combo: [
      { ...far, dur: 0.76, hits: [0.23], free: 0.5, dmg: 19, push: 2, walk: 0.5 },
      { ...far, dur: 0.76, hits: [0.23], free: 0.5, dmg: 19, push: 2, walk: 0.5 },
      { ...far, dur: 1.02, hits: [0.36], free: 0.73, dmg: 35, push: 5, heavy: true, walk: 0.35 },
    ],
    special: { dur: 1.14, hits: [0.44], free: 0.82, dmg: 15, range: 0, arc: 0.8, lunge: 0, push: 4, arrows: 5, heavy: true, walk: 0.15 },
  },
  {
    name: 'Doble espada', cost: 45,
    combo: [
      { dur: 0.52, hits: [0.12], free: 0.28, dmg: 13, range: 2.1, arc: 2.1, lunge: 0.55, push: 1.4, walk: 0.4 },
      { dur: 0.52, hits: [0.12], free: 0.28, dmg: 13, range: 2.1, arc: 2.1, lunge: 0.55, push: 1.4, walk: 0.4 },
      { dur: 0.52, hits: [0.12], free: 0.29, dmg: 14, range: 2.1, arc: 2.1, lunge: 0.55, push: 1.4, walk: 0.4 },
      { dur: 0.9, hits: [0.22, 0.33], free: 0.61, dmg: 16, range: 2.4, arc: 2.6, lunge: 0.9, push: 4, heavy: true, walk: 0.15 },
    ],
    special: { dur: 1.08, hits: [0.21, 0.41, 0.61], free: 0.85, dmg: 15, range: 2.7, arc: TAU, lunge: 0.9, push: 2.5, heavy: true, walk: 0.55 },
  },
  {
    name: 'Espadón', cost: 50,
    combo: [
      { dur: 1.03, hits: [0.32], free: 0.66, dmg: 37, range: 3.1, arc: 2.7, lunge: 0.7, push: 5, heavy: true, walk: 0.15 },
      { dur: 1.03, hits: [0.31], free: 0.66, dmg: 37, range: 3.1, arc: 2.7, lunge: 0.7, push: 5, heavy: true, walk: 0.15 },
      { dur: 1.26, hits: [0.42], free: 0.88, dmg: 63, range: 3.4, arc: 1.7, lunge: 0.9, push: 8, heavy: true, walk: 0.05 },
    ],
    special: { dur: 1.24, hits: [0.51], free: 0.95, dmg: 52, range: 3.7, arc: TAU, lunge: 0.6, push: 8, heavy: true, quake: true, walk: 0 },
  },
  {
    name: 'Bastón', cost: 50,
    combo: [
      { ...far, dur: 0.73, hits: [0.22], free: 0.48, dmg: 16, push: 1.5, orb: 0.9, walk: 0.45 },
      { ...far, dur: 0.73, hits: [0.22], free: 0.48, dmg: 16, push: 1.5, orb: 0.9, walk: 0.45 },
      { ...far, dur: 1.05, hits: [0.35], free: 0.73, dmg: 28, push: 4, orb: 1.8, heavy: true, walk: 0.3 },
    ],
    special: { ...far, dur: 1.22, hits: [0.54], free: 0.9, dmg: 44, push: 7, orb: 3.1, heavy: true, walk: 0.1 },
  },
];

export type PlayerAct = 'idle' | 'atk' | 'esp' | 'cub' | 'roll' | 'rec' | 'pesca' | 'cama' | 'down';
export type Player = Vec & {
  id: number; name: string; a: number; hp: number; st: number; w: number;
  act: PlayerAct; t: number; combo: number; gap: number; inv: number;
  q: number; qt: number; dx: number; dz: number; mx: number; mz: number; vx: number; vz: number; go: number; kills: number;
  bag: Bag; food: { k: Item; t: number }[]; bed: string; calm: number;
  /** Nivel del hacha y del pico; `node`: lo que está recolectando; `wait`: segundos hasta que vuelve la energía; `run`: está corriendo. */
  tools: number[]; node: number; wait: number; run: boolean;
  /** Pescando: valor de `t` en el que pica. */
  bite: number;
  /** Lo puesto, lo suelto y la mano (0 o 1) del arma en uso; `w` es el tipo de esa arma. */
  eq: Outfit; pack: Gear[]; hand: number;
  /** Gemas sueltas. `zap` y `wave`: momento y paso del último rayo y de la última onda. */
  gems: GemBag; zap: number; wave: number;
  /** Experiencia de combate y de supervivencia, talentos y momento en que vuelve «Último aliento». La lista tampoco se modifica en su sitio.
   * `counter`: hasta cuándo vale el contragolpe. */
  xp: number; oficio: number; tal: Talent[]; breath: number; counter: number;
  /** Caído: segundos que llevan ayudándolo a levantarse. */
  aid: number;
  /** Quién es, entre partidas y a la vista de todos: marca sus sacos. `load`: sacos ajenos que lleva; no se guardan con él, sino en el suelo. */
  tag: number; load: Sack[];
};
/** Lo que llevaba quien cayó. */
export type Sack = { tag: number; name: string; bag: Bag };
export const MAX_LOAD = 4;
const KEEP = ['x', 'z', 'hp', 'w', 'kills', 'bag', 'eq', 'pack', 'hand', 'food', 'bed', 'tools', 'gems', 'xp', 'oficio', 'tal', 'tag'] as const;
/** Lo que se guarda de un jugador entre partidas. */
export type SavedPlayer = Pick<Player, (typeof KEEP)[number]>;
export type Kind = 'lobo' | 'satiro' | 'legionario' | 'arpia' | 'minotauro' | 'ciervo' | 'jabali' | 'erimanto' | 'centurion' | 'celeno';
/** Los jefes de las cuevas usan el cuerpo de otro, en grande. */
const BODY: Partial<Record<Kind, Kind>> = { erimanto: 'jabali', centurion: 'legionario', celeno: 'arpia' };
export const kin = (k: Kind): Kind => BODY[k] ?? k;
export const isBoss = (k: Kind) => KINDS[k].moves !== undefined;
/** A quién llama cada jefe a media vida. */
const HELP: Partial<Record<Kind, Kind>> = { minotauro: 'lobo', erimanto: 'jabali', centurion: 'legionario', celeno: 'arpia' };
export type EnemyAct = 'move' | 'wind' | 'atk' | 'rest' | 'stun';
export type Enemy = Vec & {
  id: number; k: Kind; a: number; hp: number; act: EnemyAct; t: number;
  hit: boolean; side: number; vx: number; vz: number;
  /** Quienes ya han esquivado rodando el golpe en curso. */
  miss?: number[];
  /** Enfadado: persigue. `home`: por donde ronda. `site`: ruina que guarda, o -1. */
  mad: boolean; home: Vec; site: number; /** Daño que multiplica, según el nivel de su cueva. */ might: number;
  /** Viene a por la base. `prey`: la pieza que ataca ahora. */
  raid: boolean; prey: string;
  /** Daño que le queda por arder, cuánto de cada vez y quién lo prendió; y segundos que sigue helado. */
  burn: number; sear: number; by: number; cold: number;
  /** Vida con la que empezó, ataque elegido entre los de `moves`, y si ya se ha enfurecido. */
  top: number; mv: number; rage: boolean;
  /** Más grande y duro, y siempre suelta una gema. */
  elite: boolean;
  /** Golpes básicos que le quedan antes del siguiente ataque con aviso. */ jabs: number;
  /** Segundos sin ver a quien se ha metido en una casa, y los que le quedan huyendo. */ lost: number; flee: number;
};
export type Shot = Vec & { id: number; a: number; v: number; own: number; dmg: number; push: number; heavy: boolean; life: number; /** Radio en que estalla un orbe. */ orb?: number; set?: (Gem | null)[] };
export type Ev = {
  id: number; tick: number;
  k: 'hit' | 'block' | 'die' | 'hurt' | 'down' | 'spawn' | 'alert' | 'chip' | 'fell' | 'got' | 'cast' | 'fish' | 'flee' | 'build' | 'unbuild' | 'craft' | 'eat' | 'loot' | 'aid' | 'refill' | 'call' | 'cook' | 'cavewon' | 'cavein' | 'trader' | 'trade' | 'bed' | 'clear'
    | 'warn' | 'wave' | 'held' | 'dawn' | 'sleep' | 'crack' | 'break' | 'repair' | 'bolt' | 'harvest' | 'burn' | 'zap' | 'wave2' | 'socket' | 'guard' | 'parry' | 'open' | 'blast' | 'quake' | 'equip' | 'level' | 'breath' | 'crit' | 'roar' | 'stagger' | 'won' | 'lift' | 'leave' | 'abed';
  x: number; z: number; n: number; who: string; by: number;
};
/** Asedio en marcha: centro de la base, de dónde vienen, oleada (0: aún no ha empezado) y segundos hasta la siguiente. */
export type Raid = Vec & { a: number; wave: number; t: number; left: number; /** Piezas que había al empezar. */ size: number };
export const WAVES = 3;
/** Botín en el suelo. Con `bag`, es el saco de quien cayó: `tag` dice de quién, y 0, de cualquiera. `own`: solo lo ve y lo recoge ese jugador. */
export type Drop = Vec & { id: number; k: Item | Gem | 'saco' | 'pieza'; n: number; t: number; v: number; bag?: Bag; name?: string; gear?: Gear; tag?: number; own?: number };
/** Reparto a dados. `who`: quienes optan; `v`: lo que elige cada uno, en el mismo orden (-1, aún nada). Resuelto, `win` es el ganador (-1, nadie) y `dice` lo que han sacado. */
export const PASS = 0, GREED = 1, NEED = 2;
export type Roll = Vec & { id: number; k: Item | Gem | 'pieza'; n: number; gear?: Gear; t: number; who: number[]; v: number[]; win?: number; dice?: [id: number, n: number][] };
export const ROLL_TIME = 60;
const ROLL_SHOWN = 6; // segundos que se ve el resultado
export type World = {
  seed: number; rng: number; tick: number; time: number; nextId: number; nextEv: number;
  players: Player[]; enemies: Enemy[]; shots: Shot[]; events: Ev[]; drops: Drop[]; rolls: Roll[];
  land: Land; changes: Change[];
  clear: Map<number, number>; // ruina despejada -> segundo en que vuelven sus guardianes
  guards: Set<number>; // ruinas con los guardianes fuera
  calls: Set<number>; // de esas, las que aún esperan refuerzos
  loaded: Map<string, number>; // cuándo puede volver a disparar cada escorpión
  raid: Raid | null; nights: number; // asedio en marcha, y último día en que empezó uno
  rooms: Set<number>[]; // por cueva, las salas que ya han soltado a sus enemigos
  wild: number; // segundos hasta que puede aparecer otra manada
};

export type Strike = { wind: number; atk: number; rest: number; dmg: number; range: number; arc: number; dash: number };
export const KINDS: Record<Kind, Strike & { hp: number; r: number; speed: number; near: number; /** Quien tiene varios ataques. */ moves?: Strike[]; /** Golpe básico, sin aviso en el suelo: solo lo delata el gesto. */ jab?: Strike }> = {
  lobo: { hp: 42, r: 0.55, speed: 5.4, near: 4.2, wind: 0.42, atk: 0.3, rest: 0.8, dmg: 12, range: 1.2, arc: TAU, dash: 15, jab: { wind: 0.26, atk: 0.18, rest: 0.45, dmg: 7, range: 1.5, arc: 1.8, dash: 3 } },
  satiro: { hp: 48, r: 0.5, speed: 3.9, near: 10, wind: 0.65, atk: 0.15, rest: 1.3, dmg: 14, range: 0, arc: 0, dash: 0 },
  legionario: { hp: 105, r: 0.6, speed: 2.7, near: 2.3, wind: 0.68, atk: 0.22, rest: 0.9, dmg: 22, range: 2.8, arc: 2, dash: 0, jab: { wind: 0.32, atk: 0.18, rest: 0.5, dmg: 12, range: 2.1, arc: 1.3, dash: 2 } },
  arpia: { hp: 38, r: 0.5, speed: 4.6, near: 6.5, wind: 0.6, atk: 0.46, rest: 1.25, dmg: 15, range: 1.15, arc: TAU, dash: 18, jab: { wind: 0.3, atk: 0.2, rest: 0.5, dmg: 8, range: 1.5, arc: 1.8, dash: 3 } },
  jabali: { hp: 92, r: 0.62, speed: 3.5, near: 8, wind: 0.8, atk: 0.75, rest: 1.1, dmg: 24, range: 1.25, arc: TAU, dash: 14, jab: { wind: 0.32, atk: 0.18, rest: 0.55, dmg: 11, range: 1.7, arc: 1.6, dash: 3 } }, // embiste en línea recta: si se estampa, queda aturdido
  ciervo: { hp: 34, r: 0.5, speed: 7.4, near: 0, wind: 1, atk: 0, rest: 0.4, dmg: 0, range: 0, arc: 0, dash: 0 }, // no ataca: huye
  minotauro: {
    hp: 2000, r: 1.05, speed: 3.3, near: 3.4, wind: 0.8, atk: 0.24, rest: 0.8, dmg: 26, range: 4.1, arc: 2.5, dash: 0,
    jab: { wind: 0.38, atk: 0.2, rest: 0.45, dmg: 15, range: 3.3, arc: 1.5, dash: 2 },
    moves: [
      { wind: 0.8, atk: 0.24, rest: 0.8, dmg: 26, range: 4.1, arc: 2.5, dash: 0 }, // hachazo
      { wind: 0.95, atk: 0.95, rest: 0.9, dmg: 30, range: 1.5, arc: TAU, dash: 15.5 }, // embestida
      { wind: 1.1, atk: 0.22, rest: 1.2, dmg: 34, range: 5, arc: TAU, dash: 0 }, // golpe al suelo
    ],
  },
  // Los tres movimientos de un jefe, siempre en este orden: de cerca, embestida y golpe alrededor.
  erimanto: {
    hp: 800, r: 1, speed: 4.2, near: 3, wind: 0.6, atk: 0.22, rest: 0.8, dmg: 18, range: 3.4, arc: 2.2, dash: 0,
    jab: { wind: 0.32, atk: 0.18, rest: 0.45, dmg: 11, range: 2.9, arc: 1.5, dash: 3 },
    moves: [
      { wind: 0.6, atk: 0.22, rest: 0.8, dmg: 18, range: 3.4, arc: 2.2, dash: 0 },
      { wind: 0.8, atk: 0.95, rest: 0.7, dmg: 26, range: 1.5, arc: TAU, dash: 18 },
      { wind: 0.95, atk: 0.22, rest: 1, dmg: 24, range: 4.2, arc: TAU, dash: 0 },
    ],
  },
  centurion: {
    hp: 1050, r: 0.9, speed: 3, near: 3.2, wind: 0.7, atk: 0.22, rest: 0.75, dmg: 24, range: 4, arc: 2.3, dash: 0,
    jab: { wind: 0.34, atk: 0.18, rest: 0.45, dmg: 14, range: 3.1, arc: 1.4, dash: 2 },
    moves: [
      { wind: 0.7, atk: 0.22, rest: 0.75, dmg: 24, range: 4, arc: 2.3, dash: 0 },
      { wind: 0.85, atk: 0.6, rest: 0.9, dmg: 26, range: 1.5, arc: TAU, dash: 15 },
      { wind: 1.05, atk: 0.22, rest: 1.1, dmg: 32, range: 4.8, arc: TAU, dash: 0 },
    ],
  },
  celeno: {
    hp: 900, r: 0.8, speed: 5, near: 3.4, wind: 0.55, atk: 0.4, rest: 1.1, dmg: 18, range: 1.6, arc: TAU, dash: 11,
    jab: { wind: 0.3, atk: 0.2, rest: 0.45, dmg: 11, range: 2.9, arc: 1.6, dash: 3 },
    moves: [
      { wind: 0.55, atk: 0.4, rest: 1.1, dmg: 18, range: 1.6, arc: TAU, dash: 11 },
      { wind: 0.7, atk: 0.62, rest: 1.3, dmg: 24, range: 1.6, arc: TAU, dash: 21 },
      { wind: 1.05, atk: 0.22, rest: 1.2, dmg: 28, range: 5, arc: TAU, dash: 0 },
    ],
  },
};
/** Valor de `mv` mientras da un golpe básico. */
export const JAB = 9;
export const strikeOf = (e: Pick<Enemy, 'k' | 'mv'>): Strike => (e.mv === JAB && KINDS[e.k].jab) || (KINDS[e.k].moves?.[e.mv] ?? KINDS[e.k]);
const SHOT_SPEED = 13;

export const angleTo = (a: Vec, b: Vec) => Math.atan2(b.x - a.x, b.z - a.z);
export const angleDiff = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

export function newWorld(seed: number, land?: LandState): World {
  return {
    seed, rng: seed, tick: 0, time: 0, nextId: 1, nextEv: 1, players: [], enemies: [], shots: [], events: [], drops: [], rolls: [],
    land: new Land(seed, land), changes: [], loaded: new Map(), raid: null, nights: 0, clear: new Map(), guards: new Set(), calls: new Set(), rooms: [], wild: 5,
  };
}
/** Todo cambio de la isla pasa por aquí: se aplica y queda apuntado para los invitados. */
function change(w: World, c: Change) {
  w.land.apply(c);
  w.changes.push(c);
}

type Body = Pick<Player, 'food' | 'eq' | 'tal'>;
// El equipo no se modifica nunca en su sitio: cada cambio crea un objeto nuevo, y por eso su suma se puede recordar.
const sums = new WeakMap<Outfit, { tal: Talent[]; s: Stats }>();
export function statsFor(p: Pick<Player, 'eq' | 'tal'>): Stats {
  let o = sums.get(p.eq);
  if (o?.tal !== p.tal) {
    const s = total(p.eq);
    if (p.tal.includes('brazo')) s.dmg += 0.1;
    if (p.tal.includes('piel')) s.hp += 20;
    if (p.tal.includes('resuello')) s.regen += 0.2;
    if (p.tal.includes('baluarte')) s.armor += 0.12;
    if (p.tal.includes('trotamundos')) s.speed += 0.08;
    sums.set(p.eq, (o = { tal: p.tal, s }));
  }
  return o.s;
}
export const specialCost = (p: Pick<Player, 'w' | 'tal'>) => WEAPONS[p.w].cost * (p.tal.includes('fuelle') ? 0.8 : 1);
const rollCost = (p: Player) => ROLL.cost * (p.tal.includes('reflejos') ? 0.67 : 1);
const meal = (p: Body, k: 'hp' | 'st') => Math.round(p.food.reduce((n, f) => n + FOOD[f.k]![k], 0) * (p.tal.includes('banquete') ? 1.3 : 1));
export const maxHp = (p: Body) => MAX_HP + Math.round(statsFor(p).hp) + meal(p, 'hp');
export const maxSt = (p: Body) => MAX_ST + Math.round(statsFor(p).st) + meal(p, 'st');
export const maxFood = (p: Pick<Player, 'tal'>) => MAX_FOOD + (p.tal.includes('despensa') ? 1 : 0);
/** Lo que le cuesta el equipo del taller. */
export const priceFor = (p: Pick<Player, 'tal'>, cost: Bag) => (p.tal.includes('herrero') ? times(cost, 0.8) : cost);
/** Lo que suman las comidas a una cualidad. */
const fed = (p: Pick<Player, 'food'>, k: 'dmg' | 'regen' | 'speed') => p.food.reduce((n, f) => n + (FOOD[f.k]![k] ?? 0), 0);
export const weaponOf = (p: Pick<Player, 'eq' | 'hand'>) => p.eq[ARMS[p.hand]]!;

export function addPlayer(w: World, id: number, name: string, saved?: SavedPlayer): Player {
  const a = Math.PI * 0.75 + (id * TAU) / MAX_PLAYERS;
  const p: Player = {
    id, name, x: Math.sin(a) * 1.5, z: Math.cos(a) * 1.5, a: Math.PI / 4, hp: MAX_HP, st: MAX_ST, w: 0, act: 'idle', t: 0,
    combo: 0, gap: 0, inv: 2, q: 0, qt: 0, dx: 0, dz: 0, mx: 0, mz: 0, vx: 0, vz: 0, go: 0, kills: 0,
    bag: {}, eq: bare(), pack: [], hand: 0, food: [], bed: '', calm: 0, tools: [0, 0, 0], bite: 0, node: -1, wait: 0, run: false, gems: {}, zap: 0, wave: 0, xp: 0, oficio: 0, tal: [], breath: 0, counter: 0, aid: 0, tag: 0, load: [], ...structuredClone(saved),
  };
  p.tag ||= 1 + Math.floor(rand(w) * 2e9);
  wield(p, p.hand);
  if (p.hp <= 0) revive(w, p); // se fue estando caído
  w.players.push(p);
  return p;
}
export const packPlayer = (p: Player) => structuredClone(Object.fromEntries(KEEP.map((k) => [k, p[k]]))) as SavedPlayer;

function emit(w: World, k: Ev['k'], at: Vec, n = 0, who = '', by = -1) {
  w.events.push({ id: w.nextEv++, tick: w.tick, k, x: at.x, z: at.z, n, who, by });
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

/** Recurso al alcance de la mano: solo uno, el más cercano. Con `tools`, solo los que se pueden sacar. */
export function nodeAt(land: Land, p: Vec, tools?: number[]): number {
  let best = 1.35, found = -1;
  for (const i of land.nodesNear(p.x, p.z, best)) {
    const n = land.nodes[i], d = dist(n, p) - NODES[n.k].r;
    if (d < best && (!tools || canGather(n.k, tools)) && !land.walled(p, n, '')) { best = d; found = i; }
  }
  return found;
}
export const canGather = (k: NodeKind, tools: number[]) => NODES[k].tool === undefined || tools[NODES[k].tool!] > 0;
/** Golpes completos que cuesta un recurso; 0: se coge a mano. */
const gatherHits = (k: NodeKind, tal: Talent[]) => { const n = NODES[k].hits ?? 0; return n > 1 && tal.includes('manos') ? n - 1 : n; };
/** Segundos hasta que suelta lo que da: con herramienta, justo al caer el último golpe. */
export const gatherTime = (k: NodeKind, { tal }: Pick<Player, 'tal'>) => { const n = gatherHits(k, tal); return n ? (n - 1 + SWING_HIT) * SWING : NODES[k].time!; };
/** Golpes que ya han caído a los `t` segundos. */
const landed = (t: number) => Math.floor(t / SWING + 1 - SWING_HIT);

/** Lo que suelta un jugador en un paso: un golpe del arma, o uno a lo que está recolectando. */
export type Blow = Move | { node: number; done: boolean };

/** Avanza a un jugador un paso y devuelve los golpes que suelta. Solo modifica `p`. */
export function stepPlayer(p: Player, cmd: Cmd, land: Land): Blow[] {
  const out: Blow[] = [];
  p.inv = Math.max(0, p.inv - STEP);
  if (p.act === 'down') return out;
  if ((p.wait = Math.max(0, p.wait - STEP)) <= 0) p.st = Math.min(maxSt(p), p.st + REGEN * (1 + statsFor(p).regen + fed(p, 'regen')) * (p.act === 'cub' ? 0.4 : 1) * STEP);
  p.gap = Math.max(0, p.gap - STEP);

  const len = Math.hypot(cmd.x, cmd.z);
  const k = len > 1 ? 1 / len : 1;
  const mx = cmd.x * k, mz = cmd.z * k;

  const { guard } = WEAPONS[p.w];
  const pressed = cmd.b & DODGE || (!guard && cmd.b & SPECIAL) || cmd.b & ATTACK;
  if (pressed) { p.q = pressed; p.qt = QUEUE; }
  else if ((p.qt -= STEP) <= 0) p.q = p.qt = 0;

  // Antes que los botones: con el ataque mantenido también se cambia de arma, entre golpe y golpe.
  const free = p.act === 'idle' || p.act === 'rec' || p.act === 'pesca' || p.act === 'cama' || p.act === 'cub' || ((p.act === 'atk' || p.act === 'esp') && p.t >= moveOf(p).free);
  if (free && cmd.w !== p.hand && p.eq[ARMS[cmd.w]]) {
    p.act = 'idle';
    p.t = 0;
    wield(p, cmd.w);
    p.combo = p.gap = 0;
  }
  // La esquiva corta cualquier ataque: es lo que hace ágil el combate.
  if (p.q === DODGE && p.act !== 'roll' && p.st >= rollCost(p)) {
    begin(p, 'roll', cmd);
    p.st -= rollCost(p);
    p.wait = WAIT;
    p.a = len > 0.2 ? Math.atan2(mx, mz) : cmd.a;
    p.dx = Math.sin(p.a);
    p.dz = Math.cos(p.a);
  } else if (free && p.q === SPECIAL && p.st >= specialCost(p)) {
    begin(p, 'esp', cmd);
    p.st -= specialCost(p);
    p.wait = WAIT;
  } else if (free && p.q & (ATTACK | SPECIAL)) {
    p.combo = p.act === 'atk' || p.gap > 0 ? (p.combo + 1) % WEAPONS[p.w].combo.length : 0;
    begin(p, 'atk', cmd);
  }

  // Cubrirse: mientras se mantenga el secundario, siempre que no esté haciendo otra cosa.
  if (p.act === 'cub' ? !(cmd.b & GUARD) || !WEAPONS[p.w].guard : p.act === 'idle' && WEAPONS[p.w].guard && cmd.b & GUARD && p.st > 1) {
    p.act = p.act === 'cub' ? 'idle' : 'cub';
    p.t = 0;
  }
  if ((p.act === 'pesca' || p.act === 'cama') && len > 0.3) { p.act = 'idle'; p.t = 0; }
  // Recolectar: hay que estarse quieto y mantener el botón. Moverse, golpear o rodar lo corta.
  if (p.act === 'idle' || p.act === 'rec') {
    // -2: acaba de sacar algo. Hay que soltar el botón antes de ir a por lo siguiente.
    // Tras el último golpe el recurso ya no está: se acaba el gesto aunque se suelte el botón, pero moverse lo corta.
    const ending = p.act === 'rec' && p.t >= gatherTime(land.nodes[p.node].k, p) && len < 0.3;
    const hold = cmd.b & GATHER && len < 0.3, i = ending ? p.node : !hold ? -1 : p.node === -2 ? -2 : nodeAt(land, p, p.tools);
    if (i !== p.node || i < 0) { p.act = i < 0 ? 'idle' : 'rec'; p.node = i; p.t = 0; }
  } else p.node = -1;

  // La velocidad propia persigue a la pedida: da peso sin perder respuesta.
  // Correr gasta energía: al agotarse se sigue andando hasta recuperar un poco.
  p.run = Boolean(cmd.b & RUN) && len > 0.3 && p.act === 'idle' && p.st > (p.run ? 0 : WINDED);
  if (p.run) { p.st = Math.max(0, p.st - TIRING * STEP); p.wait = WAIT; }
  const run = SPEED * (1 + statsFor(p).speed + fed(p, 'speed')) * (p.run ? SPRINT : 1), pace = run * (p.act === 'atk' || p.act === 'esp' ? moveOf(p).walk : p.act === 'cub' ? 0.7 : 1);
  p.mx += (mx * pace - p.mx) * GRIP;
  p.mz += (mz * pace - p.mz) * GRIP;
  let vx = p.mx, vz = p.mz;
  if (p.act === 'roll') {
    vx = p.dx * ROLL.speed;
    vz = p.dz * ROLL.speed;
    p.t += STEP;
    if (p.t >= ROLL.dur) { // sale corriendo, sin frenazo
      p.act = 'idle';
      p.t = 0;
      p.mx = mx * run;
      p.mz = mz * run;
    }
  } else if (p.act === 'atk' || p.act === 'esp') {
    const m = moveOf(p);
    const before = p.t;
    p.t += STEP;
    for (const h of m.hits) if (before < h && p.t >= h) out.push(m);
    // El avance arranca y frena con suavidad: si se corta en seco, se nota un tirón en cada golpe.
    const span = Math.min(m.hits[m.hits.length - 1] * 1.6, m.free), k = p.t / span;
    const lunge = k < 1 ? ((m.lunge * (p.act === 'esp' ? 1 : p.go)) / span) * 6 * k * (1 - k) : 0;
    vx += Math.sin(p.a) * lunge;
    vz += Math.cos(p.a) * lunge;
    if (p.t >= m.dur || (p.t >= m.free && len > 0.3)) {
      p.gap = p.act === 'atk' ? COMBO_GAP : 0;
      p.act = 'idle';
      p.t = 0;
    }
  } else if (p.act === 'rec') {
    const o = land.nodes[p.node], before = p.t, all = gatherTime(o.k, p), tooled = NODES[o.k].hits !== undefined;
    p.a += angleDiff(angleTo(p, o), p.a) * 0.25;
    p.t += STEP;
    // Pegado al tronco, el hacha lo atravesaría: da un paso atrás hasta donde le alcanza.
    const near = NODES[o.k].tool === undefined || NODES[o.k].soft ? 0 : NODES[o.k].r + SWING_ROOM - dist(p, o);
    if (near > 0) { const v = Math.min(2.2, near * 8); vx = -Math.sin(p.a) * v; vz = -Math.cos(p.a) * v; }
    if (before < all && p.t >= all) out.push({ node: p.node, done: true });
    else if (tooled && p.t < all && landed(p.t) > landed(before)) out.push({ node: p.node, done: false });
    if (p.t >= all + (tooled ? SWING_REST : 0)) {
      p.act = 'idle';
      p.node = -2;
      p.t = 0;
    }
  } else if (p.act === 'pesca' || p.act === 'cama') {
    p.t += STEP;
  } else if (p.act === 'cub') {
    p.t += STEP;
    p.a += angleDiff(cmd.a, p.a) * 0.35;
  } else if (len > 0.1) {
    p.a += angleDiff(Math.atan2(mx, mz), p.a) * 0.3;
  }
  p.x += (vx + p.vx) * STEP;
  p.z += (vz + p.vz) * STEP;
  p.vx *= 0.88;
  p.vz *= 0.88;
  land.collide(p, PLAYER_R, true);
  return out;
}

/** Segundos desde que se levanta el escudo en los que el golpe se devuelve. */
export const PARRY = 0.2;
/** Energía que cuesta parar cada punto de daño. */
const TOLL = 1.5;
/** Hiere a un jugador. Devuelve true si el golpe ha llegado, aunque lo pare el escudo. */
export function hurtPlayer(w: World, p: Player, dmg: number, a: number, by?: Enemy) {
  if (p.act === 'down' || p.inv > 0 || (p.act === 'roll' && p.t < ROLL.safe)) return false;
  if (p.act === 'pesca' || p.act === 'cama') { p.act = 'idle'; p.t = 0; }
  if (by && p.tal.includes('egida')) hurtEnemy(w, by, { dmg: 12, push: 1 }, a + Math.PI, p);
  let held = false; // lo para el escudo: entra solo una parte
  if (p.act === 'cub' && Math.abs(angleDiff(a + Math.PI, p.a)) < 1.25) {
    const toll = dmg * TOLL * (p.tal.includes('guardia') ? 0.65 : 1);
    if (p.t < PARRY) {
      p.st = Math.min(maxSt(p), p.st + 15);
      p.inv = 0.25;
      if (by) Object.assign(by, { act: 'stun', t: -0.9 });
      emit(w, 'parry', p, 0, String(p.id), p.id);
      return true;
    }
    held = p.st >= toll;
    if (held) {
      p.st -= toll;
      p.wait = 0.5;
      dmg *= 1 - blockOf(weaponOf(p));
    } else {
      p.st = 0; // sin energía, el golpe abre la guardia
      p.wait = 1.4;
      p.act = 'idle';
      dmg *= 0.6;
      emit(w, 'open', p, 0, String(p.id), p.id);
    }
  }
  if (p.tal.includes('tenaz') && p.hp < maxHp(p) / 3) dmg *= 0.65;
  dmg = Math.max(1, Math.round(dmg * (1 - Math.min(0.7, statsFor(p).armor))));
  p.hp = Math.max(0, p.hp - dmg);
  p.inv = held ? 0.12 : 0.45;
  if (p.hp === 0 && p.tal.includes('aliento') && w.time >= p.breath) {
    p.hp = 1;
    p.inv = 1.5;
    p.breath = w.time + 120;
    emit(w, 'breath', p, 0, String(p.id), p.id);
  }
  p.calm = 0;
  p.vx = Math.sin(a) * (held ? 2 : 4.5);
  p.vz = Math.cos(a) * (held ? 2 : 4.5);
  if (held) emit(w, 'guard', p, dmg, String(p.id), p.id);
  else emit(w, 'hurt', p, dmg, String(p.id));
  if (p.hp === 0) {
    p.act = 'down';
    p.aid = 0;
    p.t = 0;
    emit(w, 'down', p, 0, String(p.id));
    if (Object.keys(p.bag).length) { // lo que llevaba se queda donde ha caído
      dropSack(w, p, { tag: p.tag, name: p.name, bag: p.bag });
      p.bag = {};
    }
    spill(w, p);
    p.food = [];
  }
  return true;
}

const LOOT: Record<Kind, [Item, number][]> = {
  lobo: [['cuero', 1], ['carne', 1]], satiro: [['carne', 1], ['higo', 1], ['cuero', 1]], legionario: [['hierro', 2]],
  jabali: [['carne', 2], ['cuero', 2]], ciervo: [['carne', 2], ['cuero', 1]], arpia: [['fibra', 2], ['carne', 1]], erimanto: [['cuero', 8], ['carne', 6]], centurion: [['hierro', 8]], celeno: [['fibra', 12], ['hierro', 3]], minotauro: [['hierro', 9], ['cuero', 6]],
};
const dropSack = (w: World, at: Vec, s: Sack) => Object.assign(drop(w, at, 'saco', 1), s);
/** Suelta los sacos ajenos: al caer y al irse, para que su dueño no los pierda. */
export function spill(w: World, p: Player) {
  for (const s of p.load) dropSack(w, p, s);
  p.load = [];
}
/** Botín del grupo. De raro en adelante se tira a dados entre `who`; lo demás cae al suelo, y las piezas y gemas, para `turn` si se dice. */
function spoil(w: World, at: Vec, o: Pick<Roll, 'k' | 'n' | 'gear'>, who: Player[], turn?: Player) {
  if (who.length > 1 && rarityOf(o) >= RARE) {
    w.rolls.push({ ...o, id: w.nextId++, x: at.x, z: at.z, t: ROLL_TIME, who: who.map((p) => p.id), v: who.map(() => -1) });
    return;
  }
  const d = lay(w, at, o);
  if (turn && w.players.length > 1 && (o.gear || isGem(o.k))) d.own = turn.id;
}
const lay = (w: World, at: Vec, { k, n, gear }: Pick<Roll, 'k' | 'n' | 'gear'>) => Object.assign(drop(w, at, k, n), gear && { gear, name: gear.k });
/** Materiales, en montones de tres. */
const heap = (w: World, at: Vec, k: Item, n: number, who: Player[]) => { for (let left = n; left > 0; left -= 3) spoil(w, at, { k, n: Math.min(3, left) }, who); };

function stepRolls(w: World) {
  for (const r of w.rolls) {
    r.t -= STEP;
    if (r.win !== undefined) continue;
    const here = r.who.map((id, i) => ({ p: w.players.find((o) => o.id === id), v: r.v[i] })).filter((o) => o.p);
    if (r.t > 0 && here.some((o) => o.v < 0)) continue;
    const best = Math.max(PASS, ...here.map((o) => o.v)), pool = here.filter((o) => o.v === best).map((o) => o.p!);
    r.t = ROLL_SHOWN;
    r.win = -1;
    if (best === PASS) { lay(w, r, r); continue; } // nadie lo quiere: al suelo, para cualquiera
    let top: number[];
    do { // con empate arriba, se repite la tirada
      r.dice = pool.map((p) => [p.id, 1 + Math.floor(rand(w) * 100)]);
      const high = Math.max(...r.dice.map(([, n]) => n));
      top = r.dice.filter(([, n]) => n === high).map(([id]) => id);
    } while (top.length > 1);
    r.win = top[0];
    const p = pool.find((o) => o.id === r.win)!;
    if (r.gear && p.pack.length >= PACK) { lay(w, p, r).own = p.id; continue; } // no le cabe: le espera en el suelo
    if (r.gear) p.pack = [...p.pack, r.gear];
    else if (isGem(r.k)) p.gems = { ...p.gems, [r.k]: (p.gems[r.k] ?? 0) + r.n };
    else give(p.bag, r.k as Item, r.n);
    emit(w, 'got', p, r.n, r.gear?.k ?? r.k, p.id);
  }
  w.rolls = w.rolls.filter((r) => r.t > 0);
}

/** Acostados y en pie: la noche solo pasa cuando son los mismos. */
export const abed = (players: Player[]) => { const up = players.filter((p) => p.act !== 'down'); return { n: up.filter((p) => p.act === 'cama').length, of: up.length }; };
function rest(w: World) {
  const { n, of } = abed(w.players);
  if (!n) return;
  const wake = () => { for (const p of w.players) if (p.act === 'cama') { p.act = 'idle'; p.t = 0; } };
  if (w.raid || !canSleep(w.time)) return wake();
  if (n < of || w.players.some((p) => p.act === 'cama' && p.t < DOZE)) return;
  w.time += DAY - hour(w.time);
  w.nights = dayOf(w.time) - 1;
  wake();
  emit(w, 'sleep', w.players[0], n);
}
const DOZE = 1.6; // segundos acostado antes de que pase la noche

export function drop(w: World, at: Vec, k: Drop['k'], n: number): Drop {
  const a = rand(w) * TAU, d: Drop = { id: w.nextId++, x: at.x + Math.sin(a) * 0.7, z: at.z + Math.cos(a) * 0.7, k, n, t: 0, v: 0 };
  w.drops.push(d);
  return d;
}

/** Agota un recurso: no vuelve hasta dentro de un rato. */
function exhaust(w: World, i: number, soon = 1) {
  change(w, ['t', i]);
  w.land.gone.set(i, w.time + NODES[w.land.nodes[i].k].back * soon);
}
/** Un golpe a lo que se está recolectando; el último lo rompe y suelta lo que da. */
function gather(w: World, i: number, done: boolean, p: Player) {
  const node = w.land.nodes[i], info = NODES[node.k];
  if (w.land.gone.has(i)) return; // otro ha llegado antes
  if (!done) { emit(w, 'chip', node, i, node.k, p.id); return; }
  harvest(w, i, p);
  if (!p.tal.includes('siega') || info.tool === undefined) return;
  const next = w.land.nodesNear(node.x, node.z, 5).filter((j) => w.land.nodes[j].k === node.k && !w.land.gone.has(j)).sort((a, b) => dist(w.land.nodes[a], node) - dist(w.land.nodes[b], node))[0];
  if (next !== undefined) harvest(w, next, p);
}
/** Saca un recurso, con lo que añaden la herramienta y los talentos. */
function harvest(w: World, i: number, p: Player) {
  const node = w.land.nodes[i], info = NODES[node.k], mined = info.tool === 1, big = info.tool !== undefined, has = (t: Talent) => p.tal.includes(t);
  exhaust(w, i, has('raices') ? 0.5 : 1);
  emit(w, 'fell', { x: angleTo(p, node), z: 0 }, i, node.k, p.id); // en `x` va hacia dónde cae
  const extra = (big ? p.tools[info.tool!] - 1 : 0) + (has(mined ? 'cantero' : 'lenador') ? 1 : 0), twice = has('abundancia') && rand(w) < 0.25 ? 2 : 1;
  gain(w, [p], big ? 6 : 2, 'oficio');
  for (const [k, n] of info.gives) for (let left = (n + extra) * twice; left > 0; left -= 2) drop(w, node, k, Math.min(2, left));
  if (has('veta') && node.k === 'roca' && rand(w) < 0.25) drop(w, node, 'mineral', 2);
  if (has('zahori') && big && rand(w) < 0.05) drop(w, node, pickGem(w), 1);
}

/** Avisa a los suyos: quien ataca a uno se las ve con el grupo. */
function anger(w: World, e: Enemy) {
  if (e.mad) return;
  if (e.k === 'ciervo') { e.mad = true; e.t = 0; return; }
  emit(w, 'alert', e, 0, e.k);
  for (const o of w.enemies) if (dist(o, e) < 9) { o.mad = true; o.flee = 0; }
}

export function hurtEnemy(w: World, e: Enemy, hit: { dmg: number; push: number; heavy?: boolean }, a: number, p?: Player) {
  // El escudo para de frente los golpes ligeros: hay que rodearlo, usar un golpe pesado o pillarlo tras su ataque.
  const shielded = e.k === 'legionario' && (e.act === 'move' || e.act === 'wind') && !hit.heavy
    && Math.abs(angleDiff(a + Math.PI, e.a)) < 1.1;
  const boss = isBoss(e.k);
  const dmg = shielded ? Math.ceil(hit.dmg * 0.2) : (boss || e.k === 'jabali') && e.act === 'stun' && e.t < 0 ? Math.round(hit.dmg * 1.5) : hit.dmg; // aturdido, recibe más
  e.hp -= dmg;
  anger(w, e);
  emit(w, shielded ? 'block' : 'hit', e, dmg, e.k, p?.id);
  const push = hit.push * (boss ? 0.06 : e.k === 'legionario' || e.k === 'jabali' || e.elite ? 0.5 : 1) * (shielded ? 0.3 : 1);
  e.vx += Math.sin(a) * push;
  e.vz += Math.cos(a) * push;
  if (e.hp <= 0) {
    slain(w, e, a, p);
  } else if (boss) {
    if (!e.rage && e.hp < e.top / 2) { // a media vida se enfurece y llama a los suyos
      e.rage = true;
      setAct(e, 'rest');
      e.t = -0.9;
      emit(w, 'roar', e);
      for (let i = 0; i <= w.players.length; i++) { const o = spawnEnemy(w, HELP[e.k]!, freeSpot(w, e, 4, 8) ?? e, e.site); o.mad = true; o.might = e.might; }
    }
  } else if (!shielded && (hit.heavy || (e.k !== 'legionario' && !e.elite))) {
    e.act = 'stun';
    e.t = hit.heavy ? -0.1 : -0.06; // hasta 0 se queda clavado: es la micropausa del impacto
  }
  return dmg;
}
/** Reparte experiencia. Subir de nivel en combate cura del todo. */
function gain(w: World, who: Player[], xp: number, tree: Tree = 'xp') {
  for (const p of who) {
    const before = levelOf(p[tree]).n;
    p[tree] += xp;
    const { n } = levelOf(p[tree]);
    if (n === before) continue;
    if (tree === 'xp' && p.act !== 'down') { p.hp = maxHp(p); p.st = maxSt(p); }
    emit(w, 'level', p, n, tree, p.id);
  }
}
const XP: Record<Kind, number> = { ciervo: 12, jabali: 16, lobo: 8, satiro: 11, legionario: 20, arpia: 12, minotauro: 220, erimanto: 110, centurion: 140, celeno: 170 };
function slain(w: World, e: Enemy, a: number, p?: Player) {
  emit(w, 'die', e, a, e.k, p?.id);
  gain(w, w.players.filter((o) => dist(o, e) < 30), XP[e.k] * (e.elite ? ELITE.xp : 1), e.k === 'ciervo' ? 'oficio' : 'xp'); // todo el grupo que esté cerca
  if (p) {
    p.kills++;
    if (p.act !== 'down' && p.tal.includes('sed')) { p.hp = Math.min(maxHp(p), p.hp + 8); p.st = Math.min(maxSt(p), p.st + 15); }
  }
  const game = p?.tal.includes('cazador') && (e.k === 'lobo' || e.k === 'ciervo' || e.k === 'jabali') ? 1 : 0;
  const near = w.players.filter((o) => dist(o, e) < 40), all = w.players;
  for (const [k, n] of LOOT[e.k]) heap(w, e, k, n + game, near);
  if (e.k === 'minotauro') { // para cada uno: su cuerno, una pieza de hierro del mejor nivel y dos gemas
    for (const o of all) {
      spoil(w, e, { k: 'pieza', n: 1, gear: make('cuerno') }, all, o);
      dropGear(w, e, 'hierro', 3, all, o);
      for (let i = 0; i < 2; i++) spoil(w, e, { k: pickGem(w), n: 1 }, all, o);
    }
    change(w, ['m']);
    emit(w, 'won', e);
  }
  const cave = CAVES.findIndex((o) => o.boss === e.k);
  if (cave >= 0) { // para cada uno: su reliquia, una pieza y gemas, mejores cuanto más nivel
    const { level } = w.land.dens[cave], { prize, family, loot } = CAVES[cave];
    for (const o of all) {
      spoil(w, e, { k: 'pieza', n: 1, gear: make(prize, Math.min(MAX_GEAR, 1 + Math.floor(level / 3))) }, all, o);
      dropGear(w, e, family, Math.min(MAX_GEAR, 1 + Math.floor(level / 2)), all, o);
      for (let i = Math.min(5, 1 + Math.floor(level / 2)); i > 0; i--) spoil(w, e, { k: pickGem(w), n: 1 }, all, o);
      heap(w, e, loot, 2 + level, all);
    }
    for (const o of w.enemies) if (o !== e && o.site === e.site) o.hp = Math.min(o.hp, 1); // sin su jefe, los demás se vienen abajo
    change(w, ['q', cave, w.land.caves[cave].n, w.time + CAVE_REST]);
    emit(w, 'cavewon', e, cave);
  }
  if (e.elite || rand(w) < GEM_LUCK[e.k] * (1 + (p ? statsFor(p).luck : 0))) spoil(w, e, { k: pickGem(w), n: 1 }, near);
  if (e.k === 'legionario' && rand(w) < 0.1) dropGear(w, e, 'hierro', 1, near);
}
const GEM_LUCK: Record<Kind, number> = { ciervo: 0, jabali: 0.05, lobo: 0.02, satiro: 0.04, legionario: 0.07, arpia: 0.05, minotauro: 0, erimanto: 0, centurion: 0, celeno: 0 };
/** Una gema al azar, entre las que menos tiene el grupo: así no salen siempre las mismas. */
// --- Pesca ---
/** Dónde cae el sedal desde la orilla, o null si el agua queda lejos. */
export function castSpot(land: Land, p: Vec): Vec | null {
  if (caveAt(p) >= 0) return null;
  const d = Math.hypot(p.x, p.z), gap = d > 60 ? land.shore(p.x, p.z) : 99, k = (d + gap + 2.2) / d;
  return gap < 4 ? { x: p.x * k, z: p.z * k } : null;
}
/** Segundos que el pez sigue en el anzuelo. */
const hooked = (p: Pick<Player, 'tal'>) => (p.tal.includes('pescador') ? 1.4 : 0.9);
export const biting = (p: Pick<Player, 'act' | 't' | 'bite' | 'tal'>) => p.act === 'pesca' && p.t >= p.bite && p.t < p.bite + hooked(p);
const LAG = 0.3; // margen para quien juega por la red
const nextBite = (w: World, p: Player) => p.t + 1 + ((2.5 + rand(w) * 4) / ROD_SPEED[p.tools[ROD]]) * (p.tal.includes('pescador') ? 0.7 : 1);

function pickGem(w: World): Gem {
  const count = (g: Gem) => w.players.reduce((n, p) => n + (p.gems[g] ?? 0) + [...Object.values(p.eq), ...p.pack].filter((o) => o?.g?.includes(g)).length, 0) + [...w.drops, ...w.rolls].filter((d) => d.k === g).length;
  const least = Math.min(...GEM_LIST.map(count)), few = GEM_LIST.filter((g) => count(g) === least);
  return few[Math.floor(rand(w) * few.length)];
}

/** Suelta una pieza de armadura o una joya al azar. Con `family`, de esa familia. */
function dropGear(w: World, at: Vec, family: string | null, n: number, who: Player[], turn?: Player) {
  const all = Object.keys(GEAR).filter((k) => GEAR[k].slot !== 'arma' && !GEAR[k].rare && (!family || GEAR[k].family === family)), k = all[Math.floor(rand(w) * all.length)];
  spoil(w, at, { k: 'pieza', n: 1, gear: make(k, n) }, who, turn);
}

/** Prende a un enemigo: `total` de daño en seis veces. Si ya arde más, no cambia. */
function ignite(e: Enemy, total: number, p: Player) {
  if (total > e.burn) { e.burn = total; e.sear = total / 6; e.by = p.id; }
}
/** Golpe de un arma, con lo que añaden sus gemas y los talentos. */
function blow(w: World, p: Player, e: Enemy, hit: { dmg: number; push: number; heavy?: boolean }, a: number, set: (Gem | null)[]) {
  const graze = (o: Enemy, k: number, push = 0.5) => hurtEnemy(w, o, { dmg: Math.max(1, Math.round(hit.dmg * k)), push }, o === e ? a : angleTo(e, o), p);
  const has = (t: Talent) => p.tal.includes(t), back = p.counter > w.time, crit = has('certero') && rand(w) < 1 / 7;
  p.counter = 0;
  const more = (crit ? 2 : 1) * (back ? 1.6 : 1) * (has('remate') && e.hp < e.top / 3 ? 1.4 : 1) * (has('oportunista') && (e.burn > 0 || e.cold > 0) ? 1.15 : 1);
  if (more > 1) hit = { ...hit, dmg: Math.round(hit.dmg * more) };
  if (crit || back) emit(w, 'crit', e, 0, '', p.id);
  let dealt = hurtEnemy(w, e, hit, a, p);
  if (p.tal.includes('ascuas') && hit.heavy && e.hp > 0) ignite(e, dealt * 0.3, p);
  if (!set.length) return;
  const gem = has('afinidad') ? 1.35 : 1;
  if (set.includes('doble') && e.hp > 0 && rand(w) < 0.25 * gem) dealt += graze(e, 0.7);
  if (set.includes('fuego') && e.hp > 0) ignite(e, dealt * 0.4 * gem, p);
  if (set.includes('hielo')) e.cold = 2 * gem;
  const others = (r: number) => w.enemies.filter((o) => o !== e && o.hp > 0 && dist(o, e) < r && !w.land.walled(e, o));
  if (set.includes('rayo') && w.time >= p.zap) {
    const near = others(5.5).sort((x, y) => dist(x, e) - dist(y, e)).slice(0, 3);
    if (near.length) p.zap = w.time + 1;
    for (const o of near) { emit(w, 'zap', e, 0, `${o.x.toFixed(1)}|${o.z.toFixed(1)}`, p.id); dealt += graze(o, 0.5 * gem); }
  }
  if (set.includes('onda') && hit.heavy && w.tick - p.wave > 20) {
    p.wave = w.tick;
    emit(w, 'wave2', e, 0, '', p.id);
    for (const o of others(3.6)) dealt += graze(o, 0.45 * gem, 5);
  }
  if (set.includes('sangre')) p.hp = Math.min(maxHp(p), p.hp + dealt * 0.07 * gem);
}

/** A la mesa, la comida aprovecha más. */
const seated = (land: Land, p: Vec) => [...land.builds].some(([k, b]) => b.piece === 'mesa' && dist(spot(k), p) < 4);
const bannered = (land: Land, p: Vec) => [...land.builds].some(([k, b]) => b.piece === 'estandarte' && dist(spot(k), p) < 9);

/** Lo que mejora la base lo pone cualquiera del grupo. */
const crew = (w: World, t: Talent) => w.players.some((p) => p.tal.includes(t));
/** Daño que añaden los talentos según el arma, la vida, la energía y el golpe. */
function might(p: Player, m: Move) {
  const has = (t: Talent) => p.tal.includes(t), kind = p.w === 0 || p.w === 3 ? 'duelista' : p.w === 1 || p.w === 4 ? 'coloso' : 'tirador';
  return (has(kind) ? 0.2 : 0) + (has('mazazo') && m.heavy ? 0.2 : 0) + (has('furia') && p.hp < maxHp(p) * 0.4 ? 0.3 : 0)
    + (has('torrente') && p.act === 'esp' ? 0.3 : 0) + (has('plenitud') && p.st > maxSt(p) * 0.8 ? 0.15 : 0);
}

/** Escorpión: a quién apunta, si ve a alguien. También lo usa el dibujo para girarlo. */
export const BOLT = { range: 15, dmg: 24, every: 1.7, own: 99 };
export function quarry(land: Land, enemies: Enemy[], key: string): Enemy | null {
  const c = spot(key);
  let best = BOLT.range, found: Enemy | null = null;
  for (const e of enemies) if (e.hp > 0 && e.mad && e.k !== 'ciervo' && dist(e, c) < best && !land.walled(c, e)) { best = dist(e, c); found = e; }
  return found;
}
function defend(w: World) {
  for (const [key, b] of w.land.builds) {
    if (b.piece !== 'escorpion' || (w.loaded.get(key) ?? 0) > w.time) continue;
    const e = quarry(w.land, w.enemies, key), c = spot(key);
    if (!e) { w.loaded.set(key, w.time + 0.3); continue; }
    w.loaded.set(key, w.time + BOLT.every);
    // Apunta a donde estará cuando llegue el dardo.
    const v = 26, t = dist(e, c) / v, a = Math.atan2(e.x + e.vx * t - c.x, e.z + e.vz * t - c.z);
    w.shots.push({ id: w.nextId++, x: c.x + Math.sin(a), z: c.z + Math.cos(a), a, v, own: BOLT.own, dmg: BOLT.dmg * (crew(w, 'ingeniero') ? 1.5 : 1), push: 2.5, heavy: true, life: 0.75 });
    emit(w, 'bolt', c, a, key);
  }
}

function strike(w: World, p: Player, move: Move) {
  const arm = weaponOf(p), m = { ...move, dmg: Math.round(move.dmg * POWER[arm.n] * (1 + statsFor(p).dmg + fed(p, 'dmg') + might(p, move)) * (bannered(w.land, p) ? (crew(w, 'abanderado') ? 1.2 : 1.1) : 1)) };
  if (m.quake) emit(w, 'quake', p, m.range, '', p.id);
  if (m.arrows) {
    for (let i = 0; i < m.arrows; i++) {
      const a = p.a + (m.arrows > 1 ? (i / (m.arrows - 1) - 0.5) * m.arc : 0);
      w.shots.push({
        id: w.nextId++, x: p.x + Math.sin(a) * 0.7, z: p.z + Math.cos(a) * 0.7, a, v: m.orb ? 15 : 24,
        own: p.id, dmg: m.dmg, push: m.push, heavy: Boolean(m.heavy), life: m.orb ? 0.85 : 0.8, orb: m.orb, set: arm.g,
      });
    }
    return;
  }
  for (const e of w.enemies) {
    const d = dist(p, e), r = KINDS[e.k].r;
    if (e.hp <= 0 || d > m.range + r || w.land.walled(p, e)) continue;
    const slack = Math.asin(Math.min(1, r / Math.max(d, r)));
    if (Math.abs(angleDiff(angleTo(p, e), p.a)) > m.arc / 2 + slack) continue;
    blow(w, p, e, m, d > 0.01 ? angleTo(p, e) : p.a, arm.g!);
  }
}

/** Un orbe estalla: hiere a todo lo que pille cerca. */
function burst(w: World, s: Shot) {
  const p = w.players.find((o) => o.id === s.own);
  emit(w, 'blast', s, s.orb, '', s.own);
  if (p) for (const e of w.enemies) if (e.hp > 0 && dist(e, s) < s.orb! + KINDS[e.k].r && !w.land.walled(s, e)) blow(w, p, e, s, dist(e, s) > 0.5 ? angleTo(s, e) : s.a, s.set ?? []);
}

function setAct(e: Enemy, act: EnemyAct) {
  e.act = act;
  e.t = 0;
  e.hit = false;
  e.miss = [];
}

function attack(e: Enemy, mv: number) { setAct(e, 'wind'); e.mv = mv; }
/** Quien no ve a nadie elige una pieza de la base y va a por ella. */
function besiege(w: World, e: Enemy, target: Player | null) {
  if (e.prey && (target || !w.land.builds.has(e.prey))) e.prey = '';
  if (e.act === 'move' && !target && (!e.prey || w.tick % 60 === e.id % 60)) e.prey = preyOf(w, e);
}

function stepEnemy(w: World, e: Enemy) {
  const K = KINDS[e.k], M = strikeOf(e), boss = isBoss(e.k), flies = kin(e.k) === 'arpia', den = caveAt(e) >= 0;
  const apart = (p: Player) => (flies ? w.land.roofed(p) : w.land.walled(e, p)); // a la arpía solo la para un tejado
  let target: Player | null = null;
  let near: Player | null = null; // el más cercano, lo vea o no; `target`, el más cercano de los que ve
  const inside = flies ? 0 : w.land.room(e), hides = (p: Player) => { // dentro de una casa no se le ve, salvo que haya entrado
    if (flies) return w.land.roofed(p);
    const r = w.land.room(p);
    return r > 0 && r !== inside;
  };
  for (const p of w.players) if (p.act !== 'down') {
    if (!near || dist(p, e) < dist(near, e)) near = p;
    if ((!target || dist(p, e) < dist(target, e)) && !hides(p)) target = p;
  }
  const veiled = near !== target && dist(near!, e) < LOSE && (!target || dist(target, e) > LOSE);
  if (e.raid) {
    if (target && ((!flies && dist(target, e) > 7) || apart(target))) target = null;
    besiege(w, e, target);
    if (!target && !e.prey) target = near; // no queda nada en pie: a por la gente
  }
  const prey = e.prey ? { ...spot(e.prey) } : null;
  const far = target ? dist(target, e) : Infinity;
  if (e.k === 'ciervo') { // oye de cerca; se calma cuando te pierde, y pasta donde haya acabado
    if (!e.mad && far < 8) anger(w, e);
    else if (e.mad && far > 19) { e.mad = false; e.t = 0; e.home = { x: e.x, z: e.z }; }
    target = null;
  } else if (!e.raid) {
    if (!veiled) e.lost = 0;
    else if (e.mad) {
      target = null;
      // Al perderte de vista dentro de una casa, unos pocos huyen; una manada, o un jefe, la echa abajo.
      if ((e.lost += STEP) > 1 && !boss && e.act === 'move' && w.enemies.filter((o) => o.hp > 0 && o.mad && o.k !== 'ciervo' && dist(o, near!) < LOSE).length < PACK_SIZE) { e.mad = false; e.flee = 7; }
    }
    if (e.act === 'move') {
      if (!e.mad && e.flee <= 0 && far < NOTICE * (target?.tal.includes('sigilo') ? 0.6 : 1)) anger(w, e);
      else if (e.mad && ((far > LOSE && !veiled) || (e.site >= 0 && dist(e, e.home) > LOSE))) { e.mad = false; e.t = 0; }
      if (!e.mad) target = null;
    }
    if (e.mad && e.lost > 1) besiege(w, e, target); else e.prey = '';
  }
  const pace = (e.cold > 0 ? (boss ? 0.8 : 0.5) : 1) * (e.rage ? 1.25 : 1); // helado, todo le cuesta el doble
  if (boss && !e.mad) e.hp = Math.min(e.top, e.hp + e.top * 0.1 * STEP); // si huyes, se recupera
  e.cold -= STEP;
  e.t += STEP * (e.act === 'atk' || e.act === 'stun' ? 1 : pace);
  let vx = 0, vz = 0;
  const chase = Math.max(K.speed, RUSH); // al ir a dar un golpe básico

  if (e.act === 'stun') {
    if (e.t < 0) return;
    if (e.t > 0.3) setAct(e, 'move');
  } else if (e.act === 'rest') {
    if (e.t > M.rest) setAct(e, 'move');
  } else if (e.act === 'wind') {
    // Apunta hasta poco antes de soltar el golpe: después ya se puede esquivar.
    const aim = prey ?? target;
    if (aim && e.t < M.wind * (e.mv === JAB ? 0.9 : 0.65)) e.a += angleDiff(angleTo(e, aim), e.a) * 0.15;
    if (e.mv === JAB && target && dist(e, target) > M.range * 0.7) { // lo prepara sin dejar de avanzar: andando no se escapa
      vx = Math.sin(e.a) * chase;
      vz = Math.cos(e.a) * chase;
    }
    if (e.t >= M.wind) {
      setAct(e, 'atk');
      if (boss && e.mv === 2) emit(w, 'quake', e, M.range);
      if (e.k === 'satiro') {
        w.shots.push({
          id: w.nextId++, x: e.x + Math.sin(e.a) * 0.7, z: e.z + Math.cos(e.a) * 0.7, a: e.a, v: SHOT_SPEED,
          own: -1, dmg: K.dmg * (e.elite ? ELITE.dmg : 1) * e.might, push: 0, heavy: e.raid || e.prey !== '', life: 1.4, // `heavy`: rompe piezas
        });
      }
    }
  } else if (e.act === 'atk') {
    if (prey && !e.hit && M.range) { // a una pieza no se le escapa el golpe
      e.hit = true;
      batter(w, e.prey, Math.round(M.dmg * 1.3), e);
    } else if (!e.hit) { // al morder se para en seco, no te atraviesa
      vx = Math.sin(e.a) * M.dash;
      vz = Math.cos(e.a) * M.dash;
    }
    if (M.range && !e.hit) {
      let hit = false; // un mismo golpe alcanza a varios
      for (const p of w.players) {
        if (dist(p, e) > M.range + PLAYER_R || Math.abs(angleDiff(angleTo(e, p), e.a)) > M.arc / 2 + 0.2 || apart(p) || e.miss?.includes(p.id)) continue;
        if (p.act === 'roll' && p.t < ROLL.safe) { (e.miss ??= []).push(p.id); if (p.tal.includes('contra')) p.counter = w.time + 3; }
        else if (hurtPlayer(w, p, Math.round(M.dmg * (e.elite ? ELITE.dmg : 1) * e.might), angleTo(e, p), e)) hit = true;
      }
      if (hit) e.hit = true;
    }
    if (e.act === 'atk' && e.t >= M.atk) {
      if (e.mv === JAB) e.jabs--; else if (K.jab) e.jabs = rand(w) < 0.5 ? 1 : 2; // tras cada ataque con aviso, uno o dos golpes básicos
      setAct(e, e.rage && e.mv === 1 && rand(w) < 0.5 ? 'wind' : 'rest'); // furioso, puede embestir dos veces
    }
  } else if (e.k === 'ciervo' && e.mad && near) {
    const a = angleTo(near, e) + Math.sin(e.t * 1.7 + e.id) * 0.4, v = K.speed * (e.t < 4 ? 1 : 0.7); // se cansa: persiguiéndolo se le alcanza
    e.a += angleDiff(a, e.a) * 0.18;
    vx = Math.sin(e.a) * v;
    vz = Math.cos(e.a) * v;
  } else if (e.flee > 0 && near) {
    const a = angleTo(near, e) + Math.sin(e.t * 1.7 + e.id) * 0.3;
    e.a += angleDiff(a, e.a) * 0.18;
    vx = Math.sin(e.a) * K.speed;
    vz = Math.cos(e.a) * K.speed;
    if ((e.flee -= STEP) <= 0 || dist(e, near) > LOSE) { e.flee = e.t = 0; if (e.site < 0) e.home = { x: e.x, z: e.z }; }
  } else if (prey) {
    const a = angleTo(e, prey), d = w.land.gap(e.prey, e) - K.r, near = K.range ? 0.55 : 6;
    e.a += angleDiff(a, e.a) * 0.14;
    if (d > near) { vx = Math.sin(a) * K.speed; vz = Math.cos(a) * K.speed; }
    else if (e.t > 0.3 && Math.abs(angleDiff(a, e.a)) < 0.6) attack(e, 0);
  } else if (boss && target) {
    const d = dist(e, target), a = angleTo(e, target);
    if (e.t > 2.5) e.jabs = 0; // no se deja alcanzar: vuelve a los ataques grandes
    e.a += angleDiff(a, e.a) * 0.09;
    if (d > K.near * 0.8) { const v = e.jabs > 0 ? chase : K.speed; vx = Math.sin(e.a) * v; vz = Math.cos(e.a) * v; }
    if (e.jabs > 0) {
      if (e.t > 0.15 && d < K.jab!.range + 0.3 && Math.abs(angleDiff(a, e.a)) < 0.5) attack(e, JAB);
    } else if (e.t > 0.45 && Math.abs(angleDiff(a, e.a)) < 0.4) {
      const mv = d < K.near + 0.6 ? (rand(w) < 0.38 ? 2 : 0) : d > 6 && d < 15 && e.t > 1.3 && !w.land.walled(e, target) ? 1 : -1;
      if (mv >= 0) attack(e, mv);
    }
  } else if (target) {
    const d = dist(e, target), a = angleTo(e, target);
    // Como mucho dos atacan a la vez por jugador; el resto rodea, para que se pueda leer la pelea.
    const busy = w.enemies.filter((o) => (o.act === 'wind' || o.act === 'atk') && dist(o, target) < 13).length, free = busy < 2;
    if (e.t > 4) e.jabs = 0; // no se deja alcanzar: vuelve al ataque con aviso
    const jab = e.jabs > 0 && busy < 3, reach = jab ? K.jab!.range + 0.3 : K.near; // con los golpes básicos se arrima, y cabe uno más
    const ring = jab ? K.jab!.range : K.near * (free ? 0.85 : 1.15);
    const away = e.k === 'satiro' && d < 5.5;
    const along = away ? -1 : d > ring ? 1 : 0;
    const around = d < ring + 2 && !jab ? e.side * (flies ? 0.9 : 0.55) : 0;
    const v = jab ? chase : K.speed;
    vx = (Math.sin(a) * along + Math.cos(a) * around) * v;
    vz = (Math.cos(a) * along - Math.sin(a) * around) * v;
    // El lobo corre hacia donde mira; los demás no te quitan ojo.
    const run = e.k === 'lobo' && !(free && d < reach);
    e.a += angleDiff(run && (vx || vz) ? Math.atan2(vx, vz) : a, e.a) * 0.14;
    if ((jab || free) && d < reach && e.t > (jab ? 0.12 : 0.35) && Math.abs(angleDiff(a, e.a)) < 0.6) attack(e, jab ? JAB : 0);
  } else if (e.t > 0) { // ronda: anda un rato, se para otro
    const turn = Math.floor(e.t / 3), a = turn % 2 ? angleTo(e, e.home) + e.side * 0.9 : e.a;
    if (turn % 2 && dist(e, e.home) > 1.5) {
      e.a += angleDiff(a, e.a) * 0.05;
      const v = dist(e, e.home) > 12 ? K.speed * 0.8 : K.speed * 0.28;
      vx = Math.sin(e.a) * v;
      vz = Math.cos(e.a) * v;
    }
  }

  if (e.act !== 'atk') { vx *= pace; vz *= pace; }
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
  if (flies && !den && e.act !== 'rest' && e.act !== 'stun') return; // en el aire no choca con nada
  const n = w.land.collide(e, K.r, false);
  if (n && ((boss && e.mv === 1) || (e.k === 'jabali' && e.mv !== JAB)) && e.act === 'atk' && !e.hit && e.t > 0.08) { // se estampa: es el momento de pegarle
    setAct(e, 'stun');
    e.t = boss ? -2.4 : -1.8;
    emit(w, 'stagger', e);
  }
  if (n && e.act === 'move') { // rodea el obstáculo en vez de empujarlo
    const wall = e.prey && w.land.near(e.x, e.z).find((o) => o.build && o.build !== e.prey && !o.soft && pieceInfo(w.land.builds.get(o.build)!.piece).hp && w.land.gap(o.build, e) < K.r + 0.1);
    if (wall) e.prey = wall.build!; // rompe lo que le cierra el paso
    e.x += n.z * e.side * K.speed * STEP;
    e.z -= n.x * e.side * K.speed * STEP;
  }
}

const ELITE = { hp: 2.4, dmg: 1.35, xp: 3 };
export function promote(e: Enemy) {
  e.elite = true;
  e.hp = e.top = Math.round(e.top * ELITE.hp);
}
export function spawnEnemy(w: World, k: Kind, at: Vec, site = -1): Enemy {
  const e: Enemy = {
    id: w.nextId++, k, x: at.x, z: at.z, a: rand(w) * TAU, hp: KINDS[k].hp, act: 'move', t: rand(w) * 3,
    hit: false, side: rand(w) < 0.5 ? -1 : 1, vx: 0, vz: 0, mad: false, home: { x: at.x, z: at.z }, site, might: 1, raid: false, prey: '', burn: 0, sear: 0, by: -1, cold: 0, top: KINDS[k].hp, mv: 0, rage: false, elite: false, jabs: 0, lost: 0, flee: 0,
  };
  w.enemies.push(e);
  return e;
}

// --- Asedios ---
/** Pieza a por la que va un asaltante: la más cercana de las que se pueden romper. */
function preyOf(w: World, e: Enemy) {
  let best = Infinity, found = '';
  for (const [k, b] of w.land.builds) {
    if (!pieceInfo(b.piece).hp) continue;
    const d = w.land.gap(k, e) - (k === e.prey ? 1 : 0); // no duda entre dos iguales
    if (d < best) { best = d; found = k; }
  }
  return found;
}
/** Golpea una pieza. Las estacas devuelven el daño; un cofre roto deja su contenido en un saco. */
function batter(w: World, key: string, dmg: number, by?: Enemy) {
  const b = w.land.builds.get(key), full = b && pieceInfo(b.piece).hp;
  if (!b || !full) return;
  if (crew(w, 'murallas')) dmg = Math.ceil(dmg * 0.75);
  const left = (b.hp ?? full) - dmg, c = spot(key);
  if (by && b.piece === 'estacas') hurtEnemy(w, by, { dmg: crew(w, 'puas') ? 21 : 7, push: 2 }, angleTo(c, by));
  if (left > 0) { change(w, ['h', key, left]); emit(w, 'crack', c, left / full, b.piece); return; }
  if (b.bag && Object.keys(b.bag).length) Object.assign(drop(w, c, 'saco', 1), { bag: b.bag, name: 'el cofre' });
  if (b.job) drop(w, c, b.job.k, b.job.n); // no se pierde: cae al suelo ya hecho
  change(w, ['x', key]);
  emit(w, 'break', c, 0, b.piece);
  for (const k of w.land.loose()) { change(w, ['x', k]); emit(w, 'break', spot(k), 0, 'tejado'); }
}
/** Centro de la base: la pieza con más compañía. Con pocas piezas no hay base que atacar. */
function baseOf(land: Land): Vec | null {
  const all = [...land.builds].filter(([, b]) => pieceInfo(b.piece).hp).map(([k]) => spot(k));
  let best = 5, at: Vec | null = null;
  for (const c of all) {
    const n = all.filter((o) => dist(o, c) < 14).length;
    if (n > best) { best = n; at = { x: c.x, z: c.z }; }
  }
  return at;
}
/** Quién viene en cada oleada: más con los días y con más jugadores. */
export function waveOf(day: number, wave: number, players: number): Kind[] {
  let force = 1.5 + Math.min(9, day * 0.7) + (players - 1) * 1.7 + wave;
  const out: Kind[] = [];
  while (force > 0 && out.length < 14) {
    const i = out.length, k: Kind = day > 2 && i % 5 === 4 ? 'arpia' : day > 3 && i % 6 === 3 ? 'jabali' : day > 2 && i % 4 === 2 && wave > 1 ? 'legionario' : day > 2 && i % 3 === 1 ? 'satiro' : 'lobo';
    force -= k === 'legionario' ? 2 : k === 'jabali' ? 1.7 : k === 'satiro' ? 1.3 : 1;
    out.push(k);
  }
  return out;
}
/** Marcha de la noche. Dos veces por segundo. */
function siege(w: World) {
  const h = hour(w.time), day = dayOf(w.time), r = w.raid;
  if (!r) {
    if (h < DUSK || h >= DAWN - 60 || w.nights >= day || !raidOn(w.seed, day)) return;
    const base = baseOf(w.land);
    if (!base) return;
    let a = rand(w) * TAU;
    for (let i = 0; i < 12 && !freeSpot(w, { x: base.x + Math.sin(a) * 27, z: base.z + Math.cos(a) * 27 }, 0, 3); i++) a += TAU / 12;
    w.raid = { ...base, a, wave: 0, t: h < NIGHT ? 0 : 15, left: 0, size: w.land.builds.size }; // al reanudar en plena noche, un respiro
    w.nights = day;
    emit(w, 'warn', base, a);
    return;
  }
  if (h >= DUSK && h < NIGHT) return;
  const foes = w.enemies.filter((e) => e.raid);
  r.left = foes.length;
  const sacked = w.land.builds.size <= r.size / 2; // con media base rota se dan por satisfechos: nunca se pierde entera
  if (sacked || h >= DAWN || h < DUSK) { // con la luz se deshacen
    for (const e of foes) { emit(w, 'die', e, e.a, e.k); e.hp = 0; }
    emit(w, 'dawn', r, sacked ? 1 : 0);
    w.raid = null;
  } else if (r.wave < WAVES && ((r.t -= 0.5) <= 0 || (r.wave > 0 && !foes.length))) {
    const from = { x: r.x + Math.sin(r.a) * 27, z: r.z + Math.cos(r.a) * 27 }, kinds = waveOf(day + 3 * w.land.beaten, ++r.wave, w.players.length);
    kinds.forEach((k, i) => {
      const e = spawnEnemy(w, k, freeSpot(w, from, 0, 5) ?? from);
      e.raid = e.mad = true;
      if (!i && r.wave === WAVES && day + 3 * w.land.beaten > 4) promote(e); // al frente de la última, uno grande
    });
    r.t = 32;
    r.left = kinds.length;
    emit(w, 'wave', from, r.wave);
  } else if (r.wave === WAVES && !foes.length) {
    for (const [k, n] of [['hierro', 3 + Math.min(5, day)], ['cuero', 3], ['asado', w.players.length]] as [Item, number][]) heap(w, r, k, n, w.players);
    for (const p of w.players) spoil(w, r, { k: pickGem(w), n: 1 }, w.players, p);
    gain(w, w.players, 60 + 10 * Math.min(5, day));
    emit(w, 'held', r);
    w.raid = null;
  }
}

const RUSH = 4.6; // más que un jugador andando y menos que corriendo
const PACK_SIZE = 4; // desde cuántos se atreven con una casa
const NOTICE = 10, LOSE = 22; // metros a los que te ven y a los que te pierden
const DEN = -10; // `site` de los enemigos de la primera cueva; las demás, hacia abajo
export const CAVE_REST = 2 * DAY; // lo que tarda una cueva en volver a llenarse
const FORGET = 46; // más lejos de todos, un enemigo deja de existir
const GROW = 300; // lo que tarda un huerto
const BACK = 900; // segundos que una ruina sigue despejada

/** Saca a los guardianes de una ruina: los que esperan o, después, los refuerzos. Uno más por cada jugador de más. */
function guard(w: World, i: number, late: boolean): Enemy[] {
  const site = w.land.sites[i], { near, far } = ruinOf(site.kind!), base = site.ring === 1 ? near : far[late ? 1 : 0];
  return [...base, ...base.slice(0, w.players.length - 1)].map((k) => spawnEnemy(w, k, (late ? freeSpot(w, site, site.r - 1, site.r + 3) : freeSpot(w, site, 1.5, site.r - 1)) ?? site, i));
}
function freeSpot(w: World, c: Vec, from: number, to: number): Vec | null {
  for (let i = 0; i < 12; i++) {
    const a = rand(w) * TAU, d = from + rand(w) * (to - from), p = { x: c.x + Math.sin(a) * d, z: c.z + Math.cos(a) * d };
    if (w.land.free(p, 0.7)) return p;
  }
  return null;
}

/** Días que tardan las arcas saqueadas en volver a llenarse. */
export const REFILL = 4;

/** Puebla lo que rodea a los jugadores y olvida lo que queda lejos. Dos veces por segundo. */
/** Llena cada sala cuando alguien se acerca y vacía la cueva cuando no queda nadie dentro. */
function caves(w: World) {
  const { land } = w;
  land.dens.forEach((den, i) => {
    const here = w.players.filter((p) => caveAt(p) === i), { n, at } = land.caves[i], site = DEN - i;
    if (!here.length) {
      if (w.rooms[i]?.size) { w.rooms[i] = new Set(); w.enemies = w.enemies.filter((e) => e.site !== site); }
      if (at && at < w.time) { // vuelve con un nivel más y otras salas; lo caído dentro se saca a la boca
        for (const d of w.drops) if (caveAt(d) === i) Object.assign(d, land.surface(d));
        change(w, ['q', i, n + 1, 0]);
      }
      return;
    }
    if (at) return;
    const seen = w.rooms[i] ??= new Set(), last = den.rooms.length - 1;
    den.rooms.forEach((o, k) => {
      if (!k || seen.has(k) || !here.some((p) => dist(p, o) < o.r + 9)) return;
      seen.add(k);
      const put = (kind: Kind, from: number, to: number) => {
        const e = spawnEnemy(w, kind, freeSpot(w, o, from, to) ?? { x: o.x, z: o.z }, site);
        e.might = fierce(den.level);
        e.hp = e.top = Math.round(e.top * tough(den.level) * (isBoss(kind) ? 0.45 + 0.55 * w.players.length : 1));
        return e;
      };
      if (k === last) { put(CAVES[i].boss, 0, 2); return; }
      const all = crowd(den, k, here.length).map((kind) => put(kind, 0, o.r - 2));
      if (k === last - 1 || den.level > 4) promote(all[0]);
    });
  });
}
/** El mercader acampa por la mañana en un claro, lejos de ruinas y bases, y recoge al hacerse de noche. */
function trader(w: World) {
  const { land } = w, day = dayOf(w.time), open = hour(w.time) < NIGHT;
  if (land.stall && (!open || land.stall.day !== day)) { emit(w, 'trader', land.stall, 0); change(w, ['p', null]); }
  if (land.stall || !open || !comes(w.seed, day)) return;
  for (let i = 0; i < 12; i++) {
    const a = rand(w) * TAU, d = 28 + rand(w) * 60, at = { x: Math.round(Math.sin(a) * d), z: Math.round(Math.cos(a) * d) };
    if (land.shore(at.x, at.z) < 9 || land.nodesNear(at.x, at.z, STALL + 1).length || land.props.some((o) => dist(o, at) < o.r + STALL + 1)) continue;
    if (land.sites.some((o) => dist(o, at) < o.r + 9) || [...land.builds.keys()].some((k) => dist(spot(k), at) < 16) || w.players.some((p) => dist(p, at) < 12)) continue;
    change(w, ['p', { ...at, day, left: offersOf(land.seed, day).map((o) => o.times) }]);
    emit(w, 'trader', at, 1);
    return;
  }
}
function populate(w: World) {
  const { land } = w, alive = w.players.filter((p) => p.act !== 'down');
  const close = (c: Vec, d: number) => w.players.some((p) => dist(p, c) < d);
  w.enemies = w.enemies.filter((e) => e.raid || e.site <= DEN || close(e, FORGET) || (e.site >= 0 && close(land.sites[e.site], FORGET + 6)));
  land.sites.forEach((site, i) => {
    if (w.guards.has(i)) {
      if (!close(site, FORGET + 6)) { w.guards.delete(i); w.calls.delete(i); w.enemies = w.enemies.filter((e) => e.site !== i); }
      else if (w.enemies.some((e) => e.site === i)) return;
      else if (w.calls.delete(i)) {
        for (const e of guard(w, i, true)) e.mad = true;
        emit(w, 'call', site, i);
      } else {
        w.guards.delete(i);
        w.clear.set(i, w.time + BACK * (i === land.lair ? 2 : 1));
        emit(w, 'clear', site, i);
      }
    } else if ((w.clear.get(i) ?? 0) < w.time && close(site, 34)) {
      // No aparecen delante de quien ya la despejó. Si nadie lo ha hecho (se reanuda la partida dentro), sí: guardan el arca.
      if (w.clear.has(i) && close(site, site.r + 6)) return;
      w.clear.delete(i);
      w.guards.add(i);
      if (i === land.lair) { const e = spawnEnemy(w, 'minotauro', freeSpot(w, site, 0, 2) ?? site, i); e.hp = e.top = Math.round(e.top * (0.4 + 0.6 * w.players.length)); }
      else {
        const all = guard(w, i, false);
        if (site.ring > 1) w.calls.add(i);
        // Con los días, y tras el Minotauro, las ruinas tienen un capitán; las lejanas, antes.
        if (dayOf(w.time) + 3 * land.beaten > (site.ring > 1 ? 3 : 5)) promote(all[0]);
      }
    }
  });
  if (dayOf(w.time) > dayOf(w.time - 0.51) && dayOf(w.time) % REFILL === 1) { // cada pocos días hay motivo para volver a las ruinas
    const again = [...land.looted].filter((i) => !close(land.sites[i], FORGET));
    for (const i of again) change(w, ['v', i]);
    if (again.length) emit(w, 'refill', land.sites[again[0]]);
  }
  trader(w);
  caves(w);
  for (const p of alive) if (caveAt(p) < 0) for (const dx of [-8, 0, 8]) for (const dz of [-8, 0, 8]) { // lo que ha visto el grupo
    const cell = seenAt(p.x + dx, p.z + dz);
    if (!land.seen.has(cell)) change(w, ['e', cell]);
  }
  // Recursos que vuelven a crecer, si no hay nadie mirando ni se ha construido encima.
  for (const [i, at] of land.gone) if (at < w.time && !close(land.nodes[i], 26)) {
    const n = land.nodes[i];
    if ([...land.builds.keys()].some((k) => dist(spot(k), n) < 3.5)) land.gone.set(i, w.time + 300);
    else change(w, ['r', i]);
  }
  const out = alive.filter((p) => caveAt(p) < 0);
  if ((w.wild -= 0.5) > 0 || !out.length) return;
  w.wild = 6 + rand(w) * 6;
  const p = out[Math.floor(rand(w) * out.length)], far = Math.hypot(p.x, p.z);
  if (rand(w) < 0.12) { // una pareja de ciervos, si no hay otra cerca
    const c = freeSpot(w, p, 24, 32);
    if (c && w.land.shore(c.x, c.z) > 8 && !w.enemies.some((e) => e.k === 'ciervo' && dist(e, p) < 60)) for (let i = 0; i < 2; i++) spawnEnemy(w, 'ciervo', freeSpot(w, c, 0, 3) ?? c);
  }
  const at = freeSpot(w, p, 20, 27), wild = w.enemies.filter((e) => e.site < 0 && !e.raid && e.k !== 'ciervo' && dist(e, p) < 40).length;
  if (!at || Math.hypot(at.x, at.z) < 26 || wild >= 3 + Math.floor(far / 40) || alive.some((o) => dist(o, at) < 18)) return;
  if (land.sites.some((o) => dist(o, at) < o.r + 6) || (land.stall && dist(land.stall, at) < 16) || [...land.builds.keys()].some((k) => dist(spot(k), at) < 14)) return;
  const k = rand(w), kind: Kind = far > 70 && k < 0.2 ? 'legionario' : far > 55 && k < 0.36 ? 'arpia' : far > 40 && k < 0.5 ? 'satiro' : far > 32 && k >= 0.5 && k < 0.7 ? 'jabali' : 'lobo';
  for (let n = kind === 'lobo' ? 1 + Math.floor(rand(w) * (far > 45 ? 3 : 2)) : 1; n > 0; n--) spawnEnemy(w, kind, freeSpot(w, at, 0, 2.5) ?? at);
}

/** En el suelo: un compañero que se quede quieto a su lado lo levanta ahí mismo; si no, espera a que pida `revivir`, que lo lleva a su cama. */
function lying(w: World, p: Player) {
  const mate = w.players.find((o) => o !== p && (o.act === 'idle' || o.act === 'cub') && dist(o, p) < 2);
  p.t += STEP;
  p.aid = Math.max(0, p.aid + (mate ? STEP : -STEP));
  if (p.aid >= AID) {
    Object.assign(p, { act: 'idle', t: 0, aid: 0, hp: Math.round(maxHp(p) * 0.4), st: maxSt(p), inv: 2, mx: 0, mz: 0, vx: 0, vz: 0, q: 0, qt: 0 });
    emit(w, 'aid', p, 0, p.name, mate!.id);
  }
}

function revive(w: World, p: Player) {
  const bed = w.land.builds.get(p.bed)?.piece === 'cama' ? spot(p.bed) : null;
  if (!bed) p.bed = '';
  // Al lado de la cama que esté libre: un muro pegado a ella echaría al jugador fuera de casa.
  const sides = bed ? [[0, 1.3], [1.3, 0], [0, -1.3], [-1.3, 0]].map(([x, z]) => ({ x: bed.x + x, z: bed.z + z })) : [{ x: 0, z: 0 }];
  const at = sides.find((o) => w.land.free(o, PLAYER_R)) ?? sides[0];
  Object.assign(p, { x: at.x, z: at.z, act: 'idle', t: 0, hp: MAX_HP, st: MAX_ST, inv: 3, mx: 0, mz: 0, vx: 0, vz: 0, q: 0, qt: 0 });
}

/** Lo que hace un jugador fuera del combate. */
export type Act =
  | ['poner', Piece, string, number] | ['quitar', string] | ['hacer', string, string] | ['comer', Item]
  | ['meter' | 'sacar', string, Item] | ['usar', string] | ['reparar', string] | ['restaurar', string] // restaurar: toda la base, desde un taller
  | ['gema', number, number, Gem | ''] // mano, hueco y gema; vacía, la quita
  | ['cocer', string, string, number] | ['recoger', string] // poner una tanda en la hoguera o el horno, y sacar lo hecho
  | ['trocar', number] // aceptar una oferta del mercader
  | ['tirar', number, number] // reparto y elección: `NEED`, `GREED` o `PASS`
  | ['saco', number] | ['soltar', number] // recoger el saco de otro, y dejar en el suelo uno de los que lleva
  | ['levantar'] // de la cama
  | ['revivir'] // caído, pasados `RESPAWN` segundos
  | ['pescar'] // lanza el sedal y, cuando pica, lo recoge
  | ['talento', Talent] | ['olvidar', Tree] // olvidar devuelve todos los puntos de ese árbol
  | ['equipar', number, Slot] | ['guardar', Slot] | ['deshacer', number] | ['mejorar', string, Slot | number]; // número: lugar entre lo suelto

/** Pieza dañada a mano, y lo que cuesta dejarla como nueva: parte de su material principal. */
export function damaged(land: Land, p: Vec & Pick<Player, 'tal'>): { key: string; cost: Bag } | null {
  let best = 2.4, key = '';
  for (const [k, b] of land.builds) if (b.hp !== undefined && dist(spot(k), p) < best && !land.walled(p, spot(k), k)) { best = dist(spot(k), p); key = k; }
  return key ? { key, cost: repairCost(land.builds.get(key)!, p) } : null;
}
function repairCost(b: Build, p: Pick<Player, 'tal'>): Bag {
  const info = pieceInfo(b.piece), [k, n] = Object.entries(info.cost)[0];
  return { [k]: Math.ceil(n * (p.tal.includes('remiendo') ? 0.5 : 1) * (1 - (b.hp ?? info.hp!) / info.hp!)) };
}

/** Lo que tiene a mano para usar: su clave de construcción, o `arca|n` en una ruina sin saquear. */
export function reachable(land: Land, p: Vec, time = Infinity): string | null {
  let best = 2.3, found: string | null = null;
  for (const [i, site] of land.sites.entries()) if (!land.looted.has(i) && dist(site.arca, p) < best) { best = dist(site.arca, p); found = `arca|${i}`; }
  const cave = caveAt(p), way = (key: string, o: Vec, near: number) => { if (dist(o, p) - near < best) { best = dist(o, p) - near; found = key; } };
  if (cave >= 0) {
    const { rooms } = land.dens[cave];
    way('salida', rooms[0], 0);
    if (land.caves[cave].at) way('salida', rooms[rooms.length - 1], 0);
  } else land.mouths.forEach((o, i) => way(`cueva|${i}`, o, 1.6));
  if (land.stall && dist(land.stall, p) - STALL + 0.4 < best) { best = dist(land.stall, p) - STALL + 0.4; found = 'puesto'; }
  for (const o of land.near(p.x, p.z)) {
    const b = o.build && land.builds.get(o.build);
    if (b && pieceInfo(b.piece).use && !(b.at! > time) && dist(o, p) < best && !land.walled(p, o, o.build)) { best = dist(o, p); found = o.build!; }
  }
  return found;
}
/** Al alcance y sin un muro delante. */
const isNear = (land: Land, key: string, p: Vec) => { const c = spot(key); return dist(c, p) < 3.4 && !land.walled(p, c, key); };

/** Todo lo dañado alrededor de un taller, de cerca a lejos, y lo que cuesta en total. */
export function ruined(land: Land, key: string, p: Pick<Player, 'tal'>): { keys: string[]; cost: Bag } {
  const c = spot(key), cost: Bag = {};
  const keys = [...land.builds].filter(([k, b]) => b.hp !== undefined && dist(spot(k), c) < 40).map(([k]) => k).sort((a, b) => dist(spot(a), c) - dist(spot(b), c));
  for (const k of keys) for (const [i, n] of Object.entries(repairCost(land.builds.get(k)!, p))) give(cost, i as Item, n);
  return { keys, cost };
}

/** Los cofres que surten a un taller u hoguera. */
const chestsBy = (land: Land, key: string) => {
  const c = spot(key);
  return [...land.builds].filter(([k, b]) => b.bag && dist(spot(k), c) < 12);
};
/** Con lo que se cuenta al fabricar ahí: la bolsa y los cofres cercanos. */
export function stock(land: Land, bag: Bag, key: string): Bag {
  const sum = { ...bag };
  if (land.builds.has(key)) for (const [, b] of chestsBy(land, key)) for (const [k, n] of Object.entries(b.bag!)) give(sum, k as Item, n);
  return sum;
}
/** Paga primero con la bolsa y lo que falte sale de los cofres. */
function spend(w: World, p: Player, key: string, cost: Bag) {
  const left = { ...cost };
  const take = (bag: Bag) => {
    for (const k of Object.keys(left) as Item[]) {
      const n = Math.min(left[k]!, bag[k] ?? 0);
      if (n) { give(bag, k, -n); give(left, k, -n); }
    }
  };
  take(p.bag);
  if (w.land.builds.has(key)) for (const [k, b] of chestsBy(w.land, key)) {
    if (!Object.keys(left).some((i) => b.bag![i as Item])) continue;
    const bag = { ...b.bag };
    take(bag);
    change(w, ['c', k, bag]);
  }
}

/** Ejecuta una acción o explica por qué no se puede. Los datos pueden venir de la red: se comprueba todo.
 * Con `dry` solo se comprueba: el invitado lo usa para avisar al momento. */
export function act(w: Pick<World, 'land'> & Partial<World>, p: Player, a: Act, dry = false): string | null {
  const { land } = w, real = w as World;
  if (!Array.isArray(a)) return 'Ahora no';
  const [kind, x, y, z] = a as [string, unknown, unknown, unknown];
  if (kind === 'tirar') { // también desde el suelo
    const r = w.rolls?.find((o) => o.id === x), i = r?.who.indexOf(p.id) ?? -1;
    if (!r || i < 0 || r.win !== undefined || r.v[i] >= 0 || ![PASS, GREED, NEED].includes(y as number)) return 'Ya está repartido';
    if (!dry) r.v[i] = y as number;
    return null;
  }
  if (kind === 'revivir') {
    if (p.act !== 'down' || p.t < RESPAWN) return 'Ahora no';
    if (!dry) revive(real, p);
    return null;
  }
  if (p.act === 'down') return 'Ahora no';
  if (kind === 'poner') {
    if (!isPiece(x) || !fits(x, y)) return 'Ahí no';
    const c = spot(y), cost = pieceInfo(x).cost;
    if (Math.hypot(c.x - p.x, c.z - p.z) > REACH) return 'Demasiado lejos';
    const why = land.problem(x, y, [...(w.players ?? [p]), ...(w.enemies ?? [])]);
    if (why) return why;
    if (!has(p.bag, cost)) return 'Faltan materiales';
    if (dry) return null;
    pay(p.bag, cost);
    if (y[0] !== 't') for (const i of land.nodesNear(c.x, c.z, CELL)) { // las plantas y ramas que quedan debajo
      const n = land.nodes[i];
      if (NODES[n.k].soft && Math.abs(n.x - c.x) < c.hx + 0.3 && Math.abs(n.z - c.z) < c.hz + 0.3) exhaust(real, i);
    }
    change(real, ['b', y, x, Math.abs(Math.trunc(Number(z) || 0)) % 4]);
    if (x === 'huerto') change(real, ['g', y, real.time + GROW]);
    emit(real, 'build', c, 0, x, p.id);
  } else if (kind === 'quitar') {
    const b = typeof x === 'string' ? land.builds.get(x) : undefined;
    if (!b) return 'No hay nada que quitar';
    const c = spot(x as string);
    if (Math.hypot(c.x - p.x, c.z - p.z) > REACH) return 'Demasiado lejos';
    if (b.bag && Object.keys(b.bag).length) return 'Vacía el cofre antes';
    if (b.job) return 'Recoge antes lo que está haciendo';
    if (dry) return null;
    for (const [k, n] of Object.entries(pieceInfo(b.piece).cost)) give(p.bag, k as Item, n);
    change(real, ['x', x as string]);
    for (const k of land.loose()) { // el tejado que se cae también se recupera
      for (const [m, n] of Object.entries(pieceInfo('tejado').cost)) give(p.bag, m as Item, n);
      change(real, ['x', k]);
    }
    emit(real, 'unbuild', c, 0, b.piece, p.id);
  } else if (kind === 'hacer') {
    const at = x === 'mano' ? x : typeof x === 'string' ? land.builds.get(x)?.piece : undefined;
    if ((at !== 'taller' && at !== 'mano') || (at !== 'mano' && !isNear(land, x as string, p))) return 'Acércate más';
    if (at === 'taller' && isGear(y) && !GEAR[y].rare) {
      const cost = priceFor(p, GEAR[y].cost);
      if (!has(stock(land, p.bag, x as string), cost)) return 'Faltan materiales';
      const slot = homeOf(p, y), wear = !p.eq[slot];
      if (!wear && p.pack.length >= PACK) return 'No te cabe más equipo: deshaz algo';
      if (dry) return null;
      spend(real, p, x as string, cost);
      p.pack = [...p.pack, make(y, p.tal.includes('temple') ? 2 : 1)];
      gain(real, [p], 18, 'oficio');
      if (wear) equip(p, p.pack.length - 1, slot);
      emit(real, 'craft', p, 0, y, p.id);
      return null;
    }
    const recipe = recipes(at, p).find((o) => o.id === y);
    if (!recipe?.cost) return 'Ya está al máximo';
    const cost = at === 'taller' ? priceFor(p, recipe.cost) : recipe.cost;
    if (!has(stock(land, p.bag, x as string), cost)) return 'Faltan materiales';
    if (dry) return null;
    spend(real, p, x as string, cost);
    finish(p, recipe.id);
    gain(real, [p], 18, 'oficio');
    emit(real, 'craft', p, 0, recipe.id, p.id);
  } else if (kind === 'trocar') {
    const { stall } = land, offer = stall && Number.isInteger(x) ? offersOf(land.seed, stall.day)[x as number] : undefined;
    if (!stall || !offer) return 'El mercader se ha ido';
    if (dist(stall, p) > STALL + 2.6) return 'Acércate más';
    if (!(stall.left[x as number] > 0)) return 'Ya no le queda';
    if (!has(p.bag, offer.want)) return 'No llevas lo que pide';
    const { get } = offer;
    if ('gear' in get && p.pack.length >= PACK) return 'No te cabe más equipo: deshaz algo';
    if (dry) return null;
    pay(p.bag, offer.want);
    if ('item' in get) { give(p.bag, get.item, get.n); emit(real, 'got', p, get.n, get.item, p.id); }
    else if ('gem' in get) { p.gems = { ...p.gems, [get.gem]: (p.gems[get.gem] ?? 0) + 1 }; emit(real, 'got', p, 1, get.gem, p.id); }
    else p.pack = [...p.pack, { ...get.gear }];
    change(real, ['p', { ...stall, left: stall.left.map((n, i) => (i === x ? n - 1 : n)) }]);
    emit(real, 'trade', p, 0, '', p.id);
  } else if (kind === 'cocer' || kind === 'recoger') {
    const b = typeof x === 'string' ? land.builds.get(x) : undefined, at = b?.piece;
    if ((at !== 'hoguera' && at !== 'horno') || !isNear(land, x as string, p)) return 'Acércate más';
    const { job } = b!, now = w.time ?? 0;
    if (kind === 'recoger') {
      const secs = job && recipeOf(at, job.k).secs!, n = job ? readyOf(job, secs!, now) : 0;
      if (!job || !n) return dry ? null : 'Aún no hay nada hecho'; // el invitado puede ir un instante por detrás
      if (dry) return null;
      give(p.bag, job.k, n);
      change(real, ['j', x as string, job.n > n ? { ...job, n: job.n - n, at: job.at + n * secs! } : null]);
      emit(real, 'got', p, n, job.k, p.id);
      gain(real, [p], n * 3, 'oficio');
      return null;
    }
    const recipe = timed(at).find((r) => r.id === y), many = Math.trunc(Number(z)) || 0;
    if (!recipe || many < 1) return 'Eso no se hace aquí';
    if (job && job.k !== y) return `Recoge antes: ${ITEMS[job.k].toLowerCase()}`;
    const room = BATCH - (job?.n ?? 0), all = stock(land, p.bag, x as string), can = Math.min(many, room, ...(Object.entries(recipe.cost!) as [Item, number][]).map(([k, n]) => Math.floor((all[k] ?? 0) / n)));
    if (room < 1) return `No caben más de ${BATCH}`;
    if (can < 1) return 'Faltan materiales';
    if (dry) return null;
    spend(real, p, x as string, times(recipe.cost!, can));
    // Si ya había acabado, lo nuevo empieza a contar ahora.
    const start = job ? Math.max(job.at, now - job.n * recipe.secs!) : now;
    change(real, ['j', x as string, { k: recipe.id as Item, n: (job?.n ?? 0) + can, at: start }]);
    emit(real, 'cook', spot(x as string), can, at, p.id);
  } else if (kind === 'comer') {
    const food = isItem(x) ? FOOD[x] : undefined;
    if (!food || !p.bag[x as Item]) return 'No tienes nada que comer';
    const same = p.food.find((f) => f.k === x);
    if (!same && p.food.length >= maxFood(p)) return 'Ya no puedes comer más';
    if (same && same.t > food.time * 0.5 && p.hp >= maxHp(p)) return 'Aún te dura';
    if (dry) return null;
    give(p.bag, x as Item, -1);
    const t = food.time * (seated(land, p) ? 1.5 : 1) * (p.tal.includes('cocinero') ? 1.5 : 1);
    if (same) same.t = Math.max(same.t, t); // si comió en la mesa, lo de ahora no se lo acorta
    else p.food.push({ k: x as Item, t });
    p.hp = Math.min(maxHp(p), p.hp + food.heal);
    emit(real, 'eat', p, food.heal, x as string, p.id);
  } else if (kind === 'meter' || kind === 'sacar') {
    const b = typeof x === 'string' ? land.builds.get(x) : undefined;
    if (!b?.bag || !isNear(land, x as string, p) || !isItem(y)) return 'Acércate más';
    const bag = { ...b.bag }, [from, to] = kind === 'meter' ? [p.bag, bag] : [bag, p.bag], n = from[y] ?? 0;
    if (!n) return 'No queda';
    if (dry) return null;
    give(to, y, n);
    give(from, y, -n);
    change(real, ['c', x as string, bag]);
  } else if (kind === 'saco') {
    const d = w.drops?.find((o) => o.id === x);
    if (!d || d.k !== 'saco' || !d.tag || d.tag === p.tag || dist(d, p) > 3.4 || land.walled(p, d, '')) return 'Acércate más';
    if (p.load.length >= MAX_LOAD) return 'No puedes con más sacos';
    if (dry) return null;
    real.drops = real.drops.filter((o) => o !== d);
    p.load = [...p.load, { tag: d.tag, name: d.name ?? '', bag: d.bag ?? {} }];
    emit(real, 'lift', p, d.tag, d.name, p.id);
  } else if (kind === 'soltar') {
    const s = p.load[x as number];
    if (!s) return 'Ahora no';
    if (dry) return null;
    p.load = p.load.filter((o) => o !== s);
    dropSack(real, p, s);
    emit(real, 'leave', p, s.tag, s.name, p.id);
  } else if (kind === 'levantar') {
    if (p.act !== 'cama') return 'Ahora no';
    if (!dry) { p.act = 'idle'; p.t = 0; }
  } else if (kind === 'pescar') {
    const at = castSpot(land, p);
    if (p.act !== 'pesca') {
      if (!at) return 'Acércate a la orilla';
      if (!p.tools[ROD]) return 'Necesitas una caña: hazla en tu bolsa';
      if (p.act !== 'idle') return 'Ahora no';
      if (dry) return null;
      Object.assign(p, { act: 'pesca', t: 0, a: angleTo(p, at), mx: 0, mz: 0 });
      p.bite = nextBite(real, p);
      emit(real, 'cast', at, 0, '', p.id);
      return null;
    }
    if (dry) return null;
    const caught = p.t >= p.bite && p.t <= p.bite + hooked(p) + LAG;
    p.act = 'idle';
    p.t = 0;
    if (!caught || !at) return null;
    const n = rand(real) < 0.25 * (p.tools[ROD] - 1) ? 2 : 1;
    give(p.bag, 'pescado', n);
    emit(real, 'fish', at, n, '', p.id);
    emit(real, 'got', p, n, 'pescado', p.id);
    if (p.tal.includes('perlas') && rand(real) < 1 / 15) drop(real, p, pickGem(real), 1);
    gain(real, [p], 10, 'oficio');
  } else if (kind === 'usar') {
    if (typeof x !== 'string') return 'Acércate más';
    if (x === 'salida' || x.startsWith('cueva|')) {
      const inside = caveAt(p), i = x === 'salida' ? inside : Number(x.slice(6)), den = land.dens[i], m = land.mouths[i];
      if (!den || !m || (x === 'salida') !== (inside >= 0)) return 'Acércate más';
      const from = x === 'salida' ? [den.rooms[0], ...(land.caves[i].at ? [den.rooms[den.rooms.length - 1]] : [])] : [m];
      if (!from.some((o) => dist(o, p) < 4.6)) return 'Acércate más';
      if (x !== 'salida' && land.caves[i].at) return 'Está vacía: volverá a llenarse en unos días';
      if (dry) return null;
      const to = x === 'salida' ? land.surface(p) : { x: den.rooms[0].x + 1.6, z: den.rooms[0].z + 1.6 };
      Object.assign(p, { x: to.x, z: to.z, vx: 0, vz: 0, mx: 0, mz: 0, inv: Math.max(p.inv, 1) });
      emit(real, 'cavein', p, x === 'salida' ? -1 : i, '', p.id);
      return null;
    }
    if (x.startsWith('arca|')) {
      const i = Number(x.slice(5)), site = land.sites[i];
      if (!site || land.looted.has(i) || dist(site.arca, p) > 3.4) return 'Acércate más';
      const free = real.guards?.has(i) && !real.calls.has(i) && !real.enemies.some((e) => e.site === i && e.hp > 0); // recién caído el último
      if (w.clear && !w.clear.has(i) && !free) return 'Acaba antes con sus guardianes';
      if (dry) return null;
      change(real, ['l', i]);
      const ruin = site.kind && ruinOf(site.kind);
      for (const [k, n] of ruin?.loot(site.ring) ?? ([['hierro', 10], ['cuero', 4], ['asado', 1]] as [Item, number][])) heap(real, site.arca, k, n, real.players);
      for (let i = real.players.length * (site.ring + (ruin?.gems ?? 0)); i > 0; i--) spoil(real, site.arca, { k: pickGem(real), n: 1 }, real.players, real.players[i % real.players.length]);
      for (const o of real.players) dropGear(real, site.arca, ruin?.family ?? null, site.ring, real.players, o);
      gain(real, real.players, 40 * site.ring);
      emit(real, 'loot', site.arca, i, site.name, p.id);
    } else if (land.builds.get(x)?.piece === 'huerto') {
      if (!isNear(land, x, p)) return 'Acércate más';
      if (land.builds.get(x)!.at! > (w.time ?? Infinity)) return dry ? null : 'Aún no ha crecido';
      if (dry) return null;
      change(real, ['g', x, real.time + GROW]);
      for (const [k, n] of [['higo', 2], ['higo', 2], ['fibra', 3]] as [Item, number][]) drop(real, spot(x), k, n * (p.tal.includes('hortelano') ? 2 : 1));
      gain(real, [p], 8, 'oficio');
      emit(real, 'harvest', spot(x), 0, '', p.id);
    } else {
      if (land.builds.get(x)?.piece !== 'cama' || !isNear(land, x, p)) return 'Acércate más';
      if (w.players?.some((o) => o.id !== p.id && o.act === 'cama' && o.bed === x)) return 'Esa cama está ocupada';
      if (dry) return null;
      const first = p.bed !== x;
      p.bed = x;
      if (first) emit(real, 'bed', p, 0, '', p.id);
      if (canSleep(real.time) && !real.raid && p.act === 'idle') { // la noche pasa cuando se han acostado todos: `rest`
        Object.assign(p, { act: 'cama', t: 0, mx: 0, mz: 0, vx: 0, vz: 0 });
        if (real.players.length > 1) emit(real, 'abed', p, 0, p.name, p.id);
      }
    }
  } else if (kind === 'gema') {
    const slot = ARMS[x as 0 | 1], gun = slot && p.eq[slot], set = gun ? [...gun.g!] : null;
    if (!set || !gun || !Number.isInteger(y) || (y as number) < 0) return 'Ahora no';
    if ((y as number) >= gun.n) return 'Mejora el arma para abrir ese hueco';
    if (z !== '' && (!isGem(z) || !p.gems[z])) return 'No tienes esa gema';
    if (z !== '' && set.includes(z as Gem)) return 'Esa arma ya lleva una igual';
    if (dry) return null;
    const old = set[y as number];
    if (old) p.gems[old] = (p.gems[old] ?? 0) + 1;
    while (set.length < gun.n) set.push(null);
    set[y as number] = z === '' ? null : z as Gem;
    p.eq = { ...p.eq, [slot]: { ...gun, g: set } };
    if (z !== '' && !--p.gems[z as Gem]!) delete p.gems[z as Gem];
    emit(real, 'socket', p, 0, z as string, p.id);
  } else if (kind === 'talento') {
    const why = TALENT_LIST.includes(x as Talent) ? whyNot(p, x as Talent) : 'Ahora no';
    if (why) return why;
    if (dry) return null;
    p.tal = [...p.tal, x as Talent];
    emit(real, 'socket', p, 0, x as string, p.id);
  } else if (kind === 'olvidar') {
    const keep = p.tal.filter((t) => treeOf(t) !== x);
    if (!TREE_LIST.includes(x as Tree) || keep.length === p.tal.length) return 'No tienes talentos que cambiar';
    if (dry) return null;
    p.tal = keep;
    p.hp = Math.min(p.hp, maxHp(p));
  } else if (kind === 'equipar') {
    const g = p.pack[x as number];
    if (!g || !(SLOTS as readonly unknown[]).includes(y) || !fitsSlot(g.k, y as Slot)) return 'Ahí no va';
    if (p.act !== 'idle') return 'Ahora no';
    if (dry) return null;
    equip(p, x as number, y as Slot);
    p.combo = p.gap = 0; // el arma nueva puede tener menos golpes
    p.hp = Math.min(p.hp, maxHp(p));
    emit(real, 'equip', p, 0, g.k, p.id);
  } else if (kind === 'guardar') {
    if (!(SLOTS as readonly unknown[]).includes(x) || !p.eq[x as Slot]) return 'Ahí no hay nada';
    if (p.act !== 'idle') return 'Ahora no';
    if (x === 'arma1' ? !p.eq.arma2 : x === 'arma2' && !p.eq.arma1) return 'Necesitas llevar al menos un arma';
    if (p.pack.length >= PACK) return 'No te cabe más equipo: deshaz algo';
    if (dry) return null;
    unequip(p, x as Slot);
    p.combo = p.gap = 0;
    p.hp = Math.min(p.hp, maxHp(p));
    emit(real, 'equip', p, 0, '', p.id);
  } else if (kind === 'deshacer') {
    const g = p.pack[x as number];
    if (!g) return 'Ahora no';
    if (dry) return null;
    for (const k of g.g ?? []) if (k) p.gems[k] = (p.gems[k] ?? 0) + 1; // las gemas no se pierden
    dismantle(p, x as number, p.tal.includes('tasador') ? 0.75 : 0.5);
    emit(real, 'unbuild', p, 0, '', p.id);
  } else if (kind === 'mejorar') {
    if (typeof x !== 'string' || land.builds.get(x)?.piece !== 'taller' || !isNear(land, x, p)) return 'Acércate más';
    const g = typeof y === 'number' ? p.pack[y] : (SLOTS as readonly unknown[]).includes(y) ? p.eq[y as Slot] : null, full = g && upgradeCost(g), cost = full && priceFor(p, full);
    if (!g || g.n >= MAX_GEAR || !cost) return 'Ya está al máximo';
    if (!has(stock(land, p.bag, x), cost)) return 'Faltan materiales';
    if (dry) return null;
    spend(real, p, x, cost);
    const better = { ...g, n: g.n + 1 };
    if (typeof y === 'number') p.pack = p.pack.map((o, i) => (i === y ? better : o));
    else p.eq = { ...p.eq, [y as Slot]: better };
    gain(real, [p], 18, 'oficio');
    emit(real, 'craft', p, 0, g.k, p.id);
  } else if (kind === 'restaurar') {
    if (typeof x !== 'string' || land.builds.get(x)?.piece !== 'taller' || !isNear(land, x, p)) return 'Acércate más';
    let done = 0;
    for (const k of ruined(land, x, p).keys) { // lo que alcance, empezando por lo más cercano
      const b = land.builds.get(k)!, cost = repairCost(b, p);
      if (!has(stock(land, p.bag, x), cost)) continue;
      if (dry) return null;
      spend(real, p, x, cost);
      change(real, ['h', k, pieceInfo(b.piece).hp!]);
      if (++done < 7) emit(real, 'repair', spot(k), 0, b.piece, p.id); // con unas pocas chispas basta
    }
    if (!done) return 'Faltan materiales';
  } else if (kind === 'reparar') {
    const b = typeof x === 'string' ? land.builds.get(x) : undefined;
    if (b?.hp === undefined || !isNear(land, x as string, p)) return 'Acércate más';
    const cost = repairCost(b, p);
    if (!has(p.bag, cost)) return 'Faltan materiales para repararlo';
    if (dry) return null;
    pay(p.bag, cost);
    change(real, ['h', x as string, pieceInfo(b.piece).hp!]);
    emit(real, 'repair', spot(x as string), 0, b.piece, p.id);
  } else return 'Ahora no';
  return null;
}
/** De noche, sin asedio pendiente, se puede dormir hasta el alba. */
export const canSleep = (time: number) => hour(time) >= DUSK;

function stepDrops(w: World) {
  for (const d of w.drops) {
    d.t += STEP;
    if (d.t < 0.5) continue; // un momento para verlo caer
    if (d.own !== undefined && !w.players.some((p) => p.id === d.own)) d.own = undefined; // se ha ido: para cualquiera
    let who: Player | null = null;
    for (const p of w.players) if (p.act !== 'down' && (d.own === undefined || d.own === p.id) && (!d.tag || d.tag === p.tag) && (d.k !== 'pieza' || p.pack.length < PACK) && dist(p, d) < (who ? dist(who, d) : 2.8)) who = p;
    if (!who) { d.v = 0; continue; }
    const gap = dist(who, d);
    d.v = Math.min(16, d.v + 40 * STEP);
    if (gap > 0.55) {
      const k = Math.min(1, (d.v * STEP) / gap);
      d.x += (who.x - d.x) * k;
      d.z += (who.z - d.z) * k;
      continue;
    }
    d.n = -d.n; // recogido
    if (d.bag) move(d.bag, who.bag);
    else if (d.k === 'pieza') who.pack = [...who.pack, d.gear!];
    else if (isGem(d.k)) who.gems[d.k] = (who.gems[d.k] ?? 0) - d.n;
    else give(who.bag, d.k as Item, -d.n);
    emit(w, 'got', who, -d.n, d.gear?.k ?? d.k, who.id);
  }
  w.drops = w.drops.filter((d) => d.n > 0 && (d.k === 'saco' || d.t < 300));
}

/** Avanza el mundo un paso. `cmds` trae las órdenes de cada jugador; puede traer varias o ninguna. */
export function step(w: World, cmds: Map<number, Cmd[]>) {
  w.tick++;
  while (w.events.length && w.tick - w.events[0].tick > 40) w.events.shift();
  w.time += STEP;
  if (!w.players.length) return;

  for (const p of w.players) {
    for (const cmd of cmds.get(p.id) ?? []) for (const m of stepPlayer(p, cmd, w.land)) if ('node' in m) gather(w, m.node, m.done, p); else strike(w, p, m);
    if (p.act === 'down') { lying(w, p); continue; }
    if (p.act === 'pesca' && p.t > p.bite + hooked(p) + LAG) { p.bite = nextBite(w, p); emit(w, 'flee', p, 0, '', p.id); }
    for (const f of p.food) f.t -= STEP;
    p.food = p.food.filter((f) => f.t > 0);
    p.calm += STEP;
    p.hp = Math.min(maxHp(p), p.hp + (p.calm > (p.tal.includes('curtido') ? 3 : 6) ? (p.tal.includes('curtido') ? 6 : 2) * STEP : 0)); // lejos del peligro se recupera poco a poco
  }
  for (const e of w.enemies) if (e.hp > 0) {
    stepEnemy(w, e);
    if (e.burn <= 0 || w.tick % 30 !== e.id % 30 || e.hp <= 0) continue;
    const n = Math.max(1, Math.round(e.sear));
    e.burn -= e.sear;
    e.hp -= n;
    emit(w, 'burn', e, n, e.k);
    if (e.hp <= 0) slain(w, e, e.a + Math.PI, w.players.find((p) => p.id === e.by));
  }

  defend(w);
  for (const s of w.shots) {
    s.x += Math.sin(s.a) * s.v * STEP;
    s.z += Math.cos(s.a) * s.v * STEP;
    s.life -= STEP;
    if (w.land.blocks(s)) {
      s.life = 0;
      const hit = s.own < 0 && s.heavy && w.land.near(s.x, s.z).find((o) => o.build && w.land.gap(o.build, s) < 0.3);
      if (hit) batter(w, hit.build!, s.dmg);
    }
    if (s.life <= 0) { if (s.orb) burst(w, s); continue; }
    if (s.own < 0) {
      for (const p of w.players) if (s.life > 0 && dist(p, s) < PLAYER_R + 0.2 && hurtPlayer(w, p, s.dmg, s.a)) s.life = 0;
    } else {
      const e = w.enemies.find((o) => o.hp > 0 && dist(o, s) < KINDS[o.k].r + 0.3);
      if (e) {
        const p = w.players.find((o) => o.id === s.own);
        if (s.orb) burst(w, s);
        else if (p) blow(w, p, e, s, s.a, s.set ?? []);
        else hurtEnemy(w, e, { dmg: s.dmg, push: s.push }, s.a);
        s.life = 0;
      }
    }
  }
  w.shots = w.shots.filter((s) => s.life > 0);
  w.enemies = w.enemies.filter((e) => e.hp > 0);
  stepDrops(w);
  stepRolls(w);
  rest(w);
  if (w.tick % 30 === 0) { populate(w); siege(w); }
}
