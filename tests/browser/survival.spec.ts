import { expect, test } from '@playwright/test';
import { SURVIVAL_CONFIG, type SurvivalConfig } from '../../src/game/config/survivalConfig';
import { SurvivalSystem } from '../../src/game/systems/SurvivalSystem';
import { InventorySystem } from '../../src/game/systems/InventorySystem';
import { consumeResource } from '../../src/game/systems/ResourceConsumption';
import { ITEM_IDS } from '../../src/game/config/itemConfig';

function configured(initial: SurvivalConfig['initial'], overrides: Partial<SurvivalConfig> = {}) {
  return new SurvivalSystem({ ...SURVIVAL_CONFIG, initial, ...overrides });
}

test('survival initializes, uses elapsed seconds rather than frame count, and returns detached state', () => {
  const at60 = new SurvivalSystem();
  expect(at60.snapshot()).toEqual({ health: 100, hunger: 100, thirst: 100 });
  expect(at60.alive).toBe(true);
  const at30 = new SurvivalSystem();
  const once = new SurvivalSystem();
  for (let i = 0; i < 600; i++) at60.advance(1000 / 60);
  for (let i = 0; i < 300; i++) at30.advance(1000 / 30);
  once.advance(10_000);
  for (const system of [at60, at30, once]) {
    expect(system.value('health')).toBe(100);
    expect(system.value('hunger')).toBeCloseTo(98.5, 9);
    expect(system.value('thirst')).toBeCloseTo(97.5, 9);
  }
  const before = at60.snapshot();
  for (const delta of [0, -1, NaN, Infinity]) at60.advance(delta);
  expect(at60.snapshot()).toEqual(before);
  expect(at60.snapshot()).not.toBe(before);
  expect(JSON.parse(JSON.stringify(before))).toEqual(before);
});

test('starvation and dehydration apply only after their individual zero thresholds and sum when both are zero', () => {
  const starving = configured({ health: 100, hunger: 1, thirst: 100 }, { hungerPerSecond: 1 });
  starving.advance(1000);
  expect(starving.value('hunger')).toBe(0);
  expect(starving.value('health')).toBe(100);
  starving.advance(2500);
  expect(starving.value('health')).toBe(95);
  expect(starving.value('hunger')).toBe(0);
  const dehydrated = configured({ health: 100, hunger: 100, thirst: 1 }, { thirstPerSecond: 1 });
  dehydrated.advance(1500);
  expect(dehydrated.value('thirst')).toBe(0);
  expect(dehydrated.value('health')).toBeCloseTo(98.5, 9);
  const both = configured({ health: 100, hunger: 2, thirst: 1 }, { hungerPerSecond: 1, thirstPerSecond: 1 });
  both.advance(3000);
  expect(both.snapshot()).toEqual({ health: 92, hunger: 0, thirst: 0 });
  expect(both.isCritical('hunger')).toBe(true);
  expect(both.isCritical('thirst')).toBe(true);
});

test('large and partitioned steps agree across depletion and exact death; dead stats freeze and cannot be restored', () => {
  const initial = { health: 6, hunger: 20, thirst: 0 };
  const large = configured(initial);
  const split = configured(initial);
  large.advance(100_000);
  for (let i = 0; i < 300; i++) split.advance(1000 / 60);
  expect(large.snapshot()).toEqual({ health: 0, hunger: 19.7, thirst: 0 });
  expect(split.value('health')).toBe(0);
  expect(split.value('hunger')).toBeCloseTo(19.7, 9);
  expect(split.value('thirst')).toBe(0);
  expect(large.alive).toBe(false);
  large.advance(100_000);
  expect(large.restore('health', 100)).toBe(0);
  expect(large.restore('hunger', 100)).toBe(0);
  expect(large.snapshot()).toEqual({ health: 0, hunger: 19.7, thirst: 0 });

  // Both thresholds can occur in one long frame, including when death falls
  // after the second depletion threshold.
  const a = configured({ health: 10, hunger: 1, thirst: 2 }, { hungerPerSecond: 1, thirstPerSecond: 1 });
  const b = configured({ health: 10, hunger: 1, thirst: 2 }, { hungerPerSecond: 1, thirstPerSecond: 1 });
  a.advance(60_000);
  for (let i = 0; i < 600; i++) b.advance(100);
  expect(a.snapshot()).toEqual({ health: 0, hunger: 0, thirst: 0 });
  expect(b.snapshot()).toEqual(a.snapshot());
  const disabled = configured({ health: 5, hunger: 0, thirst: 100 }, {
    starvationDamagePerSecond: 0, thirstPerSecond: 0,
  });
  disabled.advance(60_000);
  expect(disabled.snapshot()).toEqual({ health: 5, hunger: 0, thirst: 100 });
});

