import { CAVES, caveAt, levelIn } from '../src/cuevas.ts';
import { comes, offersOf } from '../src/mercader.ts';
import { RUINS } from '../src/ruinas.ts';
import { TALENT_LIST, TOP_LEVEL, before, cleanTalents, levelOf, whyNot, type Talent } from '../src/talentos.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  AID, ATTACK, DODGE, GATHER, GUARD, RUN, KINDS, MAX_HP, WEAPONS, maxSt, statsFor, RESPAWN, SPECIAL, STEP, act, addPlayer, angleTo, gatherTime, hurtEnemy, hurtPlayer, canSleep, damaged, maxHp, biting, newWorld, priceFor, promote, reachable, ruined, waveOf, spawnEnemy, step,
  type Cmd, type World,
} from '../src/sim.ts';
import { GEAR, SLOTS, bare as naked, compare, make, times, wield } from '../src/equipo.ts';
import { readyOf, GEM_LIST, PIECES, PIECE_LIST, type Bag, type Item } from '../src/items.ts';
import { Land, NODES, dist, keyAt, spot } from '../src/land.ts';
import { DAWN, DAY, DUSK, NIGHT, dark, raidOn } from '../src/noche.ts';
import { packSave, readSave } from '../src/save.ts';
import { GuestSession, HOST_KEY, HostSession, VERSION, readCmd, type Link } from '../src/net.ts';

const still: Cmd = { n: 0, x: 0, z: 0, a: 0, b: 0, w: 0, l: 0.5 };
/** Una isla pelada y sin enemigos: solo el combate. */
const bare = new Land(3);
bare.nodes.forEach((_, i) => bare.gone.set(i, Infinity));
(bare as any).grid = new Map();
const arena = (): World => {
  const w = newWorld(3);
  w.land = structuredCloneLand();
  w.wild = 1e9;
  const p = addPlayer(w, 0, 'A');
  Object.assign(p, { x: 0, z: 0, inv: 0 });
  arms(w, 'espada', 'lanza');
  return w;
};
function arms(w: World, ...keys: string[]) {
  const p = w.players[0];
  p.eq = { ...p.eq, arma1: make(keys[0]), arma2: keys[1] ? make(keys[1]) : null };
  wield(p, 0);
}
function structuredCloneLand() {
  const land: Land = Object.create(Land.prototype);
  return Object.assign(land, bare, { gone: new Map(bare.gone), builds: new Map(), seen: new Set(), looted: new Set(), grid: new Map(), sites: [] });
}
const run = (w: World, seconds: number, cmd: Partial<Cmd> = {}) => {
  for (let i = 0; i < Math.round(seconds / STEP); i++) step(w, new Map([[0, [{ ...still, ...cmd }]]]));
};

test('la misma semilla y las mismas órdenes dan la misma partida', () => {
  const [a, b] = [newWorld(7), newWorld(7)];
  for (const w of [a, b]) {
    addPlayer(w, 0, 'A');
    run(w, 40, { x: 1, z: 0.3, b: ATTACK });
  }
  const { land: la, ...ra } = a, { land: lb, ...rb } = b; // la isla lleva dentro funciones, que nunca son iguales
  assert.deepEqual([ra, la.save()], [rb, lb.save()]);
  assert.ok(a.enemies.length > 0);
});

test('en diagonal no se corre más y no se sale de la isla', () => {
  const [a, b] = [arena(), arena()];
  run(a, 0.5, { x: 1 });
  run(b, 0.5, { x: 1, z: 1 });
  assert.ok(Math.abs(a.players[0].x - Math.hypot(b.players[0].x, b.players[0].z)) < 1e-6);
  run(a, 60, { x: 1 });
  const p = a.players[0], shore = a.land.shore(p.x, p.z);
  assert.ok(shore > 0.8 && shore < 3, String(shore));
});

test('al golpear se avanza sin tirones: la velocidad nunca cambia de golpe', () => {
  for (const x of [0, 1]) {
    const w = arena(), p = w.players[0];
    run(w, 0.5, { x });
    let speed = x ? 3.2 : 0;
    for (let i = 0; i < 120; i++) {
      const from = { x: p.x, z: p.z };
      run(w, STEP, { x, a: Math.PI / 2, b: ATTACK });
      const now = dist(p, from) / STEP;
      assert.ok(Math.abs(now - speed) < 3, `paso ${i}: de ${speed} a ${now} m/s`); // con el corte en seco eran 18
      speed = now;
    }
  }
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
    arms(w, 'dobles');
    const e = spawnEnemy(w, 'legionario', { x: 0, z: 1.8 });
    e.a = Math.PI;
    run(w, 0.3, { b });
    return 105 - e.hp;
  });
  assert.ok(light > 0 && light < 5);
  assert.ok(heavy >= 15);
});

