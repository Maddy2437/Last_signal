import { test, expect, type Page } from '@playwright/test';
import { INTRO_SEEN_KEY } from '../../src/game/cinematic/IntroPreferences';
import { STORYBOARD, INTRO_DURATION } from '../../src/game/cinematic/storyboard';
import { AUDIO_STORAGE_KEY } from '../../src/game/audio/AudioPreferences';
import { SAVE_CONFIG } from '../../src/game/config/saveConfig';
import { SHELTER_CONFIG } from '../../src/game/config/shelterConfig';

const named = (page: Page, name: string) => page.locator('[data-ui-text="' + name + '"]');
const active = (page: Page) => page.evaluate(() => window.lifecycleSnapshot().activeScenes);
const state = (page: Page) => page.evaluate(() => window.introSnapshot());
const seen = (page: Page) => page.evaluate(key => localStorage.getItem(key), INTRO_SEEN_KEY);
const slot = (page: Page) => page.evaluate(key => localStorage.getItem(key), SAVE_CONFIG.key);
async function mount(page: Page) {
  await page.goto('/tests/browser/fixture.html');
  await page.getByRole('button', { name: 'Mount game', exact: true }).click();
}
async function intro(page: Page) {
  await mount(page);
  await expect.poll(() => active(page)).toEqual(['IntroScene']);
  await expect(named(page, 'intro-heading')).toBeVisible();
}
async function advanceTo(page: Page, elapsed: number) {
  await page.evaluate(target => {
    const current = window.introSnapshot();
    if (!current) throw new Error('No intro.');
    const remaining = target - current.elapsed;
    if (remaining > 0) window.advanceIntroFrames(remaining, 1);
  }, elapsed);
}
async function menu(page: Page) {
  await expect.poll(() => active(page)).toEqual(['MenuScene']);
  await expect(page.locator('canvas')).toHaveCount(1);
  await expect(page.locator('[data-ui-layer="MenuScene"]')).toHaveCount(1);
  await expect(page.locator('[data-ui-layer="IntroScene"]')).toHaveCount(0);
}
async function click(page: Page, x: number, y: number) {
  const box = (await page.locator('canvas').boundingBox())!;
  await page.mouse.click(box.x + x / 640 * box.width, box.y + y / 360 * box.height);
}
function errors(page: Page) {
  const log: string[] = [];
  page.on('pageerror', e => log.push(e.message));
  page.on('console', e => { if (e.type() === 'error') log.push(e.text()); });
  page.on('requestfailed', e => log.push(e.url()));
  page.on('response', e => { if (e.status() >= 400) log.push(e.url()); });
  return log;
}
async function spyAudio(page: Page, volume = 0.27, muted = false) {
  await page.addInitScript(({ key, volume, muted }) => {
    localStorage.setItem(key, JSON.stringify({ volume, muted }));
    const Original = window.AudioContext;
    const contexts: AudioContext[] = [];
    window.AudioContext = class extends Original { constructor() { super(); contexts.push(this); } };
    Object.defineProperty(window, 'introContexts', { get: () => contexts.map(c => c.state) });
  }, { key: AUDIO_STORAGE_KEY, volume, muted });
}
const contexts = (page: Page) => page.evaluate(() => Reflect.get(window, 'introContexts') as string[]);

test('first visit plays six ordered shots with exact timeline, original transmission, title, native typography and completion persistence', async ({ page }) => {
  const failures = errors(page);
  await spyAudio(page);
  await intro(page);
  expect(await seen(page)).toBeNull();
  expect(await contexts(page)).toEqual([]); // No autoplay bypass.
  await page.keyboard.press('a');
  await expect.poll(() => contexts(page)).toEqual(['running']);
  let start = 0;
  for (const [i, shot] of STORYBOARD.entries()) {
    await advanceTo(page, start + 600);
    await expect.poll(() => state(page).then(s => s?.shot)).toBe(shot.id);
    await expect(named(page, 'intro-heading')).toHaveText(shot.heading);
    await expect(named(page, 'intro-narrative')).toHaveText(shot.fragments[0].text);
    await expect(named(page, 'intro-skip-label')).toBeVisible();
    for (const fragment of shot.fragments.slice(1)) {
      await advanceTo(page, start + fragment.at + 240);
      await expect(named(page, 'intro-heading')).toHaveText(fragment.heading ?? shot.heading);
      if (fragment.text) await expect(named(page, 'intro-narrative')).toHaveText(fragment.text);
      else await expect(named(page, 'intro-narrative')).toBeHidden();
    }
    if (i < STORYBOARD.length - 1) {
      await advanceTo(page, start + shot.duration - 180);
      expect((await state(page))?.shot).toBe(shot.id);
      expect(await seen(page)).toBeNull();
    }
    start += shot.duration;
  }
  expect(INTRO_DURATION).toBe(35500);
  await advanceTo(page, INTRO_DURATION);
  await expect.poll(() => seen(page)).toBe('1');
  await menu(page);
  await expect.poll(() => contexts(page)).toEqual(['closed']);
  expect(await slot(page)).toBeNull();
  expect((await page.evaluate(() => window.lifecycleSnapshot())).sceneEntries).toEqual(['BootScene', 'PreloadScene', 'IntroScene', 'MenuScene']);
  expect((await page.evaluate(() => window.lifecycleSnapshot())).peakActive).toBe(1);
  await mount(page);
  await menu(page);
  await page.keyboard.press('Enter');
  await expect.poll(() => active(page)).toEqual(['WorldScene']);
  expect(await page.locator('[data-ui-layer="IntroScene"]').count()).toBe(0);
  expect(failures).toEqual([]);
});

