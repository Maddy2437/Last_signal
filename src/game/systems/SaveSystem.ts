import { SAVE_CONFIG } from '@/game/config/saveConfig';
import type { GameSave } from '@/game/save/SaveState';
import { decodeSave, failure, validateSave, type SaveResult } from '@/game/save/saveValidation';

type SaveStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const unavailable = () => failure('storage', 'Save storage unavailable. Previous checkpoint retained if possible.');

/** A single local checkpoint. Storage exceptions are data, not scene crashes. */
export class SaveSystem {
  constructor(private readonly storage: () => SaveStorage = () => window.localStorage) {}

  load(): SaveResult<GameSave> {
    try {
      const raw = this.storage().getItem(SAVE_CONFIG.key);
      return raw === null ? failure('missing', 'No saved game.') : decodeSave(raw);
    } catch { return unavailable(); }
  }

  hasSave(): boolean { return this.load().ok; }

  save(snapshot: unknown): SaveResult<GameSave> {
    const validated = validateSave(snapshot);
    if (!validated.ok) return validated;
    let storage: SaveStorage | undefined;
    try {
      storage = this.storage();
      const raw = JSON.stringify(validated.value);
      storage.setItem(SAVE_CONFIG.stagingKey, raw);
      const staged = storage.getItem(SAVE_CONFIG.stagingKey);
      if (staged !== raw || !decodeSave(staged).ok) return unavailable();
      // Web Storage setItem is atomic on failure. Never delete the old save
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
      storage.removeItem(SAVE_CONFIG.key);
      return { ok: true, value: null };
    } catch { return unavailable(); }
  }
}