test('correr dobla el paso, gasta energía poco a poco y al agotarse se sigue andando', () => {
  const far = (b: number, secs = 1) => { const w = arena(), p = w.players[0]; run(w, secs, { x: 1, b }); return p; };
  const walk = far(0), sprint = far(RUN);
  assert.ok(Math.abs(sprint.x / walk.x - 2) < 0.1, `${walk.x} ${sprint.x}`);
  assert.equal(walk.st, 100);
  assert.ok(sprint.st > 88 && sprint.st < 95, String(sprint.st));
  const w = arena(), p = w.players[0];
  p.st = 5;
  run(w, 0.1, { b: RUN, x: 1 });
  assert.equal(p.run, false, 'sin aliento no se echa a correr');
  p.st = 25;
  run(w, 2.7, { b: RUN, x: 1 });
  assert.ok(p.run && p.st < 2, 'quien ya corre apura hasta el final');
  run(w, 0.5, { b: RUN, x: 1 });
  assert.equal(p.run, false);
  run(w, 0.5, { b: RUN });
  assert.equal(p.run, false, 'parado no gasta');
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

test('rodar justo antes o durante el golpe lo esquiva entero', () => {
  for (const k of ['minotauro', 'legionario'] as const) for (const early of [0.2, 0.1, 0.02]) {
    const w = arena(), p = w.players[0];
    const e = spawnEnemy(w, k, { x: 0, z: 2.4 });
    Object.assign(e, { a: Math.PI, act: 'wind', mad: true, t: KINDS[k].wind - early });
    run(w, 0.8, { x: 1, a: 0, b: DODGE });
    assert.equal(p.hp, MAX_HP, `${k} ${early}`);
  }
});

test('un capitán aguanta más, pega más y siempre suelta una gema', () => {
  const w = arena(), p = w.players[0], e = spawnEnemy(w, 'lobo', { x: 0, z: 1.4 });
  promote(e);
  assert.ok(e.hp > KINDS.lobo.hp * 2);
  Object.assign(e, { a: Math.PI, act: 'atk', mad: true });
  step(w, new Map());
  assert.ok(MAX_HP - p.hp > KINDS.lobo.dmg);
  hurtEnemy(w, e, { dmg: 999, push: 0 }, 0, p);
  assert.ok(w.drops.some((d) => GEM_LIST.includes(d.k as any)));
});

test('cada pulsación es un golpe, tres son el combo, y el especial de la lanza avanza poco', () => {
  const swings = (presses: number[]) => {
    const w = arena(), p = w.players[0], seen: number[] = [];
    let was = '';
    for (let i = 0; i < 120; i++) {
      run(w, STEP, { b: presses.includes(i) ? ATTACK : 0, l: 0 });
      const now = p.act === 'atk' ? String(p.combo) : '';
      if (now && now !== was) seen.push(p.combo);
      was = now;
    }
    return seen;
  };
  assert.deepEqual(swings([0]), [0]);
  assert.deepEqual(swings([0, 20, 45]), [0, 1, 2]);
  const w = arena(), p = w.players[0];
  run(w, STEP, { w: 1 });
  run(w, STEP, { w: 1, b: SPECIAL, l: 1 });
  run(w, 1, { w: 1, l: 1 });
  assert.ok(p.z > 1 && p.z < 2.6, String(p.z));
});

test('aporrear el botón no convierte ningún arma en una metralleta', () => {
  for (const k of Object.keys(GEAR).filter((o) => GEAR[o].slot === 'arma')) for (const b of [ATTACK, SPECIAL]) {
    const w = arena(), p = w.players[0];
    arms(w, k);
    if (b === SPECIAL && WEAPONS[p.w].guard) continue;
    let n = 0, last = 9;
    for (let i = 0; i < 360; i++) {
      p.st = 100;
      run(w, STEP, { b: i % 4 ? 0 : b, l: 0 }); // 15 clics por segundo
      if (p.act !== 'idle' && p.t < last) n++;
      last = p.act === 'idle' ? 9 : p.t;
    }
    const most = b === SPECIAL ? 1.2 : k === 'dobles' ? 2.7 : 2.1;
    assert.ok(n / 6 > 0.7 && n / 6 < most, `${k} ${b}: ${(n / 6).toFixed(2)} por segundo`);
  }
});

test('la energía da para dos especiales y tarda en volver', () => {
  const w = arena(), p = w.players[0];
  arms(w, 'lanza');
  let used = 0;
  for (let t = 0; t < 10; t += STEP) {
    const before = p.st;
    run(w, STEP, { b: SPECIAL });
    if (p.st < before - 5) used++;
  }
  assert.ok(used >= 3 && used <= 4, String(used));
});

test('un botón pulsado durante un ataque no se pierde', () => {
  const w = arena(), p = w.players[0];
  run(w, STEP, { b: ATTACK });
  run(w, 0.1);
  run(w, STEP, { b: ATTACK });
  run(w, 0.36);
  assert.equal(p.act, 'atk');
  assert.equal(p.combo, 1);
});

test('el avance llega al enemigo sin atravesarlo, y andar corta el final del golpe', () => {
  const w = arena(), p = w.players[0], e = spawnEnemy(w, 'legionario', { x: 0, z: 1.7 });
  e.act = 'rest';
  run(w, STEP, { b: ATTACK, l: 1 });
  run(w, 0.4);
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
  assert.ok(e.z > z + 0.2, String(e.z - z));
});

test('se cambia de arma con el ataque mantenido', () => {
  const w = arena();
  run(w, 0.1, { b: ATTACK });
  run(w, 0.4, { b: ATTACK, w: 1 });
  assert.equal(w.players[0].w, 1);
});

test('las flechas matan y cuentan la baja', () => {
  const w = arena(), p = w.players[0];
  arms(w, 'arco');
  const e = spawnEnemy(w, 'satiro', { x: 0, z: 7 });
  for (let i = 0; i < 360; i++) run(w, STEP, { b: ATTACK, a: angleTo(p, e) });
  assert.equal(p.kills, 1);
  assert.equal(w.enemies.length, 0);
});

test('cada enemigo acaba hiriendo a quien no se mueve, también con obstáculos en medio', () => {
  for (const k of ['lobo', 'satiro', 'legionario'] as const) {
    const w = arena();
    (w.land as any).add({ x: 0, z: 5, r: 0.7 });
    spawnEnemy(w, k, { x: 0, z: 9 });
    run(w, 14);
    assert.ok(w.players[0].hp < MAX_HP, k);
  }
});

// --- Mundo ---

test('la isla se repite con su semilla y tiene de todo', () => {
  for (const seed of [1, 42, 999, 123456]) {
    const a = new Land(seed), b = new Land(seed);
    assert.deepEqual(a.nodes, b.nodes);
    const count = (k: string) => a.nodes.filter((n) => n.k === k).length;
    assert.ok(count('cipres') + count('olivo') > 500, `árboles ${count('cipres') + count('olivo')}`);
    assert.ok(count('roca') > 60 && count('mata') > 100 && count('higuera') > 30 && count('veta') >= 14, JSON.stringify(Object.keys(NODES).map((k) => [k, count(k)])));
    assert.equal(a.sites.length, 7);
    for (const s of a.sites) assert.ok(a.shore(s.x, s.z) > 9, `ruina en el agua: ${a.shore(s.x, s.z)}`);
    // Se llega andando de la plaza a cada ruina por su camino.
    for (const [p, q] of a.paths) {
      const n = 60;
      for (let i = 0; i <= n; i++) {
        const at = { x: p.x + ((q.x - p.x) * i) / n, z: p.z + ((q.z - p.z) * i) / n };
        if (dist(at, p) > 6 && dist(at, q) > 6) assert.ok(a.free(at, 0.45), `camino cortado en ${seed}`);
      }
    }
  }
});

test('recolectar pide la herramienta, mantener el botón y estarse quieto; las armas no talan', () => {
  const w = newWorld(5), p = addPlayer(w, 0, 'A');
  w.wild = 1e9;
  const i = w.land.nodes.findIndex((n) => n.k === 'cipres'), tree = w.land.nodes[i];
  Object.assign(p, { x: tree.x, z: tree.z + 1.3 });
  run(w, 4, { b: ATTACK, a: angleTo(p, tree), l: 0 });
  Object.assign(p, { act: 'idle', q: 0, x: tree.x, z: tree.z + 1.3 });
  run(w, 4, { b: GATHER });
  assert.ok(!w.land.gone.has(i) && p.act !== 'rec');
  p.tools = [1, 1];
  const all = gatherTime('cipres', p);
  run(w, all - 0.1, { b: GATHER });
  assert.equal(p.act, 'rec');
  run(w, STEP); // soltar lo deja como estaba
  assert.equal(p.act, 'idle');
  run(w, all - 0.1, { b: GATHER });
  assert.ok(!w.land.gone.has(i));
  run(w, 0.2, { b: GATHER });
  assert.ok(w.land.gone.has(i));
  const far = Math.hypot(p.x - tree.x, p.z - tree.z); // se aparta lo justo para que el hacha no atraviese el tronco
  assert.ok(far > 1.3 && far < 1.6, `a ${far}`);
  const gone = w.land.gone.size;
  const bush = w.land.nodes.find((n) => n.k === 'mata')!;
  Object.assign(p, { x: bush.x, z: bush.z });
  run(w, 2, { b: GATHER });
  assert.equal(w.land.gone.size, gone, 'sin soltar el botón no se sigue con lo siguiente');
  Object.assign(p, { x: tree.x, z: tree.z + 1.3 });
  run(w, 3);
  assert.ok((p.bag.madera ?? 0) >= 5);
  assert.ok(!w.land.near(tree.x, tree.z).some((o) => o.node === i));
  // Vuelve cuando no hay nadie cerca.
  Object.assign(p, { x: 0, z: 0 });
  w.time += NODES.cipres.back + 1;
  if (dist(tree, p) > 27) { run(w, 1); assert.ok(!w.land.gone.has(i)); }
});

const rich = { madera: 200, piedra: 100, fibra: 100, hierro: 50, cuero: 50, carne: 5, higo: 5 };
test('se construye en la cuadrícula, los muros paran a los enemigos y las puertas solo a ellos', () => {
  const w = arena(), p = w.players[0];
  assert.equal(act(w, p, ['poner', 'muro', keyAt('muro', 1, 4), 0]), 'Faltan materiales');
  p.bag = { ...rich };
  assert.equal(act(w, p, ['poner', 'tejado', 't|0|1', 0]), 'Necesita un muro o un tejado al lado');
  assert.equal(act(w, p, ['poner', 'muro', 'h|0|2', 0]), null);
  assert.equal(p.bag.madera, 197);
  assert.equal(act(w, p, ['poner', 'muro', 'h|0|2', 0]), 'Ya hay algo ahí');
  assert.equal(act(w, p, ['poner', 'tejado', 't|0|1', 0]), null);
  assert.equal(act(w, p, ['poner', 'puerta', 'h|-1|2', 0]), null);
  assert.equal(act(w, p, ['poner', 'suelo', 's|20|0', 0]), 'Demasiado lejos');
  assert.equal(act(w, p, ['poner', 'muro', 's|0|0', 0]), 'Ahí no');
  Object.assign(p, { x: 1, z: 2 });
  run(w, 2, { z: 1 });
  assert.ok(p.z < 3.5, 'el muro no para');
  Object.assign(p, { x: -1, z: 2 });
  run(w, 1.2, { z: 1 });
  assert.ok(p.z > 4.5, 'la puerta no deja pasar');
  const foe = { x: -1, z: 3 };
  w.land.collide(Object.assign(foe, { z: 3.7 }), 0.5, false);
  assert.ok(foe.z < 3.5);
  // Quitar devuelve lo gastado y libera el paso.
  const before = p.bag.madera!;
  assert.equal(act(w, p, ['quitar', 'h|0|2']), null);
  assert.equal(p.bag.madera, before + PIECES.muro.cost.madera + PIECES.tejado.cost.madera);
  assert.ok(w.land.free({ x: 1, z: 4 }, 0.4));
});

test('no se pega a través de un muro', () => {
  const w = arena(), p = w.players[0];
  p.bag = { ...rich };
  act(w, p, ['poner', 'muro', 'h|0|1', 0]);
  Object.assign(p, { x: 1, z: 1.2 });
  const e = spawnEnemy(w, 'legionario', { x: 1, z: 2.9 });
  run(w, 3, { b: ATTACK });
  assert.equal(e.hp, 105);
  assert.equal(p.hp, MAX_HP);
});

test('las primeras herramientas se hacen a mano, y construir quita las plantas de debajo', () => {
  const w = newWorld(5), p = addPlayer(w, 0, 'A');
  w.wild = 1e9;
  p.bag = { madera: 5, piedra: 5 };
  assert.equal(act(w, p, ['hacer', 'mano', 'lanza']), 'Ya está al máximo'); // a mano no hay armas
  assert.equal(act(w, p, ['hacer', 'mano', 'hacha']), null);
  assert.deepEqual([p.tools, p.bag], [[1, 0, 0], { madera: 2, piedra: 3 }]);
  assert.ok(act(w, p, ['hacer', 'mano', 'hacha']), 'la segunda ya es en el taller');
  p.bag = { ...rich };
  const i = w.land.nodes.findIndex((n) => n.k === 'mata' && !w.land.problem('suelo', keyAt('suelo', n.x, n.z), [])), bush = w.land.nodes[i];
  Object.assign(p, { x: bush.x + 2, z: bush.z });
  assert.equal(act(w, p, ['poner', 'suelo', keyAt('suelo', bush.x, bush.z), 0]), null);
  assert.ok(w.land.gone.has(i));
});

test('todas las piezas se pueden poner en un sitio despejado', () => {
  for (const piece of PIECE_LIST) {
    const w = arena(), p = w.players[0];
    p.bag = { ...rich };
    act(w, p, ['poner', 'muro', 'h|2|2', 0]);
    assert.equal(act(w, p, ['poner', piece, piece === 'tejado' ? 't|2|2' : keyAt(piece, 5.1, 3), 1]), null, piece);
  }
});

test('taller, cocina, cofre y comida', () => {
  const w = arena(), p = w.players[0];
  p.bag = { ...rich };
  arms(w, 'espada');
  for (const [piece, key] of [['taller', 'm|1|0'], ['hoguera', 'm|0|1'], ['cofre', 'm|-2|0']] as const) assert.equal(act(w, p, ['poner', piece, key, 0]), null);
  run(w, 0.5, { w: 1 });
  assert.equal(p.w, 0, 'sin lanza no se empuña');
  assert.equal(act(w, p, ['hacer', 'm|1|0', 'lanza']), null);
  run(w, 0.1, { w: 1 });
  assert.equal(p.w, 1);
  assert.ok(act(w, p, ['hacer', 'm|0|1', 'lanza'])); // en la cocina no hay lanzas
  assert.ok(act(w, p, ['hacer', 'm|0|1', 'asado']), 'la comida tarda: se pone al fuego');
  assert.equal(act(w, p, ['cocer', 'm|0|1', 'asado', 1]), null);
  assert.ok(act(w, p, ['recoger', 'm|0|1']), 'aún está cruda');
  run(w, 5.1);
  assert.equal(act(w, p, ['recoger', 'm|0|1']), null);
  p.hp = 50;
  assert.equal(act(w, p, ['comer', 'asado']), null);
  assert.deepEqual([p.hp, maxHp(p)], [80, 130]);
  assert.equal(reachable(w.land, { x: 1, z: 1 })?.[0], 'm');
  const wood = p.bag.madera;
  assert.equal(act(w, p, ['meter', 'm|-2|0', 'madera']), null);
  assert.equal(p.bag.madera, undefined);
  assert.equal(act(w, p, ['quitar', 'm|-2|0']), 'Vacía el cofre antes');
  assert.equal(act(w, p, ['sacar', 'm|-2|0', 'madera']), null);
  assert.equal(p.bag.madera, wood);
});

test('al caer se suelta la bolsa, se vuelve en la cama y el saco se recupera', () => {
  const w = arena(), p = w.players[0];
  p.bag = { ...rich };
  assert.equal(act(w, p, ['poner', 'cama', 'm|3|0', 0]), null);
  Object.assign(p, { x: 5, z: 1 });
  assert.equal(act(w, p, ['usar', 'm|3|0']), null);
  const wood = p.bag.madera;
  Object.assign(p, { x: -20, z: 0 });
  hurtPlayer(w, p, 999, 0);
  assert.equal(p.act, 'down');
  assert.deepEqual(p.bag, {});
  run(w, RESPAWN + 0.5);
  assert.equal(p.act, 'idle');
  assert.ok(dist(p, spot('m|3|0')) < 3);
  Object.assign(p, { x: -20, z: 0 });
  run(w, 1.5);
  assert.equal(p.bag.madera, wood);
});

test('las ruinas tienen guardianes; vencidos, se abre el arca', () => {
  const w = newWorld(8), p = addPlayer(w, 0, 'A'), site = w.land.sites[0];
  w.wild = 1e9;
  Object.assign(p, { x: site.x + 25, z: site.z, inv: 1e9 });
  run(w, 1);
  assert.ok(w.enemies.length >= 3);
  Object.assign(p, { x: site.arca.x + 1.3, z: site.arca.z });
  assert.equal(act(w, p, ['usar', 'arca|0']), 'Acaba antes con sus guardianes');
  w.enemies = [];
  run(w, 0.05); // nada más caer el último
  assert.equal(reachable(w.land, p), 'arca|0');
  assert.equal(act(w, p, ['usar', 'arca|0']), null);
  run(w, 3);
  for (const [k, n] of RUINS[site.kind!].loot(1)) assert.ok(p.bag[k]! >= n, k);
  assert.notEqual(reachable(w.land, p), 'arca|0');
});

test('un compañero levanta al caído si se queda a su lado; solo o lejos, vuelve a su cama', () => {
  const w = arena(), p = w.players[0], mate = addPlayer(w, 1, 'B');
  w.wild = 1e9;
  const fall = (x: number) => {
    w.enemies = [];
    Object.assign(p, { x: 8, z: 8, act: 'idle', hp: 1, inv: 0 });
    Object.assign(mate, { x, z: 8, act: 'idle', inv: 1e9 });
    hurtPlayer(w, p, 50, 0);
    assert.equal(p.act, 'down');
  };
  fall(9.2);
  run(w, AID + 0.2);
  assert.equal(p.act, 'idle');
  assert.ok(p.x > 6 && p.hp >= 40 && p.hp < 60);
  fall(20); // cerca, pero sin acercarse: hay más tiempo para que llegue
  run(w, RESPAWN - 1);
  assert.equal(p.act, 'down');
  run(w, 1.5);
  assert.ok(p.act === 'idle' && Math.abs(p.x) < 3);
  fall(80);
  run(w, RESPAWN / 2 + 0.5);
  assert.equal(p.act, 'idle');
});

test('cada cuatro días se llenan las arcas saqueadas, salvo donde hay alguien', () => {
  const w = newWorld(8), p = addPlayer(w, 0, 'A'), [here, far] = [w.land.sites[0], w.land.sites.at(-1)!];
  w.wild = 1e9;
  Object.assign(p, { x: here.arca.x + 1.3, z: here.arca.z, inv: 1e9 });
  assert.ok(dist(here, far) > 60);
  const full = () => [0, w.land.sites.length - 1].map((i) => !w.land.looted.has(i));
  w.land.apply(['l', 0]); w.land.apply(['l', w.land.sites.length - 1]);
  w.nights = 99; // sin asedios
  w.time = 2 * DAY - 1; run(w, 2);
  assert.deepEqual(full(), [false, false], 'al tercer día, aún no');
  w.time = 4 * DAY - 1; run(w, 2);
  assert.deepEqual(full(), [false, true]);
  assert.equal(new Land(8, w.land.save()).looted.size, 1, 'se guarda');
});

test('hoguera y horno trabajan solos: tandas de 20, se recoge a medias y se guarda', () => {
  const host = new HostSession({ id: 'mundo-2', name: 'M', seed: 8 }, 'Ana'), w = host.world, p = w.players[0], key = 'm|1|0', job = () => w.land.builds.get(key)!.job;
  w.wild = 1e9;
  Object.assign(p, { x: 0.5, z: 1, inv: 1e9, bag: { mineral: 30, madera: 25, carne: 3 } });
  w.land.apply(['b', key, 'horno', 0]);
  assert.ok(act(w, p, ['cocer', key, 'asado', 1]), 'en el horno no se cocina');
  assert.ok(act(w, p, ['cocer', key, 'hierro', -5]));
  assert.equal(act(w, p, ['cocer', key, 'hierro', 99]), null);
  assert.deepEqual([job()!.n, p.bag.mineral, p.bag.madera], [20, 10, 5], 'no caben más de 20');
  assert.ok(act(w, p, ['cocer', key, 'hierro', 1]), 'lleno');
  w.time += 20; // da para dos y media
  assert.equal(act(w, p, ['recoger', key]), null);
  assert.deepEqual([p.bag.hierro, job()!.n], [2, 18]);
  assert.equal(act(w, p, ['cocer', key, 'hierro', 2]), null, 'se añade a la tanda');
  w.time += 4.1; // la que iba a medias no empieza de cero
  assert.equal(act(w, p, ['recoger', key]), null);
  assert.deepEqual([p.bag.hierro, job()!.n], [3, 19]);
  assert.ok(act(w, p, ['quitar', key]), 'con algo dentro no se desmonta');
  const again = new HostSession(readSave(JSON.parse(JSON.stringify(host.save())))!, 'Ana').world.land.builds.get(key)!.job!;
  assert.deepEqual([again.k, again.n], ['hierro', 19]);
  assert.ok(Math.abs(again.at - job()!.at) <= 0.5);
  // Acabada hace rato, lo que se añade tarda lo suyo.
  w.time += 1000;
  assert.equal(act(w, p, ['cocer', key, 'hierro', 1]), null);
  assert.equal(readyOf(job()!, 8, w.time), 19);
  w.time += 8.1;
  assert.equal(act(w, p, ['recoger', key]), null);
  assert.deepEqual([p.bag.hierro, job()], [23, undefined]);
  // Los datos de un archivo tocado se ignoran.
  const odd = new Land(8, { ...w.land.save(), j: [[key, 'asado', 3, 0], ['m|9|9', 'hierro', 3, 0], [key, 'hierro', 1e9, 0]] as any });
  assert.equal(odd.builds.get(key)!.job!.n, 20);
});

test('el mercader viene algunos días, cambia hasta agotar y se va de noche', () => {
  const visits = Array.from({ length: 400 }, (_, i) => comes(8, i + 1)).filter(Boolean).length;
  assert.ok(comes(8, 2) && !comes(8, 1) && visits > 100 && visits < 220, `${visits}`);
  for (let seed = 0; seed < 40; seed++) for (const day of [2, 9, 40]) {
    const all = offersOf(seed, day);
    assert.equal(all.length, 5);
    assert.deepEqual(all, offersOf(seed, day), 'los dos lados ven lo mismo');
    for (const { get, want } of all) {
      assert.ok(Object.values(want).length && Object.values(want).every((n) => n! >= 1 && n! < 120), JSON.stringify(want));
      if ('item' in get) assert.ok(!(get.item in want), 'no pide lo mismo que da');
    }
  }
  const host = new HostSession({ id: 'mundo-3', name: 'M', seed: 8 }, 'Ana'), w = host.world, p = w.players[0];
  w.wild = 1e9;
  p.inv = 1e9;
  w.time = DAY + 5;
  run(w, 1);
  const { stall } = w.land;
  assert.ok(stall && w.land.sites.every((s) => dist(s, stall) > s.r + 8) && w.land.shore(stall.x, stall.z) > 8);
  const offers = offersOf(8, 2), i = offers.findIndex((o) => 'item' in o.get), { want, get } = offers[i] as { want: Bag; get: { item: Item; n: number } };
  assert.ok(act(w, p, ['trocar', i]), 'desde lejos no');
  Object.assign(p, { x: stall.x + 2, z: stall.z });
  assert.equal(reachable(w.land, p), 'puesto');
  p.bag = {};
  assert.equal(act(w, p, ['trocar', i]), 'No llevas lo que pide');
  p.bag = times(want, 10);
  for (let n = 0; n < offers[i].times; n++) assert.equal(act(w, p, ['trocar', i]), null);
  assert.equal(p.bag[get.item], get.n * offers[i].times);
  assert.equal(act(w, p, ['trocar', i]), 'Ya no le queda');
  for (const bad of [-1, 99, 0.5, 'x', null]) assert.ok(act(w, p, ['trocar', bad] as never));
  const again = new HostSession(readSave(JSON.parse(JSON.stringify(host.save())))!, 'Ana').world;
  assert.deepEqual(again.land.stall, w.land.stall, 'se guarda con lo vendido');
  assert.ok(again.land.near(stall.x, stall.z).some((o) => o.stall), 'y ocupa su sitio');
  w.time = DAY + NIGHT;
  run(w, 1);
  assert.equal(w.land.stall, null);
  assert.ok(!w.land.near(stall.x, stall.z).some((o) => o.stall));
});

test('cada ruina es de una clase, y a las lejanas llegan refuerzos antes de poder abrir el arca', () => {
  for (let seed = 0; seed < 60; seed++) {
    const { sites, lair } = new Land(seed), kinds = sites.map((s) => s.kind);
    assert.equal(kinds[lair], undefined);
    assert.equal(new Set(kinds.slice(0, 3)).size, 3);
    assert.ok(kinds.includes('nido'));
    assert.ok(sites.every((s) => s.name) && new Set(sites.map((s) => s.name)).size === 7, 'nombres distintos');
  }
  const w = newWorld(8), p = addPlayer(w, 0, 'A'), i = w.land.sites.findIndex((s) => s.kind === 'nido'), site = w.land.sites[i], open = () => act(w, p, ['usar', `arca|${i}`]);
  Object.assign(p, { x: site.arca.x + 1.3, z: site.arca.z, inv: 1e9 });
  w.wild = 1e9;
  const here = () => w.enemies.filter((e) => e.site === i);
  run(w, 1);
  assert.equal(here().length, RUINS.nido.far[0].length);
  w.enemies = [];
  assert.ok(open(), 'aún faltan los refuerzos');
  run(w, 1);
  assert.equal(here().length, RUINS.nido.far[1].length);
  assert.ok(here().every((e) => e.mad));
  w.enemies = [];
  run(w, 1);
  assert.equal(here().length, 0);
  assert.equal(open(), null);
});

test('reanudar la partida junto al arca no quita a los guardianes', () => {
  const host = new HostSession({ id: 'mundo-1', name: 'M', seed: 8 }, 'Ana'), site = host.land.sites[0];
  Object.assign(host.world.players[0], { x: site.arca.x + 1.3, z: site.arca.z });
  const again = new HostSession(readSave(JSON.parse(JSON.stringify(host.save())))!, 'Ana'), w = again.world;
  assert.equal(again.act(['usar', 'arca|0']), 'Acaba antes con sus guardianes');
  w.players[0].inv = 1e9;
  run(w, 1);
  assert.equal(w.enemies.filter((e) => e.site === 0).length, RUINS[site.kind!].near.length);
  // Despejada, no vuelven mientras alguien siga dentro, y el arca se puede abrir.
  w.enemies = [];
  w.wild = 1e9;
  run(w, 1);
  w.time += 1000;
  run(w, 1);
  assert.equal(w.enemies.length, 0);
  assert.equal(again.act(['usar', 'arca|0']), null);
});

test('con un muro pegado a la cama se reaparece dentro de casa', () => {
  const w = arena(), p = w.players[0];
  w.land.apply(['b', 'm|3|0', 'cama', 0]);
  w.land.apply(['b', 'h|3|1', 'muro', 0]); // al sur, en z = 2
  p.bed = 'm|3|0';
  hurtPlayer(w, p, 999, 0);
  run(w, RESPAWN + 0.5);
  assert.equal(p.act, 'idle');
  assert.ok(p.z < 2 && dist(p, spot('m|3|0')) < 1.5, `${p.x} ${p.z}`);
});

// --- Equipo ---
test('con el escudo se para de frente, se devuelve a tiempo y la espalda queda al aire', () => {
  const blow = (wait: number, from: number, st = 100) => {
    const w = arena(), p = w.players[0], e = spawnEnemy(w, 'legionario', { x: 0, z: 9 });
    p.st = st;
    run(w, wait, { b: GUARD, a: 0 });
    assert.equal(p.act, 'cub');
    hurtPlayer(w, p, 30, from, e);
    return { p, e };
  };
  const front = Math.PI; // el golpe viene de donde mira
  const held = blow(0.6, front);
  assert.equal(held.p.hp, MAX_HP);
  assert.ok(held.p.st < 90);
  const parry = blow(0.05, front);
  assert.deepEqual([parry.p.hp, parry.e.act], [MAX_HP, 'stun']);
  assert.equal(blow(0.6, 0).p.hp, MAX_HP - 30);
  const tired = blow(0.6, front, 5);
  assert.deepEqual([tired.p.hp, tired.p.act], [MAX_HP - 18, 'idle']);
  // Con otra arma no hay escudo que levantar.
  const w = arena();
  arms(w, 'espadon');
  run(w, 0.3, { b: GUARD });
  assert.equal(w.players[0].act, 'idle');
});

test('las seis armas hieren con el ataque normal y con el especial', () => {
  for (const k of Object.keys(GEAR).filter((o) => GEAR[o].slot === 'arma')) for (const b of [ATTACK, SPECIAL]) {
    const w = arena(), p = w.players[0];
    arms(w, k);
    if (b === SPECIAL && WEAPONS[p.w].guard) continue;
    const far = !WEAPONS[p.w].combo[0].range, e = spawnEnemy(w, 'legionario', { x: 0, z: far ? 6 : 1.9 }), other = spawnEnemy(w, 'legionario', { x: 0, z: far ? 7.6 : -1.9 });
    for (const o of [e, other]) Object.assign(o, { act: 'rest', t: -30, a: 0, hp: 900 });
    run(w, STEP, { b });
    run(w, 1.6);
    assert.ok(e.hp < 900, `${k} ${b}`);
    if (b === SPECIAL && ['dobles', 'espadon', 'baston'].includes(k)) assert.ok(other.hp < 900, `${k} alcanza a varios`);
  }
});

test('la brocheta da daño y el vino devuelve antes la energía', () => {
  const blow = (food: 'brocheta' | null) => {
    const w = arena(), p = w.players[0];
    if (food) { p.bag = { [food]: 1 }; assert.equal(act(w, p, ['comer', food]), null); }
    const e = spawnEnemy(w, 'legionario', { x: p.x, z: p.z + 1.6 });
    e.act = 'rest'; e.t = -30; e.a = 0; // de espaldas, sin escudo por medio
    run(w, 0.4, { b: 1 });
    return e.top - e.hp;
  };
  const plain = blow(null);
  assert.ok(plain > 0 && blow('brocheta') > plain);
  const rest = (food: 'vino' | null) => {
    const w = arena(), p = w.players[0];
    if (food) { p.bag = { vino: 1 }; act(w, p, ['comer', food]); }
    p.st = 0; p.wait = 0;
    run(w, 1);
    return p.st;
  };
  assert.ok(rest('vino') > rest(null) * 1.25);
});

test('escorpión, huerto y estandarte hacen lo suyo', () => {
  const w = arena(), p = w.players[0];
  p.bag = { ...rich };
  Object.assign(p, { x: 1, z: 1 });
  assert.equal(act(w, p, ['poner', 'escorpion', 'm|2|2', 0]), null);
  const e = spawnEnemy(w, 'legionario', { x: 5, z: 14 });
  Object.assign(p, { x: -20, z: -20 });
  run(w, 2);
  assert.equal(e.hp, e.top, 'a quien no molesta no le dispara');
  e.raid = true;
  e.mad = true;
  run(w, 3);
  assert.ok(e.hp < e.top, 'dispara solo');
  w.enemies = [];
  Object.assign(p, { x: -0.5, z: 1 });
  assert.equal(act(w, p, ['poner', 'huerto', 'm|-2|0', 0]), null);
  assert.equal(act(w, p, ['usar', 'm|-2|0']), 'Aún no ha crecido');
  assert.notEqual(reachable(w.land, { x: -2, z: 1 }, w.time), 'm|-2|0');
  w.time += 301;
  assert.equal(reachable(new Land(w.seed, JSON.parse(JSON.stringify(w.land.save()))), { x: -2, z: 1 }, w.time), 'm|-2|0', 'se guarda cuándo madura');
  assert.equal(act(w, p, ['usar', 'm|-2|0']), null);
  assert.ok(w.drops.some((d) => d.k === 'higo'));
  assert.equal(act(w, p, ['usar', 'm|-2|0']), 'Aún no ha crecido');
  const blow = () => { // el primer golpe de un combo
    spawnEnemy(w, 'minotauro', { x: 1, z: 3.2 });
    Object.assign(p, { x: 1, z: 1, a: 0, act: 'idle', combo: 0 });
    w.events = [];
    run(w, 0.4, { b: 1 });
    w.enemies = [];
    const { n } = w.events.find((e) => e.k === 'hit')!;
    run(w, 1);
    return n;
  };
  w.land.apply(['x', 'm|2|2']); // que no dispare durante la medida
  const plain = blow();
  assert.equal(act(w, p, ['poner', 'estandarte', 'm|0|-2', 0]), null);
  const helped = blow();
  assert.ok(plain > 0 && helped > plain, `el estandarte anima: ${plain} y ${helped}`);
});

test('el taller gasta primero la bolsa y luego los cofres cercanos, no los lejanos', () => {
  const w = arena(), p = w.players[0];
  const bench = 'm|1|0', near = 'm|-2|0', far = 'm|15|0', c = spot(bench);
  for (const [k, piece] of [[bench, 'taller'], [near, 'cofre'], [far, 'cofre']] as const) w.land.apply(['b', k, piece, 0]);
  Object.assign(p, { x: c.x, z: c.z + 1.5 });
  const cost = GEAR.lanza.cost, k = Object.keys(cost)[0] as keyof typeof cost;
  p.bag = { ...cost, [k]: 1 };
  w.land.apply(['c', far, { [k]: 99 }]);
  assert.equal(act(w, p, ['hacer', bench, 'lanza']), 'Faltan materiales');
  w.land.apply(['c', near, { [k]: cost[k]! + 4 }]);
  assert.equal(act(w, p, ['hacer', bench, 'lanza']), null);
  assert.deepEqual(p.bag, {});
  assert.deepEqual(w.land.builds.get(near)!.bag, { [k]: 5 });
  assert.equal(w.land.builds.get(far)!.bag![k], 99);
});

test('desde el taller se repara toda la base, o hasta donde alcance', () => {
  const w = arena(), p = w.players[0], c = spot('m|1|0');
  w.land.apply(['b', 'm|1|0', 'taller', 0]);
  for (const k of ['m|3|0', 'm|5|0', 'm|7|0']) { w.land.apply(['b', k, 'cofre', 0]); w.land.apply(['h', k, 80]); } // a la mitad: 4 de madera
  Object.assign(p, { x: c.x, z: c.z + 1.5, bag: {} });
  assert.deepEqual(ruined(w.land, 'm|1|0', w.players[0]), { keys: ['m|3|0', 'm|5|0', 'm|7|0'], cost: { madera: 12 } });
  assert.equal(act(w, p, ['restaurar', 'm|1|0']), 'Faltan materiales');
  p.bag = { madera: 9 };
  assert.equal(act(w, p, ['restaurar', 'm|1|0'], true), null);
  assert.equal(p.bag.madera, 9, 'comprobar no gasta');
  assert.equal(act(w, p, ['restaurar', 'm|1|0']), null);
  assert.equal(p.bag.madera, 1);
  assert.deepEqual(ruined(w.land, 'm|1|0', w.players[0]).keys, ['m|7|0']);
});

test('en la mesa la comida dura más, y luego no se acorta', () => {
  const w = arena(), p = w.players[0];
  p.bag = { asado: 3 };
  act(w, p, ['comer', 'asado']);
  assert.equal(p.food[0].t, 600);
  w.land.apply(['b', 'm|1|0', 'mesa', 0]);
  p.hp = 50;
  act(w, p, ['comer', 'asado']);
  assert.equal(p.food[0].t, 900);
  w.land.apply(['x', 'm|1|0']);
  act(w, p, ['comer', 'asado']);
  assert.equal(p.food[0].t, 900);
});

test('el jabalí que falla y choca queda aturdido y recibe más; si acierta, no', () => {
  const w = arena(), p = w.players[0];
  const charge = (wall: boolean) => {
    w.enemies = []; w.events = [];
    Object.assign(p, { x: 0, z: 0, hp: 100, inv: 0, act: 'idle' });
    const e = spawnEnemy(w, 'jabali', { x: 0.98, z: 5 });
    Object.assign(e, { mad: true, act: 'atk', t: 0, a: Math.PI });
    if (wall) { p.x = 6; w.land.apply(['b', 'h|0|0', 'sillar', 0]); }
    run(w, 0.7);
    return e;
  };
  charge(false);
  assert.equal(p.hp, 76, 'de frente, te lleva por delante');
  const e = charge(true);
  assert.equal(e.act, 'stun');
  assert.equal(p.hp, 100);
  const hp = e.hp;
  hurtEnemy(w, e, { dmg: 20, push: 0 }, 0);
  assert.equal(hp - e.hp, 30);
});

test('el ciervo huye de quien se acerca, no ataca y se calma lejos', () => {
  const w = arena(), p = w.players[0];
  Object.assign(p, { x: 0, z: 0 });
  const e = spawnEnemy(w, 'ciervo', { x: 0, z: 12 });
  run(w, 2);
  assert.equal(e.mad, false, 'a doce metros no te oye');
  Object.assign(p, { x: e.x, z: e.z - 5 });
  const hp = p.hp;
  run(w, 6);
  assert.ok(Math.hypot(e.x - p.x, e.z - p.z) > 15, 'ha huido');
  assert.equal(e.mad, false, 'ya se ha calmado');
  assert.equal(p.hp, hp);
  assert.ok(w.events.every((o) => o.k !== 'alert'));
});

test('la arpía vuela sobre los muros, pero no entra bajo techo', () => {
  const hurt = (roof: boolean) => {
    const w = arena(), p = w.players[0];
    p.x = p.z = 1;
    for (const [k, piece] of [['h|0|0', 'muro'], ['h|0|1', 'muro'], ['v|0|0', 'muro'], ['v|1|0', 'muro'], ...(roof ? [['t|0|0', 'tejado']] : [])]) w.land.apply(['b', k, piece as 'muro', 0]);
    const e = spawnEnemy(w, 'arpia', { x: 1, z: 7 });
    e.mad = true;
    run(w, 8);
    return p.hp < MAX_HP;
  };
  assert.equal(hurt(false), true);
  assert.equal(hurt(true), false);
});

test('el Minotauro: se estampa contra lo que choca, se enfurece a media vida y suelta su cuerno', () => {
  const w = newWorld(5), p = addPlayer(w, 0, 'a'), post = w.land.props.find((o) => o.name.startsWith('columna') && Math.hypot(o.x, o.z) < 12)!;
  const e = spawnEnemy(w, 'minotauro', { x: post.x, z: post.z + 5 });
  Object.assign(p, { x: post.x, z: post.z - 5 });
  Object.assign(e, { mad: true, act: 'wind', mv: 1, a: Math.PI, t: 0.9 });
  run(w, 0.6);
  assert.equal(e.act, 'stun', 'la columna lo para');
  const before = e.hp;
  hurtEnemy(w, e, { dmg: 100, push: 1, heavy: true }, 0, p);
  assert.equal(before - e.hp, 150, 'aturdido recibe más');
  hurtEnemy(w, e, { dmg: 1200, push: 1 }, 0, p);
  assert.ok(e.rage && w.enemies.some((o) => o.k === 'lobo'));
  hurtEnemy(w, e, { dmg: 9999, push: 1 }, 0, p);
  assert.equal(w.land.beaten, 1);
  assert.ok(w.drops.some((d) => d.gear?.k === 'cuerno'));
  assert.equal(new Land(w.seed, w.land.save()).beaten, 1, 'se guarda');
});

test('niveles y talentos: orden, puntos, efectos y reparto de nuevo', () => {
  const w = arena(), p = w.players[0], learn = (t: Talent) => act(w, p, ['talento', t]);
  assert.equal(levelOf(0).n, 1);
  assert.equal(levelOf(60).n, 2);
  assert.equal(levelOf(1e9).n, TOP_LEVEL);
  assert.ok(learn('piel'), 'sin puntos no');
  p.xp = 55;
  p.hp = 20;
  const e = spawnEnemy(w, 'lobo', { x: 0, z: 1.5 });
  e.hp = 1;
  run(w, 0.5, { b: ATTACK });
  assert.equal(levelOf(p.xp).n, 2, 'matar da experiencia');
  assert.equal(p.oficio, 0, 'pero no de supervivencia');
  assert.equal(p.hp, MAX_HP, 'subir de nivel cura');
  assert.ok(learn('reflejos'), 'primero la raíz de su rama');
  assert.ok(learn('manos'), 'los puntos de un árbol no valen en el otro');
  assert.equal(learn('piel'), null);
  assert.equal(maxHp(p), MAX_HP + 20);
  assert.ok(learn('brazo'), 'sin más puntos');
  p.xp = 1e6;
  assert.ok(learn('aliento'), 'la especialización pide uno de los dos caminos');
  for (const t of ['reflejos', 'contra', 'aliento'] as const) assert.equal(learn(t), null, t);
  assert.ok(learn('baluarte'), 'solo una especialización por rama');
  assert.equal(learn('guardia'), null, 'los dos caminos se combinan');
  p.inv = 0;
  assert.ok(hurtPlayer(w, p, 999, 0));
  assert.equal(p.hp, 1, 'último aliento');
  p.inv = 0;
  hurtPlayer(w, p, 999, 0);
  assert.equal(p.act, 'down', 'solo una vez');
  p.act = 'idle';
  p.oficio = 60;
  assert.equal(learn('manos'), null);
  assert.equal(act(w, p, ['olvidar', 'xp']), null);
  assert.deepEqual(p.tal, ['manos'], 'cada árbol se reparte aparte');
  assert.deepEqual(cleanTalents({ xp: 60, oficio: 0 }, ['egida', 'brazo', 'piel', 'manos', 'x']), ['brazo'], 'lo guardado se comprueba');
});

test('el garum hace correr más', () => {
  const far = (food: any[]) => { const w = arena(), p = w.players[0]; p.food = food; run(w, 1, { x: 1 }); return p.x; };
  assert.ok(far([{ k: 'garum', t: 100 }]) > far([]) * 1.05);
});

test('comparar piezas dice lo que se gana y lo que se pierde', () => {
  const p = arena().players[0], now = statsFor(p), dressed = statsFor({ ...p, eq: { ...p.eq, pecho: make('pecho_hierro') } });
  assert.deepEqual(compare(now, now), []);
  assert.ok(compare(now, dressed).some(([t, good]) => good && /protección/.test(t)));
  assert.ok(compare(dressed, now).every(([t, good]) => !good && t.startsWith('−')));
});

test('los talentos no dan para todo y cada uno se puede alcanzar', () => {
  for (const goal of TALENT_LIST) {
    const p = { xp: 1e9, oficio: 1e9, tal: [] as Talent[] }, need = (t: Talent) => { if (before(t).length && !before(t).some((o) => p.tal.includes(o))) need(before(t)[0]); assert.equal(whyNot(p, t), null, t); p.tal.push(t); };
    need(goal);
  }
  assert.ok(TALENT_LIST.length / 2 > 2 * (TOP_LEVEL - 1));
});

test('la supervivencia sube recolectando y sus talentos cuentan', () => {
  const w = arena(), p = w.players[0];
  w.land.nodes = [{ k: 'cipres', x: 0, z: 1.2 }, { k: 'cipres', x: 3, z: 2 }, { k: 'cipres', x: 30, z: 2 }] as any;
  w.land.gone.clear();
  w.land.nodesNear = (x, z, r) => w.land.nodes.flatMap((n, i) => (dist(n, { x, z }) < r + 1 && !w.land.gone.has(i) ? [i] : []));
  p.tools = [1, 1];
  p.tal = ['manos', 'lenador', 'raices', 'siega'];
  run(w, 4, { b: GATHER });
  assert.deepEqual([...w.land.gone.keys()].sort(), [0, 1], 'cae otro igual que esté cerca, y no el lejano');
  assert.equal(p.oficio, 12);
  assert.equal(p.xp, 0);
  p.tal = ['herrero'];
  assert.deepEqual(priceFor(p, { hierro: 10, cuero: 1 }), { hierro: 8, cuero: 1 });
  for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 9, 13, 21]) assert.ok(times({ hierro: n }, 0.75).hierro! <= times({ hierro: n }, 0.8).hierro!, 'hacer y deshacer nunca da ganancia');
});

