// Todo lo vivo se dibuja por instancias y se anima en el shader de vértices.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { SPECIES, type Animal, type Fauna } from './fauna.ts';
import { GRID, RADIUS, SIZE, height, reefness, smooth, noise, type Decor, type World } from './world.ts';
import { CAUSTICS, shared } from './water.ts';
import type { Shell } from './game.ts';
import peces from './assets/peces.glb?url';
import animales from './assets/animales.glb?url';
import arrecife from './assets/arrecife.glb?url';
import conchas from './assets/conchas.glb?url';

export type Models = Map<string, THREE.BufferGeometry>;

export async function loadModels(): Promise<Models> {
  const loader = new GLTFLoader();
  const files = await Promise.all([peces, animales, arrecife, conchas].map((url) => loader.loadAsync(url)));
  const models: Models = new Map();
  for (const { scene } of files) scene.traverse((o) => {
    if (o instanceof THREE.Mesh) models.set(o.name, o.geometry);
  });
  return models;
}

/** Textura gris que se repite sin costuras. `tile(f)` es ruido de frecuencia f, también repetible. */
function tileable(value: (tile: (f: number) => number, u: number, v: number) => number) {
  const N = 512, data = new Uint8Array(N * N * 4);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u = i / N, v = j / N;
    const tile = (f: number) => {
      const n = (a: number, b: number) => noise(a * f + 50, b * f + 50);
      return n(u, v) * (1 - u) * (1 - v) + n(u - 1, v) * u * (1 - v) + n(u, v - 1) * (1 - u) * v + n(u - 1, v - 1) * u * v;
    };
    const c = value(tile, u, v);
    data.set([c, c, c, 255], (j * N + i) * 4);
  }
  const texture = new THREE.DataTexture(data, N, N);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}
/** Pólipos y poros para corales y rocas. */
const grainTexture = tileable((tile) => 128 + 95 * (1 - 3 * Math.abs(tile(34))) * 0.6 + tile(9) * 70 + tile(80) * 40);

// --- Movimiento ---
// `weight` es el peso pintado en Blender (0 fijo, 1 punta). `aAnim` = fase, amplitud y curvatura de cada animal.
// H es la x del morro y L el largo del modelo.
const BODY = `float s = clamp((H - position.x) / L, 0.0, 1.0);`;
const FIN = `transformed += weight * vec3(-0.05 * cos(aAnim.x * 0.9), 0.07 * sin(aAnim.x * 0.9), sign(position.z) * 0.09 * sin(aAnim.x * 0.9 + 0.8)) * L;`;
const TENTACLES = `transformed.xz += weight * vec2(sin(aAnim.x * 0.8 - weight * 4.0 + position.x * 5.0), cos(aAnim.x * 0.7 - weight * 4.5 + position.z * 5.0)) * 0.22;`;
const MOTION = {
  none: '',
  fish: `${BODY} transformed.z += L * (aAnim.y * (0.015 + 0.15 * s * s) * sin(aAnim.x - s * 3.4) + aAnim.z * s * s); ${FIN}`,
  whale: `${BODY} transformed.y += L * 0.11 * (s * s * sin(aAnim.x - s * 2.4) - 0.12 * sin(aAnim.x)); transformed.z += L * aAnim.z * s * s;
    transformed.y += weight * L * 0.05 * sin(aAnim.x * 0.5);`,
  wings: `transformed.y += L * (weight * 0.24 * sin(aAnim.x - weight * 1.3) - 0.02 * sin(aAnim.x)); transformed.x += L * weight * 0.05 * cos(aAnim.x);`,
  ripple: `transformed.y += L * weight * 0.10 * sin(aAnim.x * 1.6 + position.x * 5.0);`,
  jelly: `float open = sin(aAnim.x); if (weight < 0.01) transformed.xz *= 1.0 + 0.13 * open * smoothstep(0.65, -0.1, position.y);
    transformed.y += 0.09 * open; ${TENTACLES}`,
  float: `transformed.y += 0.05 * sin(aAnim.x * 0.6); transformed += weight * vec3(0.0, 0.0, 0.05 * sin(aAnim.x * 8.0 + position.y * 20.0));
    transformed.x += 0.12 * smoothstep(-0.1, -0.7, position.y) * sin(aAnim.x * 0.5);`,
  legs: `transformed.y += weight * max(0.0, 0.16 * sin(aAnim.x + position.x * 14.0 + sign(position.z) * 1.6)); transformed.y += 0.02 * abs(sin(aAnim.x));`,
  octopus: `float arm = atan(position.z, position.x); transformed.y += weight * 0.16 * (1.0 + sin(uTime * 1.3 + arm * 3.0));
    transformed.xz += weight * 0.12 * vec2(sin(uTime * 0.9 + arm * 2.0), cos(uTime * 0.8 + arm * 2.0));
    transformed *= 1.0 + 0.025 * sin(uTime * 1.7) * step(0.75, position.y);`,
};
/** Plantas: corriente y roce del jugador, calculados en el mundo y devueltos al espacio de la instancia. */
const plant = (sway: number, reach: number) => `
  vec3 root = instanceMatrix[3].xyz; mat3 basis = mat3(instanceMatrix);
  float w = pow(weight, 1.4);
  vec3 push = vec3(sin(uTime * 0.9 + root.x * 0.13 + weight * 2.2), 0.0, cos(uTime * 0.7 + root.z * 0.15 + weight * 1.8)) * ${sway.toFixed(3)} * w;
  vec3 away = (instanceMatrix * vec4(position, 1.0)).xyz - uPlayer;
  float touch = smoothstep(${reach.toFixed(2)}, 0.0, length(away));
  push += normalize(away + 0.001) * touch * ${(reach * 0.5).toFixed(2)} * min(1.0, weight * 2.0);
  transformed += (push * basis) / dot(basis[0], basis[0]);`;
