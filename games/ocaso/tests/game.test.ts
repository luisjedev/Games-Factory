import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  ARENA, ATTACK, DODGE, MAX_HP, SPECIAL, STEP, addPlayer, angleTo, hurtPlayer, newWorld, restart, spawnEnemy, step, waveOf,
  type Cmd, type World,
} from '../src/sim.ts';
import { GuestSession, HostSession, readCmd, type Link } from '../src/net.ts';

const still: Cmd = { n: 0, x: 0, z: 0, a: 0, b: 0, w: 0, l: 0.5 };
const arena = (): World => {
  const w = newWorld(3);
  w.obstacles = [];
  w.rest = 1e9; // sin oleadas
  const p = addPlayer(w, 0, 'A');
  Object.assign(p, { x: 0, z: 0, inv: 0 });
  return w;
};
const run = (w: World, seconds: number, cmd: Partial<Cmd> = {}) => {
  for (let i = 0; i < Math.round(seconds / STEP); i++) step(w, new Map([[0, [{ ...still, ...cmd }]]]));
};

test('la misma semilla y las mismas órdenes dan la misma partida', () => {
  const [a, b] = [newWorld(7), newWorld(7)];
  for (const w of [a, b]) {
    addPlayer(w, 0, 'A');
    run(w, 15, { x: 0.5, b: ATTACK });
  }
  assert.deepEqual(a, b);
  assert.ok(a.wave >= 1);
});

test('en diagonal no se corre más y no se sale del claro', () => {
  const [a, b] = [arena(), arena()];
  run(a, 0.5, { x: 1 });
  run(b, 0.5, { x: 1, z: 1 });
  assert.ok(Math.abs(a.players[0].x - Math.hypot(b.players[0].x, b.players[0].z)) < 1e-6);
  run(a, 10, { x: 1 });
  assert.ok(Math.hypot(a.players[0].x, a.players[0].z) <= ARENA);
});

test('el gladius da a quien tiene delante y no a quien está detrás', () => {
  const w = arena();
  const front = spawnEnemy(w, 'legionario', { x: 0, z: 1.8 }), back = spawnEnemy(w, 'legionario', { x: 0, z: -1.8 });
  front.a = 0; // de espaldas: el escudo no cuenta
  front.act = back.act = 'rest';
  const hp = back.hp;
  run(w, 0.2, { b: ATTACK });
  assert.ok(front.hp < hp);
  assert.equal(back.hp, hp);
});

test('el escudo del legionario para golpes ligeros de frente, pero no los pesados', () => {
  const [light, heavy] = [ATTACK, SPECIAL].map((b) => {
    const w = arena();
    const e = spawnEnemy(w, 'legionario', { x: 0, z: 1.8 });
    e.a = Math.PI;
    run(w, 0.2, { b });
    return 105 - e.hp;
  });
  assert.ok(light > 0 && light < 5);
  assert.ok(heavy > 15);
});

test('rodar evita el daño y corta un ataque', () => {
  const w = arena(), p = w.players[0];
  run(w, STEP * 3, { b: ATTACK });
  assert.equal(p.act, 'atk');
  run(w, STEP, { b: DODGE, x: 1 });
  assert.equal(p.act, 'roll');
  assert.equal(hurtPlayer(w, p, 50, 0), false);
  run(w, 0.5);
  assert.equal(hurtPlayer(w, p, 50, 0), true);
  assert.equal(p.hp, MAX_HP - 50);
});

test('un botón pulsado durante un ataque no se pierde', () => {
  const w = arena(), p = w.players[0];
  run(w, STEP, { b: ATTACK });
  run(w, 0.1);
  run(w, STEP, { b: ATTACK });
  run(w, 0.2);
  assert.equal(p.act, 'atk');
  assert.equal(p.combo, 1);
});

test('el avance llega al enemigo sin atravesarlo, y andar corta el final del golpe', () => {
  const w = arena(), p = w.players[0], e = spawnEnemy(w, 'legionario', { x: 0, z: 1.7 });
  e.act = 'rest';
  run(w, 0.24, { b: ATTACK, l: 1 });
  assert.ok(p.z > 0.4 && e.z - p.z > 0.8);
  run(w, 0.04, { x: 1 });
  assert.equal(p.act, 'idle');
});

test('un golpe clava un instante al enemigo y luego lo empuja', () => {
  const w = arena(), e = spawnEnemy(w, 'lobo', { x: 0, z: 1.8 });
  e.act = 'rest';
  while ((e.act as string) !== 'stun') run(w, STEP, { b: ATTACK, l: 0 });
  const z = e.z;
  run(w, 0.04);
  assert.equal(e.z, z);
  run(w, 0.3);
  assert.ok(e.z > z + 0.3);
});

test('se cambia de arma con el ataque mantenido', () => {
  const w = arena();
  run(w, 0.1, { b: ATTACK });
  run(w, 0.4, { b: ATTACK, w: 1 });
  assert.equal(w.players[0].w, 1);
});

test('las flechas matan y cuentan la baja', () => {
  const w = arena(), p = w.players[0];
  p.w = 2;
  const e = spawnEnemy(w, 'satiro', { x: 0, z: 7 });
  for (let i = 0; i < 360; i++) run(w, STEP, { b: ATTACK, w: 2, a: angleTo(p, e) });
  assert.equal(p.kills, 1);
  assert.equal(w.enemies.length, 0);
});

