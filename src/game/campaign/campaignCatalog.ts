/** Stable story IDs. Only the original street has a playable layout in Phase 1. */
export const AREAS = [
  { id: 'street', title: 'THE AWAKENING', location: 'Abandoned Street', playable: true },
  { id: 'dead-city', title: 'THE DEAD CITY', location: 'Dead City', playable: false },
  { id: 'journey', title: 'THE JOURNEY', location: 'Highway and Forest', playable: false },
  { id: 'evacuation-zone', title: 'THE EVACUATION ZONE', location: 'Northern Evacuation Zone', playable: false },
  { id: 'ridge-station', title: 'THE TRUTH', location: 'Ridge Communications Station', playable: false },
] as const;
export type AreaId = typeof AREAS[number]['id'];
export const ENDINGS = ['the-broadcast', 'the-silence'] as const;
export type EndingId = typeof ENDINGS[number];

type Source = { readonly kind: 'exit' | 'pickup' | 'inspect' | 'radio' | 'token' | 'activate' | 'document' | 'encounter'; readonly id: string };
type Definition = { readonly id: string; readonly area: AreaId; readonly source: Source; readonly objective: string; readonly requires: readonly string[]; readonly evidence?: string };
const step = <I extends string, A extends AreaId, const S extends Source, const R extends readonly string[]>(
  id: I, area: A, source: S, objective: string, requires: R, evidence?: string,
) => ({ id, area, source, objective, requires, evidence } as const);

/** Observations can be earned early where legitimate. Objectives remain ordered.
 * Activation/locked evidence has explicit prerequisites; gates require all chapter facts.
 */
export const FACTS = [
  step('garage-exited', 'street', {kind:'exit', id:'garage'}, 'Leave the garage', []),
  step('food-collected', 'street', {kind:'pickup', id:'canned-food'}, 'Find food', []),
  step('water-collected', 'street', {kind:'pickup', id:'water-bottle'}, 'Find water', []),
  step('station-log', 'street', {kind:'document', id:'damaged-station-log'}, 'Inspect the damaged communications station', [], 'Damaged station log'),
  step('emergency-signal', 'street', {kind:'radio', id:'silence-emergency-001'}, 'Lock the emergency broadcast at the garage radio', [], 'Original 96.7 MHz warning'),
  step('route-signal', 'street', {kind:'radio', id:'city-repeater-994'}, 'Receive the route to the city repeater', ['station-log','emergency-signal'], 'City repeater transmission'),
  step('terminal-inspected', 'dead-city', {kind:'inspect', id:'dead-terminal'}, 'Inspect the dead repeater terminal', []),
  step('power-token', 'dead-city', {kind:'token', id:'city-power-cell'}, 'Recover a power cell', ['terminal-inspected']),
  step('relay-powered', 'dead-city', {kind:'activate', id:'city-repeater'}, 'Restore power to the repeater', ['power-token']),
  step('evacuation-alert', 'dead-city', {kind:'radio', id:'evacuation-alert'}, 'Receive the recorded evacuation alert', ['relay-powered'], 'Contradictory evacuation alert'),
  step('route-manifest', 'dead-city', {kind:'document', id:'route-manifest'}, 'Recover the route manifest', ['evacuation-alert'], 'Off-network evacuation route'),
  step('roadblock-inspected', 'journey', {kind:'inspect', id:'roadblock'}, 'Inspect the roadblock', []),
  step('convoy-cache', 'journey', {kind:'inspect', id:'convoy-cache'}, 'Reach the supplies at the convoy cache', ['roadblock-inspected']),
  step('crossing-token', 'journey', {kind:'token', id:'crossing-access'}, 'Recover crossing access', ['roadblock-inspected']),
  step('crossing-open', 'journey', {kind:'activate', id:'service-crossing'}, 'Open the service crossing', ['crossing-token']),
  step('reed-ledger', 'journey', {kind:'document', id:'reed-ledger'}, 'Read Reed’s convoy ledger', ['crossing-open'], 'Elias Reed’s convoy ledger'),
  step('beacon-warning', 'journey', {kind:'inspect', id:'warning-beacon'}, 'Investigate the warning beacon', ['reed-ledger'], 'Warning beacon'),
  step('north-checkpoint', 'journey', {kind:'encounter', id:'north-checkpoint'}, 'Reach the protected north checkpoint', ['beacon-warning']),
  step('triage-record', 'evacuation-zone', {kind:'document', id:'triage-record'}, 'Investigate the triage records', [], 'Triage records'),
  step('command-token', 'evacuation-zone', {kind:'token', id:'command-access'}, 'Recover command access', []),
  step('reed-manifest', 'evacuation-zone', {kind:'document', id:'reed-manifest'}, 'Read Reed’s manifest', ['triage-record'], 'Reed’s evacuation manifest'),
  step('command-open', 'evacuation-zone', {kind:'activate', id:'command-room'}, 'Open the command room', ['command-token']),
  step('backup-module', 'evacuation-zone', {kind:'token', id:'archive-module'}, 'Locate the archive backup module', ['command-open']),
  step('archive-powered', 'evacuation-zone', {kind:'activate', id:'archive-terminal'}, 'Restore the archive terminal', ['backup-module']),
  step('mara-research', 'evacuation-zone', {kind:'document', id:'mara-research'}, 'Read Dr. Mara Voss’s research', ['archive-powered'], 'Project ECHO research'),
  step('failure-log', 'evacuation-zone', {kind:'document', id:'failure-log'}, 'Recover the network failure log', ['mara-research','reed-manifest'], 'Origin of THE SILENCE'),
  step('mara-warning', 'evacuation-zone', {kind:'radio', id:'mara-warning'}, 'Receive Mara’s archived warning', ['failure-log'], 'Mara’s archived warning'),
  step('ridge-power', 'ridge-station', {kind:'token', id:'ridge-power-cell'}, 'Find backup power', []),
  step('master-archive', 'ridge-station', {kind:'activate', id:'master-archive'}, 'Open the master archive', ['ridge-power']),
  step('authentic-recording', 'ridge-station', {kind:'document', id:'authentic-recording'}, 'Recover the unaltered recording', ['master-archive'], 'Authentic emergency recording'),
  step('control-online', 'ridge-station', {kind:'activate', id:'control-room'}, 'Restore the control room', ['authentic-recording']),
  step('sentinel-escaped', 'ridge-station', {kind:'encounter', id:'control-room-safe'}, 'Reach the safe control room', ['control-online']),
  step('final-signal', 'ridge-station', {kind:'radio', id:'final-verified-signal'}, 'Receive the verified final signal', ['sentinel-escaped'], 'Verified final broadcast'),
] as const satisfies readonly Definition[];
export type FactId = typeof FACTS[number]['id'];
export type MissionEvent = typeof FACTS[number]['source'];

