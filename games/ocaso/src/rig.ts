// Esqueletos animados por objetivos: se dice dónde van manos, pies y arma, y codos y rodillas se resuelven solos.
// Ejes del modelo: X al frente, Y arriba, Z a la derecha.
import * as THREE from 'three';

type V3 = [number, number, number];
const Q = () => new THREE.Quaternion(), V = () => new THREE.Vector3();

export class Rig {
  readonly root: THREE.Object3D;
  /** Separación entre las dos manos en un arma larga; negativa, la izquierda va hacia el pomo. */
  reach = 0.42;
  private bones = new Map<string, { bone: THREE.Bone; parent: string | null; rest: THREE.Vector3; W: THREE.Quaternion; D: THREE.Quaternion; pos: THREE.Vector3 }>();
  private base = Q();
  private q = Q();
  private v = V();

  /** `root` es el modelo recién clonado, en reposo. */
  constructor(root: THREE.Object3D) {
    this.root = root;
    root.updateMatrixWorld(true);
    const inverse = root.matrixWorld.clone().invert(), m = new THREE.Matrix4(), s = V();
    root.traverse((o) => {
      if (!(o as THREE.Bone).isBone) return;
      const bone = o as THREE.Bone, rest = V(), W = Q();
      m.multiplyMatrices(inverse, bone.matrixWorld).decompose(rest, W, s);
      const parent = (bone.parent as THREE.Bone).isBone ? bone.parent!.name : null;
      if (!parent) m.multiplyMatrices(inverse, bone.parent!.matrixWorld).decompose(V(), this.base, s);
      this.bones.set(bone.name, { bone, parent, rest, W, D: Q(), pos: rest.clone() });
    });
  }
  get(name: string) { return this.bones.get(name)!; }
  has(name: string) { return this.bones.has(name); }

  /** Gira un hueso: `D` es su giro respecto al reposo, en ejes del modelo. Hay que ir de padres a hijos. */
  turn(name: string, D: THREE.Quaternion, at?: THREE.Vector3) {
    const b = this.get(name);
    b.D.copy(D);
    if (b.parent) {
      const p = this.get(b.parent);
      b.pos.copy(b.rest).sub(p.rest).applyQuaternion(p.D).add(p.pos);
      this.q.copy(p.D).multiply(p.W).invert();
    } else {
      b.pos.copy(at ?? b.rest);
      this.q.copy(this.base).invert();
      b.bone.position.copy(b.pos).applyQuaternion(this.q);
    }
    b.bone.quaternion.copy(this.q).multiply(D).multiply(b.W);
  }

  private dir = V();
  private bend = V();
  private axis = V();
  private from = V();
  private D = Q();
  /** Brazo o pata de dos huesos hasta `target`, doblando hacia `pole`. `lead` es el giro del que parte. */
  limb(upper: string, lower: string, end: string, target: THREE.Vector3, pole: THREE.Vector3, lead: THREE.Quaternion) {
    const U = this.get(upper), L = this.get(lower), E = this.get(end), P = this.get(U.parent!);
    const start = this.v.copy(U.rest).sub(P.rest).applyQuaternion(P.D).add(P.pos);
    const a = U.rest.distanceTo(L.rest), b = L.rest.distanceTo(E.rest);
    this.dir.copy(target).sub(start);
    const d = Math.max(Math.abs(a - b) + 0.01, Math.min(this.dir.length(), (a + b) * 0.998));
    this.dir.normalize();
    this.bend.copy(pole).addScaledVector(this.dir, -pole.dot(this.dir)).normalize();
    const cos = (a * a + d * d - b * b) / (2 * a * d), sin = Math.sqrt(Math.max(0, 1 - cos * cos));
    // Codo o rodilla respecto al arranque, y desde ahí hasta el final.
    const joint = this.axis.copy(this.dir).multiplyScalar(cos * a).addScaledVector(this.bend, sin * a);
    const rest = joint.clone().multiplyScalar(-1).addScaledVector(this.dir, d);
    this.aim(upper, U.rest, L.rest, joint, lead);
    this.aim(lower, L.rest, E.rest, rest, lead);
  }
  private aim(name: string, a: THREE.Vector3, b: THREE.Vector3, to: THREE.Vector3, lead: THREE.Quaternion) {
    this.from.copy(b).sub(a).applyQuaternion(lead).normalize();
    this.D.setFromUnitVectors(this.from, to.clone().normalize()).multiply(lead);
    this.turn(name, this.D);
  }
}

