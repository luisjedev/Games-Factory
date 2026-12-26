import { expect, test, type Page } from '@playwright/test';

// Un mando de verdad conectado al equipo también le llega a Chrome y movería al jugador.
test.beforeEach(({ context }) => context.addInitScript(() => { navigator.getGamepads = () => []; }));

const state = (page: Page) => page.evaluate(() => (window as any).__THREE_GAME_DIAGNOSTICS__);
const hook = (page: Page, name: string, ...args: unknown[]) =>
  page.evaluate(([n, a]) => (window as any).__THREE_GAME_TEST_HOOKS__[n as string](...(a as unknown[])), [name, args]);
const frames = (page: Page) => page.evaluate(async () => {
  for (let i = 0; i < 5; i++) await new Promise(requestAnimationFrame);
});
const speed = async (page: Page) => (await state(page)).player.speed;

test('se nada, se frena, se va marcha atrás y se pausa', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/?test');
  const play = page.getByRole('button', { name: 'Nadar', exact: true });
  await expect(play).toBeEnabled();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `artifacts/${info.project.name}-menu.png` });
  await play.click();
  await expect(page.locator('#menu')).toBeHidden();

  // Teclado: acelerar, girar, subir, frenar hasta ir hacia atrás.
  await page.keyboard.down('KeyW');
  await expect.poll(() => speed(page)).toBeGreaterThan(5);
  const { yaw, y } = (await state(page)).player;
  await page.keyboard.down('KeyD');
  await page.keyboard.down('ArrowUp');
  await expect.poll(async () => (await state(page)).player.yaw).toBeLessThan(yaw - 0.4);
  await expect.poll(async () => (await state(page)).player.y).toBeGreaterThan(y + 0.5);
  for (const key of ['KeyW', 'KeyD', 'ArrowUp']) await page.keyboard.up(key);
  await page.keyboard.down('KeyS');
  await expect.poll(() => speed(page)).toBeLessThan(-1);
  await page.keyboard.up('KeyS');

  // Arrastre: hacia la izquierda gira a la izquierda.
  await hook(page, 'setState', 'active-play');
  const before = (await state(page)).player.yaw;
  await page.mouse.move(400, 300);
  await page.mouse.down();
  await page.mouse.move(300, 300);
  await expect.poll(async () => (await state(page)).player.yaw).toBeGreaterThan(before + 0.3);
  await page.mouse.up();

  // Conchas: se ve una de cerca, y al pasar por ella sube el contador.
  await hook(page, 'setState', 'active-play');
  await expect(page.locator('#shells')).toHaveText('0 / 24');
  const [, shell] = await hook(page, 'shells') as { x: number; y: number; z: number }[];
  await hook(page, 'teleport', shell.x - 3, shell.y, shell.z);
  await hook(page, 'setPausedForScreenshot', true);
  await page.waitForTimeout(1200); // la cámara tarda en colocarse
  await page.screenshot({ path: `artifacts/${info.project.name}-concha.png` });
  await hook(page, 'advance', 0.9, { throttle: 1 });
  await frames(page);
  await page.screenshot({ path: `artifacts/${info.project.name}-concha-recogida.png` });
  await hook(page, 'setPausedForScreenshot', false);
  await expect(page.locator('#shells')).toHaveText('1 / 24');

  // Pedales táctiles.
  if (info.project.name === 'mobile') {
    await hook(page, 'setState', 'active-play');
    await page.getByRole('button', { name: 'Acelerar' }).hover();
    await page.mouse.down();
    await expect.poll(() => speed(page)).toBeGreaterThan(3);
    await page.mouse.up();
  }

  await page.keyboard.press('Escape');
  await expect(page.locator('#menu')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#menu')).toBeHidden();

  // Capturas de lugares distintos, para revisarlas a ojo.
  await hook(page, 'setState', 'active-play');
  for (const [name, x, y, z, yaw] of [['arrecife', 40, -14, -60, 1.2], ['terraza', 95, -8, -70, 2.4], ['algas', -70, -14, -30, 3.3]] as const) {
    await hook(page, 'teleport', x, y, z, yaw);
    await hook(page, 'advance', 1, { throttle: 1 });
    await hook(page, 'setPausedForScreenshot', true);
    await frames(page);
    await page.screenshot({ path: `artifacts/${info.project.name}-${name}.png` });
    await hook(page, 'setPausedForScreenshot', false);
  }
  expect((await state(page)).animals).toBeGreaterThan(1000);
  expect(errors).toEqual([]);
});

test('se maneja con un mando de Xbox, menú incluido', async ({ page }) => {
  await page.addInitScript(() => {
    const pad = {
      mapping: 'standard',
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
    };
    Object.assign(window, { pad });
    navigator.getGamepads = () => [null, pad] as any;
  });
  const axes = (x: number, y: number) => page.evaluate((a) => { (window as any).pad.axes = a; }, [x, y, 0, 0]);
  const button = (i: number, value: number) =>
    page.evaluate(([n, v]) => { (window as any).pad.buttons[n] = { pressed: v > 0, value: v }; }, [i, value]);
  const menu = page.locator('#menu');

  await page.goto('/?test');
  await expect(page.locator('#play')).toBeEnabled();
  await button(0, 1);
  await expect(menu).toBeHidden();
  await button(0, 0);

  await axes(0.1, -0.1); // holgura del stick en reposo
  const rest = (await state(page)).player.yaw;
  await frames(page);
  expect((await state(page)).player.yaw).toBeCloseTo(rest, 5);

  await button(7, 1); // RT acelera
  await expect.poll(() => speed(page)).toBeGreaterThan(4);
  await axes(1, -1); // stick a la derecha y arriba
  await expect.poll(async () => (await state(page)).player.yaw).toBeLessThan(rest - 0.3);
  await expect.poll(async () => (await state(page)).player.pitch).toBeGreaterThan(0.2);
  await axes(0, 0);
  await button(7, 0);
  await button(6, 1); // LT frena y da marcha atrás
  await expect.poll(() => speed(page)).toBeLessThan(-1);
  await button(6, 0);

  // Menú pausa, y mantenerlo pulsado no lo vuelve a cerrar.
  await button(9, 1);
  await expect(menu).toBeVisible();
  await frames(page);
  await expect(menu).toBeVisible();
  await button(9, 0);
  await frames(page);
  await button(0, 1);
  await expect(menu).toBeHidden();
});

test('sin ?test no se exponen las herramientas de prueba', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#play')).toBeEnabled();
  expect(await page.evaluate(() => '__THREE_GAME_TEST_HOOKS__' in window)).toBe(false);
});
