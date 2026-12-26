// Efectos: estelas de los golpes, destellos, chispas, polvo, cuerpos que caen y números de daño.
import * as THREE from 'three';
import { limp, release, type Actor } from './actors.ts';
import { blowOf, edges } from './golpes.ts';
import type { Stage } from './scene.ts';
import { moveOf, type Player } from './sim.ts';

const SPARKS = 500, PUFFS = 220;
const TAU = Math.PI * 2;

const TRAIL = {
  vertexShader: 'attribute vec2 arc; varying vec2 vA; void main(){ vA = arc; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  // La hoja barre el arco: cabeza brillante y cola que se deshilacha. En las estocadas, corre hacia la punta.
  fragmentShader: `varying vec2 vA; uniform float uT, uDir, uTurns; uniform vec3 uColor;
    float h(float n){ return fract(sin(n * 91.7) * 4375.5); }
    void main(){
      float u = uDir > 0.0 ? vA.x : 1.0 - vA.x, head = uT * 1.55 * uTurns;
      if (uTurns > 1.0) u += floor(head - u);
      float behind = head - u;
      float v = clamp(vA.y, 0.001, 1.0), tail = clamp(behind / 0.7, 0.0, 1.0);
      // Media luna: ancha junto a la hoja y afilada hacia la cola.
      float inner = mix(0.05, 0.86, pow(tail, 0.7)), k = clamp((v - inner) / (1.0 - inner), 0.0, 1.0);
      float a = smoothstep(0.0, 0.07, behind) * step(0.0, u) * pow(1.0 - tail, 1.3);
      a *= pow(k, 1.5) * (1.0 - smoothstep(0.92, 1.0, v)) * (0.7 + 0.3 * h(floor(v * 15.0))) * (1.0 - smoothstep(0.7, 1.0, uT));
      vec3 c = mix(uColor, vec3(1.0, 0.95, 0.85), pow(k, 5.0) * (1.0 - tail));
      gl_FragColor = vec4(c * 1.15, min(0.9, a * 1.25));
    }`,
};

/** Destello en estrella y disco suave, dibujados una vez en un lienzo. */
function spriteTexture(rays: number) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.translate(64, 64);
  const soft = g.createRadialGradient(0, 0, 0, 0, 0, 62);
  soft.addColorStop(0, '#fff');
  soft.addColorStop(0.25, rays ? '#ffffff90' : '#ffffffb0');
  soft.addColorStop(1, '#ffffff00');
  g.fillStyle = soft;
  if (!rays) g.fillRect(-64, -64, 128, 128);
  for (let i = 0; i < rays; i++) {
    g.save();
    g.rotate((i / rays) * TAU);
    g.beginPath();
    g.moveTo(0, -5);
    g.lineTo(i % 2 ? 62 : 38, 0);
    g.lineTo(0, 5);
    g.fill();
    g.restore();
  }
  return new THREE.CanvasTexture(c);
}

