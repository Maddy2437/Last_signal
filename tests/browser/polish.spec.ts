import { test, expect } from '@playwright/test';
import { AUDIO_STORAGE_KEY } from '../../src/game/audio/AudioPreferences';

const fixture = '/tests/browser/fixture.html';
test('audio preferences clamp invalid storage, settings and credits are keyboard accessible, and settings persist separately from a checkpoint', async ({ page }) => {
  await page.addInitScript(({ key }) => {
    if (!sessionStorage.getItem('polish-init')) {
      localStorage.setItem(key, JSON.stringify({ volume: 4, muted: false }));
      localStorage.setItem('last-signal.save', '{untouched-checkpoint}');
      sessionStorage.setItem('polish-init', 'yes');
    }
  }, { key: AUDIO_STORAGE_KEY });
  await page.goto(fixture);
  await page.getByRole('button',{name:'Mount game',exact:true}).click();
  await expect.poll(() => page.evaluate(() => window.lifecycleSnapshot().activeScenes)).toEqual(['MenuScene']);
  await page.keyboard.press('o');
  await expect.poll(() => page.evaluate(() => window.polishSnapshot().volume)).toBe('MASTER VOLUME 100%');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('m');
  await expect.poll(() => page.evaluate(key => JSON.parse(localStorage.getItem(key)!), AUDIO_STORAGE_KEY)).toEqual({ volume: 0.9, muted: true });
  await page.keyboard.press('Enter');
  expect(await page.evaluate(() => window.lifecycleSnapshot().activeScenes)).toEqual(['MenuScene']);
  await page.keyboard.press('Escape');
  await page.keyboard.press('i');
  await expect.poll(() => page.evaluate(() => window.polishSnapshot().credits)).toBe(true);
  await page.keyboard.press('Escape');
  await page.reload();
  await page.getByRole('button',{name:'Mount game',exact:true}).click();
  await expect.poll(() => page.evaluate(() => window.lifecycleSnapshot().activeScenes)).toEqual(['MenuScene']);
  await page.keyboard.press('o');
  await expect.poll(() => page.evaluate(() => window.polishSnapshot().volume)).toBe('MASTER VOLUME 90%');
  expect(await page.evaluate(() => window.polishSnapshot().mute)).toBe('UNMUTE');
  expect(await page.evaluate(() => localStorage.getItem('last-signal.save'))).toBe('{untouched-checkpoint}');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => window.lifecycleSnapshot().activeScenes)).toEqual(['WorldScene']);
  expect(await page.evaluate(() => window.polishSnapshot().audio?.contextState)).toBeNull();
  await page.keyboard.press('m');
  await expect.poll(() => page.evaluate(() => window.polishSnapshot().audio?.masterGain)).toBeCloseTo(0.9, 1);
  expect(await page.evaluate(() => window.polishSnapshot().audio?.muted)).toBe(false);
});

test('native animation follows real movement and sprint while both 24px visual frames retain their original bodies; death freezes animation', async ({ page }) => {
  await page.goto(fixture);
  await page.getByRole('button',{name:'Mount game',exact:true}).click();
  await expect.poll(() => page.evaluate(() => window.lifecycleSnapshot().activeScenes)).toEqual(['MenuScene']);
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => window.polishSnapshot().player?.key)).toMatch(/^actor-player-idle/);
  const initial = await page.evaluate(() => window.polishSnapshot());
  expect(initial.player).toMatchObject({ width: 24, height: 24, bodyWidth: 24 });
  expect(initial.enemy).toMatchObject({ width: 24, height: 24, bodyWidth: 22 });
  await page.keyboard.down('a');
  await expect.poll(() => page.evaluate(() => window.polishSnapshot().player?.key)).toMatch(/^actor-player-walk/);
  await page.keyboard.down('Shift');
  await expect.poll(() => page.evaluate(() => window.polishSnapshot().player?.key)).toMatch(/^actor-player-sprint/);
  await page.keyboard.up('Shift'); await page.keyboard.up('a');
  await expect.poll(() => page.evaluate(() => window.polishSnapshot().player?.key)).toMatch(/^actor-player-idle/);
  await page.evaluate(() => {
    window.placePlayerForEnemyTest({ x: 910, y: 350 });
    for (let i = 0; i < 1000 && window.survivalSnapshot()!.state.health > 0; i++) window.advanceGameFrames(1000/60, 1);
  });
  expect(await page.evaluate(() => window.survivalSnapshot()?.state.health)).toBe(0);
  const ended = await page.evaluate(() => window.polishSnapshot());
  await page.waitForTimeout(900);
  const after = await page.evaluate(() => window.polishSnapshot());
  expect(after.player).toEqual(ended.player);
  expect(after.enemy).toEqual(ended.enemy);
  await expect.poll(() => page.evaluate(() => window.polishSnapshot().audio?.contextState)).toBeNull();
});

test('world audio uses actual gestures, bounded voices, live mute and cleanup across scene restart', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    const Original = window.AudioContext;
    const contexts: AudioContext[] = [];
    window.AudioContext = class extends Original { constructor() { super(); contexts.push(this); } };
    Object.defineProperty(window, 'polishContexts', { get: () => contexts.map(c => c.state) });
  });
  await page.goto(fixture);
  await page.getByRole('button',{name:'Mount game',exact:true}).click();
  await expect.poll(() => page.evaluate(() => window.lifecycleSnapshot().activeScenes)).toEqual(['MenuScene']);
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => window.polishSnapshot().player?.key)).toMatch(/^actor-player-idle/);
  const contexts = () => page.evaluate(() => Reflect.get(window, 'polishContexts') as string[]);
  expect(await contexts()).toEqual([]);
  await page.keyboard.down('a');
  await expect.poll(contexts).toEqual(['running']);
  await expect.poll(() => page.evaluate(() => window.polishSnapshot().audio?.wind)).toBe(true);
  await expect.poll(() => page.evaluate(() => window.polishSnapshot().audio?.voices ?? 0)).toBeGreaterThan(0);
  await page.keyboard.up('a');
  for (let i = 0; i < 15; i++) await page.keyboard.press('f');
  expect((await page.evaluate(() => window.polishSnapshot().audio?.voices))!).toBeLessThanOrEqual(8);
  await page.keyboard.press('m');
  await expect.poll(() => page.evaluate(() => window.polishSnapshot().audio?.masterGain)).toBeCloseTo(0, 2);
  await page.keyboard.press('Escape');
  await expect.poll(contexts).toEqual(['closed']);
  await expect.poll(() => page.evaluate(() => window.lifecycleSnapshot().activeScenes)).toEqual(['MenuScene']);
  expect(await page.locator('canvas').count()).toBe(1);
  expect(errors).toEqual([]);
});
