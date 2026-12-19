import { expect, test } from '@playwright/test';
import { DAY_NIGHT_CONFIG as config } from '../../src/game/config/dayNightConfig';
import { WANDERER_CONFIG, NOISE_CONFIG } from '../../src/game/config/enemyConfig';
import { STREET_OBSTACLES } from '../../src/game/config/streetLayout';
import { DayNightSystem, formatGameTime } from '../../src/game/systems/DayNightSystem';
import { EnemyPerceptionSystem } from '../../src/game/systems/EnemyPerceptionSystem';
import { EnemyAISystem } from '../../src/game/systems/EnemyAISystem';
import { SurvivalSystem } from '../../src/game/systems/SurvivalSystem';
import { ObstacleGeometry } from '../../src/game/world/ObstacleGeometry';

const d = config.durationMs;
const nightStart = d.DAY+d.EVENING;
const dawnStart = nightStart+d.NIGHT;
const cycle = dawnStart+d.DAWN;

test('clock initializes at 08:00 AM and maps elapsed time to natural phase clock boundaries', () => {
  const time = new DayNightSystem();
  expect(time.snapshot()).toEqual({ cycleElapsedMs:0,phase:'DAY',phaseProgress:0,minuteOfDay:480,nightFactor:0,paused:false });
  expect(time.cycleDurationMs).toBe(720_000);
  expect(time.cycleDurationMs).toBe(cycle);
  expect(time.advance(d.DAY/2)).toBe(0);
  expect(formatGameTime(time.minuteOfDay)).toBe('01:00 PM');
  expect(time.advance(d.DAY/2)).toBe(1);
  expect(time.phase).toBe('EVENING');
  expect(formatGameTime(time.minuteOfDay)).toBe('06:00 PM');
  expect(time.advance(d.EVENING)).toBe(1);
  expect(formatGameTime(time.minuteOfDay)).toBe('08:00 PM');
  expect(time.advance(d.NIGHT*0.4)).toBe(0);
  expect(formatGameTime(time.minuteOfDay)).toBe('12:00 AM');
  expect(time.advance(d.NIGHT*0.6)).toBe(1);
  expect(formatGameTime(time.minuteOfDay)).toBe('06:00 AM');
  expect(time.advance(d.DAWN)).toBe(1);
  expect(time.snapshot()).toEqual(new DayNightSystem().snapshot());
  expect(formatGameTime(720)).toBe('12:00 PM');
  expect(formatGameTime(543)).toBe('09:03 AM');
});

test('phase transitions use exact inclusive start boundaries and report every crossed phase', () => {
  const time = new DayNightSystem();
  expect(time.advance(d.DAY-1)).toBe(0);
  expect(time.phase).toBe('DAY');
  expect(time.advance(1)).toBe(1);
  expect(time.phase).toBe('EVENING');
  expect(time.advance(d.EVENING-1)).toBe(0);
  expect(time.advance(1)).toBe(1);
  expect(time.phase).toBe('NIGHT');
  expect(time.advance(d.NIGHT-1)).toBe(0);
  expect(time.advance(1)).toBe(1);
  expect(time.phase).toBe('DAWN');
  expect(time.advance(d.DAWN-1)).toBe(0);
  expect(time.advance(1)).toBe(1);
  expect(time.phase).toBe('DAY');
  expect(time.advance(cycle*3+dawnStart+d.DAWN/2)).toBe(15);
  expect(time.phase).toBe('DAWN');
  expect(time.phaseProgress).toBeCloseTo(0.5,10);
  expect(time.advance(d.DAWN/2)).toBe(1);
  expect(time.snapshot()).toEqual(new DayNightSystem().snapshot());
  expect(time.advance(Number.MAX_SAFE_INTEGER)).toBeGreaterThan(0);
  expect(time.snapshot().cycleElapsedMs).toBeGreaterThanOrEqual(0);
  expect(time.snapshot().cycleElapsedMs).toBeLessThan(cycle);
});

test('equal 30/60 FPS and single delta produce equivalent phases, clock and smooth darkness', () => {
  for (const elapsed of [d.DAY, d.DAY+d.EVENING/2,nightStart,dawnStart,dawnStart+d.DAWN/2,cycle,cycle*2+d.DAY]) {
    const direct = new DayNightSystem();
    const crossings = direct.advance(elapsed);
    for (const fps of [30,60]) {
      const time = new DayNightSystem();
      const frames = Math.round(elapsed*fps/1000);
      let actualCrossings = 0;
      for (let f=0; f<frames; f++) actualCrossings += time.advance(elapsed/frames);
      expect(actualCrossings).toBe(crossings);
      expect(time.phase).toBe(direct.phase);
      expect(time.minuteOfDay).toBe(direct.minuteOfDay);
      expect(time.nightFactor).toBeCloseTo(direct.nightFactor,10);
      expect(time.snapshot().cycleElapsedMs).toBeCloseTo(direct.snapshot().cycleElapsedMs,5);
    }
  }
});

