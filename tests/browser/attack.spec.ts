import { expect, test } from '@playwright/test';
import { WANDERER_CONFIG as config } from '../../src/game/config/enemyConfig';
import { SURVIVAL_CONFIG } from '../../src/game/config/survivalConfig';
import { EnemyAttackSystem, type AttackObservation } from '../../src/game/systems/EnemyAttackSystem';
import { SurvivalSystem } from '../../src/game/systems/SurvivalSystem';
import { ObstacleGeometry } from '../../src/game/world/ObstacleGeometry';
import { STREET_OBSTACLES } from '../../src/game/config/streetLayout';
import { WORLD_CONFIG } from '../../src/game/config/worldConfig';

const valid: AttackObservation = { state: 'CHASE', enemy: {x: 940, y: 350}, player: {x: 908, y: 350}, visible: true, clear: true };

test('only living, visible, unobstructed CHASE targets within inclusive attack range qualify', () => {
  for (const observation of [
    ...(['IDLE','PATROL','INVESTIGATE','SEARCH'] as const).map(state => ({ ...valid, state })),
    { ...valid, visible: false }, { ...valid, clear: false },
    { ...valid, player: {x: 907.99, y: 350} },
  ]) {
    const attack = new EnemyAttackSystem(config);
    const survival = new SurvivalSystem();
    expect(attack.step(0, observation, survival).started).toBe(false);
    expect(attack.step(2000, observation, survival).hit).toBe(0);
    expect(survival.value('health')).toBe(100);
  }
  const geometry = new ObstacleGeometry(STREET_OBSTACLES, WORLD_CONFIG.width, WORLD_CONFIG.height);
  const enemy = {x: 845, y: 224}, player = {x: 845, y: 256}; // north lamp footprint crosses segment
  expect(geometry.clear(enemy, player)).toBe(false);
  const attack = new EnemyAttackSystem(config);
  const survival = new SurvivalSystem();
  expect(attack.step(0, { ...valid, enemy, player, clear: geometry.clear(enemy, player) }, survival).started).toBe(false);
  expect(attack.step(1, valid, survival).started).toBe(true);
  survival.damage(100);
  expect(attack.step(2000, valid, survival).hit).toBe(0);
  expect(attack.snapshot().phase).toBe('disabled');
});

test('windup, one hit, recovery and start-to-start cooldown enforce exact deadlines', () => {
  const survival = new SurvivalSystem();
  const attack = new EnemyAttackSystem(config);
  expect(attack.step(0, valid, survival)).toEqual({ active: true, started: true, hit: 0, cancelled: false });
  expect(attack.step(174, valid, survival).hit).toBe(0);
  expect(attack.step(175, valid, survival).hit).toBe(15);
  expect(attack.snapshot().phase).toBe('recovery');
  for (let t=176;t<350;t++) expect(attack.step(t, valid, survival).hit).toBe(0);
  expect(attack.step(350, valid, survival).active).toBe(false);
  expect(attack.step(1499, valid, survival).started).toBe(false);
  expect(survival.value('health')).toBe(85);
  expect(attack.step(1500, valid, survival).started).toBe(true);
  expect(attack.step(1675, valid, survival).hit).toBe(15);
  expect(survival.value('health')).toBe(70);
});

test('escape, obscuration, sight loss or invalid AI state cancels the windup and keeps cooldown', () => {
  for (const observation of [{...valid, player:{x:900,y:350}}, {...valid, clear:false}, {...valid, visible:false}, {...valid, state:'SEARCH' as const}]) {
    const attack = new EnemyAttackSystem(config);
    const survival = new SurvivalSystem();
    attack.step(0, valid, survival);
    expect(attack.step(175, observation, survival)).toMatchObject({ active:false, cancelled:true, hit:0 });
    expect(attack.step(1000, valid, survival).started).toBe(false);
    expect(survival.value('health')).toBe(100);
    expect(attack.step(1500, valid, survival).started).toBe(true);
    expect(attack.step(1675, valid, survival).hit).toBe(15);
  }
});

test('equal 30/60 Hz simulation duration yields equal hits; long frames cannot burst; invalid time is ignored', () => {
  for (const fps of [30,60]) {
    const attack = new EnemyAttackSystem(config);
    const survival = new SurvivalSystem();
    let hits = 0;
    attack.step(0, valid, survival);
    for (let n=1;n<=fps*5;n++) {
      survival.advance(1000/fps);
      hits += Number(attack.step(n*1000/fps, valid, survival).hit > 0);
    }
    expect(hits).toBe(4);
    expect(survival.value('health')).toBe(40);
    expect(survival.value('hunger')).toBeCloseTo(99.25, 8);
    expect(survival.value('thirst')).toBeCloseTo(98.75, 8);
  }
  const attack = new EnemyAttackSystem(config);
  const survival = new SurvivalSystem();
  attack.step(0, valid, survival);
  expect(attack.step(100_000, valid, survival).hit).toBe(15);
  expect(attack.step(NaN, valid, survival).hit).toBe(0);
  expect(attack.step(1, valid, survival).hit).toBe(0);
  expect(survival.value('health')).toBe(85);
});

test('authoritative health clamps damage/restoration and never changes after death', () => {
  const survival = new SurvivalSystem();
  for (const amount of [-10, 0, NaN, Infinity]) expect(survival.damage(amount)).toBe(0);
  expect(survival.damage(15)).toBe(15);
  expect(survival.restore('health', 100)).toBe(15);
  expect(survival.damage(99)).toBe(99);
  const attack = new EnemyAttackSystem(config);
  attack.step(0, valid, survival);
  expect(attack.step(175, valid, survival).hit).toBe(1);
  expect(survival.value('health')).toBe(0);
  expect(attack.snapshot().phase).toBe('disabled');
  const dead = survival.snapshot();
  survival.advance(100_000);
  expect(survival.restore('health', 100)).toBe(0);
  expect(survival.damage(15)).toBe(0);
  expect(attack.step(100_000, valid, survival).hit).toBe(0);
  expect(survival.snapshot()).toEqual(dead);
  const fresh = new SurvivalSystem();
  expect(fresh.snapshot()).toEqual(SURVIVAL_CONFIG.initial);
  expect(new EnemyAttackSystem(config).snapshot().phase).toBe('ready');
});

test('depletion death cancels a pending attack and bad configuration is rejected', () => {
  const survival = new SurvivalSystem({...SURVIVAL_CONFIG,initial:{health:0.1,hunger:0,thirst:0}});
  const attack = new EnemyAttackSystem(config);
  attack.step(0,valid,survival);
  survival.advance(175);
  expect(attack.step(175,valid,survival).hit).toBe(0);
  expect(attack.snapshot().phase).toBe('disabled');
  expect(() => new EnemyAttackSystem({...config,attackWindupMs:350})).toThrow();
  expect(() => new EnemyAttackSystem({...config,attackDamage:NaN})).toThrow();
});
