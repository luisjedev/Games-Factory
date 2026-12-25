import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { createFauna } from './fauna.ts';
import { MAX_SPEED, STEP, forward, newGame, step, type Game, type Input } from './game.ts';
import { confirmHeld, createInput, menuHeld } from './input.ts';
import { createDecor, createHero, createSeabed, createShells, createShoals, findVents, loadModels, setAnim } from './life.ts';
import { SUN, createBubbles, createDome, createPlankton, createSparkles, createSunShafts, createSurface, shared } from './water.ts';
import { createWorld, height, pushOut } from './world.ts';

const canvas = document.querySelector('canvas')!;
const menu = document.querySelector<HTMLElement>('#menu')!;
const playButton = document.querySelector<HTMLButtonElement>('#play')!;
const pedals = document.querySelector<HTMLElement>('#pedals')!;
const counter = document.querySelector<HTMLElement>('#shells')!;
const collected = counter.querySelector('b')!;
const touch = matchMedia('(pointer: coarse)').matches;

// --- Escena ---
const renderer = new THREE.WebGLRenderer({ canvas, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog('#1590c6'); // activa la bruma; color y densidad salen de water.ts
const camera = new THREE.PerspectiveCamera(55, 1, 0.25, 210);

const dome = createDome();
{
  // Los ojos y las pieles húmedas reflejan el propio mar, con la superficie luminosa arriba.
  const surroundings = new THREE.Scene();
  const window = new THREE.Mesh(new THREE.CircleGeometry(5, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 3.6, 3.6), side: THREE.DoubleSide }));
  window.position.copy(SUN).multiplyScalar(8);
  window.lookAt(0, 0, 0);
  surroundings.add(createDome(), window);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(surroundings, 0.03).texture;
  pmrem.dispose();
}
scene.add(dome, createSurface(), createSunShafts());
const plankton = createPlankton();
scene.add(plankton);

scene.add(new THREE.HemisphereLight('#9fe8ff', '#3d5f86', 0.95));
const sun = new THREE.DirectionalLight('#fff0d2', 2.7);
const SHADOW = 34; // medio lado de la zona con sombras
sun.castShadow = true;
Object.assign(sun.shadow.camera, { left: -SHADOW, right: SHADOW, top: SHADOW, bottom: -SHADOW, near: 1, far: 130 });
sun.shadow.mapSize.setScalar(touch ? 1024 : 2048);
sun.shadow.normalBias = 0.05;
sun.shadow.radius = 3;
scene.add(sun, sun.target);

const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.18, 0.5, 1.35);
composer.addPass(bloom);
composer.addPass(new OutputPass());