test('lighting intensity is continuous and monotonic through evening and dawn', () => {
  const time = new DayNightSystem();
  expect(time.nightFactor).toBe(0);
  time.advance(d.DAY);
  for (const expected of [0,0.15625,0.5,0.84375,1]) {
    expect(time.nightFactor).toBeCloseTo(expected,10);
    if(expected!==1) time.advance(d.EVENING/4);
  }
  expect(time.phase).toBe('NIGHT');
  time.advance(d.NIGHT);
  for (const expected of [1,0.84375,0.5,0.15625,0]) {
    expect(time.nightFactor).toBeCloseTo(expected,10);
    if(expected!==0) time.advance(d.DAWN/4);
  }
  expect(time.phase).toBe('DAY');
});

test('invalid deltas and paused clocks do not advance; configuration is validated and restart is fresh', () => {
  const custom = new DayNightSystem({ ...config, durationMs:{DAY:100,EVENING:20,NIGHT:50,DAWN:10} });
  expect(custom.advance(120)).toBe(2);
  expect(custom.phase).toBe('NIGHT');
  for(const delta of [0,-1,NaN,Infinity,-Infinity]) {
    expect(custom.advance(delta)).toBe(0);
    expect(custom.snapshot().cycleElapsedMs).toBe(120);
  }
  custom.pause();
  const frozen = custom.snapshot();
  expect(custom.advance(10000)).toBe(0);
  expect(custom.snapshot()).toEqual(frozen);
  expect(new DayNightSystem().paused).toBe(false);
  expect(()=>new DayNightSystem({...config,durationMs:{...d,DAWN:0}})).toThrow();
  expect(()=>new DayNightSystem({...config,startMinute:{...config.startMinute,NIGHT:1080}})).toThrow();
  expect(()=>new DayNightSystem({...config,startMinute:{...config.startMinute,DAWN:1100}})).toThrow();
});

test('night perception increases radius smoothly but preserves field of view, solid occlusion, and independent sound', () => {
  const geometry = new ObstacleGeometry(STREET_OBSTACLES,1280,720);
  const perception = new EnemyPerceptionSystem(WANDERER_CONFIG,geometry);
  const origin = {x:940,y:350};
  expect(perception.sightRadius(0)).toBe(185);
  expect(perception.sightRadius(0.5)).toBe(202.5);
  expect(perception.sightRadius(1)).toBe(220);
  expect(perception.sees(origin,Math.PI,{x:755,y:350},0)).toBe(true);
  expect(perception.sees(origin,Math.PI,{x:740,y:350},0)).toBe(false);
  expect(perception.sees(origin,Math.PI,{x:740,y:350},0.5)).toBe(true);
  expect(perception.sees(origin,Math.PI,{x:720,y:350},1)).toBe(true);
  expect(perception.sees(origin,Math.PI,{x:719.9,y:350},1)).toBe(false);
  expect(perception.sees(origin,Math.PI,{x:960,y:350},1)).toBe(false);
  expect(perception.sees({x:870,y:364},Math.PI/2,{x:870,y:450},1)).toBe(false);
  expect(perception.sees({x:850,y:130},0,{x:1050,y:130},1)).toBe(false);
  const walk = { id:1,position:{x:840,y:350},radius:NOISE_CONFIG.walkRadius,expiresAt:1000 };
  const sprint = {...walk,radius:NOISE_CONFIG.sprintRadius};
  expect(perception.hears(origin,walk,50)).toBeUndefined();
  expect(perception.hears(origin,sprint,50)).toEqual(sprint);
  const ai = new EnemyAISystem(WANDERER_CONFIG);
  ai.step(1,{position:origin,sound:sprint});
  expect(ai.snapshot().state).toBe('INVESTIGATE');
  const target = {x:740,y:350};
  ai.step(1,{position:origin,visiblePlayer:perception.sees(origin,Math.PI,target,1)?target:undefined});
  expect(ai.snapshot().state).toBe('CHASE');
  expect(ai.step(1,{position:origin,visiblePlayer:target}).speed).toBe(WANDERER_CONFIG.chaseSpeed);
});

test('survival returns only alive simulation time for an exact lethal frame and stops the clock after death', () => {
  const survival = new SurvivalSystem();
  const time = new DayNightSystem();
  const active = survival.advance(1_000_000);
  expect(active).toBeCloseTo(400_000+100_000/3,6);
  expect(survival.alive).toBe(false);
  time.advance(active);
  time.pause();
  const frozen = time.snapshot();
  expect(survival.advance(10_000)).toBe(0);
  expect(time.advance(10_000)).toBe(0);
  expect(time.snapshot()).toEqual(frozen);
});
