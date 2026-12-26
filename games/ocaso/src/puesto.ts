// El puesto del mercader: aparece donde acampa, con él detrás del mostrador.
import * as THREE from 'three';
import { createMerchant, geometry, poseMerchant, type Actor } from './actors.ts';
import type { Land, Vec } from './land.ts';

const TURN = -Math.PI / 4; // de cara a la cámara, para que no lo tape su toldo
export function createStall(scene: THREE.Scene, mat: THREE.Material) {
  const group = new THREE.Group(), who = { x: 0, z: 0 };
  let man: Actor | null = null, day = -1;
  group.visible = false;
  scene.add(group);
  return {
    update(land: Land, me: Vec | undefined, dt: number) {
      const { stall } = land, near = stall && me && Math.hypot(stall.x - me.x, stall.z - me.z) < 45;
      group.visible = Boolean(near);
      if (!stall || !near) return;
      if (!man) {
        const m = new THREE.Mesh(geometry('puesto'), mat);
        m.castShadow = m.receiveShadow = true;
        group.add(m);
        man = createMerchant();
        group.add(man.root);
      }
      if (day !== stall.day) {
        day = stall.day;
        group.children[0].position.set(stall.x, 0, stall.z);
        group.children[0].rotation.y = TURN;
        who.x = stall.x + 0.1 * Math.cos(TURN);
        who.z = stall.z - 0.1 * Math.sin(TURN);
        man.x = who.x; man.z = who.z;
      }
      // Mira a quien se acerca.
      const at = Math.hypot(me!.x - who.x, me!.z - who.z) < 9 ? Math.atan2(me!.x - who.x, me!.z - who.z) : Math.PI / 4, off = Math.atan2(Math.sin(at - Math.PI / 4), Math.cos(at - Math.PI / 4));
      poseMerchant(man, who.x, who.z, Math.PI / 4 + Math.max(-1.1, Math.min(1.1, off)), dt);
    },
  };
}
