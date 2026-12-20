import * as Phaser from 'phaser';
import { SCENE_KEYS } from '@/game/config/sceneKeys';
import { RADIO_CONFIG } from '@/game/config/radioConfig';
import { readAudioPreferences, writeAudioPreferences } from '@/game/audio/AudioPreferences';
import { CinematicAudio } from '@/game/cinematic/CinematicAudio';
import { markIntroSeen } from '@/game/cinematic/IntroPreferences';
import { IntroEffects } from '@/game/cinematic/IntroEffects';
import { INTRO_ART, INTRO_DURATION, STORYBOARD, introTexture } from '@/game/cinematic/storyboard';
import { uiText, setUiTextOpacity } from '@/game/ui/UiText';
import { createSceneButton } from './sceneButton';

const FADE_MS = 380;
const clamp = (value: number) => Phaser.Math.Clamp(value, 0, 1);

/** A single presentation-only scene; six shots, no gameplay state/simulation. */
export class IntroScene extends Phaser.Scene {
  private elapsed = 0;
  private shotIndex = 0;
  private shotStart = 0;
  private fragmentIndex = -1;
  private leaving = false;
  private exitTime = 0;
  private disposed = false;
  private transitionQueued = false;
  private loadingSkipped = false;
  private closeLoading?: () => void;
  private audio?: CinematicAudio;
  private effects?: IntroEffects;
  private heading?: Phaser.GameObjects.Text;
  private narrative?: Phaser.GameObjects.Text;
  private dial?: Phaser.GameObjects.Text;
  private eventLabel?: Phaser.GameObjects.Text;
  private progress?: Phaser.GameObjects.Rectangle;

  constructor() { super(SCENE_KEYS.intro); }

