import { FLASHLIGHT_CONFIG, type FlashlightConfig } from '@/game/config/flashlightConfig';

export interface FlashlightSnapshot {
  readonly charge: number;
  readonly percentage: number;
  readonly on: boolean;
  readonly low: boolean;
  readonly empty: boolean;
  readonly paused: boolean;
}

/** Scene-local resource. The caller supplies elapsed active simulation time. */
export class FlashlightSystem {
  private remaining: number;
  private enabled = false;
  private stopped = false;

  constructor(private readonly config: FlashlightConfig = FLASHLIGHT_CONFIG) {
    if (![config.maxCharge, config.initialCharge, config.drainPerSecond, config.rechargeAmount, config.lowThreshold].every(Number.isFinite)
      || config.maxCharge <= 0 || config.initialCharge < 0 || config.initialCharge > config.maxCharge
      || config.drainPerSecond <= 0 || config.rechargeAmount <= 0 || config.lowThreshold < 0 || config.lowThreshold > 100) {
      throw new RangeError('Invalid flashlight configuration');
    }
    this.remaining = config.initialCharge;
  }

  get charge(): number { return this.remaining; }
  get percentage(): number { return this.remaining / this.config.maxCharge * 100; }
  get on(): boolean { return this.enabled; }
  get empty(): boolean { return this.remaining === 0; }
  get low(): boolean { return !this.empty && this.percentage < this.config.lowThreshold; }

  toggle(): boolean {
    if (!this.stopped && !this.empty) this.enabled = !this.enabled;
    return this.enabled;
  }

  advance(deltaMs: number): void {
    if (!this.enabled || this.stopped || !Number.isFinite(deltaMs) || deltaMs <= 0) return;
    const next = this.remaining - this.config.drainPerSecond * (deltaMs / 1000);
    // Remove floating-point residue at an exact exhaustion boundary.
    this.remaining = next <= this.config.maxCharge * 1e-12 ? 0 : next;
    if (this.empty) this.enabled = false;
  }

  recharge(): number {
    if (this.stopped) return 0;
    const previous = this.remaining;
    this.remaining = Math.min(this.config.maxCharge, previous + this.config.rechargeAmount);
    return this.remaining - previous;
  }

  pause(): void {
    this.enabled = false;
    this.stopped = true;
  }

  snapshot(): FlashlightSnapshot {
    return { charge: this.charge, percentage: this.percentage, on: this.on, low: this.low,
      empty: this.empty, paused: this.stopped };
  }
}
