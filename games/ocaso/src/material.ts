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

/** Abre un hueco en lo que queda entre la cámara y el jugador: copas, muros y columnas. `uHero`, en ejes de la cámara. */
export const veil = { uHero: { value: new THREE.Vector3(0, 0, -28) }, uVeil: { value: 0 } };
// Se compara la base de cada pieza, no cada punto: si no, a un árbol que está detrás se le abriría la copa y se le vería el interior.
const NEAR = `#ifdef USE_INSTANCING
  vNear = -(modelViewMatrix * vec4(instanceMatrix[3].xyz + vec3(0.0, 1.0, 0.0), 1.0)).z;
#else
  vNear = -mvPosition.z;
#endif`;
const VEIL = (height: string) => `
  if (uVeil > 0.0 && ${height} > 0.9) {
    float far = -uHero.z;
    vec2 off = -vViewPosition.xy / vViewPosition.z * far - uHero.xy;
    float open = smoothstep(2.7, 1.5, length(off * vec2(1.0, off.y > 0.0 ? 0.5 : 0.85))) * smoothstep(0.15, 0.7, far - vNear) * uVeil;
    if (open > fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 0.98 + 0.01) discard;
  }`;

export type LifeUniforms = { uTint: { value: THREE.Color }; uFlash: { value: number }; uFade: { value: number }; uCold: { value: number }; uMetal: { value: THREE.Color } };
const RIM = new THREE.Color('#ffb27a');

