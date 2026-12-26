// Lo que se ve al pescar: el sedal, la boya y el pez que salta a las manos.
import * as THREE from 'three';
import { geometry, type Actor } from './actors.ts';
import type { Land, Vec } from './land.ts';
import { biting, castSpot, type Player } from './sim.ts';

const FLY = [0.3, 0.75], SEA = -0.08, SAG = 9; // cuándo vuela la boya, altura del agua y tramos del sedal
type Rod = { line: THREE.Line; float: THREE.Mesh; wet: boolean; bit: boolean };

export function createRods(scene: THREE.Scene, mat: THREE.Material) {
  const rods = new Map<number, Rod>(), fish: { m: THREE.Mesh; t: number; by: number; from: Vec }[] = [];
  const thread = new THREE.LineBasicMaterial({ color: '#f4ecd8', transparent: true, opacity: 0.75 }), tip = new THREE.Vector3(), end = new THREE.Vector3();
  function rod(): Rod {
    const line = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(SAG * 3), 3)), thread), float = new THREE.Mesh(geometry('boya'), mat);
    line.frustumCulled = false;
    scene.add(line, float);
    return { line, float, wet: false, bit: false };
  }
  function drop(id: number, r: Rod) {
    r.line.removeFromParent();
    r.line.geometry.dispose();
    r.float.removeFromParent();
    rods.delete(id);
  }
  return {
    /** Un pez salta del agua hacia quien lo ha sacado. */
    leap(by: number, from: Vec) {
      const m = new THREE.Mesh(geometry('item_pescado'), mat);
      m.scale.setScalar(1.5);
      scene.add(m);
      fish.push({ m, t: 0, by, from: { x: from.x, z: from.z } });
    },
    /** Devuelve las salpicaduras de este fotograma: al caer la boya y al picar. */
    update(players: Player[], actors: Map<number, Actor>, land: Land, dt: number) {
      const splashes: (Vec & { bite: boolean })[] = [];
      for (const [id, r] of rods) if (!players.some((p) => p.id === id && p.act === 'pesca')) drop(id, r);
      for (const p of players) {
        const at = p.act === 'pesca' && castSpot(land, p), held = actors.get(p.id)?.held.right;
        if (!at || !held) continue;
        let r = rods.get(p.id);
        if (!r) rods.set(p.id, (r = rod()));
        held.updateWorldMatrix(true, false);
        tip.set(1.9, 0, 0).applyMatrix4(held.matrixWorld);
        const k = Math.max(0, Math.min(1, (p.t - FLY[0]) / (FLY[1] - FLY[0]))), bite = biting(p);
        end.set(at.x, bite ? SEA - 0.1 + 0.07 * Math.sin(p.t * 26) : SEA + 0.03 * Math.sin(p.t * 2.4), at.z);
        if (k < 1) { end.lerpVectors(tip, end, k); end.y += Math.sin(k * Math.PI) * 1.2; }
        r.float.position.copy(end);
        r.float.rotation.z = 0.15 * Math.sin(p.t * 1.7);
        const pos = r.line.geometry.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < SAG; i++) {
          const u = i / (SAG - 1);
          pos.setXYZ(i, tip.x + (end.x - tip.x) * u, tip.y + (end.y + 0.12 - tip.y) * u - (bite ? 0 : 0.35 * k * Math.sin(u * Math.PI)), tip.z + (end.z - tip.z) * u);
        }
        pos.needsUpdate = true;
        if (k === 1 && !r.wet) { r.wet = true; splashes.push({ ...at, bite: false }); }
        if (bite && !r.bit) splashes.push({ ...at, bite: true });
        r.bit = bite;
      }
      for (const f of fish) {
        const to = players.find((p) => p.id === f.by), u = (f.t += dt) / 0.55;
        if (to && u < 1) {
          f.m.position.set(f.from.x + (to.x - f.from.x) * u, SEA + 1.1 * u + Math.sin(u * Math.PI) * 1.5, f.from.z + (to.z - f.from.z) * u);
          f.m.rotation.set(0, f.t * 5, 0.6 * Math.sin(f.t * 30));
        } else { f.t = 9; f.m.removeFromParent(); }
      }
      while (fish.length && fish[0].t >= 9) fish.shift();
      return splashes;
    },
    clear() {
      for (const [id, r] of rods) drop(id, r);
      for (const f of fish.splice(0)) f.m.removeFromParent();
    },
  };
}
