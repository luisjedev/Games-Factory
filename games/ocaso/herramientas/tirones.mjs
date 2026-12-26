// Busca saltos entre fotogramas seguidos: node herramientas/tirones.mjs   (grados que gira el arma y centímetros que se mueve la mano, en 1/60 s)
import { chromium } from '@playwright/test';
import { preview } from 'vite';
const s = await preview({ logLevel: 'error', build: { outDir: process.env.DIST ?? 'dist' }, preview: { host: '127.0.0.1', port: 4243 } });
const b = await chromium.launch({ channel: 'chrome' }), p = await b.newPage({ viewport: { width: 600, height: 400 } });
const hook = (n, ...a) => p.evaluate(([n, a]) => window.__THREE_GAME_TEST_HOOKS__[n](...a), [n, a]);
await p.goto(s.resolvedUrls.local[0] + '?test'); await p.locator('#play:enabled').waitFor(); await hook('seed', 7);
const A = 0.8, go = { x: Math.sin(A), z: Math.cos(A) };
const RUNS = { golpes: (i) => ({ a: A, b: i < 95 ? 1 : 0, l: 0.3 }), corriendo: (i) => ({ ...go, a: A, b: i > 30 && i < 100 ? 33 : 32, l: 1 }), especial: (i) => ({ a: A, b: i > 5 && i < 9 ? 2 : 0 }), cubrirse: (i) => ({ a: A, b: i > 10 && i < 60 ? 16 : 0 }), repetir: (i) => ({ a: A, b: i > 10 ? 2 : 0 }), rodar: (i) => ({ ...go, a: A, b: i > 10 && i < 13 ? 4 : 0 }) };
for (const w of process.env.ARMA ? [process.env.ARMA] : ['espada', 'lanza', 'arco', 'dobles', 'espadon', 'baston']) for (const [run, cmd] of Object.entries(RUNS)) {
  await hook('setState', 'active-play'); await hook('setPausedForScreenshot', true); await hook('calm'); await hook('gear', { arma1: [w] }); await hook('film', 30, { a: A });
  let old; const top = [];
  for (let i = 0; i < 130; i++) {
    await hook('film', 1, cmd(i));
    const r = await hook('studio', [[90, 8]], 8), me = await p.evaluate(() => { const o = window.__THREE_GAME_DIAGNOSTICS__.player; return `${o.act}${o.combo ?? ''} ${(o.t ?? 0).toFixed(2)}`; });
    const g = w === 'arco' ? r.left : r.right;
    if (old) top.push({ turn: Math.round((Math.acos(Math.min(1, g.dir.reduce((s, v, k) => s + v * old.g.dir[k], 0))) * 180) / Math.PI), hand: Math.round(Math.hypot(...g.at.map((v, k) => v - old.g.at[k])) * 100), body: Math.max(Math.abs(r.chest - old.r.chest) % 340, Math.abs(r.hips - old.r.hips) % 340), me });
    old = { g, r }; if (process.env.VER === run) console.log(me, 'mano', g.at.map((v) => v.toFixed(2)).join(' '), 'dir', g.dir.map((v) => v.toFixed(2)).join(' '), 'pecho', r.chest);
  }
  const f = (k) => top.toSorted((a, b) => b[k] - a[k]).slice(0, 2).map((o) => `${o[k]} (${o.me})`).join(', ');
  console.log(`${w} ${run}`.padEnd(20), 'arma', f('turn').padEnd(40), '| mano', f('hand').padEnd(38), '| cuerpo', f('body'));
}
await b.close(); await s.close(); process.exit(0);
