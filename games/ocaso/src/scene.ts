// Luz, fuegos, cámara isométrica y acabado de imagen. El terreno está en `terrain.ts`.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { geometry, textured } from './actors.ts';
import { lifeMaterial, veil, wind } from './material.ts';
import { GROUND } from './terrain.ts';

const flameMaterial = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: wind.uTime, uSeed: { value: 0 } },
  vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `varying vec2 vU; uniform float uTime, uSeed; ${GROUND}
    void main(){
      vec2 p = vec2((vU.x - 0.5) * 2.0, vU.y);
      float t = uTime * 1.7 + uSeed;
      p.x += (gn(vec2(p.y * 2.6 - t * 1.5, t * 0.6)) - 0.5) * 0.85 * p.y;
      float n = gn(vec2(p.x * 2.4 + uSeed, p.y * 2.2 - t * 1.9)) * 0.6 + gn(vec2(p.x * 5.0, p.y * 4.4 - t * 3.1)) * 0.4;
      float body = (1.0 - abs(p.x) / (0.80 * pow(1.0 - p.y, 0.55) + 0.02)) * smoothstep(0.0, 0.1, p.y);
      float f = clamp(body * 1.4 - p.y * 0.5 - (1.0 - n) * 1.25 + 0.42, 0.0, 1.0);
      vec3 c = mix(vec3(1.0, 0.13, 0.015), vec3(1.0, 0.5, 0.09), smoothstep(0.05, 0.45, f));
      c = mix(c, vec3(1.0, 0.9, 0.5), smoothstep(0.55, 1.0, f));
      gl_FragColor = vec4(c * 1.05, smoothstep(0.0, 0.3, f) * 0.85);
    }`,
});

/** Último pase: viñeta suave, sombras frías y luces cálidas. */
const GRADE = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `varying vec2 vU; uniform sampler2D tDiffuse;
    void main(){
      vec3 c = texture2D(tDiffuse, vU).rgb;
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(vec3(l), c, 1.1);
      c += mix(vec3(-0.006, 0.002, 0.026), vec3(0.018, 0.006, -0.014), smoothstep(0.1, 0.75, l));
      vec2 q = vU - 0.5;
      c *= 1.0 - smoothstep(0.32, 0.95, length(q * vec2(1.05, 1.0))) * 0.55;
      gl_FragColor = vec4(c, 1.0);
    }`,
};

