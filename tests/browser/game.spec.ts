import { test, expect, type Page } from '@playwright/test';
import type { PlayerSnapshot } from './fixture';
import { STREET_LAYOUT, STREET_OBSTACLES } from '../../src/game/config/streetLayout';

import { STREET_PICKUPS, INTERACTION_RADIUS, INVENTORY_CAPACITY } from '../../src/game/config/itemConfig';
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
  // Exercise teardown with active collision bodies and a baked street.
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await read()).activeScenes).toEqual(['WorldScene']);
  expect((await playerSnapshot(page)).solids).toHaveLength(STREET_OBSTACLES.length);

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
    // Each direction measures unobstructed speed, not a route through the
    // street. Native polling runs a variable number of frames, so carrying
    // the previous endpoint into the next case can drift into a collider.
    // Collision behavior is independently exercised by dedicated tests.
    await page.evaluate(() => window.placePlayerForEnemyTest({x:640,y:360}));
    const length = Math.hypot(x, y);
    await withKeys(page, keys, async () => {
      await velocity(page, x * walk / length, y * walk / length);
      const from = await playerSnapshot(page);
      await expect.poll(async () => (await playerSnapshot(page)).steps).toBeGreaterThanOrEqual(from.steps + 8);
      const to = await playerSnapshot(page);
      const elapsed = (to.steps - from.steps) / 60;
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      expect(Math.abs(dx - x / length * walk * elapsed), JSON.stringify({keys,from:{x:from.x,y:from.y,steps:from.steps,vx:from.vx,vy:from.vy},to:{x:to.x,y:to.y,steps:to.steps,vx:to.vx,vy:to.vy},dx,dy,elapsed})).toBeLessThan(0.2);
      expect(Math.abs(dy - y / length * walk * elapsed), JSON.stringify({keys,from:{x:from.x,y:from.y,steps:from.steps,vx:from.vx,vy:from.vy},to:{x:to.x,y:to.y,steps:to.steps,vx:to.vx,vy:to.vy},dx,dy,elapsed})).toBeLessThan(0.2);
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

  // Explore the center lane and accessible perimeter, not through buildings.
  await travelUntil(page, ['a', 'Shift'], p => p.body.left < 0.05, 12_000);
  await travelUntil(page, ['w', 'Shift'], p => p.body.top < 0.05, 8_000);
  const topLeft = await playerSnapshot(page);
  expect(topLeft.body.left).toBeCloseTo(0, 3);
  expect(topLeft.body.top).toBeCloseTo(0, 3);
  await expect.poll(async () => {
    const p = await playerSnapshot(page);
    return Math.max(Math.abs(p.camera.x), Math.abs(p.camera.y));
  }).toBeLessThan(0.05);
  await travelUntil(page, ['d', 'Shift'], p => p.world.width - p.body.right < 0.05, 15_000);
  await travelUntil(page, ['s', 'Shift'], p => p.world.height - p.body.bottom < 0.05, 10_000);
  const bottomRight = await playerSnapshot(page);
  expect(bottomRight.body.right).toBeCloseTo(bottomRight.world.width, 3);
  expect(bottomRight.body.bottom).toBeCloseTo(bottomRight.world.height, 3);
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
  expect(reset.solids).toEqual(spawn.solids);
  expect(reset.dynamicCount).toBe(2);
  expect((await page.evaluate(() => window.lifecycleSnapshot())).created).toBe(1);
  await expect(page.locator('canvas')).toHaveCount(1);
  expect(errors).toEqual([]);
});

async function travelUntil(
  page: Page, keys: string[], reached: (p: PlayerSnapshot) => boolean, timeout = 6_000,
): Promise<PlayerSnapshot> {
  await withKeys(page, keys, async () => {
    await expect.poll(async () => reached(await playerSnapshot(page)), {
      timeout, intervals: [20, 50, 100],
    }).toBe(true);
  });
  await velocity(page, 0, 0);
  return playerSnapshot(page);
}

