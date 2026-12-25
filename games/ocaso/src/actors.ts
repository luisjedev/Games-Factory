// Personajes hechos con piezas simples y animados por código a partir del estado de la partida.
import * as THREE from 'three';
import { build, type Part } from './scene.ts';
import { KINDS, ROLL, angleDiff, moveOf, type Enemy, type Kind, type Player } from './sim.ts';

export const COLORS = ['#c8402f', '#2f7fc8', '#d9a52b', '#4fa35a'];
const SKIN = '#d8a27c', BRONZE = '#c08a3e', IRON = '#aab2bd', LEATHER = '#6b4630', BONE = '#cfcdb4';
const box = new THREE.BoxGeometry(1, 1, 1);
const ball = new THREE.IcosahedronGeometry(1, 2);
const tube = new THREE.CylinderGeometry(1, 1, 1, 9);
type V = [number, number, number];
const b = (c: string, p: V, s: V, r?: V): Part => ({ g: box, c, p, s, r });
const o = (c: string, p: V, s: V, r?: V): Part => ({ g: ball, c, p, s, r });
const t = (c: string, p: V, s: V, r?: V): Part => ({ g: tube, c, p, s, r });

const legs = (c: string, boot: string) => build([t(c, [0, -0.2, 0], [0.12, 0.42, 0.12]), b(boot, [0, -0.44, 0.05], [0.22, 0.16, 0.34])]);
const arm = (c: string, cuff: string): Part[] => [t(c, [0, -0.02, 0.16], [0.095, 0.4, 0.095], [Math.PI / 2, 0, 0]), o(cuff, [0, -0.02, 0.4], [0.13, 0.13, 0.13])];

const weaponParts: Part[][] = [
  [t(LEATHER, [0, 0, 0.5], [0.04, 0.2, 0.04], [Math.PI / 2, 0, 0]), b(BRONZE, [0, 0, 0.62], [0.3, 0.09, 0.07]), b(IRON, [0, 0, 1.05], [0.17, 0.05, 0.85]), { g: new THREE.ConeGeometry(0.1, 0.26, 4), c: IRON, p: [0, 0, 1.58], r: [Math.PI / 2, Math.PI / 4, 0], s: [1.15, 1, 0.4] }],
  [t(LEATHER, [0, 0, 0.75], [0.045, 2.5, 0.045], [Math.PI / 2, 0, 0]), { g: new THREE.ConeGeometry(0.14, 0.55, 4), c: IRON, p: [0, 0, 2.25], r: [Math.PI / 2, Math.PI / 4, 0], s: [1, 1, 0.5] }, o(BRONZE, [0, 0, 1.98], [0.09, 0.09, 0.09])],
  [{ g: new THREE.TorusGeometry(0.62, 0.045, 6, 14, 2.3), c: LEATHER, p: [0, 0, -0.1], r: [Math.PI / 2, 0, Math.PI / 2 - 1.15] }, b('#e9e0c8', [0, 0, 0.16], [1.12, 0.015, 0.015])],
];

