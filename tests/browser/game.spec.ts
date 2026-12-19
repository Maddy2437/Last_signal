import { test, expect, type Page } from '@playwright/test';
import type {} from './fixture';

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('requestfailed', request => errors.push(request.url() + ': ' + request.failure()?.errorText));
  page.on('response', response => {
    if (response.status() >= 400) errors.push(response.status() + ': ' + response.url());
  });
  return errors;
}

async function clickGamePoint(page: Page, x: number, y: number): Promise<void> {
  const bounds = await page.locator('canvas').boundingBox();
  if (!bounds) throw new Error('Game canvas is not visible.');
  await page.mouse.click(bounds.x + x * bounds.width / 640, bounds.y + y * bounds.height / 360);
}

async function checkCanvas(page: Page): Promise<void> {
  const canvas = page.locator('canvas');
  await expect(canvas).toHaveCount(1);
  await expect(canvas).toBeVisible();
  await expect(canvas).toHaveAttribute('width', '640');
  await expect(canvas).toHaveAttribute('height', '360');
  const size = await canvas.boundingBox();
  if (!size) throw new Error('Canvas has no bounds.');
  const viewport = page.viewportSize();
  if (!viewport) throw new Error('Missing viewport.');
  expect(Math.abs(size.width / size.height - 16 / 9)).toBeLessThan(0.005);
  expect(size.width).toBeLessThanOrEqual(viewport.width + 1);
  expect(size.height).toBeLessThanOrEqual(viewport.height + 1);
  expect(Math.abs(size.x + size.width / 2 - viewport.width / 2)).toBeLessThanOrEqual(1);
  expect(Math.abs(size.y + size.height / 2 - viewport.height / 2)).toBeLessThanOrEqual(1);
}

test('the app renders a centered, fixed-resolution canvas across viewport sizes', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/');
  await expect(page).toHaveTitle('LAST SIGNAL');
  await checkCanvas(page);
  for (const size of [{ width: 1024, height: 768 }, { width: 1920, height: 700 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(size);
    await expect(async () => checkCanvas(page)).toPass();
  }
  expect(errors).toEqual([]);
});

test('native scenes, Start and Return work with pointer and keyboard; StrictMode remount cleans up', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/tests/browser/fixture.html');
  await expect(page.getByRole('button', { name: 'Mount game', exact: true })).toBeVisible();
  // Warm Playwright's own click listeners before measuring the baseline.
  await page.getByRole('button', { name: 'Unmount game', exact: true }).click();
  const baseline = await page.evaluate(() => window.lifecycleSnapshot());
  await page.getByRole('button', { name: 'Mount game', exact: true }).click();
  const read = () => page.evaluate(() => window.lifecycleSnapshot());
  await expect.poll(async () => (await read()).sceneEntries).toEqual(['BootScene', 'PreloadScene', 'MenuScene']);
  await expect(page.locator('canvas')).toHaveCount(1);
  expect((await read()).created).toBe(1);
  await clickGamePoint(page, 320, 242);
  await expect.poll(async () => (await read()).activeScenes).toEqual(['DevelopmentScene']);
  await clickGamePoint(page, 320, 236);
  await expect.poll(async () => (await read()).activeScenes).toEqual(['MenuScene']);
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await read()).activeScenes).toEqual(['DevelopmentScene']);
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await read()).activeScenes).toEqual(['MenuScene']);
  expect((await read()).created).toBe(1);

  await page.getByRole('button', { name: 'Unmount game', exact: true }).click();
  await expect.poll(async () => (await read()).runningLoops).toBe(0);
  await expect(page.locator('canvas')).toHaveCount(0);
  const firstCleanup = await read();
  expect(firstCleanup.destroyed).toBe(1);
  // Playwright lazily installs its own persistent global pointer observers.
  // Check Phaser-specific listener targets against the pre-mount baseline;
  // use the settled first-cycle baseline to compare *all* tracked listeners.
  const engineListeners = (listeners: Record<string, number>) =>
    Object.fromEntries(Object.entries(listeners).filter(([key]) =>
      key.startsWith('canvas:') || key.startsWith('document:') ||
      ['window:blur', 'window:focus', 'window:resize', 'window:keydown', 'window:keyup'].includes(key)));
  expect(engineListeners(firstCleanup.listeners)).toEqual(engineListeners(baseline.listeners));

  await page.getByRole('button', { name: 'Mount game', exact: true }).click();
  await expect.poll(async () => (await read()).activeScenes).toEqual(['MenuScene']);
  await expect(page.locator('canvas')).toHaveCount(1);
  await page.getByRole('button', { name: 'Remount immediately' }).click();
  await expect.poll(async () => (await read()).created).toBe(3);
  await expect.poll(async () => (await read()).activeScenes).toEqual(['MenuScene']);
  expect((await read()).peakActive).toBe(1);
  await expect(page.locator('canvas')).toHaveCount(1);
  await page.getByRole('button', { name: 'Unmount game', exact: true }).click();
  await expect.poll(async () => (await read()).runningLoops).toBe(0);
  await expect(page.locator('canvas')).toHaveCount(0);

  const final = await read();
  expect(final.created).toBe(3);
  expect(final.destroyed).toBe(3);
  expect(final.peakActive).toBe(1);
  expect(final.listeners).toEqual(firstCleanup.listeners);
  expect(errors).toEqual([]);
});