test('street footprint matches actual static bodies; spawn and connected road and sidewalks are clear', async ({ page }) => {
  const errors = await enterWorld(page);
  const spawn = await playerSnapshot(page);
  const expected = STREET_OBSTACLES.map(({ id, x, y, width, height }) => ({
    id, left: x, right: x + width, top: y, bottom: y + height,
  })).sort((a, b) => a.id.localeCompare(b.id));
  expect(spawn.solids).toEqual(expected);
  expect(spawn.dynamicCount).toBe(2);
  for (const solid of spawn.solids) {
    expect(solid.left >= 0 && solid.top >= 0 &&
      solid.right <= spawn.world.width && solid.bottom <= spawn.world.height).toBe(true);
    expect(spawn.body.right <= solid.left || spawn.body.left >= solid.right ||
      spawn.body.bottom <= solid.top || spawn.body.top >= solid.bottom).toBe(true);
  }

  // Travel along the main lane, then use the central alley to reach both sidewalks.
  const east = await travelUntil(page, ['d', 'Shift'], p => p.x > 740);
  expect(east.y).toBeCloseTo(spawn.y, 3);
  expect(east.camera.x).toBeGreaterThan(spawn.camera.x + 25);
  await travelUntil(page, ['a'], p => p.x < 705);
  const north = await travelUntil(page, ['w'], p => p.y < 274);
  expect(north.body.top).toBeGreaterThanOrEqual(STREET_LAYOUT.sidewalks[0].y);
  expect(north.body.bottom).toBeLessThanOrEqual(STREET_LAYOUT.road.y);
  const northWalk = await travelUntil(page, ['a'], p => p.x < 628);
  expect(northWalk.y).toBeCloseTo(north.y, 3);
  const south = await travelUntil(page, ['s', 'Shift'], p => p.y > 447);
  expect(south.body.top).toBeGreaterThanOrEqual(STREET_LAYOUT.sidewalks[1].y);
  expect(south.body.bottom).toBeLessThanOrEqual(STREET_LAYOUT.sidewalks[1].y + STREET_LAYOUT.sidewalks[1].height);
  const southWalk = await travelUntil(page, ['d'], p => p.x > 690);
  expect(southWalk.y).toBeCloseTo(south.y, 3);
  expect(errors).toEqual([]);
});

test('buildings block sprinting and the player can slide along the facade into an alley', async ({ page }) => {
  const errors = await enterWorld(page);
  const building = STREET_LAYOUT.buildings.find(b => b.id === 'north-residence')!;
  const facade = building.y + building.height;
  await withKeys(page, ['w', 'Shift'], async () => {
    await expect.poll(async () => (await playerSnapshot(page)).body.top).toBeCloseTo(facade, 2);
    const stopped = await waitForSteps(page, 30);
    expect(stopped.body.top).toBeCloseTo(facade, 3);
    expect(stopped.vy).toBeCloseTo(0, 3);
  });
  await velocity(page, 0, 0);
  await travelUntil(page, ['w', 'a', 'Shift'], p => p.body.right < building.x - 4);
  const alley = await travelUntil(page, ['w'], p => p.body.bottom < facade - 15);
  expect(alley.body.right).toBeLessThan(building.x);
  expect(alley.body.left).toBeGreaterThan(514);
  expect(errors).toEqual([]);
});

