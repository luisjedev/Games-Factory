// Todas las poses y secuencias de las figuras a dos patas, jugador y enemigos.
import { SWING, SWING_HIT, WEAPONS } from './sim.ts';
import { at, pose, type Key, type Pose, type PoseSpec } from './rig.ts';

const P = (base: Pose, spec: PoseSpec) => pose(spec, base);

/** De pie, con las rodillas sueltas. */
const stand = pose({
  hip: [0, -0.045, 0], chest: [0.04, 0, 0], rf: [-0.07, 0.1, 0.15], lf: [0.07, 0.1, -0.14],
  R: [0.16, 0.86, 0.36], Rd: [0.85, 0.35, 0.2], Ru: [-0.35, 0.9, 0],
  L: [0.12, 0.86, -0.36], Ld: [1, 0, 0], Lu: [0, 1, 0],
});

/** La misma pose, vista en un espejo: lo que hace la derecha lo hace la izquierda. */
function mirror(p: Pose): Pose {
  const v = (k: 'hip' | 'R' | 'Rd' | 'Ru' | 'L' | 'Ld' | 'Lu' | 'rf' | 'lf'): [number, number, number] => [at(p, k), at(p, k, 1), -at(p, k, 2)];
  const turn = (k: 'hipR' | 'chest' | 'head'): [number, number, number] => [at(p, k), -at(p, k, 1), -at(p, k, 2)];
  return P(p, { hip: v('hip'), hipR: turn('hipR'), chest: turn('chest'), head: turn('head'), R: v('L'), Rd: v('Ld'), Ru: v('Lu'), L: v('R'), Ld: v('Rd'), Lu: v('Ru'), rf: v('lf'), lf: v('rf'), rp: at(p, 'lp'), lp: at(p, 'rp') });
}
/** El escudo cubre el costado izquierdo; mira hacia `Ld`. */
const shield = (p: Pose, L: [number, number, number], Ld: [number, number, number]) => P(p, { L, Ld, Lu: [0, 1, 0] });

export const IDLE: Pose[] = [
  shield(stand, [0.27, 0.98, -0.34], [0.85, 0, -0.5]),
  P(stand, { R: [0.1, 0.98, 0.4], Rd: [0.3, 0.95, 0.06], Ru: [-0.95, 0.3, 0], two: 0 }),
  P(stand, { L: [0.2, 0.92, -0.36], Ld: [0.95, -0.25, 0.1], Lu: [0.2, 0.9, 0.35], R: [0.1, 0.84, 0.34] }),
  P(stand, { R: [0.18, 0.88, 0.36], Rd: [0.8, 0.5, 0.15], L: [0.18, 0.88, -0.36], Ld: [0.8, 0.5, -0.15], Lu: [-0.5, 0.8, 0] }),
  P(stand, { chest: [0.04, 0.1, 0], R: [0.34, 1.02, 0.24], Rd: [-0.62, 0.75, 0.24], Ru: [-0.75, -0.6, 0], two: 1 }), // al hombro
  P(stand, { R: [0.16, 1.0, 0.4], Rd: [0.22, 0.97, 0.05], Ru: [-0.97, 0.22, 0] }),
];
export const GUARD = P(stand, {
  hip: [-0.02, -0.15, 0], hipR: [0.08, -0.4, 0], chest: [0.12, -0.25, 0], head: [0.06, 0, 0], rf: [-0.24, 0.1, 0.17], lf: [0.2, 0.1, -0.13],
  L: [0.44, 1.06, -0.03], Ld: [1, 0, 0.08], Lu: [0, 1, 0], R: [-0.08, 1.02, 0.44], Rd: [0.85, 0.45, -0.1], Ru: [-0.45, 0.85, 0],
});

