// Ruido para los shaders. En su propio archivo: `material.ts` y `fuego.ts` se necesitan el uno al otro.
/** Ruido de valor sin senos: con ellos, en coordenadas grandes, sale una trama de puntos. */
export const NOISE = /* glsl */`
  float nh(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float noise(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
    return mix(mix(mix(nh(i), nh(i+vec3(1,0,0)), f.x), mix(nh(i+vec3(0,1,0)), nh(i+vec3(1,1,0)), f.x), f.y),
               mix(mix(nh(i+vec3(0,0,1)), nh(i+vec3(1,0,1)), f.x), mix(nh(i+vec3(0,1,1)), nh(i+vec3(1,1,1)), f.x), f.y), f.z); }`;
/** El mismo ruido en dos dimensiones: la mitad de cuentas. */
export const NOISE2 = /* glsl */`
  float n2h(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
    return mix(mix(n2h(i), n2h(i+vec2(1,0)), f.x), mix(n2h(i+vec2(0,1)), n2h(i+vec2(1,1)), f.x), f.y); }`;
