// Pasa los movimientos de Tripo (models/tripo/movimientos.glb) al esqueleto del héroe: src/assets/movimientos.bin.
// node models/movimientos.mjs            hornea
// node models/movimientos.mjs ver espada enseña por dónde van las muñecas, para elegir los cortes
// node models/movimientos.mjs hoja a,b     figuras de palo de lado, de frente y en planta: artifacts/mov-<clip>.png (azul, la derecha; rojo, hacia dónde mira)
// Por hueso se guarda su giro respecto al reposo, en ejes del modelo (lo que pide `Rig.turn`), y dónde queda la cadera.
import { readFileSync, writeFileSync } from 'node:fs';
import * as THREE from 'three';

const here = (p) => new URL(p, import.meta.url), ALTO = 1.74; // de unidades de Tripo a metros
const BONES = { hips: 'Hips', spine: 'Spine1', chest: 'Spine2', neck: 'Neck', head: 'Head' };
for (const [l, L] of [['L', 'Left'], ['R', 'Right']]) Object.assign(BONES, { [`shoulder${l}`]: `${L}Shoulder`, [`armU${l}`]: `${L}Arm`, [`armL${l}`]: `${L}ForeArm`, [`hand${l}`]: `${L}Hand`, [`legU${l}`]: `${L}UpLeg`, [`legL${l}`]: `${L}Leg`, [`foot${l}`]: `${L}Foot`, [`toe${l}`]: `${L}ToeBase` });
const NAMES = Object.keys(BONES);

function glb(path) {
  const b = readFileSync(here(path)), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n)), bin = b.subarray(28 + n);
  const parent = j.nodes.map(() => -1);
  j.nodes.forEach((o, i) => o.children?.forEach((c) => { parent[c] = i; }));
  const read = (i) => {
    const a = j.accessors[i], v = j.bufferViews[a.bufferView], w = { SCALAR: 1, VEC3: 3, VEC4: 4 }[a.type];
    return Float32Array.from({ length: a.count * w }, (_, k) => bin.readFloatLE((v.byteOffset ?? 0) + (a.byteOffset ?? 0) + k * 4));
  };
  /** Posición y giro de cada nodo en ejes del modelo; `local` cambia los que se muevan. */
  const world = (local = new Map()) => {
    const done = new Map();
    const of = (i) => {
      if (done.has(i)) return done.get(i);
      const o = j.nodes[i], l = local.get(i) ?? {}, q = l.q ?? new THREE.Quaternion(...(o.rotation ?? [0, 0, 0, 1])), p = l.p ?? new THREE.Vector3(...(o.translation ?? [0, 0, 0]));
      const up = parent[i] < 0 ? null : of(parent[i]);
      const r = up ? { q: up.q.clone().multiply(q), p: p.clone().applyQuaternion(up.q).add(up.p) } : { q: q.clone(), p: p.clone() };
      done.set(i, r);
      return r;
    };
    return Object.fromEntries(j.nodes.map((o, i) => [o.name.replace('mixamorig:', ''), of(i)]));
  };
  return { j, read, world };
}

const packs = ['tripo/movimientos.glb', 'tripo/movimientos2.glb'].map(glb), hero = glb('../src/assets/heroe.glb');
const to = hero.world(), PARENT = {};
hero.j.nodes.forEach((o) => o.children?.forEach((c) => { PARENT[hero.j.nodes[c].name] = o.name; }));

