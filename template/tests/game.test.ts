import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ARENA, STEP, newGame, step } from '../src/game.ts';

const still = { x: 0, z: 0 };

test('la misma semilla da la misma partida', () => {
  const [a, b] = [newGame(7), newGame(7)];
  for (let i = 0; i < 300; i++) {
    step(a, { x: 1, z: 0 });
    step(b, { x: 1, z: 0 });
  }
  assert.deepEqual({ ...a, random: 0 }, { ...b, random: 0 });
});

test('recoger una esfera suma y la tercera añade un enemigo', () => {
  const game = newGame(1);
  for (let i = 0; i < 3; i++) {
    game.orb = { ...game.player };
    step(game, still);
  }
  assert.equal(game.score, 3);
  assert.equal(game.enemies.length, 2);
});

test('quedarse quieto acaba en derrota', () => {
  const game = newGame(1);
  for (let t = 0; t < 10 && !game.over; t += STEP) step(game, still);
  assert.equal(game.over, true);
});

test('el jugador no sale del suelo ni corre más en diagonal', () => {
  const [straight, diagonal] = [newGame(1), newGame(1)];
  straight.enemies = [];
  diagonal.enemies = [];
  step(straight, { x: 1, z: 0 });
  step(diagonal, { x: 1, z: 1 });
  assert.ok(Math.abs(straight.player.x - Math.hypot(diagonal.player.x, diagonal.player.z)) < 1e-9);
  for (let i = 0; i < 1000; i++) step(straight, { x: 1, z: 0 });
  assert.equal(straight.player.x, ARENA);
});
