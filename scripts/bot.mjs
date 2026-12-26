// Juega solo un rato: mantiene unas teclas y pulsa otras al azar. Encuentra atascos, cámara tapada y tirones
// que una captura suelta no enseña. Usa el build y deja una hoja de capturas en artifacts/bot.png.
// Uso: pnpm bot <juego> [segundos] [teclas mantenidas] [teclas al azar]
//      pnpm bot arrecife 60 KeyW KeyA,KeyD,ArrowUp,ArrowDown
import { existsSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';

const [name, seconds = '60', hold = '', random = 'KeyW,KeyA,KeyS,KeyD'] = process.argv.slice(2);
const dir = new URL(name === 'template' ? '../template/' : `../games/${name}/`, import.meta.url);
if (!name || !existsSync(new URL('package.json', dir)) || !(Number(seconds) > 0)) {
  console.error('Uso: pnpm bot <juego> [segundos] [teclas mantenidas] [teclas al azar]');
  process.exit(1);
}
const require = createRequire(new URL('package.json', dir));
const cwd = dir.pathname;
const build = spawnSync('pnpm', ['build'], { cwd, encoding: 'utf8' });
if (build.status !== 0) {
  console.error(build.stdout, build.stderr);
  process.exit(1);
}

const { preview } = await import(require.resolve('vite').replace(/index\.cjs$/, 'dist/node/index.js'));
const { chromium } = require('@playwright/test');
const server = await preview({ root: cwd, logLevel: 'error', preview: { host: '127.0.0.1', port: 4199 } });
const browser = await chromium.launch({ channel: 'chrome' }); // la GPU real
let failed = false;
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  await page.addInitScript(() => { navigator.getGamepads = () => []; }); // un mando conectado al equipo jugaría también
  const problems = new Map(); // cada mensaje una vez, con su cuenta
  const note = (text) => problems.set(text, (problems.get(text) ?? 0) + 1);
  page.on('pageerror', (e) => note(e.message));
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) note(m.text().slice(0, 300)); });
  await page.goto(server.resolvedUrls.local[0] + '?test');
  const play = page.locator('#play');
  await play.click({ timeout: 60_000 });
  await page.evaluate(() => {
    window.frameTimes = [];
    let last = performance.now();
    requestAnimationFrame(function tick(now) {
      window.frameTimes.push(now - last);
      last = now;
      requestAnimationFrame(tick);
    });
  });

  const held = hold.split(',').filter(Boolean), keys = random.split(',').filter(Boolean);
  const SHOTS = 9, shots = [], times = [];
  const start = Date.now(), total = Number(seconds) * 1000;
  let restarts = 0;
  while (Date.now() - start < total) {
    if (await play.isVisible()) { await play.click(); restarts++; }
    for (const key of held) await page.keyboard.down(key);
    const key = keys[Math.floor(Math.random() * keys.length)];
    if (key) await page.keyboard.down(key);
    await page.waitForTimeout(300 + Math.random() * 600);
    if (key) await page.keyboard.up(key);
    if (Date.now() - start >= ((shots.length + 1) * total) / (SHOTS + 1) && shots.length < SHOTS) {
      times.push(...await page.evaluate(() => window.frameTimes.splice(0)));
      shots.push((await page.screenshot({ type: 'jpeg', quality: 80 })).toString('base64'));
      await page.evaluate(() => { window.frameTimes.length = 0; }); // el tirón de la captura no es del juego
    }
  }
  const info = await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__?.renderer);

  mkdirSync(new URL('artifacts/', dir), { recursive: true });
  const sheet = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await sheet.setContent(`<style>body{margin:0;display:grid;grid-template-columns:repeat(3,1fr)}img{width:100%;display:block}</style>${
    shots.map((s) => `<img src="data:image/jpeg;base64,${s}">`).join('')}`);
  await sheet.screenshot({ path: new URL('artifacts/bot.png', dir).pathname });

  times.sort((a, b) => a - b);
  const at = (q) => times[Math.floor((times.length - 1) * q)]?.toFixed(1);
  console.log(`Fotograma: mediana ${at(0.5)} ms, p99 ${at(0.99)} ms, peor ${at(1)} ms`);
  if (info) console.log(`Al terminar: ${info.calls} llamadas de dibujo, ${info.triangles} triángulos`);
  if (restarts) console.log(`Partidas reiniciadas: ${restarts}`);
  for (const [text, count] of problems) console.log(`ERROR x${count}: ${text}`);
  console.log(`Capturas, en orden: ${new URL('artifacts/bot.png', dir).pathname}`);
  failed = problems.size > 0;
} finally {
  await browser.close();
  await server.close();
}
process.exit(failed ? 1 : 0);
