import { STREET_PICKUPS } from '@/game/config/itemConfig';
import { SAVE_CONFIG } from '@/game/config/saveConfig';
import { MissionSystem, validateCampaign, type CampaignSnapshot } from '@/game/campaign/MissionSystem';
import type { FactId } from '@/game/campaign/campaignCatalog';
import type { GameSave } from './SaveState';
import { validateSave, failure, type SaveResult } from './saveValidation';

/** Phase 1 stores the only authored playable area. Planned areas are not valid
 * save locations until their physical layouts, anchors and validators exist.
 * Global resources are stored once; the area owns pickups and enemy patrols.
 */
export interface CampaignSave extends Omit<GameSave, 'version' | 'world' | 'enemy' | 'shelter'> {
  readonly version: 2;
  readonly checkpoint: { readonly area: 'street'; readonly id: 'garage' };
  readonly campaign: CampaignSnapshot;
  readonly areas: {
    readonly street: {
      readonly collectedPickupIds: readonly string[];
      readonly enemies: { readonly wanderer: GameSave['enemy'] };
    };
  };
}

export type StoredSave = GameSave | CampaignSave;
const record = (v: unknown): v is Record<string, unknown> => Boolean(v && typeof v === 'object' && !Array.isArray(v));
const corrupt = () => failure('corrupt', 'Corrupted campaign save. Delete it or start a new game.');
const onlyKey = (value: Record<string, unknown>, key: string) => Object.keys(value).length === 1 && Object.hasOwn(value,key);

/** Only facts evidenced by the original checkpoint, never new objectives. */
export function legacyCampaign(save: GameSave): CampaignSnapshot {
  const missions = new MissionSystem();
  for (const placement of STREET_PICKUPS) {
    if (save.world.collectedPickupIds.includes(placement.id) &&
        (placement.itemId === 'canned-food' || placement.itemId === 'water-bottle')) {
      missions.observe({kind:'pickup', id:placement.itemId});
    }
  }
  if (save.radio.discoveredTransmissionIds.includes('silence-emergency-001')) {
    missions.observe({kind:'radio', id:'silence-emergency-001'});
  }
  return missions.snapshot();
}

/** Build a detached envelope from whitelisted original data. */
function envelope(save: GameSave, campaign: CampaignSnapshot): CampaignSave {
  const { version, world, enemy, shelter, ...global } = save;
  void version; void shelter;
  return { ...global, version: SAVE_CONFIG.version, checkpoint: { area:'street', id:'garage' },
    campaign, areas:{street:{ collectedPickupIds:[...world.collectedPickupIds], enemies:{wanderer:enemy} }} };
}

/** Street-specific projection used only by the existing street runtime.
 * Future areas will implement their own physical restoration contract.
 */
export function streetPayload(save: CampaignSave): GameSave {
  const { version, checkpoint, campaign, areas, ...global } = save;
  void version; void checkpoint; void campaign;
  return { ...global, version:SAVE_CONFIG.legacyVersion, world:{collectedPickupIds:[...areas.street.collectedPickupIds]},
    enemy:areas.street.enemies.wanderer, shelter:{inside:true} };
}

export function validateCampaignSave(raw: unknown): SaveResult<CampaignSave> {
  if (!record(raw) || raw.version !== SAVE_CONFIG.version || !record(raw.checkpoint) ||
      raw.checkpoint.area !== 'street' || raw.checkpoint.id !== 'garage' ||
      !record(raw.areas) || !onlyKey(raw.areas,'street') || !record(raw.areas.street) ||
      !record(raw.areas.street.enemies) || !onlyKey(raw.areas.street.enemies,'wanderer')) return corrupt();
  // Reuse the exact v1 bounds, static geometry, inventory conservation and
  // clock validation against the original street for this shipped area.
  const legacy = validateSave({
    version:SAVE_CONFIG.legacyVersion, savedAt:raw.savedAt, playTimeSeconds:raw.playTimeSeconds,
    player:raw.player, survival:raw.survival, inventory:raw.inventory,
    world:{collectedPickupIds:raw.areas.street.collectedPickupIds},
    enemy:raw.areas.street.enemies.wanderer, flashlight:raw.flashlight, dayNight:raw.dayNight,
    shelter:{inside:true}, radio:raw.radio,
  });
  if (!legacy.ok) return corrupt();
  const campaign = validateCampaign(raw.campaign);
  if (!campaign || campaign.status !== 'active' || campaign.area !== 'street' || campaign.visited.length !== 1) return corrupt();
  const expected = legacyCampaign(legacy.value).facts;
  const supported: readonly FactId[] = ['garage-exited','food-collected','water-collected','emergency-signal'];
  if (!campaign.facts.every(id => supported.includes(id)) ||
      expected.some(id => !campaign.facts.includes(id)) ||
      campaign.facts.some(id => id !== 'garage-exited' && !expected.includes(id))) return corrupt();
  return { ok:true, value:envelope(legacy.value,campaign) };
}

/** Validate legacy bytes independently; no persistence occurs here. */
export function migrateV1(raw: unknown): SaveResult<CampaignSave> {
  const legacy = validateSave(raw);
  if (!legacy.ok) return legacy;
  return validateCampaignSave(envelope(legacy.value,legacyCampaign(legacy.value)));
}

export function captureCampaignSave(street: GameSave, campaign: CampaignSnapshot): SaveResult<CampaignSave> {
  const valid = validateSave(street);
  return valid.ok ? validateCampaignSave(envelope(valid.value,campaign)) : valid;
}

export function validateStoredSave(raw: unknown): SaveResult<StoredSave> {
  return record(raw) && raw.version === SAVE_CONFIG.version ? validateCampaignSave(raw) : validateSave(raw);
}

export function decodeStoredSave(data: string): SaveResult<StoredSave> {
  if (data.length > SAVE_CONFIG.maxChars) return corrupt();
  try { return validateStoredSave(JSON.parse(data)); } catch { return corrupt(); }
}

export function readCampaignSave(raw: unknown): SaveResult<CampaignSave> {
  return record(raw) && raw.version === SAVE_CONFIG.version ? validateCampaignSave(raw) : migrateV1(raw);
}
