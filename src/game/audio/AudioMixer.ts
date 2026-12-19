import { readAudioPreferences, type AudioPreferences } from './AudioPreferences';

export type Cue = 'step' | 'sprint' | 'enemy' | 'chase' | 'attack' | 'pickup' | 'use' | 'rest' | 'switch' | 'radio' | 'menu' | 'metal' | 'end';
const CUES: Record<Cue, readonly [number, number, number, number, OscillatorType]> = {
  step: [78, 43, 0.075, 0.055, 'triangle'], sprint: [100, 45, 0.09, 0.075, 'triangle'],
  enemy: [63, 31, 0.11, 0.055, 'triangle'], chase: [95, 48, 0.5, 0.10, 'sine'],
  attack: [165, 42, 0.19, 0.12, 'triangle'], pickup: [330, 520, 0.13, 0.08, 'sine'],
  use: [240, 370, 0.18, 0.09, 'sine'], rest: [180, 270, 0.38, 0.10, 'sine'],
  switch: [240, 100, 0.055, 0.055, 'triangle'], radio: [450, 340, 0.08, 0.055, 'sine'],
  end: [125, 44, 0.29, 0.10, 'sine'],
  menu: [300, 390, 0.11, 0.08, 'sine'], metal: [670, 155, 0.65, 0.035, 'triangle'],
};

/** One optional context and master gain per active scene; sources never own
 * simulation state. All creation/resumption originates in a user gesture. */
export class AudioMixer {
  context?: AudioContext;
  master?: GainNode;
  unavailable = false;
  private closed = false;
  private preferences = readAudioPreferences();
  private wind?: AudioBufferSourceNode;
  private windFilter?: BiquadFilterNode;
  private windGain?: GainNode;
  private readonly voices = new Set<AudioScheduledSourceNode>();
  private scratch?: AudioBuffer;
  private finishTimer?: ReturnType<typeof setTimeout>;
  private quiet = false;
  private started = false;
  private readonly lastCue = new Map<Cue, number>();
  private stepMs = 0;
  private enemyMs = 0;
  private metalMs = 0;
  constructor(private readonly ambient = false) {}

  ensure(): AudioContext | undefined {
    if (this.closed || this.unavailable) return;
    try {
      if (!this.context) {
        const context = new AudioContext();
        this.context = context;
        this.master = context.createGain();
        this.master.gain.value = this.preferences.muted ? 0 : this.preferences.volume;
        this.master.connect(context.destination);
        if (this.ambient) this.startWind(context);
      }
      const ready = () => {
        if (!this.started && this.ambient && !this.closed) { this.started = true; this.cue('menu'); }
      };
      if (this.context.state !== 'running') void this.context.resume().then(ready).catch(() => { this.unavailable = true; });
      else ready();
      return this.context;
    } catch { this.unavailable = true; return; }
  }

  setPreferences(value: AudioPreferences): void {
    this.preferences = value;
    if (this.master && this.context) this.master.gain.setTargetAtTime(value.muted ? 0 : value.volume, this.context.currentTime, 0.025);
  }
  snapshot() {
    return { ...this.preferences, contextState: this.context?.state ?? null,
      voices: this.voices.size, unavailable: this.unavailable, wind: Boolean(this.wind), masterGain: this.master?.gain.value ?? null };
  }