for (const [i, shot] of STORYBOARD.entries()) {
  test('skip from ' + shot.id + ' through ' + (i % 3 === 0 ? 'Space' : i % 3 === 1 ? 'Enter' : 'pointer') + ' is idempotent', async ({ page }) => {
    await intro(page);
    const start = STORYBOARD.slice(0, i).reduce((sum, item) => sum + item.duration, 0);
    await advanceTo(page, start + 600);
    await expect.poll(() => state(page).then(s => s?.shot)).toBe(shot.id);
    if (i % 3 === 2) await click(page, 518, 342);
    else await page.keyboard.press(i % 3 === 0 ? 'Space' : 'Enter');
    // Multiple distinct actions while fade is underway must not enter World.
    await page.keyboard.press('Space');
    await page.keyboard.press('Escape');
    await menu(page);
    expect(await seen(page)).toBe('1');
    expect(await slot(page)).toBeNull();
    expect((await page.evaluate(() => window.lifecycleSnapshot())).sceneEntries).toEqual(['BootScene', 'PreloadScene', 'IntroScene', 'MenuScene']);
  });
}

test('mute, master volume, replay and skip/unmount close actual audio contexts without changing checkpoints', async ({ page }) => {
  await spyAudio(page, 0.27, true);
  await intro(page);
  await page.keyboard.press('a');
  await expect.poll(() => contexts(page)).toEqual(['running']);
  await expect.poll(() => state(page).then(s => s?.audio?.masterGain)).toBeCloseTo(0, 3);
  await page.keyboard.press('m');
  await expect.poll(() => state(page).then(s => s?.audio?.masterGain)).toBeCloseTo(0.27, 2);
  await advanceTo(page, 23000);
  await expect.poll(() => state(page).then(s => s?.audio?.bed)).toBe('radio');
  await page.keyboard.press('Space');
  await menu(page);
  await expect.poll(() => contexts(page)).toEqual(['closed']);
  await page.keyboard.press('p');
  await expect.poll(() => active(page)).toEqual(['IntroScene']);
  await expect(named(page, 'intro-heading')).toHaveText('2047');
  await page.keyboard.press('a');
  await expect.poll(() => contexts(page)).toEqual(['closed', 'running']);
  await page.getByRole('button', { name: 'Unmount game', exact: true }).click();
  await expect(page.locator('canvas')).toHaveCount(0);
  await expect(page.locator('[data-ui-layer]')).toHaveCount(0);
  await expect.poll(() => contexts(page)).toEqual(['closed', 'closed']);
  expect(await slot(page)).toBeNull();
});

test('refresh before completion does not mark seen; skip persists; pointer replay and Continue preserve valid save', async ({ page }) => {
  await intro(page);
  await advanceTo(page, 6000);
  expect(await seen(page)).toBeNull();
  await page.reload();
  await page.getByRole('button', { name: 'Mount game', exact: true }).click();
  await expect.poll(() => active(page)).toEqual(['IntroScene']);
  expect(await seen(page)).toBeNull();
  expect(await page.locator('canvas').count()).toBe(1);
  await page.keyboard.press('Space'); await menu(page);
  await click(page, 320, 333);
  await expect.poll(() => active(page)).toEqual(['IntroScene']);
  await page.keyboard.press('Escape'); await menu(page);
  await page.keyboard.press('Enter');
  await expect.poll(() => active(page)).toEqual(['WorldScene']);
  await page.evaluate(pos => { window.placePlayerForEnemyTest(pos); window.advanceGameFrames(1000 / 60, 1); }, SHELTER_CONFIG.entrance);
  await page.keyboard.press('e');
  await expect.poll(() => page.evaluate(() => window.shelterSnapshot()?.protected)).toBe(true);
  await page.keyboard.press('g');
  await expect.poll(() => slot(page)).not.toBeNull();
  const saved = await slot(page);
  // Simulate a returning Day 14 player with an existing save but no intro pref.
  await page.evaluate(key => localStorage.removeItem(key), INTRO_SEEN_KEY);
  await mount(page); await menu(page);
  expect(await seen(page)).toBeNull();
  await page.keyboard.press('c');
  await expect.poll(() => active(page)).toEqual(['WorldScene']);
  expect(await slot(page)).toBe(saved);
  expect(await page.evaluate(() => window.shelterSnapshot()?.protected)).toBe(true);
  await page.keyboard.press('Escape'); await menu(page);
  await page.keyboard.press('p');
  await expect.poll(() => active(page)).toEqual(['IntroScene']);
  await page.keyboard.press('Space'); await menu(page);
  expect(await slot(page)).toBe(saved);
  expect(await seen(page)).toBe('1');
});

