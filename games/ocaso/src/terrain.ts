// Terreno de la isla: suelo, mar, calzada, ruinas, recursos y hierba. Se monta por parcelas alrededor de la cámara.
import * as THREE from 'three';
import { geometry, materialOf } from './actors.ts';
import { firelit, type Fire } from './fuego.ts';
import { bump, floors, leafMaterial, lifeMaterial, wind } from './material.ts';
import { noise, rand, spot, type Land } from './land.ts';
import { NOISE2 } from './ruido.ts';
import type { Stage } from './scene.ts';

type Place = { x: number; z: number; s: number; r: number; node?: number };
const PLOT = 16, SIGHT = 32, FORGET = 46; // lado de una parcela, y a qué distancia se monta y se retira
const MASK = 1024, SPAN = 280; // máscara del suelo: píxeles y metros que cubre

export const GROUND = /* glsl */`${NOISE2}
  float gn(vec2 p){ return n2(p + 200.0); }
  // Cada octava va girada: alineadas, el ruido de valor enseña su cuadrícula.
  float grain(vec2 p){ return gn(p * 2.3) * 0.5 + gn(mat2(0.80, 0.60, -0.60, 0.80) * p * 5.7) * 0.32 + gn(mat2(0.28, 0.96, -0.96, 0.28) * p * 13.0) * 0.18; }`;

