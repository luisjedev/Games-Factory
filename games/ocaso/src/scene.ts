// El claro: suelo, ruinas, bosque, antorchas, luz y cámara isométrica.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ARENA, rand, type Obstacle } from './sim.ts';

export type Part = { g: THREE.BufferGeometry; c: string; p?: [number, number, number]; r?: [number, number, number]; s?: [number, number, number] };

/** Junta piezas simples en una sola geometría con color por vértice. */
export function build(parts: Part[]): THREE.BufferGeometry {
  const m = new THREE.Matrix4(), q = new THREE.Quaternion();
  return mergeGeometries(parts.map(({ g, c, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1] }) => {
    const out = g.index ? g.toNonIndexed() : g.clone();
    out.deleteAttribute('uv');
    out.applyMatrix4(m.compose(new THREE.Vector3(...p), q.setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...s)));
    const color = new THREE.Color(c), n = out.attributes.position.count, data = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) color.toArray(data, i * 3);
    out.setAttribute('color', new THREE.BufferAttribute(data, 3));
    return out;
  }))!;
}
const box = new THREE.BoxGeometry(1, 1, 1);
const MARBLE = '#cfc3ab', MARBLE_DARK = '#a0947f', MOSS = '#5f7340';

function column(height: number, broken: boolean) {
  const drum = new THREE.CylinderGeometry(0.46, 0.52, 1, 14);
  return build([
    { g: box, c: MARBLE_DARK, p: [0, 0.14, 0], s: [1.4, 0.28, 1.4] },
    { g: new THREE.CylinderGeometry(0.62, 0.66, 0.2, 14), c: MARBLE, p: [0, 0.38, 0] },
    { g: drum, c: MARBLE, p: [0, 0.48 + height / 2, 0], s: [1, height, 1] },
    ...(broken
      ? [{ g: new THREE.DodecahedronGeometry(0.47), c: MARBLE_DARK, p: [0.05, 0.42 + height, 0] as [number, number, number], s: [0.95, 0.5, 0.95] as [number, number, number] }]
      : [
          { g: new THREE.CylinderGeometry(0.68, 0.48, 0.25, 14), c: MARBLE, p: [0, 0.6 + height, 0] as [number, number, number] },
          { g: box, c: MARBLE_DARK, p: [0, 0.82 + height, 0] as [number, number, number], s: [1.4, 0.2, 1.4] as [number, number, number] },
        ]),
    { g: new THREE.IcosahedronGeometry(0.4, 1), c: MOSS, p: [0.5, 0.2, 0.35], s: [1, 0.5, 0.8] },
  ]);
}
const fallen = () => build([
  { g: new THREE.CylinderGeometry(0.5, 0.5, 1.9, 14), c: MARBLE, p: [0, 0.48, 0], r: [0, 0.4, Math.PI / 2] },
  { g: box, c: MARBLE_DARK, p: [0.35, 0.3, 0.75], r: [0.15, 0.7, 0.1], s: [0.8, 0.6, 0.6] },
  { g: new THREE.IcosahedronGeometry(0.5, 1), c: MOSS, p: [-0.4, 0.12, -0.5], s: [1.1, 0.5, 0.8] },
]);
const cypress = () => build([
  { g: new THREE.CylinderGeometry(0.14, 0.2, 0.8, 7), c: '#5b4030', p: [0, 0.4, 0] },
  { g: new THREE.SphereGeometry(0.85, 9, 9), c: '#2c4b35', p: [0, 2.6, 0], s: [0.95, 2.5, 0.95] },
  { g: new THREE.SphereGeometry(0.6, 8, 8), c: '#3a6142', p: [0.2, 3.2, 0.15], s: [0.9, 2.5, 0.9] },
]);
const olive = () => build([
  { g: new THREE.CylinderGeometry(0.16, 0.34, 1.7, 7), c: '#6a5140', p: [0, 0.8, 0], r: [0.1, 0, 0.14] },
  { g: new THREE.IcosahedronGeometry(1.15, 1), c: '#6f8452', p: [-0.2, 2.3, 0], s: [1.15, 0.8, 1.1] },
  { g: new THREE.IcosahedronGeometry(0.85, 1), c: '#87995f', p: [0.7, 2.7, 0.35], s: [1, 0.75, 1] },
  { g: new THREE.IcosahedronGeometry(0.75, 1), c: '#5c7048', p: [-0.8, 2.75, -0.45] },
]);
const bush = () => build([
  { g: new THREE.IcosahedronGeometry(0.6, 1), c: '#4d6a3b', p: [0, 0.3, 0], s: [1.2, 0.8, 1] },
  { g: new THREE.IcosahedronGeometry(0.42, 1), c: '#6d8a4a', p: [0.45, 0.35, 0.3] },
]);

function groundMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: 1 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vG;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = (modelMatrix * vec4(position, 1.0)).xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vG;
      float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }`)
      .replace('#include <color_fragment>', `
        float d = length(vG), big = n(vG * 0.22), mid = n(vG * 0.9 + 7.0), fine = n(vG * 4.0);
        vec3 grass = mix(vec3(0.13,0.20,0.075), vec3(0.24,0.29,0.11), big * 0.7 + fine * 0.3);
        vec3 dirt = mix(vec3(0.185,0.155,0.10), vec3(0.275,0.235,0.155), mid * 0.6 + fine * 0.4);
        // Calzada romana en cruz, medio comida por la hierba.
        vec2 g = vG * 0.72; g.x += step(1.0, mod(floor(g.y), 2.0)) * 0.5;
        vec2 c = abs(fract(g) - 0.5);
        float slab = 1.0 - smoothstep(0.40, 0.46, max(c.x, c.y));
        float road = 1.0 - smoothstep(1.6, 2.6, min(abs(vG.x), abs(vG.y)) + (mid - 0.5) * 2.2);
        float plaza = 1.0 - smoothstep(4.2, 5.6, d + (mid - 0.5) * 2.5);
        float paved = max(road * step(0.38, h(floor(g))), plaza * step(0.12, h(floor(g))));
        float bare = smoothstep(0.42, 0.7, big + (fine - 0.5) * 0.25 + road * 0.25 + plaza * 0.4);
        vec3 col = mix(grass, dirt, bare * (1.0 - smoothstep(16.0, 21.0, d)));
        vec3 stone = vec3(0.40,0.36,0.29) * (0.72 + 0.36 * h(floor(g) + 3.0)) * (0.88 + 0.2 * fine);
        diffuseColor.rgb = mix(col, stone, slab * paved);`);
  };
  return m;
}

export type Stage = ReturnType<typeof createStage>;

export function createStage(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#1a2330');
  scene.fog = new THREE.Fog('#1a2330', 46, 78);
  const camera = new THREE.PerspectiveCamera(26, 1, 10, 120);

  scene.add(new THREE.HemisphereLight('#8fa9e0', '#4a3a2c', 1.35));
  const sun = new THREE.DirectionalLight('#ffbd78', 3.3); // atardecer rasante
  sun.position.set(-22, 26, 8);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -27, right: 27, top: 24, bottom: -24, near: 1, far: 75 });
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.04;
  scene.add(sun);

  const ground = new THREE.Mesh(new THREE.CircleGeometry(75, 48).rotateX(-Math.PI / 2), groundMaterial());
  ground.receiveShadow = true;
  scene.add(ground);

  const solid = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true });
  const leaf = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide });
  const flameMat = new THREE.MeshBasicMaterial({ color: '#ffb347', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const flames: { mesh: THREE.Mesh; light: THREE.PointLight }[] = [];
  let ruins = new THREE.Group();
  scene.add(ruins);

  function instanced(geometry: THREE.BufferGeometry, places: { x: number; z: number; s: number; r: number }[], shadow = true, material = solid) {
    const m = new THREE.InstancedMesh(geometry, material, places.length);
    const d = new THREE.Object3D(), tint = new THREE.Color();
    places.forEach((p, i) => {
      d.position.set(p.x, 0, p.z);
      d.rotation.y = p.r;
      d.scale.setScalar(p.s);
      d.updateMatrix();
      m.setMatrixAt(i, d.matrix);
      m.setColorAt(i, tint.setScalar(0.82 + ((p.r * 7) % 1) * 0.3));
    });
    m.castShadow = shadow;
    m.receiveShadow = true;
    ruins.add(m);
  }

  function setMap(seed: number, obstacles: Obstacle[]) {
    ruins.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose();
      if (o instanceof THREE.InstancedMesh) o.dispose();
    });
    scene.remove(ruins);
    ruins = new THREE.Group();
    scene.add(ruins);
    flames.length = 0;
    const s = { rng: seed ^ 0xf0e57 };

    obstacles.forEach((o, i) => {
      const broken = i % 3 !== 0;
      const m = new THREE.Mesh(o.kind === 'bloque' ? fallen() : column(broken ? 0.7 + rand(s) * 0.9 : 2.5, broken), solid);
      m.position.set(o.x, 0, o.z);
      m.rotation.y = rand(s) * 6;
      m.castShadow = m.receiveShadow = true;
      ruins.add(m);
    });

    // Bosque alrededor. Por el lado de la cámara solo hay matas: un árbol ahí taparía la pelea.
    const trees: Record<'cypress' | 'olive' | 'bush', { x: number; z: number; s: number; r: number }[]> = { cypress: [], olive: [], bush: [] };
    const placed: { x: number; z: number; d: number }[] = [];
    for (let i = 0; i < 1500; i++) {
      const a = rand(s) * Math.PI * 2, r = ARENA + 1.2 + Math.pow(rand(s), 1.4) * 34;
      const x = Math.sin(a) * r, z = Math.cos(a) * r;
      const near = (x + z) * Math.SQRT1_2 > 2 && r < ARENA + 24;
      const kind = near ? 'bush' : rand(s) < 0.42 ? 'cypress' : rand(s) < 0.75 ? 'olive' : 'bush';
      const gap = kind === 'bush' ? 1.3 : 2.1;
      if (placed.some((p) => Math.hypot(p.x - x, p.z - z) < Math.max(gap, p.d))) continue;
      placed.push({ x, z, d: gap });
      trees[kind].push({ x, z, s: 0.8 + rand(s) * 0.6, r: rand(s) * 6 });
    }
    instanced(cypress(), trees.cypress);
    instanced(olive(), trees.olive);
    instanced(bush(), trees.bush);

    // Hierba suelta y piedras: rompen el suelo sin estorbar.
    const tuft = build([-0.5, 0, 0.5].map((r, i) => ({ g: new THREE.ConeGeometry(0.05, 0.42, 3), c: ['#5f7a35', '#75893f', '#4d6630'][i], p: [r * 0.22, 0.18, (i % 2) * 0.1] as [number, number, number], r: [0, 0, -r * 0.8] as [number, number, number] })));
    const spots = (n: number, min: number) => Array.from({ length: n }, () => {
      const a = rand(s) * 6.283, d = min + Math.sqrt(rand(s)) * (ARENA + 8 - min);
      return { x: Math.sin(a) * d, z: Math.cos(a) * d, s: 0.6 + rand(s) * 0.8, r: rand(s) * 6 };
    });
    // Normales hacia arriba: la hierba recibe la misma luz que el suelo y no sale negra a contraluz.
    const up = tuft.attributes.normal;
    for (let i = 0; i < up.count; i++) up.setXYZ(i, 0, 1, 0);
    instanced(tuft, spots(1300, 5), false, leaf);
    instanced(build([{ g: new THREE.DodecahedronGeometry(0.2), c: '#94897a', s: [1.2, 0.6, 1] }]), spots(70, 4), false);

    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2, x = Math.sin(a) * (ARENA + 0.4), z = Math.cos(a) * (ARENA + 0.4);
      const bowl = new THREE.Mesh(build([
        { g: new THREE.CylinderGeometry(0.1, 0.22, 1.3, 7), c: '#4a4038', p: [0, 0.65, 0] },
        { g: new THREE.CylinderGeometry(0.48, 0.22, 0.32, 10), c: '#5d4c3b', p: [0, 1.42, 0] },
      ]), solid);
      bowl.position.set(x, 0, z);
      bowl.castShadow = true;
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.95, 7), flameMat);
      flame.position.set(x, 1.95, z);
      const light = new THREE.PointLight('#ff8a3c', 60, 15, 1.8);
      light.position.set(x * 0.95, 2.6, z * 0.95);
      ruins.add(bowl, flame, light);
      flames.push({ mesh: flame, light });
    }
  }

  const focus = new THREE.Vector3(), goal = new THREE.Vector3();
  const OFFSET = new THREE.Vector3(1, 1.32, 1).normalize().multiplyScalar(39);
  let shake = 0;

  function resize() {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);
  resize();

  const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.8), hit = new THREE.Vector3(), ndc = new THREE.Vector2();
  return {
    renderer, scene, camera, setMap,
    shake(n: number) { shake = Math.min(0.5, Math.max(shake, n)); },
    /** Punto del suelo bajo un píxel, a la altura del pecho. */
    pick(x: number, y: number) {
      ray.setFromCamera(ndc.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), camera);
      return ray.ray.intersectPlane(plane, hit);
    },
    follow(x: number, z: number, dt: number, snap = false) {
      // En el borde la cámara se queda un poco corta: enseña más claro y menos bosque.
      goal.set(x * 0.88, 0.8, z * 0.88);
      focus.lerp(goal, snap ? 1 : 1 - Math.exp(-dt * 9));
      shake *= Math.exp(-dt * 11);
      const t = performance.now() / 1000;
      camera.position.copy(focus).add(OFFSET);
      camera.lookAt(focus);
      camera.position.x += Math.sin(t * 71) * shake;
      camera.position.y += Math.sin(t * 83) * shake;
    },
    animate(t: number) {
      flames.forEach(({ mesh, light }, i) => {
        const f = 0.85 + Math.sin(t * 11 + i * 2) * 0.1 + Math.sin(t * 23 + i) * 0.07;
        mesh.scale.set(f, f * 1.1, f);
        light.intensity = 60 * f;
      });
    },
  };
}