/** `alta` es el aspecto completo. `ratio`: píxeles por punto de pantalla; `grass`: parte de la hierba que se dibuja. */
export const QUALITY = {
  baja: { ratio: 0.8, shadow: 1024, samples: 0, bloom: false, grass: 0.35 },
  media: { ratio: 1.2, shadow: 2048, samples: 2, bloom: true, grass: 0.7 },
  alta: { ratio: 1.5, shadow: 3072, samples: 2, bloom: true, grass: 1 },
};
export type Quality = keyof typeof QUALITY;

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

  // --- Fuegos: una llama cada uno y una reserva fija de luces para los más cercanos ---
  // El número de luces no puede cambiar: three.js recompilaría todos los materiales.
  const flame = new THREE.PlaneGeometry(1.15, 1.75);
  const flames = new Map<string, THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>[]>();
  const lights = Array.from({ length: 6 }, () => { const l = new THREE.PointLight('#ff7a2c', 0, 15, 1.7); scene.add(l); return l; });
  /** Cambia los fuegos de un grupo (una parcela del terreno, la base). */
  function setFires(group: string, list: { x: number; y: number; z: number; size: number }[]) {
    for (const m of flames.get(group) ?? []) { m.removeFromParent(); m.material.dispose(); }
    flames.delete(group);
    if (!list.length) return;
    flames.set(group, list.map((f) => {
      const m = new THREE.Mesh(flame, flameMaterial());
      m.scale.setScalar(f.size);
      m.position.set(f.x, f.y, f.z);
      m.material.uniforms.uSeed.value = (f.x * 13.7 + f.z * 7.1) % 100;
      m.renderOrder = 2;
      scene.add(m);
      return m;
    }));
  }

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
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.42, 0.55, 1.0);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  composer.addPass(new ShaderPass(GRADE));

  let ratio = 1;
  function resize() {
    renderer.setPixelRatio(ratio);
    renderer.setSize(innerWidth, innerHeight, false);
    composer.setPixelRatio(ratio);
    composer.setSize(innerWidth, innerHeight);
    bloom.setSize((innerWidth * ratio) / 2, (innerHeight * ratio) / 2); // el resplandor es borroso: a media resolución se ve igual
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
    for (const t of [composer.renderTarget1, composer.renderTarget2]) { t.samples = o.samples; t.dispose(); }
    bloom.enabled = o.bloom;
    resize();
  }

  const focus = new THREE.Vector3(), drift = new THREE.Vector3(), step = new THREE.Vector3(), goal = new THREE.Vector3(), kick = new THREE.Vector3();
  const OFFSET = new THREE.Vector3(1, 1.28, 1).normalize();
  const SUN = new THREE.Vector3(-24, 25, 8), toSun = new THREE.Quaternion();
  const sunTurn = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(SUN, new THREE.Vector3(), new THREE.Vector3(0, 1, 0)));
  let shake = 0, distance = 28, night = 0;
  const DAYLIGHT = new THREE.Color('#ffb56b'), MOON = new THREE.Color('#7f9df0'), HAZE = new THREE.Color('#2a3040'), GLOOM = new THREE.Color('#0d1426'), CAVERN = new THREE.Color('#9db4e6');
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.8), hit = new THREE.Vector3(), ndc = new THREE.Vector2();
  let slow = 0, fires: THREE.Vector3[] = [];
  const iconMat = lifeMaterial('#c0261c', 0.3), wearMat = textured('heroe', '#c0261c'), armMat = textured('arsenal', '#c0261c');
  return {
    renderer, scene, camera, setFires, setQuality,
    render() { renderer.info.reset(); composer.render(); },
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
      const near = [...flames.values()].flat();
      for (const m of near) m.quaternion.copy(camera.quaternion);
      near.sort((a, b) => a.position.distanceToSquared(focus) - b.position.distanceToSquared(focus));
      lights.forEach((l, i) => {
        const f = near[i], d = f ? f.position.distanceTo(focus) : 99;
        if (!f || d > 28) { l.intensity = 0; return; }
        l.position.set(f.position.x, f.position.y + 0.5, f.position.z); // separada de lo que rodea a la llama, para no quemarlo
        l.intensity = 27 * f.scale.x * Math.min(1, (28 - d) / 8) * (0.86 + Math.sin(t * 11 + f.position.x) * 0.09 + Math.sin(t * 23 + f.position.z) * 0.07);
      });
      fires = near.slice(0, 6).filter((f) => f.position.distanceTo(focus) < 20).map((f) => f.position);
    },
    /** Lugares de los que salen pavesas. */
    get fires() { return fires; },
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
      renderer.render(set, eye);
      renderer.setScissorTest(false);
      renderer.setViewport(0, 0, innerWidth, innerHeight);
      c.getContext('2d')!.drawImage(canvas, 0, canvas.height - h * k, w * k, h * k, 0, 0, w * k, h * k);
      set.remove(who);
      return c;
    },
    /** Retrata un modelo sobre el rojo de las casillas (--slot), para los iconos de la interfaz. */
    icon(name: string, custom?: THREE.BufferGeometry) {
      const S = 112, g = custom ?? geometry(name), box = new THREE.Box3().setFromBufferAttribute(g.attributes.position as THREE.BufferAttribute);
      const set = new THREE.Scene(), eye = new THREE.PerspectiveCamera(20, 1, 0.1, 50), ball = box.getBoundingSphere(new THREE.Sphere());
      const mesh = new THREE.Mesh(g, g.attributes.color ? iconMat : g.attributes.skinWeight ? wearMat : armMat);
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
      renderer.setPixelRatio(1);
      renderer.setSize(S, S, false);
      renderer.render(set, eye);
      const c = document.createElement('canvas');
      c.width = c.height = S;
      c.getContext('2d')!.drawImage(canvas, 0, 0);
      resize();
      return c.toDataURL('image/png');
    },
  };
}