/** Un instante de un movimiento: giros y cadera del héroe, con los pies a la altura que tenían. */
const cache = new Map();
function clip(name) {
  if (cache.has(name)) return cache.get(name);
  const src = packs.find((o) => o.j.animations.some((x) => x.name === name)), a = src?.j.animations.find((x) => x.name === name), from = src?.world();
  if (!a) throw new Error(`No hay movimiento ${name}`);
  const tracks = a.channels.map((c) => ({ node: c.target.node, path: c.target.path, t: src.read(a.samplers[c.sampler].input), v: src.read(a.samplers[c.sampler].output) }));
  const end = Math.max(...tracks.map((k) => k.t.at(-1)));
  const at = (time) => {
    const t = Math.min(end, Math.max(0, time)), local = new Map();
    for (const k of tracks) {
      let i = 0;
      while (i < k.t.length - 2 && k.t[i + 1] <= t) i++;
      const f = k.t.length < 2 ? 0 : Math.min(1, Math.max(0, (t - k.t[i]) / (k.t[i + 1] - k.t[i]))), n = Math.min(i + 1, k.t.length - 1), l = local.get(k.node) ?? {};
      if (k.path === 'rotation') l.q = new THREE.Quaternion().fromArray(k.v, i * 4).slerp(new THREE.Quaternion().fromArray(k.v, n * 4), f);
      else l.p = new THREE.Vector3().fromArray(k.v, i * 3).lerp(new THREE.Vector3().fromArray(k.v, n * 3), f);
      local.set(k.node, l);
    }
    const w = src.world(local), D = {}, P = {};
    for (const b of NAMES) D[b] = w[BONES[b]].q.clone().multiply(from[BONES[b]].q.clone().invert());
    // La cadera del héroe está en otro punto de la pelvis: va pegada a ella.
    P.hips = to.hips.p.clone().divideScalar(ALTO).sub(from.Hips.p).applyQuaternion(D.hips).add(w.Hips.p).multiplyScalar(ALTO);
    const place = () => { for (const b of NAMES.slice(1)) P[b] = to[b].p.clone().sub(to[PARENT[b]].p).applyQuaternion(D[PARENT[b]]).add(P[PARENT[b]]); };
    place();
    const low = Math.min(...['footL', 'footR', 'toeL', 'toeR'].map((b) => P[b].y - to[b].p.y)), want = Math.min(...['footL', 'footR', 'toeL', 'toeR'].map((b) => (w[BONES[b]].p.y - from[BONES[b]].p.y) * ALTO));
    P.hips.y += want - low;
    place();
    return { D, P };
  };
  const out = { end, at };
  cache.set(name, out);
  return out;
}

if (process.argv[2] === 'ver') {
  const c = clip(process.argv[3]), f = (v) => [v.x, v.y, v.z].map((x) => x.toFixed(2).padStart(5)).join(' ');
  let old;
  for (let t = +(process.argv[4] ?? 0); t <= Math.min(c.end, +(process.argv[5] ?? 99)); t += 1 / 15) {
    const { P, D } = c.at(t), feet = P.footL.clone().add(P.footR).multiplyScalar(0.5).setY(0), R = P.handR.clone().sub(feet), L = P.handL.clone().sub(feet);
    const x = new THREE.Vector3(1, 0, 0), yaw = x.clone().applyQuaternion(D.chest);
    console.log(t.toFixed(2), '| D', f(R), (old ? (R.distanceTo(old) * 15).toFixed(1) : '').padStart(5), '| I', f(L), '| arma', f(x.clone().applyQuaternion(D.handR)), '| pecho', Math.round((Math.atan2(-yaw.z, yaw.x) * 180) / Math.PI), '| cadera', f(P.hips), '| pies', P.footL.y.toFixed(2), P.footR.y.toFixed(2));
    old = R;
  }
  process.exit();
}