test('pescar: caña, orilla, esperar a que pique y tirar a tiempo', () => {
  const w = newWorld(3), p = addPlayer(w, 0, 'A'), fish = () => act(w, p, ['pescar']);
  p.tools = [1, 1, 1];
  assert.ok(fish(), 'lejos del agua no');
  p.x = 60 + w.land.shore(60, 0) - 2; p.z = 0;
  p.x += w.land.shore(p.x, 0) - 2;
  p.tools[2] = 0;
  assert.match(fish()!, /caña/);
  p.tools[2] = 1;
  assert.equal(fish(), null);
  assert.equal(p.act, 'pesca');
  assert.equal(fish(), null);
  assert.equal(p.bag.pescado, undefined, 'tirar antes de que pique no saca nada');
  fish();
  while (!biting(p)) run(w, STEP);
  fish();
  assert.equal(p.bag.pescado, 1);
  assert.equal(p.oficio, 10);
  assert.equal(p.xp, 0);
  fish();
  const first = p.bite;
  while (p.bite === first) run(w, STEP);
  assert.equal(p.act, 'pesca', 'si se escapa, el sedal sigue en el agua');
  run(w, 0.1, { x: -1 });
  assert.equal(p.act, 'idle', 'moverse recoge la caña');
});

test('esquivar carga el contragolpe', () => {
  const w = arena(), p = w.players[0], e = spawnEnemy(w, 'minotauro', { x: 0, z: 2.4 });
  p.tal = ['piel', 'reflejos', 'contra'];
  Object.assign(e, { a: Math.PI, act: 'wind', mad: true, t: KINDS.minotauro.wind - 0.05 });
  run(w, 0.2, { x: 1, b: DODGE });
  assert.ok(p.counter > w.time);
});

