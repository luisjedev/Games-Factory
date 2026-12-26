import { expect, test, type BrowserContext, type Page } from '@playwright/test';

// Un mando de verdad conectado al equipo también le llega a Chrome y movería al jugador.
const noPad = (c: BrowserContext) => c.addInitScript(() => { navigator.getGamepads = () => []; });
test.beforeEach(({ context }) => noPad(context));

const state = (page: Page) => page.evaluate(() => (window as any).__THREE_GAME_DIAGNOSTICS__);
const hook = async (page: Page, name: string, ...args: unknown[]) => {
  await expect(page.locator('#play')).toBeEnabled({ timeout: 20_000 }); // modelos cargados
  return page.evaluate(([n, a]) => (window as any).__THREE_GAME_TEST_HOOKS__[n as string](...(a as unknown[])), [name, args] as const);
};
const frames = (page: Page) => page.evaluate(async () => {
  for (let i = 0; i < 5; i++) await new Promise(requestAnimationFrame);
});
function watch(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) errors.push(m.text()); });
  return errors;
}

test('se juega con teclado y ratón, y al caer se vuelve', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/?test');
  await hook(page, 'seed', 42);
  await frames(page);
  await page.screenshot({ path: 'artifacts/menu.png' });
  await page.getByRole('button', { name: 'Jugar', exact: true }).click();
  await hook(page, 'calm');

  // D lleva a la derecha de la pantalla: +x y -z en el mundo.
  const start = (await state(page)).player;
  await page.keyboard.down('KeyD');
  await expect.poll(async () => (await state(page)).player.x).toBeGreaterThan(start.x + 0.5);
  await page.keyboard.up('KeyD');
  expect((await state(page)).player.z).toBeLessThan(start.z - 0.3);

  // El golpe va hacia el ratón: a la derecha del personaje.
  await page.mouse.move(1200, 360);
  await page.mouse.down();
  await expect.poll(async () => (await state(page)).player.act).toBe('atk');
  await page.mouse.up();
  expect(Math.abs((await state(page)).player.a - (3 * Math.PI) / 4)).toBeLessThan(0.5);
  await hook(page, 'gear', { arma2: ['arco'] });
  await frames(page);
  await page.keyboard.press('Digit2');
  await expect.poll(async () => (await state(page)).player.w).toBe(2);
  await page.keyboard.press('Space');
  await expect.poll(async () => (await state(page)).player.act).toBe('roll');

  await hook(page, 'xp', 60);
  await page.keyboard.press('KeyT');
  await page.getByRole('button', { name: /^Brazo firme/ }).click();
  await expect.poll(async () => (await state(page)).player.tal).toEqual(['brazo']);
  // La explicación va en un cartel flotante: el panel no cambia de alto al señalar.
  const tall = () => page.locator('#panel').evaluate((e) => e.getBoundingClientRect().height), height = await tall();
  await page.getByRole('button', { name: /^Coloso/ }).hover();
  await expect(page.locator('#tip')).toContainText('espadón o lanza');
  expect(await tall()).toBe(height);
  await page.getByRole('button', { name: /^Supervivencia/ }).click();
  await expect(page.getByRole('button', { name: /^Leñador/ })).toBeVisible();
  await page.keyboard.press('Escape');

  // En solitario el menú detiene la partida.
  await hook(page, 'spawn', 'lobo', 0, 12);
  await page.keyboard.press('Escape');
  await frames(page);
  const before = (await state(page)).enemies[0].z;
  await page.waitForTimeout(300);
  expect((await state(page)).enemies[0].z).toBe(before);
  await page.getByRole('button', { name: 'Seguir' }).click();
  await expect.poll(async () => (await state(page)).enemies[0].z).not.toBe(before);

  await hook(page, 'setState', 'combat');
  await hook(page, 'setPausedForScreenshot', true);
  await frames(page);
  await page.screenshot({ path: 'artifacts/desktop.png' });
  await hook(page, 'setPausedForScreenshot', false);

  await hook(page, 'setState', 'game-over');
  await expect(page.locator('#down')).toBeVisible();
  expect((await state(page)).player.bag).toEqual({});
  expect((await state(page)).drops.filter((d: any) => d.k === 'saco')).toHaveLength(1);
  await expect(page.locator('#down')).toBeHidden({ timeout: 12_000 });
  expect((await state(page)).player.act).not.toBe('down');
  // Aparecer de golpe lejos, hacia cualquier lado, no lo deja cabeza abajo.
  for (const [x, z] of [[40, 0], [-40, 0], [0, 40], [0, -40]]) {
    await hook(page, 'place', x, z);
    await page.waitForTimeout(250);
    expect(await hook(page, 'head')).toBeGreaterThan(0.9);
  }
  expect(errors).toEqual([]);
});

