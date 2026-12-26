import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BLOWS, WORK, curve, cutHold } from '../src/golpes.ts';

const cuts = [...BLOWS.flatMap((w) => [...w.combo, w.special]).flatMap((b) => [b.R, b.L]), ...WORK.map((w) => w.R)].flatMap((o) => (o && 'turn' in o ? [o] : []));

test('al dar, cada arma apunta hacia el objetivo', () => {
  assert.ok(cuts.length > 12);
  for (const c of cuts) {
    const d = cutHold(c, 1).dir!;
    assert.ok(d[0] > 0.7 && Math.abs(d[2]) < 0.2, `apunta a ${d}`);
  }
});
test('la hoja se mueve hacia donde mira su filo', () => {
  for (const c of cuts) {
    const [a, b] = [0.97, 1].map((u) => cutHold(c, u)), move = b.dir!.map((v, i) => v - a.dir![i]);
    if (Math.hypot(...move) < 0.01) continue; // una estocada no gira
    assert.ok(move.reduce((s, v, i) => s + v * b.up![i], 0) > 0);
  }
});
test('la curva pasa por sus puntos y no se sale de ellos', () => {
  const k = [[0, -100], [0.5, -130], [1, 0], [1.2, 90], [2, 60]];
  for (const [u, v] of k) assert.ok(Math.abs(curve(k, u) - v) < 1e-9);
  for (let u = -0.5; u < 2.5; u += 0.01) { const v = curve(k, u); assert.ok(v >= -130 && v <= 90); }
});
