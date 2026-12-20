/** Independent presentation preference: never part of a gameplay checkpoint. */
export const INTRO_SEEN_KEY = 'last-signal.intro-seen.v1';

export function hasSeenIntro(): boolean {
  try { return localStorage.getItem(INTRO_SEEN_KEY) === '1'; }
  catch { return false; }
}

export function markIntroSeen(): void {
  try { localStorage.setItem(INTRO_SEEN_KEY, '1'); }
  catch { /* Private/blocked storage must not prevent play. */ }
}
