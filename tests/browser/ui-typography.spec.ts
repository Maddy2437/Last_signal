import { test, expect, type Page } from '@playwright/test';
import { SHELTER_CONFIG } from '../../src/game/config/shelterConfig';

const layer = '[data-ui-layer]';
const named = (page: Page, name: string) => page.locator(`[data-ui-text="${name}"]`);
const sizes = [[1920, 1080], [1600, 900], [1366, 768], [1280, 720], [1024, 768], [1440, 900]] as const;

for (const deviceScaleFactor of [1, 2]) {
  test.describe(`native typography DPR ${deviceScaleFactor}`, () => {
    test.use({ deviceScaleFactor });
    test('fits the real canvas at all six desktop sizes; title and live HUD are native-resolution text', async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', e => errors.push(e.message));
      page.on('console', e => { if (e.type() === 'error') errors.push(e.text()); });
      page.on('requestfailed', r => errors.push(r.url()));
      await page.goto('/');
      await expect(page.locator(layer)).toHaveCount(1);
      await expect(page.locator('[data-ui-text]').filter({ hasText: /^LAST SIGNAL$/ })).toBeVisible();
      await page.keyboard.press('Enter');
      await expect(named(page, 'game-clock')).toBeVisible();
      for (const [width, height] of sizes) {
        await page.setViewportSize({ width, height });
        await expect.poll(async () => page.evaluate(() => {
          const canvas = document.querySelector('canvas')!;
          const overlay = document.querySelector<HTMLElement>('[data-ui-layer]')!;
          const c = canvas.getBoundingClientRect(), o = overlay.getBoundingClientRect();
          const font = getComputedStyle(document.querySelector('[data-ui-text="survival-value:health"]')!);
          return { difference: Math.max(Math.abs(c.x - o.x), Math.abs(c.y - o.y), Math.abs(c.width - o.width), Math.abs(c.height - o.height)),
            fontDelta: Math.abs(parseFloat(font.fontSize) - 11 * c.width / 640),
            outside: [...overlay.querySelectorAll<HTMLElement>('[data-ui-text]:not([hidden])')].filter(n => {
              const b = n.getBoundingClientRect();
              return b.left < o.left - 1 || b.right > o.right + 1 || b.top < o.top - 1 || b.bottom > o.bottom + 1;
            }).map(n => n.textContent), dpr: devicePixelRatio, width: canvas.width, height: canvas.height,
            pointer: getComputedStyle(overlay).pointerEvents, imageRendering: getComputedStyle(canvas).imageRendering };
        })).toMatchObject({ difference: 0, fontDelta: expect.closeTo(0, 2), outside: [], dpr: deviceScaleFactor, width: 640, height: 360, pointer: 'none', imageRendering: 'pixelated' });
        await expect(page.locator('canvas')).toHaveCount(1);
        await expect(named(page, 'survival-value:health')).toBeVisible();
      }
      expect(errors).toEqual([]);
    });
  });
}

test('typography tracks settings, shelter and receiver; modal occlusion and remount clean up exactly one layer', async ({ page }) => {
  await page.goto('/tests/browser/fixture.html');
  await page.getByRole('button', { name: 'Mount game', exact: true }).click();
  const title = page.locator('[data-ui-text]').filter({ hasText: /^LAST SIGNAL$/ });
  await expect(title).toBeVisible();
  await page.keyboard.press('o');
  await expect(named(page, 'settings-volume')).toBeVisible();
  await expect(title).toBeHidden();
  await page.keyboard.press('ArrowLeft');
  await expect(named(page, 'settings-volume')).toHaveText('MASTER VOLUME 45%');
  await page.keyboard.press('Escape');
  await expect(title).toBeVisible();
  await expect(named(page, 'settings-volume')).toHaveCount(0);
  // Use a real Phaser pointer hit through the non-interactive text plane.
  const canvas = (await page.locator('canvas').boundingBox())!;
  await page.mouse.click(canvas.x + canvas.width / 2, canvas.y + canvas.height * 242 / 360);
  await expect(named(page, 'game-clock')).toBeVisible();
  await expect(page.locator(layer)).toHaveCount(1);
  await page.evaluate(pos => {
    window.placePlayerForEnemyTest(pos);
    window.advanceGameFrames(1000 / 60, 1);
  }, SHELTER_CONFIG.entrance);
  await expect(named(page, 'interaction-prompt')).toHaveText('[E] ENTER SAFEHOUSE');
  await expect(named(page, 'interaction-prompt').locator('.game-ui-key')).toHaveText('[E]');
  await page.keyboard.press('e');
  await expect(named(page, 'save-prompt')).toHaveText('G  SAVE GAME');
  await expect(named(page, 'save-prompt').locator('.game-ui-key')).toHaveText('G');
  await page.keyboard.press('q');
  await expect(named(page, 'radio-message')).toBeVisible();
  await expect(named(page, 'radio-frequency')).toHaveText('90.0 MHz');
  await page.keyboard.press('f');
  await page.keyboard.press('ArrowRight');
  await expect(named(page, 'radio-frequency')).toHaveText('90.1 MHz');
  await expect(named(page, 'radio-message')).toContainText('Tune through the static');
  await page.keyboard.press('Escape');
  await expect(named(page, 'radio-message')).toBeHidden();
  await page.evaluate(() => window.advanceGameFrames(1e6, 1));
  await expect(named(page, 'game-over-title')).toBeVisible();
  await expect(named(page, 'game-clock')).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(title).toBeVisible();
  await page.getByRole('button', { name: 'Unmount game', exact: true }).click();
  await expect(page.locator(layer)).toHaveCount(0);
  await expect(page.locator('canvas')).toHaveCount(0);
  await page.getByRole('button', { name: 'Mount game', exact: true }).click();
  await expect(title).toBeVisible();
  await expect(page.locator(layer)).toHaveCount(1);
  await expect(page.locator('canvas')).toHaveCount(1);
});