test('equipar, guardar, mejorar y deshacer piezas', () => {
  const w = arena(), p = w.players[0];
  arms(w, 'espada');
  p.bag = { ...rich };
  assert.equal(act(w, p, ['poner', 'taller', 'm|1|0', 0]), null);
  for (const k of Object.keys(GEAR)) if (k !== 'espada' && !GEAR[k].rare) assert.equal(act(w, p, ['hacer', 'm|1|0', k]), null, k);
  assert.ok(SLOTS.every((s) => p.eq[s]), 'lo que se hace se pone si la ranura está vacía');
  const { armor } = statsFor(p);
  assert.ok(armor > 0 && armor < 0.7);
  assert.equal(p.pack.length, Object.keys(GEAR).filter((k) => !GEAR[k].rare).length - SLOTS.length);
  // Cambiar: lo viejo vuelve a lo suelto.
  const i = p.pack.findIndex((g) => g.k === 'casco_hierro'), old = p.eq.casco!.k;
  assert.equal(act(w, p, ['equipar', i, 'botas']), 'Ahí no va');
  assert.equal(act(w, p, ['equipar', i, 'casco']), null);
  assert.deepEqual([p.eq.casco!.k, p.pack[i].k], ['casco_hierro', old]);
  // Las dos manos: nunca se queda sin arma, y la de la mano sigue a lo que hay en su ranura.
  assert.equal(act(w, p, ['guardar', 'arma1']), null);
  assert.equal(p.w, GEAR[p.eq.arma2!.k].w);
  assert.equal(act(w, p, ['guardar', 'arma2']), 'Necesitas llevar al menos un arma');
  // Mejorar da más; deshacer devuelve la mitad y las gemas.
  const st = maxSt(p);
  p.eq = { ...p.eq, collar: make('sol') };
  assert.equal(act(w, p, ['mejorar', 'm|1|0', 'collar']), null);
  assert.ok(p.eq.collar!.n === 2 && maxSt(p) > st);
  p.pack = [{ k: 'dobles', n: 1, g: ['rayo'] }];
  const { hierro } = p.bag;
  assert.equal(act(w, p, ['deshacer', 0]), null);
  assert.deepEqual([p.pack.length, p.gems.rayo, p.bag.hierro! > hierro!], [0, 1, true]);
  for (const bad of [['equipar', 5, 'casco'], ['equipar', 0, 'x'], ['guardar', 'x'], ['deshacer', -1], ['mejorar', 'm|1|0', 'x'], ['mejorar', 'nada', 'casco']] as any[]) assert.ok(act(w, p, bad), String(bad));
});