test('abandoned vehicle and solid debris stop actual player movement and can be navigated around', async ({ page }) => {
  const errors = await enterWorld(page);
  const car = STREET_LAYOUT.props.find(p => p.id === 'west-car')!;
  await travelUntil(page, ['a', 'Shift'], p => p.x < 434);
  await withKeys(page, ['w', 'Shift'], async () => {
    await expect.poll(async () => (await playerSnapshot(page)).body.top).toBeCloseTo(car.y + car.height, 2);
    const stopped = await waitForSteps(page, 24);
    expect(stopped.body.top).toBeCloseTo(car.y + car.height, 3);
    expect(stopped.vy).toBeCloseTo(0, 3);
  });
  await travelUntil(page, ['d'], p => p.body.left > car.x + car.width + 3);
  const aroundCar = await travelUntil(page, ['w'], p => p.body.bottom < car.y + car.height - 2);
  expect(aroundCar.body.left).toBeGreaterThan(car.x + car.width);
  // Cross the lane to the rubble's approach.
  const rubble = STREET_LAYOUT.props.find(p => p.id === 'south-rubble')!;
  await travelUntil(page, ['s'], p => p.y > 355);
  await travelUntil(page, ['d'], p => p.x > 537);
  await withKeys(page, ['s', 'Shift'], async () => {
    await expect.poll(async () => (await playerSnapshot(page)).body.bottom).toBeCloseTo(rubble.y, 2);
    const stopped = await waitForSteps(page, 24);
    expect(stopped.body.bottom).toBeCloseTo(rubble.y, 3);
    expect(stopped.vy).toBeCloseTo(0, 3);
  });
  // Clear both the rubble and the adjacent diner's footprint before heading
  // farther south; merely clearing the rubble can still hit the facade.
  const diner = STREET_LAYOUT.buildings.find(b => b.id === 'diner')!;
  await travelUntil(page, ['d'], p => p.body.left > diner.x + diner.width + 4);
  const aroundRubble = await travelUntil(page, ['s'], p => p.body.top > rubble.y + rubble.height);
  expect(aroundRubble.body.left).toBeGreaterThan(rubble.x + rubble.width);
  expect(errors).toEqual([]);
});

test('streetlight bases are solid but the adjoining sidewalk remains navigable', async ({ page }) => {
  const errors = await enterWorld(page);
  const lamp = STREET_LAYOUT.props.find(p => p.id === 'north-lamp-2')!;
  await travelUntil(page, ['d'], p => p.x > lamp.x - 5);
  await withKeys(page, ['w', 'Shift'], async () => {
    await expect.poll(async () => (await playerSnapshot(page)).body.top).toBeCloseTo(lamp.y + lamp.height, 2);
    const stopped = await waitForSteps(page, 24);
    expect(stopped.body.top).toBeCloseTo(lamp.y + lamp.height, 3);
    expect(stopped.vy).toBeCloseTo(0, 3);
  });
  const bypass = await travelUntil(page, ['d'], p => p.body.left > lamp.x + lamp.width + 2);
  expect(bypass.body.top).toBeCloseTo(lamp.y + lamp.height, 3);
  expect(errors).toEqual([]);
});

async function interactionSnapshot(page: Page) {
  const snapshot = await page.evaluate(() => window.interactionSnapshot());
  if (!snapshot) throw new Error('World inventory is not active.');
  return snapshot;
}

async function expectPrompt(page: Page, prompt: string | null) {
  await expect.poll(async () => (await interactionSnapshot(page)).prompt).toBe(prompt);
}

async function collectPickup(page: Page, id: string, expectedFeedback: string) {
  await page.keyboard.press('e');
  await expect.poll(async () => (await interactionSnapshot(page)).pickupIds).not.toContain(id);
  expect((await interactionSnapshot(page)).feedback).toBe(expectedFeedback);
}