// --- Gladius ---
const slashR = P(stand, { // cargado a la derecha
  hip: [-0.05, -0.1, 0.03], hipR: [0.02, -0.45, 0], chest: [0.0, -0.75, -0.06], rf: [-0.24, 0.1, 0.2], lf: [0.2, 0.1, -0.13],
  R: [-0.2, 1.22, 0.5], Rd: [-0.55, 0.35, 0.75], Ru: [0.8, 0, 0.55], L: [0.3, 1.0, -0.26],
});
const midR = P(stand, {
  hip: [0.1, -0.13, 0], hipR: [0.14, 0.15, 0], chest: [0.12, 0.2, 0], rf: [0.1, 0.1, 0.19], lf: [0.16, 0.1, -0.16],
  R: [0.52, 1.1, 0.12], Rd: [1, 0.02, 0.05], Ru: [0, 0, -1], L: [0.02, 0.92, -0.42],
});
const endL = P(stand, { // salida a la izquierda, y arranque del revés
  hip: [0.12, -0.13, -0.02], hipR: [0.1, 0.5, 0], chest: [0.08, 0.75, 0.08], rf: [0.3, 0.1, 0.12], lf: [-0.12, 0.1, -0.2], lp: 0.5,
  R: [0.24, 1.06, -0.42], Rd: [-0.25, 0.15, -1], Ru: [-1, 0, 0.2], L: [-0.18, 0.95, -0.4],
});
const midL = P(midR, { hipR: [0.14, -0.1, 0], chest: [0.12, -0.15, 0], R: [0.53, 1.12, 0.05], Rd: [1, 0.08, -0.05], Ru: [0, 0, 1] });
const endR = P(slashR, { hip: [0.08, -0.12, 0.02], hipR: [0.1, -0.5, 0], chest: [0.05, -0.7, -0.05], rf: [-0.18, 0.1, 0.2], rp: 0.5, lf: [0.28, 0.1, -0.12], R: [0.02, 1.2, 0.62], Rd: [-0.35, 0.3, 0.9] });
const over = P(stand, { // por encima de la cabeza, en el aire
  hip: [-0.02, 0.2, 0], hipR: [-0.22, -0.15, 0], chest: [-0.24, -0.25, 0], head: [-0.05, 0, 0], rf: [-0.28, 0.28, 0.15], rp: 0.7, lf: [0.12, 0.36, -0.14], lp: 0.4,
  R: [-0.1, 1.66, 0.22], Rd: [-0.75, 0.65, 0], Ru: [-0.6, -0.75, 0], L: [0.32, 1.42, -0.24],
});
const slam = P(stand, {
  hip: [0.16, -0.24, 0], hipR: [0.42, 0.12, 0], chest: [0.42, 0.18, 0], head: [0.12, 0, 0], rf: [-0.22, 0.1, 0.18], rp: 0.5, lf: [0.36, 0.1, -0.16],
  R: [0.6, 0.7, 0.06], Rd: [0.88, -0.42, 0], Ru: [0.42, 0.88, 0], L: [-0.22, 0.95, -0.4],
});
const spin = P(stand, {
  hip: [0, -0.16, 0], hipR: [0.08, 0, 0], chest: [0.05, -0.35, 0], rf: [-0.1, 0.1, 0.24], lf: [0.12, 0.1, -0.24], rp: 0.4,
  R: [0.12, 1.08, 0.66], Rd: [0.15, 0.02, 1], Ru: [1, 0, -0.15], L: [-0.1, 1.05, -0.6],
});

// Con escudo: el brazo izquierdo lo aparta del golpe sin soltarlo.
const [sR, sMR, sEL, sML, sER, sO, sS] = ([
  [slashR, [0.34, 1.02, -0.26], [1, 0, -0.1]], [midR, [0.1, 0.98, -0.42], [0.4, 0, -1]], [endL, [-0.12, 0.98, -0.44], [0.1, 0, -1]],
  [midL, [0.04, 0.98, -0.44], [0.3, 0, -1]], [endR, [0.3, 1.02, -0.3], [1, 0, -0.3]], [over, [0.34, 1.2, -0.28], [0.9, 0.2, -0.4]], [slam, [-0.08, 0.92, -0.46], [0.2, 0, -1]],
] as const).map(([p, L, Ld]) => shield(p, [...L], [...Ld]));