// --- Poses de las figuras a dos patas ---
// Giros como [inclinar hacia delante, girar a la izquierda, ladear a la derecha].

const FIELDS = {
  hip: 3, hipR: 3, chest: 3, head: 3,
  R: 3, Rd: 3, Ru: 3, // mano derecha: muñeca, hacia dónde apunta el arma y su canto
  L: 3, Ld: 3, Lu: 3,
  rf: 3, lf: 3, // tobillos
  rp: 1, lp: 1, // puntillas
  ball: 1, // 1: manos y pies giran con la cadera (rodar)
  two: 1, // 1: la izquierda agarra el arma de la derecha
} as const;
type Field = keyof typeof FIELDS;
const START = {} as Record<Field, number>;
let size = 0;
for (const k of Object.keys(FIELDS) as Field[]) { START[k] = size; size += FIELDS[k]; }
export type Pose = Float32Array;
export type PoseSpec = Partial<Record<Field, V3 | number>>;

export function pose(spec: PoseSpec, base?: Pose): Pose {
  const out = base ? base.slice() : new Float32Array(size);
  for (const [k, v] of Object.entries(spec)) out.set(typeof v === 'number' ? [v] : (v as V3), START[k as Field]);
  return out;
}
export const mixPose = (out: Pose, a: Pose, b: Pose, k: number) => {
  for (let i = 0; i < size; i++) out[i] = a[i] + (b[i] - a[i]) * k;
  return out;
};
export const at = (p: Pose, k: Field, i = 0) => p[START[k] + i];
export const add = (p: Pose, k: Field, x: number, y = 0, z = 0) => {
  p[START[k]] += x;
  if (FIELDS[k] === 3) { p[START[k] + 1] += y; p[START[k] + 2] += z; }
};
export const set = (p: Pose, k: Field, ...v: number[]) => p.set(v, START[k]);

/** Secuencia de poses en el tiempo. La curva de cada tramo es suave salvo que se pida 'in' (acelera) u 'out' (frena). */
export type Key = [time: number, pose: Pose, ease?: 'in' | 'out' | 'line'];
export function sample(out: Pose, keys: Key[], t: number): Pose {
  let i = 0;
  while (i < keys.length - 1 && t >= keys[i + 1][0]) i++;
  if (i === keys.length - 1) { out.set(keys[i][1]); return out; }
  const [t0, a] = keys[i], [t1, b, ease] = keys[i + 1];
  const k = Math.max(0, (t - t0) / (t1 - t0));
  return mixPose(out, a, b, ease === 'in' ? k * k : ease === 'out' ? 1 - (1 - k) * (1 - k) : ease === 'line' ? k : k * k * (3 - 2 * k));
}

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const qa = Q(), qb = Q(), I = Q();
function euler(out: THREE.Quaternion, lean: number, twist: number, side: number) {
  return out.setFromAxisAngle(Y, twist).multiply(qa.setFromAxisAngle(Z, -lean)).multiply(qb.setFromAxisAngle(X, side));
}
const hipQ = Q(), chestQ = Q(), headQ = Q(), ballQ = Q(), handQ = Q(), footQ = Q(), hip = V(), target = V(), pole = V(), x = V(), y = V(), z = V(), basis = new THREE.Matrix4();