if (process.argv[2] === 'hoja') {
  const { chromium } = await import('@playwright/test'), b = await chromium.launch({ channel: 'chrome' }), W = 150, S = 62;
  const LIMBS = [['hips', 'spine', 'chest', 'neck', 'head'], ['chest', 'shoulderL', 'armUL', 'armLL', 'handL'], ['hips', 'legUL', 'legLL', 'footL', 'toeL'], ['chest', 'shoulderR', 'armUR', 'armLR', 'handR'], ['hips', 'legUR', 'legLR', 'footR', 'toeR']];
  for (const name of process.argv[3].split(',')) {
    const c = clip(name), n = Math.min(60, Math.round(c.end * +(process.argv[4] ?? 15))), cols = 15, turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (-(process.argv[5] ?? 0) * Math.PI) / 180);
    let out = '';
    for (let i = 0; i <= n; i++) {
      const t = (c.end * i) / n, { P, D } = c.at(t), feet = P.footL.clone().add(P.footR).multiplyScalar(0.5).setY(0), x0 = (i % cols) * W, y0 = Math.floor(i / cols) * W * 2.6;
      const at = (v) => v.clone().sub(feet).applyQuaternion(turn);
      const views = [(v) => [x0 + 60 + v.x * S, y0 + 130 - v.y * S], (v) => [x0 + 70 - v.z * S, y0 + 255 - v.y * S], (v) => [x0 + 70 + v.z * S, y0 + 325 - v.x * S]];
      const yaw = (b) => { const v = new THREE.Vector3(1, 0, 0).applyQuaternion(D[b]).applyQuaternion(turn); return Math.round((Math.atan2(-v.z, v.x) * 180) / Math.PI); };
      out += `<text x="${x0 + 4}" y="${y0 + 12}">${t.toFixed(2)}  ${yaw('hips')} ${yaw('chest')} ${yaw('head')}</text>`;
      for (const f of views) {
        LIMBS.forEach((l, k) => { out += `<polyline points="${l.map((b) => f(at(P[b])).map((v) => v.toFixed(1)).join()).join(' ')}" stroke="${k > 2 ? '#1c5fd0' : '#333'}"/>`; });
        const h = P.head.clone().add(new THREE.Vector3(0, 0.1, 0)), [x1, y1] = f(at(h)), [x2, y2] = f(at(h.clone().add(new THREE.Vector3(0.4, 0, 0).applyQuaternion(D.head))));
        out += `<circle cx="${x1}" cy="${y1}" r="6"/><line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#d11"/>`;
      }
    }
    const H = Math.ceil((n + 1) / cols) * W * 2.6, p = await b.newPage({ viewport: { width: cols * W, height: H } });
    await p.setContent(`<style>body{margin:0;background:#fff}text{font:12px sans-serif}polyline,line,circle{fill:none;stroke-width:2.4}circle{stroke:#333}</style><svg width="${cols * W}" height="${H}">${out}</svg>`);
    await p.screenshot({ path: `artifacts/mov-${name}.png` });
    await p.close();
  }
  await b.close();
  process.exit();
}

/** Un ciclo entero de pasos: de un pie izquierdo adelantado al siguiente. Busca el que mejor empalma. */
function cycle(name, a, b) {
  const c = clip(name), dt = 1 / 60, gap = [];
  for (let t = a; t < b; t += dt) { const { P } = c.at(t); gap.push(P.footL.x - P.footR.x); }
  const tops = gap.flatMap((v, i) => (i > 3 && i < gap.length - 4 && v > 0.1 && v === Math.max(...gap.slice(i - 4, i + 5)) ? [a + i * dt] : [])).filter((t, i, all) => !i || t - all[i - 1] > 0.2);
  let best;
  for (let i = 0; i + 1 < tops.length; i++) {
    const p = c.at(tops[i]), q = c.at(tops[i + 1]), off = NAMES.reduce((s, n) => s + p.D[n].angleTo(q.D[n]), 0);
    if (!best || off < best.off) best = { off, a: tops[i], b: tops[i + 1] };
  }
  if (!best) throw new Error(`Sin pasos en ${name}`);
  return best;
}

// Nombre: [movimiento, desde, hasta, por segundo, cómo se queda en su sitio, grados que se gira entero hacia la izquierda].
// 'pies': la raíz sigue a los pies; 'paso': se quita el avance de un ciclo y se cierra; 'bucle': como 'pies' y se cierra; 'cadera': la sigue; 'fijo': la del principio.
// El giro es lo que encara el golpe: las capturas miran a 40-70 grados de donde van. Se elige para que en el instante del golpe la cabeza quede a 0.
const CLIPS = {
  reposo: ['reposo', 0, 15.3, 8, 'pies'],
  andar: ['andar', 0, 2.33, 30, 'paso'], trote: ['trote', 0.3, 3, 30, 'paso'], correr: ['correr', 0, 1.27, 30, 'paso'],
  guardia: ['guardia', 0.6, 2.2, 8, 'pies', -30], guardia_anda: ['guardia', 3.3, 5.95, 30, 'paso'],
  tajo: ['tajo', 0.28, 1.0, 30, 'pies', -70], reves: ['tajo', 1.1, 1.85, 30, 'pies', -70], hendir: ['hendir', 0.9, 1.8, 30, 'pies', 35],
  estocada: ['lanza2', 0.08, 0.95, 30, 'pies', -25], barrido: ['barrido', 0.92, 1.95, 30, 'pies', -50], contra: ['contra', 0.88, 1.75, 30, 'pies', 45],
  doble_d: ['dobles2', 0.5, 1.25, 30, 'pies', -32], doble_i: ['dobles2', 1.1, 1.85, 30, 'pies', -5], molino: ['dobles', 4.98, 5.12, 30, 'pies'],
  apunta: ['arco', 0.8, 1.05, 30, 'pies', -30],
  conjuro: ['baston2', 1.1, 1.9, 30, 'pies', 5], conjuro_grande: ['bastongrande', 0.5, 1.85, 30, 'pies', -8],
  hacha: ['hacha2', 0.95, 2.24, 30, 'bucle', -14], pico: ['pico2', 1.45, 2.1, 30, 'pies', 4], recoger: ['recoger', 1.8, 4.2, 15, 'pies'],
  lanzar: ['pesca', 0.9, 3.4, 30, 'pies'], tirar: ['pesca', 6, 7.3, 15, 'pies'],
  rodar: ['rodar', 0.82, 2.08, 30, 'cadera'], caer: ['caida', 0.2, 2.6, 30, 'fijo'], golpe: ['golpe', 0.2, 0.6, 30, 'pies'],
};

