import { expect, test } from '@playwright/test';
import { FLASHLIGHT_CONFIG as config } from '../../src/game/config/flashlightConfig';
import { FlashlightSystem } from '../../src/game/systems/FlashlightSystem';
import { STREET_PICKUPS, ITEM_IDS, ITEM_DEFINITIONS } from '../../src/game/config/itemConfig';
import { SurvivalSystem } from '../../src/game/systems/SurvivalSystem';

test('flashlight starts off and full, toggles, and drains only during valid active elapsed time', () => {
  const light = new FlashlightSystem();
  expect(light.snapshot()).toEqual({ charge: 100, percentage: 100, on: false, low: false, empty: false, paused: false });
  light.advance(100_000);
  expect(light.charge).toBe(100);
  expect(light.toggle()).toBe(true);
  for (const invalid of [NaN, Infinity, -Infinity, -10, 0]) light.advance(invalid);
  expect(light.charge).toBe(100);
  light.advance(10_000);
  expect(light.charge).toBe(96.5);
  expect(light.toggle()).toBe(false);
  light.advance(100_000);
  expect(light.charge).toBe(96.5);
});

test('equal elapsed simulation at 30 and 60 FPS matches one large delta including exact exhaustion', () => {
  for (const elapsed of [100_000, 235_000, 100 / config.drainPerSecond * 1000, 1_000_000]) {
    const reference = new FlashlightSystem();
    reference.toggle();
    reference.advance(elapsed);
    for (const fps of [30, 60]) {
      const light = new FlashlightSystem();
      light.toggle();
      const count = Math.round(elapsed * fps / 1000);
      for (let i = 0; i < count; i++) light.advance(elapsed / count);
      expect(light.charge).toBeCloseTo(reference.charge, 8);
      expect(light.on).toBe(reference.on);
      expect(light.empty).toBe(reference.empty);
      expect(light.low).toBe(reference.low);
    }
  }
});

test('low warning is below 20 percent, zero clamps and refuses activation until recharged', () => {
  const light = new FlashlightSystem({ ...config, initialCharge: 20 });
  expect(light.low).toBe(false);
  light.toggle();
  light.advance(1_000);
  expect(light.low).toBe(true);
  expect(light.toggle()).toBe(false);
  expect(light.toggle()).toBe(true);
  light.advance(1_000_000);
  expect(light.snapshot()).toMatchObject({ charge: 0, on: false, low: false, empty: true });
  expect(light.toggle()).toBe(false);
  expect(light.recharge()).toBe(35);
  expect(light.on).toBe(false);
  expect(light.toggle()).toBe(true);
});

test('recharge while on preserves toggle state, caps charge and rejects full pickups', () => {
  const light = new FlashlightSystem({ ...config, initialCharge: 40 });
  light.toggle();
  expect(light.recharge()).toBe(35);
  expect(light.charge).toBe(75);
  expect(light.on).toBe(true);
  expect(light.recharge()).toBe(25);
  expect(light.charge).toBe(100);
  expect(light.recharge()).toBe(0);
  expect(light.on).toBe(true);
});

test('only alive elapsed time is consumed at death and a paused flashlight cannot update or recharge', () => {
  const light = new FlashlightSystem();
  const survival = new SurvivalSystem();
  survival.advance(430_000);
  light.toggle();
  const aliveTime = survival.advance(100_000);
  light.advance(aliveTime);
  expect(aliveTime).toBeCloseTo(10000 / 3, 6);
  expect(light.charge).toBeCloseTo(100 - config.drainPerSecond * aliveTime / 1000, 8);
  light.pause();
  const frozen = light.snapshot();
  expect(frozen).toMatchObject({ on: false, paused: true });
  light.advance(survival.advance(100_000));
  light.advance(100_000);
  expect(light.toggle()).toBe(false);
  expect(light.recharge()).toBe(0);
  expect(light.snapshot()).toEqual(frozen);
  expect(new FlashlightSystem().charge).toBe(100);
});

test('configuration is validated and three battery pickups do not expand pack item types', () => {
  expect(() => new FlashlightSystem({ ...config, initialCharge: 101 })).toThrow();
  expect(() => new FlashlightSystem({ ...config, initialCharge: -1 })).toThrow();
  expect(() => new FlashlightSystem({ ...config, drainPerSecond: 0 })).toThrow();
  expect(() => new FlashlightSystem({ ...config, maxCharge: NaN })).toThrow();
  expect(() => new FlashlightSystem({ ...config, rechargeAmount: -1 })).toThrow();
  expect(() => new FlashlightSystem({ ...config, lowThreshold: 101 })).toThrow();
  expect(STREET_PICKUPS.filter(p => p.itemId === 'battery')).toHaveLength(3);
  expect(STREET_PICKUPS.filter(p => p.itemId !== 'battery')).toHaveLength(11);
  expect(ITEM_IDS).toEqual(['canned-food', 'water-bottle', 'medical-supplies']);
  expect(ITEM_DEFINITIONS.battery.category).toBe('battery');
});
