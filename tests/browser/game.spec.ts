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
  await expect.poll(async () => (await read()).activeScenes).toEqual(['WorldScene']);
  await clickGamePoint(page, 548, 19);
  await expect.poll(async () => (await read()).activeScenes).toEqual(['MenuScene']);
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await read()).activeScenes).toEqual(['WorldScene']);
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

async function enterWorld(page: Page) {
  const errors = collectErrors(page);
  await page.goto('/tests/browser/fixture.html');
  await page.getByRole('button', { name: 'Mount game', exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.lifecycleSnapshot().activeScenes)).toEqual(['MenuScene']);
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => window.lifecycleSnapshot().activeScenes)).toEqual(['WorldScene']);
  await expect.poll(() => page.evaluate(() => window.playerSnapshot() !== null)).toBe(true);
  return errors;
}

async function playerSnapshot(page: Page) {
  const snapshot = await page.evaluate(() => window.playerSnapshot());
  if (!snapshot) throw new Error('Player is not active.');
  return snapshot;
}

async function velocity(page: Page, x: number, y: number) {
  await expect.poll(async () => {
    const player = await playerSnapshot(page);
    return Math.hypot(player.vx - x, player.vy - y);
  }).toBeLessThan(0.05);
}

async function waitForSteps(page: Page, count: number) {
  const initial = await playerSnapshot(page);
  await expect.poll(async () => (await playerSnapshot(page)).steps).toBeGreaterThanOrEqual(initial.steps + count);
  return playerSnapshot(page);
}

async function withKeys(page: Page, keys: string[], testKeys: () => Promise<void>) {
  for (const key of keys) await page.keyboard.down(key);
  try {
    await testKeys();
  } finally {
    for (const key of [...keys].reverse()) await page.keyboard.up(key);
  }
}

test('player moves in all eight directions with both keyboard bindings, normalized speed and immediate stop', async ({ page }) => {
  test.setTimeout(60_000);
  const errors = await enterWorld(page);
  const walk = 112;
  const directions: { keys: string[]; x: number; y: number }[] = [
    { keys: ['w'], x: 0, y: -1 },
    { keys: ['s'], x: 0, y: 1 },
    { keys: ['a'], x: -1, y: 0 },
    { keys: ['d'], x: 1, y: 0 },
    { keys: ['ArrowUp'], x: 0, y: -1 },
    { keys: ['ArrowDown'], x: 0, y: 1 },
    { keys: ['ArrowLeft'], x: -1, y: 0 },
    { keys: ['ArrowRight'], x: 1, y: 0 },
    { keys: ['w', 'a'], x: -1, y: -1 },
    { keys: ['ArrowUp', 'ArrowRight'], x: 1, y: -1 },
    { keys: ['s', 'd'], x: 1, y: 1 },
    { keys: ['ArrowDown', 'ArrowLeft'], x: -1, y: 1 },
  ];
  await velocity(page, 0, 0);
  for (const { keys, x, y } of directions) {
    const length = Math.hypot(x, y);
    await withKeys(page, keys, async () => {
      await velocity(page, x * walk / length, y * walk / length);
      const from = await playerSnapshot(page);
      await expect.poll(async () => (await playerSnapshot(page)).steps).toBeGreaterThanOrEqual(from.steps + 8);
      const to = await playerSnapshot(page);
      const elapsed = (to.steps - from.steps) / 60;
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      expect(Math.abs(dx - x / length * walk * elapsed)).toBeLessThan(0.2);
      expect(Math.abs(dy - y / length * walk * elapsed)).toBeLessThan(0.2);
      expect(Math.hypot(to.vx, to.vy)).toBeCloseTo(walk, 2);
    });
    await velocity(page, 0, 0);
    const idle = await playerSnapshot(page);
    const after = await waitForSteps(page, 6);
    expect(after.x).toBeCloseTo(idle.x, 5);
    expect(after.y).toBeCloseTo(idle.y, 5);
    expect(after.rotation).toBeCloseTo(idle.rotation, 5);
  }
  // Both bindings for one direction are still one direction.
  await withKeys(page, ['d', 'ArrowRight'], async () => velocity(page, walk, 0));
  await velocity(page, 0, 0);
  // Opposite directions cancel each axis, but don't suppress the other axis.
  await withKeys(page, ['a', 'ArrowRight', 'w'], async () => velocity(page, 0, -walk));
  await velocity(page, 0, 0);
  await withKeys(page, ['a', 'd', 'ArrowUp', 's'], async () => {
    await velocity(page, 0, 0);
    const from = await playerSnapshot(page);
    const to = await waitForSteps(page, 8);
    expect(to.x).toBeCloseTo(from.x, 5);
    expect(to.y).toBeCloseTo(from.y, 5);
  });
  expect(errors).toEqual([]);
});

