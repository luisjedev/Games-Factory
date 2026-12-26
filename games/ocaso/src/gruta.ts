// El interior de una cueva: roca sacada de la misma medida con la que se choca, y lo que hay dentro.
import * as THREE from 'three';
import { geometry, materialOf } from './actors.ts';
import { CAVES, caveAt, type Den } from './cuevas.ts';
import { noise, type Land, type Vec } from './land.ts';
import { lifeMaterial } from './material.ts';
import type { Stage } from './scene.ts';

const CELL = 0.42, EDGE = 5, TALL = 3.7;
const smooth = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
// Suelo claro, suelo oscuro y pared, por cueva.
const TONES = [['#b08a63', '#5b4330', '#6b5443'], ['#a59c91', '#4f4a47', '#625c5a'], ['#9a94bc', '#46426a', '#585474']].map((l) => l.map((c) => new THREE.Color(c)));

const SHADE = ['#ffd9b8', '#e2e0e0', '#c3bdf0'];
/** Un solo relieve: el suelo sube por la roca en el lado del fondo, y en el de la cámara apenas asoma, para no tapar. */
function rock(land: Land, den: Den): THREE.BufferGeometry {
  const n = noise(land.seed ^ den.i), [light, dark, wall] = TONES[den.i];
  const x0 = Math.min(...den.rooms.map((o) => o.x - o.r)) - EDGE - 2, z0 = Math.min(...den.rooms.map((o) => o.z - o.r)) - EDGE - 2;
  const W = Math.ceil((Math.max(...den.rooms.map((o) => o.x + o.r)) + EDGE + 2 - x0) / CELL), H = Math.ceil((Math.max(...den.rooms.map((o) => o.z + o.r)) + EDGE + 2 - z0) / CELL);
  const far = new Float32Array((W + 1) * (H + 1)), id = new Int32Array((W + 1) * (H + 1)).fill(-1), at = (i: number, j: number) => j * (W + 1) + i;
  for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) far[at(i, j)] = land.shore(x0 + i * CELL, z0 + j * CELL);
  const pos: number[] = [], col: number[] = [], uv: number[] = [], index: number[] = [], c = new THREE.Color();
  const vertex = (i: number, j: number) => {
    const k = at(i, j);
    if (id[k] >= 0) return id[k];
    const x = x0 + i * CELL, z = z0 + j * CELL, d = far[k], g = (a: number, b: number) => far[at(Math.max(0, Math.min(W, a)), Math.max(0, Math.min(H, b)))];
    // Hacia dónde queda la sala: si es hacia la cámara (+x, +z), esta pared está al fondo.
    const gx = g(i + 2, j) - g(i - 2, j), gz = g(i, j + 2) - g(i, j - 2), back = smooth(-0.25, 0.55, (gx + gz) / (Math.hypot(gx, gz) || 1) / Math.SQRT2);
    const up = smooth(0.1, -0.8, d), rough = n(x * 0.9, z * 0.9 + 9) - 0.5, fine = n(x * 2.3 + 5, z * 2.3) - 0.5, top = 0.55 + back * (TALL + rough * 1.5);
    const y = d > 0.15 ? fine * 0.09 : up * top + (rough * 0.5 + fine * 0.3) * up;
    id[k] = pos.length / 3;
    const push = up * (1 - up) * 1.6; // en plena pared, la roca hace salientes
    pos.push(x + rough * push, y, z + fine * push);
    c.copy(dark).lerp(light, smooth(0.25, 0.75, n(x * 0.35, z * 0.35 + 70) * 0.65 + n(x * 1.4, z * 1.4) * 0.35)).lerp(wall, up);
    c.multiplyScalar((0.62 + 0.38 * smooth(0, 1.8, d < 0.15 ? 2 * up : d)) * (1 - smooth(-1.1, -2.6, d) * 0.97)); // sombra al pie, y la roca se pierde en lo oscuro
    col.push(c.r, c.g, c.b);
    uv.push(0, 1);
    return id[k];
  };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    if (Math.max(far[at(i, j)], far[at(i + 1, j)], far[at(i, j + 1)], far[at(i + 1, j + 1)]) < -EDGE) continue;
    const a = vertex(i, j), b = vertex(i + 1, j), d = vertex(i, j + 1), e = vertex(i + 1, j + 1);
    if ((i + j) % 2) index.push(a, d, b, b, d, e); else index.push(a, d, e, a, e, b);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('color', new THREE.Float32BufferAttribute(col, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)).setIndex(index);
  out.computeVertexNormals();
  return out;
}

const shaft = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  vertexShader: 'varying vec2 vU; varying float vF; void main(){ vU = uv; vec3 n = normalize(normalMatrix * normal), v = normalize(-(modelViewMatrix * vec4(position, 1.0)).xyz); vF = abs(dot(n, v)); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'varying vec2 vU; varying float vF; void main(){ gl_FragColor = vec4(vec3(1.0, 0.8, 0.52) * 0.11 * pow(1.0 - vU.y, 1.4) * smoothstep(0.05, 0.75, vF) * smoothstep(0.0, 0.06, vU.y), 1.0); }',
});

