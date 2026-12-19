import { SURVIVAL_CONFIG, SURVIVAL_STATS, type SurvivalConfig, type SurvivalState, type SurvivalStat } from '@/game/config/survivalConfig';

/** Snap only negligible subtraction residue to zero, not an untouched stat. */
function remainingAfterLoss(value: number, loss: number, maximum: number): number {
  if (loss === 0) return value;
  // At the default maximum this is at most 1e-8 points. Also limit the
  // tolerance to a tiny fraction of the loss so very slow rates cannot
  // prematurely empty a genuinely positive stat.
  const tolerance = Math.min(maximum * 1e-10, loss * 1e-5);
  const remaining = value - loss;
  return remaining <= tolerance ? 0 : remaining;
}

/** Read-only contract for UI and other consumers; no engine objects. */
export interface SurvivalReadout {
  readonly alive: boolean;
  value(stat: SurvivalStat): number;
  maximum(stat: SurvivalStat): number;
  isCritical(stat: 'hunger' | 'thirst'): boolean;
}

/** Elapsed simulation time in milliseconds. Stats are fictional game points. */
export class SurvivalSystem implements SurvivalReadout {
  private readonly state: Record<SurvivalStat, number>;
  private readonly config: SurvivalConfig;

  constructor(config: SurvivalConfig = SURVIVAL_CONFIG) {
    for (const stat of SURVIVAL_STATS) {
      const maximum = config.maximum[stat];
      const initial = config.initial[stat];
      if (!Number.isFinite(maximum) || maximum <= 0 || !Number.isFinite(initial) || initial < 0 || initial > maximum) {
        throw new Error('Invalid survival bounds for ' + stat);
      }
    }
    for (const rate of [config.hungerPerSecond, config.thirstPerSecond,
      config.starvationDamagePerSecond, config.dehydrationDamagePerSecond]) {
      if (!Number.isFinite(rate) || rate < 0) throw new Error('Survival rates must be finite and non-negative.');
    }
    if (!Number.isFinite(config.criticalFraction) || config.criticalFraction < 0 || config.criticalFraction > 1) {
      throw new Error('Critical fraction must be within [0, 1].');
    }
    this.config = { ...config, maximum: { ...config.maximum }, initial: { ...config.initial } };
    this.state = { ...config.initial };
  }

  get alive(): boolean {
    return this.state.health > 0;
  }

  value(stat: SurvivalStat): number {
    return this.state[stat];
  }

  maximum(stat: SurvivalStat): number {
    return this.config.maximum[stat];
  }

  isCritical(stat: 'hunger' | 'thirst'): boolean {
    return this.state[stat] <= this.maximum(stat) * this.config.criticalFraction;
  }

  snapshot(): SurvivalState {
    return { ...this.state };
  }

  /** Portion of the configured restoration that fits; zero if dead or full. */
  restorableAmount(stat: SurvivalStat, amount: number): number {
    if (!this.alive || !Number.isFinite(amount) || amount <= 0) return 0;
    return Math.min(amount, this.maximum(stat) - this.state[stat]);
  }

  restore(stat: SurvivalStat, amount: number): number {
    const restored = this.restorableAmount(stat, amount);
    this.state[stat] = Math.min(this.maximum(stat), this.state[stat] + restored);
    return restored;
  }

  /** Apply an external gameplay hit to the existing authoritative health. */
  damage(amount: number): number {
    if (!this.alive || !Number.isFinite(amount) || amount <= 0) return 0;
    const before = this.state.health;
    this.state.health = remainingAfterLoss(before, amount, this.maximum('health'));
    return before - this.state.health;
  }

  /** Actual alive time consumed, so other simulation clocks stop at lethal depletion. */
  advance(deltaMs: number): number {
    if (!this.alive || !Number.isFinite(deltaMs) || deltaMs <= 0) return 0;

    const { hungerPerSecond: hRate, thirstPerSecond: tRate,
      starvationDamagePerSecond: hDamage, dehydrationDamagePerSecond: tDamage } = this.config;
    const hEmpty = this.state.hunger === 0 ? 0 : hRate > 0 ? this.state.hunger / hRate : Infinity;
    const tEmpty = this.state.thirst === 0 ? 0 : tRate > 0 ? this.state.thirst / tRate : Infinity;
    let seconds = deltaMs / 1000;
    const damage = Math.max(0, seconds - hEmpty) * hDamage + Math.max(0, seconds - tEmpty) * tDamage;
    const healthAfterDamage = remainingAfterLoss(this.state.health, damage, this.maximum('health'));
    const lethal = healthAfterDamage === 0;

    if (lethal) {
      // Solve the exact instant health reaches zero across the two depletion
      // thresholds. A long frame cannot continue depleting stats after death.
      const hungerFirst = hEmpty <= tEmpty;
      const first = hungerFirst ? hEmpty : tEmpty;
      const second = hungerFirst ? tEmpty : hEmpty;
      const firstRate = hungerFirst ? hDamage : tDamage;
      const firstDamage = firstRate === 0 ? 0 : (second - first) * firstRate;
      if (firstRate > 0 && firstDamage >= this.state.health) {
        seconds = Math.min(seconds, first + this.state.health / firstRate);
      } else {
        seconds = Math.min(seconds, second + (this.state.health - firstDamage) / (hDamage + tDamage));
      }
    }

    this.state.hunger = remainingAfterLoss(this.state.hunger, hRate * seconds, this.maximum('hunger'));
    this.state.thirst = remainingAfterLoss(this.state.thirst, tRate * seconds, this.maximum('thirst'));
    this.state.health = healthAfterDamage;
    return lethal ? seconds*1000 : deltaMs;
  }
}
