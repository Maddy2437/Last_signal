import type { EnemyConfig, Point } from '@/game/config/enemyConfig';
import type { EnemyState } from '@/game/systems/EnemyAISystem';
import type { SurvivalSystem } from '@/game/systems/SurvivalSystem';

type AttackConfig = Pick<EnemyConfig, 'attackRange' | 'attackDamage' | 'attackCooldownMs' | 'attackDurationMs' | 'attackWindupMs'>;
export interface AttackObservation {
  readonly state: EnemyState;
  readonly enemy: Point;
  readonly player: Point;
  readonly visible: boolean;
  readonly clear: boolean;
  readonly playerProtected?: boolean;
}
export interface AttackSnapshot {
  readonly phase: 'ready' | 'windup' | 'recovery' | 'cooldown' | 'disabled';
  readonly readyAt: number;
  readonly startedAt?: number;
}
export interface AttackUpdate {
  readonly active: boolean;
  readonly hit: number;
  readonly started: boolean;
  readonly cancelled: boolean;
}

/** One scene-local attack, committed at most once. All times are simulation ms. */
export class EnemyAttackSystem {
  private readyAt = 0;
  private startedAt?: number;
  private committed = false;
  private now = 0;
  private disabled = false;
  private readonly config: AttackConfig;

  constructor(config: AttackConfig) {
    const { attackRange, attackDamage, attackCooldownMs, attackDurationMs, attackWindupMs } = config;
    if (![attackRange, attackDamage, attackCooldownMs, attackDurationMs, attackWindupMs]
      .every(value => Number.isFinite(value) && value > 0) ||
      attackWindupMs >= attackDurationMs || attackDurationMs > attackCooldownMs) {
      throw new Error('Invalid enemy attack timing or values.');
    }
    this.config = { attackRange, attackDamage, attackCooldownMs, attackDurationMs, attackWindupMs };
  }

  snapshot(): AttackSnapshot {
    const phase = this.disabled ? 'disabled' : this.startedAt !== undefined ?
      this.committed ? 'recovery' : 'windup' : this.now < this.readyAt ? 'cooldown' : 'ready';
    return { phase, readyAt: this.readyAt, startedAt: this.startedAt };
  }

  /** End the current windup/recovery without resetting the earned cooldown. */
  cancelCurrent(): void {
    this.startedAt = undefined;
  }

  disable(): void {
    this.disabled = true;
    this.startedAt = undefined;
  }

  step(now: number, observation: AttackObservation, survival: SurvivalSystem): AttackUpdate {
    const idle = { active: false, hit: 0, started: false, cancelled: false };
    if (!survival.alive) this.disable();
    if (this.disabled) return idle;
    if (!Number.isFinite(now) || now < this.now) return { ...idle, active: this.startedAt !== undefined };
    this.now = now;
    const valid = !observation.playerProtected && observation.state === 'CHASE' && observation.visible && observation.clear &&
      Math.hypot(observation.enemy.x-observation.player.x, observation.enemy.y-observation.player.y) <= this.config.attackRange;

    if (this.startedAt !== undefined) {
      if (!valid) {
        this.startedAt = undefined;
        return { ...idle, cancelled: true };
      }
      const elapsed = now - this.startedAt + 1e-8; // Ignore only floating-point clock residue.
      let hit = 0;
      if (!this.committed && elapsed >= this.config.attackWindupMs) {
        this.committed = true;
        hit = survival.damage(this.config.attackDamage);
      }
      if (!survival.alive) this.disable();
      else if (elapsed >= this.config.attackDurationMs) this.startedAt = undefined;
      // No catch-up bursts: a long step can commit only its existing attack.
      return { ...idle, active: this.startedAt !== undefined, hit };
    }
    if (valid && now + 1e-8 >= this.readyAt) {
      this.startedAt = now;
      this.readyAt = now + this.config.attackCooldownMs;
      this.committed = false;
      return { ...idle, active: true, started: true };
    }
    return idle;
  }
}