test('una partida de antes del equipamiento conserva sus armas y su coraza', () => {
  const host = new HostSession({ id: 'mundo-1', name: 'b', seed: 3 }, 'Ana'), save = JSON.parse(JSON.stringify(host.save())), old = save.players[HOST_KEY];
  for (const k of ['eq', 'pack', 'hand']) delete old[k];
  Object.assign(old, { up: [2, 1, 3], armor: 2, set: [['fuego'], [], []], w: 2 });
  const p = new HostSession(readSave(save)!, 'Ana').world.players[0];
  assert.deepEqual([p.eq.arma1, p.eq.arma2, p.pack, p.eq.pecho], [{ k: 'espada', n: 2, g: ['fuego'] }, { k: 'lanza', n: 1, g: [] }, [{ k: 'arco', n: 3, g: [] }], { k: 'pecho_hierro', n: 1 }]);
  assert.equal(naked().arma1!.k, 'espada');
});

// --- Gemas ---
test('las gemas se engarzan según el nivel del arma, sin repetir, y se recuperan al quitarlas', () => {
  const w = arena(), p = w.players[0];
  p.gems = { fuego: 2, hielo: 1 };
  p.eq = { ...p.eq, arma1: make('espada', 2) };
  const set = () => p.eq.arma1!.g;
  assert.equal(act(w, p, ['gema', 0, 0, 'fuego']), null);
  assert.equal(act(w, p, ['gema', 0, 1, 'fuego']), 'Esa arma ya lleva una igual');
  assert.equal(act(w, p, ['gema', 0, 2, 'hielo']), 'Mejora el arma para abrir ese hueco');
  assert.equal(act(w, p, ['gema', 0, 1, 'rayo']), 'No tienes esa gema');
  assert.equal(act(w, p, ['gema', 0, 0, 'hielo']), null); // cambia una por otra
  assert.deepEqual([p.gems, set()], [{ fuego: 2 }, ['hielo', null]]);
  assert.equal(act(w, p, ['gema', 0, 0, '']), null);
  assert.deepEqual([p.gems, set()], [{ fuego: 2, hielo: 1 }, [null, null]]);
  for (const bad of [['gema', 9, 0, 'fuego'], ['gema', 0, -1, 'fuego'], ['gema', 0, 0.5, 'fuego'], ['gema', 0, 0, 'oro']] as any[]) assert.ok(act(w, p, bad));
});

