// El agua: color según la dirección, bruma, cáusticas, superficie, rayos de luz y partículas.
import * as THREE from 'three';

export const SUN = new THREE.Vector3(0.32, 0.88, 0.35).normalize();

/** Uniformes compartidos por todos los materiales del mar. */
export const shared = {
  uTime: { value: 0 },
  uPlayer: { value: new THREE.Vector3(0, -1000, 0) },
  uCaustics: { value: causticsTexture() },
};

const linear = (hex: string) => {
  const c = new THREE.Color(hex);
  return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`;
};

const WATER_COLOR = /* glsl */ `
  const vec3 SUN_DIR = vec3(${SUN.toArray().map((v) => v.toFixed(4)).join(', ')});
  vec3 waterColor(vec3 dir) {
    vec3 c = mix(${linear('#063a78')}, ${linear('#1590c6')}, smoothstep(-0.75, 0.08, dir.y));
    c = mix(c, ${linear('#5fd9ea')}, smoothstep(0.0, 0.95, dir.y));
    c += ${linear('#bff6ff')} * pow(max(dot(dir, SUN_DIR), 0.0), 5.0) * 0.45;
    return c * mix(0.42, 1.0, smoothstep(-62.0, -14.0, cameraPosition.y));
  }
  float fogAmount(float d) { return 1.0 - exp(-pow(d * 0.0145, 1.45)); }
`;

// La bruma de three.js es de un solo color. Aquí toma el del agua en esa dirección, así el fondo
// lejano se funde con el degradado. Hay que cambiarlo antes de compilar cualquier material.
THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vRay;\n#endif';
THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\n vRay = (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;\n#endif';
THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG\n varying vec3 vRay;\n${WATER_COLOR}\n#endif`;
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
  float rayLength = length(vRay);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, waterColor(vRay / rayLength), fogAmount(rayLength));
#endif`;
THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replace(
  'getDirectionalLightInfo( directionalLight, directLight );',
  `getDirectionalLightInfo( directionalLight, directLight );
  #ifdef CAUSTICS
    directLight.color *= caustics(cameraPosition + vRay);
  #endif`,
);
export const CAUSTICS = /* glsl */ `
  uniform sampler2D uCaustics;
  uniform float uTime;
  float caustics(vec3 p) {
    vec2 q = p.xz - SUN_DIR.xz / SUN_DIR.y * p.y; // siguen la dirección del sol
    float a = texture2D(uCaustics, q * 0.055 + uTime * vec2(0.012, 0.009)).r;
    float b = texture2D(uCaustics, q * 0.041 - uTime * vec2(0.010, 0.013)).r;
    return (0.6 + 2.8 * min(a, b)) * mix(0.35, 1.0, smoothstep(-60.0, -18.0, p.y)); // a más fondo, menos sol
  }
`;

/** Patrón de cáusticas que se repite sin costuras. */
function causticsTexture() {
  const N = 256, TAU = Math.PI * 2, data = new Uint8Array(N * N * 4);
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const px = (i / N) * TAU - 250, py = (j / N) * TAU - 250;
      let ix = px, iy = py, c = 1;
      for (let n = 0; n < 5; n++) {
        const t = 23 * (1 - 3.5 / (n + 1));
        [ix, iy] = [px + Math.cos(t - ix) + Math.sin(t + iy), py + Math.sin(t - iy) + Math.cos(t + ix)];
        c += 1 / Math.hypot(px / (Math.sin(ix + t) / 0.005), py / (Math.cos(iy + t) / 0.005));
      }
      c = Math.abs(1.17 - (c / 5) ** 1.4) ** 8;
      data.fill(Math.min(255, c * 255), (j * N + i) * 4, (j * N + i) * 4 + 4);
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

/** Cúpula con el color del agua: fondo de la escena y fuente de los reflejos. */
export function createDome() {
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(1, 48, 32),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: false,
      vertexShader: `varying vec3 vDir;
        void main() { vDir = position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); }`,
      fragmentShader: `varying vec3 vDir; ${WATER_COLOR}
        void main() { gl_FragColor = vec4(waterColor(normalize(vDir)), 1.0); }`,
    }),
  );
  dome.frustumCulled = false;
  dome.renderOrder = -10;
  return dome;
}

