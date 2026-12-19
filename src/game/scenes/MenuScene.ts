import * as Phaser from 'phaser';
import { PROJECT } from '@/constants/project';
import { SCENE_KEYS } from '@/game/config/sceneKeys';
import { createSceneButton } from '@/game/scenes/sceneButton';

export class MenuScene extends Phaser.Scene {
  constructor() {
    super(SCENE_KEYS.menu);
  }

  create(): void {
    this.add.rectangle(320, 180, 612, 332).setStrokeStyle(1, 0x28352f);
    this.add.rectangle(320, 91, 36, 2, 0x9fc59f);

    this.add.text(320, 127, PROJECT.title, {
      fontFamily: 'monospace',
      fontSize: '39px',
      fontStyle: 'bold',
      color: '#e5e8e3',
      letterSpacing: 2,
    }).setOrigin(0.5);

    this.add.text(320, 182, PROJECT.tagline, {
      fontFamily: 'monospace',
      fontSize: '13px',
      color: '#a1ada3',
      align: 'center',
      wordWrap: { width: 470 },
      lineSpacing: 5,
    }).setOrigin(0.5);

    let transitioning = false;
    const start = (): void => {
      if (transitioning) return;
      transitioning = true;
      this.scene.start(SCENE_KEYS.development);
    };

    createSceneButton(this, 320, 242, 'START', start);
    this.add.text(320, 277, 'Press Enter to start', {
      fontFamily: 'monospace',
      fontSize: '10px',
      color: '#9fc59f',
    }).setOrigin(0.5);
    const keyboard = this.input.keyboard;
    keyboard?.on('keydown-ENTER', start);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      keyboard?.off('keydown-ENTER', start);
    });
  }
}
