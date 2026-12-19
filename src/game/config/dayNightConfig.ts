/** Simulation milliseconds; the four durations sum to one full game day. */
export const TIME_PHASES = ['DAY', 'EVENING', 'NIGHT', 'DAWN'] as const;
export type TimePhase = typeof TIME_PHASES[number];

export interface DayNightConfig {
  readonly durationMs: Readonly<Record<TimePhase, number>>;
  /** Local fictional clock minute at each phase boundary. DAY is the initial time. */
  readonly startMinute: Readonly<Record<TimePhase, number>>;
}

export const DAY_NIGHT_CONFIG: DayNightConfig = {
  // User-approved 12-minute blockout cycle: 60% of the original 20-minute
  // target, preserving all four phase proportions and survival balance.
  durationMs: { DAY: 432_000, EVENING: 72_000, NIGHT: 180_000, DAWN: 36_000 },
  startMinute: { DAY: 480, EVENING: 1080, NIGHT: 1200, DAWN: 360 },
};

/** Soft, original procedural ambient lighting in world coordinates. */
export const AMBIENT_LIGHT_CONFIG = {
  innerRadius: 48,
  outerRadius: 220,
  nearOpacity: 0.22,
  farOpacity: 0.76,
  color: '8, 13, 23',
  textureSize: 512,
  worldSize: 2048,
} as const;
