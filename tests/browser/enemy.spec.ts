import { expect, test } from '@playwright/test';
import { WANDERER_CONFIG as config, NOISE_CONFIG, type Point } from '../../src/game/config/enemyConfig';
import { STREET_OBSTACLES } from '../../src/game/config/streetLayout';
import { WORLD_CONFIG } from '../../src/game/config/worldConfig';
import { EnemyAISystem } from '../../src/game/systems/EnemyAISystem';
import { EnemyPerceptionSystem } from '../../src/game/systems/EnemyPerceptionSystem';
import { PlayerNoiseSystem, type SoundEvent } from '../../src/game/systems/PlayerNoiseSystem';
import { ObstacleGeometry, localRoute } from '../../src/game/world/ObstacleGeometry';

const geometry = new ObstacleGeometry(STREET_OBSTACLES, WORLD_CONFIG.width, WORLD_CONFIG.height);
const start = config.patrol[0];
const suspicious = { x: 900, y: 350 };
const seen = { x: 880, y: 350 };
const sound = (id = 1, position: Point = suspicious): SoundEvent => ({ id, position, radius: 160, expiresAt: 1000 });
function patrolling() {
  const ai = new EnemyAISystem(config);
  expect(ai.step(config.patrolPauseMs, { position: start }).state).toBe('PATROL');
  return ai;
}

test('patrol spawn, waypoints and all patrol legs have clearance and stay within street bounds', () => {
  expect(Math.hypot(start.x-WORLD_CONFIG.spawn.x, start.y-WORLD_CONFIG.spawn.y)).toBeGreaterThan(config.sightRadius);
  for (let i=0; i<config.patrol.length; i++) {
    expect(geometry.clear(config.patrol[i], config.patrol[(i+1)%config.patrol.length], config.clearance)).toBe(true);
  }
});

test('visual perception checks inclusive radius and facing cone, and solids obstruct line of sight', () => {
  const clear = new ObstacleGeometry([], 1280, 720);
  const perception = new EnemyPerceptionSystem(config, clear);
  const origin = { x: 600, y: 350 };
  expect(perception.sees(origin, 0, { x: 785, y: 350 })).toBe(true);
  expect(perception.sees(origin, 0, { x: 785.01, y: 350 })).toBe(false);
  expect(perception.sees(origin, 0, { x: 599, y: 350 })).toBe(false);
  expect(perception.sees(origin, 0, { x: 600, y: 300 })).toBe(false);
  const boundary = config.fieldOfViewDegrees*Math.PI/360;
  expect(perception.sees(origin, 0, { x: origin.x+100*Math.cos(boundary), y: origin.y+100*Math.sin(boundary) })).toBe(true);
  expect(perception.sees(origin, 0, { x: origin.x+100*Math.cos(boundary+.001), y: origin.y+100*Math.sin(boundary+.001) })).toBe(false);
  const street = new EnemyPerceptionSystem(config, geometry);
  // East car between two clear positions. Move onto the road to reveal.
  expect(street.sees({ x: 870, y: 364 }, Math.PI/2, { x: 870, y: 450 })).toBe(false);
  expect(street.sees({ x: 870, y: 364 }, Math.PI/2, { x: 920, y: 440 })).toBe(false);
  expect(street.sees({ x: 920, y: 364 }, Math.PI/2, { x: 920, y: 440 })).toBe(true);
  // Building facade is also opaque, though both positions are clear.
  expect(street.sees({ x: 580, y: 130 }, 0, { x: 820, y: 130 })).toBe(false);
  const building = new EnemyPerceptionSystem({ sightRadius: 400, fieldOfViewDegrees: 110 }, geometry);
  expect(building.sees({ x: 580, y: 130 }, 0, { x: 820, y: 130 })).toBe(false);
});

test('movement noise requires actual displacement, sprint has larger radius and events expire', () => {
  const noise = new PlayerNoiseSystem();
  noise.observe(0, start, 'sprint', 0);
  expect(noise.recent(0)).toBeUndefined();
  noise.observe(10, start, 'walk', 1);
  const walk = noise.recent(10)!;
  expect(walk.radius).toBe(NOISE_CONFIG.walkRadius);
  noise.observe(20, {x:941,y:350}, 'walk', 1);
  expect(noise.recent(20)?.id).toBe(walk.id);
  noise.observe(30, {x:942,y:350}, 'sprint', 3);
  const sprint = noise.recent(30)!;
  expect(sprint.id).toBeGreaterThan(walk.id);
  expect(sprint.radius).toBeGreaterThan(walk.radius);
  const ears = new EnemyPerceptionSystem(config, geometry);
  const listener = { x: 1050, y: 350 };
  expect(ears.hears(listener, walk, 30)).toBeUndefined();
  expect(ears.hears(listener, sprint, 30)).toEqual(sprint);
  expect(ears.hears(listener, sprint, sprint.expiresAt)).toBeUndefined();
  expect(noise.recent(sprint.expiresAt)).toBeUndefined();
});

test('patrol moves between configured points, stops at each pause and resumes next point', () => {
  const ai = new EnemyAISystem(config);
  expect(ai.step(config.patrolPauseMs-1, {position:start})).toMatchObject({state:'IDLE',speed:0});
  expect(ai.step(1, {position:start})).toMatchObject({state:'PATROL',target:config.patrol[1],speed:config.patrolSpeed});
  expect(ai.step(1000,{position:config.patrol[1]})).toMatchObject({state:'IDLE',speed:0});
  expect(ai.snapshot().patrolIndex).toBe(2);
  expect(ai.step(config.patrolPauseMs-1,{position:config.patrol[1]}).state).toBe('IDLE');
  expect(ai.step(1,{position:config.patrol[1]})).toMatchObject({state:'PATROL',target:config.patrol[2]});
});

