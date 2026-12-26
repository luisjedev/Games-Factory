// Movimientos humanos del héroe (de Tripo, horneados por models/movimientos.mjs) y cómo agarra cada arma.
// Un cuerpo es el giro de cada hueso respecto al reposo, en ejes del modelo, más el sitio de la cadera.
import * as THREE from 'three';
import url from './assets/movimientos.bin?url';
import type { Grip, Rig } from './rig.ts';

type Clip = { at: number; n: number; dur: number; /** Metros que avanza un ciclo de pasos. */ step?: number };
export type V3 = [number, number, number];
export type Body = Float32Array;
let bones: string[] = [], clips: Record<string, Clip> = {}, data = new Int16Array(), wide = 0;

export async function loadClips() {
  const file = await (await fetch(url)).arrayBuffer(), n = new DataView(file).getUint32(0, true);
  ({ bones, clips } = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, n))));
  data = new Int16Array(file, 4 + n);
  wide = bones.length * 4 + 3;
}
export const body = (): Body => new Float32Array(wide);
export const clipOf = (name: string) => clips[name];

/** Mezcla dos cuerpos hueso a hueso. `only`: qué parte de la mezcla le toca a cada hueso. */
export function mixBody(out: Body, a: Body, b: Body, k: number, only?: (bone: string) => number) {
  for (let i = 0; i < bones.length; i++) {
    const j = i * 4, f = k * (only ? only(bones[i]) : 1), s = a[j] * b[j] + a[j + 1] * b[j + 1] + a[j + 2] * b[j + 2] + a[j + 3] * b[j + 3] < 0 ? -f : f;
    let l = 0;
    for (let c = 0; c < 4; c++) { out[j + c] = a[j + c] * (1 - f) + b[j + c] * s; l += out[j + c] ** 2; }
    l = Math.sqrt(l) || 1;
    for (let c = 0; c < 4; c++) out[j + c] /= l;
  }
  const f = k * (only ? only('hips') : 1);
  for (let j = wide - 3; j < wide; j++) out[j] = a[j] + (b[j] - a[j]) * f;
  return out;
}
const f0 = [0, 0].map(() => [] as number[]);
/** El cuerpo en el segundo `t` de un movimiento; `loop`: da la vuelta en vez de quedarse al final. */
export function sampleClip(out: Body, name: string, t: number, loop = false) {
  const c = clips[name], u = loop ? ((t % c.dur) + c.dur) % c.dur : Math.max(0, Math.min(c.dur, t));
  const x = (u / c.dur) * (c.n - 1), i = Math.min(c.n - 2, Math.floor(x));
  f0.forEach((row, k) => { const from = (c.at + i + k) * wide; for (let j = 0; j < wide; j++) row[j] = data[from + j] / (j < wide - 3 ? 32767 : 10000); });
  return mixBody(out, f0[0] as unknown as Body, f0[1] as unknown as Body, x - i);
}

const Q = () => new THREE.Quaternion(), V = () => new THREE.Vector3();
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1), NECK = 1.35, aim = Q(), sway = Q();
const q = Q(), q2 = Q(), v = V(), pole = V(), target = V(), x = V(), y = V(), z = V(), basis = new THREE.Matrix4();

const legs = (b: string) => /^(hips|leg|foot|toe)/.test(b);
/** Piernas de uno, tronco del otro. */
export const lower = (b: string) => (legs(b) ? 1 : b === 'spine' ? 0.3 : 0);
/** Gira la cadera hacia donde se anda; el tronco acompaña cada vez menos y la cabeza sigue al frente. */
export function twist(b: Body, angle: number) {
  if (Math.abs(angle) < 0.01) return;
  bones.forEach((name, i) => {
    const k = legs(name) ? 1 : name === 'spine' ? 0.6 : name === 'neck' ? 0.12 : name === 'head' ? 0 : 0.3;
    q.fromArray(b, i * 4).premultiply(q2.setFromAxisAngle(Y, angle * k)).toArray(b, i * 4);
  });
  v.fromArray(b, wide - 3).applyAxisAngle(Y, angle).toArray(b, wide - 3);
}

