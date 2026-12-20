import { uiText } from '@/game/ui/UiText';
import type { Scene, GameObjects } from 'phaser';
import { RADIO_CONFIG } from '@/game/config/radioConfig';
import type { RadioSnapshot } from '@/game/systems/RadioSystem';

const AMBER = '#dfc18a';
const MUTED = '#a1ac95';

/** A fixed receiver faceplate between the existing clock and survival HUDs.
 * All objects are created once; state updates only change visual properties. */
export class RadioHud {
  private readonly objects: (GameObjects.Rectangle | GameObjects.Text | GameObjects.Graphics)[] = [];
  private readonly clue: GameObjects.Text;
  private readonly prompt: GameObjects.Text;
  private readonly power: GameObjects.Text;
  private readonly frequency: GameObjects.Text;
  private readonly signal: GameObjects.Text;
  private readonly meter: GameObjects.Rectangle[];
  private readonly waveform: GameObjects.Graphics;
  private readonly status: GameObjects.Text;
  private readonly title: GameObjects.Text;
  private readonly message: GameObjects.Text;
  private readonly progress: GameObjects.Text;
  private readonly controls: GameObjects.Text;
  private lastSignal = -1;
  private lastPower = false;
  private lastOpen = false;

  constructor(scene: Scene) {
    const rect = (x: number, y: number, w: number, h: number, fill: number, stroke = 0) => {
      const object = scene.add.rectangle(x, y, w, h, fill).setOrigin(0).setScrollFactor(0).setDepth(30).setVisible(false);
      if (stroke) object.setStrokeStyle(1, stroke);
      this.objects.push(object);
      return object;
    };
    const text = (x: number, y: number, value: string, color: string, size = 10, wrap?: number, display = false, keys = false) => {
      const object = uiText(scene, x, y, value, { fontSize: size + 'px', color,
        ...(wrap ? { wordWrap: { width: wrap, useAdvancedWrap: true } } : {}) }, { display, keys })
        .setScrollFactor(0).setDepth(32).setVisible(false);
      this.objects.push(object);
      return object;
    };
    rect(156, 42, 316, 281, 0x232820, 0x929177).setName('radio-hud');
    rect(161, 47, 306, 271, 0x171d17, 0x4e5546);
    // Fasteners and top grille.
    for (const x of [164, 460]) for (const y of [50, 311]) rect(x, y, 3, 3, 0x8c8e73);
    text(173, 52, 'EMERGENCY RECEIVER', MUTED, 11);
    this.power = text(459, 52, '', AMBER, 10).setOrigin(1, 0).setName('radio-power');
    rect(173, 68, 282, 54, 0x0d1712, 0x596952);
    this.frequency = text(184, 72, '', AMBER, 25, undefined, true).setName('radio-frequency');
    text(184, 102, (RADIO_CONFIG.minimumTick / 10).toFixed(1) + '   |   FM   |   ' +
      (RADIO_CONFIG.maximumTick / 10).toFixed(1), MUTED, 10);
    this.signal = text(447, 76, '', '#e2e8de', 12).setOrigin(1, 0).setName('radio-signal');
    this.meter = Array.from({ length: 10 }, (_, i) => rect(365 + i * 8, 96, 6, 15, 0x303d32).setDepth(31));
    rect(173, 129, 282, 36, 0x0c1410, 0x46564a);
    this.waveform = scene.add.graphics().setScrollFactor(0).setDepth(31).setVisible(false).setName('radio-waveform');
    this.objects.push(this.waveform);
    this.status = text(181, 150, '', AMBER, 11, undefined, false, true).setName('radio-status');
    rect(173, 172, 282, 107, 0x111912, 0x46564a);
    this.title = text(181, 179, '', AMBER, 12, 266).setName('radio-title');
    this.message = text(181, 201, '', '#e2e8de', 13, 264).setName('radio-message').setLineSpacing(1);
    this.progress = text(447, 263, '', '#c6d0bb', 10).setOrigin(1, 0).setName('radio-progress');
    this.controls = text(173, 284, '', '#d3d9c7', 11, 282, false, true).setName('radio-controls').setLineSpacing(2);
    this.clue = uiText(scene, 16, 214, '', { fontSize: '10px', color: AMBER,
      backgroundColor: '#101713', padding: { x: 4, y: 3 }, wordWrap: { width: 130 } })
      .setName('radio-clue').setScrollFactor(0).setDepth(12).setVisible(false);
    this.prompt = uiText(scene, 16, 244, '[Q] OPERATE RADIO', {
      fontSize: '10px', fontStyle: 'bold', color: AMBER,
      backgroundColor: '#101713', padding: { x: 4, y: 3 },
    }, { keys: true }).setName('radio-prompt').setScrollFactor(0).setDepth(12).setVisible(false);
  }

