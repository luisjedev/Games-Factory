// Los golpes del héroe: qué movimiento hace el cuerpo y por dónde pasa cada hoja.
// Ejes de donde se apunta: X al frente, Y arriba, Z a la derecha. El tiempo `u` va de 0 (arranca) a 1 (da) y a 2 (acaba).
import * as THREE from 'three';
import type { Hold, Holds, V3 } from './clips.ts';

type Path<T extends number[]> = T[];
/** La hoja gira en un plano, con el filo por delante. `edge`: hacia dónde va el filo al dar; `tip`: hacia dónde apunta entonces.
 * `turn`: [u, grados que le faltan (-) o que ya ha pasado (+)]. */
export type Cut = { edge: V3; tip?: V3; turn: Path<[number, number]>; at?: Path<[number, number, number, number]>; pin?: number };
export type Blow = {
  clip: string;
  /** Segundo del movimiento en que da. */
  hit: number;
  /** [u, segundo del movimiento], si no es ir hasta `hit` y de ahí al final. */
  when?: Path<[number, number]>;
  R: Cut | Hold;
  L?: Cut | Hold;
  two?: [number, number];
};

/** Curva que pasa por los puntos sin pasarse de ellos. */
export function curve(keys: readonly number[][], u: number, c = 1) {
  const n = keys.length;
  if (u <= keys[0][0]) return keys[0][c];
  if (u >= keys[n - 1][0]) return keys[n - 1][c];
  let i = 0;
  while (u > keys[i + 1][0]) i++;
  const slope = (k: number) => (k < 0 || k > n - 2 ? 0 : (keys[k + 1][c] - keys[k][c]) / (keys[k + 1][0] - keys[k][0]));
  const at = (k: number) => { const a = slope(k - 1), b = slope(k); return k === 0 || k === n - 1 || a * b <= 0 ? 0 : (2 * a * b) / (a + b); };
  const h = keys[i + 1][0] - keys[i][0], t = (u - keys[i][0]) / h, t2 = t * t, t3 = t2 * t;
  return keys[i][c] * (2 * t3 - 3 * t2 + 1) + at(i) * h * (t3 - 2 * t2 + t) + keys[i + 1][c] * (3 * t2 - 2 * t3) + at(i + 1) * h * (t3 - t2);
}

const x = new THREE.Vector3(), y = new THREE.Vector3(), axis = new THREE.Vector3();
export function cutHold(o: Cut | Hold, u: number): Hold {
  if (!('turn' in o)) return o;
  x.fromArray(o.tip ?? [1, 0, 0]).normalize();
  y.fromArray(o.edge).addScaledVector(x, -y.dot(x)).normalize();
  axis.crossVectors(x, y);
  const a = (curve(o.turn, u) * Math.PI) / 180;
  const at = o.at && ([1, 2, 3].map((c) => curve(o.at!, u, c)) as V3);
  return { dir: x.applyAxisAngle(axis, a).toArray(), up: y.applyAxisAngle(axis, a).toArray(), at, pin: o.pin, free: true };
}
export const blowHolds = (b: Blow, u: number): Holds => ({ R: cutHold(b.R, u), L: b.L && cutHold(b.L, u), two: b.two });
export const blowTime = (b: Blow, u: number, dur: number) => curve(b.when ?? [[0, 0], [1, b.hit], [2, dur]], u);

