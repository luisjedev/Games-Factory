// Luz, fuegos, cámara isométrica y acabado de imagen. El terreno está en `terrain.ts`.
import * as THREE from 'three';
import { createFinish } from './acabado.ts';
import { geometry, materialOf, textured } from './actors.ts';
import { createFires } from './fuego.ts';
import { lifeMaterial, veil, wind } from './material.ts';

/** `alta` es el aspecto completo. `ratio`: píxeles por punto de pantalla; `grass`: parte de la hierba que se dibuja. */
export const QUALITY = {
  baja: { ratio: 0.8, shadow: 1024, samples: 0, bloom: false, grass: 0.35 },
  media: { ratio: 1.2, shadow: 2048, samples: 2, bloom: true, grass: 0.7 },
  alta: { ratio: 1.5, shadow: 3072, samples: 2, bloom: true, grass: 1 },
};
export type Quality = keyof typeof QUALITY;

const FORGED = new Set(['antorcha', 'hoguera', 'horno', 'brasero']); // comparten textura
/** Llama de los iconos, donde el fuego de verdad no se dibuja: [x, y, alto]. */
const LIT: Record<string, [number, number, number]> = { antorcha: [0, 1.32, 0.75], hoguera: [0.1, 0.16, 0.6], horno: [0.62, 0.1, 0.5] };
const tongue = new THREE.Shape().moveTo(0, 0).bezierCurveTo(-0.42, 0.02, -0.4, 0.42, -0.14, 0.62).bezierCurveTo(-0.1, 0.5, -0.06, 0.48, -0.03, 0.46).bezierCurveTo(-0.04, 0.72, 0.02, 0.88, 0.14, 1).bezierCurveTo(0.12, 0.7, 0.4, 0.55, 0.32, 0.24).bezierCurveTo(0.28, 0.08, 0.14, 0, 0, 0);
const JOLT = 0.15; // los golpes apenas mueven la cámara: uno o dos píxeles
const SHADOW = 24; // medio lado de la zona con sombras

export type Stage = ReturnType<typeof createStage>;

