import type { GameObjects, Scene } from 'phaser';
import type { TimePhase } from '@/game/config/dayNightConfig';
import { formatGameTime } from '@/game/systems/DayNightSystem';

const LABELS: Record<TimePhase, string> = {
  DAY: 'DAY / BRIGHT',
  EVENING: 'EVENING / DIM',
  NIGHT: 'NIGHT / DARK',
  DAWN: 'DAWN / DIM',
};
const COLORS: Record<TimePhase, string> = {
  DAY: '#c0d2ba', EVENING: '#dfb17c', NIGHT: '#a6b7d4', DAWN: '#dfb17c',
};

/** Camera-fixed legacy-style HUD. Only changed minute/phase updates text. */
export class TimeHud {
  private readonly clock: GameObjects.Text;
  private readonly status: GameObjects.Text;
  private minute = -1;
  private phase?: TimePhase;

  constructor(scene: Scene) {
    scene.add.rectangle(8, 44, 145, 38, 0x101713, 0.96)
      .setOrigin(0).setStrokeStyle(1, 0x526658).setScrollFactor(0).setDepth(11);
    this.clock = scene.add.text(16, 49, '', {
      fontFamily: 'monospace', fontSize: '13px', fontStyle: 'bold', color: '#c0d2ba',
    }).setName('game-clock').setScrollFactor(0).setDepth(12);
    this.status = scene.add.text(16, 66, '', {
      fontFamily: 'monospace', fontSize: '9px', fontStyle: 'bold', color: '#c0d2ba',
    }).setName('game-time-phase').setScrollFactor(0).setDepth(12);
  }

  update(minute: number, phase: TimePhase): void {
    if (minute !== this.minute) {
      this.clock.setText(formatGameTime(minute));
      this.minute = minute;
    }
    if (phase !== this.phase) {
      this.status.setText(LABELS[phase]).setColor(COLORS[phase]);
      this.phase = phase;
    }
  }
}
