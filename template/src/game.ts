// Reglas del juego, sin three.js ni DOM: se pueden probar en Node y simular a cualquier velocidad.

export type Vec = { x: number; z: number };
export type Game = {
  random: () => number;
  player: Vec;
  orb: Vec;
  enemies: Vec[];
  score: number;
  over: boolean;
};

export const STEP = 1 / 120;
export const ARENA = 8; // mitad del lado del suelo jugable
const PLAYER_SPEED = 7;
const ENEMY_SPEED = 2.5;
const TOUCH = 0.9;
const SAFE_SPAWN = 5;

/** Aleatoriedad con semilla (mulberry32). Usa esta y no Math.random para poder repetir partidas. */
export function seededRandom(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const distance = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.z - b.z);
const clamp = (v: number) => Math.max(-ARENA, Math.min(ARENA, v));

function spawn(random: () => number, awayFrom: Vec, minDistance: number): Vec {
  let p: Vec;
  do p = { x: (random() * 2 - 1) * ARENA, z: (random() * 2 - 1) * ARENA };
  while (distance(p, awayFrom) < minDistance);
  return p;
}

export function newGame(seed: number): Game {
  const random = seededRandom(seed);
  const player = { x: 0, z: 0 };
  return {
    random,
    player,
    orb: spawn(random, player, 2),
    enemies: [spawn(random, player, SAFE_SPAWN)],
    score: 0,
    over: false,
  };
}

/** Avanza un paso fijo de STEP segundos. */
export function step(game: Game, input: Vec) {
  if (game.over) return;
  const { player, enemies, random } = game;

  const speed = PLAYER_SPEED / Math.max(1, Math.hypot(input.x, input.z)); // la diagonal no corre más
  player.x = clamp(player.x + input.x * speed * STEP);
  player.z = clamp(player.z + input.z * speed * STEP);

  if (distance(player, game.orb) < TOUCH) {
    game.score++;
    game.orb = spawn(random, player, 2);
    if (game.score % 3 === 0) enemies.push(spawn(random, player, SAFE_SPAWN));
  }

  for (const enemy of enemies) {
    const d = distance(player, enemy);
    if (d < TOUCH) {
      game.over = true;
      return;
    }
    enemy.x += ((player.x - enemy.x) / d) * ENEMY_SPEED * STEP;
    enemy.z += ((player.z - enemy.z) / d) * ENEMY_SPEED * STEP;
  }
}