let pixelRatio = Math.min(devicePixelRatio, 1.5); // con MSAA, pasar de 1,5 apenas se nota y cuesta un 38 % más
function resize() {
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(innerWidth, innerHeight, false);
  composer.setPixelRatio(pixelRatio);
  composer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// --- Carga ---
const SEED = 1; // el arrecife es siempre el mismo: así se aprende a recorrerlo
const world = createWorld(SEED);
const models = await loadModels();
const start = () => newGame(world, createFauna(world, SEED));
let game: Game = start();
const hero = createHero(models);
const shoals = createShoals(models, game.fauna);
const decor = createDecor(models, world.decor);
const bubbles = createBubbles(findVents(world, 16));
const shells = createShells(models, world.shells.length), sparkles = createSparkles(world.shells.length);
scene.add(createSeabed(world), decor.group, shoals.group, hero, bubbles.points, shells.mesh, sparkles.points);

// --- Cámara ---
const view = { yaw: 0, pitch: 0, distance: 4, roll: 0, intro: 1, clear: 1 };
const eye = new THREE.Vector3(), look = new THREE.Vector3(), probe = new THREE.Vector3();
let freeCamera = false; // solo en pruebas

function placeCamera(dt: number, ahead: number) {
  const p = game.player, f = forward(p);
  const x = p.x + f.x * p.speed * ahead, y = p.y + f.y * p.speed * ahead, z = p.z + f.z * p.speed * ahead;
  const yaw = p.yaw + p.yawRate * ahead;
  const ease = (rate: number) => 1 - Math.exp(-rate * dt);
  view.yaw += (yaw - view.yaw) * ease(3.6);
  view.pitch += (p.pitch * 0.75 - view.pitch) * ease(3);
  const pace = Math.max(0, p.speed) / MAX_SPEED;
  view.distance += (3.7 + pace * 1.4 - view.distance) * ease(2.5);
  view.intro += ((playing ? 0 : 1) - view.intro) * ease(2.2);

  // Persecución: detrás y algo por encima. En el menú, de frente y a un lado, para verle la cara.
  const tall = Math.max(1, 1.15 / camera.aspect);
  const back = forward({ yaw: view.yaw, pitch: view.pitch - 0.26 });
  const drift = Math.sin(shared.uTime.value * 0.25) * 0.18;
  const face = forward({ yaw: p.yaw - 0.72 + drift, pitch: 0.1 });
  const chase = view.distance * tall, i = view.intro * view.intro * (3 - 2 * view.intro);
  eye.set(
    x + THREE.MathUtils.lerp(-back.x * chase, face.x * 2.7 * tall, i),
    y + THREE.MathUtils.lerp(-back.y * chase + 0.25, face.y * 2.5, i),
    z + THREE.MathUtils.lerp(-back.z * chase, face.z * 2.7 * tall, i),
  );
  // Si una roca o un coral tapa al pez, la cámara se acerca hasta quedar por delante.
  let clear = 1;
  for (let t = 0.2; t <= 1; t += 0.08) {
    probe.set(x, y, z).lerp(eye, t);
    if (pushOut(world, probe, 0.3)) { clear = Math.max(0.28, t - 0.1); break; }
  }
  view.clear += (clear - view.clear) * ease(clear < view.clear ? 14 : 2.5);
  eye.set(x + (eye.x - x) * view.clear, y + (eye.y - y) * view.clear, z + (eye.z - z) * view.clear);
  eye.y = Math.min(-0.5, Math.max(eye.y, height(world, eye.x, eye.z) + 0.55));
  camera.position.copy(eye);

  // En el menú el pez queda a la derecha del texto (o arriba, en vertical).
  const wide = camera.aspect > 1;
  look.set(x + f.x * 1.2 * (1 - i), y + 0.45 * (1 - i) + f.y * 1.2 * (1 - i) - (wide ? 0 : 0.75 * i), z + f.z * 1.2 * (1 - i));
  if (wide) {
    look.x += Math.sin(p.yaw - 0.72 + drift) * 0.85 * i;
    look.z += Math.cos(p.yaw - 0.72 + drift) * 0.85 * i;
  }
  camera.lookAt(look);
  view.roll += (-p.yawRate * 0.035 - view.roll) * ease(4);
  camera.rotateZ(view.roll * (1 - i));
  const fov = 55 + pace * pace * 13 * (1 - i) - 13 * i;
  if (Math.abs(fov - camera.fov) > 0.01) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
}

// --- Dibujo ---
const matrix = new THREE.Matrix4(), rotation = new THREE.Quaternion(), euler = new THREE.Euler(0, 0, 0, 'YZX');
const position = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), size = new THREE.Vector2();
const lightView = new THREE.Matrix4().lookAt(SUN, new THREE.Vector3(), new THREE.Vector3(0, 1, 0)), lightInverse = lightView.clone().invert();
let effort = 0.4, nextBubble = 0;

function draw(dt: number, ahead: number) {
  const p = game.player, f = forward(p);
  shared.uTime.value = game.time + ahead;
  position.set(p.x + f.x * p.speed * ahead, p.y + f.y * p.speed * ahead + Math.sin(shared.uTime.value * 1.6) * 0.05, p.z + f.z * p.speed * ahead);
  shared.uPlayer.value.copy(position);

  euler.set(p.yawRate * -0.22, p.yaw + p.yawRate * ahead, p.pitch + p.pitchRate * ahead);
  hero.setMatrixAt(0, matrix.compose(position, rotation.setFromEuler(euler), one));
  hero.instanceMatrix.needsUpdate = true;
  effort += (0.38 + 0.5 * Math.min(1, Math.abs(p.speed) / MAX_SPEED) - effort) * Math.min(1, dt * 4);
  setAnim(hero, 0, p.phase, effort, THREE.MathUtils.clamp(p.yawRate * 0.12, -0.25, 0.25));
  hero.geometry.attributes.aAnim.needsUpdate = true;

  // Rastro de burbujas: más cuanto más rápido, y alguna suelta al respirar.
  if (shared.uTime.value > nextBubble || nextBubble - shared.uTime.value > 5) {
    const fast = Math.max(0, p.speed) / MAX_SPEED, back = fast > 0.5 ? -0.6 : 0.6, spread = () => (Math.random() - 0.5) * 0.3;
    bubbles.emit(position.x + f.x * back + spread(), position.y + f.y * back + spread(), position.z + f.z * back + spread(), 0.04 + Math.random() * 0.08);
    nextBubble = shared.uTime.value + (fast > 0.5 ? 0.07 : 0.5 + Math.random() * 1.6);
  }

  if (!freeCamera) placeCamera(dt, ahead);
  camera.updateMatrixWorld();

  // La luz sigue a la cámara a saltos de un texel, para que los bordes de las sombras no tiemblen.
  const texel = (SHADOW * 2) / sun.shadow.mapSize.x;
  camera.getWorldDirection(look).multiplyScalar(SHADOW * 0.6).add(camera.position).applyMatrix4(lightInverse);
  look.set(Math.round(look.x / texel) * texel, Math.round(look.y / texel) * texel, look.z).applyMatrix4(lightView);
  sun.target.position.copy(look);
  sun.position.copy(SUN).multiplyScalar(60).add(look);

  shoals.update(game.fauna.animals, camera, ahead);
  decor.update(camera);
  shells.update(game.shells, shared.uTime.value);
  sparkles.update(game.shells);
  const total = `${game.shells.filter((s) => s.taken !== null).length} / ${game.shells.length}`;
  if (collected.textContent !== total) {
    if (playing) counter.animate({ scale: [1, 1.25, 1] }, { duration: 350, easing: 'ease-out' });
    collected.textContent = total;
  }
  const scale = renderer.getDrawingBufferSize(size).y / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
  for (const { material } of [plankton, bubbles.points, sparkles.points]) material.uniforms.uScale.value = scale;
  renderer.info.reset();
  composer.render(dt);
}
renderer.info.autoReset = false; // con posprocesado hay varios render() por fotograma

