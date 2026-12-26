// Coste real por fotograma, sin límite de hercios, en el campo y en una finca llena de fuegos.
// Uso (tras `pnpm build`): node herramientas/rendimiento.mjs [etiqueta] [baja|media|alta] [perfil]
// Con etiqueta guarda capturas en artifacts/rend-<etiqueta>-<sitio>.png; `perfil` reparte el tiempo de JavaScript por función.
import { chromium } from '@playwright/test';
import { preview } from 'vite';
const [tag = '', quality = 'media', profile] = process.argv.slice(2);
const s = await preview({ logLevel: 'error', preview: { host: '127.0.0.1', port: 4231 } });
const b = await chromium.launch({ channel: 'chrome', args: ['--disable-gpu-vsync', '--disable-frame-rate-limit'] });
const c = await b.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 2 }), p = await c.newPage();
await c.addInitScript((q) => { navigator.getGamepads = () => []; localStorage.setItem('ocaso-calidad', q); }, quality);
p.on('pageerror', (e) => console.log('ERR', e.message)); p.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(m.text().slice(0, 600)));
const hook = (n, ...a) => p.evaluate(([n, a]) => { window.__THREE_GAME_TEST_HOOKS__[n](...a); }, [n, a]);
await p.goto(s.resolvedUrls.local[0] + '?test'); await p.locator('#play:enabled').waitFor();
await hook('seed', 42);
const cdp = await c.newCDPSession(p);
const measure = () => p.evaluate(async () => {
  const gl = window.__THREE_GAME_TEST_HOOKS__.stage().renderer.getContext(), t = []; let last = performance.now();
  for (let i = 0; i < 260; i++) { await new Promise(requestAnimationFrame); const n = performance.now(); if (i > 40) t.push(n - last); last = n; }
  gl.finish();
  const r = window.__THREE_GAME_DIAGNOSTICS__.renderer, mean = t.reduce((a, b) => a + b) / t.length;
  t.sort((a, b) => a - b);
  return { ms: +mean.toFixed(2), p99: +t[Math.floor(t.length * 0.99)].toFixed(1), llamadas: r.calls, triángulos: r.triangles };
});
// La misma parcela, con y sin finca; de día y de noche; fuera y bajo techo.
const SITES = [['campo-dia', 'active-play', 13, 21, 100], ['finca-dia', 'finca', 13, 21, 100], ['finca-noche', 'finca', 13, 21, 500], ['dentro-noche', 'finca', 13, 12, 500], ['campo-noche', 'active-play', 13, 21, 500]];
for (const [name, state, x, z, hour] of SITES) {
  await hook('setState', state); await hook('calm'); await hook('hour', hour); await hook('place', x, z);
  await p.waitForTimeout(3500);
  if (profile) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.start'); }
  const r = await measure();
  if (profile) {
    const { profile: q } = await cdp.send('Profiler.stop'), by = new Map(q.nodes.map((n) => [n.id, n.callFrame])), sum = new Map();
    q.samples.forEach((id, i) => { const f = by.get(id), k = `${f.functionName || '?'}:${f.lineNumber}:${f.columnNumber}`; sum.set(k, (sum.get(k) ?? 0) + q.timeDeltas[i]); });
    const all = q.endTime - q.startTime;
    console.log(name, [...sum].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => `${k} ${((v / all) * 100).toFixed(1)}%`).join('  '));
  }
  console.log(name.padEnd(14), JSON.stringify(r));
  if (tag) await p.screenshot({ path: `artifacts/rend-${tag}-${name}.png`, scale: 'css' });
}
await b.close(); await s.close(); process.exit(0);