export const ROUTES = [
  { id: 'street-north', from: 'street', to: 'dead-city' },
  { id: 'city-north', from: 'dead-city', to: 'journey' },
  { id: 'journey-north', from: 'journey', to: 'evacuation-zone' },
  { id: 'ridge-gate', from: 'evacuation-zone', to: 'ridge-station' },
] as const satisfies readonly {id:string;from:AreaId;to:AreaId}[];
export type GateId = typeof ROUTES[number]['id'];

export const factsFor = (area: AreaId) => FACTS.filter(fact => fact.area === area);
export const areaIndex = (area: AreaId) => AREAS.findIndex(item => item.id === area);
export const isAreaId = (value: unknown): value is AreaId => AREAS.some(area => area.id === value);
export const isFactId = (value: unknown): value is FactId => FACTS.some(fact => fact.id === value);
export const isEndingId = (value: unknown): value is EndingId => ENDINGS.some(ending => ending === value);

/** Validate authored references, uniqueness and prerequisite ordering at startup/tests. */
export function assertCampaignCatalog(): void {
  const seen = new Set<string>();
  const sources = new Set<string>();
  for (const fact of FACTS) {
    const source = fact.source.kind + ':' + fact.source.id;
    if (seen.has(fact.id) || sources.has(source) || !isAreaId(fact.area) ||
        !fact.requires.every(id => seen.has(id))) throw new Error('Invalid campaign fact: ' + fact.id);
    seen.add(fact.id); sources.add(source);
  }
  if (new Set(AREAS.map(area => area.id)).size !== AREAS.length || ROUTES.length !== AREAS.length - 1 || new Set(ROUTES.map(route => route.id)).size !== ROUTES.length ||
      ROUTES.some((route,i) => route.from !== AREAS[i].id || route.to !== AREAS[i+1].id) ||
      AREAS.some(area => !factsFor(area.id).length)) throw new Error('Invalid campaign route chain.');
}
assertCampaignCatalog();