// --- Doble espada: cada golpe con una mano y, para acabar, las dos en aspa ---
const off = (p: Pose) => P(p, { L: [0.04, 1.08, -0.5], Ld: [0.6, 0.75, -0.3], Lu: [-0.75, 0.6, 0] }); // la otra espera en alto
const [dR, dMR, dEL] = [off(slashR), off(midR), off(endL)], [dL, dML, dER] = [dR, dMR, dEL].map(mirror);
const crossUp = P(over, { chest: [-0.24, 0, 0], hipR: [-0.2, 0, 0], R: [-0.02, 1.6, 0.34], Rd: [-0.5, 0.75, 0.4], Ru: [-0.75, -0.6, 0], L: [-0.02, 1.6, -0.34], Ld: [-0.5, 0.75, -0.4], Lu: [-0.75, -0.6, 0] });
const crossHit = P(slam, { hipR: [0.3, 0, 0], chest: [0.34, 0, 0], R: [0.5, 0.86, -0.14], Rd: [0.75, -0.3, -0.6], Ru: [0.4, 0.9, 0], L: [0.54, 0.94, 0.14], Ld: [0.75, -0.3, 0.6], Lu: [0.4, 0.9, 0] });
const crossEnd = P(crossHit, { chest: [0.24, 0, 0], R: [0.2, 0.86, -0.42], Rd: [0.1, -0.2, -1], L: [0.24, 0.96, 0.42], Ld: [0.1, -0.2, 1] });
const whirl = P(spin, { chest: [0.08, 0, 0], L: [0.12, 1.08, -0.66], Ld: [0.15, 0.02, -1], Lu: [1, 0, 0.15] });

// --- Espadón: manos juntas en la empuñadura, y todo el cuerpo detrás ---
const big = (p: Pose, s: PoseSpec) => P(p, { two: 1, ...s });
const gR = big(slashR, { hip: [-0.08, -0.15, 0.03], chest: [-0.04, -0.95, -0.1], R: [-0.16, 1.12, 0.42], Rd: [-0.75, 0.35, 0.55] });
const gMR = big(midR, { hip: [0.12, -0.18, 0], chest: [0.16, 0.05, 0], R: [0.46, 1.0, 0.08], Rd: [1, -0.04, 0.05] });
const gEL = big(endL, { hip: [0.12, -0.18, 0], chest: [0.1, 0.85, 0.1], R: [0.3, 1.0, -0.26], Rd: [-0.35, 0.12, -1] });
const gML = big(midL, { hip: [0.12, -0.18, 0], R: [0.46, 1.02, 0.02], Rd: [1, 0.02, -0.05] });
const gER = big(endR, { chest: [0.05, -0.9, -0.08], R: [0.0, 1.1, 0.46], Rd: [-0.5, 0.3, 0.8] });
const gO = big(over, { hip: [-0.05, 0.05, 0], chest: [-0.28, -0.1, 0], R: [0.0, 1.62, 0.12], Rd: [-0.85, 0.5, 0] });
const gS = big(slam, { hipR: [0.45, 0.05, 0], R: [0.52, 0.72, 0.06], Rd: [0.92, -0.36, 0] });
const leap = big(gO, { hip: [0.02, 0.42, 0], rf: [-0.3, 0.5, 0.15], lf: [0.1, 0.6, -0.14] });