/** Personajes y armas; `traje` y `acero`, los del jugador, tiñen lo que marca el rojo de su mapa de metal; `piedra` añade grano y poros por píxel. La piedra y la madera se abren para dejar ver al jugador. */
export function lifeMaterial(tint = '#ffffff', rim = 0.42, kind: 'vida' | 'piedra' | 'madera' | 'bicho' | 'traje' | 'acero' = 'vida', skin?: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial & { u: LifeUniforms } {
  const u: LifeUniforms = { uTint: { value: new THREE.Color(tint) }, uFlash: { value: 0 }, uFade: { value: 0 }, uCold: { value: 0 }, uMetal: { value: new THREE.Color('#ffffff') } };
  const m = new THREE.MeshStandardMaterial(skin ? { map: skin.map, normalMap: skin.normalMap, roughnessMap: skin.roughnessMap, metalnessMap: skin.metalnessMap, metalness: 0.6, side: THREE.DoubleSide } : { vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u, veil, { uRim: { value: RIM }, uRimPower: { value: rim } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vData;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef SKIN
          vData = vec2(0.0, 1.0); // con textura, el UV es de la textura: se tiñe entero
        #else
          vData = vec2(uv.x, 1.0 - uv.y); // glTF guarda la V al revés que Blender
        #endif
        #ifdef STATIC
          vec4 sp = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            sp = instanceMatrix * sp;
          #endif
          vStone = (modelMatrix * sp).xyz;
        #endif`)
      .replace('#include <common>', '#include <common>\n#ifdef STATIC\nvarying vec3 vStone; varying float vNear;\n#endif')
      .replace('#include <project_vertex>', `#include <project_vertex>
        #ifdef STATIC
          ${NEAR}
        #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vData; uniform vec3 uTint, uRim, uMetal; uniform float uFlash, uFade, uRimPower, uCold;
      #ifdef STATIC
        varying vec3 vStone; varying float vNear; uniform vec3 uHero; uniform float uVeil;
      #endif
      #ifdef STONE
        ${NOISE}
        float pores(vec3 p){ return noise(p * 8.0) * 0.6 + smoothstep(0.75, 0.45, noise(p * 17.0 + 7.0)) * 0.45; }
      #endif`)
      .replace('#include <normal_fragment_maps>', `
        // Un mechón o una pluma más pequeños que un píxel chispean: ahí la normal se alisa hacia la cámara.
        float busy = smoothstep(0.35, 1.3, length(fwidth(normal)));
        normal = normalize(mix(normal, normalize(vViewPosition), busy * 0.6));
        #ifdef STONE
          ${bump('pores', 'vStone', '0.02')}
        #endif`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        #ifdef STATIC
          ${VEIL('vStone.y')}
        #endif
        #ifdef MASK
          float mark = texture2D(roughnessMap, vRoughnessMapUv).r;
          #if MASK == 2 // hasta 0,5, acero; de ahí a 1, tela
            float steel = min(mark * 2.0, 1.0) * step(mark, 0.6);
            diffuseColor.rgb *= mix(vec3(1.0), uMetal, steel);
            mark = smoothstep(0.6, 0.9, mark);
          #endif
          diffuseColor.rgb = mix(diffuseColor.rgb, uTint * diffuseColor.r * 2.0, mark);
        #else
          diffuseColor.rgb = max(diffuseColor.rgb, 0.0) * mix(vec3(1.0), uTint, clamp(vData.y, 0.0, 1.0)) * mix(vec3(1.0), uMetal, clamp(vData.x, 0.0, 1.0));
        #endif
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.72, 0.95) * (0.35 + dot(diffuseColor.rgb, vec3(0.6))), uCold * 0.6);
        #ifdef STONE
          float st = noise(vStone * 3.1) * 0.55 + noise(vStone * 13.0) * 0.45;
          diffuseColor.rgb *= mix(vec3(0.60, 0.56, 0.54), vec3(1.22, 1.17, 1.08), st);
        #endif
        // Al morir se deshace en motas.
        if (uFade > 0.0 && fract(sin(dot(floor(gl_FragCoord.xy / 2.0), vec2(12.9898, 78.233))) * 43758.5453) < uFade) discard;`)
      .replace('#include <roughnessmap_fragment>', skin ? '#include <roughnessmap_fragment>' : 'float roughnessFactor = mix(0.82, 0.3, clamp(vData.x, 0.0, 1.0));')
      .replace('#include <metalnessmap_fragment>', skin ? '#include <metalnessmap_fragment>' : 'float metalnessFactor = clamp(vData.x, 0.0, 1.0) * 0.8;')
      .replace('#include <emissivemap_fragment>', `
        float rim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0) * (gl_FrontFacing ? 1.0 : 0.25) * (1.0 - busy * 0.8); // el revés de la capa, sin contorno
        #if defined(MASK) && MASK == 2
          totalEmissiveRadiance *= max(steel, 0.12) * (0.35 + rim);
        #elif defined(SKIN)
          totalEmissiveRadiance *= 0.12 * (0.35 + rim);
        #else
          totalEmissiveRadiance *= max(clamp(vData.x, 0.0, 1.0), 0.12) * (1.0 - 0.9 * clamp(vData.y, 0.0, 1.0)) * (0.35 + rim); // el brillo de una gema: en el metal y en el contorno
        #endif
        totalEmissiveRadiance += uRim * rim * uRimPower + vec3(1.0, 0.5, 0.22) * uFlash * (0.14 + rim) + vec3(0.2, 0.5, 0.8) * rim * uCold;`);
  };
  if (skin) m.defines = { ...m.defines, SKIN: '' };
  if (kind === 'traje' || kind === 'acero') m.defines = { ...m.defines, MASK: kind === 'traje' ? 1 : 2 };
  if (kind === 'piedra' || kind === 'madera') m.defines = { ...m.defines, STATIC: '' };
  if (kind === 'piedra') m.defines = { ...m.defines, STONE: '' };
  m.customProgramCacheKey = () => kind;
  return Object.assign(m, { u });
}

/** Celdas con suelo construido: ahí no asoma la hierba. Una casilla por píxel, de la -64 a la 63. */
export const floors = new THREE.DataTexture(new Uint8Array(128 * 128), 128, 128, THREE.RedFormat);
/** Compartido por todas las plantas: el tiempo y los personajes que apartan la hierba. */
export const wind = { uFloors: { value: floors }, uTime: { value: 0 }, uPush: { value: Array.from({ length: 4 }, () => new THREE.Vector3(999, 0, 0)) } };

export function leafMaterial(bend = 0): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, wind, veil, { uBend: { value: bend } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime, uBend; uniform vec3 uPush[4]; uniform sampler2D uFloors; varying float vHigh, vNear;')
      .replace('#include <project_vertex>', `
        vec4 mvPosition = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          mvPosition = instanceMatrix * mvPosition;
        #endif
        float sway = 1.0 - uv.y; // glTF guarda la V al revés que Blender
        float gust = sin(uTime * 0.6 + mvPosition.x * 0.22 + mvPosition.z * 0.17) * 0.5 + 0.5;
        mvPosition.xz += sway * (0.01 + 0.03 * gust) * vec2(sin(uTime * 1.5 + mvPosition.x * 0.6 + mvPosition.y * 0.4), cos(uTime * 1.2 + mvPosition.z * 0.7) * 0.6 + 0.5);
        vHigh = mvPosition.y;
        #ifdef USE_INSTANCING
          if (uBend > 0.0 && texelFetch(uFloors, ivec2(floor(instanceMatrix[3].xz / 2.0)) + 64, 0).r > 0.5) mvPosition.y -= 5.0;
        #endif
        if (uBend > 0.0) for (int i = 0; i < 4; i++) {
          vec2 d = mvPosition.xz - uPush[i].xz;
          float k = uBend * sway * smoothstep(0.95, 0.1, length(d));
          mvPosition.xz += normalize(d + 0.001) * k * 0.4;
          mvPosition.y -= k * 0.16;
        }
        mvPosition = modelViewMatrix * mvPosition;
        gl_Position = projectionMatrix * mvPosition;
        ${NEAR}`);
    if (!bend) s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vHigh, vNear; uniform vec3 uHero; uniform float uVeil;')
      .replace('#include <color_fragment>', `#include <color_fragment>${VEIL('vHigh')}`);
    // Las dos caras de la hoja usan la normal de la copa: sin esto, la mitad saldría negra.
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>',
      THREE.ShaderChunk.normal_fragment_begin.replace(/gl_FrontFacing \? 1\.0 : ?- ?1\.0/, '1.0'));
  };
  m.customProgramCacheKey = () => (bend ? 'hierba' : 'hoja');
  return m;
}
