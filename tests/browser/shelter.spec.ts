import { expect, test } from '@playwright/test';
import { SHELTER_CONFIG as config } from '../../src/game/config/shelterConfig';
import { STREET_OBSTACLES } from '../../src/game/config/streetLayout';
import { WORLD_CONFIG } from '../../src/game/config/worldConfig';
import { STREET_PICKUPS, INTERACTION_RADIUS } from '../../src/game/config/itemConfig';
import { SURVIVAL_CONFIG } from '../../src/game/config/survivalConfig';
import { ShelterSystem } from '../../src/game/systems/ShelterSystem';
import { SurvivalSystem } from '../../src/game/systems/SurvivalSystem';
import { EnemyAttackSystem, type AttackObservation } from '../../src/game/systems/EnemyAttackSystem';
import { WANDERER_CONFIG } from '../../src/game/config/enemyConfig';
import { ObstacleGeometry } from '../../src/game/world/ObstacleGeometry';
import { InventorySystem } from '../../src/game/systems/InventorySystem';
import { consumeResource } from '../../src/game/systems/ResourceConsumption';

test('one safehouse uses a clear accessible threshold and a pocket inside the original garage collider', () => {
  const geometry = new ObstacleGeometry(STREET_OBSTACLES, WORLD_CONFIG.width, WORLD_CONFIG.height);
  expect(geometry.clear(config.entrance, config.entrance, WORLD_CONFIG.player.bodySize / 2)).toBe(true);
  expect(geometry.clear({x:1110, y:276}, config.entrance, WORLD_CONFIG.player.bodySize / 2)).toBe(true);
  const building = STREET_OBSTACLES.find(object => object.id === config.buildingId)!;
  expect(building.kind).toBe('building');
  expect(config.room.x).toBeGreaterThanOrEqual(building.x);
  expect(config.room.y).toBeGreaterThanOrEqual(building.y);
  expect(config.room.x + config.room.width).toBeLessThanOrEqual(building.x + building.width);
  expect(config.room.y + config.room.height).toBeLessThanOrEqual(building.y + building.height);
  expect(geometry.clear(config.interior, config.interior)).toBe(false);
  expect(STREET_PICKUPS.every(p => Math.hypot(p.x-config.entrance.x,p.y-config.entrance.y)>INTERACTION_RADIUS)).toBe(true);
});

test('outside, entry, duplicate entry, full-health rejection, explicit exit and reset', () => {
  const shelter = new ShelterSystem();
  const survival = new SurvivalSystem();
  expect(shelter.snapshot(survival)).toMatchObject({ inside:false, protected:false, resting:false, canRest:false, ended:false });
  expect(shelter.startRest(survival).status).toBe('blocked');
  expect(shelter.leave(survival).status).toBe('blocked');
  expect(shelter.enter(survival).status).toBe('success');
  expect(shelter.enter(survival).status).toBe('blocked');
  expect(shelter.snapshot(survival)).toMatchObject({ inside:true, protected:true, canRest:false });
  expect(shelter.startRest(survival).message).toContain('full');
  survival.damage(5);
  expect(shelter.snapshot(survival).canRest).toBe(true);
  expect(shelter.leave(survival).status).toBe('success');
  expect(shelter.snapshot(survival).inside).toBe(false);
  expect(new ShelterSystem().snapshot(survival).inside).toBe(false);
  expect(() => new ShelterSystem({restDurationMs:0, restHealth:15})).toThrow();
  expect(() => new ShelterSystem({restDurationMs:5000, restHealth:NaN})).toThrow();
});

test('five seconds of active rest restore exactly 15 HP at 30/60 FPS and one elapsed delta; resources keep depleting', () => {
  for (const fps of [30,60,0]) {
    const shelter = new ShelterSystem();
    const survival = new SurvivalSystem();
    survival.damage(40);
    shelter.enter(survival);
    expect(shelter.startRest(survival).status).toBe('success');
    expect(shelter.startRest(survival).status).toBe('blocked');
    for (const delta of [NaN,Infinity,-5,0]) expect(shelter.advance(delta,survival)).toBe(0);
    expect(shelter.snapshot(survival).remainingMs).toBe(5000);
    const frames = fps ? fps*5 : 1;
    for(let f=0;f<frames;f++) shelter.advance(5000/frames,survival);
    expect(survival.value('health')).toBeCloseTo(75,8);
    expect(survival.value('hunger')).toBeCloseTo(99.25,8);
    expect(survival.value('thirst')).toBeCloseTo(98.75,8);
    expect(shelter.snapshot(survival)).toMatchObject({ protected:true, resting:false, remainingMs:0, progress:1, restored:15, message:'REST COMPLETE' });
    shelter.advance(10000,survival);
    expect(survival.value('health')).toBe(75);
  }
});