// --- Bastón ---
const cast = P(stand, {
  hip: [-0.05, -0.08, 0], hipR: [-0.04, -0.4, 0], chest: [-0.06, -0.45, 0], rf: [-0.22, 0.1, 0.16], lf: [0.18, 0.1, -0.12],
  R: [-0.08, 1.24, 0.42], Rd: [-0.25, 0.96, 0.1], Ru: [-0.96, -0.25, 0], L: [0.42, 1.14, -0.2], Ld: [0.6, 0.8, 0],
});
const casted = P(cast, { hip: [0.12, -0.14, 0], hipR: [0.14, 0.1, 0], chest: [0.12, 0.3, 0], R: [0.5, 1.12, 0.12], Rd: [0.86, 0.5, 0], Ru: [-0.5, 0.86, 0], L: [-0.1, 1.0, -0.46] });
const gather = P(cast, { hip: [0, 0.02, 0], chest: [-0.2, 0, 0], head: [-0.15, 0, 0], R: [0.2, 1.52, 0.18], Rd: [0.05, 1, 0], L: [0.24, 1.36, -0.28] });
const released = P(casted, { hip: [0.16, -0.22, 0], hipR: [0.3, 0, 0], R: [0.52, 1.0, 0.1], Rd: [0.96, 0.25, 0] });

// --- Lanza ---
const gripTwo = P(stand, { hipR: [0.05, -0.35, 0], chest: [0.05, -0.35, 0], two: 1 });
const pull = P(gripTwo, {
  hip: [-0.1, -0.13, 0], hipR: [-0.02, -0.55, 0], chest: [0, -0.5, 0], rf: [-0.3, 0.1, 0.16], lf: [0.18, 0.1, -0.12],
  R: [-0.32, 1.04, 0.28], Rd: [1, 0.02, -0.1], Ru: [0, 1, 0],
});
const thrust = P(gripTwo, {
  hip: [0.2, -0.17, 0], hipR: [0.26, -0.15, 0], chest: [0.16, 0.1, 0], rf: [-0.3, 0.1, 0.17], rp: 0.6, lf: [0.42, 0.1, -0.12],
  R: [0.42, 1.1, 0.1], Rd: [1, -0.03, 0], Ru: [0, 1, 0],
});
const sweepR = P(slashR, { hip: [-0.08, -0.16, 0], chest: [0, -0.95, -0.08], two: 1, R: [-0.22, 1.1, 0.42], Rd: [-0.2, 0.05, 1] });
const sweepM = P(midR, { two: 1, hip: [0.12, -0.2, 0], R: [0.36, 1.02, 0.14], Rd: [1, 0, 0.05] });
const sweepL = P(endL, { two: 0.6, hip: [0.1, -0.2, 0], R: [0.3, 1.02, -0.28], Rd: [-0.1, 0.05, -1] });
const charge = P(thrust, { hip: [0.15, -0.16, 0], hipR: [0.45, -0.25, 0], R: [0.2, 1.0, 0.2] });

// --- Arco ---
const aim = P(stand, {
  hip: [-0.03, -0.09, 0], hipR: [0, -0.55, 0], chest: [0, -0.55, 0], rf: [-0.22, 0.1, 0.14], lf: [0.2, 0.1, -0.1],
  L: [0.5, 1.18, -0.12], Ld: [1, 0.02, 0], Lu: [0, 1, 0.12], R: [0.34, 1.17, -0.05],
});
const drawn = P(aim, { hip: [-0.08, -0.1, 0], chest: [-0.03, -0.75, 0], R: [-0.1, 1.25, 0.17] });
const loose = P(aim, { hip: [-0.1, -0.09, 0], chest: [-0.06, -0.8, 0], L: [0.48, 1.22, -0.14], R: [-0.2, 1.24, 0.26] }); // la mano se abre junto a la oreja, sin salir hacia fuera

/** Extremo de la ventana de golpe: preparar, golpear, acompañar, aguantar y volver. */
function hit(w: number, i: number, wind: Pose, mid: Pose, end: Pose, follow = 0.07): Key[] {
  const m = WEAPONS[w].combo[i], h = m.hits[0];
  return [[0, wind], [h * 0.55, wind], [h, mid, 'in'], [h + follow, end, 'out'], [m.free, end], [m.dur, IDLE[w]]];
}
const shot = (h: number, free: number, dur: number): Key[] => [[0, aim], [h * 0.75, drawn, 'out'], [h, drawn], [h + 0.03, loose, 'out'], [free, loose], [dur, IDLE[2]]];
const [, spear, bow, twin, great, staff] = WEAPONS;

