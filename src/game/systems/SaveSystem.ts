import { SAVE_CONFIG } from '@/game/config/saveConfig';
import { decodeStoredSave, readCampaignSave, validateStoredSave, type StoredSave, type CampaignSave } from '@/game/save/CampaignSave';
import { failure, type SaveResult } from '@/game/save/saveValidation';

type SaveStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const unavailable = () => failure('storage', 'Save storage unavailable. Previous checkpoint retained if possible.');

/** One authoritative local slot. Read migration never writes storage. */
export class SaveSystem {
  constructor(private readonly storage: () => SaveStorage = () => window.localStorage) {}

  load(): SaveResult<StoredSave> {
    try {
      const raw = this.storage().getItem(SAVE_CONFIG.key);
      return raw === null ? failure('missing', 'No saved game.') : decodeStoredSave(raw);
    } catch { return unavailable(); }
  }

  loadCampaign(): SaveResult<CampaignSave> {
    const stored = this.load();
    return stored.ok ? readCampaignSave(stored.value) : stored;
  }

  hasSave(): boolean { return this.loadCampaign().ok; }

  /** Explicit save only. V1 codec remains available for compatibility tests;
   * the application always captures and writes the validated V2 envelope.
   */
  save(snapshot: unknown): SaveResult<StoredSave> {
    const validated = validateStoredSave(snapshot);
    if (!validated.ok) return validated;
    let storage: SaveStorage | undefined;
    try {
      storage = this.storage();
      const raw = JSON.stringify(validated.value);
      storage.setItem(SAVE_CONFIG.stagingKey, raw);
      const staged = storage.getItem(SAVE_CONFIG.stagingKey);
      if (staged !== raw || !decodeStoredSave(staged).ok) return unavailable();
      // Back up the exact original bytes only on explicit V2 replacement of
      // a valid V1 checkpoint. Failure to create/verify backup aborts commit.
      const previous = storage.getItem(SAVE_CONFIG.key);
      if (validated.value.version === SAVE_CONFIG.version && previous !== null) {
        const old = decodeStoredSave(previous);
        if (old.ok && old.value.version === SAVE_CONFIG.legacyVersion) {
          storage.setItem(SAVE_CONFIG.legacyBackupKey, previous);
          if (storage.getItem(SAVE_CONFIG.legacyBackupKey) !== previous) return unavailable();
        }
      }
      // Web Storage setItem is atomic on failure. Never delete the primary
      // before this single authoritative commit; orphan staging is ignored.
      storage.setItem(SAVE_CONFIG.key, raw);
      return validated;
    } catch { return unavailable(); }
    finally {
      try { storage?.removeItem(SAVE_CONFIG.stagingKey); } catch { /* primary remains authoritative */ }
    }
  }

  delete(): SaveResult<null> {
    try {
      const storage = this.storage();
      storage.removeItem(SAVE_CONFIG.stagingKey);
      storage.removeItem(SAVE_CONFIG.legacyBackupKey);
      storage.removeItem(SAVE_CONFIG.key);
      return { ok: true, value: null };
    } catch { return unavailable(); }
  }
}
