import { expect, test } from '@playwright/test';

// Un mando de verdad conectado al equipo también le llega a Chrome y movería al jugador.
test.beforeEach(({ context }) => context.addInitScript(() => { navigator.getGamepads = () => []; }));

test('se juega, se pierde y se puede repetir', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const state = () => page.evaluate(() => (window as any).__THREE_GAME_DIAGNOSTICS__);
  const hook = (name: string, ...args: unknown[]) =>
    page.evaluate(([n, a]) => (window as any).__THREE_GAME_TEST_HOOKS__[n as string](...(a as unknown[])), [name, args]);

  await page.goto('/?test');
  await hook('seed', 42);
  await page.getByRole('button', { name: 'Jugar' }).click();

  // Controles reales: teclado y arrastre.
  await page.keyboard.down('KeyD');
  await expect.poll(async () => (await state()).player.x).toBeGreaterThan(0.5);
  await page.keyboard.up('KeyD');
  const before = (await state()).player.x;
  const { width, height } = page.viewportSize()!;
  await page.mouse.move(width / 2, height / 2);
  await page.mouse.down();
  await page.mouse.move(width / 2 - 100, height / 2);
  await expect.poll(async () => (await state()).player.x).toBeLessThan(before - 0.3);
  await page.mouse.up();

  // Captura de una partida congelada, para revisarla a ojo.
  await hook('setState', 'active-play');
  await hook('setPausedForScreenshot', true);
  await page.screenshot({ path: `artifacts/${info.project.name}.png` });

  await hook('advance', 10); // sin moverse, el enemigo te alcanza
  await expect(page.getByRole('heading')).toContainText('Has conseguido');
  await page.getByRole('button', { name: 'Otra vez' }).click();
  expect((await state()).over).toBe(false);
  expect(errors).toEqual([]);
});

test('se juega con un mando de Xbox', async ({ page }) => {
  await page.addInitScript(() => {
    const pad = {
      mapping: 'standard',
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false })),
    };
    Object.assign(window, { pad });
    navigator.getGamepads = () => [null, pad] as any;
  });
  const player = () => page.evaluate(() => (window as any).__THREE_GAME_DIAGNOSTICS__.player);
  const axes = (x: number, z: number) => page.evaluate((a) => { (window as any).pad.axes = a; }, [x, z, 0, 0]);
  const button = (i: number, pressed: boolean) =>
    page.evaluate(([n, p]) => { (window as any).pad.buttons[n as number].pressed = p; }, [i, pressed] as const);
  const hook = (name: string, arg: unknown) =>
    page.evaluate(([n, a]) => (window as any).__THREE_GAME_TEST_HOOKS__[n as string](a), [name, arg]);
  const frames = () => page.evaluate(async () => {
    for (let i = 0; i < 5; i++) await new Promise(requestAnimationFrame);
  });
  const menu = page.locator('#menu');

  await page.goto('/?test');
  await hook('seed', 42);
  await button(0, true);
  await expect(menu).toBeHidden();

  await axes(0.1, 0); // holgura del stick en reposo
  await frames();
  expect((await player()).x).toBe(0);
  await axes(1, 0);
  await expect.poll(async () => (await player()).x).toBeGreaterThan(0.5);
  await axes(0, 0);
  const { z } = await player();
  await button(12, true);
  await expect.poll(async () => (await player()).z).toBeLessThan(z - 0.3);
  await button(12, false);

  // A sigue pulsado al perder: hay que soltarlo para repetir.
  await hook('setState', 'game-over');
  await frames();
  await expect(menu).toBeVisible();
  await button(0, false);
  await frames();
  await button(0, true);
  await expect(menu).toBeHidden();
});

test('sin ?test no se exponen las herramientas de prueba', async ({ page }) => {
  await page.goto('/');
  expect(await page.evaluate(() => '__THREE_GAME_TEST_HOOKS__' in window)).toBe(false);
});
