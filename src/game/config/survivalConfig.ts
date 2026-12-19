/** Fictional, provisional gameplay values, not real-world physiological units. */
export const SURVIVAL_STATS = ['health', 'hunger', 'thirst'] as const;
export type SurvivalStat = (typeof SURVIVAL_STATS)[number];
export type SurvivalState = Readonly<Record<SurvivalStat, number>>;

export interface SurvivalConfig {
  readonly maximum: SurvivalState;
  readonly initial: SurvivalState;
  readonly hungerPerSecond: number;
  readonly thirstPerSecond: number;
  readonly starvationDamagePerSecond: number;
  readonly dehydrationDamagePerSecond: number;
  readonly criticalFraction: number;
}

export const SURVIVAL_CONFIG: SurvivalConfig = {
  maximum: { health: 100, hunger: 100, thirst: 100 },
  initial: { health: 100, hunger: 100, thirst: 100 },
  hungerPerSecond: 0.15,
  thirstPerSecond: 0.25,
  starvationDamagePerSecond: 2,
  dehydrationDamagePerSecond: 3,
  criticalFraction: 0.2,
};
