import { DAY_NIGHT_CONFIG, TIME_PHASES, type DayNightConfig, type TimePhase } from '@/game/config/dayNightConfig';

const MINUTES_PER_DAY = 1440;
const wrapMinute = (minute: number): number => (minute % MINUTES_PER_DAY + MINUTES_PER_DAY) % MINUTES_PER_DAY;
const smooth = (fraction: number): number => fraction * fraction * (3 - 2 * fraction);

export interface DayNightSnapshot {
  readonly cycleElapsedMs: number;
  readonly phase: TimePhase;
  readonly phaseProgress: number;
  readonly minuteOfDay: number;
  readonly nightFactor: number;
  readonly paused: boolean;
}

/** Pure simulation clock. No timers, rendering objects, listeners or wall-clock time. */
export class DayNightSystem {
  private readonly boundaries: readonly number[];
  private readonly clockStarts: readonly number[];
  private readonly clockSpans: readonly number[];
  readonly cycleDurationMs: number;
  private elapsed = 0;
  private compensation = 0;
  private index = 0;
  private stopped = false;

  constructor(config: DayNightConfig = DAY_NIGHT_CONFIG) {
    const durations = TIME_PHASES.map(phase => config.durationMs[phase]);
    this.clockStarts = TIME_PHASES.map(phase => config.startMinute[phase]);
    if (durations.some(ms => !Number.isSafeInteger(ms) || ms <= 0) ||
        this.clockStarts.some(minute => !Number.isInteger(minute) || minute < 0 || minute >= MINUTES_PER_DAY)) {
      throw new Error('Invalid day-night phase duration or clock minute.');
    }
    this.boundaries = [0, durations[0], durations[0]+durations[1], durations[0]+durations[1]+durations[2]];
    this.cycleDurationMs = durations.reduce((sum, ms) => sum+ms, 0);
    if (!Number.isSafeInteger(this.cycleDurationMs)) throw new Error('Invalid total day-night duration.');
    this.clockSpans = this.clockStarts.map((minute, i) => wrapMinute(this.clockStarts[(i+1)%TIME_PHASES.length]-minute));
    if (this.clockSpans.some(span => span <= 0) ||
        this.clockSpans.reduce((sum, span) => sum+span, 0) !== MINUTES_PER_DAY) {
      throw new Error('Clock boundaries must cover one ordered 24-hour day.');
    }
  }

  get phase(): TimePhase { return TIME_PHASES[this.index]; }
  get phaseProgress(): number {
    const start = this.boundaries[this.index];
    const end = this.boundaries[this.index+1] ?? this.cycleDurationMs;
    return (this.elapsed-start)/(end-start);
  }
  get minuteOfDay(): number {
    return wrapMinute(Math.floor(this.clockStarts[this.index]+this.clockSpans[this.index]*this.phaseProgress + 1e-9));
  }
  get nightFactor(): number {
    switch (this.phase) {
      case 'DAY': return 0;
      case 'EVENING': return smooth(this.phaseProgress);
      case 'NIGHT': return 1;
      case 'DAWN': return 1-smooth(this.phaseProgress);
    }
  }
  get paused(): boolean { return this.stopped; }
  pause(): void { this.stopped = true; }

  /**
   * Return the number of phase boundaries crossed (including complete cycles);
   * consumers sample final phase/lighting from this same update. Whole-cycle
   * modulo arithmetic keeps large deltas O(1), without replaying missed frames.
   */
  advance(deltaMs: number): number {
    if (this.stopped || !Number.isFinite(deltaMs) || deltaMs <= 0) return 0;
    const previousIndex = this.index;
    let cycles = Math.floor(deltaMs/this.cycleDurationMs);
    // Compensated summation avoids cumulative fractional-frame drift.
    const part = deltaMs%this.cycleDurationMs-this.compensation;
    const sum = this.elapsed+part;
    this.compensation = (sum-this.elapsed)-part;
    this.elapsed = sum;
    if (this.elapsed >= this.cycleDurationMs) {
      this.elapsed -= this.cycleDurationMs;
      cycles++;
    }
    // A strictly sub-microsecond residue at a boundary must not put equal
    // elapsed 30/60 FPS simulations on different sides of the phase.
    const epsilon = 1e-7;
    if (this.cycleDurationMs-this.elapsed <= epsilon) {
      this.elapsed = 0;
      this.compensation = 0;
      cycles++;
    }
    for (let i=1; i<this.boundaries.length; i++) {
      if (Math.abs(this.elapsed-this.boundaries[i]) <= epsilon) {
        this.elapsed = this.boundaries[i];
        this.compensation = 0;
        break;
      }
    }
    this.index = this.elapsed >= this.boundaries[3] ? 3 : this.elapsed >= this.boundaries[2] ? 2 :
      this.elapsed >= this.boundaries[1] ? 1 : 0;
    return cycles*TIME_PHASES.length+this.index-previousIndex;
  }

  snapshot(): DayNightSnapshot {
    return { cycleElapsedMs: this.elapsed, phase: this.phase, phaseProgress: this.phaseProgress,
      minuteOfDay: this.minuteOfDay, nightFactor: this.nightFactor, paused: this.paused };
  }
}

export function formatGameTime(minuteOfDay: number): string {
  const hour = Math.floor(minuteOfDay/60);
  return String(hour%12 || 12).padStart(2, '0')+':'+String(minuteOfDay%60).padStart(2, '0')+
    (hour < 12 ? ' AM' : ' PM');
}
