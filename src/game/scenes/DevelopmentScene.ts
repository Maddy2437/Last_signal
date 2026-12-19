import * as Phaser from 'phaser';
import { SCENE_KEYS } from '@/game/config/sceneKeys';
import { createSceneButton } from '@/game/scenes/sceneButton';

/** Temporary integration target, not a playable world. */
export class DevelopmentScene extends Phaser.Scene {
  constructor() {
    super(SCENE_KEYS.development);
  }

  create(): void {
    this.add.rectangle(320, 180, 612, 332).setStrokeStyle(1, 0x28352f);
    this.add.text(320, 130, 'DEVELOPMENT SCREEN', {
      fontFamily: 'monospace',
      fontSize: '23px',
      fontStyle: 'bold',
      color: '#e5e8e3',
    }).setOrigin(0.5);
    this.add.text(320, 177, 'Phaser integration ready.\nGameplay is not implemented yet.', {
      fontFamily: 'monospace',
      fontSize: '13px',
      align: 'center',
      lineSpacing: 5,
      color: '#a1ada3',
    }).setOrigin(0.5);

    let transitioning = false;
    const back = (): void => {
      if (transitioning) return;
      transitioning = true;
      this.scene.start(SCENE_KEYS.menu);
    };

    createSceneButton(this, 320, 236, 'RETURN TO MENU', back);
    this.add.text(320, 271, 'Press Esc to return', {
      fontFamily: 'monospace',
      fontSize: '10px',
      color: '#9fc59f',
    }).setOrigin(0.5);
    const keyboard = this.input.keyboard;
    keyboard?.on('keydown-ESC', back);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      keyboard?.off('keydown-ESC', back);
    });
  }
}