test('proximity prompt appears, disappears and selects the nearest eligible object; out-of-range presses do nothing', async ({ page }) => {
  const errors = await enterWorld(page);
  const initial = await interactionSnapshot(page);
  expect(initial.inventory).toEqual({ capacity: INVENTORY_CAPACITY, stacks: [] });
  expect(initial.pickupIds).toEqual(STREET_PICKUPS.map(o => o.id).sort());
  expect(initial.summary).toBe('PACK 0/3');
  expect(initial.quantities).toEqual(['Food 0', 'Water 0', 'Med 0']);
  await expectPrompt(page, null);
  await page.keyboard.press('e');
  expect(await interactionSnapshot(page)).toEqual(initial);

  await travelUntil(page, ['w'], p => p.y < 305);
  await expectPrompt(page, '[E] PICK UP — CANNED FOOD');
  await travelUntil(page, ['s'], p => p.y > 323);
  await expectPrompt(page, null);
  // Holding E first outside of range must not collect upon entering the radius.
  await withKeys(page, ['e'], async () => {
    await travelUntil(page, ['w'], p => p.y < 282);
    await expectPrompt(page, '[E] PICK UP — CANNED FOOD');
    await page.keyboard.down('e'); // native repeat event
    await waitForSteps(page, 5);
    expect((await interactionSnapshot(page)).inventory.stacks).toEqual([]);
  });
  // Both pickups are within range; movement changes the nearest.
  await travelUntil(page, ['d'], p => p.x > 665);
  await expectPrompt(page, '[E] PICK UP — WATER BOTTLE');
  const near = await playerSnapshot(page);
  expect(Math.hypot(near.x - 640, near.y - 268)).toBeLessThanOrEqual(INTERACTION_RADIUS);
  expect(Math.hypot(near.x - 680, near.y - 268)).toBeLessThanOrEqual(INTERACTION_RADIUS);
  await collectPickup(page, 'residence-water', '+1 Water Bottle');
  const collected = await interactionSnapshot(page);
  expect(collected.pickupIds).toContain('residence-food');
  expect(collected.inventory.stacks).toEqual([{ itemId: 'water-bottle', quantity: 1 }]);
  expect(collected.quantities).toEqual(['Food 0', 'Water 1', 'Med 0']);
  expect(errors).toEqual([]);
});

test('intentional E press collects only once, holding E cannot collect the next item, and restart resets state', async ({ page }) => {
  const errors = await enterWorld(page);
  await travelUntil(page, ['w'], p => p.y < 299);
  await expectPrompt(page, '[E] PICK UP — CANNED FOOD');
  await withKeys(page, ['e'], async () => {
    await expect.poll(async () => (await interactionSnapshot(page)).pickupIds).not.toContain('residence-food');
    expect((await interactionSnapshot(page)).inventory.stacks).toEqual([{ itemId: 'canned-food', quantity: 1 }]);
    await travelUntil(page, ['d'], p => p.x > 674);
    await expectPrompt(page, '[E] PICK UP — WATER BOTTLE');
    // Explicit repeat keydown events and sustained movement while E stays held.
    for (let i = 0; i < 3; i++) await page.keyboard.down('e');
    await waitForSteps(page, 20);
    const held = await interactionSnapshot(page);
    expect(held.pickupIds).toContain('residence-water');
    expect(held.inventory.stacks).toEqual([{ itemId: 'canned-food', quantity: 1 }]);
  });
  await collectPickup(page, 'residence-water', '+1 Water Bottle');
  await travelUntil(page, ['a'], p => p.x < 642);
  await expectPrompt(page, null);
  const before = (await interactionSnapshot(page)).inventory;
  await page.keyboard.press('e');
  await page.keyboard.press('e');
  expect((await interactionSnapshot(page)).inventory).toEqual(before);
  await expect.poll(async () => (await interactionSnapshot(page)).feedback, { timeout: 5_000 }).toBeNull();
  await page.keyboard.press('Escape');
  await expect.poll(() => page.evaluate(() => window.lifecycleSnapshot().activeScenes)).toEqual(['MenuScene']);
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => window.lifecycleSnapshot().activeScenes)).toEqual(['WorldScene']);
  await expect.poll(async () => (await interactionSnapshot(page)).pickupIds).toHaveLength(STREET_PICKUPS.length);
  const reset = await interactionSnapshot(page);
  expect(reset.inventory.stacks).toEqual([]);
  expect(reset.summary).toBe('PACK 0/3');
  expect(reset.prompt).toBeNull();
  expect(reset.feedback).toBeNull();
  expect((await page.evaluate(() => window.lifecycleSnapshot())).created).toBe(1);
  expect(errors).toEqual([]);
});