  update(state: RadioSnapshot, reachable: boolean, audioUnavailable: boolean): void {
    if (state.open !== this.lastOpen) {
      for (const object of this.objects) {
        object.setVisible(state.open);
      }
      this.lastOpen = state.open;
    }
    const count = state.narrative.discoveredTransmissionIds.length;
    const clueText = count ? 'CLUE / SIGNAL LOGGED\nNORTHERN EVAC. ZONE' : '';
    if (this.clue.text !== clueText) this.clue.setText(clueText);
    this.clue.setVisible(count > 0 && !state.ended);
    this.prompt.setVisible(reachable && !state.open && !state.ended);
    if (!state.open) return;
    const set = (object: GameObjects.Text, value: string) => { if (object.text !== value) object.setText(value); };
    set(this.power, state.powered ? 'POWER ON' : 'POWER OFF');
    set(this.frequency, state.frequencyMHz.toFixed(1) + ' MHz');
    set(this.signal, Math.round(state.signalStrength) + '% SIG');
    const rounded = Math.round(state.signalStrength);
    if (rounded !== this.lastSignal || state.powered !== this.lastPower) {
      this.lastSignal = rounded;
      this.lastPower = state.powered;
      this.meter.forEach((segment, i) => segment.setFillStyle(i < Math.ceil(rounded / 10) ? 0x9db078 : 0x303d32));
      this.waveform.clear().lineStyle(1, 0x536f51);
      let previous = 140;
      for (let i = 0; i < 52; i++) {
        const next = 140 + (state.powered ? Math.round(Math.sin(i * 2.31) * (1 - rounded / 100) * 8 + Math.sin(i * .43) * rounded / 100 * 5) : 0);
        if (i) this.waveform.lineBetween(181 + (i - 1) * 5, previous, 181 + i * 5, next);
        previous = next;
      }
    }
    set(this.status, !state.powered ? 'STANDBY' : state.playing || state.complete ? 'LOCKED / CLEAR SIGNAL' :
      state.canLock ? 'CLEAR SIGNAL / ENTER TO LOCK' : rounded >= 75 ? 'STRONG / FINE TUNE' : rounded >= 35 ? 'INTERFERENCE / TUNE' : 'STATIC / SEARCHING');
    set(this.title, state.title ?? (count ? 'KNOWN TRANSMISSION LOGGED' : 'NO TRANSMISSION ACQUIRED'));
    set(this.message, state.chunk ?? (!state.powered ? 'Press F to power the receiver.' :
      state.message === 'NO LOCK / ADJUST FREQUENCY' ? 'Unable to lock. Adjust the frequency and try again.' :
        'Tune through the static. Lock onto a clear signal with Enter.'));
    set(this.progress, state.chunkCount ? (state.complete ? 'COMPLETE' : (state.chunkIndex + 1) + ' / ' + state.chunkCount) :
      audioUnavailable ? 'AUDIO UNAVAILABLE / TEXT ACTIVE' : '');
    set(this.controls, '← / → TUNE (HOLD TO SCAN)  ENTER LOCK/REPLAY\nF  POWER   ESC CLOSE');
  }
}
