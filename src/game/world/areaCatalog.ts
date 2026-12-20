import { WORLD_CONFIG } from '@/game/config/worldConfig';
import { STREET_OBSTACLES } from '@/game/config/streetLayout';
import { STREET_PICKUPS } from '@/game/config/itemConfig';
import { SHELTER_CONFIG } from '@/game/config/shelterConfig';
import { WANDERER_CONFIG } from '@/game/config/enemyConfig';
import type { AreaId } from '@/game/campaign/campaignCatalog';

/** Physical definitions only. Planned chapters have no renderer, spawn or
 * checkpoint until their layouts can be validated. Never fabricate a route. */
export const STREET_AREA = {
  id:'street', world:WORLD_CONFIG, obstacles:STREET_OBSTACLES, pickups:STREET_PICKUPS,
  checkpoint:{id:'garage',position:SHELTER_CONFIG.interior,entrance:SHELTER_CONFIG.entrance},
  enemies:{wanderer:WANDERER_CONFIG},
} as const;
export type AreaDefinition = typeof STREET_AREA;
export function resolveArea(id: AreaId): AreaDefinition | undefined {
  return id === STREET_AREA.id ? STREET_AREA : undefined;
}
