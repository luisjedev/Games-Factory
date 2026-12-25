import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SPECIES, createFauna } from '../src/fauna.ts';
import { MAX_REVERSE, STEP, newGame, step, type Input } from '../src/game.ts';
import { RADIUS, createWorld, height, pushOut } from '../src/world.ts';

const world = createWorld(1);
const game = () => newGame(world, createFauna(world, 1));
const still: Input = { turn: 0, pitch: 0, throttle: 0 };
const swim = (g: ReturnType<typeof game>, seconds: number, input: Partial<Input>) => {
  for (let i = 0; i < seconds / STEP; i++) step(g, { ...still, ...input });
};

test('la misma semilla da el mismo arrecife y la misma fauna', () => {
  assert.deepEqual(createWorld(1).decor, world.decor);
  const [a, b] = [game(), game()];
  swim(a, 2, { throttle: 1, turn: 0.4 });
  swim(b, 2, { throttle: 1, turn: 0.4 });
  assert.deepEqual(a.player, b.player);
  assert.deepEqual(a.fauna, b.fauna);
});

test('acelera, frena y da marcha atrás', () => {
  const g = game();
  g.player.y = -6; // aguas abiertas, sin obstáculos
  swim(g, 3, { throttle: 1 });
  const top = g.player.speed;
  assert.ok(top > 9);
  swim(g, 0.5, { throttle: -1 });
  assert.ok(g.player.speed < top / 2, 'frenar es rápido');
  swim(g, 3, { throttle: -1 });
  assert.ok(Math.abs(g.player.speed + MAX_REVERSE) < 0.1);
  const { x, z, yaw } = g.player;
  swim(g, 1, { throttle: -1 });
  assert.ok((g.player.x - x) * Math.cos(yaw) - (g.player.z - z) * Math.sin(yaw) < -2, 'retrocede');
  swim(g, 8, {});
  assert.ok(Math.abs(g.player.speed) < 0.05, 'sin acelerar, se para');
});

test('gira a la derecha, sube y se nivela solo', () => {
  const g = game();
  const { yaw, y } = g.player;
  swim(g, 1, { turn: 1, pitch: 1, throttle: 1 });
  assert.ok(g.player.yaw < yaw - 1);
  assert.ok(g.player.y > y + 1);
  swim(g, 8, {});
  assert.ok(Math.abs(g.player.pitch) < 0.05);
});

test('nunca atraviesa el fondo, la superficie, las rocas ni el límite', () => {
  const g = game();
  for (const pitch of [-1, 1, -0.3]) {
    for (let i = 0; i < 25 / STEP; i++) {
      step(g, { turn: Math.sin(i / 700) * 0.5, pitch, throttle: 1 });
      const p = g.player;
      assert.ok(p.y >= height(world, p.x, p.z) + 0.49 && p.y <= -0.89);
      assert.ok(Math.hypot(p.x, p.z) < RADIUS + 18);
    }
  }
  const rock = world.obstacles.find((o) => o.r > 3)!;
  const inside = { x: rock.x + 0.1, y: rock.y, z: rock.z };
  assert.ok(pushOut(world, inside, 0.5));
});

test('al salir del arrecife, el mar lo trae de vuelta', () => {
  const g = game();
  Object.assign(g.player, { x: RADIUS - 5, y: -6, z: 0, yaw: 0.1 });
  let closest = RADIUS;
  for (let t = 0; t < 40; t++) {
    swim(g, 1, { throttle: 1 });
    closest = Math.min(closest, Math.hypot(g.player.x, g.player.z));
  }
  assert.ok(closest < RADIUS - 15, `lo más cerca que ha vuelto: ${closest}`);
});

test('acelerando a fondo sin tocar el rumbo no se queda encajado', () => {
  const g = game();
  for (const coral of world.decor.filter((d) => d.kind === 'mesa' && d.scale > 1.4).slice(0, 40)) {
    // De frente hacia el pie del coral, por debajo de la mesa.
    Object.assign(g.player, { x: coral.x + 5, z: coral.z, y: coral.y + 1, yaw: Math.PI, pitch: 0, speed: 8 });
    const last = { ...g.player };
    swim(g, 5, { throttle: 1 });
    const { x, y, z } = g.player;
    assert.ok(Math.hypot(x - last.x, y - last.y, z - last.z) > 8, `encajado en ${coral.x}, ${coral.z}`);
  }
});

test('los animales grandes no se atraviesan', () => {
  const g = game();
  const whale = g.fauna.animals.find((a) => SPECIES[a.species].name === 'ballena')!;
  Object.assign(g.player, { x: whale.x + 0.5, y: whale.y + 0.5, z: whale.z + 0.5 });
  step(g, still);
  const { x, y, z } = g.player;
  assert.ok(Math.hypot(x - whale.x, y - whale.y, z - whale.z) > 3.5);
});

test('las conchas están repartidas, al alcance y se recogen una sola vez', () => {
  const g = game();
  assert.equal(g.shells.length, 24);
  g.shells.forEach((s, i) => {
    assert.ok(s.y > height(world, s.x, s.z) + 1 && s.y <= -2 && Math.hypot(s.x, s.z) < RADIUS);
    for (const o of g.shells.slice(i + 1)) assert.ok(Math.hypot(s.x - o.x, s.z - o.z) >= 28);
  });
  swim(g, 3, { throttle: 1 }); // la primera queda justo delante de la salida
  const { taken } = g.shells[0];
  assert.ok(taken !== null);
  Object.assign(g.player, { x: g.shells[0].x, y: g.shells[0].y, z: g.shells[0].z, speed: 0 });
  step(g, still);
  assert.equal(g.shells[0].taken, taken);
  assert.equal(game().shells[0].taken, null, 'cada partida empieza de cero');
});

test('se empieza en un claro libre', () => {
  assert.equal(pushOut(world, { ...game().player }, 0.6), null);
});

test('el arrecife está lleno de vida y nadie se escapa ni se hunde', () => {
  const g = game();
  assert.ok(g.fauna.animals.length > 1000);
  assert.ok(world.decor.length > 5000);
  swim(g, 90, {});
  for (const a of g.fauna.animals) {
    const s = SPECIES[a.species];
    assert.ok(Number.isFinite(a.x + a.y + a.z + a.yaw + a.pitch), s.name);
    assert.ok(a.y >= height(world, a.x, a.z) - 0.6 && a.y < 0, `${s.name} a ${a.y}`);
    assert.ok(Math.hypot(a.x, a.z) < SPECIES_LIMIT, `${s.name} se ha ido`);
  }
});
const SPECIES_LIMIT = RADIUS + 110;