const at = (name: string) => bones.indexOf(name) * 4;
const yawOf = (d: THREE.Quaternion) => { v.copy(X).applyQuaternion(d); return Math.atan2(-v.z, v.x); };
/** El cuerpo mira a donde apunta: quita el ladeo del tronco y lleva la cabeza al frente, hasta donde da el cuello. `k`: cuánto. */
export function face(b: Body, k: number) {
  if (k < 0.01) return;
  for (const name of ['hips', 'spine', 'chest']) {
    v.copy(Y).applyQuaternion(q.fromArray(b, at(name)));
    target.copy(v).setZ(v.z * (1 - 0.65 * k)).normalize();
    q.premultiply(q2.setFromUnitVectors(v, target)).toArray(b, at(name));
  }
  const chest = yawOf(q.fromArray(b, at('chest'))), head = q.fromArray(b, at('head')), from = yawOf(head), pitch = Math.asin(Math.max(-1, Math.min(1, v.y)));
  const yaw = Math.max(chest - NECK, Math.min(chest + NECK, from * (1 - k)));
  aim.setFromAxisAngle(Y, yaw).multiply(q2.setFromAxisAngle(Z, pitch * (1 - 0.7 * k)));
  head.slerp(aim, k).toArray(b, at('head'));
  // El cuello, a medio camino entre el pecho y la cabeza.
  q2.fromArray(b, at('chest')).slerp(head, 0.5);
  q.fromArray(b, at('neck')).slerp(q2, k).toArray(b, at('neck'));
}

/** Cómo va lo que sujeta una mano.
 * `tilt`: sale de la mano tal cual, tumbado hacia el antebrazo esos radianes. `arms`: sigue a los antebrazos, para lo que va a dos manos.
 * `dir` y `up`: hacia dónde apunta y su filo; acompañan el vaivén del pecho, pero no su inclinación. `at`: dónde va la muñeca, pegada al pecho.
 * `free`: los tres van en ejes de donde se apunta. `pin`: cuánto manda `at` sobre el brazo del movimiento. */
export type Hold = { tilt?: number; arms?: number; dir?: V3; up?: V3; at?: V3; free?: boolean; pin?: number };
/** `two`: por dónde agarra la izquierda el asta de la derecha, de aquí a allí. */
export type Holds = { R: Hold; L?: Hold; two?: [number, number]; /** Todo sigue al pecho también al volcarse: rodar, caer. */ tumble?: boolean };

const PALM = 0.065; // de la muñeca al centro del puño
const armTo = (rig: Rig, side: 'R' | 'L', to: THREE.Vector3) => {
  const a = rig.get(`armU${side}`).pos, b = rig.get(`armL${side}`), h = rig.get(`hand${side}`).pos;
  pole.copy(b.pos).addScaledVector(a, -0.5).addScaledVector(h, -0.5); // el codo, hacia donde ya lo llevaba
  pole.addScaledVector(v.set(-0.5, -0.8, side === 'R' ? 0.55 : -0.55), 0.08);
  rig.limb(`armU${side}`, `armL${side}`, `hand${side}`, to, pole, q.copy(rig.get('chest').D));
};
/** Dónde quedaron en el fotograma anterior las muñecas y hacia dónde iba cada arma, en ejes del pecho: así van con él, también al rodar. */
export type Was = Record<'R' | 'L', Grip>;
export const was = (): Was => ({ R: { pos: new THREE.Vector3(), quat: new THREE.Quaternion() }, L: { pos: new THREE.Vector3(), quat: new THREE.Quaternion() } });
export function remember(w: Was, rig: Rig, right: Grip, left: Grip) {
  const chest = rig.get('chest'), back = q2.copy(chest.D).invert();
  for (const side of ['R', 'L'] as const) {
    w[side].pos.copy(rig.get(`hand${side}`).pos).sub(chest.pos).applyQuaternion(back);
    w[side].quat.copy(back).multiply((side === 'R' ? right : left).quat);
  }
}
/** Pone el esqueleto y deja en `right` y `left` lo que sujeta cada mano. `two`: cuánto agarra la izquierda.
 * `k`: qué parte de lo que les falta avanzan mano y arma desde `old`; 1 salvo al cambiar de postura. Sin esto saltan aunque el cuerpo se funda. */