const head = { bones: NAMES, clips: {} }, data = [], w = NAMES.length * 4 + 3;
for (const [name, [from_, t0, t1, fps, root, gira = 0]] of Object.entries(CLIPS)) {
  const c = clip(from_), loop = root === 'paso' || root === 'bucle', face = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (gira * Math.PI) / 180), step = root === 'paso' ? cycle(from_, t0, t1) : null, a = step?.a ?? t0, b = Math.min(c.end, step?.b ?? t1);
  const n = Math.max(2, Math.round((b - a) * fps) + 1), frames = Array.from({ length: n }, (_, i) => c.at(a + ((b - a) * i) / (n - 1)));
  const first = frames[0].P.hips, last = frames.at(-1).P.hips;
  const path = frames.map((f) => (root === 'cadera' ? f.P.hips.clone() : f.P.footL.clone().add(f.P.footR).multiplyScalar(0.5)));
  const smooth = (i) => { const o = new THREE.Vector3(); let s = 0; path.forEach((p, k) => { const g = Math.exp(-(((k - i) / fps / 0.12) ** 2) / 2); o.addScaledVector(p, g); s += g; }); return o.divideScalar(s); };
  const at = data.length / w;
  let old;
  frames.forEach((f, i) => {
    const k = i / (n - 1), p = f.P.hips.clone();
    p.sub((root === 'paso' ? first.clone().lerp(last, k) : root === 'fijo' ? first.clone() : smooth(i)).setY(0));
    // El último cuarto de un ciclo se funde con lo que precede a su primer fotograma: así cierra sin salto.
    const seam = loop && k > 0.75 ? (k - 0.75) * 4 : 0, before = seam ? c.at(a - (b - a) * (1 - k)) : null;
    if (seam && a - (b - a) * 0.25 >= 0) p.y += (before.P.hips.y - f.P.hips.y) * seam;
    p.applyQuaternion(face);
    const row = [];
    for (const x of NAMES) {
      const q = f.D[x].clone();
      if (seam) q.slerp(a - (b - a) * 0.25 >= 0 ? before.D[x] : frames[0].D[x], a - (b - a) * 0.25 >= 0 ? seam : seam * seam * seam);
      q.premultiply(face);
      const j = row.length;
      if (old && q.x * old[j] + q.y * old[j + 1] + q.z * old[j + 2] + q.w * old[j + 3] < 0) q.set(-q.x, -q.y, -q.z, -q.w);
      row.push(...[q.x, q.y, q.z, q.w].map((v) => Math.round(v * 32767)));
    }
    row.push(...[p.x, p.y, p.z].map((v) => Math.round(v * 10000)));
    old = row;
    data.push(...row);
  });
  head.clips[name] = { at, n, dur: +(b - a).toFixed(4), ...(step && { step: +(last.x - first.x).toFixed(3) }) };
  if (step) console.log(`${name}: ciclo de ${(b - a).toFixed(2)} s y ${(last.x - first.x).toFixed(2)} m, a ${((last.x - first.x) / (b - a)).toFixed(2)} m/s; empalme ${step.off.toFixed(2)}`);
}
let json = JSON.stringify(head);
json = json.padEnd(Math.ceil(json.length / 4) * 4);
const len = Buffer.alloc(4);
len.writeUInt32LE(json.length);
const file = Buffer.concat([len, Buffer.from(json), Buffer.from(Int16Array.from(data).buffer)]);
writeFileSync(here('../src/assets/movimientos.bin'), file);
console.log(`${Object.keys(CLIPS).length} movimientos, ${data.length / w} instantes, ${(file.length / 1024).toFixed(0)} kB`);
