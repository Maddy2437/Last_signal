import { AREAS, FACTS, ROUTES, areaIndex, factsFor, isAreaId, isFactId, isEndingId,
  type AreaId, type FactId, type GateId, type EndingId, type MissionEvent } from './campaignCatalog';
import { RADIO_CONFIG } from '@/game/config/radioConfig';

export type CampaignSnapshot = {
  readonly area: AreaId;
  readonly visited: readonly AreaId[];
  readonly facts: readonly FactId[];
} & ({ readonly status: 'active'; readonly ending: null } | { readonly status: 'completed'; readonly ending: EndingId });

export const freshCampaign = (): CampaignSnapshot =>
  ({ area: 'street', visited: ['street'], facts: [], status: 'active', ending: null });

const record = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === 'object' && !Array.isArray(value));
const includesAll = (facts: readonly FactId[], area: AreaId) => factsFor(area).every(fact => facts.includes(fact.id));

/** Reconstruct bounded plain data and reject inaccessible, contradictory progress. */
export function validateCampaign(raw: unknown): CampaignSnapshot | null {
  if (!record(raw) || !isAreaId(raw.area) || !Array.isArray(raw.visited) ||
      !Array.isArray(raw.facts) || raw.visited.length < 1 || raw.visited.length > AREAS.length ||
      raw.facts.length > FACTS.length || !Array.from(raw.visited).every(isAreaId) || !Array.from(raw.facts).every(isFactId)) return null;
  const visited: AreaId[] = raw.visited;
  const facts: FactId[] = raw.facts;
  if (new Set(facts).size !== facts.length || !visited.includes(raw.area) ||
      visited.some((area, i) => area !== AREAS[i].id) ||
      visited.slice(0, -1).some(area => !includesAll(facts, area))) return null;
  for (const fact of FACTS) {
    if (facts.includes(fact.id) && (!visited.includes(fact.area) ||
        !fact.requires.every(required => isFactId(required) && facts.includes(required)))) return null;
  }
  const base = { area: raw.area, visited: [...visited], facts: FACTS.filter(f => facts.includes(f.id)).map(f => f.id) };
  if (raw.status === 'active' && raw.ending === null) return { ...base, status: 'active', ending: null };
  if (raw.status === 'completed' && isEndingId(raw.ending) && raw.area === 'ridge-station' &&
      visited.length === AREAS.length && includesAll(facts, 'ridge-station')) return { ...base, status: 'completed', ending: raw.ending };
  return null;
}
export type MissionResult = 'accepted' | 'duplicate' | 'blocked' | 'wrong-area' | 'completed';

/** Scene-independent progress. The world emits only confirmed interactions.
 * No effects, map teleportation, or resource mutations occur in this class.
 */
export class MissionSystem {
  private state: CampaignSnapshot;
  constructor(initial: CampaignSnapshot = freshCampaign()) {
    const parsed = validateCampaign(initial);
    if (!parsed) throw new Error('Invalid campaign snapshot.');
    this.state = parsed;
  }

  snapshot(): CampaignSnapshot {
    return { ...this.state, visited: [...this.state.visited], facts: [...this.state.facts] };
  }
  has(id: FactId): boolean { return this.state.facts.includes(id); }
  observe(event: MissionEvent): MissionResult {
    if (this.state.status === 'completed') return 'completed';
    const fact = FACTS.find(f => f.source.kind === event.kind && f.source.id === event.id);
    if (!fact) return 'blocked';
    if (this.has(fact.id)) return 'duplicate';
    if (fact.area !== this.state.area) return 'wrong-area';
    if (!fact.requires.every(id => isFactId(id) && this.has(id))) return 'blocked';
    this.state = { ...this.state, facts: FACTS.filter(entry => this.has(entry.id) || entry.id === fact.id).map(entry => entry.id) };
    return 'accepted';
  }
  canTravel(gate: GateId, destination: AreaId): boolean {
    if (this.state.status !== 'active') return false;
    const route = ROUTES.find(item => item.id === gate);
    if (!route) return false;
    const forward = route.from === this.state.area && route.to === destination;
    const backward = route.to === this.state.area && route.from === destination;
    return (forward || backward) && includesAll(this.state.facts, route.from);
  }
  /** Caller must first complete the physical gate interaction and validate the destination runtime. */
  travel(gate: GateId, destination: AreaId): MissionResult {
    if (this.state.status === 'completed') return 'completed';
    if (!this.canTravel(gate, destination)) return 'blocked';
    const visited = this.state.visited.includes(destination) ? this.state.visited : [...this.state.visited, destination];
    this.state = { ...this.state, area: destination, visited };
    return 'accepted';
  }
  chooseEnding(ending: EndingId): MissionResult {
    if (this.state.status === 'completed') return 'completed';
    if (!isEndingId(ending) || this.state.area !== 'ridge-station' || !includesAll(this.state.facts,'ridge-station')) return 'blocked';
    this.state = { ...this.state, status: 'completed', ending };
    return 'accepted';
  }
  objective() {
    const chapter = this.state.visited[this.state.visited.length-1];
    const area = AREAS[areaIndex(chapter)];
    const next = factsFor(chapter).find(fact => !this.has(fact.id));
    return { chapter: areaIndex(chapter)+1, area: this.state.area, title: area.title,
      next: this.state.status === 'completed' ? null : next?.id ?? null,
      instruction: this.state.status === 'completed' ? null : next?.objective ??
        (chapter === 'ridge-station' ? 'Choose what happens to ECHO' : 'Reach the next gate'),
      gate: this.state.status === 'active' && !next ? ROUTES.find(route => route.from === chapter)?.id ?? null : null };
  }
  /** Readable evidence, not a second mutable ledger. Only the shipped transmission has full text today. */
  journal() {
    return FACTS.filter(fact => this.has(fact.id) && fact.evidence).map(fact => ({
      id: fact.id, title: fact.evidence!, area: fact.area,
      transcript: fact.id === 'emergency-signal' ? RADIO_CONFIG.transmissions[0].chunks.map(chunk => chunk.text).join('\n\n') : null,
    }));
  }
}