const SHIELD: Hold = { dir: [0.6, 0, -0.8] };
const OFF: Hold = { dir: [0.7, 0.25, -0.65], up: [0.2, -0.9, 0] }; // la otra hoja, en guardia
const POMO: [number, number] = [-0.2, -0.2];
/** Por dónde va la muñeca al barrer, a la altura del pecho: las capturas la suben a la cara. De derecha a izquierda, o al revés. */
const LEFT: Cut['at'] = [[0, -0.02, 1.16, 0.4], [0.5, -0.12, 1.2, 0.42], [1, 0.44, 1.14, 0.1], [1.25, 0.34, 1.16, -0.2], [1.5, 0.26, 1.18, -0.28], [2, 0.34, 1.06, 0.06]];
const RIGHT: Cut['at'] = [[0, 0.26, 1.18, -0.26], [0.5, 0.2, 1.2, -0.28], [1, 0.44, 1.14, 0.08], [1.25, 0.24, 1.16, 0.36], [1.5, 0.12, 1.14, 0.42], [2, 0.2, 1.06, 0.34]];
const slash = (edge: V3): Cut => ({ edge, turn: [[0, -105], [0.45, -125], [1, 0], [1.22, 85], [1.5, 100], [2, 60]], at: edge[2] < 0 ? LEFT : RIGHT, pin: 0.65 });
/** Lo mismo con la izquierda. */
const mirror = (o: Cut): Cut => ({ ...o, edge: [o.edge[0], o.edge[1], -o.edge[2]], at: o.at?.map(([u, a, b, c]) => [u, a, b, -c]) });
/** Tajo de arriba abajo. */
const chop = (edge: V3, far = 35): Cut => ({ edge, turn: [[0, -95], [0.5, -135], [1, -8], [1.15, far], [1.5, far + 4], [2, far * 0.6]] });
/** Remate con una mano: del hombro derecho a la cadera izquierda, con el codo doblado al armarlo. */
const CLEAVE: Cut = {
  edge: [0, -0.85, -0.8], turn: [[0, -85], [0.5, -125], [1, 0], [1.2, 70], [1.5, 84], [2, 55]], pin: 0.85,
  at: [[0, 0.02, 1.2, 0.4], [0.5, -0.04, 1.46, 0.36], [1, 0.46, 1.24, 0.1], [1.2, 0.36, 1.02, -0.12], [1.5, 0.28, 0.96, -0.2], [2, 0.28, 1, 0.08]],
};
const wide = (edge: V3): Cut => ({ edge, turn: [[0, -95], [0.5, -128], [1, 0], [1.25, 95], [1.5, 110], [2, 75]], at: edge[2] < 0 ? LEFT : RIGHT, pin: 0.8 });
const thrust = (reach: number): Cut => ({
  edge: [0, 1, 0], tip: [1, -0.02, 0], turn: [[0, 0], [2, 0]],
  at: [[0, 0.02, 1.14, 0.3], [0.5, -0.24, 1.2, 0.34], [1, reach, 1.32, 0.12], [1.2, reach + 0.03, 1.31, 0.11], [2, 0.12, 1.14, 0.27]],
});
const POKE: Blow = { clip: 'estocada', hit: 0.34, R: thrust(0.42), two: [0.3, 0.8] };
const CAST: Blow = { clip: 'conjuro', hit: 0.48, R: { edge: [0, -1, 0], tip: [0.78, 0.62, 0], turn: [[0, -30], [0.5, -58], [1, 0], [1.3, 8], [2, -25]] } };

