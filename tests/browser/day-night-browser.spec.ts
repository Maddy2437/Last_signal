import { expect, test, type Page } from '@playwright/test';
import { DAY_NIGHT_CONFIG as config } from '../../src/game/config/dayNightConfig';

const d = config.durationMs;
const nightStart = d.DAY+d.EVENING;
const dawnStart = nightStart+d.NIGHT;
const cycle = dawnStart+d.DAWN;

async function start(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type()==='error') errors.push(m.text()); });
  page.on('requestfailed', r => errors.push(r.url()));
  page.on('response', r => { if(r.status()>=400) errors.push(r.status()+' '+r.url()); });
  await page.goto('/tests/browser/fixture.html');
  await page.getByRole('button',{name:'Mount game',exact:true}).click();
  await expect.poll(()=>page.evaluate(()=>window.lifecycleSnapshot().activeScenes)).toEqual(['MenuScene']);
  await page.keyboard.press('Enter');
  await expect.poll(()=>page.evaluate(()=>window.timeSnapshot()?.phase)).toBe('DAY');
  return errors;
}

async function jump(page: Page, target: number) {
  return page.evaluate(({target,cycle})=>{
    const now = window.timeSnapshot()!.cycleElapsedMs;
    window.advanceClockForTest((target-now+cycle)%cycle || cycle);
    return window.timeSnapshot()!;
  },{target,cycle});
}

test('actual scene lighting and HUD traverse four phases repeatedly with one reused darkness image', async ({page})=>{
  const errors = await start(page);
  const initial = await page.evaluate(()=>window.timeSnapshot()!);
  expect(initial.clockText).toBe('08:00 AM');
  expect(initial.phaseText).toBe('DAY / BRIGHT');
  expect(initial.visible).toBe(false);
  expect(initial.alpha).toBe(0);
  const evening = await jump(page,d.DAY+d.EVENING/4);
  expect(evening.phaseText).toBe('EVENING / DIM');
  expect(evening.alpha).toBeCloseTo(0.15625,5);
  const darkening = await jump(page,d.DAY+d.EVENING*0.75);
  expect(darkening.alpha).toBeCloseTo(0.84375,5);
  const night = await jump(page,nightStart+100);
  expect(night.phaseText).toBe('NIGHT / DARK');
  expect(night.alpha).toBe(1);
  expect(night.visible).toBe(true);
  expect(night.clockText).toBe('08:00 PM');
  // Actual keyboard movement changes both player position and light center.
  await page.keyboard.down('a');
  await page.evaluate(()=>window.advanceGameFrames(1000/60,12));
  await page.keyboard.up('a');
  const moved=await page.evaluate(()=>({time:window.timeSnapshot()!,player:window.playerSnapshot()!}));
  expect(moved.player.x).toBeLessThan(640);
  expect(moved.time.shadeX).toBeCloseTo(moved.player.x,4);
  expect(moved.time.shadeY).toBeCloseTo(moved.player.y,4);
  const dawn = await jump(page,dawnStart+d.DAWN/2);
  expect(dawn.phaseText).toBe('DAWN / DIM');
  expect(dawn.alpha).toBeCloseTo(0.5,5);
  expect(dawn.clockText).toBe('07:00 AM');
  for(const target of [100,d.DAY+d.EVENING/2,nightStart+100,dawnStart+d.DAWN/2,100]){
    const state = await jump(page,target);
    expect(state.shadeCount).toBe(1);
    expect(state.clockCount).toBe(1);
    expect(state.objectCount).toBe(initial.objectCount);
  }
  expect((await page.evaluate(()=>window.timeSnapshot()!)).alpha).toBe(0);
  expect(await page.locator('canvas').count()).toBe(1);
  expect((await page.evaluate(()=>window.lifecycleSnapshot())).created).toBe(1);
  expect(errors).toEqual([]);
});

test('same Wanderer acquires a 200 px target at night, still respects obstacles, and attacks at night', async ({page})=>{
  const errors=await start(page);
  const result=await page.evaluate(({nightStart,cycle})=>{
    // Real street and actor; scenario placement only, no mocked perception.
    window.placePlayerForEnemyTest({x:740,y:350});
    window.advanceGameFrames(1000/60,1);
    const daylight=window.enemySnapshot()!;
    const elapsed=window.timeSnapshot()!.cycleElapsedMs;
    window.advanceClockForTest((nightStart+100-elapsed+cycle)%cycle);
    const nighttime=window.enemySnapshot()!;
    window.placePlayerForEnemyTest({x:830,y:450});
    window.advanceGameFrames(1000/60,1);
    const obscured=window.enemySnapshot()!;
    // Player moves back to clear range, and the live attack must execute.
    window.placePlayerForEnemyTest({x:nighttime.position.x-30,y:nighttime.position.y});
    window.advanceGameFrames(1000/60,20);
    return {daylight,nighttime,obscured,health:window.survivalSnapshot()!.state.health,phase:window.timeSnapshot()!.phase};
  },{nightStart,cycle});
  expect(result.daylight.visible).toBe(false);
  expect(result.daylight.sightRadius).toBe(185);
  expect(result.nighttime.visible).toBe(true);
  expect(result.nighttime.state).toBe('CHASE');
  expect(result.nighttime.sightRadius).toBe(220);
  expect(result.obscured.visible).toBe(false);
  expect(result.obscured.count).toBe(1);
  expect(result.phase).toBe('NIGHT');
  expect(result.health).toBe(85);
  expect(errors).toEqual([]);
});