test('sprint changes only movement speed, fixed stepping preserves displacement across frame rates', async ({ page }) => {
  const errors = await enterWorld(page);
  await withKeys(page, ['Shift'], async () => velocity(page, 0, 0));
  await withKeys(page, ['d'], async () => {
    await velocity(page, 112, 0);
    // Feed real Phaser step() calls equal simulation durations at 60 and 30 Hz.
    const at60 = await page.evaluate(() => window.advanceGameFrames(1000 / 60, 30));
    const at30 = await page.evaluate(() => window.advanceGameFrames(1000 / 30, 15));
    for (const sample of [at60, at30]) {
      expect(sample.steps).toBeGreaterThanOrEqual(29);
      expect(sample.steps).toBeLessThanOrEqual(31);
      expect(sample.dx).toBeCloseTo(sample.steps * 112 / 60, 3);
      expect(sample.dy).toBeCloseTo(0, 5);
    }
    expect(Math.abs(at60.dx - at30.dx)).toBeLessThan(2);
    await withKeys(page, ['Shift'], async () => {
      await velocity(page, 176, 0);
      const from = await playerSnapshot(page);
      const to = await waitForSteps(page, 12);
      expect((to.x - from.x) / ((to.steps - from.steps) / 60)).toBeCloseTo(176, 1);
    });
    await velocity(page, 112, 0);
  });
  await velocity(page, 0, 0);
  await withKeys(page, ['w', 'd', 'Shift'], async () => {
    const component = 176 / Math.SQRT2;
    await velocity(page, component, -component);
    const from = await playerSnapshot(page);
    const to = await waitForSteps(page, 8);
    expect(Math.hypot(to.x - from.x, to.y - from.y) / ((to.steps - from.steps) / 60)).toBeCloseTo(176, 1);
  });
  await velocity(page, 0, 0);
  expect(errors).toEqual([]);
});

test('camera tracks player and clamps with Arcade body at all world edges; return resets spawn', async ({ page }) => {
  test.setTimeout(60_000);
  const errors = await enterWorld(page);
  const spawn = await playerSnapshot(page);
  expect(spawn.world).toEqual({ width: 1280, height: 720 });
  expect(spawn.body.width).toBe(24);
  expect(spawn.body.height).toBe(24);
  expect(spawn.camera).toMatchObject({ width: 640, height: 360 });
  expect(spawn.x).toBeCloseTo(640, 2);
  expect(spawn.y).toBeCloseTo(360, 2);
  await withKeys(page, ['d', 'Shift'], async () => {
    await expect.poll(async () => (await playerSnapshot(page)).camera.x).toBeGreaterThan(spawn.camera.x + 45);
  });
  await velocity(page, 0, 0);
  await expect.poll(async () => {
    const p = await playerSnapshot(page);
    return Math.abs(p.x - p.camera.x - p.camera.width / 2);
  }).toBeLessThan(2);

  // Sprint with real keyboard input to the top-left and bottom-right corners;
  // the boundary body and camera bounds must constrain all four sides.
  await withKeys(page, ['w', 'a', 'Shift'], async () => {
    await expect.poll(async () => {
      const p = await playerSnapshot(page);
      return Math.max(p.body.left, p.body.top);
    }, { timeout: 15_000 }).toBeLessThan(0.05);
    const p = await playerSnapshot(page);
    expect(p.body.left).toBeGreaterThanOrEqual(-0.001);
    expect(p.body.top).toBeGreaterThanOrEqual(-0.001);
  });
  await velocity(page, 0, 0);
  await expect.poll(async () => {
    const p = await playerSnapshot(page);
    return Math.max(Math.abs(p.camera.x), Math.abs(p.camera.y));
  }).toBeLessThan(0.05);
  await withKeys(page, ['s', 'd', 'Shift'], async () => {
    await expect.poll(async () => {
      const p = await playerSnapshot(page);
      return Math.max(p.world.width - p.body.right, p.world.height - p.body.bottom);
    }, { timeout: 22_000 }).toBeLessThan(0.05);
    const p = await playerSnapshot(page);
    expect(p.body.right).toBeLessThanOrEqual(p.world.width + 0.001);
    expect(p.body.bottom).toBeLessThanOrEqual(p.world.height + 0.001);
  });
  await velocity(page, 0, 0);
  await expect.poll(async () => {
    const p = await playerSnapshot(page);
    return Math.max(Math.abs(p.camera.x - (p.world.width - p.camera.width)), Math.abs(p.camera.y - (p.world.height - p.camera.height)));
  }).toBeLessThan(0.05);

  await clickGamePoint(page, 548, 19);
  await expect.poll(() => page.evaluate(() => window.lifecycleSnapshot().activeScenes)).toEqual(['MenuScene']);
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => window.lifecycleSnapshot().activeScenes)).toEqual(['WorldScene']);
  const reset = await playerSnapshot(page);
  expect(reset.x).toBeCloseTo(640, 3);
  expect(reset.y).toBeCloseTo(360, 3);
  expect(reset.vx).toBe(0);
  expect(reset.vy).toBe(0);
  expect((await page.evaluate(() => window.lifecycleSnapshot())).created).toBe(1);
  await expect(page.locator('canvas')).toHaveCount(1);
  expect(errors).toEqual([]);
});