test('real street traversal collects three resource types, stacks despite full slots and rejects overflow without deleting pickup', async ({ page }) => {
  test.setTimeout(60_000);
  const errors = await enterWorld(page);
  await travelUntil(page, ['w'], p => p.y < 299);
  await collectPickup(page, 'residence-food', '+1 Canned Food');
  await travelUntil(page, ['d'], p => p.x > 674);
  await collectPickup(page, 'residence-water', '+1 Water Bottle');
  await travelUntil(page, ['s'], p => p.y > 359);
  // Reach the southern medical placement via the clear main road.
  await travelUntil(page, ['d'], p => p.x > 698);
  await travelUntil(page, ['s'], p => p.y > 421);
  await expectPrompt(page, '[E] PICK UP — MEDICAL SUPPLIES');
  await collectPickup(page, 'service-medical', '+1 Medical Supplies');
  expect((await interactionSnapshot(page)).summary).toBe('PACK 3/3');
  expect((await interactionSnapshot(page)).quantities).toEqual(['Food 1', 'Water 1', 'Med 1']);

  // Slot count is full, but Food still has two free units in its existing stack.
  await travelUntil(page, ['a'], p => p.x < 619);
  await collectPickup(page, 'diner-food', '+1 Canned Food');
  expect((await interactionSnapshot(page)).quantities).toEqual(['Food 2', 'Water 1', 'Med 1']);
  await travelUntil(page, ['w'], p => p.y < 361);
  await travelUntil(page, ['a'], p => p.x < 557);
  await travelUntil(page, ['w'], p => p.y < 296);
  await collectPickup(page, 'market-food', '+1 Canned Food');
  const full = await interactionSnapshot(page);
  expect(full.inventory.stacks).toEqual([
    { itemId: 'canned-food', quantity: 3 },
    { itemId: 'water-bottle', quantity: 1 },
    { itemId: 'medical-supplies', quantity: 1 },
  ]);
  expect(full.summary).toBe('PACK 3/3');
  expect(full.quantities).toEqual(['Food 3', 'Water 1', 'Med 1']);

  // Use the center lane rather than crossing the parked car/rubble footprints.
  await travelUntil(page, ['s'], p => p.y > 357);
  await travelUntil(page, ['a', 'Shift'], p => p.x < 225);
  await travelUntil(page, ['w'], p => p.y < 298);
  await expectPrompt(page, '[E] PICK UP — CANNED FOOD');
  await page.keyboard.press('e');
  await expect.poll(async () => (await interactionSnapshot(page)).feedback).toBe('Inventory full — item left in place');
  const rejected = await interactionSnapshot(page);
  expect(rejected.inventory).toEqual(full.inventory);
  expect(rejected.pickupIds).toEqual(full.pickupIds);
  expect(rejected.pickupIds).toContain('clinic-food');
  expect(rejected.prompt).toBe('[E] PICK UP — CANNED FOOD');
  expect(rejected.quantities).toEqual(full.quantities);
  expect(errors).toEqual([]);
});

async function survivalSnapshot(page: Page) {
  const snapshot = await page.evaluate(() => window.survivalSnapshot());
  if (!snapshot) throw new Error('World survival state is not active.');
  return snapshot;
}

test('survival updates once per elapsed game frame, with accurate HUD percentages across 30/60 Hz steps', async ({ page }) => {
  const errors = await enterWorld(page);
  const initial = await survivalSnapshot(page);
  expect(initial.state.health).toBe(100);
  expect(initial.state.hunger).toBeGreaterThan(99.8);
  expect(initial.state.thirst).toBeGreaterThan(99.8);
  for (const [ms, count] of [[1000 / 60, 60], [1000 / 30, 30]]) {
    const sample = await page.evaluate(([frameMs, frames]) => window.advanceGameFrames(frameMs, frames), [ms, count]);
    expect(sample.beforeSurvival && sample.afterSurvival).toBeTruthy();
    const before = sample.beforeSurvival!;
    const after = sample.afterSurvival!;
    expect(before.hunger - after.hunger).toBeCloseTo(0.15, 8);
    expect(before.thirst - after.thirst).toBeCloseTo(0.25, 8);
    expect(after.health).toBe(100);
  }
  const current = await survivalSnapshot(page);
  expect(current.bars[0]).toBeCloseTo(66, 5);
  expect(current.bars[1]).toBeCloseTo(66 * current.state.hunger / 100, 5);
  expect(current.bars[2]).toBeCloseTo(66 * current.state.thirst / 100, 5);
  expect(current.values[0]).toBe('100.0');
  expect(current.warning).toBeNull();
  expect(errors).toEqual([]);
});