function groundMaterial(mask: THREE.Texture) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.96 });
  m.onBeforeCompile = (s) => {
    firelit(s);
    s.uniforms.uMask = { value: mask };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vG;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = position.xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vG; uniform sampler2D uMask; ${GROUND}`)
      .replace('#include <color_fragment>', `
        vec3 mk = texture2D(uMask, vG / ${SPAN.toFixed(1)} + 0.5).rgb;
        float gr = grain(vG), bare = smoothstep(0.32, 0.62, mk.r + (gr - 0.5) * 0.45);
        vec3 grass = mix(vec3(0.052, 0.068, 0.020), vec3(0.115, 0.128, 0.040), gn(vG * 0.5) * 0.6 + gr * 0.5);
        vec3 dirt = mix(vec3(0.135, 0.088, 0.052), vec3(0.265, 0.185, 0.112), gr * 0.75 + gn(vG * 0.7) * 0.35);
        float grit = smoothstep(0.80, 0.86, gn(vG * 11.0));
        dirt = mix(dirt, vec3(0.33, 0.27, 0.19), grit * 0.35);
        dirt = mix(dirt, vec3(0.10, 0.068, 0.042), mk.g * 0.55); // tierra oscura entre las losas
        // Playa: arena clara, oscura donde la moja el agua.
        float shore = (mk.b - 0.5) * 64.0 + (gr - 0.5) * 2.5;
        vec3 sand = mix(vec3(0.36, 0.27, 0.165), vec3(0.50, 0.39, 0.25), gr * 0.7 + gn(vG * 0.9) * 0.3);
        sand *= mix(0.42, 1.0, smoothstep(1.4, 3.6, shore));
        vec3 land = mix(grass, dirt, bare);
        diffuseColor.rgb = mix(sand, land, smoothstep(5.0, 8.5, shore));`)
      .replace('#include <normal_fragment_maps>', `
        ${bump('grain', 'vG', '0.10')}`);
  };
  return m;
}


function seaMaterial(mask: THREE.Texture) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uMask: { value: mask }, uTime: wind.uTime },
    vertexShader: 'varying vec3 vW; void main(){ vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }',
    fragmentShader: `varying vec3 vW; uniform sampler2D uMask; uniform float uTime; ${GROUND}
      float swell(vec2 p){ return gn(p * 0.55 + vec2(uTime * 0.22, uTime * 0.13)) * 0.6 + gn(mat2(0.80, 0.60, -0.60, 0.80) * p * 1.5 - vec2(uTime * 0.35, 0.0)) * 0.3 + gn(p * 4.1 + uTime * 0.5) * 0.1; }
      void main(){
        vec2 p = vW.xz;
        float deep = 1.4 - (texture2D(uMask, p / ${SPAN.toFixed(1)} + 0.5).b - 0.5) * 64.0;
        float h = swell(p), hx = swell(p + vec2(0.12, 0.0)) - h, hz = swell(p + vec2(0.0, 0.12)) - h;
        vec3 n = normalize(vec3(-hx * 3.2, 1.0, -hz * 3.2)), v = normalize(cameraPosition - vW), sun = normalize(vec3(-24.0, 25.0, 8.0));
        float edge = deep + sin(uTime * 0.8 + gn(p * 0.15) * 9.0) * 0.45 + (h - 0.5) * 1.2; // la orilla va y viene
        vec3 c = mix(vec3(0.085, 0.20, 0.19), vec3(0.012, 0.045, 0.075), smoothstep(0.0, 13.0, edge));
        float fres = pow(1.0 - max(dot(n, v), 0.0), 4.0);
        c += mix(vec3(0.10, 0.10, 0.14), vec3(0.95, 0.46, 0.20), 0.45 + n.x * 1.2) * (0.10 + fres * 0.9) * 0.55;
        c += vec3(1.0, 0.66, 0.36) * pow(max(dot(reflect(-v, n), sun), 0.0), 90.0) * 1.6;
        float lace = gn(p * 2.6 + uTime * 0.25) * 0.55 + gn(p * 6.5 - uTime * 0.2) * 0.45;
        float foam = smoothstep(0.9, 0.05, edge) * smoothstep(0.28, 0.6, lace + 0.25);
        float band = fract(edge * 0.24 - uTime * 0.11);
        foam += smoothstep(0.86, 0.98, band) * smoothstep(8.0, 1.5, edge) * smoothstep(0.45, 0.68, lace) * 0.8;
        c = mix(c, vec3(0.86, 0.80, 0.72), clamp(foam, 0.0, 1.0));
        gl_FragColor = vec4(c, smoothstep(-0.05, 0.25, edge) * mix(0.62, 0.97, smoothstep(0.0, 6.0, edge)));
      }`,
  });
}

/** Calzada romana: un Voronoi de losas irregulares, con junta y canto redondeado, en una sola geometría. */
function paving(sites: { x: number; z: number; on: boolean; tone: number; tilt: number; mine: boolean }[]) {
  const pos: number[] = [], col: number[] = [], uv: number[] = [], idx: number[] = [];
  for (const s of sites) {
    if (!s.on || !s.mine) continue;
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

type Slot = { mesh: THREE.InstancedMesh; i: number; m: THREE.Matrix4; stump?: [THREE.InstancedMesh, number, THREE.Matrix4] };
type Plot = { group: THREE.Group; nodes: number[]; key: string };
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const TREES = new Set(['cipres', 'olivo']);

/** Recursos con un solo modelo; los demás tienen dos. */
const SINGLE = new Set(['veta', 'higuera', 'rama', 'canto']);

export function createTerrain(stage: Stage) {
  const { scene } = stage;
  const maskData = new Uint8Array(MASK * MASK * 4), mask = new THREE.DataTexture(maskData, MASK, MASK);
  mask.magFilter = mask.minFilter = THREE.LinearFilter;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(300, 300, 150, 150).rotateX(-Math.PI / 2), groundMaterial(mask));
  ground.receiveShadow = true;
  ground.renderOrder = 0.5; // después de lo que lo tapa y antes de las siluetas (1)
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(420, 420).rotateX(-Math.PI / 2), seaMaterial(mask));
  sea.position.y = -0.12;
  sea.renderOrder = -1;
  scene.add(ground, sea);
  const stone = lifeMaterial('#ffffff', 0.1, 'piedra'), wood = lifeMaterial('#ffffff', 0.15, 'madera'), leaves = leafMaterial(), grass = leafMaterial(1);
  const dummy = new THREE.Object3D(), tint = new THREE.Color(), turn = new THREE.Quaternion(), axis = new THREE.Vector3();

  let land: Land | null = null, n = noise(1);
  let lushness = 1; // parte de la hierba que se dibuja, según la calidad
  const thin = (m: THREE.InstancedMesh) => { if (m.material === grass) m.count = Math.ceil(m.instanceMatrix.count * lushness); };
  const plots = new Map<string, Plot>(), slots = new Map<number, Slot>();
  const shaking = new Map<number, number>();
  let built: ReturnType<typeof spot>[] = []; // huecos ocupados por lo construido
  const falling: { m: THREE.Mesh; t: number; axis: THREE.Vector3; base: THREE.Quaternion }[] = [];

  /** Calzada, tierra y orilla en un punto, leídas de la máscara. */
  const at = (x: number, z: number, c: number) => {
    const i = Math.floor((x / SPAN + 0.5) * MASK), j = Math.floor((z / SPAN + 0.5) * MASK);
    return maskData[(Math.max(0, Math.min(MASK - 1, j)) * MASK + Math.max(0, Math.min(MASK - 1, i))) * 4 + c] / 255;
  };
  const bare = (x: number, z: number) => at(x, z, 0), road = (x: number, z: number) => at(x, z, 1), shore = (x: number, z: number) => (at(x, z, 2) - 0.5) * 64;

  function drop(p: Plot) {
    p.group.traverse((o) => { if (o instanceof THREE.InstancedMesh) o.dispose(); else if (o.name === 'losas') (o as THREE.Mesh).geometry.dispose(); });
    p.group.removeFromParent();
    for (const i of p.nodes) { slots.delete(i); shaking.delete(i); }
    stage.setFires(p.key, []);
    plots.delete(p.key);
  }

  function setLand(next: Land) {
    for (const p of [...plots.values()]) drop(p);
    for (const f of falling.splice(0)) f.m.removeFromParent();
    if (land?.seed !== next.seed) {
      n = noise(next.seed);
      for (let j = 0; j < MASK; j++) for (let i = 0; i < MASK; i++) {
        const x = ((i + 0.5) / MASK - 0.5) * SPAN, z = ((j + 0.5) / MASK - 0.5) * SPAN, s = next.shore(x, z), k = (j * MASK + i) * 4;
        maskData[k + 2] = Math.max(0, Math.min(255, 127.5 + s * 4));
        if (s < 0) { maskData[k] = 255; maskData[k + 1] = 0; continue; }
        const r = next.road(x, z);
        maskData[k] = next.bare(x, z, r, s) * 255;
        maskData[k + 1] = r * 255;
      }
      mask.needsUpdate = true;
      const pos = ground.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) pos.setY(i, -Math.min(3, Math.max(0, 2.2 - next.shore(pos.getX(i), pos.getZ(i))) * 0.13));
      pos.needsUpdate = true;
      ground.geometry.computeVertexNormals();
    }
    land = next;
  }

  function instanced(p: Plot, name: string, places: Place[], material: THREE.Material, shadow = true, vary = 0.22) {
    if (!places.length) return;
    const m = new THREE.InstancedMesh(geometry(name), material, places.length);
    places.forEach((o, i) => {
      dummy.position.set(o.x, 0, o.z);
      dummy.rotation.set(0, o.r, 0);
      dummy.scale.setScalar(o.s);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
      const k = (o.r * 7.3) % 1;
      m.setColorAt(i, tint.setRGB(1 - vary / 2 + k * vary, 1 - vary / 2 + k * vary * 0.9, 1 - vary / 2 + ((o.r * 3.1) % 1) * vary * 0.7));
      if (o.node !== undefined) slots.set(o.node, { ...slots.get(o.node), mesh: m, i, m: dummy.matrix.clone() });
    });
    m.castShadow = shadow;
    m.receiveShadow = true;
    m.computeBoundingSphere(); // con todas puestas: las agotadas se esconden después
    thin(m); // está sembrada al azar: quitar las últimas la aclara por igual
    p.group.add(m);
    return m;
  }

  function build(cx: number, cz: number) {
    const x0 = cx * PLOT, z0 = cz * PLOT, p: Plot = { group: new THREE.Group(), nodes: [], key: `${cx}|${cz}` }, seed = land!.seed;
    plots.set(p.key, p);
    const inside = (o: { x: number; z: number }) => o.x >= x0 && o.x < x0 + PLOT && o.z >= z0 && o.z < z0 + PLOT;
    const s = { rng: Math.imul(seed ^ 0xf0e57, 31) ^ Math.imul(cx, 374761393) ^ Math.imul(cz, 668265263) };
    for (let i = 0; i < 4; i++) rand(s);

    // --- Calzada: cada losa sale de su casilla, así que encaja con las de la parcela vecina ---
    const slabs: { x: number; z: number }[] = [], sites: Parameters<typeof paving>[0] = [];
    let any = false;
    for (let row = Math.floor(z0) - 3; row <= z0 + PLOT + 3; row++) for (let col = Math.floor(x0 / 1.16) - 3; col <= (x0 + PLOT) / 1.16 + 3; col++) {
      const h = { rng: Math.imul(row + 500, 7919) ^ Math.imul(col + 500, 104729) ^ seed };
      rand(h);
      const x = (col + (row & 1) * 0.5) * 1.16 + (rand(h) - 0.5) * 0.62, z = row + (rand(h) - 0.5) * 0.62, k = road(x, z);
      const on = k > 0.5 && rand(h) < 0.55 + k * 0.45, o = { x, z, on, tone: 0.72 + rand(h) * 0.5, tilt: (rand(h) - 0.5) * 0.045, mine: inside({ x, z }) };
      sites.push(o);
      if (on) { slabs.push(o); any ||= o.mine; }
    }
    if (any) {
      const m = new THREE.Mesh(paving(sites), stone);
      m.name = 'losas';
      m.receiveShadow = true;
      p.group.add(m);
    }

    // --- Ruinas y recursos ---
    const things = new Map<string, Place[]>(), stumps: Place[] = [];
    const put = (name: string, o: Place) => { if (things.has(name)) things.get(name)!.push(o); else things.set(name, [o]); };
    const fires: Fire[] = [];
    land!.sites.forEach(({ arca }, i) => { // el arca de cada ruina: la llena y, saqueada, la abierta
      const o = land!.props.find((q) => q.name === 'arca' && q.x === arca.x && q.z === arca.z);
      if (!o || !inside(o)) return;
      const at = { x: o.x, z: o.z, s: 1, r: o.a }, open = instanced(p, 'arca_abierta', [at], wood, true, 0.12)!, k = new THREE.Matrix4();
      open.getMatrixAt(0, k);
      p.nodes.push(-1 - i);
      instanced(p, 'arca', [{ ...at, node: -1 - i }], wood, true, 0.12);
      slots.get(-1 - i)!.stump = [open, 0, k];
    });
    for (const o of land!.props) if (o.name !== 'arca' && inside(o)) {
      put(o.name, { x: o.x, z: o.z, s: 1, r: o.a });
      if (o.name === 'boca') for (const s of [-1, 1]) fires.push({ x: o.x + (1 + s * 1.28) * Math.SQRT1_2, y: 1.4, z: o.z + (1 - s * 1.28) * Math.SQRT1_2, size: 0.5, kind: 'antorcha' });
      if (o.name === 'brasero') fires.push({ x: o.x, y: 1.3, z: o.z, size: 0.85 });
    }
    stage.setFires(p.key, fires);
    land!.nodes.forEach((o, i) => {
      if (!inside(o)) return;
      p.nodes.push(i);
      put(SINGLE.has(o.k) ? o.k : `${o.k}${1 + (i % 2)}`, { x: o.x, z: o.z, s: o.k === 'mata' ? o.s * 1.15 : o.s, r: o.a, node: i });
      if (TREES.has(o.k)) stumps.push({ x: o.x, z: o.z, s: o.s * (o.k === 'olivo' ? 1.25 : 0.9), r: o.a, node: i });
    });
    for (const [name, list] of things) {
      const green = /^(cipres|olivo|mata|higuera)/.test(name);
      instanced(p, name, list, green ? leaves : materialOf(name, name === 'rama' ? wood : stone), true, green ? 0.25 : 0.12);
    }
    if (stumps.length) {
      const m = instanced(p, 'tocon', stumps.map((o) => ({ ...o, node: undefined })), stone)!;
      stumps.forEach((o, i) => { const k = new THREE.Matrix4(); m.getMatrixAt(i, k); slots.get(o.node!)!.stump = [m, i, k]; });
    }
    for (const i of p.nodes) show(i);

    // --- Hierba, flores y piedrecillas ---
    const scatter = (count: number, ok: (x: number, z: number) => boolean, size: number) => {
      const out: Place[] = [];
      for (let i = 0; i < count; i++) {
        const x = x0 + rand(s) * PLOT, z = z0 + rand(s) * PLOT, r = rand(s) * 6.28, k = size * (0.75 + rand(s) * 0.55);
        if (shore(x, z) > 7 && ok(x, z)) out.push({ x, z, r, s: k });
      }
      return out;
    };
    const onSlab = (x: number, z: number) => slabs.some((o) => Math.abs(o.x - x) < 0.5 && Math.hypot(o.x - x, o.z - z) < 0.5);
    const lush = (x: number, z: number) => bare(x, z) < 0.35 + (n(x * 0.8, z * 0.8) - 0.5) * 0.9;
    for (let i = 0; i < 3; i++) instanced(p, `hierba${i + 1}`, scatter(410, (x, z) => lush(x, z) && !onSlab(x, z), 1.05), grass, false, 0.35);
    if (any) instanced(p, 'hierba1', scatter(200, (x, z) => road(x, z) > 0.4 && !onSlab(x, z), 0.6), grass, false, 0.3); // también entre las losas
    instanced(p, 'amapola', scatter(150, (x, z) => bare(x, z) < 0.25 && n(x * 0.3 + 7, z * 0.3) > 0.64, 1), grass, false, 0.1);
    instanced(p, 'lavanda', scatter(46, (x, z) => bare(x, z) < 0.3 && n(x * 0.24, z * 0.24 + 31) > 0.68, 0.95), grass, true, 0.15);
    for (let i = 0; i < 3; i++) instanced(p, `piedra${i + 1}`, scatter([7, 7, 2][i], (x, z) => !onSlab(x, z), [0.5, 0.55, 0.7][i]), stone, false, 0.3);
    scene.add(p.group);
  }

  function set(mesh: THREE.InstancedMesh, i: number, m: THREE.Matrix4) {
    mesh.setMatrixAt(i, m);
    mesh.instanceMatrix.needsUpdate = true;
  }
  /** Pone o quita un recurso según siga en pie. Los negativos son arcas: -1 - ruina. */
  function show(i: number) {
    const o = slots.get(i);
    if (!o) return;
    const gone = i < 0 ? land!.looted.has(-1 - i) : land!.gone.has(i);
    set(o.mesh, o.i, gone ? ZERO : o.m);
    if (!o.stump) return;
    const n = land!.nodes[i], under = gone && n && built.some((c) => Math.abs(c.x - n.x) < c.hx + 0.4 && Math.abs(c.z - n.z) < c.hz + 0.4);
    set(o.stump[0], o.stump[1], gone && !under ? o.stump[2] : ZERO); // lo que se construye encima lo arranca
  }

  return {
    setLand, show,
    setGrass(k: number) {
      lushness = k;
      for (const p of plots.values()) p.group.traverse((o) => { if (o instanceof THREE.InstancedMesh) thin(o); });
    },
    /** Un golpe lo sacude. */
    shake(i: number) { shaking.set(i, 0.3); },
    /** Un árbol cae hacia `dir`; lo demás desaparece entre el polvo. */
    fell(i: number, dir: number) {
      const o = slots.get(i), k = land!.nodes[i].k;
      show(i);
      if (!o || !TREES.has(k)) return;
      const m = new THREE.Mesh(o.mesh.geometry, leaves);
      o.m.decompose(m.position, m.quaternion, m.scale);
      m.castShadow = m.receiveShadow = true;
      scene.add(m);
      falling.push({ m, t: 0, axis: new THREE.Vector3(Math.cos(dir), 0, -Math.sin(dir)), base: m.quaternion.clone() });
    },
    /** Lo construido ha cambiado: esconde la hierba bajo los suelos y los tocones que estorban. */
    floors() {
      const data = floors.image.data as Uint8Array;
      data.fill(0);
      for (const k of land!.builds.keys()) {
        const [layer, i, j] = k.split('|');
        if (layer === 's' || layer === 'm') data[(Number(j) + 64) * 128 + Number(i) + 64] = 255;
      }
      floors.needsUpdate = true;
      built = [...land!.builds.keys()].filter((k) => k[0] !== 't').map(spot);
      for (const [i, o] of slots) if (o.stump && land!.gone.has(i)) show(i);
    },
    update(x: number, z: number, dt: number, all = false) {
      if (!land) return;
      let best: [number, number, number] | null = null;
      const c = (v: number) => Math.floor(v / PLOT), far = (cx: number, cz: number) => Math.hypot((cx + 0.5) * PLOT - x, (cz + 0.5) * PLOT - z);
      for (let i = c(x) - 2; i <= c(x) + 2; i++) for (let j = c(z) - 2; j <= c(z) + 2; j++) {
        const d = far(i, j);
        if (d > SIGHT || plots.has(`${i}|${j}`)) continue;
        if (all) build(i, j);
        else if (!best || d < best[2]) best = [i, j, d];
      }
      if (best) build(best[0], best[1]); // una por fotograma, para no dar tirones
      else for (const [key, p] of plots) { const [i, j] = key.split('|').map(Number); if (far(i, j) > FORGET) drop(p); }

      for (const [i, t] of shaking) {
        const o = slots.get(i), left = t - dt;
        if (!o || land.gone.has(i) || left <= 0) { shaking.delete(i); if (o) show(i); continue; }
        shaking.set(i, left);
        const a = Math.sin(left * 62) * left * (TREES.has(land.nodes[i].k) ? 0.13 : 0.2);
        set(o.mesh, o.i, dummy.matrix.copy(o.m).multiply(new THREE.Matrix4().makeRotationZ(a)));
      }
      for (let i = falling.length - 1; i >= 0; i--) {
        const f = falling[i];
        f.t += dt;
        const k = Math.min(1, f.t / 0.95), angle = k ** 2.4 * 1.5 + (k === 1 ? Math.sin((f.t - 0.95) * 22) * Math.exp(-(f.t - 0.95) * 9) * 0.07 : 0);
        f.m.quaternion.copy(turn.setFromAxisAngle(axis.copy(f.axis), angle)).multiply(f.base);
        if (f.t > 1.5) f.m.scale.multiplyScalar(Math.exp(-dt * 9));
        if (f.t > 1.95) { f.m.removeFromParent(); falling.splice(i, 1); }
      }
    },
    /** Dibuja la isla entera vista desde arriba, a un píxel por metro: la base del mapa. */
    chart() {
      const c = document.createElement('canvas'), g = (c.width = c.height = SPAN, c.getContext('2d')!), img = g.createImageData(SPAN, SPAN);
      for (let j = 0; j < SPAN; j++) for (let i = 0; i < SPAN; i++) {
        const x = i + 0.5 - SPAN / 2, z = j + 0.5 - SPAN / 2, h = shore(x, z), b = bare(x, z);
        const rgb = h < 0 ? [34, 62, 74] : h < 1.5 ? [120, 104, 78] : h < 7 ? [176, 148, 104] : road(x, z) > 0.5 ? [196, 184, 160] : [92 + b * 62, 104 + b * 20, 56 + b * 26];
        img.data.set([...rgb, 255], (j * SPAN + i) * 4);
      }
      g.putImageData(img, 0, 0);
      const dot = (x: number, z: number, r: number, color: string) => { g.fillStyle = color; g.beginPath(); g.arc(x + SPAN / 2, z + SPAN / 2, r, 0, 7); g.fill(); };
      for (const o of land!.nodes) if (TREES.has(o.k)) dot(o.x, o.z, 1.7, o.k === 'cipres' ? '#2f4a30' : '#55683a');
      for (const o of land!.nodes) if (o.k === 'roca' || o.k === 'veta') dot(o.x, o.z, 1.3, o.k === 'veta' ? '#c8622c' : '#8c857c');
      return c;
    },
  };
}
export const CHART = SPAN;
export type Terrain = ReturnType<typeof createTerrain>;
