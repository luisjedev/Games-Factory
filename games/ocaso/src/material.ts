// Material común a todo lo modelado en Blender: color por vértice y, en el UV, metal (u) y teñido o viento (v).
import * as THREE from 'three';

/** Ruido de valor sin senos: con ellos, en coordenadas grandes, sale una trama de puntos. */
export const NOISE = /* glsl */`
  float nh(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float noise(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
    return mix(mix(mix(nh(i), nh(i+vec3(1,0,0)), f.x), mix(nh(i+vec3(0,1,0)), nh(i+vec3(1,1,0)), f.x), f.y),
               mix(mix(nh(i+vec3(0,0,1)), nh(i+vec3(1,0,1)), f.x), mix(nh(i+vec3(0,1,1)), nh(i+vec3(1,1,1)), f.x), f.y), f.z); }`;
/** Relieve a partir de una función de altura. Se evalúa en tres puntos: restar dFdx del valor daría bloques de 2x2. */
export const bump = (fn: string, at: string, amount: string) => `{
    float h0 = ${fn}(${at}), hx = ${fn}(${at} + dFdx(${at})) - h0, hy = ${fn}(${at} + dFdy(${at})) - h0;
    vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx);
    float det = dot(sx, r1);
    normal = normalize(abs(det) * normal - sign(det) * (hx * r1 + hy * r2) * ${amount});
  }`;

export type LifeUniforms = { uTint: { value: THREE.Color }; uFlash: { value: number }; uFade: { value: number } };
const RIM = new THREE.Color('#ffb27a');

/** Personajes y armas; con `stone`, grano y poros de piedra por píxel. */
export function lifeMaterial(tint = '#ffffff', rim = 0.42, stone = false): THREE.MeshStandardMaterial & { u: LifeUniforms } {
  const u: LifeUniforms = { uTint: { value: new THREE.Color(tint) }, uFlash: { value: 0 }, uFade: { value: 0 } };
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u, { uRim: { value: RIM }, uRimPower: { value: rim } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vData;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vData = vec2(uv.x, 1.0 - uv.y); // glTF guarda la V al revés que Blender
        #ifdef STONE
          vec4 sp = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            sp = instanceMatrix * sp;
          #endif
          vStone = (modelMatrix * sp).xyz;
        #endif`)
      .replace('#include <common>', '#include <common>\n#ifdef STONE\nvarying vec3 vStone;\n#endif');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vData; uniform vec3 uTint, uRim; uniform float uFlash, uFade, uRimPower;
      #ifdef STONE
        varying vec3 vStone; ${NOISE}
        float pores(vec3 p){ return noise(p * 8.0) * 0.6 + smoothstep(0.75, 0.45, noise(p * 17.0 + 7.0)) * 0.45; }
      #endif`)
      .replace('#include <normal_fragment_maps>', `
        #ifdef STONE
          ${bump('pores', 'vStone', '0.02')}
        #endif`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb = max(diffuseColor.rgb, 0.0) * mix(vec3(1.0), uTint, clamp(vData.y, 0.0, 1.0));
        #ifdef STONE
          float st = noise(vStone * 3.1) * 0.55 + noise(vStone * 13.0) * 0.45;
          diffuseColor.rgb *= mix(vec3(0.60, 0.56, 0.54), vec3(1.22, 1.17, 1.08), st);
        #endif
        // Al morir se deshace en motas.
        if (uFade > 0.0 && fract(sin(dot(floor(gl_FragCoord.xy / 2.0), vec2(12.9898, 78.233))) * 43758.5453) < uFade) discard;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.82, 0.3, clamp(vData.x, 0.0, 1.0));')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = clamp(vData.x, 0.0, 1.0) * 0.8;')
      .replace('#include <emissivemap_fragment>', `
        float rim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
        totalEmissiveRadiance += uRim * rim * uRimPower + vec3(1.0, 0.5, 0.22) * uFlash * (0.14 + rim);`);
  };
  if (stone) m.defines = { ...m.defines, STONE: '' };
  m.customProgramCacheKey = () => (stone ? 'piedra' : 'vida');
  return Object.assign(m, { u });
}

/** Compartido por todas las plantas: el tiempo y los personajes que apartan la hierba. */
export const wind = { uTime: { value: 0 }, uPush: { value: Array.from({ length: 4 }, () => new THREE.Vector3(999, 0, 0)) } };

export function leafMaterial(bend = 0): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, wind, { uBend: { value: bend } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime, uBend; uniform vec3 uPush[4];')
      .replace('#include <project_vertex>', `
        vec4 mvPosition = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          mvPosition = instanceMatrix * mvPosition;
        #endif
        float sway = 1.0 - uv.y; // glTF guarda la V al revés que Blender
        float gust = sin(uTime * 1.1 + mvPosition.x * 0.22 + mvPosition.z * 0.17) * 0.5 + 0.5;
        mvPosition.xz += sway * (0.03 + 0.09 * gust) * vec2(sin(uTime * 2.6 + mvPosition.x * 1.7 + mvPosition.y), cos(uTime * 2.1 + mvPosition.z * 1.9) * 0.6 + 0.5);
        if (uBend > 0.0) for (int i = 0; i < 4; i++) {
          vec2 d = mvPosition.xz - uPush[i].xz;
          float k = uBend * sway * smoothstep(0.95, 0.1, length(d));
          mvPosition.xz += normalize(d + 0.001) * k * 0.4;
          mvPosition.y -= k * 0.16;
        }
        mvPosition = modelViewMatrix * mvPosition;
        gl_Position = projectionMatrix * mvPosition;`);
    // Las dos caras de la hoja usan la normal de la copa: sin esto, la mitad saldría negra.
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>',
      THREE.ShaderChunk.normal_fragment_begin.replace(/gl_FrontFacing \? 1\.0 : ?- ?1\.0/, '1.0'));
  };
  m.customProgramCacheKey = () => 'hoja';
  return m;
}