test('number keys consume collected resources, preserve full stats, and reject held or missing resources', async ({ page }) => {
  test.setTimeout(60_000);
  const errors = await enterWorld(page);
  await page.keyboard.press('1');
  await expect.poll(async () => (await interactionSnapshot(page)).feedback).toBe('No Canned Food available');
  await travelUntil(page, ['w'], p => p.y < 299);
  await collectPickup(page, 'residence-food', '+1 Canned Food');
  await travelUntil(page, ['d'], p => p.x > 674);
  await collectPickup(page, 'residence-water', '+1 Water Bottle');
  await travelUntil(page, ['s'], p => p.y > 359);
  await travelUntil(page, ['d'], p => p.x > 698);
  await travelUntil(page, ['s'], p => p.y > 421);
  await collectPickup(page, 'service-medical', '+1 Medical Supplies');
  await travelUntil(page, ['a'], p => p.x < 619);
  await collectPickup(page, 'diner-food', '+1 Canned Food');
  expect((await interactionSnapshot(page)).quantities).toEqual(['Food 2', 'Water 1', 'Med 1']);

  await page.keyboard.press('3');
  await expect.poll(async () => (await interactionSnapshot(page)).feedback).toBe('Health full — item saved');
  expect((await interactionSnapshot(page)).quantities).toEqual(['Food 2', 'Water 1', 'Med 1']);
  expect((await survivalSnapshot(page)).state.health).toBe(100);

  // Accelerate only the test's real engine delta, not production rates or
  // model state. Gameplay time advances through the registered update.
  await page.evaluate(() => window.advanceGameFrames(410_000, 1));
  const low = await survivalSnapshot(page);
  expect(low.state.thirst).toBe(0);
  expect(low.state.health).toBeGreaterThan(0);
  expect(low.state.health).toBeLessThan(65);
  expect(low.warning).toBe('LOW THIRST');
  expect(low.bars[2]).toBe(0);

  const beforeFood = low.state.hunger;
  await withKeys(page, ['1'], async () => {
    await expect.poll(async () => (await interactionSnapshot(page)).quantities).toEqual(['Food 1', 'Water 1', 'Med 1']);
    for (let i = 0; i < 4; i++) await page.keyboard.down('1');
    await waitForSteps(page, 15);
    expect((await interactionSnapshot(page)).quantities).toEqual(['Food 1', 'Water 1', 'Med 1']);
    const afterFood = (await survivalSnapshot(page)).state.hunger;
    expect(afterFood - beforeFood).toBeGreaterThan(29.5);
    expect(afterFood - beforeFood).toBeLessThanOrEqual(30);
  });
  await page.keyboard.press('2');
  await expect.poll(async () => (await interactionSnapshot(page)).quantities).toEqual(['Food 1', 'Water 0', 'Med 1']);
  const water = await survivalSnapshot(page);
  expect(water.state.thirst).toBeGreaterThan(39.5);
  expect(water.state.thirst).toBeLessThanOrEqual(40);
  expect(water.warning).toBeNull();
  const beforeHealth = water.state.health;
  await page.keyboard.press('3');
  await expect.poll(async () => (await interactionSnapshot(page)).quantities).toEqual(['Food 1', 'Water 0', 'Med 0']);
  const healed = await survivalSnapshot(page);
  expect(healed.state.health).toBeCloseTo(Math.min(100, beforeHealth + 35), 5);
  expect(healed.bars[0]).toBeCloseTo(66 * healed.state.health / 100, 5);
  expect((await interactionSnapshot(page)).summary).toBe('PACK 1/3');
  await page.keyboard.press('2');
  await expect.poll(async () => (await interactionSnapshot(page)).feedback).toBe('No Water Bottle available');
  expect((await interactionSnapshot(page)).quantities).toEqual(['Food 1', 'Water 0', 'Med 0']);
  // Consumption keys remain independent from movement and sprinting.
  await withKeys(page, ['Shift', 'w', '3'], async () => velocity(page, 0, -176));
  await velocity(page, 0, 0);
  expect(errors).toEqual([]);
});