/** La superficie vista desde abajo: ventana de Snell con el cielo y espejo ondulado alrededor. */
export function createSurface() {
  const surface = new THREE.Mesh(
    new THREE.PlaneGeometry(700, 700).rotateX(Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms: { uTime: shared.uTime, uCaustics: shared.uCaustics },
      side: THREE.DoubleSide,
      vertexShader: `varying vec3 vWorld;
        void main() { vWorld = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0); }`,
      fragmentShader: `varying vec3 vWorld; uniform float uTime; uniform sampler2D uCaustics; ${WATER_COLOR}
        vec2 wave(vec2 p, vec2 dir, float k, float s) { return dir * cos(dot(p, dir) * k + uTime * s); }
        void main() {
          vec3 ray = vWorld - cameraPosition; float d = length(ray); ray /= d;
          vec2 p = vWorld.xz;
          vec2 slope = wave(p, vec2(0.8, 0.6), 0.35, 1.1) * 0.10 + wave(p, vec2(-0.5, 0.86), 0.62, 1.5) * 0.09
            + wave(p, vec2(0.2, -0.98), 1.25, 2.1) * 0.07 + wave(p, vec2(-0.95, -0.3), 2.3, 2.8) * 0.05;
          // De cerca, rizado fino sacado del patrón de cáusticas.
          float close = smoothstep(45.0, 4.0, d);
          vec2 fine = p * 0.11 + slope * 0.4 + uTime * 0.02;
          float ripple = texture2D(uCaustics, fine).r;
          slope += vec2(ripple - texture2D(uCaustics, fine + vec2(0.012, 0.0)).r, ripple - texture2D(uCaustics, fine + vec2(0.0, 0.012)).r) * 0.55 * close;
          slope *= smoothstep(130.0, 8.0, d); // a lo lejos el oleaje se aplana y no hace rayas
          vec3 n = normalize(vec3(slope.x, 1.0, slope.y));
          float up = dot(ray, n);
          float window = smoothstep(0.60, 0.74, up);
          vec3 sky = mix(vec3(0.42, 0.88, 1.0), vec3(0.95, 1.15, 1.2), smoothstep(0.7, 1.0, up));
          sky += vec3(1.6, 1.5, 1.2) * pow(max(dot(normalize(ray + vec3(slope.x, 0.0, slope.y) * 0.8), SUN_DIR), 0.0), 60.0);
          float foam = min(texture2D(uCaustics, p * 0.03 + uTime * 0.012).r, texture2D(uCaustics, p * 0.021 - uTime * 0.009).r);
          vec3 mirror = waterColor(reflect(ray, vec3(-n.x, -1.0, -n.z))) * 1.15 + (foam + ripple * 0.45 * close) * vec3(0.35, 0.6, 0.65);
          gl_FragColor = vec4(mix(mix(mirror, sky, window), waterColor(ray), fogAmount(d * 0.8)), 1.0);
        }`,
    }),
  );
  surface.renderOrder = -5;
  return surface;
}

