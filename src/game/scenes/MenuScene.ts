import { uiText, setUiModal } from '@/game/ui/UiText';
import * as Phaser from 'phaser';
import { PROJECT } from '@/constants/project';
import { SCENE_KEYS } from '@/game/config/sceneKeys';
import { createSceneButton } from '@/game/scenes/sceneButton';
import { createMenuBackdrop } from './MenuBackdrop';
import { AudioMixer } from '@/game/audio/AudioMixer';
import { readAudioPreferences, writeAudioPreferences } from '@/game/audio/AudioPreferences';
import { SaveSystem } from '@/game/systems/SaveSystem';

export class MenuScene extends Phaser.Scene {
  constructor() { super(SCENE_KEYS.menu); }

  create(data: { loadError?: string } = {}): void {
    createMenuBackdrop(this);
    this.add.rectangle(320, 180, 616, 336).setStrokeStyle(1, 0x35454a, 0.75);
    this.add.rectangle(320, 90, 32, 2, 0xbfa06d);
    uiText(this, 320, 127, PROJECT.title, {
      fontSize: '46px', fontStyle: 'bold', color: '#e5e8e3', letterSpacing: 4,
    }, { display: true }).setOrigin(0.5);
    uiText(this, 320, 182, PROJECT.tagline, {
      fontSize: '13px', color: '#c6d0ca',
      align: 'center', wordWrap: { width: 490 }, lineSpacing: 3,
    }).setOrigin(0.5);
    const saves = new SaveSystem();
    let transitioning = false;
    let confirming = false;
    let panel: Phaser.GameObjects.Container | undefined;
    let panelMode: 'settings' | 'credits' | undefined;
    let preferences = readAudioPreferences();
    const mixer = new AudioMixer();
    const preview = () => { mixer.ensure(); mixer.cue('menu'); };
    let selection = 1;
    let updatePanel = () => {};
    const closePanel = () => { panel?.destroy(true); panel = undefined; panelMode = undefined; setUiModal(this); };
    const adjust = (change: number | 'mute') => {
      preferences = change === 'mute' ? { ...preferences, muted: !preferences.muted } :
        { ...preferences, volume: Math.max(0, Math.min(1, Math.round((preferences.volume + change) * 100) / 100)) };
      mixer.setPreferences(preferences);
      writeAudioPreferences(preferences);
      preview(); updatePanel();
    };
    const openPanel = (mode: 'settings' | 'credits') => {
      if (transitioning || panel || confirming) return;
      preview();
      panelMode = mode;
      panel = this.add.container(0, 0).setDepth(40);
      setUiModal(this, 40);
      const bg = this.add.rectangle(320, 180, 640, 360, 0x070e11, 0.86).setInteractive();
      const window = this.add.rectangle(320, 180, 420, 232, 0x172329).setStrokeStyle(1, 0x71847b);
      panel.add([bg, window]);
      const line = (y: number, value: string, size = 12) => {
        const text = uiText(this, 320, y, value, { fontSize: size + 'px',
          color: '#e2e8de', fontStyle: size >= 15 ? 'bold' : '', align: 'center', wordWrap: { width: 380 } }, { display: size >= 19, keys: size <= 11 }).setOrigin(0.5);
        panel?.add(text); return text;
      };
      const control = (x: number, y: number, label: string, action: () => void, w = 110) => {
        const button = createSceneButton(this, x, y, label, action, w, 28);
        panel?.add([button.background, button.text]); return button;
      };
      line(92, mode === 'settings' ? 'AUDIO SETTINGS' : 'CREDITS', 19);
      if (mode === 'settings') {
        const value = line(136, '', 15).setName('settings-volume');
        control(220, 169, '− VOLUME', () => adjust(-0.1));
        control(420, 169, '+ VOLUME', () => adjust(0.1));
        const mute = control(320, 211, '', () => adjust('mute'), 150);
        updatePanel = () => { value.setText('MASTER VOLUME ' + Math.round(preferences.volume * 100) + '%');
          mute.text.setText(preferences.muted ? 'UNMUTE' : 'MUTE').setName('settings-mute'); };
        updatePanel();
        line(239, '← / → volume   M mute   ESC back', 11);
      } else {
        line(139, 'Independent project by Madhav Soni', 13);
        line(170, 'Original procedural art, generated cinematic plates', 11);
        line(194, 'Built with Phaser 3, React and TypeScript', 11);
        line(219, 'Original procedural audio; no recorded samples', 10);
      }
      control(320, 271, 'BACK / ESC', closePanel, 150);
    };
    const start = (): void => {
      if (transitioning || panel) return;
      transitioning = true;
      this.scene.start(SCENE_KEYS.world, {});
    };
    const resume = (): void => {
      if (transitioning || confirming || panel) return;
      const result = saves.loadCampaign();
      if (!result.ok) { refresh(); return; }
      transitioning = true;
      this.scene.start(SCENE_KEYS.world, { save: result.value });
    };
    const status = uiText(this, 320, 281, '', {
      fontSize: '11px', color: '#b5c9b1',
      align: 'center', wordWrap: { width: 575 },
    }, { keys: true }).setOrigin(0.5).setName('menu-save-status');
    const notice = uiText(this, 320, 310, '', {
      fontSize: '11px', color: '#dfbd90',
      align: 'center', wordWrap: { width: 575 },
    }, { keys: true }).setOrigin(0.5).setName('menu-save-notice');
    const deleteButton = createSceneButton(this, 124, 242, 'DELETE SAVE', () => {
      if (transitioning || panel) return;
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
    const newButton = createSceneButton(this, 320, 242, 'NEW GAME', start);
    newButton.background.setName('menu-new');
    const continueButton = createSceneButton(this, 516, 242, 'CONTINUE', resume);
    continueButton.background.setName('menu-continue');
    const refresh = (): void => {
      const result = saves.loadCampaign();
      if (result.ok) {
        continueButton.background.setInteractive({ useHandCursor: true }).setFillStyle(0x1b3026);
        continueButton.text.setColor('#d8f0d8');
        status.setColor('#9fc59f').setText('Saved ' + new Date(result.value.savedAt).toLocaleString() +
          '  |  Arrows: select / Enter: choose / C: continue');
      } else {
        continueButton.background.disableInteractive().setFillStyle(0x202725);
        continueButton.text.setColor('#a0a9a2');
        status.setColor(result.code === 'missing' ? '#9fc59f' : '#dfbd90').setText(result.message + '  |  Arrows: select / Enter: choose');
      }
      if (!result.ok && result.code === 'missing') {
        deleteButton.background.disableInteractive().setFillStyle(0x202725);
        deleteButton.text.setColor('#a0a9a2');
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
    const replayIntro = () => {
      if (transitioning || confirming || panel) return;
      transitioning = true;
      this.scene.start(SCENE_KEYS.intro);
    };
    const settings = createSceneButton(this, 137, 333, 'SETTINGS [O]', () => openPanel('settings'), 156, 25);
    const replay = createSceneButton(this, 320, 333, 'REPLAY INTRO [P]', replayIntro, 176, 25);
    const credits = createSceneButton(this, 503, 333, 'CREDITS [I]', () => openPanel('credits'), 156, 25);
    settings.background.setName('menu-settings'); credits.background.setName('menu-credits');
    replay.background.setName('menu-replay-intro'); replay.text.setName('menu-replay-intro-label');
    const options = [deleteButton, newButton, continueButton, settings, replay, credits];
    const focus = () => options.forEach((option, i) => option.background.setStrokeStyle(i === selection ? 2 : 1, i === selection ? 0xcbb47b : 0x70897f));
    const cycle = (direction: number) => {
      do { selection = (selection + direction + options.length) % options.length; }
      while (!options[selection].background.input?.enabled);
      focus();
    };
    refresh(); focus();
    if (data.loadError) notice.setText(data.loadError);
    const keyboard = this.input.keyboard;
    const pressed = new WeakSet<KeyboardEvent>();
    const keys = (event: KeyboardEvent) => {
      if (event.repeat || pressed.has(event)) return;
      pressed.add(event);
      if (panelMode) {
        if (event.code === 'Escape') closePanel();
        else if (panelMode === 'settings') {
          if (event.code === 'ArrowLeft') adjust(-0.1);
          if (event.code === 'ArrowRight') adjust(0.1);
          if (event.code === 'KeyM') adjust('mute');
        }
        return;
      }
      if (event.code === 'Enter' && (!confirming || selection === 0)) options[selection].background.emit('pointerup');
      else if (event.code === 'KeyC') resume();
      else if (event.code === 'Escape') cancel();
      else if (event.code === 'KeyO') openPanel('settings');
      else if (event.code === 'KeyI') openPanel('credits');
      else if (event.code === 'KeyP') replayIntro();
      else if (event.code === 'Tab' || event.code === 'ArrowRight' || event.code === 'ArrowDown') { event.preventDefault(); cycle(event.shiftKey ? -1 : 1); }
      else if (event.code === 'ArrowLeft' || event.code === 'ArrowUp') cycle(-1);
    };
    keyboard?.on('keydown', keys);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      keyboard?.off('keydown', keys);
      mixer.dispose();
    });
  }
}