export const ATTACKS: { combo: Key[][]; special: Key[] }[] = [
  {
    combo: [hit(0, 0, sR, sMR, sEL), hit(0, 1, sEL, sML, sER), hit(0, 2, sO, sS, P(sS, { hip: [0.14, -0.28, 0] }), 0.05)],
    special: [[0, GUARD]],
  },
  {
    combo: [hit(1, 0, pull, thrust, thrust), hit(1, 1, P(pull, { R: [-0.3, 1.22, 0.3] }), P(thrust, { R: [0.44, 1.16, 0.1] }), P(thrust, { R: [0.44, 1.16, 0.1] })), hit(1, 2, sweepR, sweepM, sweepL, 0.12)],
    special: [[0, pull], [0.07, pull], [0.12, charge, 'in'], [0.44, charge], [spear.special.free, thrust], [spear.special.dur, IDLE[1]]],
  },
  {
    combo: bow.combo.map((m) => shot(m.hits[0], m.free, m.dur)),
    special: shot(bow.special.hits[0], bow.special.free, bow.special.dur),
  },
  {
    combo: [hit(3, 0, dR, dMR, dEL, 0.05), hit(3, 1, dL, dML, dER, 0.05), hit(3, 2, dR, dMR, dEL, 0.05), hit(3, 3, crossUp, crossHit, crossEnd, 0.08)],
    special: [[0, dR], [0.06, whirl], [0.5, whirl], [twin.special.free, dEL], [twin.special.dur, IDLE[3]]],
  },
  {
    combo: [hit(4, 0, gR, gMR, gEL, 0.1), hit(4, 1, gEL, gML, gER, 0.1), hit(4, 2, gO, gS, P(gS, { hip: [0.14, -0.28, 0] }), 0.05)],
    special: [[0, gO], [0.12, gO], [0.27, leap, 'out'], [0.42, gS, 'in'], [great.special.free, P(gS, { hip: [0.14, -0.3, 0] })], [great.special.dur, IDLE[4]]],
  },
  {
    combo: staff.combo.map((_, i) => hit(5, i, cast, casted, casted)),
    special: [[0, cast], [0.2, gather, 'out'], [0.34, gather], [0.42, released, 'in'], [staff.special.free, released], [staff.special.dur, IDLE[5]]],
  },
];

// --- Recolectar: preparar, golpear y rebotar, en bucle ---
const chopUp = P(stand, { // hacha: de lado, a la altura de la cintura
  hip: [-0.03, -0.1, 0], hipR: [0, -0.45, 0], chest: [0, -0.7, -0.05], rf: [-0.24, 0.1, 0.18], lf: [0.2, 0.1, -0.13], two: 0.9,
  R: [-0.08, 1.24, 0.42], Rd: [-0.3, 0.45, 0.85], Ru: [0.94, 0, 0.33], // el filo, hacia donde va el golpe
});
const chopHit = P(chopUp, { hip: [0.1, -0.14, 0], hipR: [0.12, 0.1, 0], chest: [0.14, 0.25, 0], R: [0.44, 1.0, 0.14], Rd: [0.95, -0.05, 0.25], Ru: [0.25, 0, -0.95] });
const mineUp = P(stand, { // pico: de arriba abajo
  hip: [-0.05, 0, 0], hipR: [-0.12, -0.15, 0], chest: [-0.2, -0.2, 0], rf: [-0.24, 0.1, 0.18], lf: [0.22, 0.1, -0.13], two: 0.9,
  R: [0.1, 1.55, 0.2], Rd: [-0.45, 0.85, 0.1], Ru: [0.85, 0.45, 0],
});
const mineHit = P(mineUp, { hip: [0.12, -0.2, 0], hipR: [0.35, 0, 0], chest: [0.3, 0.1, 0], head: [0.1, 0, 0], R: [0.48, 0.92, 0.1], Rd: [0.95, -0.25, 0], Ru: [-0.25, -0.95, 0] });
const pickUp = P(stand, { // a mano: agachado
  hip: [0.02, -0.34, 0], hipR: [0.5, 0, 0], chest: [0.35, 0.1, 0], head: [0.1, 0, 0], rf: [-0.24, 0.12, 0.17], rp: 0.6, lf: [0.24, 0.1, -0.15],
  R: [0.5, 0.42, 0.14], Rd: [0.8, -0.5, 0], L: [0.46, 0.4, -0.14],
});
const swing = (up: Pose, down: Pose): Key[] => [[0, down], [SWING * 0.3, up, 'out'], [SWING * 0.36, up], [SWING * SWING_HIT, down, 'in'], [SWING * 0.7, down], [SWING, down]];
export const GATHERING: Key[][] = [swing(chopUp, chopHit), swing(mineUp, mineHit), [[0, pickUp]]];

