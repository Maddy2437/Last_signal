import { RADIO_CONFIG } from '@/game/config/radioConfig';
import { PROJECT } from '@/constants/project';

export type ShotId = 'before' | 'silence' | 'aftermath' | 'survivor' | 'radio' | 'objective';
type Fragment = { readonly at: number; readonly heading?: string; readonly text: string };
export type Shot = {
  readonly id: ShotId;
  readonly duration: number;
  readonly art: 'city' | 'street' | 'garage' | 'receiver';
  readonly heading: string;
  readonly fragments: readonly Fragment[];
};

// The receiver's established narrative is the sole source of these lines.
const broadcast = RADIO_CONFIG.transmissions[0].chunks;
const [call, warning] = broadcast[4].text.split('... ');
export const STORYBOARD: readonly Shot[] = [
  { id: 'before', duration: 5000, art: 'city', heading: '2047', fragments: [
    { at: 0, text: 'Humanity had never been more connected.' },
    { at: 2400, text: 'Every city. Every person. Every voice.' },
  ] },
  { id: 'silence', duration: 5000, art: 'city', heading: 'THEN, EVERYTHING STOPPED.', fragments: [
    { at: 0, text: 'Without warning, communication networks collapsed.' },
    { at: 1800, text: 'Emergency broadcasts disappeared.' },
    { at: 3400, text: 'No one knew what had happened.' },
  ] },
  { id: 'aftermath', duration: 6000, art: 'street', heading: 'THE WORLD WENT QUIET.', fragments: [
    { at: 0, text: 'People disappeared. Cities were abandoned.' },
    { at: 2700, text: 'And something began wandering through the empty streets.' },
  ] },
  { id: 'survivor', duration: 6000, art: 'garage', heading: 'YOU ARE STILL HERE.', fragments: [
    { at: 0, text: 'You found shelter in an abandoned city.' },
    { at: 2100, text: 'Food is running out. Water is scarce.' },
    { at: 4050, text: 'Every night brings something closer.' },
  ] },
  { id: 'radio', duration: 7000, art: 'receiver', heading: 'UNKNOWN TRANSMISSION', fragments: [
    { at: 0, text: call + '...' },
    { at: 2200, text: warning },
    { at: 4650, text: broadcast[5].text },
  ] },
  { id: 'objective', duration: 6500, art: 'city', heading: PROJECT.title, fragments: [
    { at: 0, text: PROJECT.tagline },
    { at: 2000, heading: 'YOUR OBJECTIVE', text: 'Survive the silence.\nFollow the signal.\nInvestigate the Northern Evacuation Zone.' },
    { at: 5400, heading: 'THE SIGNAL IS STILL ACTIVE.', text: '' },
  ] },
];
export const INTRO_DURATION = STORYBOARD.reduce((total, shot) => total + shot.duration, 0);
export const INTRO_ART = ['city', 'street', 'garage', 'receiver'] as const;
export const introTexture = (art: Shot['art']) => 'cinematic-' + art;
