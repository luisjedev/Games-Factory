// El claro: suelo, calzada, ruinas, bosque, fuego, luz, cámara isométrica y acabado de imagen.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { geometry } from './actors.ts';
import { NOISE, bump, leafMaterial, lifeMaterial, wind } from './material.ts';
import { ARENA, rand, type Obstacle } from './sim.ts';

type Place = { x: number; z: number; s: number; r: number; y?: number };
const PLOT = 14;
const MASK = 512, SPAN = 80; // máscara del suelo: píxeles y metros que cubre

/** Ruido de valor suave y repetible para repartir claros, tierra y calzada. */
function noise(seed: number) {
  const h = (x: number, y: number) => {
    let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1274126177);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const one = (x: number, y: number) => {
    const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
    return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v;
  };
  return (x: number, y: number) => one(x, y) * 0.55 + one(x * 2.1 + 9, y * 2.1) * 0.3 + one(x * 4.3, y * 4.3 + 5) * 0.15;
}
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const GROUND = /* glsl */`${NOISE}
  float gn(vec2 p){ return noise(vec3(p + 200.0, 3.7)); }
  // Cada octava va girada: alineadas, el ruido de valor enseña su cuadrícula.
  float grain(vec2 p){ return gn(p * 2.3) * 0.5 + gn(mat2(0.80, 0.60, -0.60, 0.80) * p * 5.7) * 0.32 + gn(mat2(0.28, 0.96, -0.96, 0.28) * p * 13.0) * 0.18; }`;