const EEL = `vec3 root = instanceMatrix[3].xyz; float hide = smoothstep(9.0, 3.5, distance(root, uPlayer));
  transformed.xz += weight * weight * vec2(sin(uTime * 0.9 + root.x * 3.0), cos(uTime * 1.1 + root.z * 3.0)) * 0.13;
  transformed.y -= hide * 1.35;`;

const ANIMATION: Record<string, string> = {
  tortuga: MOTION.wings, manta: MOTION.wings, raya: MOTION.ripple, delfin: MOTION.whale, ballena: MOTION.whale,
  medusa: MOTION.jelly, caballito: MOTION.float, cangrejo: MOTION.legs, pulpo: MOTION.octopus, anguila: EEL,
  alga: plant(1.3, 3.5), hierba: plant(0.22, 1.8), anemona: plant(0.2, 1.8), abanico: plant(0.25, 0), almeja: plant(0.1, 0),
};

const TEXTURED = new Set(['cerebro', 'cuerno', 'abanico', 'mesa', 'esponja', 'dedos', 'lechuga', 'roca1', 'roca2', 'roca3', 'arco']);
const GRAIN = `uniform sampler2D uGrain; varying vec3 vFacing;
  float grainAt(vec3 p, vec3 b) {
    return texture2D(uGrain, p.yz).r * b.x + texture2D(uGrain, p.xz).r * b.y + texture2D(uGrain, p.xy).r * b.z;
  }
  /** Grano proyectado por los tres ejes del mundo, sin coordenadas de textura: xy = pendiente en pantalla, z = valor. */
  vec3 grain(vec3 p, vec3 n) {
    vec3 px = dFdx(p), py = dFdy(p);
    vec3 b = pow(abs(normalize(n)), vec3(4.0)); b /= b.x + b.y + b.z;
    float v = grainAt(p, b);
    return vec3(grainAt(p + px, b) - v, grainAt(p + py, b) - v, v);
  }
  vec3 bumpGrain(vec3 n, vec2 slope) {
    vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, n), r2 = cross(n, px);
    float area = dot(px, r1), fade = smoothstep(34.0, 8.0, length(vViewPosition));
    return normalize(abs(area) * n - sign(area) * (slope.x * r1 + slope.y * r2) * 0.10 * fade);
  }`;