/** Cortinas de luz que acompañan a la cámara. */
export function createSunShafts(count = 26) {
  const geometry = new THREE.InstancedBufferGeometry();
  const plane = new THREE.PlaneGeometry(1, 1, 1, 6).translate(0, -0.5, 0);
  geometry.index = plane.index;
  geometry.attributes = plane.attributes;
  const seeds = new Float32Array(count * 4).map(() => Math.random());
  geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
  geometry.instanceCount = count;
  const shafts = new THREE.Mesh(
    geometry,
    new THREE.ShaderMaterial({
      uniforms: { uTime: shared.uTime },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true,
      vertexShader: `attribute vec4 aSeed; uniform float uTime; varying vec2 vUv; varying float vPower; ${WATER_COLOR}
        void main() {
          const float BOX = 110.0;
          vec2 base = mod(aSeed.xy * BOX - cameraPosition.xz, BOX) - BOX * 0.5;
          float d = length(base);
          vec2 side = normalize(vec2(-base.y, base.x) + 0.001);
          float width = mix(2.0, 8.0, aSeed.z) * (1.0 - position.y * 0.8);
          vec3 p = vec3(base.x + cameraPosition.x, 0.0, base.y + cameraPosition.z);
          p += SUN_DIR * position.y * mix(28.0, 46.0, aSeed.w) + vec3(side.x, 0.0, side.y) * position.x * width;
          vUv = vec2(position.x * 2.0, -position.y);
          vPower = smoothstep(6.0, 20.0, d) * (1.0 - smoothstep(32.0, 54.0, d))
            * (0.55 + 0.45 * sin(uTime * (0.3 + aSeed.z * 0.4) + aSeed.w * 40.0));
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `varying vec2 vUv; varying float vPower;
        void main() {
          float edge = 1.0 - vUv.x * vUv.x;
          float streaks = 0.75 + 0.25 * sin(vUv.x * 9.0 + vPower * 6.0);
          gl_FragColor = vec4(vec3(0.55, 0.92, 1.0) * edge * edge * streaks * smoothstep(1.0, 0.15, vUv.y) * vPower * 0.13, 1.0);
        }`,
    }),
  );
  shafts.frustumCulled = false;
  shafts.renderOrder = 5;
  return shafts;
}

/** Plancton en suspensión: una caja de puntos que se repite alrededor de la cámara. */
export function createPlankton(count = 1500) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3).map(() => Math.random()), 3));
  const plankton = new THREE.Points(geometry, new THREE.ShaderMaterial({
    uniforms: { uTime: shared.uTime, uScale: { value: 1 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `uniform float uTime, uScale; varying float vAlpha;
      void main() {
        const float BOX = 36.0;
        vec3 drift = vec3(sin(uTime * 0.2 + position.y * 30.0), uTime * -0.12, cos(uTime * 0.17 + position.x * 30.0)) * 0.8;
        vec3 p = mod(position * BOX + drift - cameraPosition, BOX) - BOX * 0.5;
        float d = length(p);
        vec4 mv = viewMatrix * vec4(p + cameraPosition, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp((0.03 + 0.05 * fract(position.x * 91.0)) * uScale / -mv.z, 1.0, 9.0);
        vAlpha = smoothstep(18.0, 8.0, d) * smoothstep(0.6, 2.5, d) * step(p.y + cameraPosition.y, 0.0);
      }`,
    fragmentShader: `varying float vAlpha;
      void main() { gl_FragColor = vec4(vec3(0.75, 0.95, 1.0) * smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5)) * vAlpha * 0.5, 1.0); }`,
  }));
  plankton.frustumCulled = false;
  plankton.renderOrder = 6;
  return plankton;
}

/** Burbujas: columnas que salen del fondo y un rastro que suelta el jugador. */
export function createBubbles(vents: { x: number; y: number; z: number }[], perVent = 26, trail = 90) {
  const count = vents.length * perVent + trail;
  const start = new Float32Array(count * 3), data = new Float32Array(count * 3); // instante de salida, vida (0 = en bucle), tamaño
  vents.forEach((v, i) => {
    for (let k = 0; k < perVent; k++) {
      const n = i * perVent + k;
      start.set([v.x + (Math.random() - 0.5) * 0.6, v.y, v.z + (Math.random() - 0.5) * 0.6], n * 3);
      data.set([Math.random() * 14, 0, 0.06 + Math.random() ** 2 * 0.22], n * 3);
    }
  });
  const first = vents.length * perVent;
  for (let n = first; n < count; n++) data.set([-100, 2, 0], n * 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(start, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('aData', new THREE.BufferAttribute(data, 3).setUsage(THREE.DynamicDrawUsage));
  const points = new THREE.Points(geometry, new THREE.ShaderMaterial({
    uniforms: { uTime: shared.uTime, uScale: { value: 1 } },
    transparent: true, depthWrite: false,
    vertexShader: `attribute vec3 aData; uniform float uTime, uScale; varying float vAlpha; ${WATER_COLOR}
      void main() {
        bool loops = aData.y == 0.0;
        float age = loops ? mod(uTime + aData.x, 14.0) : uTime - aData.x;
        float speed = 0.9 + aData.z * 4.0;
        vec3 p = position + vec3(sin(age * 3.0 + aData.z * 90.0) * 0.12, age * speed, cos(age * 2.6 + aData.z * 70.0) * 0.12);
        vec4 mv = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = aData.z * uScale / -mv.z;
        float life = loops ? 14.0 : aData.y;
        vAlpha = smoothstep(0.0, 0.15, age) * (1.0 - smoothstep(life * 0.7, life, age)) * step(p.y, -0.1) * (1.0 - fogAmount(length(mv.xyz)))
          * smoothstep(1.5, 3.2, -mv.z); // pegadas a la cámara taparían al pez
        if (vAlpha <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: `varying float vAlpha;
      void main() {
        vec2 q = gl_PointCoord * 2.0 - 1.0; float r = length(q);
        if (r > 1.0) discard;
        float rim = smoothstep(0.55, 0.95, r) * smoothstep(1.0, 0.93, r);
        float glint = smoothstep(0.28, 0.0, length(q - vec2(-0.35, -0.4))) + 0.4 * smoothstep(0.2, 0.0, length(q - vec2(0.4, 0.45)));
        gl_FragColor = vec4(vec3(0.75, 0.97, 1.0) + glint, clamp(0.10 + rim * 0.7 + glint, 0.0, 1.0) * vAlpha);
      }`,
  }));
  points.frustumCulled = false;
  points.renderOrder = 7;
  let next = 0;
  /** Suelta una burbuja del rastro. */
  function emit(x: number, y: number, z: number, size: number) {
    const n = first + next;
    next = (next + 1) % trail;
    const { position, aData } = geometry.attributes;
    position.setXYZ(n, x, y, z);
    aData.setXYZ(n, shared.uTime.value, 1.4 + Math.random(), size);
    position.needsUpdate = aData.needsUpdate = true;
  }
  return { points, emit };
}

/** Brillo de las conchas: un halo y destellos que titilan alrededor; al recogerlas, estallan hacia fuera. */
export function createSparkles(count: number, perShell = 14) {
  const total = count * perShell;
  const geometry = new THREE.BufferGeometry();
  const center = new THREE.BufferAttribute(new Float32Array(total * 3), 3);
  const taken = new THREE.BufferAttribute(new Float32Array(total), 1);
  const seed = new Float32Array(total * 4).map(() => Math.random());
  for (let n = 0; n < total; n += perShell) seed[n * 4 + 3] = -1; // el primero de cada concha es el halo
  geometry.setAttribute('position', center);
  geometry.setAttribute('aTaken', taken);
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
  const points = new THREE.Points(geometry, new THREE.ShaderMaterial({
    uniforms: { uTime: shared.uTime, uScale: { value: 1 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float aTaken; attribute vec4 aSeed; uniform float uTime, uScale; varying float vPower, vHalo; ${WATER_COLOR}
      void main() {
        vHalo = step(aSeed.w, -0.5);
        float burst = aTaken < 0.0 ? 0.0 : clamp((uTime - aTaken) / 0.9, 0.0, 1.0);
        float turn = aSeed.x * 6.283 + uTime * (0.3 + aSeed.z * 0.4), h = aSeed.y * 2.0 - 1.0;
        vec3 dir = vec3(cos(turn) * sqrt(1.0 - h * h), h, sin(turn) * sqrt(1.0 - h * h));
        float radius = 0.5 + 0.35 * aSeed.z + 1.7 * (1.0 - pow(1.0 - burst, 3.0));
        vec4 mv = viewMatrix * vec4(position + dir * radius * (1.0 - vHalo), 1.0);
        gl_Position = projectionMatrix * mv;
        float blink = pow(0.5 + 0.5 * sin(uTime * (2.0 + aSeed.z * 2.5) + aSeed.x * 40.0), 2.5);
        float twinkle = mix(max(blink, smoothstep(0.0, 0.1, burst)), 0.38, vHalo);
        gl_PointSize = mix(0.24 + 0.26 * aSeed.z, 3.0 + burst * 2.0, vHalo) * uScale / -mv.z;
        vPower = twinkle * (1.0 - burst) * (1.0 - fogAmount(length(mv.xyz) * 0.7)) * smoothstep(0.6, 2.0, -mv.z);
        if (vPower <= 0.001) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: `varying float vPower, vHalo;
      void main() {
        vec2 q = abs(gl_PointCoord * 2.0 - 1.0); float r = length(q);
        float star = (0.035 / (q.x * q.y * 12.0 + 0.035) + 1.5 * smoothstep(0.3, 0.0, r)) * smoothstep(1.0, 0.1, r);
        float glow = pow(max(1.0 - r, 0.0), 2.0);
        gl_FragColor = vec4(vec3(1.6, 1.3, 0.75) * mix(star, glow, vHalo) * vPower, 1.0);
      }`,
  }));
  points.frustumCulled = false;
  points.renderOrder = 8;
  function update(shells: { x: number; y: number; z: number; taken: number | null }[]) {
    for (let n = 0; n < total; n++) {
      const s = shells[Math.floor(n / perShell)];
      center.setXYZ(n, s.x, s.y, s.z);
      taken.setX(n, s.taken ?? -1);
    }
    center.needsUpdate = taken.needsUpdate = true;
  }
  return { points, update };
}
