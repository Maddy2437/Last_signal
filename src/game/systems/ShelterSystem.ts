import { SHELTER_CONFIG, type RestConfig } from '@/game/config/shelterConfig';
import type { InteractionResult } from '@/game/objects/Interactable';
import type { SurvivalSystem, SurvivalReadout } from '@/game/systems/SurvivalSystem';

export interface ShelterSnapshot {
  readonly inside: boolean;
  readonly protected: boolean;
  readonly resting: boolean;
  readonly remainingMs: number;
  readonly progress: number;
  readonly canRest: boolean;
  readonly ended: boolean;
  readonly message: string;
  readonly restored: number;
}

/** One run's shelter and rest rules. SurvivalSystem remains the health authority. */
export class ShelterSystem {
  private inside = false;
  private remainingMs = 0;
  private ended = false;
  private message = '';
  private restored = 0;
  private readonly config: RestConfig;

  constructor(config: RestConfig = SHELTER_CONFIG) {
    if (!Number.isFinite(config.restDurationMs) || config.restDurationMs <= 0 ||
      !Number.isFinite(config.restHealth) || config.restHealth <= 0) {
      throw new Error('Invalid shelter rest configuration.');
    }
    this.config = { restDurationMs: config.restDurationMs, restHealth: config.restHealth };
  }

  get protected(): boolean { return this.inside && !this.ended; }
  get resting(): boolean { return this.remainingMs > 0; }

  enter(survival: SurvivalReadout): InteractionResult {
    if (this.ended || !survival.alive) return { status: 'blocked', message: 'Run ended' };
    if (this.inside) return { status: 'blocked', message: 'Already sheltered' };
    this.inside = true;
    this.message = '';
    this.restored = 0;
    return { status: 'success', message: 'SAFEHOUSE — PROTECTED' };
  }

  leave(survival: SurvivalReadout): InteractionResult {
    if (this.ended || !survival.alive) return { status: 'blocked', message: 'Run ended' };
    if (!this.inside) return { status: 'blocked', message: 'Not sheltered' };
    const cancelled = this.resting;
    this.inside = false;
    this.remainingMs = 0;
    this.message = cancelled ? 'REST CANCELLED' : '';
    this.restored = 0;
    return { status: 'success', message: cancelled ? 'Rest cancelled — left safehouse' : 'LEFT SAFEHOUSE' };
  }

  canRest(survival: SurvivalReadout): boolean {
    return this.protected && survival.alive && !this.resting && survival.value('health') < survival.maximum('health');
  }

  startRest(survival: SurvivalReadout): InteractionResult {
    if (this.ended || !survival.alive) return { status: 'blocked', message: 'Run ended' };
    if (!this.protected) return { status: 'blocked', message: 'Rest only inside safehouse' };
    if (this.resting) return { status: 'blocked', message: 'Already resting' };
    if (!this.canRest(survival)) return { status: 'blocked', message: 'Health is already full' };
    this.remainingMs = this.config.restDurationMs;
    this.message = '';
    this.restored = 0;
    return { status: 'success', message: 'Resting — survival time continues' };
  }

  /** Advance existing survival over the whole frame. Split only at the rest
   * completion boundary so healing precedes later depletion in a long step.
   * A lethal event at or before that boundary always wins. */
  advance(deltaMs: number, survival: SurvivalSystem): number {
    if (this.ended) return 0;
    if (!survival.alive) { this.endRun(); return 0; }
    if (!Number.isFinite(deltaMs) || deltaMs <= 0) return 0;
    const first = this.resting ? Math.min(deltaMs, this.remainingMs) : deltaMs;
    let elapsed = survival.advance(first);
    if (!survival.alive) { this.endRun(); return elapsed; }

    if (this.resting) {
      this.remainingMs = Math.max(0, this.remainingMs - elapsed);
      // Ignore only sub-microsecond floating-point frame residue.
      if (this.remainingMs <= Math.min(1e-7, this.config.restDurationMs * 1e-10)) {
        this.remainingMs = 0;
        this.restored = survival.restore('health', this.config.restHealth);
        this.message = 'REST COMPLETE';
      }
    }
    const remainder = deltaMs - first;
    if (remainder > 0) elapsed += survival.advance(remainder);
    if (!survival.alive) this.endRun();
    return elapsed;
  }

  endRun(): void {
    if (this.ended) return;
    if (this.resting) this.message = 'REST CANCELLED';
    this.remainingMs = 0;
    this.inside = false;
    this.ended = true;
  }

  snapshot(survival: SurvivalReadout): ShelterSnapshot {
    return { inside: this.protected, protected: this.protected, resting: this.resting,
      remainingMs: this.remainingMs, progress: this.resting ? 1 - this.remainingMs / this.config.restDurationMs :
        this.message === 'REST COMPLETE' ? 1 : 0,
      canRest: this.canRest(survival), ended: this.ended, message: this.message, restored: this.restored };
  }
}