const geo = {
  legs: legs('#7d5a44', LEATHER),
  boneLegs: legs(BONE, '#5a4a3b'),
  goatLegs: legs('#5b3d2b', '#2c211b'),
  weapons: weaponParts.map((w, i) => build([...arm(SKIN, LEATHER), ...(i === 2 ? w.map((p) => ({ ...p, p: [p.p![0], p.p![1], p.p![2] + 0.42] as V })) : w)])),
  bodies: COLORS.map((c) => build([
    { g: new THREE.CylinderGeometry(0.29, 0.44, 0.72, 10), c, p: [0, 0.82, 0] },
    t(LEATHER, [0, 0.74, 0], [0.36, 0.1, 0.36]),
    { g: new THREE.CylinderGeometry(0.34, 0.31, 0.36, 10), c: BRONZE, p: [0, 1.06, 0] },
    o(c, [0.34, 1.18, 0], [0.18, 0.15, 0.2]), o(c, [-0.34, 1.18, 0], [0.18, 0.15, 0.2]),
    o(SKIN, [0, 1.52, 0.02], [0.31, 0.32, 0.31]),
    { g: new THREE.SphereGeometry(0.35, 12, 7, 0, 6.3, 0, 1.45), c: IRON, p: [0, 1.56, -0.02] },
    b(c, [0, 1.96, -0.06], [0.09, 0.24, 0.62]),
    b('#2a1c18', [0.11, 1.52, 0.31], [0.06, 0.1, 0.04]), b('#2a1c18', [-0.11, 1.52, 0.31], [0.06, 0.1, 0.04]),
    b(c, [0, 0.86, -0.4], [0.62, 0.8, 0.05], [0.16, 0, 0]),
  ])),
  hand: build(arm(SKIN, LEATHER)),
  bone: build([
    { g: new THREE.CylinderGeometry(0.33, 0.47, 0.75, 9), c: '#4b3440', p: [0, 0.85, 0] },
    { g: new THREE.CylinderGeometry(0.42, 0.36, 0.42, 9), c: '#75706a', p: [0, 1.14, 0] },
    o('#75706a', [0.42, 1.3, 0], [0.22, 0.17, 0.24]), o('#75706a', [-0.42, 1.3, 0], [0.22, 0.17, 0.24]),
    o(BONE, [0, 1.65, 0.03], [0.29, 0.32, 0.3]),
    { g: new THREE.SphereGeometry(0.35, 10, 6, 0, 6.3, 0, 1.4), c: '#6d6257', p: [0, 1.7, -0.02] },
    b('#7a2f38', [0, 2.12, -0.04], [0.62, 0.26, 0.1]),
  ]),
  boneSword: build([...arm(BONE, '#5a4a3b'), b('#8d8577', [0, 0, 1.1], [0.18, 0.05, 1.2]), b('#6b4b2e', [0, 0, 0.55], [0.36, 0.1, 0.08])]),
  shield: build([...arm(BONE, '#5a4a3b'), b('#7b2e2c', [0, -0.12, 0.5], [0.85, 1.15, 0.1]), b('#a2813f', [0, -0.12, 0.56], [0.13, 1.1, 0.04]), o('#a2813f', [0, -0.12, 0.58], [0.17, 0.17, 0.12])]),
  satyr: build([
    { g: new THREE.CylinderGeometry(0.3, 0.34, 0.6, 9), c: '#b87f58', p: [0, 0.95, 0] },
    o('#5b3d2b', [0, 0.66, 0], [0.38, 0.26, 0.36]),
    o('#b87f58', [0, 1.5, 0.03], [0.28, 0.3, 0.28]), o('#5b3d2b', [0, 1.33, 0.19], [0.17, 0.22, 0.14]), o('#5b3d2b', [0, 1.66, -0.08], [0.3, 0.22, 0.28]),
    { g: new THREE.ConeGeometry(0.09, 0.48, 6), c: '#e0d2ad', p: [0.22, 1.9, -0.06], r: [-0.5, 0, -0.45] },
    { g: new THREE.ConeGeometry(0.09, 0.48, 6), c: '#e0d2ad', p: [-0.22, 1.9, -0.06], r: [-0.5, 0, 0.45] },
  ]),
  javelin: build([...arm('#b87f58', '#5b3d2b'), t('#8a6a44', [0, 0.05, 0.5], [0.04, 1.6, 0.04], [Math.PI / 2, 0, 0]), { g: new THREE.ConeGeometry(0.09, 0.32, 4), c: IRON, p: [0, 0.05, 1.42], r: [Math.PI / 2, 0, 0] }]),
  goatArm: build(arm('#b87f58', '#5b3d2b')),
  wolf: build([
    o('#4b4f5c', [0, 0.72, 0.28], [0.36, 0.4, 0.5]), o('#5b6070', [0, 0.68, -0.35], [0.28, 0.31, 0.5]),
    o('#383b47', [0, 0.98, 0.2], [0.22, 0.2, 0.5]),
    o('#5b6070', [0, 0.96, 0.8], [0.25, 0.24, 0.3]), b('#6c7182', [0, 0.88, 1.1], [0.2, 0.17, 0.36]), b('#1c1c22', [0, 0.94, 1.29], [0.1, 0.08, 0.05]),
    { g: new THREE.ConeGeometry(0.1, 0.28, 4), c: '#383b47', p: [0.15, 1.24, 0.72] }, { g: new THREE.ConeGeometry(0.1, 0.28, 4), c: '#383b47', p: [-0.15, 1.24, 0.72] },
    { g: new THREE.ConeGeometry(0.14, 0.75, 6), c: '#383b47', p: [0, 0.82, -1.05], r: [-1.9, 0, 0] },
  ]),
  wolfLeg: build([t('#4b4f5c', [0, -0.25, 0], [0.09, 0.55, 0.09]), b('#33353f', [0, -0.5, 0.05], [0.16, 0.1, 0.22])]),
  eyes: build([b('#ffffff', [0.11, 0, 0], [0.08, 0.06, 0.05]), b('#ffffff', [-0.11, 0, 0], [0.08, 0.06, 0.05])]),
};