function groundMaterial(mask: THREE.Texture) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.96 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uMask = { value: mask };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vG;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = position.xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vG; uniform sampler2D uMask; ${GROUND}`)
      .replace('#include <color_fragment>', `
        vec2 mk = texture2D(uMask, vG / ${SPAN.toFixed(1)} + 0.5).rg;
        float gr = grain(vG), bare = smoothstep(0.32, 0.62, mk.r + (gr - 0.5) * 0.45);
        vec3 grass = mix(vec3(0.052, 0.068, 0.020), vec3(0.115, 0.128, 0.040), gn(vG * 0.5) * 0.6 + gr * 0.5);
        vec3 dirt = mix(vec3(0.135, 0.088, 0.052), vec3(0.265, 0.185, 0.112), gr * 0.75 + gn(vG * 0.7) * 0.35);
        float grit = smoothstep(0.80, 0.86, gn(vG * 11.0));
        dirt = mix(dirt, vec3(0.36, 0.30, 0.22), grit * 0.55);
        dirt = mix(dirt, vec3(0.10, 0.068, 0.042), mk.g * 0.55); // tierra oscura entre las losas
        diffuseColor.rgb = mix(grass, dirt, bare);`)
      .replace('#include <normal_fragment_maps>', `
        ${bump('grain', 'vG', '0.10')}`);
  };
  return m;
}

const flameMaterial = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: wind.uTime, uSeed: { value: 0 } },
  vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `varying vec2 vU; uniform float uTime, uSeed; ${GROUND}
    void main(){
      vec2 p = vec2((vU.x - 0.5) * 2.0, vU.y);
      float t = uTime * 1.7 + uSeed;
      p.x += (gn(vec2(p.y * 2.6 - t * 1.5, t * 0.6)) - 0.5) * 0.85 * p.y;
      float n = gn(vec2(p.x * 2.4 + uSeed, p.y * 2.2 - t * 1.9)) * 0.6 + gn(vec2(p.x * 5.0, p.y * 4.4 - t * 3.1)) * 0.4;
      float body = (1.0 - abs(p.x) / (0.80 * pow(1.0 - p.y, 0.55) + 0.02)) * smoothstep(0.0, 0.1, p.y);
      float f = clamp(body * 1.4 - p.y * 0.5 - (1.0 - n) * 1.25 + 0.42, 0.0, 1.0);
      vec3 c = mix(vec3(1.0, 0.13, 0.015), vec3(1.0, 0.5, 0.09), smoothstep(0.05, 0.45, f));
      c = mix(c, vec3(1.0, 0.9, 0.5), smoothstep(0.55, 1.0, f));
      gl_FragColor = vec4(c * 1.25, smoothstep(0.0, 0.3, f) * 0.85);
    }`,
});

/** Último pase: viñeta suave, sombras frías y luces cálidas. */
const GRADE = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `varying vec2 vU; uniform sampler2D tDiffuse;
    void main(){
      vec3 c = texture2D(tDiffuse, vU).rgb;
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(vec3(l), c, 1.1);
      c += mix(vec3(-0.006, 0.002, 0.026), vec3(0.018, 0.006, -0.014), smoothstep(0.1, 0.75, l));
      vec2 q = vU - 0.5;
      c *= 1.0 - smoothstep(0.32, 0.95, length(q * vec2(1.05, 1.0))) * 0.55;
      gl_FragColor = vec4(c, 1.0);
    }`,
};

/** Calzada romana: un Voronoi de losas irregulares, con junta y canto redondeado, en una sola geometría. */
function paving(sites: { x: number; z: number; on: boolean; tone: number; tilt: number }[]) {
  const pos: number[] = [], col: number[] = [], uv: number[] = [], idx: number[] = [];
  for (const s of sites) {
    if (!s.on) continue;
    let poly: [number, number][] = [[-2, -2], [2, -2], [2, 2], [-2, 2]];
    for (const o of sites) {
      const dx = o.x - s.x, dz = o.z - s.z, d = Math.hypot(dx, dz);
      if (o === s || d > 3) continue;
      const side = (p: [number, number]) => (p[0] * dx + p[1] * dz) / d - (d / 2 - 0.035); // la junta sale de recortar un poco de más
      const cut: [number, number][] = [];
      poly.forEach((p, i) => {
        const q = poly[(i + 1) % poly.length], a = side(p), b = side(q);
        if (a <= 0) cut.push(p);
        if (a * b < 0) cut.push([p[0] + ((q[0] - p[0]) * a) / (a - b), p[1] + ((q[1] - p[1]) * a) / (a - b)]);
      });
      poly = cut;
    }
    if (poly.length < 3) continue;
    for (let k = 0; k < 2; k++) poly = poly.flatMap((p, i) => { // esquinas gastadas
      const q = poly[(i + 1) % poly.length], c = k ? 0.25 : 0.16;
      return [[p[0] + (q[0] - p[0]) * c, p[1] + (q[1] - p[1]) * c], [q[0] + (p[0] - q[0]) * c, q[1] + (p[1] - q[1]) * c]] as [number, number][];
    });
    const n = poly.length, first = pos.length / 3;
    for (const [k, y, dark] of [[1, -0.07, 0.35], [0.985, -0.005, 0.7], [0.94, 0.018, 1], [0, 0.022, 1]]) for (const [x, z] of poly) {
      pos.push(s.x + x * k, y + x * k * s.tilt + z * k * s.tilt * 0.6, s.z + z * k);
      col.push(0.265 * s.tone * dark, (0.24 + s.tilt * 0.6) * s.tone * dark, (0.215 + s.tilt * 0.9) * s.tone * dark);
      uv.push(0, 1);
    }
    for (let r = 0; r < 3; r++) for (let i = 0; i < n; i++) {
      const a = first + r * n + i, b = first + r * n + ((i + 1) % n);
      idx.push(a, a + n, b, b, a + n, b + n);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export type Stage = ReturnType<typeof createStage>;

/** Hay que llamarla con los modelos ya cargados. */
export function createStage(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({ canvas, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.info.autoReset = false; // con posprocesado hay varios dibujos por fotograma
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#141b24');
  scene.fog = new THREE.Fog('#2a3040', 34, 72);
  const camera = new THREE.PerspectiveCamera(26, 1, 8, 110);

  // Cielo de atardecer solo para los reflejos del metal.
  {
    const sky = new THREE.Scene();
    sky.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 vP; void main(){ vec3 d = normalize(vP);
        vec3 c = mix(vec3(1.0, 0.52, 0.24), vec3(0.20, 0.28, 0.50), smoothstep(-0.05, 0.6, d.y));
        c = mix(vec3(0.10, 0.075, 0.05), c, smoothstep(-0.12, 0.02, d.y));
        c += vec3(9.0, 5.2, 2.4) * pow(max(dot(d, normalize(vec3(-0.62, 0.6, 0.25))), 0.0), 60.0);
        gl_FragColor = vec4(c, 1.0); }`,
    })));
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(sky, 0.02).texture;
    scene.environmentIntensity = 0.6;
    pmrem.dispose();
  }
  scene.add(new THREE.HemisphereLight('#8ea6dc', '#54402e', 0.95));
  const sun = new THREE.DirectionalLight('#ffb56b', 4.1); // atardecer rasante
  sun.position.set(-24, 25, 8);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -27, right: 27, top: 24, bottom: -24, near: 1, far: 78 });
  sun.shadow.mapSize.set(3072, 3072);
  sun.shadow.normalBias = 0.035;
  sun.shadow.radius = 2.5;
  scene.add(sun);

  const maskData = new Uint8Array(MASK * MASK * 4);
  const mask = new THREE.DataTexture(maskData, MASK, MASK);
  mask.magFilter = mask.minFilter = THREE.LinearFilter;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(160, 160).rotateX(-Math.PI / 2), groundMaterial(mask));
  ground.receiveShadow = true;
  scene.add(ground);

  const stone = lifeMaterial('#ffffff', 0.1, true), leaves = leafMaterial(), grass = leafMaterial(1);
  const flames: { mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; light: THREE.PointLight; seed: number }[] = [];
  let ruins = new THREE.Group(), road3d: THREE.Mesh | undefined;
  scene.add(ruins);
  const dummy = new THREE.Object3D(), tint = new THREE.Color();

  /** Reparte las copias en parcelas: three.js descarta enteras las que quedan fuera de la cámara o de la sombra. */
  function instanced(name: string, all: Place[], material: THREE.Material, shadow = true, vary = 0.22) {
    const plots = new Map<string, Place[]>();
    for (const p of all) {
      const key = `${Math.floor(p.x / PLOT)}|${Math.floor(p.z / PLOT)}`;
      if (!plots.has(key)) plots.set(key, []);
      plots.get(key)!.push(p);
    }
    for (const places of plots.values()) plot(name, places, material, shadow, vary);
  }
  function plot(name: string, places: Place[], material: THREE.Material, shadow: boolean, vary: number) {
    const m = new THREE.InstancedMesh(geometry(name), material, places.length);
    places.forEach((p, i) => {
      dummy.position.set(p.x, p.y ?? 0, p.z);
      dummy.rotation.y = p.r;
      dummy.scale.setScalar(p.s);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
      const k = (p.r * 7.3) % 1;
      m.setColorAt(i, tint.setRGB(1 - vary / 2 + k * vary, 1 - vary / 2 + k * vary * 0.9, 1 - vary / 2 + ((p.r * 3.1) % 1) * vary * 0.7));
    });
    m.castShadow = shadow;
    m.receiveShadow = true;
    ruins.add(m);
  }

  function setMap(seed: number, obstacles: Obstacle[]) {
    ruins.traverse((o) => { if (o instanceof THREE.InstancedMesh) o.dispose(); }); // las geometrías son de los modelos y se reutilizan
    road3d?.geometry.dispose();
    scene.remove(ruins);
    ruins = new THREE.Group();
    scene.add(ruins);
    flames.length = 0;
    const s = { rng: seed ^ 0xf0e57 }, n = noise(seed);

    // --- Suelo: calzada en cruz con una plaza en el centro, tierra pisada y hierba ---
    const road = (x: number, z: number) => {
      const w = (n(x * 0.35 + 40, z * 0.35) - 0.5) * 2.4, d = Math.hypot(x, z);
      return Math.max(1 - smooth(1.5, 2.7, Math.min(Math.abs(x), Math.abs(z)) + w), 1 - smooth(4.4, 6, d + w)) * (1 - smooth(20, 32, d));
    };
    const bare = (x: number, z: number) => {
      const d = Math.hypot(x, z);
      return Math.min(1, Math.max(road(x, z) * 0.85, smooth(0.44, 0.68, n(x * 0.13, z * 0.13)) * (1 - smooth(17, 23, d))));
    };
    for (let j = 0; j < MASK; j++) for (let i = 0; i < MASK; i++) {
      const x = ((i + 0.5) / MASK - 0.5) * SPAN, z = ((j + 0.5) / MASK - 0.5) * SPAN;
      maskData.set([bare(x, z) * 255, road(x, z) * 255, 0, 255], (j * MASK + i) * 4);
    }
    mask.needsUpdate = true;

    const paved: { x: number; z: number; on: boolean; tone: number; tilt: number }[] = [];
    for (let row = -26; row <= 26; row++) for (let col = -22; col <= 22; col++) {
      const x = (col + (row & 1) * 0.5) * 1.16 + (rand(s) - 0.5) * 0.62, z = row * 1.0 + (rand(s) - 0.5) * 0.62, k = road(x, z);
      paved.push({ x, z, on: k > 0.5 && rand(s) < 0.6 + k * 0.42, tone: 0.72 + rand(s) * 0.5, tilt: (rand(s) - 0.5) * 0.045 });
    }
    road3d = new THREE.Mesh(paving(paved), stone);
    road3d.receiveShadow = true;
    ruins.add(road3d);
    const slabs = paved.filter((p) => p.on);

    // --- Obstáculos de la partida ---
    obstacles.forEach((o, i) => {
      const name = o.kind === 'bloque' ? `caida${(i % 2) + 1}` : i % 3 === 0 ? 'columna' : `columna_rota${(i % 3) + (i % 2)}`;
      const m = new THREE.Mesh(geometry(name), stone);
      m.position.set(o.x, 0, o.z);
      m.rotation.y = o.kind === 'columna' ? Math.floor(rand(s) * 4) * (Math.PI / 2) + (rand(s) - 0.5) * 0.3 : rand(s) * 6;
      m.castShadow = m.receiveShadow = true;
      ruins.add(m);
    });
    const blocked = (x: number, z: number, r: number) => obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + r);

    // --- Fondo: un arco y columnas al otro lado del claro, y el bosque ---
    const placed: { x: number; z: number; d: number }[] = [];
    const back = (name: string, x: number, z: number, r: number, d: number) => {
      const m = new THREE.Mesh(geometry(name), stone);
      m.position.set(x, 0, z);
      m.rotation.y = r;
      m.castShadow = m.receiveShadow = true;
      ruins.add(m);
      placed.push({ x, z, d });
    };
    back('arco_ruina', -(ARENA + 2.5), 0.3, 0, 3.2);
    back('arco_ruina', 0.3, -(ARENA + 2.5), -Math.PI / 2, 3.2);
    [[-21.8, -4.6, 'columna'], [-21.2, 5.2, 'columna_rota2'], [-4.6, -21.6, 'columna_rota1'], [5.2, -21.4, 'columna'], [-15.8, -15.5, 'columna_rota3'], [22, -3.6, 'caida1'], [3.4, 22, 'columna_rota3'], [-3.6, 21.8, 'caida2']]
      .forEach(([x, z, k]) => back(k as string, x as number, z as number, 0.1, 1.7));

    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2 + 0.22, x = Math.sin(a) * (ARENA + 0.4), z = Math.cos(a) * (ARENA + 0.4);
      placed.push({ x, z, d: 2 });
      const bowl = new THREE.Mesh(geometry('brasero'), stone);
      bowl.position.set(x, 0, z);
      bowl.castShadow = true;
      const flame = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.75), flameMaterial());
      flame.position.set(x, 2.2, z);
      flame.material.uniforms.uSeed.value = i * 13.7;
      const light = new THREE.PointLight('#ff7a2c', 42, 15, 1.7);
      light.position.set(x * 0.96, 2.5, z * 0.96);
      ruins.add(bowl, flame, light);
      flames.push({ mesh: flame, light, seed: i * 2 });
    }

    const plants: Record<string, Place[]> = {};
    const plant = (name: string, p: Place) => (plants[name] ??= []).push(p);
    for (let i = 0; i < 1800; i++) {
      const a = rand(s) * Math.PI * 2, r = ARENA + 1.4 + Math.pow(rand(s), 1.5) * 25, x = Math.sin(a) * r, z = Math.cos(a) * r;
      // Por el lado de la cámara solo hay matas: un árbol ahí taparía la pelea.
      const near = (x + z) * Math.SQRT1_2 > 2 && r < ARENA + 26;
      if (road(x, z) > 0.3 && r < ARENA + 8) continue;
      const k = rand(s), kind = near || k > 0.72 ? 'mata' : k < 0.36 ? 'cipres' : 'olivo';
      const gap = kind === 'mata' ? (near ? 1.5 : 1.2) : 2.3;
      if (placed.some((p) => Math.hypot(p.x - x, p.z - z) < Math.max(gap, p.d))) continue;
      placed.push({ x, z, d: gap });
      plant(`${kind}${1 + Math.floor(rand(s) * 2)}`, { x, z, s: kind === 'mata' ? 0.8 + rand(s) * 0.7 : 0.8 + rand(s) * 0.4, r: rand(s) * 6.28 });
    }
    for (const [name, list] of Object.entries(plants)) instanced(name, list, leaves);

    // --- Hierba, flores y restos dentro del claro ---
    const scatter = (count: number, radius: number, ok: (x: number, z: number) => boolean, size: number) => {
      const out: Place[] = [];
      for (let i = 0; i < count; i++) {
        const a = rand(s) * 6.283, d = Math.sqrt(rand(s)) * radius, x = Math.sin(a) * d, z = Math.cos(a) * d, r = rand(s) * 6.28, k = size * (0.75 + rand(s) * 0.55);
        if (ok(x, z)) out.push({ x, z, r, s: k });
      }
      return out;
    };
    const onSlab = (x: number, z: number) => slabs.some((p) => Math.hypot(p.x - x, p.z - z) < 0.5);
    const lush = (x: number, z: number) => bare(x, z) < 0.35 + (n(x * 0.8, z * 0.8) - 0.5) * 0.9 && !blocked(x, z, -0.05);
    for (let i = 0; i < 3; i++) instanced(`hierba${i + 1}`, scatter(5200, 32, (x, z) => lush(x, z) && !onSlab(x, z), 1.05), grass, false, 0.35);
    // Entre las losas también asoma.
    instanced('hierba1', scatter(1400, 24, (x, z) => road(x, z) > 0.4 && !onSlab(x, z), 0.6), grass, false, 0.3);
    instanced('amapola', scatter(1300, 26, (x, z) => bare(x, z) < 0.25 && n(x * 0.3 + 7, z * 0.3) > 0.62, 1), grass, false, 0.1);
    instanced('lavanda', scatter(420, 25, (x, z) => bare(x, z) < 0.3 && n(x * 0.24, z * 0.24 + 31) > 0.66 && !blocked(x, z, 0.4), 0.95), grass, true, 0.15);
    for (let i = 0; i < 3; i++) instanced(`piedra${i + 1}`, scatter([90, 90, 22][i], 24, (x, z) => !onSlab(x, z) && !blocked(x, z, 0.3), [0.55, 0.6, 0.8][i]), stone, true, 0.3);
    const pots = obstacles.filter((o) => o.kind === 'columna').flatMap((o, i) => (i % 2 ? [] : [{ x: o.x + 0.98, z: o.z + 0.55 - (i % 4) * 0.5, s: 0.95, r: i, y: 0 }]));
    instanced('anfora', pots.filter((_, i) => i % 2 === 0), stone, true, 0.1);
    instanced('anfora_rota', pots.filter((_, i) => i % 2 === 1), stone, true, 0.1);
  }

  // --- Motas de polvo y luciérnagas ---
  const DUST = 130, dustPos = new Float32Array(DUST * 3), dustSeed = new Float32Array(DUST);
  for (let i = 0; i < DUST; i++) { dustPos.set([Math.random() * 40 - 20, 0.4 + Math.random() * 3.5, Math.random() * 40 - 20], i * 3); dustSeed[i] = Math.random() * 100; }
  const dust = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(dustPos, 3)).setAttribute('seed', new THREE.BufferAttribute(dustSeed, 1)), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: wind.uTime, uScale: { value: 1 } },
    vertexShader: `attribute float seed; uniform float uTime, uScale; varying float vA;
      void main(){ vec3 p = position + vec3(sin(uTime * 0.3 + seed), sin(uTime * 0.5 + seed * 1.7) * 0.4, cos(uTime * 0.27 + seed)) * 1.3;
        vA = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTime * 1.3 + seed * 3.0), 3.0);
        vec4 v = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * v; gl_PointSize = uScale * 150.0 / -v.z; }`,
    fragmentShader: 'varying float vA; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vec3(1.0, 0.66, 0.3) * 1.5, pow(max(0.0, 1.0 - d), 2.5) * vA); }',
  }));
  dust.frustumCulled = false;
  scene.add(dust);

  // --- Acabado ---
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 2 }));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.42, 0.55, 1.0);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  composer.addPass(new ShaderPass(GRADE));

  let ratio = Math.min(devicePixelRatio, 1.5);
  function resize() {
    renderer.setPixelRatio(ratio);
    renderer.setSize(innerWidth, innerHeight, false);
    composer.setPixelRatio(ratio);
    composer.setSize(innerWidth, innerHeight);
    bloom.setSize((innerWidth * ratio) / 2, (innerHeight * ratio) / 2); // el resplandor es borroso: a media resolución se ve igual
    (dust.material as THREE.ShaderMaterial).uniforms.uScale.value = ratio * (innerHeight / 720);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);
  resize();

  const focus = new THREE.Vector3(), goal = new THREE.Vector3(), kick = new THREE.Vector3();
  const OFFSET = new THREE.Vector3(1, 1.28, 1).normalize();
  let shake = 0, distance = 28;
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.8), hit = new THREE.Vector3(), ndc = new THREE.Vector2();
  let slow = 0;
  return {
    renderer, scene, camera, setMap,
    render() { renderer.info.reset(); composer.render(); },
    /** Si el equipo no llega a 60, baja la resolución una vez que la lentitud es sostenida. */
    watch(dt: number) {
      slow += (Math.min(dt, 0.05) - slow) * 0.01;
      if (slow > 0.0215 && ratio > 0.6) { ratio = Math.max(0.6, ratio - 0.25); slow = 0.012; resize(); }
    },
    shake(n: number) { shake = Math.min(0.4, Math.max(shake, n)); },
    /** Empujón de la cámara en la dirección del golpe. */
    kick(a: number, n: number) { kick.set(Math.sin(a) * n, 0, Math.cos(a) * n); },
    /** Punto del suelo bajo un píxel, a la altura del pecho. */
    pick(x: number, y: number) {
      ray.setFromCamera(ndc.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), camera);
      return ray.ray.intersectPlane(plane, hit);
    },
    follow(x: number, z: number, dt: number, snap = false, far = 28) {
      goal.set(x, 0.8, z);
      focus.lerp(goal, snap ? 1 : 1 - Math.exp(-dt * 8));
      distance += (far - distance) * (snap ? 1 : 1 - Math.exp(-dt * 3));
      shake *= Math.exp(-dt * 11);
      kick.multiplyScalar(Math.exp(-dt * 13));
      const t = performance.now() / 1000;
      camera.position.copy(focus).add(kick).addScaledVector(OFFSET, distance);
      camera.lookAt(hit.copy(focus).add(kick));
      camera.position.x += Math.sin(t * 71) * shake;
      camera.position.y += Math.sin(t * 83) * shake;
    },
    animate(t: number) {
      wind.uTime.value = t;
      flames.forEach(({ mesh, light, seed }) => {
        mesh.quaternion.copy(camera.quaternion);
        light.intensity = 42 * (0.86 + Math.sin(t * 11 + seed) * 0.09 + Math.sin(t * 23 + seed * 3) * 0.07);
      });
    },
    /** Lugares de los que salen pavesas. */
    get fires() { return flames.map((f) => f.mesh.position); },
  };
}