  preload(): void {
    // Optional, local cinematic assets: returning players who never replay
    // the intro do not request these. Missing art never blocks the real menu.
    this.loadingSkipped = false;
    const missing = INTRO_ART.filter(art => !this.textures.exists(introTexture(art)));
    if (missing.length === 0) return;
    this.cameras.main.setBackgroundColor('#080e10');
    const label = uiText(this, 320, 158, 'PREPARING OPENING', {
      fontSize: '23px', fontStyle: 'bold', color: '#e2e8de',
    }, { display: true }).setOrigin(0.5).setName('intro-loading');
    const go = () => {
      if (this.loadingSkipped) return;
      this.loadingSkipped = true;
      markIntroSeen();
      this.input.keyboard?.resetKeys();
      this.scene.start(SCENE_KEYS.menu);
    };
    const button = createSceneButton(this, 320, 203, '[SPACE] / [ENTER] SKIP', go, 230, 28);
    button.text.setName('intro-loading-skip');
    const keyboard = this.input.keyboard;
    const onKey = (event: KeyboardEvent) => {
      if (!event.repeat && ['Space', 'Enter', 'Escape'].includes(event.code)) { event.preventDefault(); go(); }
    };
    keyboard?.on('keydown', onKey);
    const cleanup = () => {
      keyboard?.off('keydown', onKey);
      this.events.off(Phaser.Scenes.Events.SHUTDOWN, cleanup);
      this.events.off(Phaser.Scenes.Events.DESTROY, cleanup);
      label.destroy(); button.background.destroy(); button.text.destroy();
      this.closeLoading = undefined;
    };
    this.closeLoading = cleanup;
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);
    this.events.once(Phaser.Scenes.Events.DESTROY, cleanup);
    for (const art of missing) this.load.image(introTexture(art), import.meta.env.BASE_URL + 'cinematic/' + art + '.webp');
  }

  create(): void {
    this.closeLoading?.();
    if (this.loadingSkipped) return;
    this.elapsed = 0; this.shotIndex = 0; this.shotStart = 0; this.fragmentIndex = -1;
    this.leaving = false; this.exitTime = 0; this.disposed = false; this.transitionQueued = false;
    this.audio = new CinematicAudio();
    this.effects = new IntroEffects(this);
    let preferences = readAudioPreferences();
    let audioActivated = false;

    this.heading = uiText(this, 28, 243, '', {
      fontSize: '24px', fontStyle: 'bold', color: '#f0e7d7', letterSpacing: 0.5,
      wordWrap: { width: 584 },
    }, { display: true }).setName('intro-heading').setOrigin(0, 0).setDepth(12);
    this.narrative = uiText(this, 28, 279, '', {
      fontSize: '17px', color: '#e0e3d9', wordWrap: { width: 584 }, lineSpacing: 2,
    }).setName('intro-narrative').setOrigin(0, 0).setDepth(12);
    this.dial = uiText(this, 0, 0, '', {
      fontSize: '14px', fontStyle: 'bold', color: '#362a14', letterSpacing: 1,
    }, { display: true }).setOrigin(0.5).setName('intro-frequency').setDepth(12).setVisible(false);

    this.eventLabel = uiText(this, 28, 22, 'THE SILENCE', {
      fontSize: '15px', fontStyle: 'bold', color: '#dfbd88', letterSpacing: 1.5,
    }, { display: true }).setName('intro-event').setDepth(12).setVisible(false);

    // The footer is never dimmed by a shot transition: there is always a
    // legible exit and a non-blocking way to grant browser audio permission.
    this.add.rectangle(320, 342, 640, 36, 0x080e10, 0.97).setDepth(25);
    this.add.rectangle(0, 323, 640, 2, 0x36413e).setOrigin(0, 0).setDepth(26);
    this.progress = this.add.rectangle(0, 323, 640, 2, 0xb89d69).setScale(0, 1).setOrigin(0, 0).setDepth(27).setName('intro-progress');
    const refreshAudio = () => {
      sound.text.setText(this.audio?.snapshot().unavailable ? 'AUDIO UNAVAILABLE' : audioActivated ? 'AUDIO ENABLED [A]' : 'ENABLE AUDIO [A]');
      mute.text.setText(preferences.muted ? 'UNMUTE [M]' : 'MUTE [M]');
    };
    const activate = () => {
      if (this.leaving) return;
      this.audio?.activate();
      audioActivated = Boolean(this.audio?.snapshot().contextState);
      refreshAudio();
    };
    const toggleMute = () => {
      if (this.leaving) return;
      preferences = { ...preferences, muted: !preferences.muted };
      writeAudioPreferences(preferences); this.audio?.setPreferences(preferences);
      if (!preferences.muted) activate();
      refreshAudio();
    };
    const sound = createSceneButton(this, 99, 342, '', activate, 178, 25);
    const mute = createSceneButton(this, 250, 342, '', toggleMute, 106, 25);
    const skip = createSceneButton(this, 518, 342, '[SPACE] / [ENTER] SKIP', () => this.finish(), 225, 25);
    for (const button of [sound, mute, skip]) {
      button.background.setDepth(26).setFillStyle(0x14201f).setStrokeStyle(1, 0x52655e);
      button.text.setDepth(27);
    }
    skip.background.setStrokeStyle(1, 0xa9956e);
    skip.text.setColor('#e7ddc3');
    sound.background.setName('intro-audio'); sound.text.setName('intro-audio-label');
    mute.background.setName('intro-mute'); mute.text.setName('intro-mute-label');
    skip.background.setName('intro-skip'); skip.text.setName('intro-skip-label');
    refreshAudio();

    const keyboard = this.input.keyboard;
    const pressed = new WeakSet<KeyboardEvent>();
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || pressed.has(event)) return;
      pressed.add(event);
      if (['Enter', 'Space', 'Escape'].includes(event.code)) { event.preventDefault(); this.finish(); }
      else if (event.code === 'KeyA') activate();
      else if (event.code === 'KeyM') toggleMute();
    };
    keyboard?.on('keydown', onKey);
    const cleanup = () => {
      if (this.disposed) return;
      this.disposed = true;
      keyboard?.off('keydown', onKey);
      this.events.off(Phaser.Scenes.Events.SHUTDOWN, cleanup);
      this.events.off(Phaser.Scenes.Events.DESTROY, cleanup);
      this.audio?.dispose(); this.audio = undefined;
      this.effects = undefined; this.heading = undefined; this.narrative = undefined;
      this.dial = undefined; this.eventLabel = undefined; this.progress = undefined;
    };
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);
    this.events.once(Phaser.Scenes.Events.DESTROY, cleanup);
    this.enterShot();
    this.update(0, 0);
  }

  private enterShot(): void {
    const shot = STORYBOARD[this.shotIndex];
    this.fragmentIndex = -1;
    this.effects?.start(shot);
    this.audio?.setShot(shot.id);
    this.eventLabel?.setVisible(shot.id === 'silence');
    this.dial?.setVisible(shot.id === 'radio').setText((RADIO_CONFIG.transmissions[0].frequencyTick / 10).toFixed(1) + ' MHz');
    this.updateFragment(0);
  }

  private updateFragment(index: number): void {
    if (!this.heading || !this.narrative || index === this.fragmentIndex) return;
    this.fragmentIndex = index;
    const shot = STORYBOARD[this.shotIndex];
    const fragment = shot.fragments[index];
    const title = shot.id === 'objective';
    const centered = title;
    const size = title ? (index === 0 ? 46 : index === 1 ? 27 : 23) : shot.id === 'before' ? 35 : 24;
    this.heading.setText(fragment.heading ?? shot.heading).setFontSize(size)
      .setPosition(centered ? 320 : 28, title ? (index === 1 ? 115 : 157) : shot.id === 'before' ? 231 : 243)
      .setOrigin(centered ? 0.5 : 0, centered ? 0.5 : 0)
      .setAlign(centered ? 'center' : 'left')
      .setColor(shot.id === 'radio' || title && index === 2 ? '#efd09a' : '#f0e7d7');
    this.narrative.setText(fragment.text).setFontSize(title && index === 0 ? 15 : shot.id === 'radio' ? 19 : 17)
      .setPosition(centered ? 320 : 28, title ? (index === 1 ? 192 : 201) : 280)
      .setOrigin(centered ? 0.5 : 0, centered ? 0.5 : 0)
      .setAlign(centered ? 'center' : 'left').setColor(shot.id === 'radio' ? '#f1e6cf' : '#e0e3d9');
    this.audio?.setFragment(index);
  }

  update(_time: number, delta: number): void {
    if (this.disposed || !this.effects || !this.heading || !this.narrative) return;
    const step = Number.isFinite(delta) ? Math.max(0, delta) : 0;
    if (this.leaving) {
      this.exitTime += step;
      const t = clamp(this.exitTime / FADE_MS);
      this.effects.fade(t);
      for (const text of [this.heading, this.narrative, this.dial, this.eventLabel]) if (text) setUiTextOpacity(this, text, 1 - t);
      if (t === 1 && !this.transitionQueued) {
        this.transitionQueued = true; this.audio?.dispose(); this.scene.start(SCENE_KEYS.menu);
      }
      return;
    }
    this.elapsed = Math.min(INTRO_DURATION, this.elapsed + step);
    this.progress?.setDisplaySize(640 * this.elapsed / INTRO_DURATION, 2);
    if (this.elapsed >= INTRO_DURATION) { this.finish(); return; }
    while (this.elapsed - this.shotStart >= STORYBOARD[this.shotIndex].duration) {
      this.shotStart += STORYBOARD[this.shotIndex].duration;
      this.shotIndex++;
      this.enterShot();
    }
    const shot = STORYBOARD[this.shotIndex];
    const local = this.elapsed - this.shotStart;
    let fragment = shot.fragments.length - 1;
    while (fragment > 0 && local < shot.fragments[fragment].at) fragment--;
    this.updateFragment(fragment);
    const fadeIn = shot.id === 'silence' ? 1 : clamp(local / 360);
    const fadeOut = shot.id === 'before' ? 1 : clamp((shot.duration - local) / 380);
    const fade = Math.min(fadeIn, fadeOut);
    this.effects.advance(shot, local, fade);
    setUiTextOpacity(this, this.heading, fade);
    setUiTextOpacity(this, this.narrative, fade * clamp((local - shot.fragments[fragment].at) / 180));
    if (this.eventLabel?.visible) setUiTextOpacity(this, this.eventLabel, fade * clamp(local / 350));
    if (this.dial?.visible) {
      const [x, y] = this.effects.platePoint(375, 148);
      this.dial.setPosition(x, y);
      setUiTextOpacity(this, this.dial, fade * (local < 780 ? (0.45 + 0.55 * clamp(local / 780)) * (0.91 + 0.09 * Math.sin(local / 105)) : 0.98));
    }
  }

  private finish(): void {
    if (this.leaving || this.disposed) return;
    this.leaving = true;
    markIntroSeen();
    this.audio?.silence();
    // No timer, tween completion or audio promise can initiate a second transition.
    this.input.keyboard?.resetKeys();
  }

  /** Read-only diagnostics, used by the same test fixture as world snapshots. */
  getIntroSnapshot() {
    return { shot: STORYBOARD[this.shotIndex].id, shotIndex: this.shotIndex, fragment: this.fragmentIndex,
      elapsed: this.elapsed, leaving: this.leaving, audio: this.audio?.snapshot() };
  }
}
