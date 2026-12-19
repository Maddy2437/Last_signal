import type { Scene, GameObjects } from 'phaser';
import type { ShelterSnapshot } from '@/game/systems/ShelterSystem';

export class ShelterHud {
  private readonly panel: GameObjects.Rectangle;
  private readonly status: GameObjects.Text;
  private readonly action: GameObjects.Text;
  private readonly detail: GameObjects.Text;
  private readonly bar: GameObjects.Rectangle;

  constructor(scene: Scene) {
    this.panel = scene.add.rectangle(8, 147, 145, 59, 0x101713, 0.96)
      .setName('shelter-hud').setOrigin(0).setStrokeStyle(1, 0x526658).setScrollFactor(0).setDepth(11);
    const text = (y: number, name: string) => scene.add.text(16, y, '', {
      fontFamily: 'monospace', fontSize: '9px', fontStyle: 'bold', color: '#c0d2ba',
    }).setName(name).setDepth(12).setScrollFactor(0);
    this.status = text(153, 'shelter-status');
    this.action = text(166, 'shelter-action');
    scene.add.rectangle(16, 180, 129, 4, 0x354139).setOrigin(0).setScrollFactor(0).setDepth(12);
    this.bar = scene.add.rectangle(16, 180, 129, 4, 0x97c19d)
      .setName('rest-bar').setOrigin(0).setScrollFactor(0).setDepth(13);
    this.detail = text(190, 'shelter-detail');
  }

  update(state: ShelterSnapshot, radioOpen = false): void {
    const status = state.ended ? 'SAFEHOUSE / ENDED' : state.inside ? 'SHELTER / PROTECTED' : 'SAFEHOUSE / OUTSIDE';
    const action = state.ended ? '' : !state.inside ? 'E  AT GARAGE (EAST)' :
      state.resting ? 'RESTING  ' + (Math.ceil(state.remainingMs / 100) / 10).toFixed(1) + 's' :
      radioOpen ? 'RADIO / ESC CLOSE' : state.canRest ? 'R  REST  /  E EXIT' : 'FULL HP  /  E EXIT';
    const detail = state.message === 'REST COMPLETE' ? 'REST COMPLETE +' + Number(state.restored.toFixed(1)) + ' HP' :
      state.message || (state.resting ? 'SURVIVAL TIME ACTIVE' : state.inside ? 'WANDERER CANNOT ENTER' : '');
    if (this.status.text !== status) this.status.setText(status);
    if (this.action.text !== action) this.action.setText(action);
    if (this.detail.text !== detail) this.detail.setText(detail);
    if (this.bar.scaleX !== state.progress) this.bar.setScale(state.progress, 1);
    if (state.inside !== (this.panel.strokeColor === 0x97c19d)) {
      this.panel.setStrokeStyle(1, state.inside ? 0x97c19d : 0x526658);
    }
  }
}
