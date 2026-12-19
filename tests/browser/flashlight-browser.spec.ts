import { expect, test, type Page } from '@playwright/test';
import { DAY_NIGHT_CONFIG } from '../../src/game/config/dayNightConfig';
import { STREET_PICKUPS } from '../../src/game/config/itemConfig';

const d = DAY_NIGHT_CONFIG.durationMs;
const night = d.DAY + d.EVENING;
const dawn = night + d.NIGHT;
const cycle = dawn + d.DAWN;

async function start(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('requestfailed', r => errors.push(r.url()));
  page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
  await page.goto('/tests/browser/fixture.html');
  await page.getByRole('button', { name: 'Mount game', exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.lifecycleSnapshot().activeScenes)).toEqual(['MenuScene']);
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => window.flashlightSnapshot()?.charge)).toBe(100);
  return errors;
}

const read = (page: Page) => page.evaluate(() => window.flashlightSnapshot()!);
async function place(page: Page, position: { x: number; y: number }) {
  await page.evaluate(position => {
    window.placePlayerForEnemyTest(position);
    window.advanceGameFrames(1000 / 60, 1);
  }, position);
}
async function jump(page: Page, target: number) {
  return page.evaluate(({ target, cycle }) => {
    const now = window.timeSnapshot()!.cycleElapsedMs;
    window.advanceClockForTest((target - now + cycle) % cycle || cycle);
    return { clock: window.timeSnapshot()!, light: window.flashlightSnapshot()!, sight: window.enemySnapshot()!.sightRadius };
  }, { target, cycle });
}

test('F toggles once per press, drains only on, and the beam follows all eight real movement directions and stays facing when idle', async ({ page }) => {
  const errors = await start(page);
  expect(await read(page)).toMatchObject({ on: false, charge: 100, beam: { visible: false }, status: 'F  FLASHLIGHT OFF' });
  await page.keyboard.down('f');
  expect(await read(page)).toMatchObject({ on: true, beam: { visible: true }, beamCount: 1 });
  await page.keyboard.down('f'); // native repeat event while held
  await page.evaluate(() => window.advanceGameFrames(1000 / 60, 60));
  expect((await read(page)).charge).toBeCloseTo(99.65, 1);
  expect((await read(page)).on).toBe(true);
  await page.keyboard.up('f');
  const cases = [
    { keys: ['d'], angle: 0 }, { keys: ['d', 's'], angle: Math.PI / 4 },
    { keys: ['s'], angle: Math.PI / 2 }, { keys: ['s', 'a'], angle: Math.PI * 3 / 4 },
    { keys: ['a'], angle: Math.PI }, { keys: ['a', 'w'], angle: -Math.PI * 3 / 4 },
    { keys: ['w'], angle: -Math.PI / 2 }, { keys: ['w', 'd'], angle: -Math.PI / 4 },
  ];
  for (const { keys, angle } of cases) {
    await place(page, { x: 640, y: 360 });
    for (const key of keys) await page.keyboard.down(key);
    await page.evaluate(() => window.advanceGameFrames(1000 / 60, 5));
    const { player, light } = await page.evaluate(() => ({ player: window.playerSnapshot()!, light: window.flashlightSnapshot()! }));
    expect(light.beam.x).toBeCloseTo(player.x, 5);
    expect(light.beam.y).toBeCloseTo(player.y, 5);
    expect(Math.cos(light.beam.rotation)).toBeCloseTo(Math.cos(angle), 5);
    expect(Math.sin(light.beam.rotation)).toBeCloseTo(Math.sin(angle), 5);
    expect(Math.cos(light.shadeRotation)).toBeCloseTo(Math.cos(angle), 5);
    expect(light.beam.width).toBe(380);
    for (const key of keys) await page.keyboard.up(key);
    await page.evaluate(() => window.advanceGameFrames(1000 / 60, 2));
    const idle = await page.evaluate(() => ({ player: window.playerSnapshot()!, light: window.flashlightSnapshot()! }));
    expect(idle.player.vx).toBe(0);
    expect(idle.player.vy).toBe(0);
    expect(Math.cos(idle.light.beam.rotation)).toBeCloseTo(Math.cos(idle.player.rotation - Math.PI / 2), 5);
    await page.evaluate(() => window.advanceGameFrames(1000 / 60, 3));
    expect((await read(page)).beam.rotation).toBe(idle.light.beam.rotation);
  }
  await page.keyboard.press('f');
  const off = await read(page);
  expect(off).toMatchObject({ on: false, beam: { visible: false }, shadeKey: 'day9-ambient-darkness' });
  await page.evaluate(() => window.advanceGameFrames(60_000, 1));
  expect((await read(page)).charge).toBe(off.charge);
  expect(errors).toEqual([]);
});

