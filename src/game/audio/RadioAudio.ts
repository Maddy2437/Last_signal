import type { RadioSnapshot } from '@/game/systems/RadioSystem';

export interface RadioAudioSnapshot {
  readonly status: 'idle' | 'running' | 'unavailable';
  readonly contextState: AudioContextState | null;
  readonly noiseActive: boolean;
  readonly noiseGain: number;
  readonly clickCount: number;
}

/** Optional scene-local Web Audio graph; no downloaded samples or speech.
 * Audio is feedback only and cannot affect simulation or discovery. */
export class RadioAudio {
  private context?: AudioContext;
  private noise?: AudioBufferSourceNode;
  private gain?: GainNode;
  private filter?: BiquadFilterNode;
  private readonly clicks = new Set<OscillatorNode>();
  private unavailable = false;
  private disposed = false;
  private clickCount = 0;
  private level = 0;

  private ensureContext(): AudioContext | undefined {
    if (this.unavailable || this.disposed) return undefined;
    if (this.context) return this.context;
    try {
      this.context = new AudioContext();
      return this.context;
    } catch {
      this.unavailable = true;
      return undefined;
    }
  }

  /** Only called directly from an accepted power-key user gesture. */
  powerChanged(state: RadioSnapshot): void {
    const context = this.ensureContext();
    if (!context) return;
    if (context.state !== 'running') {
      void context.resume().catch(() => { this.unavailable = true; this.stopNoise(); });
    }
    try {
      this.click(context, state.powered);
      if (state.powered) {
        if (!this.noise) this.startNoise(context);
        this.update(state);
      } else this.stopNoise();
    } catch {
      this.unavailable = true;
      this.stopNoise();
    }
  }

  private startNoise(context: AudioContext): void {
    // One second of seeded hiss, band-limited by a reusable bandpass.
    const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
    const samples = buffer.getChannelData(0);
    let seed = 0x7137;
    for (let i = 0; i < samples.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      samples[i] = seed / 2147483648 - 1;
    }
    const noise = context.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1800;
    filter.Q.value = 0.65;
    const gain = context.createGain();
    gain.gain.value = 0;
    noise.connect(filter).connect(gain).connect(context.destination);
    this.noise = noise;
    this.filter = filter;
    this.gain = gain;
    noise.start();
  }

  private click(context: AudioContext, on: boolean): void {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const now = context.currentTime;
    oscillator.type = 'triangle';
    oscillator.frequency.setValueAtTime(on ? 360 : 240, now);
    oscillator.frequency.exponentialRampToValueAtTime(on ? 180 : 100, now + 0.055);
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    oscillator.connect(gain).connect(context.destination);
    this.clicks.add(oscillator);
    oscillator.onended = () => {
      oscillator.disconnect();
      gain.disconnect();
      this.clicks.delete(oscillator);
    };
    oscillator.start(now);
    oscillator.stop(now + 0.08);
    this.clickCount++;
  }

  update(state: RadioSnapshot): void {
    if (!state.open || !state.powered) { this.stopNoise(); return; }
    if (!this.gain || !this.filter || !this.context) return;
    // Stronger reception and active playback reduce interference. Text is
    // the narrative playback representation, not a synthesized voice.
    const level = state.playing ? 0.012 : 0.012 + 0.16 * (1 - state.signalStrength / 100);
    if (level === this.level) return;
    this.level = level;
    this.gain.gain.setTargetAtTime(level, this.context.currentTime, 0.025);
    this.filter.frequency.setTargetAtTime(900 + 12 * (100 - state.signalStrength), this.context.currentTime, 0.025);
  }

  stopNoise(): void {
    if (this.noise) {
      try { this.noise.stop(); } catch { /* Already stopped. */ }
      this.noise.disconnect();
    }
    this.filter?.disconnect();
    this.gain?.disconnect();
    this.noise = undefined;
    this.gain = undefined;
    this.filter = undefined;
    this.level = 0;
  }

  silence(): void {
    this.stopNoise();
    for (const click of this.clicks) {
      try { click.stop(); } catch { /* Already stopped. */ }
      click.disconnect();
    }
    this.clicks.clear();
  }

  snapshot(): RadioAudioSnapshot {
    return { status: this.unavailable ? 'unavailable' : this.context?.state === 'running' ? 'running' : 'idle',
      contextState: this.context?.state ?? null, noiseActive: Boolean(this.noise), noiseGain: this.level,
      clickCount: this.clickCount };
  }

  dispose(): void {
    this.disposed = true;
    this.silence();
    if (this.context && this.context.state !== 'closed') void this.context.close().catch(() => {});
    this.context = undefined;
  }
}