export function createFx(stage: Stage, labels: HTMLElement) {
  const { scene, camera } = stage;
  type Trail = { m: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; t: number; dur: number };
  const trails: Trail[] = [], shapes = new Map<string, THREE.BufferGeometry>();

  // Las chispas son instancias que se reciclan: ningún golpe crea objetos nuevos.
  const sparks = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.05), new THREE.MeshBasicMaterial(), SPARKS);
  sparks.frustumCulled = false;
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < SPARKS; i++) { sparks.setMatrixAt(i, zero); sparks.setColorAt(i, new THREE.Color('#fff')); }
  scene.add(sparks);
  const bits = Array.from({ length: SPARKS }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, max: 1, size: 1, g: 18 }));
  let next = 0;
  const dummy = new THREE.Object3D(), color = new THREE.Color(), at = new THREE.Vector3();

  // Destellos y polvo son sprites de una reserva fija.
  const star = spriteTexture(8), soft = spriteTexture(0);
  const pool2 = Array.from({ length: PUFFS }, () => {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false }));
    m.visible = false;
    m.renderOrder = 4;
    scene.add(m);
    return { m, t: 1, dur: 1, from: 1, to: 1, alpha: 1, vy: 0, vx: 0, vz: 0 };
  });
  let nextPuff = 0;
  function sprite(x: number, y: number, z: number, o: { star?: boolean; tint: string; glow?: number; from: number; to: number; dur: number; alpha: number; vx?: number; vy?: number; vz?: number }) {
    const s = pool2[nextPuff];
    nextPuff = (nextPuff + 1) % PUFFS;
    const mat = s.m.material;
    mat.map = o.star ? star : soft;
    mat.blending = o.glow ? THREE.AdditiveBlending : THREE.NormalBlending;
    mat.color.set(o.tint).multiplyScalar(o.glow ?? 1);
    mat.rotation = Math.random() * TAU;
    s.m.position.set(x, y, z);
    s.m.visible = true;
    Object.assign(s, { t: 0, dur: o.dur, from: o.from, to: o.to, alpha: o.alpha, vx: o.vx ?? 0, vy: o.vy ?? 0, vz: o.vz ?? 0 });
  }

  const pool = Array.from({ length: 24 }, () => {
    const el = document.createElement('span');
    el.hidden = true;
    labels.append(el);
    return { el, x: 0, y: 0, z: 0, t: 9 };
  });
  let nextLabel = 0, ember = 0;
  const falling: { a: Actor; t: number; dx: number; dz: number }[] = [];

  function project(el: HTMLElement, x: number, y: number, z: number, scale = 1) {
    at.set(x, y, z).project(camera);
    el.style.transform = `translate(${(((at.x + 1) / 2) * innerWidth).toFixed(1)}px, ${(((1 - at.y) / 2) * innerHeight).toFixed(1)}px) translate(-50%, -50%) scale(${scale.toFixed(2)})`;
  }
  const trailMaterial = () => new THREE.ShaderMaterial({ ...TRAIL, transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uT: { value: 0 }, uDir: { value: 1 }, uTurns: { value: 1 }, uColor: { value: new THREE.Color() } } });

  /** Corona de `arc` radianes con su posición en el arco (x) y en el radio (y). El frente es +X. */
  function ring(range: number, arc: number) {
    const key = `${range}|${arc}`;
    let g = shapes.get(key);
    if (g) return g;
    const N = 40, M = 6, pos: number[] = [], uv: number[] = [], idx: number[] = [];
    const thrust = arc < 1;
    for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) {
      const u = i / N, v = j / M;
      if (thrust) { // estocada: huso a lo largo del arma
        const w = 0.2 * Math.sin(Math.PI * Math.min(1, u * 0.75 + 0.25)) ** 0.8 * (1 - u ** 4);
        pos.push(0.5 + u * (range - 0.4), 0, (v - 0.5) * 2 * w);
        uv.push(u, 0.92 - Math.abs(v - 0.5) * 1.5);
      } else {
        const r = range * (0.3 + 0.68 * v), a = (u - 0.5) * arc;
        pos.push(Math.cos(a) * r, 0.1 * (0.5 - v), -Math.sin(a) * r);
        uv.push(u, v);
      }
      if (i < N && j < M) { const k = i * (M + 1) + j; idx.push(k, k + 1, k + M + 1, k + 1, k + M + 2, k + M + 1); }
    }
    g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('arc', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    shapes.set(key, g);
    return g;
  }
  // Un material sin usar mantiene compilado el shader de las estelas, que se crean y destruyen en plena pelea.
  const keep = new THREE.Mesh(ring(2, 2), trailMaterial());

  function burst(x: number, y: number, z: number, n: number, tint: string, speed = 6, size = 1, glow = 2.5, dir?: number) {
    color.set(tint).multiplyScalar(glow);
    for (let i = 0; i < n; i++) {
      const b = bits[next], a = dir === undefined ? Math.random() * TAU : dir + (Math.random() - 0.5) * 1.5, v = speed * (0.35 + Math.random() * 0.9);
      b.p.set(x, y, z);
      b.v.set(Math.sin(a) * v, 0.8 + Math.random() * speed * 0.6, Math.cos(a) * v);
      b.life = b.max = 0.22 + Math.random() * 0.35;
      b.size = size * (0.6 + Math.random() * 0.8);
      b.g = 18;
      sparks.setColorAt(next, color);
      next = (next + 1) % SPARKS;
    }
    sparks.instanceColor!.needsUpdate = true;
  }
  function dustAt(x: number, z: number, n: number, size = 1) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, v = 0.6 + Math.random() * 1.4;
      sprite(x + Math.sin(a) * 0.2, 0.2 + Math.random() * 0.2, z + Math.cos(a) * 0.2, { tint: '#8d7355', from: 0.3 * size, to: (0.9 + Math.random() * 0.6) * size, dur: 0.45 + Math.random() * 0.25, alpha: 0.3, vx: Math.sin(a) * v, vz: Math.cos(a) * v, vy: 0.5 });
    }
  }

  return {
    project, keep, burst, dust: dustAt,
    /** Impacto: estrella, resplandor y chispas en la dirección del golpe. */
    impact(x: number, z: number, dir: number, strong: boolean, tint = '#ffb050') {
      const px = x - Math.sin(dir) * 0.35, pz = z - Math.cos(dir) * 0.35, k = strong ? 1.5 : 1;
      sprite(px, 1.05, pz, { star: true, tint: '#fff0d0', glow: 2.2, from: 0.7 * k, to: 1.7 * k, dur: 0.12, alpha: 1 });
      sprite(px, 1.05, pz, { tint, glow: 1.1, from: 1.1 * k, to: 1.9 * k, dur: 0.18, alpha: 0.7 });
      burst(px, 1.05, pz, strong ? 16 : 9, tint, strong ? 10 : 7.5, 1, 3, dir);
    },
    /** Rayo quebrado entre dos puntos. */
    bolt(x: number, z: number, x2: number, z2: number) {
      const n = Math.ceil(Math.hypot(x2 - x, z2 - z) / 0.16);
      let off = 0;
      for (let i = 0; i <= n; i++) {
        const k = i / n;
        if (i % 3 === 0) off = (Math.random() - 0.5) * 0.7 * Math.sin(k * Math.PI);
        sprite(x + (x2 - x) * k + off * 0.7, 1.1 + off, z + (z2 - z) * k - off * 0.7, { tint: '#ffe98a', glow: 1.3, from: 0.24, to: 0.08, dur: 0.18, alpha: 0.65 });
      }
      burst(x2, 1.1, z2, 6, '#fff0a0', 5, 0.7, 2.5);
    },
    /** Onda que se abre por el suelo. */
    shock(x: number, z: number, range: number, tint: string) {
      const m = new THREE.Mesh(ring(range, TAU), trailMaterial()), u = m.material.uniforms;
      u.uTurns.value = 3;
      u.uColor.value.set(tint);
      m.position.set(x, 0.35, z);
      m.renderOrder = 3;
      scene.add(m);
      trails.push({ m, t: 0, dur: 0.42 });
      for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; burst(x + Math.sin(a), 0.4, z + Math.cos(a), 1, tint, 8, 1, 2.5, a); }
      dustAt(x, z, 8, 1.6);
    },
    /** Estallido de un orbe, del tamaño de lo que alcanza. */
    blast(x: number, z: number, r: number) {
      sprite(x, 1.05, z, { star: true, tint: '#f1e6ff', glow: 2, from: 0.6 * r, to: 1.5 * r, dur: 0.14, alpha: 1 });
      sprite(x, 0.9, z, { tint: '#a06cff', glow: 1.2, from: 1.1 * r, to: 2.2 * r, dur: 0.3, alpha: 0.7 });
      burst(x, 1, z, 8 + Math.round(r * 6), '#c9a2ff', 3 + r * 2.4, 0.9, 3);
    },
    /** Rastro de un orbe en vuelo. */
    trace(x: number, z: number, r: number) {
      sprite(x + (Math.random() - 0.5) * 0.2, 1.15 + (Math.random() - 0.5) * 0.2, z + (Math.random() - 0.5) * 0.2, { tint: '#9a66ff', glow: 1.3, from: 0.26 + r * 0.16, to: 0.05, dur: 0.28, alpha: 0.7 });
    },
    /** Lo que se ve de un enemigo que arde o está helado. */
    ail(x: number, z: number, burning: boolean, cold: boolean) {
      const dx = (Math.random() - 0.5) * 0.7, dz = (Math.random() - 0.5) * 0.7;
      if (burning) sprite(x + dx, 0.5 + Math.random() * 0.7, z + dz, { tint: '#ff7a2a', glow: 1.6, from: 0.42, to: 0.1, dur: 0.4, alpha: 0.75, vy: 1.6 });
      if (cold) sprite(x + dx, 0.3 + Math.random(), z + dz, { tint: '#a8e4ff', glow: 1.3, from: 0.12, to: 0.4, dur: 0.6, alpha: 0.5, vy: -0.3 });
    },
    /** Estela del golpe de un jugador, con la forma real de su alcance. */
    swing(p: Player, parent: THREE.Object3D, tint: string) {
      const m = moveOf(p);
      if (m.arrows) return;
      const spin = m.arc > 6 && !m.quake, cuts = edges(blowOf(p)), chop = m.quake;
      for (const [x, y, z] of spin || m.arc < 1 ? [[0, 0, -1]] : cuts) {
        const trail = new THREE.Mesh(ring(m.range, chop || Math.abs(y) >= Math.abs(z) ? 2.1 : m.arc), trailMaterial()), u = trail.material.uniforms;
        u.uTurns.value = spin ? 2 : 1;
        u.uColor.value.set(tint);
        // La corona barre hacia su -Z: se lleva ahí el filo, y así va por el mismo plano que la hoja.
        const back = new THREE.Vector3(-x, -y, -z).normalize(), ahead = new THREE.Vector3(1, 0, 0);
        trail.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(ahead, new THREE.Vector3().crossVectors(back, ahead), back));
        trail.position.y = 1.1;
        trail.frustumCulled = false;
        trail.renderOrder = 3;
        parent.add(trail);
        trails.push({ m: trail, t: 0, dur: spin ? 0.52 : m.arc < 1 ? 0.24 : m.arc > 3 ? 0.34 : 0.28 });
      }
    },
    number(x: number, z: number, text: string, kind: string) {
      const l = pool[nextLabel];
      nextLabel = (nextLabel + 1) % pool.length;
      Object.assign(l, { x: x + (Math.random() - 0.5) * 0.7, y: 2.85, z, t: 0 });
      l.el.textContent = text;
      l.el.className = kind;
      l.el.hidden = false;
    },
    /** Un enemigo muerto sale despedido, cae y se deshace. */
    fall(a: Actor, dir: number) { falling.push({ a, t: 0, dx: Math.sin(dir) * 7, dz: Math.cos(dir) * 7 }); },
    clear() {
      for (const f of falling) release(f.a);
      falling.length = 0;
    },
    update(dt: number) {
      for (let i = trails.length - 1; i >= 0; i--) {
        const f = trails[i];
        f.t += dt;
        f.m.material.uniforms.uT.value = f.t / f.dur;
        if (f.t < f.dur) continue;
        f.m.removeFromParent();
        f.m.material.dispose();
        trails.splice(i, 1);
      }
      // Pavesas de los braseros.
      if ((ember += dt) > 0.09) {
        ember = 0;
        const fires = stage.fires, f = fires[Math.floor(Math.random() * fires.length)];
        if (f) {
          burst(f.x + (Math.random() - 0.5) * 0.4, f.y, f.z, 1, '#ff8a30', 0.7, 0.6, 3);
          const b = bits[(next + SPARKS - 1) % SPARKS];
          b.g = -1.2;
          b.life = b.max = 1.3 + Math.random();
        }
      }
      bits.forEach((b, i) => {
        if (b.life <= 0) return;
        b.life -= dt;
        b.v.y -= b.g * dt;
        b.p.addScaledVector(b.v, dt);
        if (b.p.y < 0.05) { b.p.y = 0.05; b.v.set(b.v.x * 0.5, 0, b.v.z * 0.5); }
        if (b.life <= 0) sparks.setMatrixAt(i, zero);
        else {
          // Se estira en el sentido en que vuela.
          const k = (b.size * b.life) / b.max;
          dummy.position.copy(b.p);
          dummy.lookAt(at.copy(b.p).add(b.v));
          dummy.scale.set(k * 0.7, k * 0.7, k * (1 + Math.min(4, b.v.length() * 0.45)));
          dummy.updateMatrix();
          sparks.setMatrixAt(i, dummy.matrix);
        }
        sparks.instanceMatrix.needsUpdate = true;
      });
      for (const s of pool2) {
        if (!s.m.visible) continue;
        s.t += dt;
        const k = s.t / s.dur;
        if (k >= 1) { s.m.visible = false; continue; }
        s.m.scale.setScalar(s.from + (s.to - s.from) * (1 - (1 - k) ** 2));
        s.m.material.opacity = s.alpha * (1 - k) ** 1.3;
        s.m.position.x += s.vx * dt * (1 - k);
        s.m.position.y += s.vy * dt;
        s.m.position.z += s.vz * dt * (1 - k);
      }
      for (const l of pool) {
        if (l.t > 0.75) { l.el.hidden = true; continue; }
        l.t += dt;
        const pop = l.t < 0.1 ? 0.6 + l.t * 8 : Math.max(1, 1.4 - (l.t - 0.1) * 4);
        project(l.el, l.x, l.y + (1 - (1 - l.t / 0.75) ** 2) * 1.1, l.z, pop);
        l.el.style.opacity = String(Math.min(1, (0.75 - l.t) * 5));
      }
      for (let i = falling.length - 1; i >= 0; i--) {
        const f = falling[i];
        f.t += dt;
        const drag = Math.exp(-dt * 5);
        f.a.root.position.x += f.dx * dt;
        f.a.root.position.z += f.dz * dt;
        f.dx *= drag;
        f.dz *= drag;
        f.a.root.position.y = Math.max(0, Math.sin(Math.min(1, f.t * 3.2) * Math.PI)) * 0.45;
        f.a.mat.u.uFlash.value = Math.max(0, 0.8 - f.t * 6);
        f.a.mat.u.uFade.value = Math.max(0, (f.t - 0.75) * 1.7);
        limp(f.a, dt, Math.min(1, f.t * 4));
        if (f.t < 1.35) continue;
        release(f.a);
        falling.splice(i, 1);
      }
    },
  };
}