test('real battery pickups reject full charge, recharge during use, clamp and cannot be collected twice or occupy pack slots', async ({ page }) => {
  const errors = await start(page);
  expect((await page.evaluate(() => window.interactionSnapshot()!)).pickupIds).toEqual(STREET_PICKUPS.map(p => p.id).sort());
  await place(page, { x: 348, y: 275 });
  await page.keyboard.press('e');
  let inventory = await page.evaluate(() => window.interactionSnapshot()!);
  expect(inventory.feedback).toContain('Battery full');
  expect(inventory.pickupIds).toContain('west-battery');
  await page.keyboard.press('f');
  await page.evaluate(() => window.advanceGameFrames(120_000, 1));
  const before = await read(page);
  expect(before.charge).toBeCloseTo(58, 1);
  await page.keyboard.press('e');
  let light = await read(page);
  expect(light.charge - before.charge).toBeCloseTo(35, 1);
  expect(light.on).toBe(true);
  inventory = await page.evaluate(() => window.interactionSnapshot()!);
  expect(inventory.feedback).toContain('Battery +35%');
  expect(inventory.pickupIds).not.toContain('west-battery');
  expect(inventory.inventory.stacks).toEqual([]);
  await page.keyboard.press('e');
  expect((await read(page)).charge).toBeLessThanOrEqual(light.charge);
  await page.keyboard.press('f');
  await place(page, { x: 782, y: 452 });
  await page.keyboard.press('e');
  light = await read(page);
  expect(light).toMatchObject({ charge: 100, on: false });
  await place(page, { x: 1190, y: 450 });
  await page.keyboard.press('e');
  inventory = await page.evaluate(() => window.interactionSnapshot()!);
  expect(inventory.pickupIds).toContain('east-battery');
  expect(inventory.inventory.stacks).toEqual([]);
  await place(page, { x: 640, y: 268 });
  await page.keyboard.press('e');
  expect((await page.evaluate(() => window.interactionSnapshot()!)).inventory.stacks).toEqual([{ itemId: 'canned-food', quantity: 1 }]);
  expect(errors).toEqual([]);
});

test('flashlight remains active across phases, night cone cuts darkness and camera clamping retains light; perception is unchanged', async ({ page }) => {
  const errors = await start(page);
  const daytime = await jump(page, 100);
  await page.keyboard.press('f');
  const dayOn = await read(page);
  expect(dayOn.beam.alpha).toBeCloseTo(0.05, 5);
  expect(daytime.sight).toBe(185);
  const initialCount = daytime.clock.objectCount;
  for (const target of [d.DAY + d.EVENING / 2, night + 100, dawn + d.DAWN / 2, 100]) {
    const state = await jump(page, target);
    expect(state.light.on).toBe(true);
    expect(state.light.beam.visible).toBe(true);
    expect(state.light.shadeKey).toBe('day10-ambient-flashlight');
    expect(state.light.beam.alpha).toBeCloseTo(0.05 + state.clock.nightFactor * 0.1, 5);
    expect(state.sight).toBeCloseTo(185 + 35 * state.clock.nightFactor, 5);
    expect(state.clock.objectCount).toBe(initialCount);
    expect(state.clock.shadeCount).toBe(1);
    expect(state.light.beamCount).toBe(1);
  }
  await jump(page, night + 100);
  const samples = await page.evaluate(() => window.flashlightTextureSamples());
  expect(samples.litFront).toBeLessThan(samples.offFront * 0.2);
  expect(samples.litBehind).toBe(samples.offBehind);
  expect(samples.litBeyond).toBe(samples.offBeyond);
  expect(samples.litOutsideAngle).toBe(samples.offOutsideAngle);
  await place(page, { x: 24, y: 350 });
  await page.keyboard.down('ArrowLeft');
  await page.keyboard.down('Shift');
  await page.evaluate(() => window.advanceGameFrames(1000 / 60, 60));
  await page.keyboard.up('Shift');
  await page.keyboard.up('ArrowLeft');
  const edge = await page.evaluate(() => ({ player: window.playerSnapshot()!, light: window.flashlightSnapshot()!, time: window.timeSnapshot()! }));
  expect(edge.player.body.left).toBeCloseTo(0, 4);
  expect(edge.player.camera.x).toBe(0);
  expect(edge.light.beam.x).toBeCloseTo(edge.player.x, 5);
  expect(edge.time.shadeX).toBeCloseTo(edge.player.x, 5);
  expect(edge.light.beam.visible).toBe(true);
  expect(edge.time.alpha).toBe(1);
  await page.keyboard.press('f');
  expect(await read(page)).toMatchObject({ on: false, shadeKey: 'day9-ambient-darkness' });
  expect((await page.evaluate(() => window.enemySnapshot()!)).sightRadius).toBe(220);
  expect(await page.locator('canvas').count()).toBe(1);
  expect(errors).toEqual([]);
});