test('se tala, se construye, se fabrica y al volver sigue todo ahí', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/?test');
  await hook(page, 'seed', 42);
  await page.getByLabel('Tu nombre').fill('Ana');
  await page.getByRole('button', { name: 'Jugar', exact: true }).click();
  await hook(page, 'calm');
  const aim = async (x: number, z: number) => { await frames(page); const [u, v] = await hook(page, 'pixel', x, z); await page.mouse.move(u, v); };

  // Sin hacha no se tala. Se hace a mano, y manteniendo E el árbol cae y su madera acaba en la bolsa.
  const tree = await hook(page, 'node', 'cipres');
  await hook(page, 'place', tree.x + 1.1, tree.z + 1.1);
  await expect(page.locator('#prompt')).toContainText('necesitas un hacha');
  await hook(page, 'give', { madera: 3, piedra: 2 });
  await page.keyboard.press('Tab');
  await page.getByRole('button', { name: /^Hacha Árboles/ }).click();
  await expect.poll(async () => (await state(page)).player.tools).toEqual([1, 0, 0]);
  await page.keyboard.press('Tab');
  await expect(page.locator('#prompt')).toContainText('Recolectar');
  await page.keyboard.down('KeyE');
  await expect.poll(async () => (await state(page)).player.act).toBe('rec');
  await page.screenshot({ path: 'artifacts/talar.png' });
  await expect.poll(async () => (await state(page)).gone.includes(tree.i), { timeout: 15_000 }).toBe(true);
  await page.keyboard.up('KeyE');
  await hook(page, 'place', tree.x + 0.3, tree.z + 0.3);
  await expect.poll(async () => (await state(page)).player.bag.madera ?? 0).toBeGreaterThan(0);

  // Un taller, con el ratón.
  await hook(page, 'setState', 'base');
  await page.keyboard.press('KeyB');
  await expect(page.locator('#build')).toBeVisible();
  const before = (await state(page)).builds.length;
  await page.locator('#pieces span[title=Cofre]').click(); // también se elige con clic, y no construye debajo
  await expect(page.locator('#piece b').first()).toHaveText('Cofre');
  expect((await state(page)).builds.length).toBe(before);
  await page.keyboard.press('Digit6');
  await aim(15, 19);
  await page.mouse.down(); await frames(page); await page.mouse.up();
  await expect.poll(async () => (await state(page)).builds.length).toBe(before + 1);
  await page.mouse.click(...(await hook(page, 'pixel', 15, 19)) as [number, number], { button: 'right' });
  await expect.poll(async () => (await state(page)).builds.length).toBe(before);
  await page.keyboard.press('KeyB');
  await expect(page.locator('#build')).toBeHidden();

  // Entrar en una cueva y salir.
  const [cave] = (await hook(page, 'caves')) as { mouth: { x: number; z: number } }[];
  await hook(page, 'place', cave.mouth.x + 2.2, cave.mouth.z + 2.2);
  await expect(page.locator('#prompt')).toContainText('Entrar en la cueva');
  await page.keyboard.press('KeyE');
  await expect.poll(async () => (await state(page)).player.x).toBeGreaterThan(900);
  await expect(page.locator('#prompt')).toContainText('Salir de la cueva');
  await page.screenshot({ path: 'artifacts/cueva.png' });
  await page.keyboard.press('KeyE');
  await expect.poll(async () => (await state(page)).player.x).toBeLessThan(200);

  // Con comida ya hecha, la tecla abre la hoguera igual.
  await hook(page, 'place', 9.6, 18.4);
  await hook(page, 'give', { carne: 3 });
  await hook(page, 'act', ['cocer', 'm|4|8', 'asado', 2]);
  await hook(page, 'advance', 5.2);
  await expect(page.locator('#prompt')).toContainText('1 por recoger');
  await page.keyboard.press('KeyE');
  await page.getByRole('button', { name: 'Recoger 1' }).click();
  await expect(page.locator('#panel')).toContainText('0 de 1');
  await page.keyboard.press('Escape');
  // Fabricar en el taller.
  await hook(page, 'place', 17, 15.4);
  await expect(page.locator('#prompt')).toContainText('taller');
  await page.keyboard.press('KeyE');
  await page.getByRole('button', { name: /^Lanza/ }).click();
  await expect.poll(async () => (await state(page)).player.eq.arma2?.k).toBe('lanza');
  await page.screenshot({ path: 'artifacts/taller.png' });
  await page.keyboard.press('Escape');
  await expect(page.locator('#panel')).toBeHidden();
  await page.keyboard.press('Tab');
  await expect(page.locator('#panel')).toContainText('Llevas');
  await page.keyboard.press('Tab');
  await expect(page.locator('#panel')).toBeHidden();

  // Guardar, cerrar y volver en otra visita.
  const saved = await state(page);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Guardar y salir' }).click();
  await page.reload();
  await expect(page.locator('#play')).toBeEnabled({ timeout: 20_000 });
  await page.getByRole('button', { name: /^Continuar «Mundo de Ana 2»/ }).click();
  await frames(page);
  const now = await state(page);
  expect(now.builds).toEqual(saved.builds);
  expect(now.player.bag).toEqual(saved.player.bag);
  expect(now.player.eq).toEqual(saved.player.eq);

  // Los mundos se pueden copiar a un archivo, borrar e importar.
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Guardar y salir' }).click();
  await page.getByRole('button', { name: 'Mundos guardados' }).click();
  await frames(page);
  await page.screenshot({ path: 'artifacts/mundos.png' });
  const copy = page.waitForEvent('download');
  await page.getByRole('button', { name: /^Descargar copia/ }).click();
  const path = await (await copy).path();
  const worlds = await page.locator('.world').count();
  await page.getByRole('button', { name: /^Borrar/ }).click();
  await page.getByRole('button', { name: /Pulsa otra vez/ }).click();
  await expect(page.locator('.world')).toHaveCount(worlds - 1);
  await page.locator('#file').setInputFiles(path);
  await expect(page.locator('#message')).toContainText('importado');
  await expect(page.locator('.world')).toHaveCount(worlds);
  await page.locator('#file').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') });
  await expect(page.locator('#message')).toContainText('no es una partida');
  expect(errors).toEqual([]);
});