/** De la muñeca al centro del puño. */
const PALM = 0.065, palm = V();
export type Grip = { pos: THREE.Vector3; quat: THREE.Quaternion };
export const grip = (): Grip => ({ pos: V(), quat: Q() });
/** Coloca todo el esqueleto y deja en `right` y `left` dónde va lo que sujeta cada mano. */
export function applyPose(rig: Rig, p: Pose, right: Grip, left: Grip) {
  const v = (k: Field, out: THREE.Vector3) => out.fromArray(p, START[k]);
  const hips = rig.get('hips');
  v('hip', hip).add(hips.rest);
  euler(hipQ, at(p, 'hipR', 0), at(p, 'hipR', 1), at(p, 'hipR', 2));
  rig.turn('hips', hipQ, hip);
  chestQ.copy(hipQ).multiply(euler(handQ, at(p, 'chest', 0), at(p, 'chest', 1), at(p, 'chest', 2)));
  rig.turn('chest', chestQ);
  // La cabeza va en ejes del cuerpo entero: sigue mirando al objetivo aunque el torso gire.
  const ball = at(p, 'ball');
  ballQ.copy(I).slerp(hipQ, ball);
  headQ.copy(ballQ).multiply(euler(handQ, at(p, 'head', 0), at(p, 'head', 1), at(p, 'head', 2)));
  rig.turn('head', headQ);

  const place = (out: THREE.Vector3, k: Field) => {
    v(k, out);
    // Los objetivos acompañan al desplazamiento de la cadera; al rodar, también a su giro.
    if (ball > 0) out.sub(hips.rest).applyQuaternion(ballQ).add(hips.rest);
    return out;
  };
  for (const [side, s, hand, g] of [['R', 1, 'R', right], ['L', -1, 'L', left]] as const) {
    const shoulder = rig.get(`armU${side}`).rest;
    place(target, hand).add(hip).sub(hips.rest);
    target.y += shoulder.y - 1.17; // las poses se escribieron para el héroe: cada cuerpo, desde sus hombros
    target.z += shoulder.z - s * 0.25;
    if (side === 'L' && at(p, 'two') > 0) {
      // Agarra el asta por donde le llega el brazo: si no alcanza, acerca la mano a la derecha. Y con la palma, no con la muñeca.
      const chest = rig.get('chest'), from = palm.copy(shoulder).sub(chest.rest).applyQuaternion(chestQ).add(chest.pos);
      const arm = shoulder.distanceTo(rig.get('armLL').rest) + rig.get('armLL').rest.distanceTo(rig.get('handL').rest) + PALM * 0.7;
      z.copy(X).applyQuaternion(right.quat);
      let r = rig.reach;
      y.copy(right.pos).addScaledVector(z, r);
      while (Math.abs(r) > 0.16 && y.distanceTo(from) > arm) y.copy(right.pos).addScaledVector(z, (r *= 0.88));
      from.subVectors(y, from).normalize();
      from.addScaledVector(z, -from.dot(z)).setLength(PALM);
      target.lerp(y.sub(from), at(p, 'two'));
    }
    pole.set(-0.5, -0.8, s * 0.55).applyQuaternion(chestQ);
    rig.limb(`armU${side}`, `armL${side}`, `hand${side}`, target, pole, chestQ);
    // El puño se cierra sobre X; el antebrazo entra por el lado.
    const fore = rig.get(`armL${side}`);
    if (side === 'L' && at(p, 'two') > 0.5) x.copy(X).applyQuaternion(right.quat);
    else v(`${hand}d` as Field, x).applyQuaternion(ballQ).normalize();
    z.set(0, 0, 1).applyQuaternion(fore.D).multiplyScalar(1).addScaledVector(Y, -0.12 * s);
    z.addScaledVector(x, -z.dot(x)).normalize();
    y.crossVectors(z, x);
    handQ.setFromRotationMatrix(basis.makeBasis(x, y, z));
    rig.turn(`hand${side}`, handQ);
    g.pos.copy(rig.get(`hand${side}`).pos).addScaledVector(z, s * PALM);
    v(`${hand}u` as Field, y).applyQuaternion(ballQ);
    y.addScaledVector(x, -y.dot(x)).normalize();
    z.crossVectors(x, y);
    g.quat.setFromRotationMatrix(basis.makeBasis(x, y, z));
  }
  for (const [side, k, tip] of [['R', 'rf', 'rp'], ['L', 'lf', 'lp']] as const) {
    const ankle = rig.get(`foot${side}`).rest;
    place(target, k);
    target.add(z.set(ankle.x, ankle.y - 0.09, ankle.z - (side === 'R' ? 0.115 : -0.115)));
    if (ball > 0) target.add(z.copy(hip).sub(hips.rest).multiplyScalar(ball));
    pole.set(1, 0.05, side === 'R' ? 0.16 : -0.16).applyQuaternion(ballQ);
    rig.limb(`legU${side}`, `legL${side}`, `foot${side}`, target, pole, ball > 0.5 ? hipQ : I);
    rig.turn(`foot${side}`, footQ.copy(ballQ).multiply(qa.setFromAxisAngle(Z, -at(p, tip))));
  }
}
