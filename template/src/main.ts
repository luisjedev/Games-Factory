import * as THREE from 'three';
import { ARENA, STEP, newGame, step } from './game.ts';
import { confirmHeld, createInput } from './input.ts';

const canvas = document.querySelector('canvas')!;
const scoreEl = document.querySelector<HTMLElement>('#score')!;
const menu = document.querySelector<HTMLElement>('#menu')!;
const title = document.querySelector<HTMLElement>('#title')!;
const playButton = document.querySelector<HTMLButtonElement>('#play')!;

// --- Escena ---
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#10141f');
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);

scene.add(new THREE.HemisphereLight('#bcd4ff', '#2a2233', 1.5));
const sun = new THREE.DirectionalLight('#fff1d6', 3);
sun.position.set(6, 12, 4);
sun.castShadow = true;
// La cámara de sombras cubre ±5 por defecto: se ajusta a la zona de juego.
Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13 });
sun.shadow.mapSize.set(2048, 2048);
scene.add(sun);

function mesh(geometry: THREE.BufferGeometry, color: string, y: number) {
  const m = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: 0.6 }));
  m.position.y = y;
  m.castShadow = m.receiveShadow = true;
  scene.add(m);
  return m;
}
const side = ARENA * 2 + 1;
mesh(new THREE.BoxGeometry(side, 0.5, side), '#33415c', -0.25);
const player = mesh(new THREE.CapsuleGeometry(0.4, 0.5), '#4cc9f0', 0.65);
const orb = mesh(new THREE.IcosahedronGeometry(0.35, 2), '#ffd166', 0.6);
const enemyGeometry = new THREE.BoxGeometry(0.8, 0.8, 0.8);
const enemies: THREE.Mesh[] = [];

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  // En vertical la cámara se aleja para que quepa todo el ancho del suelo.
  const zoom = Math.max(1, 1.25 / camera.aspect);
  camera.position.set(0, 19 * zoom, 14 * zoom);
  camera.lookAt(0, 0, 0);
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// --- Partida ---
const readInput = createInput(canvas);
let fixedSeed: number | null = null;
let game = newGame(1);
let playing = false;
let frozen = false;

function start() {
  game = newGame(fixedSeed ?? Date.now());
  playing = true;
  menu.hidden = true;
  playButton.blur();
}
playButton.addEventListener('click', start);

function advance(input = readInput()) {
  if (!playing) return;
  step(game, input);
  if (game.over) {
    playing = false;
    title.textContent = `Has conseguido ${game.score}`;
    playButton.textContent = 'Otra vez';
    menu.hidden = false;
    playButton.focus();
  }
}

function draw() {
  player.position.x = game.player.x;
  player.position.z = game.player.z;
  orb.position.x = game.orb.x;
  orb.position.z = game.orb.z;
  while (enemies.length < game.enemies.length) enemies.push(mesh(enemyGeometry, '#ef476f', 0.4));
  enemies.forEach((m, i) => {
    const enemy = game.enemies[i];
    m.visible = Boolean(enemy);
    if (enemy) m.position.set(enemy.x, 0.4, enemy.z);
  });
  const score = String(game.score);
  if (scoreEl.textContent !== score) scoreEl.textContent = score;
  renderer.render(scene, camera);
}

let last = 0;
let pending = 0;
let frame = 0;
let confirmBefore = false;
renderer.setAnimationLoop((now) => {
  // Tope de 0,1 s: al volver de otra pestaña el juego no da un salto.
  pending += Math.min((now - last) / 1000, 0.1);
  last = now;
  // Solo cuenta al pulsar: mantener A al perder no salta el resultado.
  const confirm = confirmHeld();
  if (confirm && !confirmBefore && !playing) start();
  confirmBefore = confirm;
  for (; pending >= STEP; pending -= STEP) if (!frozen) advance();
  draw();
  frame++;
});

// --- Modo de prueba: activo en desarrollo o con ?test (contrato de la skill threejs-qa-release) ---
if (import.meta.env.DEV || new URLSearchParams(location.search).has('test')) {
  const states: Record<string, () => void> = {
    'active-play': start,
    'game-over': () => {
      start();
      game.enemies[0] = { ...game.player };
      advance({ x: 0, z: 0 });
    },
  };
  Object.assign(window, {
    __THREE_GAME_TEST_HOOKS__: {
      seed: (n: number) => { fixedSeed = n; },
      setState: (name: string) => {
        if (!Object.hasOwn(states, name)) throw new Error(`Estado desconocido: ${name}`);
        states[name]();
        return { state: name };
      },
      setPausedForScreenshot: (value: boolean) => { frozen = value; },
      /** Avanza la partida sin esperar al reloj, con una dirección fija. */
      advance: (seconds: number, input = { x: 0, z: 0 }) => {
        for (let i = 0; i < Math.round(seconds / STEP); i++) advance(input);
      },
    },
  });
  Object.defineProperty(window, '__THREE_GAME_DIAGNOSTICS__', {
    get: () => ({
      frame,
      score: game.score,
      over: game.over,
      player: { ...game.player },
      orb: { ...game.orb },
      renderer: { ...renderer.info.render, ...renderer.info.memory },
    }),
  });
}
