import { AudioMixer } from '@/game/audio/AudioMixer';
import type { AudioPreferences } from '@/game/audio/AudioPreferences';
import type { ShotId } from './storyboard';

// One noise loop and tonal bed, controlled by the same existing master gain.
// Individual environments crossfade by changing filter/gain, never layering
// unbounded sources. No recorded speech or music.
const BEDS: Record<ShotId, readonly [number, number, number, number]> = {
  before: [0.10, 420, 0.035, 55],
  silence: [0, 1000, 0, 42],
  aftermath: [0.18, 1150, 0.012, 45],
  survivor: [0.045, 520, 0.028, 60],
  radio: [0.16, 1750, 0.008, 95],
  objective: [0.03, 410, 0.045, 49],
};

export class CinematicAudio {
  private readonly mixer = new AudioMixer();
  private noise?: AudioBufferSourceNode;
  private noiseFilter?: BiquadFilterNode;
  private noiseGain?: GainNode;
  private drone?: OscillatorNode;
  private droneGain?: GainNode;
  private disposed = false;
  private shot: ShotId = 'before';
  private fragment = 0;

  /** Invoked only in the scene's accepted key or pointer gesture. */
  activate(): void {
    if (this.disposed) return;
    const context = this.mixer.ensure();
    if (!context || !this.mixer.master || this.noise) return;
    try {
      const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
      const samples = buffer.getChannelData(0);
      let seed = 0x2047, low = 0;
      for (let i = 0; i < samples.length; i++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const white = seed / 2147483648 - 1;
        low = 0.92 * low + 0.08 * white;
        samples[i] = 0.62 * low + 0.38 * white;
      }
      this.noise = context.createBufferSource();
      this.noise.buffer = buffer; this.noise.loop = true;
      this.noiseFilter = context.createBiquadFilter();
      this.noiseFilter.type = 'bandpass'; this.noiseFilter.Q.value = 0.55;
      this.noiseGain = context.createGain(); this.noiseGain.gain.value = 0;
      this.noise.connect(this.noiseFilter).connect(this.noiseGain).connect(this.mixer.master);
      this.drone = context.createOscillator(); this.drone.type = 'sine';
      this.droneGain = context.createGain(); this.droneGain.gain.value = 0;
      this.drone.connect(this.droneGain).connect(this.mixer.master);
      this.noise.start(); this.drone.start();
      this.applyBed();
    } catch { this.dispose(); /* Audio is optional. */ }
  }

  setPreferences(value: AudioPreferences): void { this.mixer.setPreferences(value); }

  setShot(shot: ShotId): void {
    this.shot = shot; this.fragment = 0;
    this.applyBed();
    if (shot === 'silence') { this.mixer.cue('radio', 0.65); this.mixer.cue('end', 0.72); }
    else if (shot === 'aftermath') this.mixer.cue('metal', 0.75);
    else if (shot === 'survivor') this.mixer.cue('switch', 0.45);
    else if (shot === 'radio') { this.mixer.cue('switch', 0.8); this.mixer.cue('radio', 0.65); }
    else if (shot === 'objective') this.mixer.cue('rest', 0.5);
  }

  setFragment(fragment: number): void {
    this.fragment = fragment;
    if (this.shot === 'radio') { this.applyBed(); this.mixer.cue('radio', 0.38); }
  }

  private applyBed(): void {
    const c = this.mixer.context;
    if (!c || !this.noiseGain || !this.noiseFilter || !this.droneGain || !this.drone) return;
    const [noise, filter, drone, hz] = BEDS[this.shot];
    const now = c.currentTime;
    this.noiseGain.gain.setTargetAtTime(this.shot === 'radio' ? noise * (1 - this.fragment * 0.22) : noise, now, 0.12);
    this.noiseFilter.frequency.setTargetAtTime(filter, now, 0.15);
    this.droneGain.gain.setTargetAtTime(drone, now, 0.12);
    this.drone.frequency.setTargetAtTime(hz, now, 0.12);
  }

  silence(): void {
    const now = this.mixer.context?.currentTime;
    if (now !== undefined) {
      this.noiseGain?.gain.setTargetAtTime(0, now, 0.03);
      this.droneGain?.gain.setTargetAtTime(0, now, 0.03);
    }
  }

  snapshot() { return { ...this.mixer.snapshot(), bed: this.shot, noise: Boolean(this.noise), drone: Boolean(this.drone) }; }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const source of [this.noise, this.drone]) {
      try { source?.stop(); } catch { /* Already ended. */ }
      source?.disconnect();
    }
    this.noiseFilter?.disconnect(); this.noiseGain?.disconnect(); this.droneGain?.disconnect();
    this.noise = undefined; this.drone = undefined;
    this.mixer.dispose();
  }
}
