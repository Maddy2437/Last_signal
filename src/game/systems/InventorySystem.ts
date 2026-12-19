import { ITEM_DEFINITIONS, type InventoryItemId } from '@/game/config/itemConfig';

export interface InventoryStack {
  readonly itemId: InventoryItemId;
  readonly quantity: number;
}

export interface InventorySnapshot {
  readonly capacity: number;
  readonly stacks: readonly InventoryStack[];
}

/** Slot-based inventory. No Phaser objects, rendering or scene dependencies. */
export class InventorySystem {
  private readonly stacks: InventoryStack[] = [];

  constructor(readonly capacity: number, initial: readonly InventoryStack[] = []) {
    if (!Number.isSafeInteger(capacity) || capacity < 0) {
      throw new Error('Inventory capacity must be a non-negative integer.');
    }
    if (initial.length > capacity || initial.some(stack => !Number.isSafeInteger(stack.quantity) ||
      stack.quantity <= 0 || !Object.hasOwn(ITEM_DEFINITIONS, stack.itemId) || stack.quantity > ITEM_DEFINITIONS[stack.itemId].maxStack)) {
      throw new Error('Invalid initial inventory.');
    }
    this.stacks.push(...initial.map(stack => ({ ...stack })));
  }

  /** All-or-nothing insertion: fill existing stacks, then allocate new slots. */
  tryAdd(itemId: InventoryItemId, quantity = 1): boolean {
    if (!Number.isSafeInteger(quantity) || quantity <= 0) return false;
    const definition = ITEM_DEFINITIONS[itemId];
    const limit = definition.stackable ? definition.maxStack : 1;
    let room = (this.capacity - this.stacks.length) * limit;
    for (const stack of this.stacks) {
      if (stack.itemId === itemId) room += limit - stack.quantity;
    }
    if (quantity > room) return false;

    let remaining = quantity;
    for (let i = 0; i < this.stacks.length && remaining > 0; i++) {
      const stack = this.stacks[i];
      if (stack.itemId !== itemId) continue;
      const added = Math.min(remaining, limit - stack.quantity);
      if (added === 0) continue;
      this.stacks[i] = { itemId, quantity: stack.quantity + added };
      remaining -= added;
    }
    while (remaining > 0) {
      const added = Math.min(limit, remaining);
      this.stacks.push({ itemId, quantity: added });
      remaining -= added;
    }
    return true;
  }

  quantity(itemId: InventoryItemId): number {
    let total = 0;
    for (const stack of this.stacks) {
      if (stack.itemId === itemId) total += stack.quantity;
    }
    return total;
  }

  /** All-or-nothing removal, preserving order and releasing empty slots. */
  tryRemove(itemId: InventoryItemId, quantity = 1): boolean {
    if (!Number.isSafeInteger(quantity) || quantity <= 0 || this.quantity(itemId) < quantity) return false;
    let remaining = quantity;
    for (let i = 0; i < this.stacks.length && remaining > 0;) {
      const stack = this.stacks[i];
      if (stack.itemId !== itemId) {
        i++;
        continue;
      }
      const removed = Math.min(remaining, stack.quantity);
      remaining -= removed;
      if (removed === stack.quantity) {
        this.stacks.splice(i, 1);
      } else {
        this.stacks[i] = { itemId, quantity: stack.quantity - removed };
        i++;
      }
    }
    return true;
  }

  /** Detached, serializable state; mutating a returned array cannot affect inventory. */
  snapshot(): InventorySnapshot {
    return { capacity: this.capacity, stacks: this.stacks.map(stack => ({ ...stack })) };
  }
}