  private startWind(context: AudioContext): void {
    const buffer = context.createBuffer(1, context.sampleRate * 3, context.sampleRate);
    let seed = 0x9137, drift = 0;
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      drift = drift * 0.94 + (seed / 2147483648 - 1) * 0.06;
      data[i] = drift;
    }
    this.wind = context.createBufferSource();
    this.wind.buffer = buffer;
    this.wind.loop = true;
    this.windFilter = context.createBiquadFilter();
    this.windFilter.type = 'lowpass';
    this.windFilter.frequency.value = 420;
    this.windGain = context.createGain();
    this.windGain.gain.value = 0.22;
    this.wind.connect(this.windFilter).connect(this.windGain).connect(this.master!);
    this.wind.start();
  }
  private footstepBuffer(context: AudioContext): AudioBuffer {
    if (this.scratch) return this.scratch;
    const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * 0.2), context.sampleRate);
    const data = buffer.getChannelData(0);
    let seed = 0x1642, brown = 0;
    for (let i = 0; i < data.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const white = seed / 2147483648 - 1;
      brown = 0.83 * brown + white * 0.17;
      data[i] = 0.6 * brown + 0.4 * white;
    }
    this.scratch = buffer;
    return buffer;
  }

  cue(cue: Cue, strength = 1): void {
    const c = this.context;
    if (!c || !this.master || this.unavailable || this.closed || c.state !== 'running' || this.preferences.muted || this.voices.size >= 8) return;
    const now = c.currentTime;
    if (now - (this.lastCue.get(cue) ?? -1) < 0.065) return;
    this.lastCue.set(cue, now);
    try {
      const [from, to, duration, loudness, type] = CUES[cue];
      const gain = c.createGain();
      let source: AudioScheduledSourceNode;
      let filter: BiquadFilterNode | undefined;
      if (cue === 'step' || cue === 'sprint' || cue === 'enemy' || cue === 'attack') {
        const noise = c.createBufferSource();
        noise.buffer = this.footstepBuffer(c);
        filter = c.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = cue === 'enemy' ? 200 : cue === 'attack' ? 950 : 460;
        noise.connect(filter).connect(gain);
        source = noise;
      } else {
        const oscillator = c.createOscillator();
        oscillator.type = type;
        oscillator.frequency.setValueAtTime(from, now);
        oscillator.frequency.exponentialRampToValueAtTime(to, now + duration);
        oscillator.connect(gain);
        source = oscillator;
      }
      gain.gain.setValueAtTime(Math.max(0.001, loudness * Math.min(1, Math.max(0, strength))), now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      gain.connect(this.master);
      this.voices.add(source);
      source.onended = () => { source.disconnect(); filter?.disconnect(); gain.disconnect(); this.voices.delete(source); };
      source.start(); source.stop(now + duration + 0.01);
    } catch { /* Feedback never changes the simulation. */ }
  }
  advance(delta: number, playerMoved: boolean, sprint: boolean, enemyDistance: number, enemyMoved: boolean, inside: boolean): void {
    if (!this.context || this.closed) return;
    this.stepMs = Math.max(0, this.stepMs - delta);
    this.enemyMs = Math.max(0, this.enemyMs - delta);
    this.metalMs += delta;
    if (playerMoved && this.stepMs === 0) { this.cue(sprint ? 'sprint' : 'step'); this.stepMs = sprint ? 180 : 285; }
    if (!inside && enemyMoved && enemyDistance < 135 && this.enemyMs === 0) {
      this.cue('enemy', 1 - enemyDistance / 150); this.enemyMs = 420;
    }
    if (this.metalMs >= 19000) { if (!inside) this.cue('metal'); this.metalMs = 0; }
    if (this.windGain && this.quiet !== inside) {
      this.quiet = inside;
      this.windGain.gain.setTargetAtTime(inside ? 0.055 : 0.22, this.context.currentTime, 0.2);
    }
  }
  /** Short run-end cue, with immediate ambient silence and bounded teardown.
   * Scene shutdown always cancels the timer and closes synchronously. */
  finish(): void {
    if (!this.context || this.context.state !== 'running' || this.preferences.muted) { this.dispose(); return; }
    this.windGain?.gain.setTargetAtTime(0, this.context.currentTime, 0.01);
    this.cue('end');
    this.finishTimer = setTimeout(() => this.dispose(), 340);
  }

  dispose(): void {
    if (this.closed) return;
    this.closed = true;
    if (this.finishTimer !== undefined) clearTimeout(this.finishTimer);
    for (const voice of this.voices) { try { voice.stop(); } catch { /* Ended. */ } voice.disconnect(); }
    this.voices.clear();
    try { this.wind?.stop(); } catch { /* Ended. */ }
    this.wind?.disconnect(); this.windFilter?.disconnect(); this.windGain?.disconnect(); this.master?.disconnect();
    if (this.context && this.context.state !== 'closed') void this.context.close().catch(() => {});
    this.context = undefined; this.wind = undefined; this.master = undefined;
  }
}