test('rest completion is an exact boundary inside a large frame, even while taking depletion damage', () => {
  for(const fps of [0,30,60]) {
    const survival = new SurvivalSystem({...SURVIVAL_CONFIG,initial:{health:20,hunger:0,thirst:100}});
    const shelter = new ShelterSystem();
    shelter.enter(survival);shelter.startRest(survival);
    let elapsed=0;
    const frames=fps ? fps*11 : 1;
    for(let i=0;i<frames;i++) elapsed+=shelter.advance(11000/frames,survival);
    expect(elapsed).toBeCloseTo(11000,6);
    expect(survival.value('health')).toBeCloseTo(13,8); // 20 - 10 + 15 - 12
    expect(survival.value('hunger')).toBe(0);
    expect(survival.value('thirst')).toBeCloseTo(97.25,8);
    expect(shelter.snapshot(survival).restored).toBe(15);
  }
});

test('lethal resource depletion before or exactly at rest completion wins and freezes all state', () => {
  for (const health of [12,15]) for (const fps of [0,30,60]) {
    const survival = new SurvivalSystem({...SURVIVAL_CONFIG,initial:{health,hunger:100,thirst:0}});
    const shelter = new ShelterSystem();
    shelter.enter(survival);shelter.startRest(survival);
    const frames=fps?fps*6:1;
    let active=0;
    for(let i=0;i<frames;i++) active+=shelter.advance(6000/frames,survival);
    expect(active).toBeCloseTo(health/3*1000,5);
    expect(survival.value('health')).toBe(0);
    expect(shelter.snapshot(survival)).toMatchObject({ ended:true, protected:false, resting:false, restored:0, message:'REST CANCELLED' });
    expect(shelter.startRest(survival).status).toBe('blocked');
    expect(shelter.enter(survival).status).toBe('blocked');
    expect(shelter.advance(10000,survival)).toBe(0);
  }
});

test('rest cancels on exit, partial restoration clamps at maximum, and medical supplies remain authoritative', () => {
  const shelter = new ShelterSystem();
  const survival = new SurvivalSystem();
  const inventory = new InventorySystem(3);
  survival.damage(40);
  shelter.enter(survival);shelter.startRest(survival);
  shelter.advance(2500,survival);
  expect(shelter.snapshot(survival).progress).toBe(.5);
  expect(shelter.leave(survival).message).toContain('cancelled');
  shelter.advance(10000,survival);
  expect(survival.value('health')).toBe(60);
  expect(shelter.snapshot(survival).message).toBe('REST CANCELLED');
  expect(inventory.tryAdd('medical-supplies')).toBe(true);
  expect(consumeResource(inventory,survival,'medical-supplies').status).toBe('success');
  expect(survival.value('health')).toBe(95);
  shelter.enter(survival);shelter.startRest(survival);
  shelter.advance(5000,survival);
  expect(survival.value('health')).toBe(100);
  expect(shelter.snapshot(survival).restored).toBe(5);
});

test('protection is an independent attack eligibility guard; windup cancellation preserves cooldown and exit re-enables hits', () => {
  const valid: AttackObservation = {state:'CHASE',enemy:{x:0,y:0},player:{x:30,y:0},visible:true,clear:true};
  const attack = new EnemyAttackSystem(WANDERER_CONFIG);
  const survival = new SurvivalSystem();
  expect(attack.step(0,valid,survival).started).toBe(true);
  const readyAt=attack.snapshot().readyAt;
  expect(attack.step(175,{...valid,playerProtected:true},survival)).toMatchObject({hit:0,cancelled:true,active:false});
  expect(attack.snapshot().readyAt).toBe(readyAt);
  expect(attack.step(5000,{...valid,playerProtected:true},survival).started).toBe(false);
  expect(attack.step(5001,valid,survival).started).toBe(true);
  attack.cancelCurrent();
  expect(attack.snapshot().phase).toBe('cooldown');
  expect(attack.step(7000,valid,survival).started).toBe(true);
  expect(attack.step(7175,valid,survival).hit).toBe(15);
  expect(survival.value('health')).toBe(85);
});