// Compare equal elapsed simulation time, including real zero crossings, not
// just the pre-damage case. Discrete zero/alive states must agree exactly.
test('equal elapsed time at 30 Hz, 60 Hz and one large step matches depletion and damage through every threshold', () => {
  const scenarios = [
    { name: 'ordinary depletion', initial: SURVIVAL_CONFIG.initial, seconds: 10,
      expected: { health: 100, hunger: 98.5, thirst: 97.5 } },
    { name: 'exact default thirst threshold', initial: SURVIVAL_CONFIG.initial, seconds: 400,
      expected: { health: 100, hunger: 40, thirst: 0 } },
    { name: 'default thirst damage', initial: SURVIVAL_CONFIG.initial, seconds: 410,
      expected: { health: 70, hunger: 38.5, thirst: 0 } },
    { name: 'hunger only', initial: { health: 100, hunger: 0.75, thirst: 100 }, seconds: 10,
      expected: { health: 90, hunger: 0, thirst: 97.5 } },
    { name: 'thirst only', initial: { health: 100, hunger: 100, thirst: 1.25 }, seconds: 10,
      expected: { health: 85, hunger: 98.5, thirst: 0 } },
    { name: 'staggered depletion and combined damage', initial: { health: 100, hunger: 0.75, thirst: 0.5 }, seconds: 10,
      expected: { health: 66, hunger: 0, thirst: 0 } },
  ];

  for (const { name, initial, seconds, expected } of scenarios) {
    for (const fps of [30, 60, 0]) {
      const system = configured(initial);
      const frames = fps === 0 ? 1 : Math.round(seconds * fps);
      for (let i = 0; i < frames; i++) system.advance(seconds * 1000 / frames);
      const state = system.snapshot();
      for (const stat of ['health', 'hunger', 'thirst'] as const) {
        expect(Math.abs(state[stat] - expected[stat]), name + ' @ ' + fps + ' Hz: ' + stat).toBeLessThanOrEqual(1e-8);
        if (expected[stat] === 0) expect(state[stat], name + ': exact zero ' + stat).toBe(0);
      }
      expect(system.alive, name).toBe(true);
    }
  }
});

test('exact lethal boundaries are frame independent and huge steps freeze all stats at the same death instant', () => {
  const scenarios = [
    { name: 'default exact lethal boundary', initial: SURVIVAL_CONFIG.initial, seconds: 400 + 100 / 3,
      expected: { health: 0, hunger: 35, thirst: 0 } },
    { name: 'hunger only', initial: { health: 20, hunger: 0, thirst: 100 }, seconds: 10,
      expected: { health: 0, hunger: 0, thirst: 97.5 } },
    { name: 'thirst only', initial: { health: 30, hunger: 100, thirst: 0 }, seconds: 10,
      expected: { health: 0, hunger: 98.5, thirst: 0 } },
    { name: 'combined damage', initial: { health: 100, hunger: 0, thirst: 0 }, seconds: 20,
      expected: { health: 0, hunger: 0, thirst: 0 } },
    { name: 'death between thresholds', initial: { health: 6, hunger: 20, thirst: 0 }, seconds: 2,
      expected: { health: 0, hunger: 19.7, thirst: 0 } },
  ];

  for (const { name, initial, seconds, expected } of scenarios) {
    for (const fps of [30, 60, 0, -1]) {
      const system = configured(initial);
      if (fps === -1) {
        system.advance(Number.MAX_SAFE_INTEGER);
      } else {
        const frames = fps === 0 ? 1 : Math.round(seconds * fps);
        for (let i = 0; i < frames; i++) {
          if (i === frames - 1) expect(system.alive, name + ': before last step').toBe(true);
          system.advance(seconds * 1000 / frames);
        }
      }
      expect(system.alive, name + ' @ ' + fps + ' Hz').toBe(false);
      const ended = system.snapshot();
      expect(ended.health).toBe(0);
      for (const stat of ['health', 'hunger', 'thirst'] as const) {
        expect(Math.abs(ended[stat] - expected[stat]), name + ': ' + stat).toBeLessThanOrEqual(1e-8);
        if (expected[stat] === 0) expect(ended[stat]).toBe(0);
        expect(system.restore(stat, 100)).toBe(0);
      }
      for (const delta of [1000 / 60, 1000 / 30, 10_000, Number.MAX_SAFE_INTEGER]) system.advance(delta);
      expect(system.snapshot()).toEqual(ended);
    }
  }

  // A small positive amount is not itself a reason to deplete a stat or
  // end a run: with tiny rates, the loss-relative tolerance must be tiny too.
  const slow = configured({ health: 1e-9, hunger: 0, thirst: 1e-9 }, {
    starvationDamagePerSecond: 1e-12, thirstPerSecond: 1e-12,
  });
  slow.advance(1000);
  expect(slow.alive).toBe(true);
  expect(slow.value('health')).toBeCloseTo(9.99e-10, 15);
  expect(slow.value('thirst')).toBeCloseTo(9.99e-10, 15);
});