/** Hay que llamarla con los modelos ya cargados. */
export function createStage(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({ canvas, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.info.autoReset = false; // con posprocesado hay varios dibujos por fotograma
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#141b24');
  scene.fog = new THREE.Fog('#2a3040', 34, 72);
  const camera = new THREE.PerspectiveCamera(26, 1, 8, 110);

  // Cielo de atardecer solo para los reflejos del metal.
  {
    const sky = new THREE.Scene();
    sky.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 vP; void main(){ vec3 d = normalize(vP);
        vec3 c = mix(vec3(1.0, 0.52, 0.24), vec3(0.20, 0.28, 0.50), smoothstep(-0.05, 0.6, d.y));
        c = mix(vec3(0.10, 0.075, 0.05), c, smoothstep(-0.12, 0.02, d.y));
        c += vec3(9.0, 5.2, 2.4) * pow(max(dot(d, normalize(vec3(-0.62, 0.6, 0.25))), 0.0), 60.0);
        gl_FragColor = vec4(c, 1.0); }`,
    })));
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(sky, 0.02).texture;
    scene.environmentIntensity = 0.6;
    pmrem.dispose();
  }
  const sky = new THREE.HemisphereLight('#8ea6dc', '#54402e', 0.95);
  scene.add(sky);
  const sun = new THREE.DirectionalLight('#ffb56b', 4.1); // atardecer rasante
  sun.position.set(-24, 25, 8);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -SHADOW, right: SHADOW, top: SHADOW, bottom: -SHADOW, near: 1, far: 78 });
  sun.shadow.normalBias = 0.035;
  sun.shadow.radius = 2.5;
  scene.add(sun, sun.target);

  const fires = createFires(scene);

  // --- Motas de polvo y luciérnagas ---
  const DUST = 130, dustPos = new Float32Array(DUST * 3), dustSeed = new Float32Array(DUST);
  for (let i = 0; i < DUST; i++) { dustPos.set([Math.random() * 40 - 20, 0.4 + Math.random() * 3.5, Math.random() * 40 - 20], i * 3); dustSeed[i] = Math.random() * 100; }
  const dust = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(dustPos, 3)).setAttribute('seed', new THREE.BufferAttribute(dustSeed, 1)), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: wind.uTime, uScale: { value: 1 }, uFocus: { value: new THREE.Vector2() } },
    vertexShader: `attribute float seed; uniform float uTime, uScale; uniform vec2 uFocus; varying float vA;
      void main(){ vec3 p = position + vec3(sin(uTime * 0.3 + seed), sin(uTime * 0.5 + seed * 1.7) * 0.4, cos(uTime * 0.27 + seed)) * 1.3;
        p.xz = mod(p.xz - uFocus + 20.0, 40.0) - 20.0 + uFocus; // siempre alrededor de la cámara
        vA = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTime * 1.3 + seed * 3.0), 3.0);
        vec4 v = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * v; gl_PointSize = uScale * 150.0 / -v.z; }`,
    fragmentShader: 'varying float vA; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vec3(1.0, 0.66, 0.3) * 1.5, pow(max(0.0, 1.0 - d), 2.5) * vA); }',
  }));
  dust.frustumCulled = false;
  scene.add(dust);

  // --- Acabado ---
  const finish = createFinish(renderer, scene, camera);

  let ratio = 1;
  function resize() {
    renderer.setPixelRatio(ratio);
    renderer.setSize(innerWidth, innerHeight, false);
    finish.setSize(Math.floor(innerWidth * ratio), Math.floor(innerHeight * ratio));
    (dust.material as THREE.ShaderMaterial).uniforms.uScale.value = ratio * (innerHeight / 720);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);
  function setQuality(q: Quality) {
    const o = QUALITY[q];
    ratio = Math.min(devicePixelRatio, o.ratio);
    sun.shadow.mapSize.set(o.shadow, o.shadow);
    sun.shadow.map?.dispose(); // three.js no cambia de tamaño un mapa ya creado
    sun.shadow.map = null;
    finish.set(o.samples, o.bloom);
    resize();
  }

  const focus = new THREE.Vector3(), drift = new THREE.Vector3(), step = new THREE.Vector3(), goal = new THREE.Vector3(), kick = new THREE.Vector3();
  const OFFSET = new THREE.Vector3(1, 1.28, 1).normalize();
  const SUN = new THREE.Vector3(-24, 25, 8), toSun = new THREE.Quaternion();
  const sunTurn = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(SUN, new THREE.Vector3(), new THREE.Vector3(0, 1, 0)));
  let shake = 0, distance = 28, night = 0;
  const DAYLIGHT = new THREE.Color('#ffb56b'), MOON = new THREE.Color('#7f9df0'), HAZE = new THREE.Color('#2a3040'), GLOOM = new THREE.Color('#0d1426'), CAVERN = new THREE.Color('#9db4e6');
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.8), hit = new THREE.Vector3(), ndc = new THREE.Vector2();
  let slow = 0;
  const iconMat = lifeMaterial('#c0261c', 0.3), wearMat = textured('heroe', '#c0261c'), armMat = textured('arsenal', '#c0261c');
  return {
    renderer, scene, camera, finish, setFires: fires.set, setQuality,
    render() { renderer.info.reset(); finish.render(); },
    /** Si el equipo no llega a 60, baja la resolución una vez que la lentitud es sostenida. */
    watch(dt: number) {
      slow += (Math.min(dt, 0.05) - slow) * 0.01;
      if (slow > 0.0215 && ratio > 0.6) { ratio = Math.max(0.6, ratio - 0.25); slow = 0.012; resize(); }
    },
    shake(n: number) { shake = Math.min(0.4, Math.max(shake, n * JOLT)); },
    /** Empujón de la cámara en la dirección del golpe. */
    kick(a: number, n: number) { kick.set(Math.sin(a) * n, 0, Math.cos(a) * n).multiplyScalar(JOLT); },
    /** Oscuridad de 0 a 1. Se acerca poco a poco, también si el tiempo salta al dormir. */
    dusk(k: number, dt: number, cave = false) {
      night += (k - night) * (1 - Math.exp(-dt * 1.6));
      sun.color.lerpColors(DAYLIGHT, MOON, night);
      sun.intensity = 4.1 - night * 2.7;
      sky.intensity = 0.95 - night * 0.18;
      scene.environmentIntensity = 0.6 - night * 0.42;
      (scene.fog as THREE.Fog).color.lerpColors(HAZE, GLOOM, night);
      if (!cave) return;
      sun.color.copy(CAVERN); // bajo tierra: una claridad fría, y el resto lo ponen los braseros
      sun.intensity = 2.7;
      sky.intensity = 1.25;
      scene.environmentIntensity = 0.3;
      (scene.fog as THREE.Fog).color.set('#000000');
    },
    /** Punto del suelo bajo un píxel; por defecto, a la altura del pecho. */
    pick(x: number, y: number, height = 0.8) {
      plane.constant = -height;
      ray.setFromCamera(ndc.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), camera);
      return ray.ray.intersectPlane(plane, hit);
    },
    follow(x: number, z: number, dt: number, snap = false, far = 28) {
      goal.set(x, 0.8, z);
      // Muelle sin rebote: la velocidad de la cámara nunca cambia de golpe, aunque el personaje arranque o frene.
      if (snap) { focus.copy(goal); drift.set(0, 0, 0); }
      else {
        const W = 9, e = Math.exp(-dt * W);
        hit.copy(focus).sub(goal);
        step.copy(drift).addScaledVector(hit, W).multiplyScalar(dt);
        drift.addScaledVector(step, -W).multiplyScalar(e);
        focus.copy(goal).addScaledVector(hit.add(step), e);
      }
      distance += (far - distance) * (snap ? 1 : 1 - Math.exp(-dt * 3));
      // La luz va con la cámara a saltos de un texel, para que los bordes de las sombras no tiemblen.
      const texel = (SHADOW * 2) / sun.shadow.mapSize.width;
      hit.copy(focus).applyQuaternion(toSun.copy(sunTurn).invert());
      hit.x = Math.round(hit.x / texel) * texel;
      hit.y = Math.round(hit.y / texel) * texel;
      sun.target.position.copy(hit.applyQuaternion(sunTurn));
      sun.position.copy(sun.target.position).add(SUN);
      (dust.material as THREE.ShaderMaterial).uniforms.uFocus.value.set(focus.x, focus.z);
      shake *= Math.exp(-dt * 11);
      kick.multiplyScalar(Math.exp(-dt * 13));
      const t = performance.now() / 1000;
      camera.position.copy(focus).add(kick).addScaledVector(OFFSET, distance);
      camera.lookAt(hit.copy(focus).add(kick));
      camera.position.x += Math.sin(t * 71) * shake;
      camera.position.y += Math.sin(t * 83) * shake;
      camera.updateMatrixWorld();
      veil.uHero.value.set(x, 1, z).applyMatrix4(camera.matrixWorldInverse);
    },
    animate(t: number) {
      wind.uTime.value = t;
      fires.update(renderer, focus, t, night);
    },
    /** Los fuegos a la vista, del más cercano al más lejano. */
    get fires() { return fires.near; },
    /** Retrato de un personaje, en un lienzo de `w`×`h`. Se pinta en una esquina de la pantalla, que se repinta en el mismo fotograma. */
    portrait(who: THREE.Object3D, w: number, h: number) {
      const set = new THREE.Scene(), eye = new THREE.PerspectiveCamera(22.5, w / h, 0.1, 50), key = new THREE.DirectionalLight('#ffe2bd', 4.2);
      set.background = new THREE.Color('#5a2b1c');
      set.environment = scene.environment;
      set.environmentIntensity = 0.7;
      key.position.set(3, 4, 2.4);
      set.add(who, key, new THREE.HemisphereLight('#9fb4e6', '#5a4636', 1.5));
      eye.position.set(6.1, 1.7, 2.1);
      eye.lookAt(0.05, 0.7, 0);
      const c = document.createElement('canvas'), k = renderer.getPixelRatio();
      c.width = w * k;
      c.height = h * k;
      renderer.setRenderTarget(null);
      renderer.setViewport(0, 0, w, h);
      renderer.setScissor(0, 0, w, h);
      renderer.setScissorTest(true);
      fires.without(() => renderer.render(set, eye));
      renderer.setScissorTest(false);
      renderer.setViewport(0, 0, innerWidth, innerHeight);
      c.getContext('2d')!.drawImage(canvas, 0, canvas.height - h * k, w * k, h * k, 0, 0, w * k, h * k);
      set.remove(who);
      return c;
    },
    /** Retrata un modelo sobre el rojo de las casillas (--slot), para los iconos de la interfaz. */
    icon(name: string, custom?: THREE.BufferGeometry) {
      const S = 112, g = custom ?? geometry(name), box = new THREE.Box3().setFromBufferAttribute(g.attributes.position as THREE.BufferAttribute);
      if (LIT[name]) box.max.y = Math.max(box.max.y, LIT[name][1] + LIT[name][2]);
      if (name === 'antorcha') box.min.y = 0.5; // sin el pie, que lo que cuenta es la llama
      const set = new THREE.Scene(), eye = new THREE.PerspectiveCamera(20, 1, 0.1, 50), ball = box.getBoundingSphere(new THREE.Sphere());
      const mesh = new THREE.Mesh(g, g.attributes.color ? iconMat : g.attributes.skinWeight ? wearMat : FORGED.has(name) ? materialOf(name, armMat) : armMat);
      set.background = new THREE.Color('#63301f');
      set.environment = scene.environment;
      set.environmentIntensity = 0.7;
      const key = new THREE.DirectionalLight('#ffe2bd', 4.6);
      key.position.set(2, 4, 3);
      set.add(mesh, key, new THREE.HemisphereLight('#9fb4e6', '#5a4636', 1.4));
      const long = box.max.x - box.min.x > 2.2 * (box.max.y - box.min.y); // armas y piezas tumbadas, en diagonal
      eye.position.copy(ball.center).add(new THREE.Vector3(long ? 0.2 : 1, long ? 0.5 : 0.75, 1).setLength(ball.radius * (long ? 5 : 5.4)));
      if (box.max.x - box.min.x > 2.4 || name === 'baston') { ball.center.x += ball.radius * 0.62; eye.position.set(ball.center.x + 0.2, ball.center.y + 1, ball.center.z + 2.2); } // la lanza entera sería un hilo y al bastón se le perdería la piedra: solo la punta
      if (name === 'arco') { // de frente y con su cuerda, que en la mano se dibuja aparte
        const cord = new THREE.Mesh(new THREE.BoxGeometry(0.02, 1.32, 0.02), new THREE.MeshBasicMaterial({ color: '#efe4cc' }));
        cord.position.x = -0.28;
        set.add(cord);
        eye.position.copy(ball.center).add(new THREE.Vector3(0.15, 0.1, 1).setLength(ball.radius * 5.4));
        eye.up.set(-0.6, 1, 0);
      }
      if (long) eye.up.set(-0.6, 1, 0);
      eye.lookAt(ball.center);
      if (LIT[name]) {
        const [x, y, tall] = LIT[name];
        for (const [k, color] of [[1, '#ff7a1c'], [0.62, '#ffd45e']] as const) {
          const f = new THREE.Mesh(new THREE.ShapeGeometry(tongue), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
          f.position.set(x, y, 0).addScaledVector(eye.position.clone().sub(ball.center).setY(0).normalize(), 0.05 + (1 - k) * 0.1);
          f.scale.setScalar(tall * k);
          f.quaternion.copy(eye.quaternion);
          set.add(f);
        }
      }
      renderer.setPixelRatio(1);
      renderer.setSize(S, S, false);
      fires.without(() => renderer.render(set, eye));
      const c = document.createElement('canvas');
      c.width = c.height = S;
      c.getContext('2d')!.drawImage(canvas, 0, 0);
      resize();
      return c.toDataURL('image/png');
    },
  };
}
