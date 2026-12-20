import { UI_COLOR, uiText } from '@/game/ui/UiText';
import type { Scene, GameObjects } from 'phaser';
import { ITEM_DEFINITIONS, ITEM_IDS } from '@/game/config/itemConfig';
import type { Interactable, InteractionResult } from '@/game/objects/Interactable';
import { ensureItemTexture } from '@/game/objects/ItemPickup';
import type { InventorySnapshot } from '@/game/systems/InventorySystem';

const FONT = { fontSize: '11px', color: '#c0d2ba' };

/** Camera-fixed native HUD. Only state changes update text; one reusable world marker. */
export class InteractionHud {
  private readonly promptPanel: GameObjects.Rectangle;
  private readonly promptText: GameObjects.Text;
  private readonly marker: GameObjects.Rectangle;
  private readonly feedbackPanel: GameObjects.Rectangle;
  private readonly feedbackText: GameObjects.Text;
  private readonly summary: GameObjects.Text;
  private readonly quantities: GameObjects.Text[];
  private readonly controls: GameObjects.Text;
  private readonly useText: string;
  private target?: Interactable;
  private feedbackUntil = 0;

  constructor(scene: Scene, inventory: InventorySnapshot) {
    this.marker = scene.add.rectangle(0, 0, 22, 22, 0x000000, 0)
      .setStrokeStyle(1, 0xb6c8a6, 0.9).setDepth(4).setVisible(false);

    this.promptPanel = scene.add.rectangle(320, 306, 340, 27, 0x111a16, 0.97)
      .setStrokeStyle(1, 0x687e6d).setScrollFactor(0).setDepth(11).setVisible(false);
    this.promptText = uiText(scene, 320, 306, '', { ...FONT, fontSize: '13px', fontStyle: 'bold' }, { keys: true })
      .setName('interaction-prompt').setOrigin(0.5).setScrollFactor(0).setDepth(12).setVisible(false);

    this.feedbackPanel = scene.add.rectangle(320, 276, 360, 20, 0x101713, 0.94)
      .setScrollFactor(0).setDepth(11).setVisible(false);
    this.feedbackText = uiText(scene, 320, 276, '', { ...FONT, fontStyle: 'bold' })
      .setName('collection-feedback').setOrigin(0.5).setScrollFactor(0).setDepth(12).setVisible(false);

    scene.add.rectangle(8, 331, 624, 23, UI_COLOR.panel, 0.9)
      .setOrigin(0).setStrokeStyle(1, UI_COLOR.border).setScrollFactor(0).setDepth(11);
    this.summary = uiText(scene, 16, 342, '', { ...FONT, fontStyle: 'bold' })
      .setName('inventory-summary').setOrigin(0, 0.5).setScrollFactor(0).setDepth(12);
    this.quantities = ITEM_IDS.map((id, index) => {
      const x = 118 + index * 108;
      uiText(scene, x - 19, 342, '[' + ITEM_DEFINITIONS[id].useKey + ']', { ...FONT, fontSize: '10px' }, { keys: true })
        .setOrigin(0.5).setScrollFactor(0).setDepth(12);
      scene.add.image(x, 342, ensureItemTexture(scene, id)).setScale(0.8).setScrollFactor(0).setDepth(12);
      return uiText(scene, x + 11, 342, '', FONT)
        .setName('inventory-count:' + id).setOrigin(0, 0.5).setScrollFactor(0).setDepth(12);
    });
    this.updateInventory(inventory);
    this.useText = 'PRESS ITEM KEY TO USE';
    this.controls = uiText(scene, 624, 342, this.useText, { ...FONT, color: UI_COLOR.secondary }, { keys: true })
      .setScrollFactor(0).setOrigin(1, 0.5).setDepth(12);
    scene.add.rectangle(425, 335, 1, 15, UI_COLOR.divider, 0.85)
      .setOrigin(0).setScrollFactor(0).setDepth(11);
  }

  setRadioMode(open: boolean): void {
    const value = open ? 'RADIO MODE / ESC TO USE PACK' : this.useText;
    if (this.controls.text !== value) this.controls.setText(value);
  }

  updateInventory(inventory: InventorySnapshot): void {
    this.summary.setText('PACK ' + inventory.stacks.length + '/' + inventory.capacity);
    ITEM_IDS.forEach((id, index) => {
      const quantity = inventory.stacks.reduce((total, stack) => total + (stack.itemId === id ? stack.quantity : 0), 0);
      this.quantities[index].setText(ITEM_DEFINITIONS[id].shortName + ' ' + quantity);
    });
  }

  updateTarget(target: Interactable | undefined): void {
    const prompt = target ? '[E] ' + target.prompt : '';
    if (target === this.target && this.promptText.text === prompt &&
        (!target || (this.marker.x === target.x && this.marker.y === target.y))) return;
    this.target = target;
    this.promptText.setText(prompt).setVisible(Boolean(target));
    this.promptPanel.setVisible(Boolean(target));
    this.marker.setVisible(Boolean(target));
    if (target) this.marker.setPosition(target.x, target.y);
  }

  showFeedback(result: InteractionResult, now: number): void {
    this.feedbackText.setText(result.message)
      .setColor(result.status === 'success' ? '#c0d2ba' : '#d9ba85').setVisible(true);
    this.feedbackPanel.setVisible(true);
    this.feedbackUntil = now + 2200;
  }

  clearFeedback(): void {
    this.feedbackText.setVisible(false);
    this.feedbackPanel.setVisible(false);
  }

  updateFeedback(now: number): void {
    if (this.feedbackText.visible && now >= this.feedbackUntil) this.clearFeedback();
  }
}