test('configurable maximums clamp all restoration and reject invalid bounds and rates', () => {
  const custom = configured({ health: 11, hunger: 5, thirst: 6 }, { maximum: { health: 20, hunger: 10, thirst: 8 } });
  expect(custom.restore('health', 35)).toBe(9);
  expect(custom.restore('hunger', 30)).toBe(5);
  expect(custom.restore('thirst', 40)).toBe(2);
  expect(custom.snapshot()).toEqual({ health: 20, hunger: 10, thirst: 8 });
  expect(custom.restore('health', -5)).toBe(0);
  expect(custom.restore('thirst', NaN)).toBe(0);
  expect(() => configured({ health: 101, hunger: 0, thirst: 0 })).toThrow();
  expect(() => configured({ health: 1, hunger: 0, thirst: 0 }, { thirstPerSecond: -1 })).toThrow();
});

test('resource consumption restores only its corresponding stat and removes exactly one unit atomically', () => {
  const inventory = new InventorySystem(3);
  for (const id of ITEM_IDS) expect(inventory.tryAdd(id, 2)).toBe(true);
  const survival = configured({ health: 40, hunger: 20, thirst: 30 });
  expect(consumeResource(inventory, survival, 'canned-food')).toMatchObject({ status: 'success', reason: 'consumed', restored: 30 });
  expect(survival.snapshot()).toEqual({ health: 40, hunger: 50, thirst: 30 });
  expect(consumeResource(inventory, survival, 'water-bottle').restored).toBe(40);
  expect(survival.snapshot()).toEqual({ health: 40, hunger: 50, thirst: 70 });
  expect(consumeResource(inventory, survival, 'medical-supplies').restored).toBe(35);
  expect(survival.snapshot()).toEqual({ health: 75, hunger: 50, thirst: 70 });
  expect(inventory.snapshot().stacks.map(stack => stack.quantity)).toEqual([1, 1, 1]);
  expect(consumeResource(inventory, survival, 'medical-supplies').restored).toBe(25);
  expect(survival.value('health')).toBe(100);
  expect(inventory.quantity('medical-supplies')).toBe(0);
  expect(inventory.snapshot().stacks).toHaveLength(2);
});

test('full, missing and dead resource attempts leave both models unchanged with typed feedback', () => {
  const inventory = new InventorySystem(3);
  for (const id of ITEM_IDS) inventory.tryAdd(id);
  const survival = new SurvivalSystem();
  const pack = inventory.snapshot();
  const stats = survival.snapshot();
  for (const id of ITEM_IDS) expect(consumeResource(inventory, survival, id)).toMatchObject({ status: 'blocked', reason: 'full', restored: 0 });
  expect(inventory.snapshot()).toEqual(pack);
  expect(survival.snapshot()).toEqual(stats);
  const empty = new InventorySystem(3);
  survival.advance(10_000);
  const depleted = survival.snapshot();
  expect(consumeResource(empty, survival, 'canned-food')).toMatchObject({ reason: 'missing', restored: 0 });
  expect(survival.snapshot()).toEqual(depleted);
  const dead = configured({ health: 0, hunger: 0, thirst: 0 });
  const ended = dead.snapshot();
  for (const id of ITEM_IDS) expect(consumeResource(inventory, dead, id)).toMatchObject({ reason: 'dead', restored: 0 });
  expect(inventory.snapshot()).toEqual(pack);
  expect(dead.snapshot()).toEqual(ended);
});

test('inventory removal is atomic across stacks, maintains other items and frees empty slots', () => {
  const inventory = new InventorySystem(3);
  expect(inventory.tryAdd('canned-food', 5)).toBe(true);
  expect(inventory.tryAdd('water-bottle', 2)).toBe(true);
  const before = inventory.snapshot();
  expect(inventory.tryRemove('canned-food', 6)).toBe(false);
  expect(inventory.tryRemove('canned-food', -1)).toBe(false);
  expect(inventory.tryRemove('canned-food', 1.5)).toBe(false);
  expect(inventory.tryRemove('medical-supplies')).toBe(false);
  expect(inventory.snapshot()).toEqual(before);
  expect(inventory.tryRemove('canned-food', 4)).toBe(true);
  expect(inventory.snapshot().stacks).toEqual([
    { itemId: 'canned-food', quantity: 1 }, { itemId: 'water-bottle', quantity: 2 },
  ]);
  expect(inventory.tryAdd('medical-supplies')).toBe(true);
});