const savedBag = (page: Page) => page.evaluate(() => {
  const key = Object.keys(localStorage).find((k) => k.startsWith('ocaso-mundo-'));
  return key ? JSON.parse(localStorage.getItem(key)!).players.anfitrion.bag : null;
});

test('una pestaña olvidada no pisa lo jugado en otra', async ({ context }) => {
  const old = await context.newPage();
  await old.goto('/?test');
  await old.getByRole('button', { name: 'Jugar', exact: true }).click();
  await hook(old, 'calm');
  await old.keyboard.press('Escape');
  const page = await context.newPage();
  await page.goto('/?test');
  await page.getByRole('button', { name: /^Continuar/ }).click();
  await hook(page, 'give', { hierro: 50 });
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Guardar y salir' }).click();
  expect(await savedBag(page)).toEqual({ hierro: 50 });
  await old.getByRole('button', { name: 'Guardar y salir' }).click();
  await expect(old.locator('#message')).toContainText('otra pestaña');
  await old.goto('about:blank'); // al cerrarse también guarda
  expect(await savedBag(page)).toEqual({ hierro: 50 });
});

test('si no se puede guardar, lo dice y no sale a la primera', async ({ page }) => {
  await page.goto('/?test');
  await page.getByRole('button', { name: 'Jugar', exact: true }).click();
  await page.evaluate(() => { Storage.prototype.setItem = () => { throw new Error('lleno'); }; });
  await page.keyboard.press('Escape');
  await expect(page.locator('#message')).toContainText('No se ha podido guardar');
  await page.getByRole('button', { name: 'Guardar y salir' }).click();
  await expect(page.getByRole('button', { name: 'Descargar copia del mundo' })).toBeVisible();
  await page.getByRole('button', { name: 'Salir sin guardar' }).click();
  await expect(page.getByRole('button', { name: 'Jugar', exact: true })).toBeVisible();
});

