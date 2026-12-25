// Genera en dist/ la web que se publica: la portada en / y cada juego en /<juego>/.
// Un juego se publica cuando tiene games/<juego>/cover.jpg (16:9); el título y la descripción salen de su index.html.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

process.chdir(new URL('..', import.meta.url).pathname);
rmSync('dist', { recursive: true, force: true });
mkdirSync('dist/covers', { recursive: true });

const cards = [];
for (const entry of readdirSync('games', { withFileTypes: true })) {
  if (!entry.isDirectory()) continue;
  const name = entry.name, dir = `games/${name}`;
  if (!existsSync(`${dir}/cover.jpg`)) {
    console.log(`${name}: sin cover.jpg, no se publica`);
    continue;
  }
  const html = readFileSync(`${dir}/index.html`, 'utf8');
  const title = html.match(/<title>(.+?)<\/title>/)?.[1];
  const description = html.match(/<meta name="description" content="(.+?)"/)?.[1];
  if (!title || !description) throw new Error(`${dir}/index.html necesita <title> y <meta name="description" content="...">`);
  execFileSync('pnpm', ['--filter', name, 'build'], { stdio: 'inherit' });
  cpSync(`${dir}/dist`, `dist/${name}`, { recursive: true });
  cpSync(`${dir}/cover.jpg`, `dist/covers/${name}.jpg`);
  // Título y descripción ya vienen escapados: salen de otro HTML.
  cards.push(`<li><a href="/${name}/"><img src="/covers/${name}.jpg" alt="" width="1280" height="720"><h2>${title}</h2><p>${description}</p></a></li>`);
}
writeFileSync('dist/index.html', readFileSync('scripts/site.html', 'utf8').replace('<!-- juegos -->', () => cards.join('\n      ')));
console.log(`Portada con ${cards.length} juego(s) en dist/`);