// --- Partida ---
const readInput = createInput(canvas, pedals.querySelectorAll<HTMLElement>('button'));
const idle: Input = { turn: 0, pitch: 0, throttle: 0 };
let playing = false;
let frozen = false;

function play() {
  playing = true;
  menu.hidden = true;
  pedals.hidden = !touch;
  counter.hidden = false;
  playButton.blur();
}
function pause() {
  playing = false;
  playButton.textContent = 'Seguir nadando';
  menu.hidden = false;
  pedals.hidden = true;
  counter.hidden = true;
  playButton.focus();
}
playButton.addEventListener('click', play);
addEventListener('keydown', (e) => {
  if (e.code === 'Escape' && !e.repeat) (playing ? pause : play)();
});

await renderer.compileAsync(scene, camera);
view.yaw = game.player.yaw;
playButton.textContent = 'Nadar';
playButton.disabled = false;

let last = performance.now(), pending = 0, frame = 0, frameTime = 1 / 60, settled = 0;
let confirmBefore = false, menuBefore = false;
renderer.setAnimationLoop((now) => {
  const elapsed = (now - last) / 1000;
  last = now;
  const dt = Math.min(elapsed, 0.1); // al volver de otra pestaña el juego no da un salto
  // Solo cuenta al pulsar: mantener el botón no abre y cierra el menú.
  const confirm = confirmHeld(), toggle = menuHeld();
  if (confirm && !confirmBefore && !playing) play();
  else if (toggle && !menuBefore) (playing ? pause : play)();
  confirmBefore = confirm;
  menuBefore = toggle;

  if (!frozen) {
    pending += dt;
    const input = playing ? readInput() : idle;
    for (; pending >= STEP; pending -= STEP) step(game, input);
  }
  draw(dt, pending);
  frame++;

  // Si el equipo no llega a unos 50 FPS sostenidos, baja la resolución.
  frameTime += (Math.min(elapsed, 0.05) - frameTime) * 0.02; // un tirón suelto no cuenta
  if (++settled > 150 && frameTime > 1 / 48 && pixelRatio > 0.8 && !frozen) {
    pixelRatio = Math.max(0.8, pixelRatio * 0.8);
    settled = 0;
    resize();
  }
});

// --- Modo de prueba: activo en desarrollo o con ?test (contrato de la skill threejs-qa-release) ---
if (import.meta.env.DEV || new URLSearchParams(location.search).has('test')) {
  const states: Record<string, () => void> = {
    menu: pause,
    'active-play': () => {
      game = start();
      Object.assign(view, { yaw: game.player.yaw, pitch: 0, intro: 0 });
      play();
    },
  };
  Object.assign(window, {
    __THREE_GAME_TEST_HOOKS__: {
      setState: (name: string) => {
        if (!Object.hasOwn(states, name)) throw new Error(`Estado desconocido: ${name}`);
        states[name]();
        return { state: name };
      },
      setPausedForScreenshot: (value: boolean) => { frozen = value; },
      /** Avanza la partida sin esperar al reloj, con unos controles fijos. */
      advance: (seconds: number, input: Partial<Input> = {}) => {
        for (let i = 0; i < Math.round(seconds / STEP); i++) step(game, { ...idle, ...input });
      },
      /** Coloca al jugador en un punto del mapa. */
      teleport: (x: number, y: number, z: number, yaw = 0) => {
        Object.assign(game.player, { x, y, z, yaw, pitch: 0, speed: 0 });
        Object.assign(view, { yaw, pitch: 0, intro: 0 });
      },
      /** Cámara libre para fotografiar un punto; sin argumentos vuelve la normal. */
      shoot: (from?: [number, number, number], to?: [number, number, number]) => {
        freeCamera = Boolean(from && to);
        if (from && to) {
          camera.position.set(...from);
          camera.lookAt(...to);
        }
      },
      shells: () => game.shells,
      animals: (species: number) => game.fauna.animals.filter((a) => a.species === species),
    },
  });
  Object.defineProperty(window, '__THREE_GAME_DIAGNOSTICS__', {
    get: () => ({
      frame, playing, pixelRatio, fps: 1 / frameTime,
      player: { ...game.player },
      camera: camera.position.toArray(),
      animals: game.fauna.animals.length,
      collected: game.shells.filter((s) => s.taken !== null).length,
      renderer: { ...renderer.info.render, ...renderer.info.memory },
    }),
  });
}