test('cada gema hace lo suyo', () => {
  /** Vida que pierden el golpeado y su vecino con un combo entero, y el mundo después. */
  const fight = (set: string[]) => {
    const w = arena(), p = w.players[0];
    Object.assign(p, { hp: 50, eq: { ...p.eq, arma1: { k: 'espada', n: 1, g: set } } });
    const near = spawnEnemy(w, 'legionario', { x: 0, z: 1.7 }), other = spawnEnemy(w, 'legionario', { x: 0, z: 4.8 });
    for (const e of [near, other]) Object.assign(e, { act: 'rest', t: -30, a: 0, hp: 400 }); // de espaldas y quietos
    for (let i = 0; i < 3; i++) { run(w, STEP, { b: ATTACK }); run(w, 0.5); }
    run(w, 3);
    return { near: 400 - near.hp, other: 400 - other.hp, near2: near, p, w };
  };
  const plain = fight([]);
  assert.equal(plain.near, 75);
  assert.equal(plain.other, 0);
  assert.ok(fight(['fuego']).near > 80);
  assert.ok(fight(['rayo']).other > 5);
  assert.ok(fight(['onda']).other > 5);
  assert.ok(fight(['sangre']).p.hp > plain.p.hp + 3);
  // El hielo retrasa el ataque.
  const slow = (cold: number) => { const w = arena(), e = spawnEnemy(w, 'legionario', { x: 0, z: 9 }); Object.assign(e, { mad: true, cold }); run(w, 1.5); return e.z; };
  assert.ok(slow(9) > slow(0) + 1);
  // Un enemigo puede morir ardiendo.
  const w = arena(), e = spawnEnemy(w, 'lobo', { x: 9, z: 9 });
  Object.assign(e, { hp: 3, burn: 20, sear: 4, by: 0 });
  run(w, 1);
  assert.equal(w.players[0].kills, 1);
  assert.equal(w.enemies.length, 0);
});

