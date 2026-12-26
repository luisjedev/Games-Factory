// El puesto del mercader: aparece donde acampa, con él detrás del mostrador.
import * as THREE from 'three';
import { createPlayer, dress, geometry, posePlayer, type Actor } from './actors.ts';
import { make, bare } from './equipo.ts';
import type { Land, Vec } from './land.ts';
import { addPlayer, newWorld } from './sim.ts';

const TURN = -Math.PI / 4; // de cara a la cámara, para que no lo tape su toldo
export function createStall(scene: THREE.Scene, mat: THREE.Material) {
  const group = new THREE.Group(), who = addPlayer(newWorld(1), 0, '');
  let man: Actor | null = null, day = -1;
  group.visible = false;
  scene.add(group);
  Object.assign(who, { inv: 0, w: 3, eq: { ...bare(), pecho: make('pecho_lino'), casco: make('casco_lino'), pantalones: make('pantalones_lino'), botas: make('botas_cuero'), hombreras: make('hombreras_lino') } });
  return {
    update(land: Land, me: Vec | undefined, dt: number) {
      const { stall } = land, near = stall && me && Math.hypot(stall.x - me.x, stall.z - me.z) < 45;
      group.visible = Boolean(near);
      if (!stall || !near) return;
      if (!man) {
        const m = new THREE.Mesh(geometry('puesto'), mat);
        m.castShadow = m.receiveShadow = true;
        group.add(m);
        man = createPlayer(0, '#6b4a94');
        dress(man, who.eq);
        man.root.traverse((o) => { if (o instanceof THREE.Mesh && o.material === man!.ghost) o.visible = false; }); // sin silueta a través del mostrador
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
      who.a = Math.PI / 4 + Math.max(-1.1, Math.min(1.1, off));
      posePlayer(man, who, dt);
      for (const o of [man.held.right, man.held.left]) if (o) o.visible = false; // la postura de dos armas, con las manos vacías
    },
  };
}
