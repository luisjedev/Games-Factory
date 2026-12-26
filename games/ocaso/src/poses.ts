// Todas las poses y secuencias de las figuras a dos patas, enemigos y mercader. El héroe se mueve con clips.ts; aquí solo están sus manos al tirar con arco.
import { WEAPONS } from './sim.ts';
import { pose, type Key, type Pose, type PoseSpec } from './rig.ts';

const P = (base: Pose, spec: PoseSpec) => pose(spec, base);

/** De pie, con las rodillas sueltas. */
const stand = pose({
  hip: [0, -0.045, 0], chest: [0.04, 0, 0], rf: [-0.07, 0.1, 0.15], lf: [0.07, 0.1, -0.14],
  R: [0.16, 0.86, 0.36], Rd: [0.85, 0.35, 0.2], Ru: [-0.35, 0.9, 0],
  L: [0.12, 0.86, -0.36], Ld: [1, 0, 0], Lu: [0, 1, 0],
});

/** El escudo cubre el costado izquierdo; mira hacia `Ld`. */
const shield = (p: Pose, L: [number, number, number], Ld: [number, number, number]) => P(p, { L, Ld, Lu: [0, 1, 0] });

export const IDLE = shield(stand, [0.27, 0.98, -0.34], [0.85, 0, -0.5]);
const bowed = P(stand, { L: [0.2, 0.92, -0.36], Ld: [0.95, -0.25, 0.1], Lu: [0.2, 0.9, 0.35], R: [0.1, 0.84, 0.34] });

// --- Golpes de espada ---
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
const over = P(stand, { // por encima de la cabeza, en el aire
  hip: [-0.02, 0.2, 0], hipR: [-0.22, -0.15, 0], chest: [-0.24, -0.25, 0], head: [-0.05, 0, 0], rf: [-0.28, 0.28, 0.15], rp: 0.7, lf: [0.12, 0.36, -0.14], lp: 0.4,
  R: [-0.1, 1.66, 0.22], Rd: [-0.75, 0.65, 0], Ru: [-0.6, -0.75, 0], L: [0.32, 1.42, -0.24],
});
const slam = P(stand, {
  hip: [0.16, -0.24, 0], hipR: [0.42, 0.12, 0], chest: [0.42, 0.18, 0], head: [0.12, 0, 0], rf: [-0.22, 0.1, 0.18], rp: 0.5, lf: [0.36, 0.1, -0.16],
  R: [0.6, 0.7, 0.06], Rd: [0.88, -0.42, 0], Ru: [0.42, 0.88, 0], L: [-0.22, 0.95, -0.4],
});

// --- Arma grande: manos juntas en la empuñadura, y todo el cuerpo detrás ---
const big = (p: Pose, s: PoseSpec) => P(p, { two: 1, ...s });
const gR = big(slashR, { hip: [-0.08, -0.15, 0.03], chest: [-0.04, -0.95, -0.1], R: [-0.16, 1.12, 0.42], Rd: [-0.75, 0.35, 0.55] });
const gMR = big(midR, { hip: [0.12, -0.18, 0], chest: [0.16, 0.05, 0], R: [0.46, 1.0, 0.08], Rd: [1, -0.04, 0.05] });
const gEL = big(endL, { hip: [0.12, -0.18, 0], chest: [0.1, 0.85, 0.1], R: [0.3, 1.0, -0.26], Rd: [-0.35, 0.12, -1] });
const gO = big(over, { hip: [-0.05, 0.05, 0], chest: [-0.28, -0.1, 0], R: [0.0, 1.62, 0.12], Rd: [-0.85, 0.5, 0] });
const gS = big(slam, { hipR: [0.45, 0.05, 0], R: [0.52, 0.72, 0.06], Rd: [0.92, -0.36, 0] });

// --- Arco ---
const aim = P(stand, {
  hip: [-0.03, -0.09, 0], hipR: [0, -0.55, 0], chest: [0, -0.55, 0], rf: [-0.22, 0.1, 0.14], lf: [0.2, 0.1, -0.1],
  L: [0.56, 1.35, 0], Ld: [1, 0.01, 0], Lu: [0, 1, 0.14], R: [0.36, 1.35, 0.02],
});
const drawn = P(aim, { hip: [-0.08, -0.1, 0], chest: [-0.03, -0.75, 0], R: [-0.03, 1.38, 0.05] }); // la mano junto a la mandíbula y en línea con el arco: la flecha sale recta
const loose = P(aim, { hip: [-0.1, -0.09, 0], chest: [-0.06, -0.8, 0], L: [0.55, 1.36, -0.02], R: [-0.16, 1.38, 0.2] }); // la mano se abre junto a la oreja, sin salir hacia fuera

const shot = (h: number, free: number, dur: number): Key[] => [[0, aim], [h * 0.75, drawn, 'out'], [h, drawn], [h + 0.03, loose, 'out'], [free, loose], [dur, bowed]];
const bow = WEAPONS[2];

export const BOW: { combo: Key[][]; special: Key[] } = {
  combo: bow.combo.map((m) => shot(m.hits[0], m.free, m.dur)),
  special: shot(bow.special.hits[0], bow.special.free, bow.special.dur),
};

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
const shoulder = P(stand, { chest: [0.04, 0.1, 0], R: [0.34, 1.02, 0.24], Rd: [-0.62, 0.75, 0.24], Ru: [-0.75, -0.6, 0], two: 1 }); // el hacha al hombro
const bull = P(shoulder, { hip: [0, -0.1, 0], chest: [0.16, 0.06, 0], head: [0.05, 0, 0], rf: [-0.12, 0.1, 0.24], lf: [0.12, 0.1, -0.22], R: [0.3, 0.94, 0.26], Rd: [-0.35, 0.9, 0.26], Ru: [0.9, 0.35, 0] });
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