test('low and empty HUD, exhaustion, recharge, game-over freeze and restart/remount restore one light and pickups', async ({ page }) => {
  const errors = await start(page);
  await page.keyboard.press('f');
  await page.evaluate(() => window.advanceGameFrames(235_000, 1));
  let state = await read(page);
  expect(state).toMatchObject({ on: true, low: true, warning: 'LOW BATTERY' });
  expect(state.charge).toBeCloseTo(17.75, 1);
  expect(state.barScale).toBeCloseTo(state.charge / 100, 5);
  await page.evaluate(() => window.advanceGameFrames(60_000, 1));
  expect(await read(page)).toMatchObject({ charge: 0, on: false, empty: true, warning: 'BATTERY EMPTY', level: 'BATTERY  0%', beam: { visible: false }, barScale: 0 });
  await page.keyboard.press('f');
  expect((await read(page)).on).toBe(false);
  await place(page, { x: 348, y: 275 });
  await page.keyboard.press('e');
  expect(await read(page)).toMatchObject({ charge: 35, on: false, empty: false, warning: '' });
  // Advance close to a lethal survival boundary while off, then switch on.
  await place(page, { x: 640, y: 360 });
  await page.evaluate(() => window.advanceGameFrames(134_000, 1));
  await page.keyboard.press('f');
  expect((await read(page)).on).toBe(true);
  await page.evaluate(() => window.advanceGameFrames(30_000, 1));
  await expect.poll(() => page.evaluate(() => window.survivalSnapshot()!.gameOverCount)).toBe(1);
  state = await read(page);
  expect(state).toMatchObject({ paused: true, on: false, beam: { visible: false } });
  expect(state.charge).toBeGreaterThan(0);
  await page.keyboard.press('f');
  await page.keyboard.press('e');
  await page.evaluate(() => window.advanceGameFrames(100_000, 1));
  expect(await read(page)).toEqual(state);
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => window.flashlightSnapshot()?.paused)).toBe(false);
  expect(await read(page)).toMatchObject({ charge: 100, on: false, beamCount: 1 });
  expect((await page.evaluate(() => window.interactionSnapshot()!)).pickupIds).toEqual(STREET_PICKUPS.map(p => p.id).sort());
  await page.keyboard.press('Escape');
  await expect.poll(() => page.evaluate(() => window.lifecycleSnapshot().activeScenes)).toEqual(['MenuScene']);
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => window.flashlightSnapshot()?.charge)).toBe(100);
  await page.keyboard.press('f');
  expect((await read(page)).on).toBe(true);
  await page.getByRole('button', { name: 'Unmount game', exact: true }).click();
  await expect(page.locator('canvas')).toHaveCount(0);
  await page.getByRole('button', { name: 'Mount game', exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.lifecycleSnapshot().activeScenes)).toEqual(['MenuScene']);
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => window.flashlightSnapshot()?.charge)).toBe(100);
  await page.keyboard.press('f');
  expect(await read(page)).toMatchObject({ on: true, beamCount: 1 });
  expect(await page.locator('canvas').count()).toBe(1);
  expect((await page.evaluate(() => window.lifecycleSnapshot())).peakActive).toBe(1);
  expect(errors).toEqual([]);
});