// --- Noches ---
/** Una base de estacas con un cofre dentro, y el reloj al anochecer de un día con asedio. */
function besieged() {
  const w = arena(), p = w.players[0];
  p.bag = { ...rich };
  for (const k of ['h|0|2', 'h|1|2', 'h|-1|2', 'h|-2|2', 'v|2|0', 'v|2|1', 'v|-2|1']) assert.equal(act(w, p, ['poner', 'estacas', k, 0]), null);
  assert.equal(act(w, p, ['poner', 'cofre', 'm|0|1', 0]), null);
  act(w, p, ['meter', 'm|0|1', 'hierro']);
  let day = 2;
  while (!raidOn(w.seed, day)) day++;
  w.time = (day - 1) * DAY + DUSK;
  return { w, p, day };
}

test('las noches de asedio dependen de la semilla: la primera nunca, y dos libres seguidas como mucho', () => {
  let total = 0;
  for (let seed = 1; seed < 40; seed++) {
    assert.equal(raidOn(seed, 1), false);
    let calm = 0;
    for (let d = 2; d < 30; d++) { if (raidOn(seed, d)) { calm = 0; total++; } else assert.ok(++calm < 3); }
  }
  assert.ok(total > 450 && total < 850, String(total));
  assert.equal(dark(0), 0);
  assert.equal(dark(NIGHT + 40), 1);
  for (let t = 1; t < DAY * 2; t++) assert.ok(Math.abs(dark(t) - dark(t - 1)) < 0.05, `salto en ${t}`);
});

test('el asedio avisa, llega, rompe la base y suelta lo del cofre; al amanecer se acaba', () => {
  const { w, p } = besieged();
  run(w, 1);
  assert.ok(w.raid && w.events.some((e) => e.k === 'warn'));
  assert.equal(w.enemies.length, 0, 'aún es de día');
  Object.assign(p, { x: 60, z: 60 }); // nadie defiende
  w.raid!.size = -1; // que no se retiren antes
  for (let i = 0; i < 60 && w.raid; i++) run(w, 3);
  assert.equal(w.raid, null);
  assert.ok(w.time % DAY >= DAWN || w.time % DAY < DUSK);
  assert.equal(w.enemies.filter((e) => e.raid).length, 0);
  assert.equal(w.land.builds.size, 0, 'no han roto nada');
  assert.ok(w.drops.some((d) => d.k === 'saco' && d.bag?.hierro === 50), 'el cofre ha perdido lo que guardaba');
});

test('sin nadie que defienda se retiran con media base rota', () => {
  const { w, p } = besieged(), all = w.land.builds.size;
  Object.assign(p, { x: 60, z: 60 });
  run(w, 1);
  while (w.raid) run(w, 0.5);
  assert.ok(w.time % DAY < DAWN && w.events.some((e) => e.k === 'dawn' && e.n === 1));
  assert.ok(w.land.builds.size > 0 && w.land.builds.size <= all / 2);
  assert.equal(w.enemies.filter((e) => e.raid && e.hp > 0).length, 0);
});

test('resistir las tres oleadas da premio, y una base pequeña no se ataca', () => {
  const { w } = besieged();
  run(w, 1);
  w.time += NIGHT - DUSK;
  const waves = new Set<number>();
  for (let i = 0; i < 400 && w.raid; i++) { waves.add(w.raid.wave); run(w, 0.5); for (const e of w.enemies) e.hp = 0; }
  assert.deepEqual([...waves].filter(Boolean), [1, 2, 3]);
  assert.ok(w.drops.some((d) => d.k === 'hierro'));
  assert.ok(waveOf(9, 3, 4).length > waveOf(2, 1, 1).length);
  const b = besieged();
  for (const k of [...b.w.land.builds.keys()].slice(0, 4)) act(b.w, b.p, ['quitar', k]);
  run(b.w, 1);
  assert.equal(b.w.raid, null);
});

test('sin muros que lo sujeten, el tejado cae y devuelve su material', () => {
  const w = arena(), p = w.players[0];
  p.bag = { ...rich };
  for (const a of [['muro', 'h|0|1'], ['tejado', 't|0|1'], ['tejado', 't|1|1']] as const) assert.equal(act(w, p, ['poner', a[0], a[1], 0]), null);
  assert.equal(act(w, p, ['quitar', 'h|0|1']), null);
  assert.equal(w.land.builds.size, 0);
  assert.deepEqual(p.bag, rich);
});

test('una pieza dañada se repara con su material, y dormir salta la noche solo si no hay asedio', () => {
  const { w, p } = besieged();
  w.land.apply(['h', 'h|0|2', 30]);
  Object.assign(p, { x: 1, z: 3 });
  const worn = damaged(w.land, p)!, before = p.bag.madera!;
  assert.deepEqual(worn, { key: 'h|0|2', cost: { madera: 2 } });
  assert.equal(act(w, p, ['reparar', 'h|0|2']), null);
  assert.equal(p.bag.madera, before - 2);
  assert.equal(damaged(w.land, p), null);
  assert.equal(act(w, p, ['poner', 'cama', 'm|1|1', 0]), null);
  run(w, 1);
  const during = w.time;
  act(w, p, ['usar', 'm|1|1']);
  assert.equal(w.time, during, 'con asedio no se duerme');
  w.raid = null;
  assert.ok(canSleep(w.time));
  act(w, p, ['usar', 'm|1|1']);
  assert.equal(w.time % DAY, 0);
});

test('un enemigo tranquilo no ataca hasta que te ve, y te pierde si huyes', () => {
  const w = arena(), p = w.players[0], e = spawnEnemy(w, 'lobo', { x: 0, z: 16 });
  run(w, 1);
  assert.equal(e.mad, false);
  p.z = 8;
  run(w, 0.2);
  assert.equal(e.mad, true);
  Object.assign(p, { x: 0, z: -14 });
  e.act = 'move';
  run(w, 0.1);
  assert.equal(e.mad, false);
});

// --- Guardado ---

test('una partida guardada se reanuda igual, y un archivo malo no entra', () => {
  const host = new HostSession({ id: 'mundo-1', name: 'M', seed: 5 }, 'Ana'), w = host.world, p = w.players[0];
  p.bag = { ...rich };
  assert.equal(host.act(['poner', 'cofre', 'm|1|0', 2]), null);
  assert.equal(host.act(['meter', 'm|1|0', 'hierro']), null);
  w.land.apply(['t', 3]);
  w.drops.push({ id: 900, x: 4, z: 5, k: 'saco', n: 1, t: 0, v: 0, name: 'Beto', bag: { madera: 7 } });
  const save = readSave(JSON.parse(JSON.stringify(host.save())))!;
  const again = new HostSession(save, 'Ana');
  assert.deepEqual(again.world.players[0].bag, p.bag);
  assert.deepEqual(again.world.land.builds.get('m|1|0'), { piece: 'cofre', rot: 2, bag: { hierro: 50 } });
  assert.ok(again.world.land.gone.has(3));
  assert.deepEqual(again.world.drops[0].bag, { madera: 7 });
  for (const bad of [null, 5, {}, { game: 'ocaso', v: 2 }, { ...save, seed: 'x' }, { ...save, id: '<b>' }]) assert.equal(readSave(bad), null);
  const odd = readSave({ ...save, land: { b: [['x|1|1', 'muro', 0], ['m|0|0', 'nada', 0], ['h|0|0', 'muro', 0]], g: [[1e9, 1]] }, players: { anfitrion: { bag: { oro: 5, madera: -3 }, up: [9, 9], gems: { fuego: 2, oro: 5 }, set: [['hielo', 'hielo', 'x', 'rayo'], 5] } } })!;
  const mended = new HostSession(odd, 'x').world;
  assert.equal(mended.land.builds.size, 1);
  assert.deepEqual([mended.players[0].bag, mended.players[0].eq.arma2], [{}, { k: 'lanza', n: 3, g: [] }]);
  assert.deepEqual([mended.players[0].gems, mended.players[0].eq.arma1], [{ fuego: 2 }, { k: 'espada', n: 3, g: ['hielo', null, null] }]);
  assert.ok(packSave({ id: 'a', name: 'b' }, mended, {}).land.b.length === 1);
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
  const host = new HostSession({ id: 'mundo-1', name: 'M', seed: 5 }, 'Ana'), guest = new GuestSession(b, '  Beto   el  Largo de más ', 'clave-de-beto');
  host.accept(a);
  host.world.wild = 1e9;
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
  const host = new HostSession({ id: 'mundo-1', name: 'M', seed: 1 }, 'A');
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
  assert.deepEqual(readCmd([1, 50, -50, 1, 255, 2, 9]), { n: 1, x: 1, z: -1, a: 1, b: 63, w: 2, l: 1 });
});