test('PATROL to INVESTIGATE, wait and return to PATROL; newer sound changes the investigation target without CHASE', () => {
  const ai = patrolling();
  expect(ai.step(16,{position:start,sound:sound()})).toMatchObject({state:'INVESTIGATE',target:suspicious});
  const revised = { x: 910, y: 370 };
  expect(ai.step(16,{position:start,sound:sound(2,revised),unreachable:true})).toMatchObject({state:'INVESTIGATE',target:revised});
  expect(ai.step(16,{position:revised,sound:sound(2,revised)})).toMatchObject({state:'INVESTIGATE',speed:0,scan:true});
  expect(ai.step(config.investigateWaitMs,{position:revised,sound:sound(2,revised)}).state).toBe('PATROL');
  expect(ai.step(16,{position:revised,sound:sound(2,revised)}).state).toBe('PATROL');
});

test('PATROL and INVESTIGATE transition to CHASE only on confirmed visibility', () => {
  const patrol = patrolling();
  expect(patrol.step(16,{position:start,visiblePlayer:seen})).toMatchObject({state:'CHASE',target:seen,speed:config.chaseSpeed});
  expect(config.chaseSpeed).toBeGreaterThan(config.patrolSpeed);
  const investigating = patrolling();
  investigating.step(16,{position:start,sound:sound()});
  expect(investigating.step(16,{position:start,visiblePlayer:seen})).toMatchObject({state:'CHASE',target:seen});
});

test('CHASE remembers last visible location, loses sight into SEARCH, reacquires, then returns to PATROL', () => {
  const ai = patrolling();
  ai.step(16,{position:start,visiblePlayer:seen});
  const latest = {x:875,y:355};
  expect(ai.step(16,{position:start,visiblePlayer:latest})).toMatchObject({state:'CHASE',target:latest});
  expect(ai.step(config.lostSightMs-1,{position:start,sound:sound()})).toMatchObject({state:'CHASE',target:latest});
  expect(ai.step(1,{position:start})).toMatchObject({state:'SEARCH',target:latest,speed:config.searchSpeed});
  expect(ai.snapshot().lastKnown).toEqual(latest);
  expect(ai.step(16,{position:start,visiblePlayer:seen})).toMatchObject({state:'CHASE',target:seen});
  expect(ai.step(config.lostSightMs,{position:seen})).toMatchObject({state:'SEARCH',speed:0,scan:true});
  expect(ai.step(config.searchWaitMs,{position:seen}).state).toBe('PATROL');
  expect(ai.snapshot().lastKnown).toBeUndefined();
});

test('unreachable waypoints are skipped, investigation/search failures have bounded waits', () => {
  const ai = patrolling();
  expect(ai.step(16,{position:start,unreachable:true})).toMatchObject({state:'IDLE',speed:0});
  expect(ai.snapshot().patrolIndex).toBe(2);
  ai.step(config.patrolPauseMs,{position:start});
  ai.step(16,{position:start,sound:sound()});
  expect(ai.step(16,{position:start,unreachable:true})).toMatchObject({state:'INVESTIGATE',speed:0});
  expect(ai.step(config.investigateWaitMs,{position:start}).state).toBe('PATROL');
  ai.step(16,{position:start,visiblePlayer:seen});
  expect(ai.step(config.lostSightMs,{position:start,unreachable:true})).toMatchObject({state:'SEARCH',speed:0});
  expect(ai.step(config.searchWaitMs,{position:start}).state).toBe('PATROL');
});

test('bounded local steering routes around the east car without crossing any solid, and recovers from contact', () => {
  const from = {x:870,y:360}, goal = {x:870,y:447};
  expect(geometry.clear(from,goal,config.clearance)).toBe(false);
  const route = localRoute(geometry,from,goal,config.clearance);
  expect(route.length).toBeGreaterThan(1);
  expect(route.length).toBeLessThanOrEqual(3);
  let last = from;
  for (const point of route) {
    expect(geometry.clear(last,point,config.clearance)).toBe(true);
    last = point;
  }
  expect(last).toEqual(goal);
  const contact = {x:870,y:377}; // 11px body half-width from the car's top
  const recovery = localRoute(geometry,contact,goal,config.clearance,10.9);
  expect(recovery).toHaveLength(1);
  expect(geometry.clear(contact,recovery[0],10.9)).toBe(true);
  expect(geometry.clear(recovery[0],recovery[0],config.clearance)).toBe(true);
  expect(localRoute(geometry,from,{x:870,y:400},config.clearance)).toEqual([]);
});

test('local corner recovery advances around successive blockers or stops without a zero-progress loop', () => {
  const map = new ObstacleGeometry([{x:100,y:50,width:50,height:100},{x:220,y:50,width:40,height:100}],400,220);
  const goal = {x:330,y:100};
  let current = {x:40,y:100};
  let remaining = Math.hypot(goal.x-current.x,goal.y-current.y);
  for(let i=0; i<4 && remaining>0; i++){
    const route=localRoute(map,current,goal,13);
    expect(route.length).toBeGreaterThan(0);
    for(const waypoint of route){
      expect(map.clear(current,waypoint,13)).toBe(true);
      current=waypoint;
    }
    const nextDistance=Math.hypot(goal.x-current.x,goal.y-current.y);
    expect(nextDistance).toBeLessThan(remaining);
    remaining=nextDistance;
  }
  expect(current).toEqual(goal);
  const sealed = new ObstacleGeometry([{x:100,y:0,width:50,height:220}],400,220);
  expect(localRoute(sealed,{x:40,y:100},goal,13)).toEqual([]);
});
