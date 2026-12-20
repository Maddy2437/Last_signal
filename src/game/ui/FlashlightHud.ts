import { UI_COLOR, uiText } from '@/game/ui/UiText';
import type { GameObjects, Scene } from 'phaser';
import type { FlashlightSystem } from '@/game/systems/FlashlightSystem';

export class FlashlightHud {
  private readonly status: GameObjects.Text;
  private readonly level: GameObjects.Text;
  private readonly warning: GameObjects.Text;
  private readonly bar: GameObjects.Rectangle;

  constructor(scene: Scene) {
    scene.add.rectangle(16, 85, 129, 1, UI_COLOR.divider, 0.8)
      .setOrigin(0).setScrollFactor(0).setDepth(12);
    const text = (x: number, y: number, name: string) => uiText(scene, x, y, '', {
      fontSize: '11px', fontStyle: 'bold', color: '#c0d2ba',
    }, { keys: name === 'flashlight-status' }).setName(name).setScrollFactor(0).setDepth(12);
    this.status = text(16, 90, 'flashlight-status');
    this.level = text(16, 105, 'battery-level');
    scene.add.rectangle(16, 120, 129, 4, 0x354139).setOrigin(0).setScrollFactor(0).setDepth(12);
    this.bar = scene.add.rectangle(16, 120, 129, 4, 0xc0d2ba)
      .setName('battery-bar').setOrigin(0).setScrollFactor(0).setDepth(13);
    this.warning = text(16, 127, 'battery-warning');
  }

  update(flashlight: FlashlightSystem, radioOpen = false): void {
    const status = (radioOpen ? 'FLASHLIGHT ' : 'F  FLASHLIGHT ') + (flashlight.on ? 'ON' : 'OFF');
    const displayed = flashlight.percentage > 0 && flashlight.percentage < 1 ? '<1' : Math.floor(flashlight.percentage);
    const level = 'BATTERY  ' + displayed + '%';
    const warning = flashlight.empty ? 'BATTERY EMPTY' : flashlight.low ? 'LOW BATTERY' : '';
    if (this.status.text !== status) this.status.setText(status);
    if (this.level.text !== level) this.level.setText(level);
    if (this.warning.text !== warning) this.warning.setText(warning).setColor(flashlight.empty ? '#e4a79b' : '#dfb17c');
    const scale = flashlight.percentage / 100;
    if (this.bar.scaleX !== scale) this.bar.setScale(scale, 1);
    const color = flashlight.empty ? 0xe4a79b : flashlight.low ? 0xdfb17c : 0xc0d2ba;
    if (this.bar.fillColor !== color) this.bar.setFillStyle(color);
  }
}
