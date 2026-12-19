import type { Point } from '@/game/config/enemyConfig';
import type { SurvivalState } from '@/game/config/survivalConfig';
import type { InventorySnapshot } from '@/game/systems/InventorySystem';
import type { EnemyState } from '@/game/systems/EnemyAISystem';

/** Versioned plain-data checkpoint; no runtime objects or transient timers. */
export interface GameSave {
  readonly version: 1;
  readonly savedAt: number;
  readonly playTimeSeconds: number;
  readonly player: { readonly position: Point; readonly facing: number };
  readonly survival: SurvivalState;
  readonly inventory: InventorySnapshot;
  readonly world: { readonly collectedPickupIds: readonly string[] };
  readonly enemy: { readonly position: Point; readonly facing: number; readonly previousState: EnemyState; readonly patrolIndex: number };
  readonly flashlight: { readonly charge: number; readonly on: boolean };
  readonly dayNight: { readonly cycleElapsedMs: number };
  readonly shelter: { readonly inside: true };
  readonly radio: { readonly frequencyTick: number; readonly discoveredTransmissionIds: readonly string[] };
}
