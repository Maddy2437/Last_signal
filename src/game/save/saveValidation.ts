import { SAVE_CONFIG } from '@/game/config/saveConfig';
import { WORLD_CONFIG } from '@/game/config/worldConfig';
import { SHELTER_CONFIG } from '@/game/config/shelterConfig';
import { SURVIVAL_CONFIG } from '@/game/config/survivalConfig';
import { INVENTORY_CAPACITY, ITEM_IDS, ITEM_DEFINITIONS, STREET_PICKUPS, type InventoryItemId } from '@/game/config/itemConfig';
import { WANDERER_CONFIG } from '@/game/config/enemyConfig';
import { STREET_OBSTACLES } from '@/game/config/streetLayout';
import { FLASHLIGHT_CONFIG } from '@/game/config/flashlightConfig';
import { DAY_NIGHT_CONFIG } from '@/game/config/dayNightConfig';
import { RADIO_CONFIG } from '@/game/config/radioConfig';
import { ObstacleGeometry } from '@/game/world/ObstacleGeometry';
import type { EnemyState } from '@/game/systems/EnemyAISystem';
import type { InventoryStack } from '@/game/systems/InventorySystem';
import type { GameSave } from './SaveState';

export type SaveFailure = { readonly ok: false; readonly code: 'missing' | 'corrupt' | 'version' | 'storage'; readonly message: string };
export type SaveResult<T> = { readonly ok: true; readonly value: T } | SaveFailure;
export const failure = (code: SaveFailure['code'], message: string): SaveFailure => ({ ok: false, code, message });
const corrupt = () => failure('corrupt', 'Corrupted save. Delete it or start a new game.');
const record = (v: unknown): v is Record<string, unknown> => Boolean(v && typeof v === 'object' && !Array.isArray(v));
const range = (v: unknown, low: number, high: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= low && v <= high;
const integer = (v: unknown, low: number, high: number): v is number => range(v, low, high) && Number.isSafeInteger(v);
const point = (v: unknown, margin: number): v is { x: number; y: number } => record(v) &&
  range(v.x, margin, WORLD_CONFIG.width-margin) && range(v.y, margin, WORLD_CONFIG.height-margin);
const uniqueIds = (v: unknown, allowed: readonly string[]): v is string[] => Array.isArray(v) &&
  v.length <= allowed.length && v.every(id => typeof id === 'string' && allowed.includes(id)) && new Set(v).size === v.length;
const states: readonly EnemyState[] = ['IDLE', 'PATROL', 'INVESTIGATE', 'CHASE', 'SEARCH'];
const isEnemyState = (v: unknown): v is EnemyState => typeof v === 'string' && states.some(state => state === v);
const isItemId = (v: unknown): v is InventoryItemId => ITEM_IDS.some(id => id === v);
const cycle = Object.values(DAY_NIGHT_CONFIG.durationMs).reduce((sum, ms) => sum+ms, 0);

/** Validate every field before a scene is started; return only whitelisted data. */
export function validateSave(raw: unknown): SaveResult<GameSave> {
  if (!record(raw)) return corrupt();
  if (!integer(raw.version, 1, Number.MAX_SAFE_INTEGER)) return corrupt();
  if (raw.version !== SAVE_CONFIG.legacyVersion) return failure('version', 'Incompatible save version. Start a new game or delete it.');
  const { savedAt, playTimeSeconds, player, survival, inventory, world, enemy, flashlight, dayNight, shelter, radio } = raw;
  if (!integer(savedAt, 1, 8_640_000_000_000_000) || !range(playTimeSeconds, 0, Number.MAX_SAFE_INTEGER/1000) ||
    !record(player) || !point(player.position, WORLD_CONFIG.player.bodySize/2) ||
    player.position.x !== SHELTER_CONFIG.interior.x || player.position.y !== SHELTER_CONFIG.interior.y ||
    !range(player.facing, -Math.PI, Math.PI) || !record(shelter) || shelter.inside !== true ||
    !record(survival) || !range(survival.health, Number.MIN_VALUE, SURVIVAL_CONFIG.maximum.health) ||
    !range(survival.hunger, 0, SURVIVAL_CONFIG.maximum.hunger) || !range(survival.thirst, 0, SURVIVAL_CONFIG.maximum.thirst) ||
    !record(world) || !uniqueIds(world.collectedPickupIds, STREET_PICKUPS.map(p => p.id)) ||
    !record(inventory) || inventory.capacity !== INVENTORY_CAPACITY || !Array.isArray(inventory.stacks) ||
    inventory.stacks.length > INVENTORY_CAPACITY ||
    !record(enemy) || !point(enemy.position, WANDERER_CONFIG.bodySize/2-0.01) ||
    !range(enemy.facing, -Math.PI, Math.PI) || !isEnemyState(enemy.previousState) ||
    !integer(enemy.patrolIndex, 0, WANDERER_CONFIG.patrol.length-1) ||
    !record(flashlight) || !range(flashlight.charge, 0, FLASHLIGHT_CONFIG.maxCharge) ||
    typeof flashlight.on !== 'boolean' || (flashlight.on && flashlight.charge === 0) ||
    !record(dayNight) || !range(dayNight.cycleElapsedMs, 0, cycle) || dayNight.cycleElapsedMs === cycle ||
    !record(radio) || !integer(radio.frequencyTick, RADIO_CONFIG.minimumTick, RADIO_CONFIG.maximumTick) ||
    !uniqueIds(radio.discoveredTransmissionIds, RADIO_CONFIG.transmissions.map(t => t.id))) return corrupt();
  const geometry = new ObstacleGeometry(STREET_OBSTACLES, WORLD_CONFIG.width, WORLD_CONFIG.height);
  if (!geometry.clear(enemy.position, enemy.position, WANDERER_CONFIG.bodySize/2-0.01)) return corrupt();
  const difference = Math.abs(playTimeSeconds*1000 % cycle-dayNight.cycleElapsedMs);
  if (Math.min(difference, cycle-difference) > 0.1) return corrupt();
  const stacks: InventoryStack[] = [];
  for (const stack of inventory.stacks as unknown[]) {
    if (!record(stack) || !isItemId(stack.itemId) || !integer(stack.quantity, 1, ITEM_DEFINITIONS[stack.itemId].maxStack)) return corrupt();
    stacks.push({ itemId: stack.itemId, quantity: stack.quantity });
  }
  const collectedPickupIds = world.collectedPickupIds;
  for (const itemId of ITEM_IDS) {
    const count = STREET_PICKUPS.filter(p => p.itemId === itemId && collectedPickupIds.includes(p.id)).length;
    if (stacks.reduce((sum, s) => sum+(s.itemId === itemId ? s.quantity : 0), 0) > count) return corrupt();
  }
  return { ok: true, value: { version: SAVE_CONFIG.legacyVersion, savedAt, playTimeSeconds,
    player: { position: { x: player.position.x, y: player.position.y }, facing: player.facing },
    survival: { health: survival.health, hunger: survival.hunger, thirst: survival.thirst },
    inventory: { capacity: INVENTORY_CAPACITY, stacks },
    world: { collectedPickupIds: [...world.collectedPickupIds] },
    enemy: { position: { x: enemy.position.x, y: enemy.position.y }, facing: enemy.facing, previousState: enemy.previousState, patrolIndex: enemy.patrolIndex },
    flashlight: { charge: flashlight.charge, on: flashlight.on },
    dayNight: { cycleElapsedMs: dayNight.cycleElapsedMs }, shelter: { inside: true },
    radio: { frequencyTick: radio.frequencyTick, discoveredTransmissionIds: [...radio.discoveredTransmissionIds] } } };
}

export function decodeSave(data: string): SaveResult<GameSave> {
  if (data.length > SAVE_CONFIG.maxChars) return corrupt();
  try { return validateSave(JSON.parse(data)); } catch { return corrupt(); }
}
