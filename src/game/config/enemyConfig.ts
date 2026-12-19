/** Game-world coordinates, speeds in pixels/second, timers in milliseconds. */
export interface Point { readonly x: number; readonly y: number }
export interface EnemyConfig {
  readonly patrol: readonly Point[];
  readonly patrolSpeed: number;
  readonly investigateSpeed: number;
  readonly chaseSpeed: number;
  readonly searchSpeed: number;
  readonly patrolPauseMs: number;
  readonly investigateWaitMs: number;
  readonly searchWaitMs: number;
  readonly lostSightMs: number;
  readonly maxTravelMs: number;
  readonly arrivalRadius: number;
  readonly chaseStopRadius: number;
  readonly attackRange: number;
  readonly attackDamage: number;
  readonly attackCooldownMs: number;
  readonly attackDurationMs: number;
  readonly attackWindupMs: number;
  readonly sightRadius: number;
  readonly nightSightRadius: number;
  readonly fieldOfViewDegrees: number;
  readonly scanRadiansPerSecond: number;
  readonly bodySize: number;
  readonly clearance: number;
  readonly debug: boolean;
}

export const WANDERER_CONFIG: EnemyConfig = {
  patrol: [{ x: 940, y: 350 }, { x: 940, y: 264 }, { x: 1056, y: 264 }, { x: 1056, y: 350 }],
  patrolSpeed: 42,
  investigateSpeed: 70,
  chaseSpeed: 124,
  searchSpeed: 58,
  patrolPauseMs: 850,
  investigateWaitMs: 1500,
  searchWaitMs: 2200,
  lostSightMs: 850,
  maxTravelMs: 7500,
  arrivalRadius: 5,
  chaseStopRadius: 27,
  attackRange: 32,
  attackDamage: 15,
  attackCooldownMs: 1500,
  attackDurationMs: 350,
  attackWindupMs: 175,
  sightRadius: 185,
  nightSightRadius: 220,
  fieldOfViewDegrees: 110,
  scanRadiansPerSecond: 1.8,
  bodySize: 22,
  clearance: 13,
  debug: false,
};

export const NOISE_CONFIG = {
  walkRadius: 62,
  sprintRadius: 160,
  walkIntervalMs: 350,
  sprintIntervalMs: 200,
  lifetimeMs: 850,
} as const;