test('actual game-over freezes the clock at the lethal instant, restart and remount reset all phase objects',async({page})=>{
  const errors=await start(page);
  const night=await jump(page,nightStart+100);
  expect(night.phase).toBe('NIGHT');
  const ended=await page.evaluate(()=>{
    const before=window.timeSnapshot()!;
    const survival=window.survivalSnapshot()!.state;
    window.advanceGameFrames(1_000_000,1);
    return {before,survival,after:window.timeSnapshot()!,health:window.survivalSnapshot()!};
  });
  expect(ended.health.state.health).toBe(0);
  expect(ended.health.gameOverCount).toBe(1);
  expect(ended.after.paused).toBe(true);
  const aliveMs=ended.survival.thirst/0.25*1000+ended.survival.health/3*1000;
  expect(ended.after.cycleElapsedMs).toBeCloseTo((ended.before.cycleElapsedMs+aliveMs)%cycle,4);
  const frozen=await page.evaluate(()=>{
    window.advanceGameFrames(10000,2);
    return window.timeSnapshot()!;
  });
  expect(frozen).toEqual(ended.after);
  await page.keyboard.press('Enter');
  await expect.poll(()=>page.evaluate(()=>window.timeSnapshot()?.paused)).toBe(false);
  const fresh=await page.evaluate(()=>window.timeSnapshot()!);
  expect(fresh.paused).toBe(false);
  expect(fresh.clockText).toBe('08:00 AM');
  expect(fresh.shadeCount).toBe(1);
  expect(fresh.clockCount).toBe(1);
  expect(fresh.visible).toBe(false);
  expect((await page.evaluate(()=>window.survivalSnapshot()!)).state.health).toBe(100);
  await page.keyboard.press('Escape');
  await expect.poll(()=>page.evaluate(()=>window.lifecycleSnapshot().activeScenes)).toEqual(['MenuScene']);
  await page.keyboard.press('Enter');
  await expect.poll(()=>page.evaluate(()=>window.timeSnapshot()?.clockText)).toBe('08:00 AM');
  expect(await page.locator('canvas').count()).toBe(1);
  expect((await page.evaluate(()=>window.timeSnapshot()!)).shadeCount).toBe(1);
  await page.getByRole('button',{name:'Unmount game',exact:true}).click();
  await expect.poll(()=>page.evaluate(()=>window.lifecycleSnapshot().runningLoops)).toBe(0);
  await expect(page.locator('canvas')).toHaveCount(0);
  await page.getByRole('button',{name:'Mount game',exact:true}).click();
  await expect.poll(()=>page.evaluate(()=>window.lifecycleSnapshot().activeScenes)).toEqual(['MenuScene']);
  await page.keyboard.press('Enter');
  await expect.poll(()=>page.evaluate(()=>window.timeSnapshot()?.clockText)).toBe('08:00 AM');
  expect(await page.locator('canvas').count()).toBe(1);
  expect((await page.evaluate(()=>window.timeSnapshot()!)).shadeCount).toBe(1);
  expect((await page.evaluate(()=>window.lifecycleSnapshot())).peakActive).toBe(1);
  expect(errors).toEqual([]);
});

test('normal elapsed simulation and existing resources support a complete playable 12-minute cycle', async ({page})=>{
  const errors=await start(page);
  // Place the player only to arrange the scenario at existing reachable pickups;
  // actual E / number key handlers, collectible objects, inventory, depletion,
  // simulation time and clock are entirely unmodified.
  for(const position of [{x:680,y:268},{x:430,y:450},{x:640,y:268}]){
    await page.evaluate(p=>{
      window.placePlayerForEnemyTest(p);
      window.advanceGameFrames(1000/60,1);
    },position);
    await page.keyboard.press('e');
  }
  const pack=await page.evaluate(()=>window.interactionSnapshot()!.inventory.stacks);
  expect(pack).toEqual(expect.arrayContaining([
    expect.objectContaining({itemId:'water-bottle',quantity:2}),
    expect.objectContaining({itemId:'canned-food',quantity:1}),
  ]));
  await page.evaluate(()=>window.placePlayerForEnemyTest({x:640,y:360}));
  const at=async(target:number)=>page.evaluate(target=>{
    const elapsed=window.timeSnapshot()!.cycleElapsedMs;
    window.advanceGameFrames(target-elapsed,1);
    return {clock:window.timeSnapshot()!,stats:window.survivalSnapshot()!.state};
  },target);
  await at(160_000);
  await page.keyboard.press('2');
  expect((await page.evaluate(()=>window.survivalSnapshot()!.state)).thirst).toBeGreaterThan(99.9);
  await at(320_100);
  await page.keyboard.press('2');
  await page.keyboard.press('1');
  const evening=await at(d.DAY+d.EVENING/2);
  expect(evening.clock.phase).toBe('EVENING');
  expect(evening.stats.health).toBe(100);
  const night=await at(nightStart+d.NIGHT/2);
  expect(night.clock.phase).toBe('NIGHT');
  expect(night.stats.health).toBe(100);
  const dawn=await at(dawnStart+d.DAWN/2);
  expect(dawn.clock.phase).toBe('DAWN');
  expect(dawn.stats.health).toBe(100);
  const next=await at(cycle+100);
  expect(next.clock.phase).toBe('DAY');
  expect(next.clock.clockText).toBe('08:00 AM');
  expect(next.stats.health).toBeGreaterThan(99);
  expect(next.clock.shadeCount).toBe(1);
  expect(errors).toEqual([]);
});
