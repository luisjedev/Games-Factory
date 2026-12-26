// Lo construido por los jugadores: instancias de cada pieza, puertas que se abren, tejados y la pieza por poner.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { geometry, materialOf } from './actors.ts';
import { block, unblock, type Fire } from './fuego.ts';
import { pieceInfo, recipeOf, type Piece } from './items.ts';
import { CELL, spot, type Land, type Vec } from './land.ts';
import { lifeMaterial } from './material.ts';
import { quarry, type Enemy } from './sim.ts';
import type { Stage } from './scene.ts';
import type { Terrain } from './terrain.ts';

const WALL = 2.5, RISE = 1.15, N = 32, EAVES = 0.13; // alto del muro, subida por celda, vértices por lado y alero
const TILE = 0.4, ROW = 0.45;

/** Piezas macizas: por dentro no se ven. La sombra, por las dos caras, que el tejado es una lámina. */
const solid = <M extends THREE.Material>(m: M) => Object.assign(m, { side: THREE.FrontSide, shadowSide: THREE.DoubleSide });

/** Tejado a cuatro aguas de una planta cualquiera: la altura es la distancia al borde. Las tejas son relieve real. */
export function roofGeometry(cells: [number, number][]) {
  const has = new Set(cells.map(([i, j]) => `${i}|${j}`)), high = new Map<string, number>();
  const solid = (i: number, j: number) => has.has(`${i}|${j}`);
  const inner = (i: number, j: number) => solid(i, j) && solid(i - 1, j) && solid(i, j - 1) && solid(i - 1, j - 1);
  const corners = cells.flatMap(([i, j]) => [[i, j], [i + 1, j], [i, j + 1], [i + 1, j + 1]]);
  for (const [i, j] of corners) high.set(`${i}|${j}`, inner(i, j) ? 9 : 0);
  for (let pass = 0; pass < 8; pass++) for (const [i, j] of corners) {
    const k = `${i}|${j}`, h = high.get(k)!;
    if (!h) continue;
    let low = h;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) low = Math.min(low, (high.get(`${i + a}|${j + b}`) ?? 0) + 1);
    if (low < h) high.set(k, low);
  }
  const pos: number[] = [], col: number[] = [], uv: number[] = [], idx: number[] = [];
  const hash = (a: number, b: number) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
  for (const [ci, cj] of cells) {
    const h = [high.get(`${ci}|${cj}`)!, high.get(`${ci + 1}|${cj}`)!, high.get(`${ci + 1}|${cj + 1}`)!, high.get(`${ci}|${cj + 1}`)!];
    const lo = Math.min(...h), hi = Math.max(...h), mid = lo === hi ? lo + 0.5 : (lo + hi) / 2;
    const out = [solid(ci - 1, cj), solid(ci + 1, cj), solid(ci, cj - 1), solid(ci, cj + 1)].map((v) => (v ? 0 : EAVES));
    const first = pos.length / 3;
    for (let a = 0; a <= N; a++) for (let b = 0; b <= N; b++) {
      const u = -out[0] + (a / N) * (1 + out[0] + out[1]), v = -out[2] + (b / N) * (1 + out[2] + out[3]);
      // Cuatro faldones que se juntan en el centro; en el alero se prolongan hacia abajo.
      const x = u - 0.5, z = v - 0.5;
      let y: number, gx: number, gz: number;
      if (Math.abs(x) > Math.abs(z)) { // faldón oeste o este
        const [p, q] = x < 0 ? [h[0], h[3]] : [h[1], h[2]];
        gx = ((p + q) / 2 - mid) * 2 * Math.sign(x);
        gz = q - p;
      } else {
        const [p, q] = z < 0 ? [h[0], h[1]] : [h[3], h[2]];
        gz = ((p + q) / 2 - mid) * 2 * Math.sign(z);
        gx = q - p;
      }
      y = mid + gx * x + gz * z;
      const wx = (ci + u) * CELL, wz = (cj + v) * CELL, steep = Math.hypot(gx, gz) || 1, dx = -gx / steep, dz = -gz / steep;
      const along = wx * dx + wz * dz, across = -wx * dz + wz * dx;
      const t = across / TILE, k = Math.floor(t), off = (t - k - 0.5) * 2, r = along / ROW, row = Math.floor(r), step = r - row;
      const round = Math.sqrt(Math.max(0, 1 - (off / 0.62) ** 2));
      pos.push(wx, WALL + y * RISE + round * 0.085 + step * 0.045, wz);
      const tone = 0.78 + hash(k, row) * 0.45, shade = (0.45 + 0.55 * Math.min(1, round * 1.6 + Math.max(0, Math.abs(off) - 0.75) * 1.4)) * (0.72 + 0.28 * Math.min(1, step * 5)) * tone;
      const moss = hash(k * 0.7 + 3, row + 9) > 0.9 ? 0.5 : 0;
      col.push(0.50 * shade * (1 - moss * 0.6), 0.165 * shade * (1 + moss * 0.35), 0.075 * shade * (1 + moss * 0.1));
      uv.push(0, 1);
      if (a < N && b < N) { const f = first + a * (N + 1) + b; idx.push(f, f + 1, f + N + 1, f + 1, f + N + 2, f + N + 1); }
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

/** Junta las celdas de tejado que se tocan. */
function regions(land: Land) {
  const left = new Set([...land.builds.keys()].filter((k) => k[0] === 't').map((k) => k.slice(2))), out: [number, number][][] = [];
  for (const start of left) {
    const group: [number, number][] = [], todo = [start];
    left.delete(start);
    while (todo.length) {
      const [i, j] = todo.pop()!.split('|').map(Number);
      group.push([i, j]);
      for (const k of [`${i - 1}|${j}`, `${i + 1}|${j}`, `${i}|${j - 1}`, `${i}|${j + 1}`]) if (left.delete(k)) todo.push(k);
    }
    out.push(group);
  }
  return out;
}

export function createBase(stage: Stage, terrain: Terrain) {
  const { scene } = stage;
  const wood = solid(lifeMaterial('#ffffff', 0.12, 'madera')), rock = solid(lifeMaterial('#ffffff', 0.12, 'piedra'));
  const LID = { x: 0.36, y: 0.51 }; // bisagra del cofre, medida desde su centro
  const HEAD = 1.02; // altura del eje del escorpión
  /** La pieza entera, con sus partes móviles, para el icono y para enseñar dónde irá. */
  const whole = new Map<Piece, THREE.BufferGeometry>();
  const shape = (p: Piece) => {
    const extra = p === 'escorpion' ? 'escorpion_alto' : p === 'huerto' ? 'cosecha' : '';
    if (p === 'tejado') return roofOne;
    if (!extra) return geometry(p);
    if (!whole.has(p)) whole.set(p, mergeGeometries([geometry(p), geometry(extra).clone().translate(0, p === 'escorpion' ? HEAD : 0, 0)]));
    return whole.get(p)!;
  };
  type Gun = { m: THREE.Mesh; key: string; kick: number };
  let guns: Gun[] = [], crops: { m: THREE.Mesh; key: string; k: number }[] = [];
  let group = new THREE.Group(), land: Land | null = null, rev = -1;
  scene.add(group);
  type Door = { m: THREE.Mesh; x: number; z: number; turn: number; open: number; side: number; shut: boolean };
  let lids: { m: THREE.Mesh; key: string; open: number }[] = [];
  let still: Fire[] = [], lit = ''; // fuegos fijos, y qué hornos arden
  const ovens = new Map<string, Fire>();
  let doors: Door[] = [], roofs: { m: THREE.Mesh<THREE.BufferGeometry, ReturnType<typeof lifeMaterial>>; cells: Set<string>; fade: number }[] = [];
  const dummy = new THREE.Object3D();
  dummy.rotation.order = 'YXZ';
  const ghostMat = new THREE.MeshBasicMaterial({ color: '#7dff9a', transparent: true, opacity: 0.42, depthWrite: false });
  const ghost = new THREE.Mesh(new THREE.BufferGeometry(), ghostMat), roofOne = roofGeometry([[0, 0]]).translate(-1, 0, -1);
  ghost.visible = false;
  ghost.renderOrder = 5;
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), ghostMat);
  plate.renderOrder = 5;
  plate.visible = false;
  scene.add(ghost, plate);

  // Lo golpeado se oscurece y se inclina según el aguante que le queda.
  const SOUND = new THREE.Color('#ffffff'), CHARRED = new THREE.Color('#5a3a30'), tint = new THREE.Color();
  const parts = new Map<string, { m: THREE.InstancedMesh; i: number }>(), worn = new Map<string, number>();
  function wear(key: string, k: number) {
    const p = parts.get(key);
    if (!p) return;
    p.m.setColorAt(p.i, tint.lerpColors(CHARRED, SOUND, k));
    p.m.instanceColor!.needsUpdate = true;
    p.m.getMatrixAt(p.i, dummy.matrix);
    dummy.matrix.decompose(dummy.position, dummy.quaternion, dummy.scale);
    const { layer, x, z } = spot(key), side = Math.sin(x * 7 + z * 3) > 0 ? 1 : -1, lean = (1 - k) * 0.13 * side;
    dummy.rotation.set(lean, layer === 'v' ? Math.PI / 2 : layer === 'h' ? 0 : (land!.builds.get(key)!.rot * Math.PI) / 2, 0);
    dummy.updateMatrix();
    p.m.setMatrixAt(p.i, dummy.matrix);
    p.m.instanceMatrix.needsUpdate = true;
    dummy.rotation.set(0, 0, 0);
  }

  function rebuild() {
    group.traverse((o) => { if (o instanceof THREE.InstancedMesh) o.dispose(); });
    for (const r of roofs) { r.m.geometry.dispose(); r.m.material.dispose(); }
    group.removeFromParent();
    group = new THREE.Group();
    scene.add(group);
    const before = new Map(doors.map((d) => [`${d.x}|${d.z}`, d]));
    const aimed = new Map(guns.map((g) => [g.key, g]));
    doors = [];
    roofs = [];
    guns = [];
    crops = [];
    lids = [];
    parts.clear();
    worn.clear();
    const lists = new Map<string, { x: number; z: number; r: number; key?: string }[]>(), posts = new Set<string>(), pillars = new Set<string>(), fires: Fire[] = [];
    ovens.clear();
    unblock(); // muros que tapan la luz del fuego
    const put = (name: string, x: number, z: number, r: number, key?: string) => { if (lists.has(name)) lists.get(name)!.push({ x, z, r, key }); else lists.set(name, [{ x, z, r, key }]); };
    for (const [key, b] of land!.builds) {
      const c = spot(key), turn = c.layer === 'v' ? Math.PI / 2 : 0;
      if (b.piece === 'tejado') continue;
      put(b.piece === 'cofre' ? 'cofre_base' : b.piece, c.x, c.z, c.layer === 'h' || c.layer === 'v' ? turn : (b.rot * Math.PI) / 2, key);
      if (b.piece === 'muro' || b.piece === 'puerta' || b.piece === 'sillar') {
        if (b.piece !== 'puerta') block(c.x - c.hx, c.z - c.hz, c.x + c.hx, c.z + c.hz);
        const ends = b.piece === 'sillar' ? pillars : posts;
        ends.add(`${c.i}|${c.j}`);
        ends.add(c.layer === 'v' ? `${c.i}|${c.j + 1}` : `${c.i + 1}|${c.j}`);
      }
      if (b.piece === 'escorpion' || b.piece === 'huerto') {
        const gun = b.piece === 'escorpion', m = new THREE.Mesh(geometry(gun ? 'escorpion_alto' : 'cosecha'), wood);
        m.position.set(c.x, gun ? HEAD : 0, c.z);
        m.rotation.y = gun ? aimed.get(key)?.m.rotation.y ?? (b.rot * Math.PI) / 2 : (b.rot * Math.PI) / 2;
        m.castShadow = m.receiveShadow = true;
        group.add(m);
        if (gun) guns.push({ m, key, kick: 0 }); else crops.push({ m, key, k: -1 });
      }
      if (b.piece === 'cofre') {
        const m = new THREE.Mesh(geometry('cofre_tapa'), wood), r = (b.rot * Math.PI) / 2;
        m.position.set(c.x - Math.cos(r) * LID.x, LID.y, c.z + Math.sin(r) * LID.x);
        m.rotation.set(0, r, 0, 'YXZ');
        m.castShadow = m.receiveShadow = true;
        group.add(m);
        lids.push({ m, key, open: 0 });
      }
      if (b.piece === 'puerta') {
        const m = new THREE.Mesh(geometry('hoja'), wood), old = before.get(`${c.x}|${c.z}`);
        m.position.set(c.x - Math.cos(turn) * 0.61, 0, c.z + Math.sin(turn) * 0.61);
        m.castShadow = m.receiveShadow = true;
        group.add(m);
        doors.push({ m, x: c.x, z: c.z, turn, open: old?.open ?? 0, side: old?.side ?? 1, shut: false });
      }
      if (b.piece === 'antorcha') fires.push({ x: c.x, y: 1.44, z: c.z, size: 0.52, kind: 'antorcha' });
      if (b.piece === 'hoguera') fires.push({ x: c.x, y: 0.1, z: c.z, size: 0.72, kind: 'hoguera' });
      if (b.piece === 'horno') ovens.set(key, { x: c.x + Math.cos((b.rot * Math.PI) / 2) * 0.47, y: 0.12, z: c.z - Math.sin((b.rot * Math.PI) / 2) * 0.47, size: 0.4, kind: 'horno', smoke: 1.6, turn: (b.rot * Math.PI) / 2 });
    }
    for (const k of pillars) { const [i, j] = k.split('|').map(Number); put('pilar', i * CELL, j * CELL, 0); posts.delete(k); }
    for (const k of posts) { const [i, j] = k.split('|').map(Number); put('poste', i * CELL, j * CELL, 0); }
    for (const [name, list] of lists) {
      const m = new THREE.InstancedMesh(geometry(name), materialOf(name, name === 'sillar' || name === 'pilar' ? rock : wood), list.length);
      list.forEach((o, i) => {
        dummy.position.set(o.x, 0, o.z);
        dummy.rotation.y = o.r;
        dummy.updateMatrix();
        m.setMatrixAt(i, dummy.matrix);
        m.setColorAt(i, SOUND);
        if (o.key) parts.set(o.key, { m, i });
      });
      if (name === 'suelo') m.renderOrder = 0.4; // tras los muebles y muros que lo tapan
      m.castShadow = name !== 'suelo';
      m.receiveShadow = true;
      group.add(m);
    }
    for (const cells of regions(land!)) {
      const m = new THREE.Mesh(roofGeometry(cells), solid(lifeMaterial('#ffffff', 0.12, 'madera')));
      m.renderOrder = -1; // el primero: lo que tapa ya no se pinta
      m.castShadow = m.receiveShadow = true;
      group.add(m);
      roofs.push({ m, cells: new Set(cells.map(([i, j]) => `${i}|${j}`)), fade: 0 });
    }
    still = fires;
    lit = '-';
    terrain.floors();
  }

  return {
    setLand(next: Land) { land = next; rev = -1; doors = []; },
    /** Retroceso del escorpión que acaba de disparar. */
    fire(key: string) { const g = guns.find((o) => o.key === key); if (g) g.kick = 1; },
    update(me: Vec | undefined, players: Vec[], enemies: Enemy[], time: number, dt: number, inside: string | null = null) {
      if (!land) return;
      if (land.rev !== rev) { rev = land.rev; rebuild(); }
      for (const [key, b] of land.builds) {
        const k = b.hp === undefined ? 1 : b.hp / pieceInfo(b.piece).hp!;
        if ((worn.get(key) ?? 1) !== k) { worn.set(key, k); wear(key, k); }
      }
      // El horno solo arde mientras funde.
      const hot = [...ovens].filter(([k]) => { const j = land!.builds.get(k)?.job; return j && time < j.at + j.n * recipeOf('horno', j.k).secs!; }), now = hot.map(([k]) => k).join();
      if (now !== lit) { lit = now; stage.setFires('base', [...still, ...hot.map(([, f]) => f)]); }
      for (const g of guns) {
        const c = spot(g.key), e = quarry(land, enemies, g.key);
        if (e) {
          const by = Math.atan2(-(e.z - c.z), e.x - c.x) - g.m.rotation.y;
          g.m.rotation.y += Math.atan2(Math.sin(by), Math.cos(by)) * (1 - Math.exp(-dt * 9));
        }
        g.kick = Math.max(0, g.kick - dt * 4);
        g.m.position.set(c.x - Math.cos(g.m.rotation.y) * 0.16 * g.kick, HEAD, c.z + Math.sin(g.m.rotation.y) * 0.16 * g.kick);
      }
      for (const o of crops) {
        const k = Math.round(Math.max(0, Math.min(1, 1 - ((land.builds.get(o.key)?.at ?? 0) - time) / 300)) * 40) / 40;
        if (k === o.k) continue;
        o.k = k;
        o.m.visible = k > 0;
        o.m.scale.set(0.55 + k * 0.45, 0.15 + k * 0.85, 0.55 + k * 0.45);
        o.m.position.y = 0.26 * (1 - o.m.scale.y); // brota de la tierra, no del suelo
      }
      for (const o of lids) { // se abre mientras miras dentro
        o.open += ((o.key === inside ? 1 : 0) - o.open) * (1 - Math.exp(-dt * 9));
        o.m.rotation.z = o.open * 1.85;
      }
      for (const d of doors) {
        const near = players.find((p) => Math.hypot(p.x - d.x, p.z - d.z) < 1.9);
        // Se abre hacia el otro lado de quien llega.
        if (near && d.open < 0.05) d.side = Math.sign((near.x - d.x) * Math.sin(d.turn) + (near.z - d.z) * Math.cos(d.turn)) || 1;
        d.open += ((near ? 1 : 0) - d.open) * (1 - Math.exp(-dt * (near ? 13 : 6)));
        const shut = d.open < 0.4, a = Math.abs(Math.cos(d.turn)), b = Math.abs(Math.sin(d.turn));
        if (shut !== d.shut) { d.shut = shut; block(d.x - a - 0.1, d.z - b - 0.1, d.x + a + 0.1, d.z + b + 0.1, shut); } // abierta, deja salir la luz
        d.m.rotation.y = d.turn + d.open * d.side * 1.75;
      }
      // Bajo techo, ese tejado se deshace para ver el interior.
      const cell = me && `${Math.floor(me.x / CELL)}|${Math.floor(me.z / CELL)}`;
      for (const r of roofs) {
        r.fade = Math.max(0, Math.min(1, r.fade + (cell && r.cells.has(cell) ? dt : -dt) * 5));
        r.m.material.u.uFade.value = r.fade;
        r.m.visible = r.fade < 1;
      }
    },
    /** Enseña dónde quedaría una pieza, en verde o en rojo. Sin `key`, la quita. */
    preview(piece: Piece, key: string | null, rot: number, ok: boolean) {
      ghost.visible = plate.visible = key !== null;
      if (!key) return;
      const c = spot(key), edge = c.layer === 'v' || c.layer === 'h';
      ghost.geometry = shape(piece);
      ghost.position.set(c.x, 0.02, c.z);
      ghost.rotation.y = edge ? (c.layer === 'v' ? Math.PI / 2 : 0) : piece === 'tejado' ? 0 : (rot * Math.PI) / 2;
      plate.position.set(c.x, 0.09, c.z);
      plate.scale.set(c.hx * 2, 1, c.hz * 2);
      ghostMat.color.set(ok ? '#7dff9a' : '#ff5a44');
    },
    icon: (piece: Piece) => stage.icon(piece, shape(piece)),
  };
}