test('game over freezes movement, survival, pickup and consumption; keyboard and pointer restart create fresh runs', async ({ page }) => {
  const errors = await enterWorld(page);
  await travelUntil(page, ['w'], p => p.y < 299);
  await collectPickup(page, 'residence-food', '+1 Canned Food');
  await travelUntil(page, ['d'], p => p.x > 674);
  await expectPrompt(page, '[E] PICK UP — WATER BOTTLE');
  await page.evaluate(() => window.advanceGameFrames(450_000, 1));
  const ended = await survivalSnapshot(page);
  expect(ended.state.health).toBe(0);
  expect(ended.state.thirst).toBe(0);
  expect(ended.gameOverCount).toBe(1);
  expect(ended.physicsPaused).toBe(true);
  expect(ended.bars[0]).toBe(0);
  const inventory = await interactionSnapshot(page);
  expect(inventory.prompt).toBeNull();
  expect(inventory.pickupIds).toContain('residence-water');
  const position = await playerSnapshot(page);

  await withKeys(page, ['w', 'd', 'Shift', 'e', '1', '2', '3'], async () => {
    await page.evaluate(() => window.advanceGameFrames(5_000, 1));
  });
  expect(await survivalSnapshot(page)).toEqual(ended);
  expect(await interactionSnapshot(page)).toEqual(inventory);
  const still = await playerSnapshot(page);
  expect(still.x).toBe(position.x);
  expect(still.y).toBe(position.y);
  expect(still.vx).toBe(0);
  expect(still.vy).toBe(0);

  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => window.survivalSnapshot()?.state.health)).toBe(100);
  const fresh = await survivalSnapshot(page);
  expect(fresh.state.hunger).toBeGreaterThan(99.8);
  expect(fresh.state.thirst).toBeGreaterThan(99.8);
  expect(fresh.gameOverCount).toBe(0);
  expect(fresh.physicsPaused).toBe(false);
  expect((await interactionSnapshot(page)).inventory.stacks).toEqual([]);
  expect((await interactionSnapshot(page)).pickupIds).toHaveLength(STREET_PICKUPS.length);
  expect((await playerSnapshot(page)).x).toBe(640);
  expect((await playerSnapshot(page)).y).toBe(360);

  // A second death and a pointer restart exercise cleanup on repeated runs.
  await page.evaluate(() => window.advanceGameFrames(450_000, 1));
  await expect.poll(async () => (await survivalSnapshot(page)).gameOverCount).toBe(1);
  await clickGamePoint(page, 224, 218);
  await expect.poll(() => page.evaluate(() => window.survivalSnapshot()?.state.health)).toBe(100);
  await page.evaluate(() => window.advanceGameFrames(450_000, 1));
  await clickGamePoint(page, 416, 218);
  await expect.poll(() => page.evaluate(() => window.lifecycleSnapshot().activeScenes)).toEqual(['MenuScene']);
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => window.survivalSnapshot()?.state.health)).toBe(100);
  expect((await page.evaluate(() => window.lifecycleSnapshot())).created).toBe(1);
  await expect(page.locator('canvas')).toHaveCount(1);
  expect(errors).toEqual([]);
});
