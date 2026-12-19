export const FLASHLIGHT_CONFIG = {
  maxCharge: 100,
  initialCharge: 100,
  drainPerSecond: 0.35,
  rechargeAmount: 35,
  lowThreshold: 20,
  range: 190,
  coneDegrees: 65,
} as const;

export interface FlashlightConfig {
  readonly maxCharge: number;
  readonly initialCharge: number;
  readonly drainPerSecond: number;
  readonly rechargeAmount: number;
  readonly lowThreshold: number;
}
