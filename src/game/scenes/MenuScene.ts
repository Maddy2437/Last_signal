import * as Phaser from 'phaser';
import { PROJECT } from '@/constants/project';
import { SCENE_KEYS } from '@/game/config/sceneKeys';
import { createSceneButton } from '@/game/scenes/sceneButton';
import { SaveSystem } from '@/game/systems/SaveSystem';

export class MenuScene extends Phaser.Scene {
  constructor() { super(SCENE_KEYS.menu); }

  create(data: { loadError?: string } = {}): void {
    this.add.rectangle(320, 180, 612, 332).setStrokeStyle(1, 0x28352f);
    this.add.rectangle(320, 91, 36, 2, 0x9fc59f);
    this.add.text(320, 127, PROJECT.title, {
      fontFamily: 'monospace', fontSize: '39px', fontStyle: 'bold', color: '#e5e8e3', letterSpacing: 2,
    }).setOrigin(0.5);
    this.add.text(320, 182, PROJECT.tagline, {
      fontFamily: 'monospace', fontSize: '13px', color: '#a1ada3',
      align: 'center', wordWrap: { width: 470 }, lineSpacing: 5,
    }).setOrigin(0.5);
    const saves = new SaveSystem();
    let transitioning = false;
    let confirming = false;
    const start = (): void => {
      if (transitioning) return;
      transitioning = true;
      this.scene.start(SCENE_KEYS.world, {});
    };
    const resume = (): void => {
      if (transitioning || confirming) return;
      const result = saves.load();
      if (!result.ok) { refresh(); return; }
      transitioning = true;
      this.scene.start(SCENE_KEYS.world, { save: result.value });
    };
    const status = this.add.text(320, 281, '', {
      fontFamily: 'monospace', fontSize: '10px', color: '#9fc59f',
      align: 'center', wordWrap: { width: 575 },
    }).setOrigin(0.5).setName('menu-save-status');
    const notice = this.add.text(320, 310, '', {
      fontFamily: 'monospace', fontSize: '10px', color: '#dfbd90',
      align: 'center', wordWrap: { width: 575 },
    }).setOrigin(0.5).setName('menu-save-notice');
    const deleteButton = createSceneButton(this, 124, 242, 'DELETE SAVE', () => {
      if (transitioning) return;
      if (!confirming) {
        confirming = true;
        deleteButton.text.setText('CONFIRM DELETE');
        notice.setText('Click Confirm Delete to remove checkpoint. Esc cancels.');
        return;
      }
      confirming = false;
      const result = saves.delete();
      refresh();
      notice.setText(result.ok ? 'Checkpoint deleted.' : result.message);
    });
    deleteButton.background.setName('menu-delete');
    createSceneButton(this, 320, 242, 'NEW GAME', start).background.setName('menu-new');
    const continueButton = createSceneButton(this, 516, 242, 'CONTINUE', resume);
    continueButton.background.setName('menu-continue');
    const refresh = (): void => {
      const result = saves.load();
      if (result.ok) {
        continueButton.background.setInteractive({ useHandCursor: true }).setFillStyle(0x1b3026);
        continueButton.text.setColor('#d8f0d8');
        status.setColor('#9fc59f').setText('Saved ' + new Date(result.value.savedAt).toLocaleString() +
          '  |  Enter: new game  /  C: continue');
      } else {
        continueButton.background.disableInteractive().setFillStyle(0x202725);
        continueButton.text.setColor('#728079');
        status.setColor(result.code === 'missing' ? '#9fc59f' : '#dfbd90').setText(result.message + '  |  Enter: new game');
      }
      if (!result.ok && result.code === 'missing') {
        deleteButton.background.disableInteractive().setFillStyle(0x202725);
        deleteButton.text.setColor('#728079');
      } else {
        deleteButton.background.setInteractive({ useHandCursor: true }).setFillStyle(0x1b3026);
        deleteButton.text.setColor('#d8f0d8');
      }
      deleteButton.text.setText('DELETE SAVE');
      notice.setText('');
    };
    const cancel = (): void => {
      if (!confirming) return;
      confirming = false;
      refresh();
    };
    refresh();
    if (data.loadError) notice.setText(data.loadError);
    const keyboard = this.input.keyboard;
    const enter = (event: KeyboardEvent) => { if (!event.repeat && !confirming) start(); };
    const continueKey = (event: KeyboardEvent) => { if (!event.repeat) resume(); };
    keyboard?.on('keydown-ENTER', enter);
    keyboard?.on('keydown-C', continueKey);
    keyboard?.on('keydown-ESC', cancel);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      keyboard?.off('keydown-ENTER', enter);
      keyboard?.off('keydown-C', continueKey);
      keyboard?.off('keydown-ESC', cancel);
    });
  }
}
