/** One access-controlled shelter pocket within the existing garage footprint. */
export const SHELTER_CONFIG = {
  id: 'garage-safehouse',
  buildingId: 'garage',
  entrance: { x: 1110, y: 246 },
  interior: { x: 1110, y: 185 },
  room: { x: 1078, y: 150, width: 64, height: 72 },
  restDurationMs: 5000,
  restHealth: 15,
} as const;

export interface RestConfig {
  readonly restDurationMs: number;
  readonly restHealth: number;
}
