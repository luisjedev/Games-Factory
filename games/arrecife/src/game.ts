// Reglas del nado, sin three.js ni DOM: se pueden probar en Node y simular a cualquier velocidad.
import { bumpInto, stepFauna, type Fauna } from './fauna.ts';
import { RADIUS, height, pushOut, type Vec3, type World } from './world.ts';

/** Cada eje va de -1 a 1. turn: derecha; pitch: arriba; throttle: acelerar, o frenar y marcha atrás. */
export type Input = { turn: number; pitch: number; throttle: number };
export type Player = {
  x: number; y: number; z: number;
  /** Frente = (cos yaw · cos pitch, sin pitch, -sin yaw · cos pitch). */
  yaw: number; pitch: number;
  speed: number; yawRate: number; pitchRate: number;
  /** Fase de la brazada, para la animación. */
  phase: number;
  /** Detección de atasco: dónde estaba al abrir la ventana, si ha chocado, y tiempo que puede escurrirse. */
  anchor: { x: number; y: number; z: number; age: number; hit: boolean };
  slip: number;
};
/** `taken`: instante en que se recogió, o null si sigue flotando. */
export type Shell = Vec3 & { taken: number | null };
export type Game = { world: World; fauna: Fauna; player: Player; shells: Shell[]; time: number };

export const STEP = 1 / 120;
export const MAX_SPEED = 12;
export const MAX_REVERSE = 3.5;
const BODY = 0.5; // radio de colisión
const REACH = 1.5; // a esta distancia se recoge una concha
const MAX_PITCH = 1.25;
const DRAG = 0.75;

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

export function newGame(world: World, fauna: Fauna): Game {
  const { x, z } = world.home, y = height(world, x, z) + 3.2;
  return {
    world, fauna, time: 0, shells: world.shells.map((s) => ({ ...s, taken: null })),
    player: {
      x, y, z, yaw: 0.5, pitch: 0, speed: 0, yawRate: 0, pitchRate: 0, phase: 0,
      anchor: { x, y, z, age: 0, hit: false }, slip: 0,
    },
  };
}

export const forward = ({ yaw, pitch }: { yaw: number; pitch: number }) =>
  ({ x: Math.cos(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.sin(yaw) * Math.cos(pitch) });

/** Avanza un paso fijo de STEP segundos. */
export function step(game: Game, input: Input) {
  const { player: p, world } = game;
  const turn = clamp(input.turn, -1, 1), pitch = clamp(input.pitch, -1, 1), throttle = clamp(input.throttle, -1, 1);
  game.time += STEP;

  // Frenar es más rápido que ganar velocidad marcha atrás.
  const push = throttle >= 0 ? MAX_SPEED * DRAG : p.speed > 0 ? 18 : 6;
  p.speed = clamp(p.speed + (throttle * push - p.speed * DRAG) * STEP, -MAX_REVERSE, MAX_SPEED);

  // El giro entra y sale con suavidad; sin mando de cabeceo el pez se nivela poco a poco.
  p.yawRate += (-turn * 2.1 - p.yawRate) * 6 * STEP;
  p.pitchRate += ((pitch ? pitch * 1.6 : -p.pitch * 0.7) - p.pitchRate) * 6 * STEP;
  p.yaw += p.yawRate * STEP;
  p.pitch = clamp(p.pitch + p.pitchRate * STEP, -MAX_PITCH, MAX_PITCH);

  const f = forward(p);
  p.x += f.x * p.speed * STEP;
  p.y += f.y * p.speed * STEP;
  p.z += f.z * p.speed * STEP;

  // Rocas y corales grandes: se resbala por ellos y, si el choque es frontal, el pez se desvía solo.
  const hit = p.slip > 0 ? null : pushOut(world, p, BODY);
  if (hit) {
    const front = clamp(-(hit.x * f.x + hit.y * f.y + hit.z * f.z) * Math.sign(p.speed), 0, 1);
    p.speed *= 1 - front * 3 * STEP;
    if (p.speed > 0) {
      const right = hit.x * Math.sin(p.yaw) + hit.z * Math.cos(p.yaw); // ¿la salida está a la derecha?
      p.yaw -= (right < 0 ? -1 : 1) * front * 2.4 * STEP;
      p.pitch = clamp(p.pitch + hit.y * front * 1.5 * STEP, -MAX_PITCH, MAX_PITCH);
    }
  }
  // Si lleva medio segundo empujando contra algo sin avanzar, se escurre entre las piezas.
  p.slip = Math.max(0, p.slip - STEP);
  const a = p.anchor;
  a.hit ||= Boolean(hit);
  if ((a.age += STEP) > 0.5) {
    if (a.hit && throttle && Math.hypot(p.x - a.x, p.y - a.y, p.z - a.z) < 0.7) p.slip = 0.9;
    p.anchor = { x: p.x, y: p.y, z: p.z, age: 0, hit: false };
  }

  bumpInto(game.fauna, p, BODY);

  // Una corriente suave devuelve al arrecife y orienta al pez hacia dentro: no hay muro invisible.
  const r = Math.hypot(p.x, p.z);
  if (r > RADIUS) {
    const current = (r - RADIUS) * 0.8 * STEP;
    p.x -= (p.x / r) * current;
    p.z -= (p.z / r) * current;
    if (p.speed > 0) p.yaw += Math.sin(Math.atan2(p.z, -p.x) - p.yaw) * Math.min(1.2, 0.4 + (r - RADIUS) / 8) * STEP;
  }

  const floor = height(world, p.x, p.z) + BODY;
  if (p.y < floor) {
    p.y = floor;
    if (p.pitch < 0) p.pitch *= 1 - 4 * STEP;
  }
  if (p.y > -0.9) {
    p.y = -0.9;
    if (p.pitch > 0) p.pitch *= 1 - 4 * STEP;
  }

  for (const s of game.shells)
    if (s.taken === null && Math.hypot(p.x - s.x, p.y - s.y, p.z - s.z) < REACH) s.taken = game.time;

  p.phase += (5 + Math.abs(p.speed) * 1.5 + Math.abs(throttle) * 4) * STEP;
  stepFauna(game.fauna, world, p, game.time, STEP);
}