test('el invitado construye, ve lo de los demás y al volver conserva lo suyo', () => {
  let i = 0;
  const { host, guest, go } = pair(() => 3 + ((i++ * 5) % 7));
  go(60);
  const beto = () => host.world.players[1];
  beto().bag = { ...rich };
  go(20);
  const at = spot(keyAt('suelo', beto().x, beto().z));
  assert.equal(guest.act(['poner', 'suelo', `s|${at.i}|${at.j}`, 0]), null);
  assert.equal(guest.act(['poner', 'suelo', 's|40|0', 0]), 'Demasiado lejos');
  host.world.players[0].bag = { ...rich };
  for (let k = 0; k < 6; k++) host.act(['poner', 'antorcha', `m|${k - 3}|-3`, 0]);
  go(40);
  assert.deepEqual([...guest.land.builds.keys()].sort(), [...host.land.builds.keys()].sort());
  assert.ok(guest.land.builds.size >= 5);
  const wood = beto().bag.madera;
  guest.close();
  host.guests[0].link.onClose();
  // Entra otra vez con la misma clave, con la isla ya cambiada.
  const { a, b, tick } = wire(() => 2), back = new GuestSession(b, 'Beto', 'clave-de-beto');
  host.accept(a);
  for (let k = 0; k < 30; k++) { host.step(still); back.step(still); tick(); }
  assert.equal(host.world.players[1].bag.madera, wood);
  assert.deepEqual([...back.land.builds.keys()].sort(), [...host.land.builds.keys()].sort());
});

test('el invitado pesca con retraso en la red', () => {
  const { host, guest, go } = pair(() => 5);
  go(60);
  const beto = host.world.players[1];
  beto.tools = [0, 0, 1];
  beto.x = 60 + host.land.shore(60, 0) - 2; beto.z = 0;
  beto.x += host.land.shore(beto.x, 0) - 2;
  go(30);
  assert.equal(guest.act(['pescar']), null);
  go(30);
  assert.equal(guest.view(1).me!.act, 'pesca');
  for (let k = 0; k < 900 && !biting(guest.view(1).me!); k++) go(1);
  go(20); // lo que se tarda en reaccionar
  guest.act(['pescar']);
  go(30);
  assert.equal(beto.bag.pescado, 1);
  assert.equal(guest.view(1).me!.act, 'idle');
});

test('quien vuelve antes de notarse el corte recupera lo suyo, y nadie entra como el anfitrión', () => {
  const host = new HostSession({ id: 'mundo-1', name: 'M', seed: 5 }, 'Ana');
  const join = (key: string) => {
    const link: Link = { send() {}, close() {}, onMessage() {}, onClose() {} };
    host.accept(link);
    link.onMessage({ t: 'hola', v: VERSION, name: 'Beto', key });
    return host.world.players.at(-1)!;
  };
  join('clave-de-beto').bag = { hierro: 50 };
  assert.deepEqual(join('clave-de-beto').bag, { hierro: 50 });
  assert.equal(host.world.players.length, 2);

  host.world.players[0].bag = { madera: 9 };
  host.save();
  assert.deepEqual(join(HOST_KEY).bag, {});
  assert.deepEqual(host.save().players[HOST_KEY].bag, { madera: 9 });
});

test('las acciones que manda la red se comprueban', () => {
  const w = arena(), p = w.players[0];
  p.bag = { ...rich };
  for (const bad of [null, 5, [], ['poner'], ['poner', 'muro', 'h|999|0', 0], ['poner', 'constructor', 'm|0|0', 0], ['meter', 'm|0|0', '__proto__'], ['usar', 'arca|99'], ['usar', 7], ['hacer', 'x', 'y'], ['comer', 'toString']])
    assert.equal(typeof act(w, p, bad as any), 'string', JSON.stringify(bad));
  assert.deepEqual(p.bag, rich);
});

test('cuevas: de la entrada al jefe se llega andando, sin salirse de la roca', () => {
  for (const seed of [1, 7, 42]) for (const n of [0, 4]) {
    const land = new Land(seed);
    CAVES.forEach((_, i) => {
      land.apply(['q', i, n, 0]);
      const den = land.dens[i];
      assert.equal(den.level, levelIn(i, n));
      const go = { x: den.rooms[0].x, z: den.rooms[0].z };
      for (const o of den.rooms) {
        for (let t = 0; t < 900 && dist(go, o) > 1.5; t++) {
          const a = Math.atan2(o.x - go.x, o.z - go.z) + Math.sin(t / 40) * 0.5;
          go.x += Math.sin(a) * 0.09; go.z += Math.cos(a) * 0.09;
          land.collide(go, 0.45, true);
        }
        assert.ok(dist(go, o) <= 1.5, `semilla ${seed}, cueva ${i}, nivel ${den.level}: no se llega a una sala`);
      }
      for (let t = 0; t < 400; t++) { go.x += 0.15; go.z += 0.05; land.collide(go, 0.45, true); assert.ok(land.shore(go.x, go.z) > 0.2, 'atraviesa la pared'); }
    });
  }
});

test('cuevas: las bocas quedan en tierra, separadas y con sitio delante', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const land = new Land(seed);
    assert.equal(land.mouths.length, 3, `semilla ${seed}`);
    land.mouths.forEach((m, i) => {
      assert.ok(land.shore(m.x, m.z) > 3);
      const out = land.surface(land.dens[i].rooms[0]);
      assert.ok(dist(out, m) < 5 && caveAt(out) === -1, `semilla ${seed}, boca ${i}`);
      const was = { ...out };
      land.collide(out, 0.45, true);
      assert.ok(dist(was, out) < 0.6, `semilla ${seed}, boca ${i}: se sale dentro de algo`);
    });
  }
});

test('cuevas: entrar, vencer al jefe, llevarse el botín y que vuelva más difícil', () => {
  const w = newWorld(42), p = addPlayer(w, 0, 'a'), { land } = w, m = land.mouths[1];
  w.wild = 1e9;
  assert.equal(typeof act(w, p, ['usar', 'cueva|1']), 'string', 'desde lejos no');
  Object.assign(p, { x: m.x + 2, z: m.z + 2 });
  assert.equal(act(w, p, ['usar', 'cueva|1']), null);
  assert.equal(caveAt(p), 1);
  const den = land.dens[1], last = den.rooms.at(-1)!;
  assert.equal(act(w, p, ['pescar']) === null, false, 'dentro no se pesca');
  const visit = (o: { x: number; z: number }) => { Object.assign(p, { x: o.x, z: o.z, inv: 9, hp: 100 }); run(w, 0.6); };
  visit(den.rooms[1]);
  assert.ok(w.enemies.length >= 3 && w.enemies.every((e) => caveAt(e) === 1));
  assert.equal(typeof act(w, p, ['usar', 'salida']), 'string', 'sin vencer al jefe solo se sale por la entrada');
  visit(last);
  const boss = w.enemies.find((e) => e.k === 'centurion')!;
  assert.ok(boss.top > KINDS.centurion.hp, 'el nivel da más vida');
  assert.equal(typeof act(w, p, ['usar', 'salida']), 'string');
  Object.assign(p, den.rooms[0]);
  hurtEnemy(w, boss, { dmg: 1e6, push: 0 }, 0, p);
  run(w, 0.1);
  assert.ok(w.drops.some((d) => d.gear?.k === 'sello'), 'suelta su reliquia');
  assert.ok(land.caves[1].at > w.time);
  // Guardar dentro deja al jugador fuera y recuerda que está vencida.
  const back = readSave(JSON.parse(JSON.stringify(packSave({ id: 'mundo-x', name: 'x' }, w, {}))));
  assert.deepEqual(back?.land.q?.[1], [0, Math.round(land.caves[1].at)]);
  Object.assign(p, { x: last.x, z: last.z });
  assert.equal(act(w, p, ['usar', 'salida']), null);
  assert.equal(caveAt(p), -1);
  Object.assign(p, { x: m.x + 2, z: m.z + 2 });
  assert.equal(typeof act(w, p, ['usar', 'cueva|1']), 'string', 'vacía hasta que vuelva a llenarse');
  w.time = land.caves[1].at + 1;
  p.inv = 9;
  run(w, 1);
  assert.deepEqual(land.caves[1], { n: 1, at: 0 });
  assert.equal(land.dens[1].level, levelIn(1, 1));
  assert.ok(w.drops.every((d) => caveAt(d) === -1), 'lo caído dentro sale a la boca');
  assert.equal(act(w, p, ['usar', 'cueva|1']), null);
});

test('el stick mueve el foco en un solo sentido, sin saltos en la diagonal', async () => {
  const { stickWay } = await import('../src/focus.ts');
  assert.equal(stickWay(0.3, 0.2), undefined);
  assert.equal(stickWay(0.1, 0.9), 'down');
  assert.equal(stickWay(0.7, 0.72, 'right'), 'right'); // en la diagonal sigue como iba
  assert.equal(stickWay(0.3, -0.9, 'right'), 'up');
  assert.equal(stickWay(-0.45, 0, 'left'), 'left'); // al aflojar no se suelta y vuelve a pulsar
  assert.equal(stickWay(-0.2, 0, 'left'), undefined);
});