const eyeMat = new THREE.MeshBasicMaterial({ color: '#ff5a2a' });
// Silueta de los jugadores a través de las ruinas: se pinta después del escenario y antes que el cuerpo.
const ghosts = COLORS.map((color) => new THREE.MeshBasicMaterial({ color, depthFunc: THREE.GreaterDepth, depthWrite: false }));

const telegraphMat = () => new THREE.MeshBasicMaterial({ color: '#ff3b1f', transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
const flat = (g: THREE.BufferGeometry) => g.rotateX(-Math.PI / 2);
const K = KINDS.legionario;
const telegraphs: Record<Kind, THREE.BufferGeometry> = {
  lobo: flat(new THREE.PlaneGeometry(1.1, 4.6)).translate(0, 0, 2.6),
  satiro: flat(new THREE.PlaneGeometry(0.22, 11)).translate(0, 0, 6),
  // El sector nace en +X girando hacia -Z; se lleva a +Z, que es el frente.
  legionario: flat(new THREE.CircleGeometry(K.range + 0.3, 24, -K.arc / 2, K.arc)).rotateY(-Math.PI / 2),
};

export type Actor = {
  root: THREE.Group; body: THREE.Group; legs: THREE.Object3D[]; right?: THREE.Object3D; left?: THREE.Object3D;
  mat: THREE.MeshStandardMaterial; warn?: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  weapon: number; phase: number; flash: number; x: number; z: number; speed: number; swung: string; ghost?: THREE.Material;
};

function mesh(g: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D, p: V, ghost?: THREE.Material) {
  const m = new THREE.Mesh(g, mat);
  m.position.set(...p);
  m.castShadow = true;
  m.renderOrder = 2;
  if (ghost) {
    const s = new THREE.Mesh(g, ghost);
    s.renderOrder = 1;
    m.add(s);
  }
  parent.add(m);
  return m;
}

function shell(ghost?: THREE.Material): Actor {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, emissive: '#ff9a5c', emissiveIntensity: 0 });
  return { root, body, legs: [], mat, weapon: -1, phase: Math.random() * 6, flash: 0, x: 0, z: 0, speed: 0, swung: '', ghost };
}

export function createPlayer(id: number): Actor {
  const ghost = ghosts[id], a = shell(ghost);
  mesh(geo.bodies[id], a.mat, a.body, [0, 0, 0], ghost);
  a.legs = [0.16, -0.16].map((x) => mesh(geo.legs, a.mat, a.body, [x, 0.53, 0], ghost));
  a.left = mesh(geo.hand, a.mat, a.body, [0.4, 1.08, 0], ghost);
  const ring = new THREE.Mesh(flat(new THREE.RingGeometry(0.55, 0.66, 28)), new THREE.MeshBasicMaterial({ color: COLORS[id], transparent: true, opacity: 0.75, depthWrite: false }));
  ring.position.y = 0.04;
  a.root.add(ring);
  return a;
}

export function createEnemy(k: Kind): Actor {
  const a = shell();
  if (k === 'lobo') {
    mesh(geo.wolf, a.mat, a.body, [0, 0, 0]);
    a.legs = ([[0.2, 0.55, 0.45], [-0.2, 0.55, 0.45], [0.18, 0.55, -0.55], [-0.18, 0.55, -0.55]] as V[]).map((p) => mesh(geo.wolfLeg, a.mat, a.body, p));
    mesh(geo.eyes, eyeMat, a.body, [0, 1.02, 1.04]);
  } else {
    const bone = k === 'legionario';
    mesh(bone ? geo.bone : geo.satyr, a.mat, a.body, [0, 0, 0]);
    a.legs = [0.17, -0.17].map((x) => mesh(bone ? geo.boneLegs : geo.goatLegs, a.mat, a.body, [x, 0.53, 0]));
    a.right = mesh(bone ? geo.boneSword : geo.javelin, a.mat, a.body, [-0.45, bone ? 1.18 : 1.12, 0]);
    a.left = mesh(bone ? geo.shield : geo.goatArm, a.mat, a.body, [0.45, bone ? 1.18 : 1.12, 0]);
    mesh(geo.eyes, eyeMat, a.body, [0, bone ? 1.66 : 1.52, bone ? 0.33 : 0.3]);
    if (bone) a.body.scale.setScalar(1.12);
  }
  a.warn = new THREE.Mesh(telegraphs[k], telegraphMat());
  a.warn.position.y = 0.05;
  a.warn.visible = false;
  a.root.add(a.warn);
  return a;
}