/** Material común: color por vértice, brillo y peso en el UV, cáusticas y luz de contorno. */
export function lifeMaterial(name: string, geometry: THREE.BufferGeometry, animated: boolean) {
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox!;
  const motion = ANIMATION[name] ?? (animated ? MOTION.fish : MOTION.none);
  const vertex = (shader: { vertexShader: string; uniforms: Record<string, THREE.IUniform> }) => {
    Object.assign(shader.uniforms, { uTime: shared.uTime, uPlayer: shared.uPlayer });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        #define H ${max.x.toFixed(4)}
        #define L ${(max.x - min.x).toFixed(4)}
        uniform float uTime; uniform vec3 uPlayer; varying float vGloss; varying vec3 vLocal; varying vec3 vWorld; varying vec3 vFacing;
        ${animated ? 'attribute vec3 aAnim;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float weight = 1.0 - uv.y; vGloss = uv.x; vLocal = position; ${motion}
        vWorld = (instanceMatrix * vec4(position, 1.0)).xyz; vFacing = mat3(instanceMatrix) * normal;`);
  };
  const flat = name === 'alga' || name === 'hierba';
  const jelly = name === 'medusa';
  const textured = TEXTURED.has(name);
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true, side: flat ? THREE.DoubleSide : THREE.FrontSide,
    envMapIntensity: 0.7, transparent: jelly, opacity: jelly ? 0.86 : 1,
  });
  material.defines!.CAUSTICS = '';
  material.onBeforeCompile = (shader) => {
    vertex(shader);
    shader.uniforms.uCaustics = shared.uCaustics;
    shader.uniforms.uGrain = { value: grainTexture };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <fog_pars_fragment>', `#include <fog_pars_fragment>\n${CAUSTICS} varying float vGloss; varying vec3 vLocal;
        ${textured ? `varying vec3 vWorld; ${GRAIN}` : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb = max(diffuseColor.rgb, 0.0); // el MSAA extrapola el color en la silueta y puede salir negativo
        ${name === 'heroe' ? `// Escamas: medias lunas solapadas, solo en los costados del cuerpo.
        vec2 q = vLocal.xy * vec2(30.0, 34.0); q.x += 0.5 * mod(floor(q.y), 2.0);
        vec2 cell = fract(q) - vec2(0.5, 0.5);
        float scale = smoothstep(0.62, 0.40, length(cell * vec2(0.9, 1.0) + vec2(-0.12, 0.0)));
        float body = smoothstep(0.03, 0.09, abs(vLocal.z)) * smoothstep(0.30, 0.15, vLocal.x) * step(vGloss, 0.58) * step(0.5, vGloss);
        diffuseColor.rgb *= mix(1.0, 0.88 + 0.16 * scale, body);` : ''}
        ${textured ? `vec3 detail = grain(vWorld * 0.42, vFacing);
        diffuseColor.rgb *= 0.62 + 0.76 * detail.z;` : ''}`)
      .replace('#include <normal_fragment_maps>', textured ? `
        // Relieve de pólipos y poros: la pendiente del grano inclina la normal.
        normal = bumpGrain(normal, detail.xy);` : '')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.92, 0.04, clamp(vGloss, 0.0, 1.0));')
      .replace('#include <opaque_fragment>', `
        float rim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
        outgoingLight += diffuseColor.rgb * (rim * ${jelly ? '1.6' : '0.55'} * vec3(0.6, 0.95, 1.0) + ${jelly ? '0.45' : name === 'concha' ? '0.6' : '0.0'}); // contorno de luz azul, como en animación
        outgoingLight = min(outgoingLight, vec3(2.5)); // sin tope, los reflejos de la silueta dejan motas blancas
        #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => `life-${name}-${animated}`;
  const depth = new THREE.MeshDepthMaterial({ side: material.side });
  depth.onBeforeCompile = vertex;
  depth.customProgramCacheKey = () => `life-depth-${name}-${animated}`;
  return { material, depth };
}

const NO_SHADOW = new Set(['hierba', 'medusa', 'anguila', 'estrella']);

function instanced(name: string, geometry: THREE.BufferGeometry, materials: ReturnType<typeof lifeMaterial>, count: number) {
  const mesh = new THREE.InstancedMesh(geometry, materials.material, count);
  mesh.customDepthMaterial = materials.depth;
  mesh.castShadow = !NO_SHADOW.has(name);
  mesh.receiveShadow = name !== 'medusa';
  return mesh;
}

// --- Animales ---
type Shoal = { name: string; near: THREE.InstancedMesh; far: THREE.InstancedMesh; radius: number };
const VIEW = 125; // más allá la bruma lo tapa todo

/** Una copia de la geometría que comparte sus búferes, para añadirle atributos por instancia. */
function withAnim(geometry: THREE.BufferGeometry, count: number) {
  const copy = new THREE.BufferGeometry();
  copy.index = geometry.index;
  Object.assign(copy.attributes, geometry.attributes);
  copy.setAttribute('aAnim', new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage));
  copy.boundingBox = geometry.boundingBox;
  return copy;
}

export function createHero(models: Models) {
  const geometry = withAnim(models.get('heroe')!, 1);
  const mesh = instanced('heroe', geometry, lifeMaterial('heroe', geometry, true), 1);
  mesh.frustumCulled = false;
  return mesh;
}

export function setAnim(mesh: THREE.InstancedMesh, i: number, phase: number, amplitude: number, bend: number) {
  mesh.geometry.attributes.aAnim.setXYZ(i, phase, amplitude, bend);
}

export function createShoals(models: Models, fauna: Fauna) {
  const group = new THREE.Group();
  const shoals = new Map<string, Shoal>();
  for (const { name } of SPECIES) {
    if (shoals.has(name)) continue;
    const count = fauna.animals.filter((a) => SPECIES[a.species].name === name).length;
    const base = models.get(name)!, low = models.get(`${name}_lejos`)!;
    const materials = lifeMaterial(name, base, true);
    const [near, far] = [base, low].map((g) => {
      const mesh = instanced(name, withAnim(g, count), materials, count);
      mesh.frustumCulled = false; // el recorte se hace animal por animal en update()
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      group.add(mesh);
      return mesh;
    });
    base.computeBoundingSphere();
    shoals.set(name, { name, near, far, radius: base.boundingSphere!.radius + base.boundingSphere!.center.length() });
  }

  const matrix = new THREE.Matrix4(), rotation = new THREE.Quaternion(), euler = new THREE.Euler(0, 0, 0, 'YZX');
  const position = new THREE.Vector3(), size = new THREE.Vector3();
  const frustum = new THREE.Frustum(), sphere = new THREE.Sphere();

  /** Escribe solo los animales visibles. `ahead`: segundos desde el último paso fijo, para no temblar. */
  function update(animals: Animal[], camera: THREE.Camera, ahead: number) {
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const s of shoals.values()) s.near.count = s.far.count = 0;
    for (const a of animals) {
      const species = SPECIES[a.species], shoal = shoals.get(species.name)!;
      position.set(a.x + a.vx * ahead, a.y + a.vy * ahead, a.z + a.vz * ahead);
      const distance = position.distanceTo(camera.position), radius = shoal.radius * a.size;
      if (distance - radius > VIEW) continue;
      sphere.set(position, radius + 3); // margen para que su sombra no aparezca de golpe
      if (!frustum.intersectsSphere(sphere)) continue;
      const mesh = distance < 9 + radius * 5 ? shoal.near : shoal.far;
      const i = mesh.count++;
      euler.set(0, a.yaw, species.gait === 'swim' ? a.pitch : 0);
      matrix.compose(position, rotation.setFromEuler(euler), size.setScalar(a.size));
      mesh.setMatrixAt(i, matrix);
      const effort = Math.min(1.3, 0.35 + (Math.hypot(a.vx, a.vz) / species.speed) * 0.45);
      setAnim(mesh, i, a.phase, effort, a.bend);
    }
    for (const { near, far } of shoals.values()) for (const mesh of [near, far]) {
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = mesh.geometry.attributes.aAnim.needsUpdate = true;
    }
  }
  return { group, update };
}

// --- Conchas ---
export function createShells(models: Models, count: number) {
  const geometry = models.get('concha')!;
  const mesh = instanced('concha', geometry, lifeMaterial('concha', geometry, false), count);
  mesh.frustumCulled = false;
  const matrix = new THREE.Matrix4(), rotation = new THREE.Quaternion(), euler = new THREE.Euler();
  const position = new THREE.Vector3(), size = new THREE.Vector3();
  /** Giran y se mecen; al recogerlas dan un brinco de tamaño y desaparecen. */
  function update(shells: Shell[], time: number) {
    shells.forEach((s, i) => {
      const t = s.taken === null ? 0 : Math.min(1, (time - s.taken) / 0.3);
      position.set(s.x, s.y + Math.sin(time * 1.3 + i) * 0.12, s.z);
      euler.set(Math.sin(time * 0.9 + i) * 0.18, time * 1.1 + i, 0);
      matrix.compose(position, rotation.setFromEuler(euler), size.setScalar((1 + 1.6 * t) * (1 - t)));
      mesh.setMatrixAt(i, matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }
  return { mesh, update };
}

// --- Corales, plantas y rocas ---
const CHUNK = 30;
/** Distancia a la que cada especie pasa a su versión simple, y a la que deja de dibujarse. */
const RANGE: Record<string, [number, number]> = {
  hierba: [0, 62], estrella: [18, 60], erizo: [18, 60], anguila: [18, 60], anemona: [12, 95], arco: [70, 170],
  roca1: [35, 170], roca2: [35, 170], roca3: [35, 170], alga: [26, 150],
};
const DEFAULT_RANGE: [number, number] = [14, 125];

const SMALL = 0.65; // los corales menudos dejan de dibujarse antes

export function createDecor(models: Models, decor: Decor[]) {
  const group = new THREE.Group();
  const buckets = new Map<string, Decor[]>();
  for (const d of decor) {
    const key = `${d.kind}|${d.scale < SMALL}|${Math.floor(d.x / CHUNK)}|${Math.floor(d.z / CHUNK)}`;
    const list = buckets.get(key);
    if (list) list.push(d);
    else buckets.set(key, [d]);
  }
  const materials = new Map<string, ReturnType<typeof lifeMaterial>>();
  const chunks: { near: THREE.InstancedMesh; far: THREE.InstancedMesh | null; center: THREE.Vector3; radius: number; range: [number, number] }[] = [];
  const matrix = new THREE.Matrix4(), up = new THREE.Vector3(0, 1, 0), n = new THREE.Vector3(), p = new THREE.Vector3(), s = new THREE.Vector3();
  const tilt = new THREE.Quaternion(), spin = new THREE.Quaternion(), color = new THREE.Color();
  for (const list of buckets.values()) {
    const { kind } = list[0];
    const base = models.get(kind)!, low = models.get(`${kind}_lejos`);
    if (!materials.has(kind)) materials.set(kind, lifeMaterial(kind, base, false));
    const make = (geometry: THREE.BufferGeometry) => {
      const mesh = instanced(kind, geometry, materials.get(kind)!, list.length);
      list.forEach((d, i) => {
        n.set(d.tiltX, 1, d.tiltZ).normalize();
        tilt.setFromUnitVectors(up, n);
        matrix.compose(p.set(d.x, d.y, d.z), tilt.multiply(spin.setFromAxisAngle(up, d.yaw)), s.setScalar(d.scale));
        mesh.setMatrixAt(i, matrix);
        // Variación de tono estable por ejemplar.
        const v = Math.abs(Math.sin(d.x * 12.9 + d.z * 78.2));
        mesh.setColorAt(i, color.set(d.color).multiplyScalar(0.82 + v * 0.36));
      });
      if (list[0].scale < SMALL) mesh.castShadow = false;
      mesh.computeBoundingSphere();
      mesh.boundingSphere!.radius += 1.5; // el vaivén del shader
      mesh.matrixAutoUpdate = false;
      group.add(mesh);
      return mesh;
    };
    const near = make(base);
    chunks.push({ near, far: low ? make(low) : null, center: near.boundingSphere!.center, radius: near.boundingSphere!.radius, range: RANGE[kind] ?? (list[0].scale < SMALL ? [8, 58] : DEFAULT_RANGE) });
  }
  function update(camera: THREE.Camera) {
    for (const { near, far, center, radius, range } of chunks) {
      const d = center.distanceTo(camera.position) - radius;
      const simple = far !== null && d > range[0];
      near.visible = !simple && d < range[1];
      if (far) far.visible = simple && d < range[1];
    }
  }
  return { group, update };
}

// --- Fondo marino ---
/** Grano de arena y ondulaciones: sirve de mapa de color y de relieve. */
const sandTexture = () => tileable((tile, u, v) => {
  const ripple = 1 - Math.abs(Math.sin(v * Math.PI * 9 + tile(5) * 3.8 + Math.sin(u * Math.PI * 2) * 0.8));
  return 150 + ripple ** 1.6 * 62 + tile(14) * 34 + tile(60) * 26 + (Math.random() - 0.5) * 16;
});

export function createSeabed(world: World) {
  const group = new THREE.Group();
  const texture = sandTexture();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, bumpMap: texture, bumpScale: 3, map: texture, envMapIntensity: 0.6 });
  material.defines!.CAUSTICS = '';
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uTime: shared.uTime, uCaustics: shared.uCaustics, uGrain: { value: grainTexture } });
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <fog_pars_fragment>', `#include <fog_pars_fragment>\n${CAUSTICS}\n${GRAIN}`)
      .replace('#include <map_fragment>', `
        vec3 spot = cameraPosition + vRay;
        float sandy = texture2D(map, vMapUv).r * 0.6 + texture2D(map, vMapUv * 0.23).r * 0.6;
        vec3 fine = grain(spot * 0.33, vFacing);
        float stony = fine.z * 0.75 + grain(spot * 0.07, vFacing).z * 0.75 - 0.05;
        diffuseColor.rgb *= 0.45 + mix(sandy, stony, vRocky) * 0.75;`)
      .replace('#include <normal_fragment_maps>', `
        vec3 flatNormal = normal;
        #include <normal_fragment_maps>
        normal = normalize(mix(normal, bumpGrain(flatNormal, fine.xy * 1.3), vRocky)); // el mapa de arena se estira en las paredes`);
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'varying float vRocky;\nvoid main() {');
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aRocky; varying float vRocky; varying vec3 vFacing;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRocky = aRocky; vFacing = normal;');
  };
  const sand = new THREE.Color('#cfae85'), deep = new THREE.Color('#7f95a3'), rock = new THREE.Color('#8a6a80');
  const pink = new THREE.Color('#cf6277'), moss = new THREE.Color('#6f9440'), c = new THREE.Color();
  const PARTS = 10, n = GRID / PARTS, cell = SIZE / GRID;
  const at = (i: number, j: number) => world.heights[Math.max(0, Math.min(GRID, j)) * (GRID + 1) + Math.max(0, Math.min(GRID, i))];
  const v = new THREE.Vector3();
  for (let pj = 0; pj < PARTS; pj++) for (let pi = 0; pi < PARTS; pi++) {
    const side = n + 1, position = new Float32Array(side * side * 3), normal = position.slice(), color = position.slice(), uv = new Float32Array(side * side * 2), rockiness = new Float32Array(side * side);
    const index: number[] = [];
    for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) {
      const gi = pi * n + i, gj = pj * n + j, k = j * side + i, h = at(gi, gj);
      const x = gi * cell - SIZE / 2, z = gj * cell - SIZE / 2;
      position.set([x, h, z], k * 3);
      v.set(at(gi - 1, gj) - at(gi + 1, gj), 2 * cell, at(gi, gj - 1) - at(gi, gj + 1)).normalize().toArray(normal, k * 3);
      uv.set([x / 7, z / 7], k * 2);
      const reef = reefness(x, z), blotch = noise(x / 5, z / 5), rocky = Math.max(smooth(0.86, 0.68, v.y), smooth(0.25, 0.75, reef + blotch * 0.3));
      rockiness[k] = rocky;
      c.copy(sand).lerp(deep, smooth(-30, -58, h));
      c.lerp(rock, rocky * 0.85);
      c.lerp(pink, rocky * smooth(0.0, 0.5, noise(x / 8 + 9, z / 8)) * 0.7);
      c.lerp(moss, smooth(0.05, 0.5, noise(x / 11 - 4, z / 11)) * (0.08 + rocky * 0.45) * smooth(0.7, 0.95, v.y));
      // Los huecos, más oscuros: diferencia con la altura media de alrededor.
      const around = (at(gi - 4, gj) + at(gi + 4, gj) + at(gi, gj - 4) + at(gi, gj + 4)) / 4;
      c.multiplyScalar(1 - Math.max(-0.12, Math.min(0.45, (around - h) * 0.14)));
      c.toArray(color, k * 3);
      if (i < n && j < n) index.push(k, k + side, k + 1, k + 1, k + side, k + side + 1);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(color, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geometry.setAttribute('aRocky', new THREE.BufferAttribute(rockiness, 1));
    geometry.setIndex(index);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    group.add(mesh);
  }
  return group;
}

/** Puntos del fondo de los que brotan burbujas. */
export function findVents(world: World, count: number) {
  return Array.from({ length: count }, (_, i) => {
    const a = i * 2.4, r = 14 + (RADIUS - 40) * Math.sqrt(i / count), x = r * Math.cos(a), z = r * Math.sin(a);
    return { x, y: height(world, x, z), z };
  });
}