const sizes = [[1920, 1080], [1600, 900], [1366, 768], [1280, 720], [1024, 768], [1440, 900]] as const;
for (const deviceScaleFactor of [1, 2]) {
  test.describe('intro native typography DPR ' + deviceScaleFactor, () => {
    test.use({ deviceScaleFactor });
    test('six viewport sizes and six shots keep one 16:9 canvas and all visible copy in bounds', async ({ page }) => {
      await intro(page);
      let start = 0;
      for (const shot of STORYBOARD) {
        await advanceTo(page, start + 800);
        await expect(named(page, 'intro-heading')).toHaveText(shot.heading);
        for (const [width, height] of sizes) {
          await page.setViewportSize({ width, height });
          await expect.poll(() => page.evaluate(() => {
            const canvas = document.querySelector('canvas')!;
            const overlay = document.querySelector<HTMLElement>('[data-ui-layer="IntroScene"]')!;
            const c = canvas.getBoundingClientRect(), o = overlay.getBoundingClientRect();
            return { difference: Math.max(Math.abs(c.x - o.x), Math.abs(c.y - o.y), Math.abs(c.width - o.width), Math.abs(c.height - o.height)),
              outside: [...overlay.querySelectorAll<HTMLElement>('[data-ui-text]:not([hidden])')].filter(node => {
                const r = node.getBoundingClientRect();
                return r.left < o.left - 1 || r.right > o.right + 1 || r.top < o.top - 1 || r.bottom > o.bottom + 1;
              }).map(n => n.textContent),
              width: canvas.width, height: canvas.height, count: document.querySelectorAll('canvas').length, dpr: devicePixelRatio };
          })).toEqual({ difference: 0, outside: [], width: 640, height: 360, count: 1, dpr: deviceScaleFactor });
        }
        start += shot.duration;
      }
      await page.keyboard.press('Space'); await menu(page);
    });
  });
}

test('unavailable Web Audio is optional and an explicitly skipped intro does not mutate gameplay storage', async ({ page }) => {
  await page.addInitScript(() => {
    const Original = window.AudioContext;
    window.AudioContext = new Proxy(Original, { construct() { throw new Error('Audio disabled'); } });
  });
  await intro(page);
  await page.keyboard.press('a');
  await expect.poll(() => state(page).then(s => s?.audio?.unavailable)).toBe(true);
  await page.keyboard.press('Space'); await menu(page);
  expect(await seen(page)).toBe('1');
  expect(await slot(page)).toBeNull();
});

test('opening can be skipped while optional artwork is still loading', async ({ page }) => {
  let release: () => void = () => {};
  const blocked = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/cinematic/*.webp', async route => {
    await blocked;
    await route.continue().catch(() => {});
  });
  try {
    await mount(page);
    await expect(named(page, 'intro-loading-skip')).toBeVisible();
    await page.keyboard.press('Space');
    await menu(page);
    expect(await seen(page)).toBe('1');
    expect(await slot(page)).toBeNull();
  } finally { release(); }
});

test('cinematic plates move, warm lights extinguish, rain moves and the distant silhouette changes actual texture frames', async ({ page }) => {
  await intro(page);
  const visual = () => page.evaluate(() => window.introVisualSnapshot());
  await advanceTo(page, 700);
  const start = await visual();
  expect(start.backdrop?.texture).toBe('cinematic-city');
  await advanceTo(page, 3600);
  const moving = await visual();
  expect(moving.backdrop!.width).toBeGreaterThan(start.backdrop!.width);
  expect(moving.traffic!.x).not.toBe(start.traffic!.x);
  await advanceTo(page, 6600);
  const dark = await visual();
  expect(dark.blackout).toMatchObject({ texture: 'cinematic-blackout', alpha: 1 });
  expect(dark.traffic?.alpha).toBe(0);
  await expect(named(page, 'intro-event')).toHaveText('THE SILENCE');
  await advanceTo(page, 11800);
  const street = await visual();
  expect(street.wanderer?.visible).toBe(true);
  expect(street.backdrop?.texture).toBe('cinematic-street');
  await advanceTo(page, 12300);
  const walked = await visual();
  expect(walked.wanderer!.x).toBeGreaterThan(street.wanderer!.x);
  expect(walked.wanderer!.texture).not.toBe(street.wanderer!.texture);
  expect(walked.rain!.y).not.toBe(street.rain!.y);
  await advanceTo(page, 16600);
  const garage = await visual();
  await advanceTo(page, 21100);
  expect((await visual()).backdrop!.width).toBeGreaterThan(garage.backdrop!.width);
  await advanceTo(page, 23600);
  await expect(named(page, 'intro-frequency')).toHaveText('96.7 MHz');
  expect(await seen(page)).toBeNull();
  await page.keyboard.press('Space'); await menu(page);
});