// --- Pescar: la caña atrás, el lanzamiento y la espera; `BITE` tira de la punta hacia el agua ---
const rodBack = P(stand, { hip: [-0.06, -0.08, 0], hipR: [-0.08, -0.3, 0], chest: [-0.12, -0.4, 0], rf: [-0.22, 0.1, 0.17], lf: [0.18, 0.1, -0.14], R: [0.05, 1.4, 0.36], Rd: [-0.55, 0.82, 0.1], Ru: [-0.8, -0.55, 0], two: 0.8 });
const rodCast = P(rodBack, { hip: [0.1, -0.12, 0], hipR: [0.1, 0, 0], chest: [0.16, 0.1, 0], R: [0.5, 1.12, 0.12], Rd: [0.97, 0.1, 0], Ru: [-0.1, 1, 0] });
const rodWait = P(rodCast, { hip: [0, -0.08, 0], hipR: [0, 0, 0], chest: [0.05, 0, 0], head: [0.1, 0, 0], R: [0.36, 0.98, 0.12], Rd: [0.86, 0.5, 0], Ru: [-0.5, 0.86, 0] });
export const FISHING: Key[] = [[0, rodBack], [0.22, rodBack], [0.36, rodCast, 'in'], [0.6, rodCast], [1.1, rodWait]];
export const BITE = P(rodWait, { hip: [-0.1, -0.16, 0], hipR: [-0.12, 0, 0], chest: [-0.12, 0, 0], R: [0.3, 1.04, 0.12], Rd: [0.97, 0.22, 0], Ru: [-0.22, 0.97, 0] });

export const TUCK = P(stand, {
  ball: 1, hip: [0, -0.2, 0], chest: [0.75, 0, 0], head: [0.7, 0, 0], rf: [0.26, 0.42, 0.13], lf: [0.2, 0.46, -0.13],
  R: [0.42, 0.72, 0.2], Rd: [0.7, -0.5, 0.4], Ru: [0, 1, 0], L: [0.42, 0.7, -0.2],
});
export const FLINCH = P(stand, { hip: [-0.12, -0.14, 0], hipR: [-0.22, 0.2, 0], chest: [-0.2, 0.2, 0.1], head: [-0.3, 0, 0.1], R: [0.1, 1.05, 0.55], L: [0.2, 1.1, -0.5], rf: [-0.28, 0.1, 0.18] });
export const FALLEN = P(stand, {
  ball: 1, hip: [-0.1, -0.5, 0], hipR: [-1.5, 0.15, 0], head: [-0.1, 0.3, 0], chest: [-0.05, 0, 0],
  R: [0.05, 1.05, 0.6], Rd: [0.1, 0.2, 1], L: [0.04, 1.2, -0.6], rf: [0.04, 0.12, 0.2], lf: [0.12, 0.16, -0.17],
});