export function applyBody(rig: Rig, b: Body, h: Holds, right: Grip, left: Grip, two: number, old: Was, k: number) {
  bones.forEach((name, i) => rig.turn(name, q.fromArray(b, i * 4), i ? undefined : v.fromArray(b, wide - 3)));
  const chest = rig.get('chest'), hips = rig.get('hips');
  if (h.tumble) sway.copy(chest.D); else sway.setFromAxisAngle(Y, yawOf(chest.D) * 0.6);
  for (const side of ['R', 'L'] as const) {
    const o = h[side], s = side === 'R' ? 1 : -1, hand = rig.get(`hand${side}`), g = side === 'R' ? right : left;
    target.copy(hand.pos);
    if (o?.at) {
      target.fromArray(o.at);
      if (o.free) target.add(hips.pos).sub(hips.rest);
      else target.sub(chest.rest).applyQuaternion(chest.D).add(chest.pos);
      target.lerp(hand.pos, 1 - (o.pin ?? 1));
    }
    if (k < 1) target.lerp(v.copy(old[side].pos).applyQuaternion(chest.D).add(chest.pos), 1 - k);
    if (o?.at || k < 1) {
      q2.copy(hand.D);
      armTo(rig, side, target);
      rig.turn(`hand${side}`, q2); // hasta girarla, `hand.pos` sigue donde estaba
    }
    if (!o) continue;
    const blend = () => { // x, y: hacia dónde apunta y su filo, ya fundidos
      y.addScaledVector(x, -y.dot(x)).normalize();
      g.quat.setFromRotationMatrix(basis.makeBasis(x, y, z.crossVectors(x, y)));
      if (k < 1) g.quat.slerp(q.copy(chest.D).multiply(old[side].quat), 1 - k);
    };
    if (o.tilt !== undefined) {
      const c = Math.cos(o.tilt), n = Math.sin(o.tilt) * s;
      x.set(c, 0, n).applyQuaternion(hand.D);
      y.set(-Math.abs(n), 0, c * s).applyQuaternion(hand.D);
      blend();
      z.set(0, 0, 1).applyQuaternion(hand.D);
    } else {
      const fore = rig.get(`armL${side}`);
      if (o.arms !== undefined) {
        // Los dos antebrazos marcan por dónde sale; `arms` lo levanta hacia arriba.
        x.copy(rig.get('handR').pos).sub(rig.get('armLR').pos).add(rig.get('handL').pos).sub(rig.get('armLL').pos).normalize();
        y.crossVectors(v.set(0, 0, 1).applyQuaternion(chest.D), x).normalize();
        x.addScaledVector(y, o.arms).normalize();
      } else {
        x.fromArray(o.dir!);
        y.fromArray(o.up ?? [0, 1, 0]);
        if (!o.free) { x.applyQuaternion(sway); y.applyQuaternion(sway); }
        x.normalize();
      }
      // El puño se cierra sobre el asta; el antebrazo entra por el lado.
      blend();
      x.copy(X).applyQuaternion(g.quat);
      z.set(0, 0, 1).applyQuaternion(fore.D).addScaledVector(Y, -0.3 * s);
      z.addScaledVector(x, -z.dot(x)).normalize();
      y.crossVectors(z, x);
      rig.turn(`hand${side}`, q.setFromRotationMatrix(basis.makeBasis(x, y, z)));
    }
    g.pos.copy(hand.pos).addScaledVector(z, s * PALM);
  }
  if (two < 0.02 || !h.two) return;
  // La izquierda agarra el asta por donde le pilla más cerca y, si no llega, junto a la derecha.
  const hand = rig.get('handL'), from = rig.get('armUL').pos, reach = 0.98 * (rig.get('armUL').rest.distanceTo(rig.get('armLL').rest) + rig.get('armLL').rest.distanceTo(hand.rest));
  x.copy(X).applyQuaternion(right.quat);
  let r = Math.max(h.two[0], Math.min(h.two[1], target.copy(hand.pos).sub(right.pos).dot(x)));
  target.copy(right.pos).addScaledVector(x, r);
  while (Math.abs(r) > 0.16 && target.distanceTo(from) > reach) target.copy(right.pos).addScaledVector(x, (r *= 0.88));
  // Si aun así queda lejos, la derecha se acerca lo que falte.
  const far = target.distanceTo(from) - reach;
  if (far > 0) {
    const R = rig.get('handR');
    const pull = z.subVectors(from, target).setLength(far * two).clone();
    target.add(pull);
    q2.copy(R.D);
    armTo(rig, 'R', pull.add(R.pos));
    rig.turn('handR', q2);
    right.pos.copy(R.pos).add(z.set(0, 0, PALM).applyQuaternion(R.D));
  }
  z.subVectors(target, from).normalize();
  z.addScaledVector(x, -z.dot(x)).setLength(PALM);
  armTo(rig, 'L', target.sub(z).lerp(hand.pos, 1 - two));
  z.set(0, 0, 1).applyQuaternion(rig.get('armLL').D).addScaledVector(Y, 0.3);
  z.addScaledVector(x, -z.dot(x)).normalize();
  y.crossVectors(z, x);
  rig.turn('handL', q.setFromRotationMatrix(basis.makeBasis(x, y, z)).slerp(q2.copy(hand.D), 1 - two));
}
