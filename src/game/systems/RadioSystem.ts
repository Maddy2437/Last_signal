import { RADIO_CONFIG, type RadioConfig, type RadioTransmission } from '@/game/config/radioConfig';
import type { InteractionResult } from '@/game/objects/Interactable';

export interface NarrativeState {
  readonly discoveredTransmissionIds: readonly string[];
}

export interface RadioSnapshot {
  readonly open: boolean;
  readonly powered: boolean;
  readonly frequencyMHz: number;
  readonly signalStrength: number;
  readonly canLock: boolean;
  readonly playing: boolean;
  readonly complete: boolean;
  readonly title: string | null;
  readonly chunk: string | null;
  readonly chunkIndex: number;
  readonly chunkCount: number;
  readonly message: string;
  readonly narrative: NarrativeState;
  readonly ended: boolean;
}

/** A run-local receiver. Frequency arithmetic is integer tenths of MHz;
 * playback uses elapsed simulation time, not wall-clock timers or audio events. */
export class RadioSystem {
  private readonly config: RadioConfig;
  private tick: number;
  private opened = false;
  private power = false;
  private ended = false;
  private active?: RadioTransmission;
  private index = 0;
  private elapsed = 0;
  private finished = false;
  private message = '';
  private readonly discovered = new Set<string>();

  constructor(config: RadioConfig = RADIO_CONFIG, restored?: { readonly frequencyTick: number; readonly discoveredTransmissionIds: readonly string[] }) {
    const { minimumTick: min, maximumTick: max, initialTick: initial, stepTicks: step,
      lockRangeTicks: lock, strongRangeTicks: strong, detectionRangeTicks: detection } = config;
    if (![min, max, initial, step, lock, strong, detection].every(Number.isSafeInteger) ||
        min <= 0 || max <= min || initial < min || initial > max || step <= 0 ||
        lock < 0 || strong <= lock || detection <= strong) {
      throw new Error('Invalid radio tuning configuration.');
    }
    const ids = new Set<string>();
    for (const transmission of config.transmissions) {
      if (!transmission.id || !transmission.title || ids.has(transmission.id) ||
          !Number.isSafeInteger(transmission.frequencyTick) || transmission.frequencyTick < min ||
          transmission.frequencyTick > max || !transmission.chunks.length ||
          transmission.chunks.some(chunk => !chunk.text || !Number.isSafeInteger(chunk.durationMs) || chunk.durationMs <= 0)) {
        throw new Error('Invalid radio transmission.');
      }
      ids.add(transmission.id);
    }
    this.config = { ...config, transmissions: config.transmissions.map(transmission => ({
      ...transmission, chunks: transmission.chunks.map(chunk => ({ ...chunk })),
    })) };
    if (restored && (!Number.isSafeInteger(restored.frequencyTick) || restored.frequencyTick < min ||
        restored.frequencyTick > max || restored.discoveredTransmissionIds.some(id => !ids.has(id)))) {
      throw new Error('Invalid saved radio state.');
    }
    this.tick = restored?.frequencyTick ?? initial;
    for (const id of restored?.discoveredTransmissionIds ?? []) this.discovered.add(id);
  }

  get isOpen(): boolean { return this.opened; }
  get discoveredCount(): number { return this.discovered.size; }

  open(sheltered: boolean, alive: boolean): InteractionResult {
    if (this.ended || !alive) return { status: 'blocked', message: 'Run ended' };
    if (!sheltered) return { status: 'blocked', message: 'Radio only inside safehouse' };
    if (this.opened) return { status: 'blocked', message: 'Radio already open' };
    this.opened = true;
    this.message = 'RECEIVER STANDBY';
    return { status: 'success', message: 'Emergency receiver' };
  }

  private interrupt(): void {
    this.active = undefined;
    this.index = 0;
    this.elapsed = 0;
    this.finished = false;
  }

  close(): void {
    this.interrupt();
    this.opened = false;
    this.power = false;
    this.message = '';
  }

  endRun(): void {
    this.close();
    this.ended = true;
  }

  togglePower(): void {
    if (!this.opened || this.ended) return;
    this.power = !this.power;
    this.interrupt();
    this.message = this.power ? 'SCANNING / TUNE TO SIGNAL' : 'RECEIVER STANDBY';
  }

  tune(direction: -1 | 1): void {
    if (!this.opened || !this.power || this.ended) return;
    const next = Math.max(this.config.minimumTick, Math.min(this.config.maximumTick,
      this.tick + direction * this.config.stepTicks));
    if (next === this.tick) return;
    this.tick = next;
    this.interrupt();
    this.message = this.canLock ? 'SIGNAL READY / ENTER TO LOCK' : 'SCANNING / TUNE TO SIGNAL';
  }

  private get nearest(): RadioTransmission | undefined {
    return this.config.transmissions.reduce<RadioTransmission | undefined>((nearest, candidate) =>
      !nearest || Math.abs(this.tick - candidate.frequencyTick) < Math.abs(this.tick - nearest.frequencyTick)
        ? candidate : nearest, undefined);
  }

  private get distance(): number {
    const nearest = this.nearest;
    return nearest ? Math.abs(this.tick - nearest.frequencyTick) : Infinity;
  }

  get canLock(): boolean {
    return this.opened && this.power && !this.ended && this.distance <= this.config.lockRangeTicks;
  }

  get signalStrength(): number {
    if (!this.opened || !this.power || this.ended) return 0;
    const distance = this.distance;
    const { strongRangeTicks: strong, detectionRangeTicks: detection } = this.config;
    // 5% noise floor, 75% at strong-range edge, 100% at exact centre.
    return distance <= strong ? 100 - 25 * distance / strong :
      5 + 70 * Math.max(0, (detection - distance) / (detection - strong));
  }

  lock(): boolean {
    if (!this.opened || !this.power || this.ended || (this.active && !this.finished)) return false;
    const transmission = this.nearest;
    if (!this.canLock || !transmission) {
      this.message = 'NO LOCK / ADJUST FREQUENCY';
      return false;
    }
    this.interrupt();
    this.active = transmission;
    const known = this.discovered.has(transmission.id);
    this.discovered.add(transmission.id);
    this.message = known ? 'KNOWN SIGNAL / PLAYING' : 'NEW SIGNAL / PLAYING';
    return true;
  }

  advance(deltaMs: number): void {
    if (!this.active || this.finished || !Number.isFinite(deltaMs) || deltaMs <= 0) return;
    this.elapsed += deltaMs;
    while (this.elapsed + 1e-7 >= this.active.chunks[this.index].durationMs) {
      this.elapsed = Math.max(0, this.elapsed - this.active.chunks[this.index].durationMs);
      if (this.index === this.active.chunks.length - 1) {
        this.finished = true;
        this.message = 'TRANSMISSION ENDED / ENTER REPLAY';
        this.elapsed = 0;
        break;
      }
      this.index++;
    }
  }

  snapshot(): RadioSnapshot {
    return { open: this.opened, powered: this.power, frequencyMHz: this.tick / 10,
      signalStrength: this.signalStrength, canLock: this.canLock, playing: Boolean(this.active && !this.finished),
      complete: this.finished, title: this.active?.title ?? null, chunk: this.active?.chunks[this.index].text ?? null,
      chunkIndex: this.index, chunkCount: this.active?.chunks.length ?? 0, message: this.message,
      narrative: { discoveredTransmissionIds: [...this.discovered] }, ended: this.ended };
  }
}