// --- Mercader: espera con las manos juntas y, cada tanto, enseña el género ---
const wait = P(stand, { hip: [0, -0.02, 0], chest: [0.02, 0, 0], rf: [-0.02, 0.1, 0.12], lf: [0.02, 0.1, -0.12], R: [0.34, 0.86, 0.07], Rd: [0.2, 0.1, -1], L: [0.36, 0.88, -0.07], Ld: [0.2, 0.1, 1] });
const offer = P(wait, { hipR: [0.05, 0, 0], chest: [0.08, 0, 0], head: [0.05, 0, 0.12], R: [0.4, 1.0, 0.52], Rd: [0.6, 0.2, 0.7], L: [0.4, 1.0, -0.52], Ld: [0.6, 0.2, -0.7] });
const point = P(wait, { chest: [0.1, 0.25, 0], head: [0.12, -0.1, 0], R: [0.5, 0.92, 0.2], Rd: [0.9, -0.2, 0], L: [0.1, 0.9, -0.42], Ld: [1, 0, 0] });
export const SELLING: Key[] = [[0, wait], [2.6, wait], [3.1, offer], [4.3, offer], [4.9, wait], [7, wait], [7.4, point], [8.1, point], [8.6, wait], [9.4, wait]];

// --- Legionario muerto ---
const guard = P(stand, {
  hip: [0, -0.1, 0], hipR: [0.08, -0.3, 0], chest: [0.1, -0.12, 0], head: [0.08, 0, 0.06], rf: [-0.2, 0.1, 0.17], lf: [0.15, 0.1, -0.13],
  L: [0.36, 0.98, -0.16], Ld: [1, 0, 0.05], Lu: [0.05, 1, 0], R: [-0.02, 0.98, 0.42], Rd: [0.7, 0.6, 0.15], Ru: [-0.6, 0.7, 0],
});
const legWind = P(guard, { hip: [-0.08, -0.12, 0], hipR: [-0.05, -0.5, 0], chest: [-0.1, -0.8, -0.1], R: [-0.28, 1.42, 0.42], Rd: [-0.6, 0.65, 0.45], Ru: [0.75, 0.2, 0.55], L: [0.4, 1.0, -0.2] });
const legMid = P(midR, { L: [-0.05, 0.95, -0.44], Ld: [0.3, 0, -1], R: [0.52, 1.0, 0.1] });
const legEnd = P(endL, { hip: [0.16, -0.22, 0], hipR: [0.3, 0.45, 0], chest: [0.25, 0.7, 0], R: [0.26, 0.78, -0.4], L: [-0.15, 0.95, -0.42], Ld: [0.2, 0, -1] });

// --- Sátiro ---
const goat = P(stand, { hip: [0, -0.1, 0], chest: [0.16, 0, 0], head: [0.1, 0, 0], R: [0.06, 0.98, 0.4], Rd: [1, 0.15, 0], Ru: [0, 1, 0], L: [0.26, 1.0, -0.34] });
const goatWind = P(goat, { hip: [-0.12, -0.08, 0], hipR: [-0.12, -0.5, 0], chest: [-0.2, -0.7, 0], head: [0, 0, 0], rf: [-0.32, 0.1, 0.16], lf: [0.26, 0.16, -0.12], R: [-0.3, 1.45, 0.42], Rd: [1, 0.08, -0.05], L: [0.48, 1.35, -0.2] });
const goatThrow = P(goat, { hip: [0.16, -0.18, 0], hipR: [0.35, 0.3, 0], chest: [0.35, 0.5, 0], R: [0.55, 0.95, -0.05], Rd: [0.6, -0.8, 0], L: [-0.2, 1.0, -0.45], rf: [-0.3, 0.12, 0.15], rp: 0.7, lf: [0.35, 0.1, -0.13] });