function walk(a: Actor, x: number, z: number, dt: number) {
  if (dt > 0) a.speed += (Math.min(12, Math.hypot(x - a.x, z - a.z) / dt) - a.speed) * Math.min(1, dt * 14);
  a.x = x;
  a.z = z;
  a.root.position.set(x, 0, z);
  a.phase += dt * (2 + a.speed * 1.9);
  a.flash = Math.max(0, a.flash - dt * 7);
  a.mat.emissiveIntensity = a.flash * 0.55;
  return Math.min(1, a.speed / 4.5);
}
const ease = (k: number) => 1 - (1 - Math.min(1, Math.max(0, k))) ** 3;

/** Devuelve true en el instante en que arranca un golpe, para lanzar su estela y su sonido. */
export function posePlayer(a: Actor, p: Player, dt: number): boolean {
  const go = walk(a, p.x, p.z, dt);
  if (a.weapon !== p.w) {
    a.weapon = p.w;
    if (a.right) a.body.remove(a.right);
    a.right = mesh(geo.weapons[p.w], a.mat, a.body, [-0.4, 1.08, 0], a.ghost);
  }
  const right = a.right!, left = a.left!, s = Math.sin(a.phase);
  a.root.rotation.y += angleDiff(p.a, a.root.rotation.y) * (p.act === 'idle' ? 1 - Math.exp(-dt * 22) : 1);
  a.body.rotation.set(go * 0.12, 0, 0);
  a.body.position.set(0, Math.abs(s) * 0.07 * go + Math.sin(a.phase * 0.8) * 0.012, 0);
  a.legs[0].rotation.x = s * 0.9 * go;
  a.legs[1].rotation.x = -s * 0.9 * go;
  right.rotation.set(0.35 + s * 0.25 * go, p.w === 1 ? 0.1 : -0.25, 0);
  right.position.z = 0;
  left.rotation.set(0.9 - s * 0.6 * go, 0, 0);
  a.root.visible = !(p.inv > 0 && p.act !== 'down' && p.act !== 'roll' && Math.sin(p.inv * 45) > 0.85);

  let started = false;
  if (p.act === 'roll') {
    const k = p.t / ROLL.dur;
    a.body.rotation.x = ease(k) * Math.PI * 2;
    a.body.position.y = 0.15 + Math.sin(k * Math.PI) * 0.35;
    // Gira sobre su centro, no sobre los pies.
    const c = 0.85;
    a.body.position.y += c - Math.cos(a.body.rotation.x) * c;
    a.body.position.z = -Math.sin(a.body.rotation.x) * c;
  } else if (p.act === 'atk' || p.act === 'esp') {
    const m = moveOf(p), hit = m.hits[0], pre = p.t < hit * 0.55, k = ease((p.t - hit * 0.55) / (m.dur * 0.45));
    if (p.w === 2) {
      left.rotation.set(0, 0.35, 0);
      right.rotation.set(0, 0, 0);
      right.position.z = p.t < m.hits[0] ? 0 : 0.12 * (1 - k);
      a.body.rotation.x = p.t < m.hits[0] ? -0.08 : 0.06;
    } else if (p.act === 'esp' && p.w === 0) {
      a.body.rotation.y = -(p.t / m.dur) * Math.PI * 4;
      right.rotation.set(0, -1.2, 0);
    } else if (p.w === 1 && (p.act === 'esp' || p.combo < 2)) {
      right.rotation.set(0, 0.12, 0);
      right.position.z = pre ? -0.7 : -0.7 + Math.sin(k * Math.PI * 0.75) * 1.7;
      a.body.rotation.x = 0.22;
    } else {
      const side = p.combo % 2 ? -1 : 1;
      right.rotation.set(0.05, pre ? -1.7 * side : side * (-1.7 + 3.5 * k), 0);
      a.body.rotation.y = pre ? -0.35 * side : side * (-0.35 + 0.8 * k);
      a.body.rotation.x = 0.16;
    }
    const key = `${p.act}${p.combo}`;
    if (p.t >= hit * 0.5 && a.swung !== key) { a.swung = key; started = true; }
    if (p.t < hit * 0.3) a.swung = '';
  } else if (p.act === 'down') {
    a.body.rotation.x = -Math.PI / 2 * ease(p.t * 3 + 0.2);
    a.body.position.y = 0.32;
  }
  if (p.act !== 'atk' && p.act !== 'esp') a.swung = '';
  return started;
}