export function createCaves(stage: Stage, mat: THREE.Material) {
  const stone = lifeMaterial('#ffffff', 0.05, 'piedra'), boulder = lifeMaterial('#ffffff', 0.12, 'piedra'), light = shaft(), cone = new THREE.CylinderGeometry(0.75, 1.5, 7, 40, 1, true).translate(0, 3.5, 0), pool = new THREE.CircleGeometry(1.5, 40).rotateX(-Math.PI / 2);
  const glow = new THREE.MeshBasicMaterial({ color: '#ffcf8a', transparent: true, opacity: 0.1, depthWrite: false, blending: THREE.AdditiveBlending });
  const night = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#000000', fog: false }));
  night.position.y = -0.6;
  let group: THREE.Group | null = null, drawn: Den | null = null, way: THREE.Object3D | null = null;
  function clear() {
    if (!group) return;
    group.removeFromParent();
    (group.children[0] as THREE.Mesh).geometry.dispose();
    for (const o of group.children) if (o instanceof THREE.InstancedMesh) o.dispose();
    stage.setFires('gruta', []);
    group = drawn = way = null;
  }
  function exit(at: Vec) {
    const g = new THREE.Group(), ring = new THREE.Mesh(pool, glow);
    ring.position.y = 0.1;
    g.add(new THREE.Mesh(cone, light), ring);
    g.position.set(at.x, 0, at.z);
    return g;
  }
  function build(land: Land, den: Den) {
    clear();
    drawn = den;
    group = new THREE.Group();
    const ground = new THREE.Mesh(rock(land, den), stone), dummy = new THREE.Object3D(), last = den.rooms[den.rooms.length - 1];
    ground.receiveShadow = ground.castShadow = true;
    group.add(ground);
    const put = (name: string, list: (Vec & { a?: number; s?: number })[], m: THREE.Material) => {
      if (!list.length) return;
      const o = new THREE.InstancedMesh(geometry(name), m, list.length);
      list.forEach((p, i) => { dummy.position.set(p.x, 0, p.z); dummy.rotation.y = p.a ?? i * 2.4; dummy.scale.setScalar(p.s ?? 1); dummy.updateMatrix(); o.setMatrixAt(i, dummy.matrix); });
      o.castShadow = o.receiveShadow = true;
      o.computeBoundingSphere();
      group!.add(o);
    };
    // Peñascos a lo largo de la pared: grandes al fondo, bajos en el lado de la cámara. Y guijarros por el suelo.
    const n2 = noise(land.seed ^ 311), walls: (Vec & { a: number; s: number })[][] = [[], [], []], small: (Vec & { a: number; s: number })[][] = [[], [], []];
    for (const b of [den.rooms.reduce((o, q) => ({ x0: Math.min(o.x0, q.x - q.r), x1: Math.max(o.x1, q.x + q.r), z0: Math.min(o.z0, q.z - q.r), z1: Math.max(o.z1, q.z + q.r) }), { x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9 })])
      for (let u = b.x0 - 3; u < b.x1 + 3; u += 1.15) for (let v = b.z0 - 3; v < b.z1 + 3; v += 1.15) {
        const k1 = n2(u * 3.1, v * 3.1), k2 = n2(u * 2.7 + 50, v * 2.9), x = u + (k1 - 0.5) * 0.9, z = v + (k2 - 0.5) * 0.9, d = land.shore(x, z), kind = Math.floor(k1 * 97) % 3;
        if (d > -1.35 && d < -0.45) {
          const gx = land.shore(x + 0.8, z) - land.shore(x - 0.8, z), gz = land.shore(x, z + 0.8) - land.shore(x, z - 0.8), back = (gx + gz) / (Math.hypot(gx, gz) || 1);
          if (back > 0.1) walls[kind].push({ x, z, a: k2 * 20, s: 0.95 + k1 * 0.75 }); else if (k2 > 0.42) walls[kind].push({ x, z, a: k2 * 20, s: 0.3 + k1 * 0.25 });
        } else if (d > 0.15 && Math.floor(k2 * 1000) % 100 < (d < 1.6 ? 20 : 5)) small[kind].push({ x, z, a: k1 * 20, s: 0.07 + (Math.floor(k1 * 1000) % 10) * 0.016 });
      }
    walls.forEach((l, i) => put(`pena${i + 1}`, l, boulder));
    small.forEach((l, i) => put(`pena${i + 1}`, l, boulder));
    boulder.color.set(SHADE[den.i]);
    put('estalagmita', den.rocks.map((o) => ({ ...o, s: o.r / 0.75 })), stone);
    put('brasero', den.fires, materialOf('brasero', mat));
    put(CAVES[den.i].decor, den.decor.map((o) => ({ ...o, a: o.a + Math.PI / 2 })), mat);
    // Cristales al pie de las paredes: dan color sin ser luces.
    const n = noise(land.seed ^ 77), gems: (Vec & { a: number; s: number })[] = [];
    den.rooms.forEach((o, k) => { for (let i = 0; i < 7; i++) { const a = n(k * 9.1, i * 5.3) * 14, d = o.r + 2, p = { x: o.x + Math.sin(a) * d, z: o.z + Math.cos(a) * d }; for (let t = 0; t < 30 && land.shore(p.x, p.z) < 0.2; t++) { p.x -= Math.sin(a) * 0.2; p.z -= Math.cos(a) * 0.2; } if (land.shore(p.x, p.z) < 0.7) gems.push({ ...p, a, s: 0.6 + n(i * 3.7, k * 4.1) * 0.7 }); } });
    put('cristal', gems, mat);
    group.add(exit(den.rooms[0]), night, way = exit(last));
    night.position.set(den.rooms[0].x, -0.6, den.rooms[0].z);
    stage.scene.add(group);
    stage.setFires('gruta', den.fires.map((o) => ({ x: o.x, y: 1.3, z: o.z, size: 0.85 })));
  }
  return {
    /** Dice si se está bajo tierra. */
    update(land: Land, me: Vec | undefined): boolean {
      const i = me ? caveAt(me) : -1, den = land.dens[i];
      if (!den) { clear(); return false; }
      if (den !== drawn) build(land, den);
      night.position.set(me!.x, -0.6, me!.z);
      way!.visible = land.caves[i].at > 0;
      return true;
    },
  };
}
