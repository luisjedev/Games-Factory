import { expect, test, type Page } from '@playwright/test';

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

test('se juega con teclado y ratón, se pierde y se puede repetir', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/?test');
  await hook(page, 'seed', 42);
  await frames(page);
  await page.screenshot({ path: 'artifacts/menu.png' });
  await page.getByRole('button', { name: 'Jugar' }).click();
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
  await page.keyboard.press('Digit3');
  await expect.poll(async () => (await state(page)).player.w).toBe(2);
  await page.keyboard.press('Space');
  await expect.poll(async () => (await state(page)).player.act).toBe('roll');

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
  await expect(page.getByRole('heading')).toContainText('Habéis resistido 3 oleadas');
  await page.getByRole('button', { name: 'Otra vez' }).click();
  await expect(page.locator('#menu')).toBeHidden();
  await frames(page);
  expect(await state(page)).toMatchObject({ over: false, wave: 0 });
  expect(errors).toEqual([]);
});

test('se maneja entero con un mando de Xbox', async ({ page }) => {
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

  const start = await player();
  await axes(0.1, 0, 0, 0); // holgura del stick en reposo
  await frames(page);
  expect((await player()).x).toBe(start.x);
  await axes(1, 0, 0, 0);
  await expect.poll(async () => (await player()).x).toBeGreaterThan(start.x + 0.5);
  await axes(0, 0, 0, 0);
  await press(5);
  await expect.poll(async () => (await player()).w).toBe(1);
  await button(2, true);
  await expect.poll(async () => (await player()).act).toBe('atk');
  await button(2, false);
  await button(1, true);
  await expect.poll(async () => (await player()).act).toBe('roll');
  await button(1, false);
  await press(9);
  await expect(page.locator('#menu')).toBeVisible();
  await press(1);
  await expect(page.locator('#menu')).toBeHidden();
});

/** Crea una sala en una página y entra desde otra. */
async function together(host: Page, guest: Page, search: string) {
  await host.goto(`/${search}`);
  await hook(host, 'seed', 42);
  await host.getByLabel('Tu nombre').fill('Ana');
  await host.getByRole('button', { name: 'Crear partida en línea' }).click();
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
  const beto = await at(host, 'Beto');
  await hook(host, 'spawn', 'lobo', beto.x + 5, beto.z);
  await expect.poll(async () => (await state(guest)).enemies.length).toBe(1);
  await guest.keyboard.down('KeyJ');
  await expect.poll(async () => (await state(host)).enemies.length, { timeout: 20_000 }).toBe(0);
  await guest.keyboard.up('KeyJ');
}

async function hostLeaves(host: Page, guest: Page) {
  await host.keyboard.press('Escape');
  await host.getByRole('button', { name: 'Salir de la partida' }).click();
  await expect(guest.locator('#message')).toContainText('perdido la conexión', { timeout: 12_000 });
}

test('dos jugadores comparten partida y el invitado se entera si el anfitrión se va', async ({ context }) => {
  const host = await context.newPage(), guest = await context.newPage();
  const errors = [watch(host), watch(guest)];
  await together(host, guest, '?test&red=local');
  await playTogether(host, guest);

  // Con la pestaña del anfitrión oculta no hay dibujo, pero la partida sigue para los demás.
  await host.evaluate(() => Object.defineProperty(document, 'hidden', { value: true, configurable: true }));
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
  const [host, guest] = await Promise.all([0, 1].map(async () => (await browser.newContext()).newPage()));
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
