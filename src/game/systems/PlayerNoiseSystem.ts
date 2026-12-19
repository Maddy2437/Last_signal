import { NOISE_CONFIG, type Point } from '@/game/config/enemyConfig';

export type MovementMode = 'still' | 'walk' | 'sprint';
export interface SoundEvent {
  readonly id: number;
  readonly position: Point;
  readonly radius: number;
  readonly expiresAt: number;
}

/** A single recent footstep, emitted only after actual world displacement. */
export class PlayerNoiseSystem {
  private sequence = 0;
  private latest?: SoundEvent;
  private nextAt = 0;
  private previousMode: MovementMode = 'still';

  observe(now: number, position: Point, mode: MovementMode, displacement: number): void {
    const changed = mode !== this.previousMode;
    this.previousMode = mode;
    if (mode === 'still' || displacement <= 0.01) return;
    if (!changed && now < this.nextAt) return;
    const sprint = mode === 'sprint';
    this.latest = {
      id: ++this.sequence, position: { ...position },
      radius: sprint ? NOISE_CONFIG.sprintRadius : NOISE_CONFIG.walkRadius,
      expiresAt: now + NOISE_CONFIG.lifetimeMs,
    };
    this.nextAt = now + (sprint ? NOISE_CONFIG.sprintIntervalMs : NOISE_CONFIG.walkIntervalMs);
  }

  recent(now: number): SoundEvent | undefined {
    if (!this.latest || now >= this.latest.expiresAt) return undefined;
    return this.latest;
  }
}
