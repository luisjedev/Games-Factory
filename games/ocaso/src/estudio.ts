// Solo para pruebas: retrata a un personaje suelto desde varios lados y mide su postura respecto a donde apunta.
import * as THREE from 'three';
import type { Actor } from './actors.ts';

let gl: THREE.WebGLRenderer, scene: THREE.Scene, floor: THREE.Group;
const V = () => new THREE.Vector3(), deg = (r: number) => Math.round((r * 180) / Math.PI);

/** `views`: [giro alrededor, altura] en grados; 0 lo mira de frente y 90 desde su derecha. La flecha del suelo es hacia donde apunta. */
export function studio(a: Actor, aim: number, views: [number, number][], size = 240, wide = 3.4, dressing: THREE.Object3D[] = []) {
  if (!gl) {
    gl = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.setScissorTest(true);
    scene = new THREE.Scene();
    scene.background = new THREE.Color('#8f9aa6');
    const sun = new THREE.DirectionalLight('#fff4e0', 3);
    sun.position.set(3, 6, 2);
    scene.add(sun, new THREE.HemisphereLight('#dfe8ff', '#8a7a66', 2.4), (floor = new THREE.Group()));
    floor.add(new THREE.GridHelper(4, 8, '#5d6770', '#78838e'), new THREE.ArrowHelper(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0.02, 0), 1.9, '#ffe14a', 0.25, 0.16));
  }
  gl.setSize(size * views.length, size, false);
  const home = a.root.parent!, at = a.root.position;
  floor.position.copy(at);
  floor.rotation.y = aim;
  scene.add(a.root, ...dressing);
  const cam = new THREE.OrthographicCamera(-wide / 2, wide / 2, wide / 2, -wide / 2, 0.1, 40);
  views.forEach(([az, el], i) => {
    const y = aim + (-az * Math.PI) / 180, e = (el * Math.PI) / 180;
    cam.position.set(at.x + Math.sin(y) * Math.cos(e) * 15, 1.05 + Math.sin(e) * 15, at.z + Math.cos(y) * Math.cos(e) * 15);
    cam.up.set(el > 80 ? Math.sin(aim) : 0, el > 80 ? 0 : 1, el > 80 ? Math.cos(aim) : 0);
    cam.lookAt(at.x, 1.05, at.z);
    gl.setViewport(i * size, 0, size, size);
    gl.setScissor(i * size, 0, size, size);
    gl.render(scene, cam);
  });
  home.add(a.root, ...dressing);
  return { image: gl.domElement.toDataURL('image/jpeg', 0.88), ...measure(a, aim) };
}

/** Grados a la izquierda (+) de donde apunta, y grados que se ladea a la derecha (+) o se echa adelante (+). */
export function measure(a: Actor, aim: number) {
  const off = a.root.rotation.y + a.root.children[0].rotation.y + Math.PI / 2 - aim;
  const yaw = (q: THREE.Quaternion) => { const v = V().set(1, 0, 0).applyQuaternion(q); return deg(Math.atan2(Math.sin(Math.atan2(-v.z, v.x) + off), Math.cos(Math.atan2(-v.z, v.x) + off))); };
  const spin = new THREE.Quaternion().setFromAxisAngle(V().set(0, 1, 0), off), hips = a.rig.get('hips'), head = a.rig.get('head'), lean = head.pos.clone().sub(hips.pos).applyQuaternion(spin);
  const tip = (g: Actor['right']) => { const v = V().set(1, 0, 0).applyQuaternion(g.quat).applyQuaternion(spin), e = V().set(0, 1, 0).applyQuaternion(g.quat).applyQuaternion(spin); return { dir: v.toArray().map((n) => +n.toFixed(2)), edge: e.toArray().map((n) => +n.toFixed(2)), at: g.pos.clone().applyQuaternion(spin).toArray().map((n) => +n.toFixed(2)) }; };
  return {
    hips: yaw(hips.D), chest: yaw(a.rig.get('chest').D), head: yaw(head.D),
    side: deg(Math.atan2(lean.z, lean.y)), front: deg(Math.atan2(lean.x, lean.y)), right: tip(a.right), left: tip(a.left),
  };
}
