// El fuego: llamas, brasas, chispas y humo en un solo dibujo, y su luz en un mapa visto desde arriba.
// La luz se lee una vez por píxel, así que cuesta lo mismo con un fuego que con cincuenta, y los muros la tapan.
import * as THREE from 'three';
import { veil, wind } from './material.ts';
import { NOISE2 } from './ruido.ts';

/** `y`: donde nace la llama. `size`: 1 es la llama de un brasero. `smoke`: por dónde sale el humo, si no es de la llama. */
export type Fire = { x: number; y: number; z: number; size: number; kind?: 'antorcha' | 'hoguera' | 'brasero' | 'horno'; smoke?: number; /** Hacia dónde mira la boca de un horno. */ turn?: number };

const SPAN = 56, SIDE = 160, REACH = 10, MOST = 96; // metros y píxeles del mapa, alcance de una luz y luces a la vez
const WALLS = 1024, FINE = 4; // máscara de muros: píxeles de lado y por metro

const walls = new THREE.DataTexture(new Uint8Array(WALLS * WALLS), WALLS, WALLS, THREE.RedFormat);
walls.magFilter = walls.minFilter = THREE.LinearFilter;
walls.needsUpdate = true;
/** Marca lo que tapa la luz del fuego: `box` en metros. */
export function block(x0: number, z0: number, x1: number, z1: number, on = true) {
  const data = walls.image.data as Uint8Array, c = (v: number) => Math.max(0, Math.min(WALLS - 1, Math.floor(v * FINE + WALLS / 2)));
  for (let j = c(z0); j <= c(z1); j++) data.fill(on ? 255 : 0, j * WALLS + c(x0), j * WALLS + c(x1) + 1);
  walls.needsUpdate = true;
}
export function unblock() { (walls.image.data as Uint8Array).fill(0); walls.needsUpdate = true; }

const lightmap = new THREE.WebGLRenderTarget(SIDE, SIDE, { type: THREE.HalfFloatType, depthBuffer: false });
/** `uGlowAt`: centro del mapa en x y z, y 1 / lado. Con lado infinito (0) no hay luz: retratos e iconos. */
export const glow = { uGlow: { value: lightmap.texture }, uGlowAt: { value: new THREE.Vector4(0, 0, 0, 0) } };

