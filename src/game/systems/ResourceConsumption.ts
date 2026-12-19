import { ITEM_DEFINITIONS, type InventoryItemId } from '@/game/config/itemConfig';
import type { SurvivalStat } from '@/game/config/survivalConfig';
import type { InteractionResult } from '@/game/objects/Interactable';
import type { InventorySystem } from '@/game/systems/InventorySystem';
import type { SurvivalSystem } from '@/game/systems/SurvivalSystem';

export interface ConsumptionResult extends InteractionResult {
  readonly reason: 'consumed' | 'dead' | 'missing' | 'full';
  readonly restored: number;
}

const STAT_LABELS: Readonly<Record<SurvivalStat, string>> = {
  health: 'Health', hunger: 'Hunger', thirst: 'Thirst',
};

/** Synchronous transaction. Preflight both sides before committing either. */
export function consumeResource(inventory: InventorySystem, survival: SurvivalSystem, itemId: InventoryItemId): ConsumptionResult {
  const item = ITEM_DEFINITIONS[itemId];
  const { stat, amount } = item.restoration;
  if (!survival.alive) return { status: 'blocked', reason: 'dead', restored: 0, message: 'Run ended' };
  if (inventory.quantity(itemId) === 0) {
    return { status: 'blocked', reason: 'missing', restored: 0, message: 'No ' + item.name + ' available' };
  }
  if (survival.restorableAmount(stat, amount) === 0) {
    return { status: 'blocked', reason: 'full', restored: 0, message: STAT_LABELS[stat] + ' full — item saved' };
  }
  // No asynchronous operation or observer can mutate either model between
  // preflight, removal and restoration. Removal itself is all-or-nothing.
  if (!inventory.tryRemove(itemId)) {
    return { status: 'blocked', reason: 'missing', restored: 0, message: 'No ' + item.name + ' available' };
  }
  const restored = survival.restore(stat, amount);
  const display = restored < 0.1 ? '<0.1' : (Math.floor(restored * 10) / 10).toString();
  return {
    status: 'success', reason: 'consumed', restored,
    message: 'Used ' + item.name + ' | +' + display + ' ' + STAT_LABELS[stat],
  };
}