export function poseEnemy(a: Actor, e: Enemy, dt: number) {
  const go = walk(a, e.x, e.z, dt), D = KINDS[e.k], s = Math.sin(a.phase);
  a.root.rotation.y = e.a;
  const wind = e.act === 'wind' ? Math.min(1, e.t / D.wind) : 0, atk = e.act === 'atk' ? Math.min(1, e.t / D.atk) : 0;
  a.warn!.visible = wind > 0;
  // Se llena según se acerca el golpe y da un destello justo antes.
  a.warn!.material.opacity = wind > 0.85 ? 0.75 : 0.12 + wind * 0.32;
  a.body.rotation.set(e.act === 'stun' ? -0.35 : 0, 0, e.act === 'stun' ? Math.sin(e.t * 50) * 0.08 : 0);
  a.body.position.set(0, Math.abs(s) * 0.06 * go, 0);
  if (e.k === 'lobo') {
    a.legs.forEach((l, i) => { l.rotation.x = Math.sin(a.phase + (i === 1 || i === 2 ? Math.PI : 0)) * 0.8 * go; });
    a.body.position.z = -wind * 0.4;
    a.body.position.y -= wind * 0.18;
    if (wind) a.body.rotation.x = -0.12 * wind;
    if (atk) {
      a.body.position.y = Math.sin(atk * Math.PI) * 0.7;
      a.legs.forEach((l, i) => { l.rotation.x = i < 2 ? -1.1 : 1.1; });
    }
    if (e.act === 'rest') a.body.position.y = -0.06 + Math.sin(e.t * 16) * 0.03;
    return;
  }
  a.legs[0].rotation.x = s * 0.7 * go;
  a.legs[1].rotation.x = -s * 0.7 * go;
  const right = a.right!, left = a.left!;
  left.rotation.set(e.k === 'legionario' ? 0 : 0.9 - s * 0.4 * go, e.act === 'move' || e.act === 'wind' ? -0.3 : 0.7, 0);
  right.rotation.set(0.2, -0.2, 0);
  right.position.z = 0;
  right.visible = true;
  if (e.k === 'legionario') {
    if (wind) { right.rotation.set(-0.5 * wind, -1.9 * wind, 0); a.body.rotation.y = -0.5 * wind; }
    if (atk || (e.act === 'rest' && e.t < 0.35)) { const k = atk ? ease(atk) : 1; right.rotation.set(0, -1.9 + 3.1 * k, 0); a.body.rotation.set(0.25, -0.5 + k, 0); }
  } else {
    if (wind) { right.rotation.set(-0.35 * wind, 0, 0); right.position.z = -0.55 * wind; a.body.rotation.x = -0.15 * wind; }
    if (atk) a.body.rotation.x = 0.35;
    if (atk || (e.act === 'rest' && e.t < 0.8)) { right.rotation.x = 0.7; right.position.z = 0.2; }
  }
}

export const arrowGeometry = build([t('#d8c08a', [0, 0, 0], [0.035, 0.95, 0.035], [Math.PI / 2, 0, 0]), { g: new THREE.ConeGeometry(0.08, 0.24, 4), c: '#e8edf4', p: [0, 0, 0.56], r: [Math.PI / 2, 0, 0] }, b('#c8402f', [0, 0, -0.42], [0.16, 0.02, 0.2])]);
export const javelinGeometry = build([t('#8a6a44', [0, 0, 0], [0.05, 1.7, 0.05], [Math.PI / 2, 0, 0]), { g: new THREE.ConeGeometry(0.11, 0.36, 4), c: '#ff8a5a', p: [0, 0, 1], r: [Math.PI / 2, 0, 0] }]);