/** Añade la luz de los fuegos a un material estándar. Se llama desde su `onBeforeCompile`. */
export function firelit(s: THREE.WebGLProgramParametersWithUniforms) {
  Object.assign(s.uniforms, glow);
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uGlow; uniform vec4 uGlowAt;')
    .replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>
      {
        // El mapa guarda la suma de (dirección x, dirección z, altura, 1) por intensidad: sumadas, dan la luz exacta de todos los fuegos.
        vec3 wp = cameraPosition - vViewPosition * mat3(viewMatrix), wn = normal * mat3(viewMatrix);
        // Se mira un poco por delante de la superficie: así cada cara de un muro recibe la luz de su lado.
        vec4 gl = texture2D(uGlow, (wp.xz + wn.xz * 0.34 - uGlowAt.xy) * uGlowAt.z + 0.5) * uGlowAt.w;
        if (gl.a > 0.003) {
          float rise = gl.b / gl.a - wp.y;
          vec3 to = vec3(gl.r, rise * gl.a, gl.g) / (1.0 + rise * rise * 0.22);
          float power = length(to) + 1e-4;
          vec3 fire = mix(vec3(1.0, 0.27, 0.055), vec3(1.0, 0.41, 0.12), smoothstep(0.3, 5.0, power));
          directLight.direction = normalize((viewMatrix * vec4(to, 0.0)).xyz);
          directLight.color = fire * power;
          directLight.visible = true;
          RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
          reflectedLight.directDiffuse += fire * gl.a * 0.10 / (1.0 + rise * rise * 0.22) * diffuseColor.rgb; // lo que rebota alrededor
        }
      }`);
}

// --- Dibujo ---
const BED = 0, SMOKE = 1, FLAME = 2, SPARK = 3, HALO = 4;
const VERT = /* glsl */`
  attribute vec4 aAt; attribute vec4 aHow; // sitio y tamaño; clase, semilla, número y altura de la llama
  uniform float uTime, uNight; varying vec2 vU; varying vec4 vK; varying float vLife, vNear; varying vec3 vP;
  float h1(float n){ return fract(sin(n * 78.233) * 43758.5453); }
  void main(){
    float size = aAt.w, seed = aHow.y, i = aHow.z, t = uTime;
    vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]), back = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
    vec3 p = aAt.xyz; vec2 q = position.xy;
    vU = q; vK = vec4(aHow.xyz, size); vLife = 0.0;
    if (aHow.x < 0.5) { // lecho de brasas, tumbado
      p += vec3(q.x, 0.02, q.y) * size * 0.42;
    } else if (aHow.x < 1.5) { // humo
      float life = fract(t * (0.16 + 0.05 * h1(seed + i)) + h1(seed * 1.7 + i * 3.1)); vLife = life;
      p += vec3(0.55 * life * life + sin(t * 0.7 + seed + i * 2.0) * 0.12 * life, 0.7 + life * 2.7, 0.35 * life * life) * (0.5 + size * 0.5);
      float a = seed + i * 1.9 + life * 1.6; q = mat2(cos(a), sin(a), -sin(a), cos(a)) * q;
      p += (right * q.x + up * q.y) * size * (0.16 + life * 0.62);
    } else if (aHow.x < 2.5) { // lenguas: la del centro, alta; las otras, bajas y alrededor
      float side = i < 0.5 ? 0.0 : 1.0, a = i * 2.4 + seed + sin(t * 0.9 + i) * 0.25;
      float tall = aHow.w * (i < 0.5 ? 1.0 : 0.56 + 0.16 * sin(t * (3.1 + i) + seed)) * (0.94 + 0.08 * sin(t * 7.3 + seed * 3.0));
      p += vec3(cos(a), 0.0, sin(a)) * side * size * 0.19 + back * 0.12;
      vec3 axis = normalize(mix(vec3(0.0, 1.0, 0.0), up, 0.35));
      p += right * q.x * size * mix(0.52, 0.34, side) + axis * (q.y * 0.5 + 0.5) * size * 1.72 * tall;
    } else if (aHow.x < 3.5) { // chispas
      float life = fract(t * (0.42 + 0.35 * h1(seed + i * 5.0)) + h1(seed * 2.3 + i * 7.7)), a = h1(floor(t * 0.4 + i) + seed + i) * 6.28; vLife = life;
      p += vec3(cos(a) * (0.12 + life * 0.55) + sin(life * 9.0 + i) * 0.08, 0.25 + life * 2.1, sin(a) * (0.12 + life * 0.55)) * (0.45 + size * 0.55);
      p += (right * q.x + up * q.y) * (0.026 + 0.022 * h1(i + seed)) * (1.0 - life * 0.6);
    } else { // resplandor del aire
      p.y += size * 0.45;
      p += back * 0.7 + (right * q.x + up * q.y) * size * 2.5 * (1.0 + 0.04 * sin(t * 11.0 + seed));
    }
    vP = (viewMatrix * vec4(p, 1.0)).xyz;
    vNear = -(viewMatrix * vec4(aAt.x, 1.0, aAt.z, 1.0)).z;
    gl_Position = projectionMatrix * vec4(vP, 1.0);
  }`;
// Color ya multiplicado por su opacidad: así lo que brilla (suma) y el humo (tapa) van en el mismo dibujo.
const FRAG = /* glsl */`
  uniform float uTime, uNight; varying vec2 vU; varying vec4 vK; varying float vLife, vNear; varying vec3 vP; uniform vec3 uHero; uniform float uVeil; ${NOISE2}
  void fire(){
    float seed = vK.y + vK.z * 17.3, t = uTime;
    if (vK.x < 0.5) {
      float r = length(vU), n = n2(vU * 5.5 + seed), pulse = 0.55 + 0.45 * n2(vU * 2.5 + vec2(t * 0.5, seed));
      float hot = smoothstep(0.42, 0.85, n) * pulse * smoothstep(1.0, 0.55, r);
      gl_FragColor = vec4(mix(vec3(1.0, 0.10, 0.01), vec3(1.0, 0.42, 0.08), hot) * hot * 2.6, 0.0);
      return;
    }
    if (vK.x < 1.5) {
      float r = length(vU), n = n2(vU * 2.1 + seed + vLife * 1.4) * 0.65 + n2(vU * 4.7 - seed) * 0.35;
      float a = smoothstep(1.0, 0.15, r + (n - 0.5) * 0.9) * smoothstep(0.0, 0.18, vLife) * pow(1.0 - vLife, 1.5) * 0.55;
      vec3 c = mix(mix(vec3(0.27, 0.24, 0.22), vec3(0.075, 0.08, 0.10), uNight), vec3(0.85, 0.26, 0.07), pow(1.0 - vLife, 7.0) * 0.8); // recién salido, lo tiñe la llama
      gl_FragColor = vec4(c * a, a);
      return;
    }
    if (vK.x < 2.5) {
      float y = vU.y * 0.5 + 0.5, x = vU.x, sp = 1.25 + 0.25 * fract(seed);
      // La llama ondea como una cinta: más cuanto más arriba.
      x += (n2(vec2(y * 1.7 - t * sp * 1.15, seed)) - 0.5) * 1.5 * y * y + (n2(vec2(y * 4.2 - t * sp * 2.2, seed + 9.0)) - 0.5) * 0.55 * y;
      float wide = sqrt(smoothstep(-0.02, 0.30, y)) * pow(1.0 - y, 0.72) * 0.86 + 0.001;
      float body = 1.0 - abs(x) / wide;
      vec2 w = vec2(x * 1.9 + seed, y * 2.1 - t * sp * 1.5);
      w += (n2(w * 1.6 + 5.0) - 0.5) * 0.7; // remolinos
      float n = n2(w) * 0.62 + n2(w * 2.3 + vec2(0.0, -t * 0.9)) * 0.38;
      float f = body * 1.12 - (1.0 - n) * (0.42 + y * 1.05) + 0.16 - y * 0.10;
      float skin = smoothstep(0.0, 0.10, f), mid = smoothstep(0.13, 0.34, f), core = smoothstep(0.36, 0.72, f) * smoothstep(1.0, 0.35, y);
      vec3 c = mix(vec3(0.95, 0.085, 0.008), vec3(1.0, 0.27, 0.022), mid);
      c = mix(c, vec3(1.0, 0.50, 0.085), core);
      float foot = smoothstep(0.0, 0.13, y);
      float a = skin * foot;
      gl_FragColor = vec4(c * a * mix(0.85, 1.35, mid) * (1.0 + core * 0.45), a * mix(0.35, 0.85, mid));
      return;
    }
    float r = length(vU);
    if (vK.x < 3.5) { float a = smoothstep(1.0, 0.2, r) * (1.0 - vLife * vLife); gl_FragColor = vec4(mix(vec3(1.0, 0.55, 0.16), vec3(1.0, 0.16, 0.02), vLife) * 3.2 * a, 0.0); return; }
    float a = pow(max(0.0, 1.0 - r), 2.4) * mix(0.10, 0.24, uNight);
    gl_FragColor = vec4(vec3(1.0, 0.34, 0.07) * a, 0.0);
  }
  void main(){
    fire();
    // Lo que se abre para ver al jugador se lleva su llama (el mismo hueco que \`VEIL\`, en material.ts).
    float far = -uHero.z; vec2 off = vP.xy / -vP.z * far - uHero.xy;
    gl_FragColor *= 1.0 - 0.85 * smoothstep(2.7, 1.5, length(off * vec2(1.0, off.y > 0.0 ? 0.5 : 0.85))) * smoothstep(0.15, 0.7, far - vNear) * uVeil;
  }`;

/** Cuántas piezas lleva cada clase de fuego: [lenguas, chispas, humo, alto de la llama]. */
const PARTS = { antorcha: [3, 4, 2, 1], hoguera: [6, 8, 5, 0.62], brasero: [6, 7, 3, 0.95], horno: [3, 5, 5, 1] } as const;

export function createFires(scene: THREE.Scene) {
  const groups = new Map<string, Fire[]>();
  let all: Fire[] = [], near: Fire[] = [], dirty = false;
  const uniforms = { uTime: wind.uTime, uNight: { value: 0 }, ...veil };
  const body = new THREE.InstancedBufferGeometry();
  body.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)).setIndex([0, 1, 2, 0, 2, 3]);
  const mesh = new THREE.Mesh(body, new THREE.ShaderMaterial({
    uniforms, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  mesh.name = 'fuegos';
  scene.add(mesh);

  function rebuild() {
    dirty = false;
    all = [...groups.values()].flat();
    const at: number[] = [], how: number[] = [];
    // Al fondo primero: la cámara mira siempre desde (+x, +z).
    for (const f of [...all].sort((a, b) => a.x + a.z - b.x - b.z)) {
      const kind = f.kind ?? 'brasero', [tongues, sparks, smoke, tall] = PARTS[kind], seed = Math.abs(f.x * 13.7 + f.z * 7.1) % 97;
      const add = (k: number, i: number, size = f.size, y = f.y, x = f.x, z = f.z) => { at.push(x, y, z, size); how.push(k, seed, i, tall); };
      if (kind !== 'antorcha') add(BED, 0);
      const back = f.smoke === undefined ? 0 : 0.47; // el humo del horno sale por la chimenea, no por la boca
      const sx = f.x - Math.cos(f.turn ?? 0) * back, sz = f.z + Math.sin(f.turn ?? 0) * back;
      for (let i = 0; i < smoke; i++) add(SMOKE, i, f.smoke === undefined ? f.size : 0.75, f.smoke ?? f.y, sx, sz);
      for (let i = tongues - 1; i >= 0; i--) add(FLAME, i);
      for (let i = 0; i < sparks; i++) add(SPARK, i, f.size, f.smoke ?? f.y, sx, sz);
      add(HALO, 0);
    }
    body.dispose(); // los búferes cambian de tamaño: three.js los vuelve a subir
    body.setAttribute('aAt', new THREE.InstancedBufferAttribute(new Float32Array(at), 4));
    body.setAttribute('aHow', new THREE.InstancedBufferAttribute(new Float32Array(how), 4));
    body.instanceCount = at.length / 4;
    mesh.visible = at.length > 0;
  }

  // --- Mapa de luz: una mancha por fuego, sumadas ---
  const pools = new THREE.Scene(), eye = new THREE.Camera(), spot = new Float32Array(MOST * 4), spots = new THREE.InstancedBufferAttribute(spot, 4).setUsage(THREE.DynamicDrawUsage);
  const disc = new THREE.InstancedBufferGeometry();
  disc.setAttribute('position', body.attributes.position).setIndex(body.index);
  disc.setAttribute('aSpot', spots);
  const pool = new THREE.Mesh(disc, new THREE.ShaderMaterial({
    uniforms: { ...glow, uWalls: { value: walls } }, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    vertexShader: `attribute vec4 aSpot; uniform vec4 uGlowAt; varying vec2 vTo; varying vec4 vS;
      void main(){ vTo = position.xy * ${REACH.toFixed(1)}; vS = aSpot; gl_Position = vec4((aSpot.xz + vTo - uGlowAt.xy) * uGlowAt.z * 2.0, 0.0, 1.0); }`,
    fragmentShader: `varying vec2 vTo; varying vec4 vS; uniform sampler2D uWalls;
      void main(){
        float d = length(vTo), edge = d / ${REACH.toFixed(1)};
        if (edge >= 1.0) discard;
        // Camino de la llama a este punto: lo que se cruce con un muro queda a oscuras.
        float open = 1.0; vec2 dir = vTo / max(d, 1e-3);
        for (float s = 0.3; s < d; s += 0.2) open = min(open, 1.0 - texture2D(uWalls, (vS.xz + dir * s) / ${(WALLS / FINE).toFixed(1)} + 0.5).r);
        float D = sqrt(d * d + 0.7), k = vS.w * open * open * pow(1.0 - edge * edge, 2.0) / ((1.0 + 0.75 * d * d) * D);
        gl_FragColor = vec4(-vTo * k, vS.y * k, k);
      }`,
  }));
  pool.frustumCulled = false;
  pools.add(pool);

  return {
    /** Cambia los fuegos de un grupo (una parcela del terreno, la base). */
    set(group: string, list: Fire[]) {
      if (!list.length && !groups.has(group)) return;
      if (list.length) groups.set(group, list); else groups.delete(group);
      dirty = true;
    },
    /** Fuegos a la vista, del más cercano al más lejano. */
    get near() { return near; },
    update(renderer: THREE.WebGLRenderer, focus: THREE.Vector3, t: number, night: number) {
      if (dirty) rebuild();
      uniforms.uNight.value = night;
      const far = (f: Fire) => (f.x - focus.x) ** 2 + (f.z - focus.z) ** 2;
      near = all.filter((f) => far(f) < (SPAN / 2 + REACH) ** 2).sort((a, b) => far(a) - far(b)).slice(0, MOST);
      // El mapa se mueve a saltos de un píxel: si no, la luz temblaría al andar.
      const px = SPAN / SIDE;
      glow.uGlowAt.value.set(Math.round(focus.x / px) * px, Math.round(focus.z / px) * px, 1 / SPAN, near.length ? 1 : 0);
      if (!near.length) return;
      near.forEach((f, i) => {
        const beat = 0.88 + Math.sin(t * 11 + f.x) * 0.06 + Math.sin(t * 23 + f.z) * 0.04 + Math.sin(t * 5.3 + f.x * 3 + f.z) * 0.05;
        spot.set([f.x, f.y + 0.45, f.z, 18 * (0.25 + f.size * 0.85) * beat], i * 4);
      });
      spots.needsUpdate = true;
      disc.instanceCount = near.length;
      const old = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate, color = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha();
      renderer.shadowMap.autoUpdate = false;
      renderer.setRenderTarget(lightmap);
      renderer.setClearColor('#000000', 0);
      renderer.clear();
      renderer.render(pools, eye);
      renderer.setRenderTarget(old);
      renderer.setClearColor(color, alpha);
      renderer.shadowMap.autoUpdate = auto;
    },
    /** Dibuja sin la luz de los fuegos: iconos y retratos. */
    without<T>(draw: () => T): T {
      const w = glow.uGlowAt.value.w;
      glow.uGlowAt.value.w = 0;
      const out = draw();
      glow.uGlowAt.value.w = w;
      return out;
    },
  };
}
