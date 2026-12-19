export const AUDIO_STORAGE_KEY = 'last-signal.audio.v1';
export interface AudioPreferences { readonly volume: number; readonly muted: boolean }
export const DEFAULT_AUDIO: AudioPreferences = { volume: 0.55, muted: false };

export function readAudioPreferences(): AudioPreferences {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(AUDIO_STORAGE_KEY) ?? 'null');
    if (raw && typeof raw === 'object' && 'volume' in raw && 'muted' in raw &&
        typeof raw.volume === 'number' && Number.isFinite(raw.volume) && typeof raw.muted === 'boolean')
      return { volume: Math.max(0, Math.min(1, raw.volume)), muted: raw.muted };
  } catch { /* Optional audio settings must not prevent play. */ }
  return { ...DEFAULT_AUDIO };
}
export function writeAudioPreferences(value: AudioPreferences): boolean {
  try { localStorage.setItem(AUDIO_STORAGE_KEY, JSON.stringify(value)); return true; }
  catch { return false; }
}