test('con la pestaña del anfitrión oculta se sigue guardando', async ({ page }) => {
  await page.goto('/?test&red=local');
  await page.getByRole('button', { name: 'Jugar en línea con amigos' }).click();
  await expect(page.getByRole('heading')).toHaveText('Sala abierta');
  await hook(page, 'give', { cuero: 7 });
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    const real = performance.now.bind(performance), from = real();
    performance.now = () => from + (real() - from) * 8; // para no esperar 20 segundos
  });
  await expect.poll(() => savedBag(page), { timeout: 15_000 }).toEqual({ cuero: 7 });
});

test('la calidad gráfica se cambia en el menú y se recuerda', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/?test');
  const button = page.getByRole('button', { name: /^Gráficos/ }), triangles = async () => { await frames(page); return (await state(page)).renderer.triangles; };
  await expect(button).toHaveText('Gráficos: medios');
  const medium = await triangles();
  await button.click();
  await expect(button).toHaveText('Gráficos: altos');
  expect(await triangles()).toBeGreaterThan(medium);
  await button.click();
  await expect(button).toHaveText('Gráficos: bajos');
  expect(await triangles()).toBeLessThan(medium);
  await page.reload();
  await expect(button).toHaveText('Gráficos: bajos');
  expect(problems).toEqual([]);
});

