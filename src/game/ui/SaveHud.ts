import { uiText } from '@/game/ui/UiText';
import type { Scene, GameObjects } from 'phaser';

export class SaveHud {
  private readonly prompt: GameObjects.Text;
  private readonly feedback: GameObjects.Text;
  private until = 0;

  constructor(scene: Scene) {
    const style = { fontSize: '11px', backgroundColor: '#101713', padding: { x: 4, y: 3 } };
    this.prompt = uiText(scene, 632, 151, 'SAVE AT SAFEHOUSE', { ...style, color: '#c0d2ba' }, { keys: true })
      .setName('save-prompt').setOrigin(1, 0).setScrollFactor(0).setDepth(12);
    this.feedback = uiText(scene, 632, 172, '', { ...style, color: '#c0d2ba', align: 'right', wordWrap: { width: 150 } })
      .setName('save-feedback').setOrigin(1, 0).setScrollFactor(0).setDepth(12).setVisible(false);
  }

  update(inside: boolean, visible: boolean, now: number): void {
    const next = inside ? 'G  SAVE GAME' : 'SAVE AT SAFEHOUSE';
    if (this.prompt.text !== next) this.prompt.setText(next);
    this.prompt.setVisible(visible);
    this.feedback.setVisible(visible && now < this.until);
  }

  show(message: string, success: boolean, now: number): void {
    this.feedback.setText(message).setColor(success ? '#c0d2ba' : '#e0b67e').setVisible(true);
    this.until = now + 6000;
  }
}
