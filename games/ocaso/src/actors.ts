// Personajes: carga los modelos de Blender y los anima a partir del estado de la partida.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ARMS, type Gear, type Outfit, type Slot } from './equipo.ts';
import { applyBody, body, clipOf, face, loadClips, lower, mixBody, remember, sampleClip, twist, was, type Body, type Hold, type Holds, type V3, type Was } from './clips.ts';
import { WORK, blowHolds, blowOf, blowTime, curve, cutHold } from './golpes.ts';
import { GEMS } from './items.ts';
import { lifeMaterial, type LifeUniforms } from './material.ts';
import { BOW, ENEMY, FALLEN, FLINCH, IDLE, BULL, BULL_ROAR, BULL_RUN, DAZED, HARPY, SELLING } from './poses.ts';
import { Rig, add, applyPose, at, grip, mixPose, sample, set, type Grip, type Pose } from './rig.ts';
import { JAB, KINDS, ROLL, SWING, SWING_HIT, angleDiff, biting, moveOf, type Enemy, type Kind, type Player, kin, strikeOf, type Strike } from './sim.ts';

export const COLORS = ['#c0261c', '#1f63b8', '#d99a1e', '#2f8a4c'];
const files = import.meta.glob<string>('./assets/*.glb', { eager: true, query: '?url', import: 'default' });

/** Escena de cada personaje y geometrías sueltas de todo lo demás. */
const scenes = new Map<string, THREE.Object3D>();
export const geometries = new Map<string, THREE.BufferGeometry>();
export async function loadModels(progress: (done: number) => void) {
  const loader = new GLTFLoader(), all = Object.keys(files).length;
  let ready = 0;
  await Promise.all([loadClips(), ...Object.entries(files).map(async ([path, url]) => {
    const { scene } = await loader.loadAsync(url);
    scenes.set(path.match(/(\w+)\.glb$/)![1], scene);
    scene.traverse((o) => { if (o instanceof THREE.Mesh) geometries.set(o.name, o.geometry); });
    progress(++ready / all);
  })]);
}
/** El material con textura del héroe, de su arsenal o de lo que lleva fuego. */
export const textured = (model: 'heroe' | 'arsenal' | 'fuegos', tint: string) => {
  let skin!: THREE.MeshStandardMaterial;
  scenes.get(model)!.traverse((o) => { if (o instanceof THREE.Mesh) skin = o.material as THREE.MeshStandardMaterial; });
  if (model === 'fuegos') return lifeMaterial(tint, 0.1, 'madera', skin);
  return lifeMaterial(tint, model === 'heroe' ? 0.18 : 0.3, model === 'heroe' ? 'traje' : 'acero', skin);
};
export const geometry = (name: string) => {
  const g = geometries.get(name);
  if (!g) throw new Error(`Falta el modelo ${name}`);
  return g;
};

let forged: ReturnType<typeof lifeMaterial> | undefined;
/** Antorchas, hogueras, hornos y braseros comparten textura; lo demás va por color de vértice: `plain`. */
export const materialOf = (name: string, plain: THREE.Material) => (geometry(name).attributes.color ? plain : (forged ??= Object.assign(textured('fuegos', '#ded8d4'), { side: THREE.FrontSide, shadowSide: THREE.DoubleSide })));