test('se maneja entero con un mando de Xbox', async ({ page }) => {
  test.setTimeout(90_000); // recorre el juego entero: ronda los 30 s
  await page.addInitScript(() => {
    const pad = { mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false })) };
    Object.assign(window, { pad });
    navigator.getGamepads = () => [null, pad] as any;
  });
  const axes = (...a: number[]) => page.evaluate((v) => { (window as any).pad.axes = v; }, a);
  const button = (i: number, pressed: boolean) =>
    page.evaluate(([n, p]) => { (window as any).pad.buttons[n as number].pressed = p; }, [i, pressed] as const);
  const press = async (i: number) => { await button(i, true); await frames(page); await button(i, false); await frames(page); };
  const player = async () => (await state(page)).player;

  await page.goto('/?test');
  await hook(page, 'seed', 42);
  await expect(page.locator('#help')).toContainText('Stick izquierdo');

  // Escribir un código: la cruceta mueve el foco y cambia letras.
  await press(13); await press(13);
  await expect(page.locator('#code')).toBeFocused();
  await press(15); await press(13); await press(15); await press(12);
  await expect(page.locator('#code')).toHaveValue('BZ');
  await press(14); await press(14);
  await expect(page.locator('#code')).toHaveValue('');
  await press(12); await press(12);
  await expect(page.locator('#play')).toBeFocused();

  await button(0, true);
  await expect(page.locator('#menu')).toBeHidden();
  await frames(page);
  expect((await player()).act).toBe('idle'); // la A del menú no hace rodar
  await button(0, false);
  await hook(page, 'calm');
  await hook(page, 'gear', { arma2: ['lanza'] }, [], [1, 0]);
  await frames(page);

  const start = await player();
  await axes(0.1, 0, 0, 0); // holgura del stick en reposo
  await frames(page);
  expect((await player()).x).toBe(start.x);
  await axes(1, 0, 0, 0);
  await expect.poll(async () => (await player()).x).toBeGreaterThan(start.x + 0.5);
  await axes(0, 0, 0, 0);
  // RT mantenido corre y gasta energía.
  await axes(1, 0, 0, 0); await button(7, true);
  await expect.poll(async () => { const p = await player(); return p.run && p.st < 97; }).toBe(true);
  await button(7, false); await axes(0, 0, 0, 0);
  // Con espada y escudo, el gatillo mantenido cubre.
  await button(6, true);
  await expect.poll(async () => (await player()).act).toBe('cub');
  await button(6, false);
  await expect.poll(async () => (await player()).act).toBe('idle');
  await press(5);
  await expect.poll(async () => (await player()).w).toBe(1);
  await button(2, true);
  await expect.poll(async () => (await player()).act).toBe('atk');
  await button(2, false);
  await button(1, true);
  await expect.poll(async () => (await player()).act).toBe('roll');
  await button(1, false);
  await expect.poll(async () => (await player()).act).toBe('idle');
  // Mantener la A junto a un árbol lo tala.
  const tree = await hook(page, 'node', 'cipres');
  await hook(page, 'place', tree.x + 0.6, tree.z - 0.6);
  await expect(page.locator('#prompt')).toContainText('Recolectar');
  await button(0, true);
  await expect.poll(async () => (await state(page)).gone.includes(tree.i), { timeout: 15_000 }).toBe(true);
  await button(0, false);
  await press(9);
  await expect(page.locator('#menu')).toBeVisible();
  await press(1);
  await expect(page.locator('#menu')).toBeHidden();

  // Construir, usar y fabricar, todo con el mando.
  await hook(page, 'setState', 'base');
  await press(12);
  await expect(page.locator('#build')).toBeVisible();
  await press(5); await press(5); await press(5); await press(5); await press(5); // antorcha
  await expect(page.locator('#piece')).toContainText('Antorcha');
  const count = (await state(page)).builds.length;
  await axes(0, 1, 0, 0); await frames(page); await axes(0, 0, 0, 0); // la pieza va delante del jugador
  await press(0);
  await expect.poll(async () => (await state(page)).builds.length).toBe(count + 1);
  await page.screenshot({ path: 'artifacts/obra.png' });
  await press(3);
  await expect.poll(async () => (await state(page)).builds.length).toBe(count);
  await press(1);
  await expect(page.locator('#build')).toBeHidden();
  await hook(page, 'place', 17, 15.4);
  await expect(page.locator('#prompt')).toBeVisible();
  await expect(page.locator('#prompt kbd')).toHaveText('A');
  await press(0);
  await expect(page.locator('#panel')).toContainText('Espadón');
  expect((await player()).act).not.toBe('roll');
  await press(13);
  await press(0);
  await expect.poll(async () => (await player()).eq.arma2?.k).toBe('dobles');
  await press(4);
  await expect(page.locator('#panel')).toContainText('Lo que llevas puesto');
  await press(1);
  await expect(page.locator('#panel')).toBeHidden();
  expect((await player()).act).not.toBe('roll');
  await press(8);
  await expect(page.locator('#panel')).toContainText('Llevas');
  await press(8);
  await expect(page.locator('#panel')).toBeHidden();
  await press(13);
  await expect.poll(async () => (await player()).food.length).toBe(1);

  // En el equipo, subir y bajar vuelve al mismo sitio, sin pasar por pestañas, y quitar una pieza no pierde el foco.
  await hook(page, 'gear', { arma1: ['espada'] }, [['lanza'], ['casco_cuero'], ['botas_cuero'], ['pecho_cuero']]);
  await press(8); await press(5);
  await expect(page.locator('#panel h2')).toHaveText('Equipo');
  const focus = () => page.evaluate(() => { const e = document.activeElement!, r = e.getBoundingClientRect(); return { label: e.getAttribute('aria-label') ?? '', x: Math.round(r.x), tab: e.matches('.tab, .close'), in: Boolean(e.closest('.list')) }; });
  for (let i = 0; i < 8 && !(await focus()).label.startsWith('Gorro'); i++) await press(13);
  await press(15);
  const spot = await focus();
  expect(spot.label).toContain('uero');
  await press(12); await press(13);
  expect(await focus()).toEqual(spot);
  for (let i = 0; i < 12; i++) { await press(12); expect((await focus()).tab).toBe(false); }
  for (let i = 0; i < 8 && (await focus()).label !== spot.label; i++) await press(13);
  await press(0);
  await frames(page);
  expect((await focus()).in).toBe(true);
  await press(1);
  await expect(page.locator('#panel')).toBeHidden();

  // Pescar: A en la orilla lanza, y A otra vez al picar saca el pez.
  await hook(page, 'calm');
  await hook(page, 'gear', { arma1: ['espada'] }, [], [1, 1, 3]);
  await hook(page, 'place', 150, 160);
  await frames(page); await frames(page);
  await press(0);
  await expect.poll(async () => (await player()).act).toBe('pesca');
  await page.locator('#hud, body').getByText('¡Ha picado! Tira').first().waitFor({ timeout: 15_000 });
  await press(0);
  await expect.poll(async () => (await player()).bag.pescado ?? 0).toBeGreaterThan(0);
});

