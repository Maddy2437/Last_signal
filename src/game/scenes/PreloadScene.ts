import { uiText } from '@/game/ui/UiText';
import * as Phaser from 'phaser';
import { hasSeenIntro } from '@/game/cinematic/IntroPreferences';
import { SaveSystem } from '@/game/systems/SaveSystem';
import { SCENE_KEYS } from '@/game/config/sceneKeys';

export class PreloadScene extends Phaser.Scene {
  private failedAssets: string[] = [];

  constructor() {
    super(SCENE_KEYS.preload);
  }

  preload(): void {
    this.failedAssets = [];
    const onLoadError = (file: Phaser.Loader.File): void => {
      this.failedAssets.push(file.key);
      console.error('LAST SIGNAL asset failed to load:', file.key);
    };
    const detach = (): void => {
      this.load.off(Phaser.Loader.Events.FILE_LOAD_ERROR, onLoadError);
      this.events.off(Phaser.Scenes.Events.SHUTDOWN, detach);
      this.events.off(Phaser.Scenes.Events.DESTROY, detach);
    };

    this.load.on(Phaser.Loader.Events.FILE_LOAD_ERROR, onLoadError);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, detach);
    this.events.once(Phaser.Scenes.Events.DESTROY, detach);

    // The optional cinematic loads its own assets only when actually entered.
  }

  create(): void {
    if (this.failedAssets.length > 0) {
      uiText(this, 320, 180, 'Required assets failed to load.\nReload to retry.', {
        fontSize: '16px',
        color: '#e5e8e3',
        align: 'center',
      }).setOrigin(0.5);
      return;
    }

    this.scene.start(hasSeenIntro() || new SaveSystem().hasSave() ? SCENE_KEYS.menu : SCENE_KEYS.intro);
  }
}
