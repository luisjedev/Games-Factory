import { expect, test } from '@playwright/test';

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

test('sin ?test no se exponen las herramientas de prueba', async ({ page }) => {
  await page.goto('/');
  expect(await page.evaluate(() => '__THREE_GAME_TEST_HOOKS__' in window)).toBe(false);
});
