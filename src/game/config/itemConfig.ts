import type { SurvivalStat } from '@/game/config/survivalConfig';

/** Stable identifiers, plain data and provisional resource limits. */
export const ITEM_IDS = ['canned-food', 'water-bottle', 'medical-supplies'] as const;
// ITEM_IDS intentionally enumerates pack items and the three existing use keys.
export type InventoryItemId = (typeof ITEM_IDS)[number];
export type ItemId = InventoryItemId | 'battery';
export type ItemCategory = 'food' | 'water' | 'medical';

export interface ItemDefinition {
  readonly id: InventoryItemId;
  readonly name: string;
  readonly shortName: string;
  readonly description: string;
  readonly category: ItemCategory;
  readonly stackable: boolean;
  readonly maxStack: number;
  readonly useKey: 1 | 2 | 3;
  readonly restoration: { readonly stat: SurvivalStat; readonly amount: number };
}

export interface BatteryItemDefinition {
  readonly id: 'battery';
  readonly name: string;
  readonly shortName: string;
  readonly description: string;
  readonly category: 'battery';
}

export const ITEM_DEFINITIONS: Readonly<Record<InventoryItemId, ItemDefinition> & { battery: BatteryItemDefinition }> = {
  'canned-food': {
    id: 'canned-food', name: 'Canned Food', shortName: 'Food',
    description: 'An unopened tin of preserved food.', category: 'food',
    stackable: true, maxStack: 3, useKey: 1, restoration: { stat: 'hunger', amount: 30 },
  },
  'water-bottle': {
    id: 'water-bottle', name: 'Water Bottle', shortName: 'Water',
    description: 'A sealed bottle of drinking water.', category: 'water',
    stackable: true, maxStack: 2, useKey: 2, restoration: { stat: 'thirst', amount: 40 },
  },
  'medical-supplies': {
    id: 'medical-supplies', name: 'Medical Supplies', shortName: 'Med',
    description: 'A small packet of first-aid supplies.', category: 'medical',
    stackable: true, maxStack: 2, useKey: 3, restoration: { stat: 'health', amount: 35 },
  },
  battery: {
    id: 'battery', name: 'Battery', shortName: 'Battery',
    description: 'A spare cell that immediately recharges the flashlight.', category: 'battery',
  },
};

export const INVENTORY_CAPACITY = 3; // number of occupied stacks, not units
export const INTERACTION_RADIUS = 44; // world pixels, measured center to center

export interface PickupPlacement {
  readonly id: string;
  readonly itemId: ItemId;
  readonly x: number;
  readonly y: number;
}

/** Fixed, accessible outdoor placements; each pickup has a unique world ID. */
export const STREET_PICKUPS: readonly PickupPlacement[] = [
  { id: 'market-food', itemId: 'canned-food', x: 548, y: 265 },
  { id: 'residence-food', itemId: 'canned-food', x: 640, y: 268 },
  { id: 'residence-water', itemId: 'water-bottle', x: 680, y: 268 },
  { id: 'clinic-medical', itemId: 'medical-supplies', x: 178, y: 270 },
  { id: 'clinic-food', itemId: 'canned-food', x: 220, y: 268 },
  { id: 'west-water', itemId: 'water-bottle', x: 430, y: 450 },
  { id: 'service-medical', itemId: 'medical-supplies', x: 704, y: 452 },
  { id: 'diner-food', itemId: 'canned-food', x: 600, y: 454 },
  { id: 'garage-water', itemId: 'water-bottle', x: 1010, y: 266 },
  { id: 'garage-food', itemId: 'canned-food', x: 1060, y: 266 },
  { id: 'storage-medical', itemId: 'medical-supplies', x: 1040, y: 454 },
  { id: 'west-battery', itemId: 'battery', x: 348, y: 275 },
  { id: 'service-battery', itemId: 'battery', x: 782, y: 452 },
  { id: 'east-battery', itemId: 'battery', x: 1190, y: 450 },
];
