import { expect, test } from '@playwright/test';
import { AREAS, FACTS, ROUTES, ENDINGS, assertCampaignCatalog, factsFor, type AreaId } from '../../src/game/campaign/campaignCatalog';
import { MissionSystem, freshCampaign, validateCampaign } from '../../src/game/campaign/MissionSystem';
import { resolveArea, STREET_AREA } from '../../src/game/world/areaCatalog';
import { ObstacleGeometry } from '../../src/game/world/ObstacleGeometry';
import { RADIO_CONFIG } from '../../src/game/config/radioConfig';

function complete(missions: MissionSystem, area: AreaId): void {
  for (const fact of factsFor(area)) expect(missions.observe(fact.source)).toBe('accepted');
}

test('catalog is a connected five-chapter chain, with only authored street marked playable', () => {
  expect(()=>assertCampaignCatalog()).not.toThrow();
  expect(AREAS.map(a=>a.id)).toEqual(['street','dead-city','journey','evacuation-zone','ridge-station']);
  expect(AREAS.filter(a=>a.playable).map(a=>a.id)).toEqual(['street']);
  expect(FACTS.length).toBe(33);
  expect(ROUTES.length).toBe(4);
  expect(resolveArea('street')).toBe(STREET_AREA);
  for(const area of AREAS.filter(a=>!a.playable)) expect(resolveArea(area.id)).toBeUndefined();
  const geometry=new ObstacleGeometry(STREET_AREA.obstacles,STREET_AREA.world.width,STREET_AREA.world.height);
  const {spawn,player}=STREET_AREA.world;
  expect(geometry.clear(spawn,spawn,player.bodySize/2-0.01)).toBe(true);
  expect(geometry.clear(STREET_AREA.checkpoint.entrance,STREET_AREA.checkpoint.entrance,player.bodySize/2-0.01)).toBe(true);
});

test('early real evidence is retained, duplicates are idempotent, and gates cannot bypass mission facts', () => {
  const missions=new MissionSystem();
  expect(missions.objective()).toMatchObject({chapter:1,next:'garage-exited'});
  const radio={kind:'radio',id:'silence-emergency-001'} as const;
  expect(missions.observe(radio)).toBe('accepted');
  expect(missions.observe(radio)).toBe('duplicate');
  expect(missions.journal()).toEqual([{id:'emergency-signal',title:'Original 96.7 MHz warning',area:'street',
    transcript:RADIO_CONFIG.transmissions[0].chunks.map(c=>c.text).join('\n\n')}]);
  expect(missions.observe({kind:'radio',id:'city-repeater-994'})).toBe('blocked');
  expect(missions.observe({kind:'inspect',id:'dead-terminal'})).toBe('wrong-area');
  expect(missions.travel('city-north','journey')).toBe('blocked');
  expect(missions.travel('street-north','dead-city')).toBe('blocked');
  for (const fact of factsFor('street').filter(f=>f.id!=='emergency-signal')) expect(missions.observe(fact.source)).toBe('accepted');
  expect(missions.objective()).toMatchObject({next:null,gate:'street-north'});
  expect(missions.travel('street-north','dead-city')).toBe('accepted');
  expect(missions.objective()).toMatchObject({chapter:2,next:'terminal-inspected'});
  expect(missions.observe({kind:'activate',id:'city-repeater'})).toBe('blocked');
  expect(missions.travel('street-north','street')).toBe('accepted');
  expect(missions.travel('street-north','dead-city')).toBe('accepted');
  expect(missions.snapshot().visited).toEqual(['street','dead-city']);
  expect(missions.snapshot().facts).toHaveLength(6);
  expect(missions.chooseEnding('the-broadcast')).toBe('blocked');
});

for (const ending of ENDINGS) test('model-only complete campaign enforces evidence before '+ending, () => {
  let missions=new MissionSystem();
  for (const [index,area] of AREAS.entries()) {
    expect(missions.snapshot().area).toBe(area.id);
    expect(missions.chooseEnding(ending)).toBe('blocked');
    complete(missions,area.id);
    const snapshot=missions.snapshot();
    expect(validateCampaign(JSON.parse(JSON.stringify(snapshot)))).toEqual(snapshot);
    missions=new MissionSystem(snapshot);
    const route=ROUTES[index];
    if (route) expect(missions.travel(route.id,route.to)).toBe('accepted');
  }
  expect(missions.chooseEnding(ending)).toBe('accepted');
  expect(missions.snapshot()).toMatchObject({status:'completed',ending,facts:FACTS.map(f=>f.id)});
  expect(missions.chooseEnding(ending==='the-broadcast'?'the-silence':'the-broadcast')).toBe('completed');
  expect(missions.travel('ridge-gate','evacuation-zone')).toBe('completed');
  expect(missions.observe(FACTS[0].source)).toBe('completed');
  expect(missions.objective().instruction).toBeNull();
  expect(validateCampaign(missions.snapshot())).toEqual(missions.snapshot());
});

test('snapshot validation rejects forged endings, inaccessible facts, skipped areas and missing prerequisites', () => {
  const initial=freshCampaign();
  for (const candidate of [
    {...initial,area:'unknown'}, {...initial,facts:['unknown']}, {...initial,facts:['food-collected','food-collected']},
    {...initial,facts:['route-signal']}, {...initial,facts:['mara-research']}, {...initial,visited:['street','journey']},
    {...initial,area:'dead-city',visited:['street','dead-city']}, {...initial,visited:['street','street']},
    {...initial,status:'completed',ending:'the-silence'}, {...initial,ending:'the-broadcast'},
    {...initial,area:'ridge-station',visited:AREAS.map(a=>a.id),facts:FACTS.map(f=>f.id),status:'completed',ending:'unknown'},
  ]) expect(validateCampaign(candidate)).toBeNull();
  const missions=new MissionSystem();
  const snapshot=missions.snapshot();
  expect(snapshot).toEqual(initial);
  expect(snapshot.facts).not.toBe(missions.snapshot().facts);
});