export const BLOWS: { combo: Blow[]; special: Blow }[] = [
  { combo: [
    { clip: 'tajo', hit: 0.36, R: slash([0, -0.35, -1]), L: SHIELD },
    { clip: 'reves', hit: 0.34, R: slash([0, -0.15, 1]), L: SHIELD },
    { clip: 'hendir', hit: 0.6, R: CLEAVE, L: SHIELD },
  ], special: { clip: 'tajo', hit: 0.36, R: slash([0, -0.35, -1]), L: SHIELD } },
  { combo: [POKE, POKE, { clip: 'barrido', hit: 0.45, R: wide([0, -0.12, -1]), two: [-0.5, -0.22] }],
    special: { ...POKE, when: [[0, 0], [1, 0.36], [1.12, 0.22], [1.24, 0.4], [1.36, 0.24], [1.48, 0.44], [2, 0.8]],
      R: { edge: [0, 1, 0], turn: [[0, 0], [2, 0]], at: [[0, 0, 1.1, 0.3], [0.5, -0.2, 1.12, 0.32], [1, 0.44, 1.28, 0.12], [1.12, -0.16, 1.16, 0.28], [1.24, 0.44, 1.18, 0.12], [1.36, -0.16, 1.16, 0.28], [1.48, 0.48, 1.32, 0.12], [1.6, 0.49, 1.3, 0.12], [2, 0.12, 1.08, 0.27]] } } },
  { combo: [0, 1, 2].map(() => ({ clip: 'apunta', hit: 0.25, R: {} })), special: { clip: 'apunta', hit: 0.25, R: {} } }, // las manos, en poses.ts
  { combo: [
    { clip: 'doble_d', hit: 0.42, R: slash([0, -0.35, -1]), L: OFF },
    { clip: 'doble_i', hit: 0.36, R: { dir: [0.7, 0.25, 0.65], up: [0.2, -0.9, 0] }, L: mirror(slash([0, -0.35, -1])) },
    { clip: 'reves', hit: 0.34, R: slash([0, 0.2, 1]), L: OFF },
    { clip: 'pico', hit: 0.5, R: chop([0, -1, -0.75], 60), L: chop([0, -1, 0.75], 60) }, // en aspa
  ], special: { clip: 'molino', hit: 0.07, R: { dir: [0.25, 0, 1], up: [1, 0, 0] }, L: { dir: [-0.25, 0, -1], up: [-1, 0, 0] } } },
  { combo: [
    { clip: 'barrido', hit: 0.45, R: wide([0, -0.25, -1]), two: POMO },
    { clip: 'contra', hit: 0.34, R: wide([0, -0.15, 1]), two: POMO },
    { clip: 'pico', hit: 0.52, R: chop([0, -1, 0], 25), two: POMO },
  ], special: { clip: 'pico', hit: 0.54, R: chop([0, -1, 0], 30), two: POMO } },
  { combo: [CAST, CAST, CAST], special: { clip: 'conjuro_grande', hit: 0.68, R: { edge: [0, -1, 0], tip: [0.85, 0.52, 0], turn: [[0, -25], [0.6, -65], [1, 0], [1.4, 6], [2, -20]] } } },
];

/** Hacia dónde va el filo de cada hoja que corta: con eso se orienta la estela. */
export const edges = (b: Blow) => [b.R, b.L].flatMap((o) => (o && 'turn' in o ? [o.edge] : []));
export const blowOf = (p: { w: number; act: string; combo: number }) => (p.act === 'esp' ? BLOWS[p.w].special : BLOWS[p.w].combo[p.combo]);

/** Trabajar con hacha o pico: `u` recorre un golpe, de impacto a impacto. La herramienta se queda clavada, se levanta despacio y cae de golpe.
 * La última clave pasa de 1 a propósito: así llega al impacto a toda velocidad, sin frenar antes. */
type Work = { clip: string; when: Path<[number, number]>; R: Cut; two: [number, number] };
export const WORK: Work[] = [
  { clip: 'hacha', when: [[0, 0], [0.12, 0.03], [0.6, 0.7], [0.78, 0.86], [1, 1.27], [1.1, 1.29]], two: [-0.28, -0.12],
    R: { edge: [0, -0.75, -1], tip: [1, -0.16, 0], turn: [[0, 0], [0.12, -2], [0.6, -110], [0.78, -125], [1, 0], [1.15, 90]] } },
  { clip: 'pico', when: [[0, 0.52], [0.12, 0.54], [0.62, 0.08], [0.76, 0.12], [1, 0.52], [1.15, 0.65]], two: [-0.28, -0.12],
    R: { edge: [0, -1, 0], tip: [0.9, -0.42, 0], turn: [[0, 0], [0.12, 2], [0.62, -140], [0.78, -150], [1, 0], [1.15, 100]] } },
];