test('cada enemigo acaba hiriendo a quien no se mueve, también con obstáculos en medio', () => {
  for (const k of ['lobo', 'satiro', 'legionario'] as const) {
    const w = arena();
    w.obstacles = [{ x: 0, z: 5, r: 0.7, kind: 'columna' }];
    spawnEnemy(w, k, { x: 0, z: 12 });
    run(w, 14);
    assert.ok(w.players[0].hp < MAX_HP, k);
  }
});

test('quien cae vuelve si queda alguien en pie; si caen todos, se acaba', () => {
  const w = arena(), b = addPlayer(w, 1, 'B');
  b.inv = 0;
  hurtPlayer(w, b, 999, 0);
  assert.equal(b.act, 'down');
  run(w, 8.5);
  assert.equal(b.act, 'idle');
  for (const p of w.players) { p.inv = 0; hurtPlayer(w, p, 999, 0); }
  run(w, STEP);
  assert.equal(w.over, true);
  restart(w);
  assert.deepEqual([w.over, w.wave, w.players.map((p) => p.hp)], [false, 0, [MAX_HP, MAX_HP]]);
});

test('hay más enemigos con más jugadores y más oleadas', () => {
  assert.ok(waveOf(3, 4).length > waveOf(3, 1).length);
  assert.ok(waveOf(6, 1).length > waveOf(1, 1).length);
});

// --- Red ---

/** Dos extremos con retraso variable, que desordena los mensajes. */
function wire(delay: () => number) {
  let now = 0, order = 0;
  const box: { at: number; o: number; to: Link; msg: string }[] = [];
  const end = (): Link => ({ send() {}, close() {}, onMessage() {}, onClose() {} });
  const a = end(), b = end();
  a.send = (m) => box.push({ at: now + delay(), o: order++, to: b, msg: JSON.stringify(m) });
  b.send = (m) => box.push({ at: now + delay(), o: order++, to: a, msg: JSON.stringify(m) });
  const tick = () => {
    now++;
    const due = box.filter((m) => m.at <= now).sort((x, y) => x.at - y.at || x.o - y.o);
    for (const m of due) { box.splice(box.indexOf(m), 1); m.to.onMessage(JSON.parse(m.msg)); }
  };
  return { a, b, tick };
}
function pair(delay: () => number) {
  const { a, b, tick } = wire(delay);
  const host = new HostSession(5, 'Ana'), guest = new GuestSession(b, '  Beto   el  Largo de más ');
  host.accept(a);
  host.world.rest = 1e9;
  const go = (steps: number, g: Partial<Cmd> = {}) => {
    for (let i = 0; i < steps; i++) { host.step(still); guest.step({ ...still, ...g }); tick(); }
  };
  return { host, guest, go };
}

test('el invitado responde al instante y acaba donde dice el anfitrión, con la red desordenada', () => {
  let i = 0;
  const { host, guest, go } = pair(() => 4 + ((i++ * 7) % 9));
  go(90);
  assert.equal(host.world.players.length, 2);
  assert.equal(host.world.players[1].name, 'Beto el Largo');
  const from = guest.view(1).me!.x;
  go(4, { x: 1 }); // menos que la ida de la red
  assert.ok(guest.view(1).me!.x > from + 0.1);
  go(20, { x: 1, z: -0.5, b: DODGE });
  go(30, { x: -1, b: ATTACK });
  go(90);
  const seen = guest.view(1).me!, real = host.world.players[1];
  assert.ok(Math.hypot(seen.x - real.x, seen.z - real.z) < 0.05);
});

test('el invitado ve enemigos y sus golpes cuentan', () => {
  const { host, guest, go } = pair(() => 5);
  go(60);
  const p = host.world.players[1];
  const e = spawnEnemy(host.world, 'lobo', { x: p.x, z: p.z + 1.6 });
  go(12);
  assert.equal(guest.view(1).enemies.length, 1);
  go(90, { b: ATTACK, a: 0 });
  assert.ok(e.hp < 42);
  assert.ok(guest.view(1).events.length > 0 || host.world.players[1].kills > 0);
});

test('caben cuatro, al irse uno queda sitio y otra versión no entra', () => {
  const host = new HostSession(1, 'A');
  const join = (v?: number) => {
    const { a, b, tick } = wire(() => 0);
    const guest = new GuestSession(b, 'x');
    let why = '';
    guest.onLost = (w) => { why = w; };
    host.accept(a);
    if (v) a.onMessage({ t: 'hola', v });
    else guest.step(still);
    tick(); tick(); tick();
    return { a, why: () => why };
  };
  const first = join();
  join(); join();
  assert.equal(host.world.players.length, 4);
  assert.equal(join().why(), 'lleno');
  first.a.onClose();
  assert.equal(host.world.players.length, 3);
  assert.equal(join(99).why(), 'version');
  join();
  assert.equal(host.world.players.length, 4);
});

test('quien deja de dar señales sale de la partida', () => {
  const { host, go } = pair(() => 1);
  go(30);
  assert.equal(host.world.players.length, 2);
  for (let i = 0; i < 9 / STEP; i++) host.step(still);
  assert.equal(host.world.players.length, 1);
});

test('las órdenes inválidas de la red se descartan y las exageradas se recortan', () => {
  for (const bad of [null, 'x', [1, 2], [1, NaN, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 7, 0], [1, 0, 0, 0, 0, 0.5, 0], [1, null, 0, 0, 0, 0, 0]]) assert.equal(readCmd(bad), null);
  assert.deepEqual(readCmd([1, 50, -50, 1, 255, 2, 9]), { n: 1, x: 1, z: -1, a: 1, b: 7, w: 2, l: 1 });
});