// --- Minotauro: el hacha a dos manos; para embestir, la cabeza por delante ---
const bull = P(IDLE[4], { hip: [0, -0.1, 0], chest: [0.16, 0.06, 0], head: [0.05, 0, 0], rf: [-0.12, 0.1, 0.24], lf: [0.12, 0.1, -0.22], R: [0.3, 0.94, 0.26], Rd: [-0.35, 0.9, 0.26], Ru: [0.9, 0.35, 0] });
const bullPaw = P(stand, { hip: [-0.14, -0.24, 0], hipR: [0.5, 0, 0], chest: [0.4, 0, 0], head: [0.5, 0, 0], rf: [-0.4, 0.12, 0.2], rp: 0.4, lf: [0.26, 0.1, -0.18], R: [-0.12, 0.86, 0.5], Rd: [-0.75, 0.2, 0.5], L: [0.3, 0.72, -0.44], two: 0 });
export const BULL_RUN = P(bullPaw, { hip: [0.14, -0.2, 0], hipR: [0.62, 0, 0], chest: [0.35, 0, 0], head: [0.55, 0, 0], L: [-0.2, 0.9, -0.5] });
export const BULL_ROAR = P(stand, { hip: [0, -0.12, 0], chest: [-0.3, 0, 0], head: [-0.5, 0, 0], rf: [-0.2, 0.1, 0.26], lf: [0.16, 0.1, -0.26], R: [0.12, 1.42, 0.62], Rd: [0.1, 0.9, 0.4], L: [0.12, 1.4, -0.62] });
export const DAZED = P(stand, { hip: [-0.04, -0.3, 0], hipR: [0.35, 0, 0], chest: [0.4, 0, 0], head: [0.35, 0, 0.2], rf: [-0.28, 0.1, 0.24], lf: [0.2, 0.1, -0.22], R: [0.22, 0.62, 0.44], Rd: [0.5, -0.85, 0.1], L: [0.25, 1.2, -0.2] });
export const BULL = [
  { wind: gR, mid: gMR, end: gEL },
  { wind: bullPaw, mid: BULL_RUN, end: BULL_RUN },
  { wind: gO, mid: gS, end: P(gS, { hip: [0.14, -0.3, 0] }) },
].map((o) => ({ idle: bull, ...o }));

// --- Arpía: las manos son las puntas de las alas ---
const wings = (base: Pose, x: number, y: number, z: number, spec: PoseSpec = {}) => P(base, { R: [x, y, z], L: [x, y, -z], Rd: [0, 0, 1], Ld: [0, 0, -1], ...spec });
const hover = P(stand, { hip: [0, 0.1, 0], hipR: [0.42, 0, 0], chest: [-0.12, 0, 0], head: [-0.25, 0, 0], rf: [-0.3, 0.3, 0.1], rp: 1, lf: [-0.38, 0.36, -0.1], lp: 1 });
export const HARPY = {
  up: wings(hover, -0.08, 1.62, 0.5), down: wings(hover, 0.1, 0.86, 0.55),
  wind: wings(hover, -0.22, 1.66, 0.36, { hip: [-0.1, 0.24, 0], hipR: [-0.15, 0, 0], chest: [-0.15, 0, 0], head: [0.25, 0, 0], rf: [0.24, 0.42, 0.14], lf: [0.2, 0.46, -0.14] }),
  dive: wings(hover, -0.4, 1.32, 0.4, { hip: [0.1, 0, 0], hipR: [0.62, 0, 0], chest: [0.1, 0, 0], head: [-0.5, 0, 0], rf: [0.52, 0.5, 0.13], lf: [0.5, 0.54, -0.13] }),
  rest: wings(stand, 0.06, 0.92, 0.5, { hip: [0, -0.2, 0], hipR: [0.35, 0, 0], chest: [0.1, 0, 0], head: [-0.2, 0, 0], rf: [-0.1, 0.1, 0.17], lf: [0.1, 0.1, -0.17] }),
};

export const ENEMY = {
  legionario: { idle: guard, wind: legWind, mid: legMid, end: legEnd },
  satiro: { idle: goat, wind: goatWind, mid: goatThrow, end: goatThrow },
};
