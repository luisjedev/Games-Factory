// Efectos: estelas de los golpes, chispas, cuerpos que caen y números de daño.
import * as THREE from 'three';
import type { Stage } from './scene.ts';
import { moveOf, type Player } from './sim.ts';

const SPARKS = 400;
const TAU = Math.PI * 2;

export function createFx(stage: Stage, labels: HTMLElement) {
  const { scene, camera } = stage;
  const trails: { m: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; t: number; dur: number; spin: number }[] = [];
  const shapes = new Map<string, THREE.BufferGeometry>();

  // Las chispas son instancias que se reciclan: ningún golpe crea objetos nuevos.
  const sparks = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(0.11), new THREE.MeshBasicMaterial(), SPARKS);
  sparks.frustumCulled = false;
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < SPARKS; i++) { sparks.setMatrixAt(i, zero); sparks.setColorAt(i, new THREE.Color('#fff')); }
  scene.add(sparks);
  const bits = Array.from({ length: SPARKS }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, max: 1, size: 1 }));
  let next = 0;
  const dummy = new THREE.Object3D(), color = new THREE.Color(), at = new THREE.Vector3();

  const pool = Array.from({ length: 24 }, () => {
    const el = document.createElement('span');
    el.hidden = true;
    labels.append(el);
    return { el, x: 0, y: 0, z: 0, t: 9 };
  });
  let nextLabel = 0;
  const falling: { root: THREE.Object3D; mat: THREE.Material; t: number; a: number }[] = [];

  function project(el: HTMLElement, x: number, y: number, z: number) {
    at.set(x, y, z).project(camera);
    el.style.transform = `translate(${(((at.x + 1) / 2) * innerWidth).toFixed(1)}px, ${(((1 - at.y) / 2) * innerHeight).toFixed(1)}px) translate(-50%, -50%)`;
  }

  // Un material sin usar mantiene compilado el shader de las estelas, que se crean y destruyen en plena pelea.
  const keep = new THREE.Mesh(new THREE.PlaneGeometry().setAttribute('color', new THREE.BufferAttribute(new Float32Array(16), 4)),
    new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));

  return {
    project,
    keep,
    burst(x: number, y: number, z: number, n: number, tint: string, speed = 6, size = 1) {
      color.set(tint);
      for (let i = 0; i < n; i++) {
        const b = bits[next], a = Math.random() * TAU, v = speed * (0.4 + Math.random() * 0.8);
        b.p.set(x, y, z);
        b.v.set(Math.sin(a) * v, 1.5 + Math.random() * speed * 0.7, Math.cos(a) * v);
        b.life = b.max = 0.25 + Math.random() * 0.35;
        b.size = size * (0.6 + Math.random() * 0.8);
        sparks.setColorAt(next, color);
        next = (next + 1) % SPARKS;
      }
      sparks.instanceColor!.needsUpdate = true;
    },
    /** Estela del golpe de un jugador, con la forma real de su alcance. */
    swing(p: Player, parent: THREE.Object3D, tint: string) {
      const m = moveOf(p);
      if (m.arrows) return;
      const key = `${m.range}|${m.arc}`;
      let g = shapes.get(key);
      if (!g) {
        g = new THREE.RingGeometry(m.arc > 1 ? m.range * 0.62 : 0.9, m.range, 30, 3, -m.arc / 2, m.arc).rotateX(-Math.PI / 2).rotateY(-Math.PI / 2);
        // El borde interior se apaga: queda un filo de luz y no un trozo de tarta.
        const pos = g.attributes.position, c = new Float32Array(pos.count * 4);
        for (let i = 0; i < pos.count; i++) {
          const k = (Math.hypot(pos.getX(i), pos.getZ(i)) / m.range - 0.6) / 0.4;
          c.set([1, 1, 1, Math.max(0, k) ** 2], i * 4);
        }
        g.setAttribute('color', new THREE.BufferAttribute(c, 4));
        shapes.set(key, g);
      }
      const mat = new THREE.MeshBasicMaterial({ color: tint, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
      const trail = new THREE.Mesh(g, mat);
      trail.position.y = 0.95;
      trail.renderOrder = 3;
      parent.add(trail);
      trails.push({ m: trail, t: 0, dur: m.arc > 6 ? 0.45 : 0.2, spin: m.arc > 6 ? 14 : 0 });
    },
    number(x: number, z: number, text: string, kind: string) {
      const l = pool[nextLabel];
      nextLabel = (nextLabel + 1) % pool.length;
      Object.assign(l, { x: x + (Math.random() - 0.5) * 0.7, y: 2, z, t: 0 });
      l.el.textContent = text;
      l.el.className = kind;
      l.el.hidden = false;
    },
    /** Un enemigo muerto cae, se hunde y desaparece. */
    fall(root: THREE.Object3D, mat: THREE.Material) { falling.push({ root, mat, t: 0, a: Math.random() < 0.5 ? -1 : 1 }); },
    update(dt: number) {
      for (let i = trails.length - 1; i >= 0; i--) {
        const f = trails[i];
        f.t += dt;
        f.m.material.opacity = Math.max(0, 0.75 * (1 - f.t / f.dur));
        f.m.rotation.y -= f.spin * dt;
        if (f.t < f.dur) continue;
        f.m.removeFromParent();
        f.m.material.dispose();
        trails.splice(i, 1);
      }
      bits.forEach((b, i) => {
        if (b.life <= 0) return;
        b.life -= dt;
        b.v.y -= 18 * dt;
        b.p.addScaledVector(b.v, dt);
        if (b.p.y < 0.05) { b.p.y = 0.05; b.v.set(b.v.x * 0.5, 0, b.v.z * 0.5); }
        if (b.life <= 0) sparks.setMatrixAt(i, zero);
        else {
          dummy.position.copy(b.p);
          dummy.rotation.set(b.life * 20, b.life * 13, 0);
          dummy.scale.setScalar((b.size * b.life) / b.max);
          dummy.updateMatrix();
          sparks.setMatrixAt(i, dummy.matrix);
        }
        sparks.instanceMatrix.needsUpdate = true;
      });
      for (const l of pool) {
        if (l.t > 0.7) { l.el.hidden = true; continue; }
        l.t += dt;
        project(l.el, l.x, l.y + l.t * 2.2, l.z);
        l.el.style.opacity = String(Math.min(1, 2.4 - l.t * 3.4));
      }
      for (let i = falling.length - 1; i >= 0; i--) {
        const f = falling[i];
        f.t += dt;
        f.root.rotation.z = f.a * Math.min(1, f.t * 5) * (Math.PI / 2);
        f.root.position.y = f.t < 0.5 ? 0.35 * Math.min(1, f.t * 5) : 0.35 - (f.t - 0.5) * 1.6;
        if (f.t < 1.4) continue;
        scene.remove(f.root);
        f.mat.dispose();
        falling.splice(i, 1);
      }
    },
  };
}