/** Crea una sala en una página y entra desde otra. */
async function together(host: Page, guest: Page, search: string) {
  await host.goto(`/${search}`);
  await hook(host, 'seed', 42);
  await host.getByLabel('Tu nombre').fill('Ana');
  await host.getByRole('button', { name: 'Jugar en línea con amigos' }).click();
  await expect(host.getByRole('heading')).toHaveText('Sala abierta', { timeout: 30_000 });
  const code = await host.locator('#invite b').innerText();
  await hook(host, 'calm');
  await guest.goto(`/${search}${search ? '&' : '?'}sala=${code}`);
  await guest.getByLabel('Tu nombre').fill('Beto');
  await guest.getByRole('button', { name: 'Unirse' }).click();
  await expect(guest.locator('#menu')).toBeHidden({ timeout: 30_000 });
  await host.getByRole('button', { name: 'Seguir' }).click();
  await expect.poll(async () => (await state(host)).players.length).toBe(2);
}

async function playTogether(host: Page, guest: Page) {
  const at = async (page: Page, name: string) => (await state(page)).players.find((p: any) => p.name === name);
  const from = await at(host, 'Beto');
  await guest.keyboard.down('KeyD');
  await expect.poll(async () => (await at(host, 'Beto')).x).toBeGreaterThan(from.x + 1);
  await guest.keyboard.up('KeyD');
  await expect.poll(async () => {
    const [a, b] = [await at(host, 'Beto'), await at(guest, 'Beto')];
    return Math.hypot(a.x - b.x, a.z - b.z);
  }).toBeLessThan(0.05);
  // Lo que el invitado construye lo ven los dos.
  await hook(host, 'give', { madera: 20 }, from.id);
  await expect.poll(async () => (await state(guest)).player.bag.madera).toBe(20);
  await guest.keyboard.press('KeyB');
  await expect(guest.locator('#build')).toBeVisible();
  await guest.keyboard.press('Digit1');
  await guest.waitForTimeout(700); // la cámara se recoloca
  await guest.mouse.move(...(await hook(guest, 'pixel', 1, 1)) as [number, number]); // centro de la plaza: siempre libre
  await frames(guest);
  await guest.mouse.down(); await frames(guest); await guest.mouse.up();
  await expect.poll(async () => (await state(host)).builds.length).toBe(1);
  await expect.poll(async () => (await state(guest)).builds.length).toBe(1);
  await guest.keyboard.press('KeyB');

  const beto = await at(host, 'Beto');
  await hook(host, 'spawn', 'lobo', beto.x + 5, beto.z);
  await expect.poll(async () => (await state(guest)).enemies.length).toBe(1);
  await expect.poll(async () => { await guest.keyboard.press('KeyJ'); return (await state(host)).enemies.length; }, { timeout: 20_000, intervals: [150] }).toBe(0);
}

async function hostLeaves(host: Page, guest: Page) {
  await host.keyboard.press('Escape');
  await host.getByRole('button', { name: 'Guardar y salir' }).click();
  await expect(guest.locator('#message')).toContainText('perdido la conexión', { timeout: 12_000 });
}