const stringMat = new THREE.LineBasicMaterial({ color: '#e9dfc8' });
// Silueta de jugadores y enemigos a través de las ruinas: se pinta después del escenario y antes que el cuerpo.
const ghosts = [...COLORS.map((c) => new THREE.Color(c).multiplyScalar(0.4)), '#4f1c18'].map((color) => new THREE.MeshBasicMaterial({ color, depthFunc: THREE.GreaterDepth, depthWrite: false }));
for (const g of ghosts) {
  // Se compara como si estuviera algo más cerca: el suelo que pisa y su propia arma no cuentan como tapado.
  g.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vec4 close = projectionMatrix * vec4(mvPosition.xy, mvPosition.z + 0.7, 1.0);
      gl_Position.z = close.z / close.w * gl_Position.w;`);
  };
}

/** Marca del ataque: contorno nítido y relleno que avanza hasta el borde justo cuando llega el golpe. */
// Por ataque: largo y ancho de una franja, o radio y ángulo de un sector.
type Mark = { size: [number, number]; arc?: number };
const sector = (s: Strike): Mark => ({ size: [s.range + 0.3, 0], arc: s.arc });
const [chopB, runB, slamB] = KINDS.minotauro.moves!;
const three = (k: Kind): Mark[] => { const [hit, run, slam] = KINDS[k].moves!; return [hit.dash ? { size: [hit.dash * hit.atk + 1.4, 2.4] } : sector(hit), { size: [run.dash * run.atk + 1, 2.4] }, sector(slam)]; };
const MARKS: Record<Kind, Mark[]> = {
  erimanto: three('erimanto'), centurion: three('centurion'), celeno: three('celeno'),
  ciervo: [{ size: [0.1, 0.1] }], jabali: [{ size: [KINDS.jabali.dash * KINDS.jabali.atk + 1, 1.5] }], lobo: [{ size: [4.6, 1.1] }], satiro: [{ size: [11, 0.2] }], legionario: [sector(KINDS.legionario)], arpia: [{ size: [KINDS.arpia.dash * KINDS.arpia.atk + 0.8, 1.2] }],
  minotauro: [sector(chopB), { size: [runB.dash * runB.atk + 1, 2.4] }, sector(slamB)],
};
const telegraphMat = ({ size, arc = 0 }: Mark) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  uniforms: { uT: { value: 0 }, uSize: { value: new THREE.Vector2(...size) }, uArc: { value: arc } },
  vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `varying vec2 vU; uniform float uT, uArc; uniform vec2 uSize;
    void main(){
      vec2 c = (vU - 0.5) * 2.0;
      float r = length(c), along = uArc > 0.0 ? r : vU.x;
      float edge = uArc > 0.0 ? uSize.x * min(1.0 - r, r * sin(clamp(uArc * 0.5 - abs(atan(c.y, c.x)), 0.0, 1.57)))
        : min(min(vU.x, 1.0 - vU.x) * uSize.x, min(vU.y, 1.0 - vU.y) * uSize.y);
      float line = smoothstep(0.075, 0.04, edge) * smoothstep(0.0, 0.02, edge);
      float fill = step(along, uT) * (0.16 + 0.3 * smoothstep(uT - 0.3, uT, along));
      float a = max(line * 0.75, fill + 0.05 + 0.25 * smoothstep(0.85, 1.0, uT)) * smoothstep(0.0, 0.12, uT);
      gl_FragColor = vec4(mix(vec3(0.85, 0.07, 0.02), vec3(1.6, 0.42, 0.12), max(line, smoothstep(0.85, 1.0, uT) * 0.6)), a);
    }`,
});
const flat = (g: THREE.BufferGeometry) => g.rotateX(-Math.PI / 2);
// El frente es +X, como en los modelos.
const markShape = ({ size: [a, b], arc }: Mark) => flat(arc ? new THREE.CircleGeometry(a, 40, -arc / 2, arc) : new THREE.PlaneGeometry(a, b).translate(a / 2 + 0.3, 0, 0));
const telegraphs = Object.fromEntries(Object.entries(MARKS).map(([k, all]) => [k, all.map(markShape)])) as Record<Kind, THREE.BufferGeometry[]>;

export type Actor = {
  root: THREE.Group; rig: Rig; mat: THREE.Material & { u: LifeUniforms };
  now: Pose; goal: Pose; right: Grip; left: Grip;
  held: { right?: THREE.Object3D; left?: THREE.Object3D }; weapon: number; ghost?: THREE.Material;
  /** Material del arma de un jugador: cambia con su nivel y sus gemas. */
  steel?: ReturnType<typeof lifeMaterial>; glow: number;
  arrow?: THREE.Object3D; string?: THREE.Line;
  /** Marcas en el suelo, una por ataque, y la que toca ahora. */
  warns: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[]; warn?: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** Altura a la que vuela. */
  lift: number;
  /** Lo que lleva puesto, para saber si ha cambiado. */
  worn?: Outfit;
  phase: number; foot: number; flash: number; flinch: number; hold: number; lag: number;
  x: number; z: number; vx: number; vz: number; speed: number; yaw: number; swung: string;
  hero?: Hero;
};
/** Lo que un jugador recuerda entre fotogramas: su cuerpo, el que tenía al cambiar de postura y cuánto queda de esa mezcla. */
type Hero = { was: Was; now: Body; goal: Body; from: Body; mode: string; fade: number; over: number; last: number; pace: number; back: boolean; turn: number; two: number; gaze: number; time: number };

function shell(model: string, tint: string, ghost?: THREE.Material): Actor {
  const root = new THREE.Group(), scene = clone(scenes.get(model)!);
  let skin: THREE.MeshStandardMaterial | undefined; // las criaturas de Tripo traen textura
  scene.traverse((o) => { if (o instanceof THREE.SkinnedMesh && (o.material as THREE.MeshStandardMaterial).map) skin = o.material as THREE.MeshStandardMaterial; });
  const mat = model === 'heroe' ? textured('heroe', tint) : lifeMaterial(tint, skin ? 0.3 : undefined, skin ? 'bicho' : 'vida', skin);
  const skins: THREE.SkinnedMesh[] = [], extra: THREE.SkinnedMesh[] = [];
  // Del héroe basta una malla: `dress` le pone la geometría de todo lo que lleva.
  scene.traverse((o) => { if (o instanceof THREE.SkinnedMesh) (model === 'heroe' && o.name !== 'cabeza' ? extra : skins).push(o); });
  for (const o of extra) o.removeFromParent();
  for (const s of skins) {
    s.material = mat;
    s.castShadow = true;
    s.receiveShadow = true;
    s.frustumCulled = false; // el esqueleto lo saca de su caja de reposo
    s.renderOrder = 2;
    if (ghost) {
      const g = new THREE.SkinnedMesh(s.geometry, ghost);
      g.bind(s.skeleton, s.bindMatrix);
      g.frustumCulled = false;
      g.renderOrder = 1;
      s.parent!.add(g);
    }
  }
  const rig = new Rig(scene);
  root.add(scene);
  return {
    root, rig, mat, now: IDLE.slice(), goal: IDLE.slice(), right: grip(), left: grip(), held: {}, weapon: -1, glow: 0, ghost, warns: [], lift: 0,
    phase: Math.random() * 6, foot: 0, flash: 0, flinch: 0, hold: 0, lag: 0, x: 0, z: 0, vx: 0, vz: 0, speed: 0, yaw: NaN, swung: '',
  };
}

let plain: THREE.Material; // flecha y caña del jugador: color por vértice
function item(name: string, a: Actor, ghost: THREE.Material | null | undefined = a.ghost) {
  const g = geometry(name), m = new THREE.Mesh(g, a.steel?.map && g.attributes.color ? (plain ??= lifeMaterial()) : a.steel ?? a.mat);
  m.castShadow = true;
  m.renderOrder = 2;
  if (ghost) {
    const g = new THREE.Mesh(m.geometry, ghost);
    g.renderOrder = 1;
    m.add(g);
  }
  a.root.children[0].add(m); // con el cuerpo, para que gire con él
  return m;
}

/** Junta el cuerpo con lo que lleva, en una sola malla. Cada pieza sustituye a la de la ropa de diario y la piel que tapa no se pone: nada se atraviesa. */
const dressed = new Map<string, THREE.BufferGeometry>();
export function bodyOf(eq: Outfit): THREE.BufferGeometry {
  const has = (s: Slot, ...of: string[]) => of.some((k) => eq[s]?.k.endsWith(k));
  const on = ['cabeza', 'brazos'];
  for (const s of ['casco', 'hombreras'] as const) if (eq[s]) on.push(eq[s].k);
  for (const s of ['pecho', 'guantes', 'pantalones', 'botas'] as const) on.push(eq[s]?.k ?? `base_${s}`);
  if (!has('casco', 'hierro')) on.push('orejas');
  if (!has('casco', 'hierro', 'cuero')) on.push('flequillo');
  if (!eq.casco) on.push('pelo');
  // Piel de la pierna, de arriba abajo: la que no tapan ni el pantalón ni la greba.
  for (let i = has('pantalones', 'cuero') ? 4 : has('pantalones', 'hierro') ? 2 : 1; i <= (has('botas', 'hierro') ? 2 : 4); i++) on.push(`pierna_${i}`);
  const key = on.join();
  let g = dressed.get(key);
  // shortcut: guarda cada conjunto que se ha visto sin soltarlo nunca; en una sesión son decenas, a ~1 MB cada uno.
  if (!g) dressed.set(key, (g = mergeGeometries(on.map(geometry))));
  return g;
}
export function dress(a: Actor, eq: Outfit) {
  if (a.worn === eq) return;
  a.worn = eq;
  const g = bodyOf(eq);
  a.root.traverse((o) => { if (o instanceof THREE.SkinnedMesh) o.geometry = g; });
}

// Mano derecha e izquierda de cada tipo de arma, y las herramientas; la última, manos libres.
const TOOL = 10, WEAPON_MODELS: Record<number, [right: string, left?: string]> = {
  0: ['gladius', 'scutum'], 1: ['lanza'], 2: ['', 'arco'], 3: ['gladius', 'gladius'], 4: ['espadon'], 5: ['baston'], [TOOL]: ['hacha'], [TOOL + 1]: ['pico'], [TOOL + 2]: [''], [TOOL + 3]: ['cana'],
};
function arm(a: Actor, w: number) {
  for (const o of [a.held.right, a.held.left, a.arrow, a.string]) o?.removeFromParent();
  a.string?.geometry.dispose();
  a.held = {};
  a.arrow = a.string = undefined;
  a.weapon = w;
  const [right, left] = WEAPON_MODELS[w];
  if (right) a.held.right = item(right, a, w >= TOOL ? null : undefined); // la herramienta se hunde en lo que golpea: sin silueta
  if (left) a.held.left = item(left, a);
  if (w !== 2) return;
  a.arrow = item('flecha', a);
  a.string = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)), stringMat);
  a.string.frustumCulled = false;
  a.string.renderOrder = 2;
  a.root.children[0].add(a.string);
}

const TIERS = ['#ffffff', '#ffffff', '#9fc0e6', '#ffc860'].map((c) => new THREE.Color(c)), gemA = new THREE.Color(), gemB = new THREE.Color();
/** El arma enseña su nivel (acero, acero azulado, dorado) y brilla despacio con el color de sus gemas. */
function polish(a: Actor, g: Gear | null, dt: number) {
  const { u, emissive } = a.steel!, gems = (g?.g ?? []).filter((k) => k !== null);
  u.uMetal.value.copy(TIERS[g?.n ?? 1]);
  if (!gems.length) { emissive.setScalar(0); return; }
  a.glow += dt;
  const i = Math.floor(a.glow / 1.6), color = (n: number, out: THREE.Color) => out.set(GEMS[gems[n % gems.length]].color);
  emissive.copy(color(i, gemA)).lerp(color(i + 1, gemB), (a.glow / 1.6) % 1).multiplyScalar(0.5 + 0.12 * Math.sin(a.glow * 2.2));
}

const footRing = flat(new THREE.RingGeometry(0.5, 0.57, 40));
export function createPlayer(id: number): Actor {
  const a = shell('heroe', COLORS[id], ghosts[id]);
  a.steel = textured('arsenal', COLORS[id]);
  a.hero = { was: was(), now: sampleClip(body(), 'reposo', 0), goal: body(), from: body(), mode: '', fade: 1, over: 0.1, last: 0, pace: 0, back: false, turn: 0, two: 0, gaze: 0, time: Math.random() * 9 };
  Object.assign(a.steel.u, { ...a.mat.u, uMetal: a.steel.u.uMetal }); // el destello de un golpe es el mismo
  const ring = new THREE.Mesh(footRing, new THREE.MeshBasicMaterial({ color: COLORS[id], transparent: true, opacity: 0.7, depthWrite: false }));
  ring.position.y = 0.09;
  a.root.add(ring);
  return a;
}

/** El mercader de Tripo, y su espera detrás del mostrador. */
export const createMerchant = () => shell('mercader', '#ffffff');
export function poseMerchant(a: Actor, x: number, z: number, angle: number, dt: number) {
  track(a, x, z, angle, 4, dt);
  a.phase = (a.phase + dt) % SELLING.at(-1)![0];
  sample(a.goal, SELLING, a.phase);
  const b = Math.sin((a.glow += dt) * 1.7);
  add(a.goal, 'hip', 0, b * 0.008);
  add(a.goal, 'chest', b * 0.02);
  add(a.goal, 'head', 0, Math.sin(a.glow * 0.6) * 0.12);
  settle(a, 9, dt);
}

/** Retoque de color de las texturas: el plumaje de la arpía se perdía contra el suelo y el ciervo salía naranja. */
const TINTS: Partial<Record<Kind, [number, number, number]>> = { arpia: [1.9, 1.9, 1.9], ciervo: [0.72, 1.05, 1.25] };
export function createEnemy(k: Kind, elite = false): Actor {
  const a = shell(k, '#ffffff', ghosts[COLORS.length]);
  if (TINTS[k]) a.mat.u.uTint.value.setRGB(...TINTS[k]!);
  a.steel = lifeMaterial(); // las armas son de Blender: color por vértice, no la textura del cuerpo
  Object.assign(a.steel.u, { ...a.mat.u, uTint: a.steel.u.uTint });
  if (kin(k) === 'legionario') { a.held.right = item('espada', a); a.held.left = item('escudo', a); }
  if (k === 'satiro') a.held.right = item('jabalina', a);
  if (k === 'minotauro') { a.held.right = item('labrys', a); a.rig.reach = -0.26; }
  const size = { legionario: 1.12, minotauro: 1.85, arpia: 1.08, ciervo: 1, jabali: 1.12, lobo: 1, satiro: 1, erimanto: 2, centurion: 1.75, celeno: 1.75 }[k] * (elite ? 1.24 : 1);
  if (elite) (a.mat as ReturnType<typeof lifeMaterial>).emissive.set('#ffb52e').multiplyScalar(0.85);
  a.root.scale.setScalar(size);
  a.warns = telegraphs[k].map((shape, i) => {
    const m = new THREE.Mesh(shape, telegraphMat(MARKS[k][i]));
    m.position.y = 0.09 / size;
    m.scale.setScalar(1 / size); // la marca, a su tamaño real
    m.visible = false;
    a.root.add(m);
    return m;
  });
  a.warn = a.warns[0];
  return a;
}

/** Lo quita de la escena y suelta lo que solo es suyo: material, avisos y la textura de cada esqueleto. */
export function release(a: Actor) {
  a.root.removeFromParent();
  a.mat.dispose();
  a.steel?.dispose();
  a.string?.geometry.dispose();
  for (const m of a.warns) (m.material as THREE.Material).dispose();
  a.root.traverse((o) => { if (o instanceof THREE.SkinnedMesh) o.skeleton.dispose(); });
}

/** Geometría del icono de una pieza de equipo. De guantes y hombreras basta una: en cruz, las dos saldrían diminutas. */
export function gearShape(k: string, slot: string): THREE.BufferGeometry {
  const turned = (name: string, y: number, z: number, x = 0) => geometry(name).clone().rotateY(y).translate(x, 0, z);
  if (k === 'espada') return mergeGeometries([turned('gladius', 0.5, 0.1), geometry('scutum').clone().rotateY(-0.7).scale(0.85, 0.85, 0.85).translate(0.35, -0.1, -0.35)]);
  if (k === 'dobles') return mergeGeometries([turned('gladius', 0.75, 0.3), turned('gladius', -0.75, -0.3).translate(0, 0.08, 0)]);
  if (slot === 'arma') return geometry(k);
  const g = geometry(k.includes('_') ? k : `${slot}_${k}`);
  if (!/^(guantes|hombreras_[ch])/.test(k)) return g;
  const one = g.clone(), at = g.attributes.position, all = g.index!, keep: number[] = [];
  for (let i = 0; i < all.count; i += 3) if (at.getZ(all.getX(i)) > 0) keep.push(all.getX(i), all.getX(i + 1), all.getX(i + 2));
  one.setIndex(keep);
  const out = one.toNonIndexed(); // sin los vértices del otro lado, que agrandarían su caja
  one.dispose();
  return out;
}

/** Mueve la raíz y mide la velocidad en los ejes del propio cuerpo. */
function track(a: Actor, x: number, z: number, angle: number, turn: number, dt: number) {
  if (Number.isNaN(a.yaw)) { a.yaw = angle; a.x = x; a.z = z; }
  if (Math.hypot(x - a.x, z - a.z) > 4) { a.x = x; a.z = z; a.vx = a.vz = 0; } // reaparece en otro sitio: no es una carrera
  if (dt > 0) {
    const k = Math.min(1, dt * 16);
    a.vx += ((x - a.x) / dt - a.vx) * k;
    a.vz += ((z - a.z) / dt - a.vz) * k;
  }
  a.x = x;
  a.z = z;
  const v = Math.hypot(a.vx, a.vz);
  if (v > 20) { a.vx *= 20 / v; a.vz *= 20 / v; } // un tirón de la red no dobla el cuerpo
  a.speed = Math.min(9, v);
  a.yaw += angleDiff(angle, a.yaw) * (1 - Math.exp(-dt * turn));
  a.root.position.set(x, 0, z);
  a.root.rotation.y = a.yaw - Math.PI / 2;
  a.flash = Math.max(0, a.flash - dt * 8);
  a.mat.u.uFlash.value = a.flash;
  a.flinch = Math.max(0, a.flinch - dt * 4);
}

const e = new THREE.Euler();
function hold(a: Actor) {
  for (const [o, g] of [[a.held.right, a.right], [a.held.left, a.left]] as const) {
    if (!o) continue;
    o.position.copy(g.pos);
    o.quaternion.copy(g.quat);
  }
}
/** Acerca la pose visible a la buscada. Rápido en los golpes, más blando al caminar. */
function settle(a: Actor, rate: number, dt: number) {
  mixPose(a.now, a.now, a.goal, 1 - Math.exp(-dt * rate));
  applyPose(a.rig, a.now, a.right, a.left);
  hold(a);
}

/** Zancada: añade a una pose de reposo los pasos que pide la velocidad, en cualquier dirección. */
function stride(a: Actor, p: Pose, dt: number, amount = 1, arms = 1) {
  const go = Math.min(1, a.speed / 5) * amount;
  a.phase += dt * (a.speed > 0.4 ? 5 + a.speed * 1.55 : 1.6);
  if (go < 0.05) { // respira
    const b = Math.sin(a.phase) * 0.012;
    add(p, 'hip', 0, b);
    add(p, 'chest', b * 2);
    return;
  }
  const s = Math.sin(a.phase), c = Math.cos(a.phase);
  const f = a.vx * Math.sin(a.yaw) + a.vz * Math.cos(a.yaw), r = -a.vx * Math.cos(a.yaw) + a.vz * Math.sin(a.yaw);
  const n = Math.max(0.01, a.speed), fx = (f / n) * 0.36 * go, fz = (r / n) * 0.28 * go;
  const foot = (k: 'rf' | 'lf', tip: 'rp' | 'lp', swing: number, lift: number, z: number) => {
    const w = go;
    set(p, k, at(p, k, 0) * (1 - w) + swing * fx - 0.03 * w, 0.1 + Math.max(0, lift) * 0.27 * go, at(p, k, 2) * (1 - w) + (z + swing * fz) * w);
    set(p, tip, (swing < 0 ? -swing * 0.8 : -swing * 0.25) * go * Math.sign(fx || 1));
  };
  foot('rf', 'rp', s, c, 0.11);
  foot('lf', 'lp', -s, -c, -0.11);
  add(p, 'hip', 0, -0.05 * go + Math.abs(c) * 0.075 * go);
  add(p, 'hipR', 0.17 * go * (f / n), -s * 0.2 * go, (r / n) * 0.1 * go);
  add(p, 'chest', 0.05 * go, s * 0.38 * go * arms);
  if (arms) {
    add(p, 'R', -s * 0.24 * go * arms, Math.abs(s) * 0.05 * go, 0);
    add(p, 'L', s * 0.24 * go * arms, Math.abs(s) * 0.05 * go, 0);
  }
}

const tip = new THREE.Vector3();
/** Cómo se lleva cada arma cuando no se está golpeando: quieto o andando, y corriendo. */
const other = ({ dir, up, at, pin }: Hold): Hold => ({ dir: [dir![0], dir![1], -dir![2]], up, at: at && [at[0], at[1], -at[2]], pin });
const SHIELD: Hold = { dir: [0.45, 0, -0.9] }, RAISED: Hold = { dir: [0.62, 0, -0.78], at: [0.2, 1.08, -0.32], pin: 0.65 };
/** Con una espada en cada mano o con escudo, la hoja va recta al frente, junto a la cadera: si se abre, al andar parece que la lleva a un lado. */
const LOW: Hold = { dir: [0.8, -0.6, 0.08], up: [-0.6, -0.8, 0], at: [0.12, 0.98, 0.3], pin: 0.35 }, READY: Hold = { dir: [0.9, 0.42, -0.06], up: [0.42, -0.9, 0], at: [0.2, 1.02, 0.3], pin: 0.7 };
const CARRY: [Holds, Holds][] = [
  [{ R: LOW, L: SHIELD }, { R: READY, L: RAISED }],
  [{ R: { at: [0.16, 1.02, 0.36], dir: [0.3, 0.95, 0.06], up: [0.95, -0.3, 0] } }, { R: { at: [0.08, 0.98, 0.36], dir: [0.93, 0.36, 0.04], up: [0.36, -0.93, 0] } }],
  [{ R: { tilt: 0 }, L: { dir: [0.95, -0.25, 0.1], up: [0.2, 0.9, 0.35] } }, { R: { tilt: 0 }, L: { at: [0.18, 1.0, -0.36], pin: 0.7, dir: [0.9, -0.4, 0.05], up: [0.4, 0.86, -0.3] } }],
  [{ R: LOW, L: other(LOW) }, { R: READY, L: other(READY) }],
  [{ R: { at: [0.3, 1.1, 0.22], dir: [-0.62, 0.75, 0.24], up: [-0.75, -0.6, 0] }, two: [-0.2, -0.2] }, { R: { at: [0.26, 1.16, 0.24], dir: [-0.78, 0.6, 0.16], up: [-0.6, -0.78, 0] }, two: [-0.2, -0.2] }], // al hombro
  [{ R: { at: [0.2, 1.06, 0.36], dir: [0.22, 0.97, 0.05], up: [0.97, -0.22, 0] } }, { R: { at: [0.1, 1.0, 0.38], dir: [0.8, 0.6, 0.06], up: [0.6, -0.8, 0] } }],
];
const mixV = (a: V3, b: V3, k: number) => a.map((v, i) => v + (b[i] - v) * k) as V3;
const mixHold = (a: Hold, b: Hold, k: number): Hold => (a.dir && b.dir
  ? { dir: mixV(a.dir, b.dir, k), up: mixV(a.up ?? [0, 1, 0], b.up ?? [0, 1, 0], k), at: a.at && b.at ? mixV(a.at, b.at, k) : a.at ?? b.at, pin: (a.at ? a.pin ?? 1 : 0) * (1 - k) + (b.at ? b.pin ?? 1 : 0) * k }
  : k < 0.5 ? a : b);
/** `k`: de quieto (0) a correr (1). */
function carry(w: number, k: number): Holds {
  const [a, b] = CARRY[w];
  return { R: mixHold(a.R, b.R, k), L: a.L && b.L && mixHold(a.L, b.L, k), two: a.two };
}
const FREE: Holds = { R: { tilt: 0 } }, CAST: Holds = { R: { arms: 0.6 }, two: [0.15, 0.32] };
const COVER: Holds = { R: { dir: [0.75, 0.55, 0.35], up: [0.5, -0.8, 0] }, L: { at: [0.46, 1.1, -0.08], dir: [1, 0, 0.05], free: true } };

/** Andar, trotar o correr según la velocidad, con los pies al ritmo del suelo y la cadera hacia donde se va. */
const GAITS: [speed: number, clip: string][] = [[1.2, 'andar'], [3.1, 'trote'], [6.2, 'correr']];
const pace = [0, 0].map(() => null as Body | null);
function gait(a: Actor, h: Hero, dt: number, low?: string) {
  const v = a.speed, [one, two] = (pace[0] ??= body(), pace[1] ??= body(), pace as Body[]);
  const f = a.vx * Math.sin(a.yaw) + a.vz * Math.cos(a.yaw), r = -a.vx * Math.cos(a.yaw) + a.vz * Math.sin(a.yaw), way = Math.atan2(-r, f);
  if (v > 0.5) {
    if (Math.abs(way) > (h.back ? 1.55 : 1.95)) h.back = true; else h.back = false;
    h.turn += angleDiff(h.back ? way + Math.PI : way, h.turn) * (1 - Math.exp(-dt * 12));
  }
  let i = GAITS.findIndex(([s]) => v < s);
  i = low ? 0 : i < 0 ? GAITS.length - 1 : Math.max(1, i);
  const slow = low ?? GAITS[i - 1][1], fast = low ?? GAITS[i][1], k = low ? 0 : Math.max(0, Math.min(1, (v - GAITS[i - 1][0]) / (GAITS[i][0] - GAITS[i - 1][0])));
  h.pace += ((h.back ? -1 : 1) * v * dt) / (clipOf(slow).step! * (1 - k) + clipOf(fast).step! * k);
  a.phase = (h.pace + 0.2) * Math.PI * 2; // de aquí salen las pisadas
  mixBody(one, sampleClip(one, slow, h.pace * clipOf(slow).dur, true), sampleClip(two, fast, h.pace * clipOf(fast).dur, true), k);
  twist(one, h.turn);
  return one;
}
const still: Body[] = [];

/** Devuelve true en el instante en que arranca un golpe, para lanzar su estela y su sonido. `tool`: con qué recolecta (2: a mano). */
export function posePlayer(a: Actor, p: Player, dt: number, tool = 2): boolean {
  dress(a, p.eq);
  const w = p.act === 'rec' ? TOOL + tool : p.act === 'pesca' ? TOOL + 3 : p.w, h = a.hero!;
  if (a.weapon !== w) arm(a, w);
  polish(a, w < TOOL ? p.eq[ARMS[p.hand]] : null, dt);
  const attacking = p.act === 'atk' || p.act === 'esp';
  track(a, p.x, p.z, p.a, attacking ? 38 : p.act === 'roll' ? 60 : 17, dt);
  // Mientras no se le puede herir, late con luz.
  if (p.inv > 0 && p.act !== 'down') a.mat.u.uFlash.value = Math.max(a.flash, 0.13 + 0.13 * Math.sin(p.inv * 28));
  // Micropausa: al acertar, el golpe se queda clavado un instante y luego recupera el tiempo.
  if (a.hold > 0) { a.hold -= dt; a.lag += dt; } else a.lag = Math.max(0, a.lag - dt * 0.8);

  let started = false, mode: string = p.act, over = 0.16, holds = FREE, gaze = 0.85;
  const shown = (still[1] ??= body()), g = h.goal, rest = (still[0] ??= body()), t = Math.max(0, p.t - a.lag), moving = Math.min(1, Math.max(0, (a.speed - 0.25) / 0.7));
  h.time += dt;
  a.root.children[0].rotation.y = 0;
  if (p.act === 'roll') {
    sampleClip(g, 'rodar', (p.t / ROLL.dur) * clipOf('rodar').dur);
    over = 0.06;
    gaze = 0;
    if (w < TOOL) holds = { ...carry(w, 0), tumble: true };
  } else if (p.act === 'down') {
    sampleClip(g, 'caer', p.t * 2);
    over = 0.1;
    gaze = 0;
    if (w < TOOL) holds = { ...carry(w, 0), tumble: true };
  } else if (p.act === 'cama') {
    sampleClip(g, 'caer', clipOf('caer').dur);
    over = 0.35;
    gaze = 0;
    if (w < TOOL) holds = { ...carry(w, 0), tumble: true };
  } else if (attacking) {
    const m = moveOf(p), blow = blowOf(p), at0 = m.hits[0], u = t < at0 ? t / at0 : 1 + (t - at0) / (m.dur - at0);
    sampleClip(g, blow.clip, blowTime(blow, u, clipOf(blow.clip).dur));
    mode += p.combo;
    over = Math.max(0.08, Math.min(0.14, at0 * 0.55));
    gaze = 1;
    holds = blowHolds(blow, u);
    if (p.w === 2) {
      // El arco lo tensan las manos: el cuerpo solo se pone de lado.
      sample(a.goal, p.act === 'esp' ? BOW.special : BOW.combo[p.combo], t);
      const v = (k: 'L' | 'Ld' | 'Lu' | 'R'): V3 => [at(a.goal, k), at(a.goal, k, 1), at(a.goal, k, 2)];
      holds = { L: { at: v('L'), dir: v('Ld'), up: v('Lu'), free: true }, R: { at: v('R'), dir: [0.2, 1, 0], up: [1, 0, 0], free: true } };
    }
    if (p.act === 'esp' && p.w === 4) g[g.length - 2] += 0.45 * Math.max(0, Math.sin((Math.min(1, t / at0) ** 1.5) * Math.PI)); // salta
    if (p.act === 'esp' && p.w === 3) a.root.children[0].rotation.y = Math.min(1, Math.max(0, (t / m.dur - 0.07) / 0.61)) * Math.PI * 4;
    // Si se golpea andando, las piernas siguen andando; el empujón del propio golpe no cuenta.
    const walk = p.act === 'esp' && p.w === 1 ? moving : Math.min(1, Math.max(0, (Math.hypot(p.mx, p.mz) - 0.4) / 0.6));
    if (walk) mixBody(g, g, gait(a, h, dt), walk, lower);
    const key = mode;
    if (p.t >= m.hits[0] * 0.6 && a.swung !== key) { a.swung = key; started = true; }
    if (p.t < m.hits[0] * 0.4) a.swung = '';
  } else if (p.act === 'cub') {
    sampleClip(g, 'guardia', h.time, true);
    mixBody(g, g, gait(a, h, dt, 'guardia_anda'), moving, lower);
    if (a.flinch > 0) g[g.length - 3] -= 0.1 * a.flinch; // encaja el golpe
    over = 0.1;
    holds = COVER;
  } else if (p.act === 'rec') {
    mode += tool;
    if (tool === 2) { sampleClip(g, 'recoger', 1.2 - Math.cos(t * 2.6) * 1.1); gaze = 0; }
    else {
      const work = WORK[tool], u = (t / SWING + 1 - SWING_HIT) % 1;
      sampleClip(g, work.clip, curve(work.when, u));
      holds = { R: cutHold(work.R, u), two: work.two };
      if (moving) mixBody(g, g, gait(a, h, dt), moving, lower); // el paso atrás hasta donde alcanza
      gaze = 0.6;
    }
  } else if (p.act === 'pesca') {
    if (biting(p)) { sampleClip(g, 'tirar', 0.6 + Math.sin(p.t * 9) * 0.3); mode = 'pica'; } else sampleClip(g, 'lanzar', p.t * 1.8);
    holds = CAST;
  } else {
    sampleClip(g, 'reposo', h.time, true);
    if (moving) mixBody(g, g, gait(a, h, dt), moving);
    if (w < TOOL) holds = carry(w, Math.min(1, Math.max(0, (a.speed - 2.2) / 2.5)));
    if (a.flinch > 0) mixBody(g, g, sampleClip(rest, 'golpe', 0.2), Math.min(1, a.flinch * 1.3), (b) => (lower(b) === 1 ? 0.25 : 1));
  }
  // Al cambiar de postura se funde desde donde estaba el cuerpo.
  const again = attacking && p.t < h.last; // el mismo golpe, otra vez desde el principio
  h.last = p.t;
  if (mode !== h.mode || again) { h.mode = mode; h.from.set(h.now); h.fade = 0; h.over = over; }
  const smooth = (f: number) => f * f * (3 - 2 * f), before = smooth(h.fade);
  h.fade = Math.min(1, h.fade + dt / h.over);
  const k = smooth(h.fade);
  mixBody(h.now, h.from, g, k);
  h.gaze += (gaze - h.gaze) * (1 - Math.exp(-dt * 20));
  shown.set(h.now);
  face(shown, h.gaze);
  h.two += ((holds.two ? 1 : 0) - h.two) * (1 - Math.exp(-dt * 22));
  applyBody(a.rig, shown, holds, a.right, a.left, h.two, h.was, h.fade < 1 ? (k - before) / (1 - before) : 1);
  remember(h.was, a.rig, a.right, a.left);
  hold(a);
  if (!attacking) a.swung = '';

  if (a.string) { // cuerda del arco, de punta a punta pasando por la mano si está tensada
    const m = moveOf(p), t = p.t - a.lag, pulled = attacking && t < m.hits[0] && t > 0.02;
    const pos = a.string.geometry.attributes.position as THREE.BufferAttribute;
    [[-0.28, 0.66], [-0.28, 0], [-0.28, -0.66]].forEach(([x, y], i) => {
      tip.set(x, y, 0).applyQuaternion(a.left.quat).add(a.left.pos);
      if (i === 1 && pulled) tip.copy(a.right.pos);
      pos.setXYZ(i, tip.x, tip.y, tip.z);
    });
    pos.needsUpdate = true;
    a.arrow!.visible = pulled;
    if (pulled) {
      tip.copy(a.left.pos).sub(a.right.pos).normalize();
      a.arrow!.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), tip);
      a.arrow!.position.copy(a.right.pos).addScaledVector(tip, 0.44);
    }
  }
  return started;
}

export function poseEnemy(a: Actor, foe: Enemy, dt: number) {
  const kind = strikeOf(foe), frozen = foe.act === 'stun' && foe.t < 0;
  track(a, foe.x, foe.z, foe.a, foe.act === 'atk' ? 40 : 14, dt);
  // Clavado por el golpe, tiembla: se nota el impacto.
  if (frozen) { a.root.position.x += Math.sin(foe.t * 260) * 0.05; a.root.position.z += Math.cos(foe.t * 230) * 0.05; }
  const wind = foe.act === 'wind' ? Math.min(1, foe.t / kind.wind) : 0, atk = foe.act === 'atk' ? Math.min(1, foe.t / kind.atk) : 0;
  a.warn!.visible = false;
  a.warn = a.warns[foe.mv] ?? a.warns[0];
  a.warn.visible = wind > 0 && foe.mv !== JAB && foe.k !== 'satiro'; // los golpes básicos y las jabalinas no se marcan
  // Se llena según se acerca el golpe y da un destello justo antes.
  a.warn.material.uniforms.uT.value = wind;
  if (kin(foe.k) !== foe.k) foe = { ...foe, k: kin(foe.k) }; // los jefes de las cuevas se mueven como su especie
  if (foe.k === 'lobo' || foe.k === 'ciervo' || foe.k === 'jabali') { poseWolf(a, foe, wind, atk, dt); return; }

  if (foe.k === 'arpia') { poseHarpy(a, foe, wind, atk, dt); return; }

  const bull = foe.k === 'minotauro', set = foe.k === 'minotauro' ? BULL[foe.mv] ?? BULL[0] : ENEMY[foe.k as 'satiro' | 'legionario'];
  let rate = 16;
  if (bull && foe.act === 'stun') {
    a.goal.set(DAZED);
    add(a.goal, 'head', Math.sin(foe.t * 5) * 0.12, Math.cos(foe.t * 4) * 0.3);
    rate = 14;
  } else if (bull && foe.act === 'rest' && foe.t < 0) {
    a.goal.set(BULL_ROAR);
    add(a.goal, 'head', 0, Math.sin(foe.t * 40) * 0.06);
  } else if (bull && foe.act === 'atk' && foe.mv === 1) { // corre con la cabeza baja
    a.goal.set(BULL_RUN);
    stride(a, a.goal, dt, 1, 0);
    rate = 40;
  } else if (foe.act === 'stun') {
    a.goal.set(FLINCH);
    rate = 45;
  } else if (wind) {
    mixPose(a.goal, set.idle, set.wind, 1 - (1 - wind) ** 2);
    if (foe.mv === JAB && a.speed > 0.5) stride(a, a.goal, dt, 1, 0); // sin dejar de andar
    rate = 24;
  } else if (foe.act === 'atk') {
    if (foe.k === 'satiro') a.goal.set(set.mid);
    else mixPose(a.goal, atk < 0.35 ? set.wind : set.mid, atk < 0.35 ? set.mid : set.end, atk < 0.35 ? atk / 0.35 : (atk - 0.35) / 0.65);
    rate = 55;
  } else if (foe.act === 'rest' && foe.t < kind.rest * 0.55) {
    a.goal.set(set.end);
    rate = 12;
  } else {
    a.goal.set(set.idle);
    stride(a, a.goal, dt * (bull ? 0.62 : 1), 1, foe.k === 'satiro' ? 0.5 : 0.15);
  }
  settle(a, rate, dt);
  if (foe.k === 'satiro') a.held.right!.visible = !(foe.act === 'atk' || (foe.act === 'rest' && foe.t < 0.8));
}

// --- Arpía ---
function poseHarpy(a: Actor, foe: Enemy, wind: number, atk: number, dt: number) {
  const grounded = foe.act === 'rest' && foe.mv !== JAB && foe.t < KINDS.arpia.rest * 0.75;
  a.phase += dt * (wind ? 17 : 9.5);
  let rate = 30, lift = 0.95 + Math.sin(a.phase * 0.23) * 0.08;
  if (foe.act === 'stun') { a.goal.set(FLINCH); set(a.goal, 'R', -0.1, 1.45, 0.5); set(a.goal, 'L', -0.1, 1.45, -0.5); lift = 0.45; rate = 45; }
  else if (foe.act === 'atk') { a.goal.set(HARPY.dive); lift = 0.95 - Math.sin(Math.min(1, atk * 1.25) * Math.PI) * 0.8; rate = 26; }
  else if (grounded) { a.goal.set(HARPY.rest); add(a.goal, 'chest', Math.sin(foe.t * 11) * 0.04); lift = 0; rate = 12; }
  else {
    // Baja deprisa y sube despacio, como un ala de verdad.
    const s = Math.sin(a.phase + 0.5 * Math.sin(a.phase)), k = 0.5 + 0.5 * s;
    mixPose(a.goal, HARPY.down, HARPY.up, k);
    if (wind) { const w = Math.min(1, wind * 2.2); mixPose(a.goal, a.goal, HARPY.wind, w); lift = 0.95 + wind * 0.45; }
    lift -= s * 0.07;
  }
  a.lift += (lift - a.lift) * (1 - Math.exp(-dt * (foe.act === 'atk' ? 24 : grounded ? 12 : 6)));
  settle(a, rate, dt);
  a.root.position.y = a.lift;
  for (const m of a.warns) m.position.y = (0.09 - a.lift) / a.root.scale.y;
}

// --- Lobo ---
type WolfPose = { y: number; x: number; pitch: number; chest: number; twist: number; head: number; jaw: number; tail: number; feet: number[] };
const wolves = new WeakMap<Actor, WolfPose>();
const w1 = new THREE.Vector3(), w2 = new THREE.Vector3(), wq = new THREE.Quaternion();
const lean = (angle: number, twist = 0) => wq.setFromEuler(e.set(0, twist, angle, 'YZX'));
const LEGS = [['FL', 0.3, -0.13, 0], ['FR', 0.3, 0.13, 0.35], ['BL', -0.42, -0.13, Math.PI], ['BR', -0.42, 0.13, Math.PI + 0.45]] as const;

function poseWolf(a: Actor, foe: Enemy, wind: number, atk: number, dt: number) {
  const go = Math.min(1, a.speed / 5);
  a.phase += dt * (1.8 + a.speed * 2.5);
  const s = Math.sin(a.phase), g: WolfPose = {
    y: s * 0.06 * go - 0.03, x: 0, pitch: Math.cos(a.phase) * 0.12 * go, chest: -Math.cos(a.phase) * 0.16 * go, twist: 0,
    head: -0.12 + Math.sin(a.phase - 0.8) * 0.1 * go, jaw: 0.08, tail: 0.25 + go * 0.5 + Math.sin(a.phase * 1.4) * 0.12, feet: [],
  };
  for (const [, x, , off] of LEGS) g.feet.push(x + Math.sin(a.phase + off) * 0.36 * go, 0.05 + Math.max(0, Math.cos(a.phase + off)) * 0.24 * go);
  let rate = 22;
  const deer = foe.k === 'ciervo', graze = deer && !foe.mad && a.speed < 0.6 && Math.sin(foe.t * 0.7 + foe.id) > -0.55;
  if (deer) { // al galope alza la cola y se estira; quieto, pasta y de vez en cuando levanta la cabeza
    Object.assign(g, { head: graze ? -1.95 + Math.sin(foe.t * 5) * 0.06 : go * -0.35 + Math.sin(a.phase - 0.8) * 0.08 * go, jaw: graze ? 0.1 + Math.sin(foe.t * 9) * 0.08 : 0, tail: foe.mad ? 1.5 : 0.1 });
    if (graze) { g.chest = -0.16; rate = 5; }
    if (foe.mad) g.y += Math.max(0, s) * 0.16 * go;
  }
  const jab = foe.mv === JAB;
  if (foe.k === 'jabali' && !jab && (wind || foe.act === 'atk')) { // escarba con la pata y embiste con la cabeza baja
    g.head = -0.45;
    g.tail = 1.1;
    if (wind) {
      const paw = Math.sin(foe.t * 15);
      Object.assign(g, { y: -0.08 * wind, x: -0.14 * wind, pitch: -0.1 * wind, feet: [0.3 + paw * 0.2, 0.05 + Math.max(0, paw) * 0.14, 0.3, 0.05, -0.42, 0.05, -0.42, 0.05] });
    } else rate = 40;
  } else if (wind) { // se agazapa, enseñando los dientes
    Object.assign(g, { y: -0.2 * wind, x: -0.2 * wind, pitch: 0.12 * wind, chest: -0.22 * wind, head: 0.05, jaw: 0.45 * wind, tail: 0.9 });
    g.feet = [0.42, 0.05, 0.4, 0.05, -0.42, 0.05, -0.36, 0.05];
  } else if (foe.act === 'atk') {
    Object.assign(g, { y: 0.1 + Math.sin(atk * Math.PI) * 0.45, x: 0.15, pitch: 0.28 - atk * 0.5, chest: 0.1, head: 0.2, jaw: 0.85 - atk * 0.7, tail: 1.2 });
    g.feet = [0.72, 0.42 - atk * 0.3, 0.64, 0.36 - atk * 0.25, -0.8, 0.34 - atk * 0.2, -0.76, 0.28 - atk * 0.2];
    if (jab) { // un mordisco sin saltar: adelanta el pecho y la cabeza
      Object.assign(g, { y: 0.02, x: 0.3 * Math.sin(atk * Math.PI), pitch: 0.05, chest: 0.2 });
      g.feet = [0.5, 0.05, 0.42, 0.1, -0.42, 0.05, -0.36, 0.05];
    }
    rate = 45;
  } else if (foe.act === 'stun') {
    Object.assign(g, { y: -0.1, x: -0.12, pitch: 0.22, chest: 0.2, twist: 0.5, head: 0.55, jaw: 0.6, tail: -0.2 });
    rate = 45;
  } else if (foe.act === 'rest') {
    g.y = -0.06 + Math.sin(foe.t * 13) * 0.02;
    g.jaw = 0.35 + Math.sin(foe.t * 13) * 0.12;
    g.head = -0.3;
  }
  let n = wolves.get(a);
  if (!n) wolves.set(a, (n = structuredClone(g)));
  const k = 1 - Math.exp(-dt * rate);
  for (const f of ['y', 'x', 'pitch', 'chest', 'twist', 'head', 'jaw', 'tail'] as const) n[f] += (g[f] - n[f]) * k;
  g.feet.forEach((v, i) => { n!.feet[i] += (v - n!.feet[i]) * k; });

  const r = a.rig, hips = r.get('hips');
  r.turn('hips', lean(n.pitch, -n.twist * 0.4), w1.copy(hips.rest).add(w2.set(n.x, n.y, 0)));
  const front = lean(n.pitch + n.chest, n.twist * 0.5).clone();
  r.turn('chest', front);
  r.turn('neck', lean(n.pitch * 0.4 + n.head * (deer ? 1 : 0.6), n.twist * 0.8));
  r.turn('head', lean(n.head * (deer ? 0.55 : 1), n.twist));
  r.turn('jaw', lean(n.head * (deer ? 0.55 : 1) - n.jaw, n.twist));
  r.turn('tail1', lean(-n.tail * 0.6 + 0.3, Math.sin(a.phase * 1.1) * 0.25));
  r.turn('tail2', lean(-n.tail * 0.8 + 0.35, Math.sin(a.phase * 1.1 - 0.9) * 0.4));
  LEGS.forEach(([name, x], i) => {
    const foot = r.get(`ft${name}`).rest; // las poses dicen cuánto se mueve cada pata desde el reposo
    const swing = n!.feet[i * 2] - x, high = foot.y > 0.15; // con corvejón, la caña hace media zancada
    w1.set(foot.x + swing * (high ? 0.5 : 1) + n!.x * (i > 1 ? 0.3 : 0.7), foot.y + n!.feet[i * 2 + 1] - 0.05, foot.z);
    w2.set(i > 1 ? 1 : -1, 0, 0);
    r.limb(`up${name}`, `lo${name}`, `ft${name}`, w1, w2, i > 1 ? hips.D : front);
    r.turn(`ft${name}`, lean(Math.min(0, -(n!.feet[i * 2 + 1] - 0.05) * 2.5) + (high ? swing : 0)));
  });
}

/** Un personaje deja de actuar pero conserva su última postura: para los cuerpos que caen. */
export function limp(a: Actor, dt: number, k: number) {
  if (a.warn) a.warn.visible = false;
  if (wolves.has(a)) {
    a.root.children[0].rotation.x = k * 1.45; // cae de costado
    a.root.children[0].position.y = k * 0.2;
    return;
  }
  a.goal.set(FALLEN);
  settle(a, 14, dt);
}
