import type { Scene, GameObjects } from 'phaser';
import { RADIO_POSITION } from '@/game/config/radioConfig';
import type { Interactable, InteractionResult } from '@/game/objects/Interactable';
import type { RadioSystem } from '@/game/systems/RadioSystem';
import type { ShelterSystem } from '@/game/systems/ShelterSystem';
import type { SurvivalReadout } from '@/game/systems/SurvivalSystem';

/** Permanently registered receiver in the garage cutaway; not a pickup. */
export class Radio implements Interactable {
  readonly id = 'safehouse-radio';
  readonly x = RADIO_POSITION.x;
  readonly y = RADIO_POSITION.y;
  readonly prompt = 'OPERATE RADIO';
  private readonly art: GameObjects.Graphics;
  private readonly label: GameObjects.Text;

  constructor(scene: Scene, private readonly radio: RadioSystem, private readonly shelter: ShelterSystem,
    private readonly survival: SurvivalReadout) {
    const { x, y } = this;
    this.art = scene.add.graphics().setName('safehouse-radio').setDepth(4).setVisible(false);
    this.art.fillStyle(0x40382d).fillRect(x - 11, y - 9, 23, 20);
    this.art.fillStyle(0x74634a).fillRect(x - 10, y - 9, 21, 1);
    this.art.fillStyle(0x111a16).fillRect(x - 9, y - 7, 18, 15);
    this.art.lineStyle(1, 0xa39c77).strokeRect(x - 9, y - 7, 18, 15);
    this.art.fillStyle(0x4b6550).fillRect(x - 6, y - 4, 8, 4);
    this.art.fillStyle(0xd7b76d).fillRect(x - 5, y - 3, 6, 2);
    for (let i = 0; i < 3; i++) this.art.fillStyle(0x48534a).fillRect(x - 6, y + i * 2, 7, 1);
    this.art.fillStyle(0x938b69).fillCircle(x + 5, y + 2, 2);
    this.art.lineStyle(1, 0xb2b5a1).lineBetween(x + 6, y - 7, x + 9, y - 13);
    this.label = scene.add.text(x, y + 10, 'Q RADIO', { fontFamily: 'monospace', fontSize: '7px',
      color: '#e0bc78', backgroundColor: '#151e1c' }).setOrigin(0.5, 0).setDepth(5).setVisible(false);
  }

  get available(): boolean { return this.art.active && this.shelter.protected && this.survival.alive; }

  updateVisibility(): void {
    this.art.setVisible(this.available);
    this.label.setVisible(this.available);
  }

  interact(): InteractionResult {
    return this.radio.open(this.shelter.protected, this.survival.alive);
  }
}