test('dos jugadores comparten partida y el invitado se entera si el anfitrión se va', async ({ context }) => {
  const host = await context.newPage(), guest = await context.newPage();
  const errors = [watch(host), watch(guest)];
  await together(host, guest, '?test&red=local');
  await playTogether(host, guest);

  // El invitado cae y el anfitrión lo levanta quedándose a su lado.
  await hook(host, 'calm');
  const beto = (await state(host)).players.find((p: any) => p.name === 'Beto');
  await hook(host, 'place', beto.x + 3.5, beto.z);
  await hook(host, 'fall', beto.id);
  await expect(guest.locator('#down')).toContainText('compañero puede levantarte');
  await expect(host.locator('#prompt')).toContainText('Quédate junto a Beto');
  await host.screenshot({ path: 'artifacts/ayuda.png' });
  await guest.screenshot({ path: 'artifacts/caido.png' });
  await hook(host, 'place', beto.x + 1.2, beto.z);
  await expect(guest.locator('#down')).toContainText('levantando');
  await expect(guest.locator('#down')).toBeHidden({ timeout: 5000 });
  const up = (await state(guest)).player;
  expect(Math.hypot(up.x - beto.x, up.z - beto.z)).toBeLessThan(1.5);

  // Con la pestaña del anfitrión oculta no hay dibujo, pero la partida sigue para los demás.
  await host.evaluate(() => Object.defineProperty(document, 'hidden', { value: true, configurable: true }));
  await expect.poll(async () => (await state(guest)).player.act).toBe('idle'); // que acabe el último golpe
  const before = await state(guest);
  await guest.keyboard.down('KeyA');
  await guest.waitForTimeout(600);
  await guest.keyboard.up('KeyA');
  await hook(host, 'spawn', 'satiro', 0, 9);
  await expect.poll(async () => (await state(guest)).enemies.length).toBe(1);
  expect((await state(guest)).player.x).toBeLessThan(before.player.x - 1);
  await host.evaluate(() => Object.defineProperty(document, 'hidden', { value: false, configurable: true }));

  await hook(host, 'spawn', 'legionario', 3, 3);
  await guest.waitForTimeout(700);
  await guest.screenshot({ path: 'artifacts/online.png' });
  await hostLeaves(host, guest);
  expect(errors.flat()).toEqual([]);
});

// Usa el servicio público de PeerJS: `RED=1 pnpm test:e2e`. Fuera de `check` para que no dependa de internet.
test('dos navegadores separados se conectan de verdad por WebRTC', async ({ browser }) => {
  test.skip(!process.env.RED, 'necesita internet');
  test.setTimeout(90_000);
  const [host, guest] = await Promise.all([0, 1].map(async () => {
    const context = await browser.newContext();
    await noPad(context);
    return context.newPage();
  }));
  await together(host, guest, '?test');
  await playTogether(host, guest);
  await hostLeaves(host, guest);
});

test('un código que no existe se explica', async ({ page }) => {
  test.skip(!process.env.RED, 'necesita internet');
  await page.goto('/?test');
  await page.getByLabel('Código de la sala').fill('zzzzz');
  await page.getByRole('button', { name: 'Unirse' }).click();
  await expect(page.locator('#message')).toContainText('No hay ninguna sala', { timeout: 20_000 });
});

test('sin ?test no se exponen las herramientas de prueba', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#play')).toBeEnabled({ timeout: 20_000 });
  expect(await page.evaluate(() => '__THREE_GAME_TEST_HOOKS__' in window)).toBe(false);
});

test('los menús parten siempre de la misma altura', async ({ page }) => {
  await page.goto('/?test');
  await hook(page, 'seed', 42);
  const top = (id: string) => page.locator(id).evaluate((e) => Math.round(e.getBoundingClientRect().top));
  const menu = await top('#menu');
  for (const height of [500, 640, 800]) {
    await page.setViewportSize({ width: 1280, height });
    await frames(page);
    expect(await top('#menu')).toBe(menu);
    expect(await page.locator('#menu').evaluate((e) => e.getBoundingClientRect().bottom)).toBeLessThanOrEqual(height);
  }
  await hook(page, 'setState', 'active-play');
  const tops = new Set<number>();
  for (const key of ['Tab', 'KeyC', 'KeyT', 'KeyM']) {
    await page.keyboard.press(key);
    await expect(page.locator('#panel header')).toBeVisible();
    await page.waitForTimeout(250); // la entrada del panel
    tops.add(await top('#panel'));
    expect(await page.locator('#panel').evaluate((e) => e.getBoundingClientRect().bottom)).toBeLessThanOrEqual(800);
  }
  expect([...tops]).toHaveLength(1);
});
