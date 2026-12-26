// El héroe suelto, visto de lado, de frente, por detrás y desde arriba: node herramientas/estudio.mjs [escena,escena]
// Cada escena deja artifacts/est-<escena>.png y una tabla: grados que cadera, pecho y cabeza se desvían de donde apunta, y hacia dónde va el arma.
import { chromium } from '@playwright/test';
import { preview } from 'vite';
const only = process.argv[2]?.split(','), PORT = Number(process.env.PORT ?? 4241), quiet = process.env.MUDO;
const s = await preview({ logLevel: 'error', build: { outDir: process.env.DIST ?? 'dist' }, preview: { host: '127.0.0.1', port: PORT } });
const b = await chromium.launch({ channel: 'chrome' }), p = await b.newPage({ viewport: { width: 900, height: 600 } });
p.on('pageerror', (e) => console.log('ERR', e.message)); p.on('console', (m) => { if (m.type() === 'error') console.log(m.text().slice(0, 400)); });
const hook = (n, ...a) => p.evaluate(([n, a]) => window.__THREE_GAME_TEST_HOOKS__[n](...a), [n, a]);
await p.goto(s.resolvedUrls.local[0] + '?test'); await p.locator('#play:enabled').waitFor();
await hook('seed', 7);
const NAMES = ['espada', 'lanza', 'arco', 'dobles', 'espadon', 'baston'];
const VIEWS = [[90, 8], [0, 8], [-140, 30], [0, 89]], SIZE = Number(process.env.SIZE ?? 230);
const ROPA = Object.fromEntries((process.env.ROPA ?? 'cuero') === 'nada' ? [] : ['casco', 'hombreras', 'pecho', 'guantes', 'pantalones', 'botas'].slice(process.env.CASCO ? 0 : 1).map((x) => [x, [`${x}_${process.env.ROPA ?? 'cuero'}`]]));
const A = 0.8, go = (a, v = 1) => ({ x: Math.sin(a) * v, z: Math.cos(a) * v });
/** nombre: [arma, orden por instante, instantes, fotogramas entre ellos, preparación] */
const E = {};
NAMES.forEach((n, w) => {
  const every = [5, 6, 7, 4, 9, 7][w], step = w === 4 ? 3 : 2;
  E[`quieto-${n}`] = [w, () => ({ a: A }), 4, 40];
  E[`anda-${n}`] = [w, () => ({ ...go(A), a: A }), 8, 5];
  E[`corre-${n}`] = [w, () => ({ ...go(A), a: A, b: 32 }), 8, 3];
  E[`ataca-${n}`] = [w, () => ({ a: A, b: 1, l: 0.3 }), 32, step, 'limpio'];
  E[`carrera-${n}`] = [w, () => ({ ...go(A), a: A, b: 1 | 32, l: 1 }), 32, step, 'corre'];
  E[`cruzado-${n}`] = [w, () => ({ ...go(A + 1.57), a: A, b: 1, l: 0.3 }), 24, step, 'limpio'];
  E[`atras-${n}`] = [w, () => ({ ...go(A + 3.14), a: A, b: 1, l: 0.3 }), 16, step, 'limpio'];
  E[`especial-${n}`] = [w, (i) => ({ a: A, b: w ? (i ? 0 : 2) : 16, l: 1 }), 20, step, 'limpio'];
});
for (const [n, k] of [['talar', 'cipres'], ['picar', 'roca'], ['mano', 'rama']]) E[n] = [0, () => ({ b: 8 }), 24, 2, k];
E.rodar = [0, (i) => ({ ...go(A), a: A, b: i ? 0 : 4 }), 14, 2, 'limpio'];
E.rodardobles = [3, (i) => ({ ...go(A), a: A, b: i ? 0 : 4 }), 14, 2, 'limpio'];
E.cae = [0, () => ({}), 12, 8, 'cae'];
for (const [name, [w, cmd, n, step, prep]] of Object.entries(E)) {
  if (only && !only.some((o) => new RegExp(`^${o}$`).test(name))) continue;
  await hook('setState', 'active-play'); await hook('setPausedForScreenshot', true); await hook('calm');
  await hook('gear', { ...ROPA, arma1: [NAMES[w]] });
  if (['cipres', 'roca', 'rama'].includes(prep)) { const t = await hook('node', prep); await hook('place', t.x + 0.75, t.z + 0.75); await hook('film', 40, { b: 8 }); }
  else await hook('film', 30, prep === 'corre' ? { ...go(A), a: A, b: 32 } : prep ? { a: A } : cmd(1));
  if (prep === 'cae') await hook('fall');
  const rows = [];
  for (let i = 0; i < n; i++) {
    await hook('film', step, cmd(i));
    const r = await hook('studio', VIEWS, SIZE, Number(process.env.ANCHO ?? 3.6)), me = await p.evaluate(() => { const o = window.__THREE_GAME_DIAGNOSTICS__.player; return { act: o.act, t: o.t, combo: o.combo }; });
    rows.push({ ...r, me });
  }
  if (!quiet) { console.log(`\n${name}\n  acto      t | cadera pecho cabeza | ladeo adelante | arma dcha: dirección / canto / sitio`);
    for (const r of rows) console.log(`  ${`${r.me.act ?? ''}${r.me.combo ?? ''}`.padEnd(6)}${(r.me.t ?? 0).toFixed(2).padStart(5)} | ${[r.hips, r.chest, r.head].map((x) => String(x).padStart(5)).join(' ')}  | ${String(r.side).padStart(4)} ${String(r.front).padStart(5)}     | ${[r.right.dir, r.right.edge, r.right.at].map((v) => v.map((x) => x.toFixed(2).padStart(5)).join(' ')).join(' / ')}`); }
  const cols = n > 8 ? 2 : 1, q = await b.newPage({ viewport: { width: cols * (SIZE * VIEWS.length + 8), height: Math.ceil(n / cols) * SIZE } });
  await q.setContent(`<style>body{margin:0;display:grid;grid-auto-flow:column;grid-template-rows:repeat(${Math.ceil(n / cols)},${SIZE}px);gap:0 8px;font:bold 13px sans-serif}div{position:relative}b{position:absolute;left:4px;top:3px;color:#fff;text-shadow:0 0 3px #000}img{display:block}</style>${rows.map((r) => `<div><img src="${r.image}"><b>${r.me.act ?? ''}${r.me.combo ?? ''} ${(r.me.t ?? 0).toFixed(2)}</b></div>`).join('')}`);
  await q.screenshot({ path: `artifacts/est-${name}.png` }); await q.close();
}
await b.close(); await s.close(); process.exit(0);
