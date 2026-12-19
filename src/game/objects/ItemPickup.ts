import type { Scene, GameObjects } from 'phaser';
import { ITEM_DEFINITIONS, type ItemId, type PickupPlacement } from '@/game/config/itemConfig';
import type { Interactable, InteractionResult } from '@/game/objects/Interactable';
import type { FlashlightSystem } from '@/game/systems/FlashlightSystem';
import type { InventorySystem } from '@/game/systems/InventorySystem';

/** Four original 18×18 pixel-art textures reused by every instance of a type. */
export function ensureItemTexture(scene: Scene, id: ItemId): string {
  const key = 'day5-item-' + id;
  if (scene.textures.exists(key)) return key;

  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  const rect = (color: number, x: number, y: number, w: number, h: number) =>
    g.fillStyle(color).fillRect(x, y, w, h);
  rect(0x202725, 2, 14, 14, 3);
  if (id === 'canned-food') {
    rect(0x222a26, 4, 1, 10, 15);
    rect(0x859185, 5, 2, 8, 2);
    rect(0x626c59, 5, 4, 8, 10);
    rect(0xa7a17a, 5, 6, 8, 5);
    rect(0x6d533c, 6, 7, 6, 3);
    rect(0x9ba18b, 5, 13, 8, 2);
    rect(0x414a40, 12, 4, 1, 9);
  } else if (id === 'water-bottle') {
    rect(0x202b29, 6, 1, 6, 4);
    rect(0x99a9a0, 7, 1, 4, 2);
    rect(0x21352f, 5, 4, 8, 12);
    rect(0x567c82, 6, 5, 6, 10);
    rect(0x92afb0, 6, 6, 1, 7);
    rect(0x526866, 6, 9, 6, 3);
    rect(0x9faea0, 6, 9, 6, 1);
  } else if (id === 'medical-supplies') {
    rect(0x27332d, 2, 4, 14, 11);
    rect(0x89937e, 3, 5, 12, 9);
    rect(0xb0b59c, 3, 5, 12, 1);
    rect(0x687667, 3, 13, 12, 1);
    rect(0x536353, 7, 6, 4, 7);
    rect(0x536353, 5, 8, 8, 3);
  } else {
    rect(0x222c28, 4, 3, 10, 13);
    rect(0xb6b29a, 7, 1, 4, 3);
    rect(0x77816b, 5, 4, 8, 11);
    rect(0xc6b47c, 5, 5, 8, 3);
    rect(0x3c4d42, 5, 12, 8, 3);
    rect(0xd1d0af, 8, 8, 2, 3);
  }
  g.generateTexture(key, 18, 18);
  g.destroy();
  return key;
}

export class ItemPickup implements Interactable {
  private readonly sprite: GameObjects.Image;
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly prompt: string;
  private collected = false;

  constructor(scene: Scene, private readonly placement: PickupPlacement, private readonly inventory: InventorySystem,
    private readonly flashlight: FlashlightSystem) {
    this.id = placement.id;
    this.x = placement.x;
    this.y = placement.y;
    this.prompt = 'PICK UP — ' + ITEM_DEFINITIONS[placement.itemId].name.toUpperCase();
    this.sprite = scene.add.image(this.x, this.y, ensureItemTexture(scene, placement.itemId))
      .setName('pickup:' + this.id).setDepth(3);
  }

  get available(): boolean {
    return !this.collected && this.sprite.active;
  }

  interact(): InteractionResult {
    if (!this.available) return { status: 'blocked', message: 'No longer available' };
    if (this.placement.itemId === 'battery') {
      const added = this.flashlight.recharge();
      if (added === 0) return { status: 'blocked', message: 'Battery full — left in place' };
      this.collected = true;
      this.sprite.destroy();
      const amount = added < 0.1 ? '<0.1' : Number(added.toFixed(1));
      return { status: 'success', message: 'Battery +' + amount + '% charge' };
    }
    if (!this.inventory.tryAdd(this.placement.itemId)) {
      return { status: 'blocked', message: 'Inventory full — item left in place' };
    }

    this.collected = true;
    this.sprite.destroy();
    return { status: 'success', message: '+1 ' + ITEM_DEFINITIONS[this.placement.itemId].name };
  }
}
