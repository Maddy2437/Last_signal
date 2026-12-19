import { expect, test } from '@playwright/test';
import { InventorySystem } from '../../src/game/systems/InventorySystem';
import { InteractionSystem } from '../../src/game/systems/InteractionSystem';
import type { Interactable } from '../../src/game/objects/Interactable';
import { STREET_PICKUPS, INTERACTION_RADIUS } from '../../src/game/config/itemConfig';
import { STREET_OBSTACLES } from '../../src/game/config/streetLayout';
import { WORLD_CONFIG } from '../../src/game/config/worldConfig';

test('inventory is atomic, fills stacks before slots, preserves item identity, and exposes detached data', () => {
  const inventory = new InventorySystem(3);
  expect(inventory.tryAdd('canned-food', 2)).toBe(true);
  expect(inventory.tryAdd('canned-food', 3)).toBe(true);
  expect(inventory.tryAdd('water-bottle', 1)).toBe(true);
  const full = {
    capacity: 3,
    stacks: [
      { itemId: 'canned-food', quantity: 3 },
      { itemId: 'canned-food', quantity: 2 },
      { itemId: 'water-bottle', quantity: 1 },
    ],
  };
  expect(inventory.snapshot()).toEqual(full);
  expect(inventory.tryAdd('canned-food', 2)).toBe(false); // only one unit fits; no partial mutation
  expect(inventory.tryAdd('medical-supplies')).toBe(false);
  expect(inventory.tryAdd('water-bottle', -1)).toBe(false);
  expect(inventory.tryAdd('water-bottle', 1.5)).toBe(false);
  expect(inventory.snapshot()).toEqual(full);
  expect(inventory.tryAdd('canned-food')).toBe(true); // existing stack has room despite full slot count
  expect(inventory.tryAdd('water-bottle')).toBe(true);
  const snapshot = inventory.snapshot();
  expect(snapshot.stacks.map(stack => stack.quantity)).toEqual([3, 3, 2]);
  expect(JSON.parse(JSON.stringify(snapshot))).toEqual(snapshot);
  expect(snapshot.stacks).not.toBe(inventory.snapshot().stacks);
  expect(snapshot.stacks[0]).not.toBe(inventory.snapshot().stacks[0]);
  expect(new InventorySystem(0).tryAdd('canned-food')).toBe(false);
  expect(() => new InventorySystem(-1)).toThrow();
});

test('interaction selection checks inclusive range, availability, reachability, ties and unregistering', () => {
  const visited: string[] = [];
  function object(id: string, x: number, y: number) {
    const target = {
      id, x, y, available: true as boolean, prompt: id,
      interact() {
        visited.push(id);
        target.available = false;
        return { status: 'success' as const, message: id };
      },
    } satisfies Interactable;
    return target;
  }
  const system = new InteractionSystem(10, (_from, to) => to.y !== 1);
  const a = object('a', 10, 0);
  const b = object('b', -10, 0);
  const blocked = object('blocked', 0, 1);
  const far = object('far', 11, 0);
  const unavailable = object('unavailable', 0, 0);
  unavailable.available = false;
  for (const target of [b, a, blocked, far, unavailable]) system.register(target);
  expect(() => system.register(a)).toThrow();
  expect(system.nearest({ x: 0, y: 0 })).toBe(a);
  expect(system.interact({ x: 0, y: 0 })?.message).toBe('a');
  expect(system.nearest({ x: 0, y: 0 })).toBe(b);
  system.unregister('b');
  expect(system.interact({ x: 0, y: 0 })).toBeUndefined();
  expect(visited).toEqual(['a']);
  expect(system.nearest({ x: 1, y: 0 })).toBe(far);
  system.clear();
  expect(system.nearest({ x: 1, y: 0 })).toBeUndefined();
});

test('all pickup placements have unique IDs, lie in the world, and have clear player-sized approaches', () => {
  expect(new Set(STREET_PICKUPS.map(o => o.id)).size).toBe(STREET_PICKUPS.length);
  const half = WORLD_CONFIG.player.bodySize / 2;
  for (const item of STREET_PICKUPS) {
    expect(item.x).toBeGreaterThanOrEqual(half);
    expect(item.x).toBeLessThanOrEqual(WORLD_CONFIG.width - half);
    expect(item.y).toBeGreaterThanOrEqual(half);
    expect(item.y).toBeLessThanOrEqual(WORLD_CONFIG.height - half);
    expect(Math.hypot(item.x - WORLD_CONFIG.spawn.x, item.y - WORLD_CONFIG.spawn.y)).toBeGreaterThan(INTERACTION_RADIUS);
    expect(STREET_OBSTACLES.some(o => item.x + half > o.x && item.x - half < o.x + o.width &&
      item.y + half > o.y && item.y - half < o.y + o.height)).toBe(false);
  }
});
