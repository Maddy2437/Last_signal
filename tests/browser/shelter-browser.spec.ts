import { expect, test, type Page } from '@playwright/test';
import { SHELTER_CONFIG as config } from '../../src/game/config/shelterConfig';
import { STREET_PICKUPS } from '../../src/game/config/itemConfig';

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
  await expect.poll(()=>page.evaluate(()=>window.shelterSnapshot()?.protected)).toBe(false);
  return errors;
}
const read=(page:Page)=>page.evaluate(()=>window.shelterSnapshot()!);
async function place(page:Page,position:{x:number;y:number}) {
  await page.evaluate(position=>{window.placePlayerForEnemyTest(position);window.advanceGameFrames(1000/60,1);},position);
}
async function enter(page:Page) {
  await place(page,config.entrance);
  await page.keyboard.press('e');
  await expect.poll(()=>page.evaluate(()=>window.shelterSnapshot()?.protected)).toBe(true);
}

test('real threshold approach, range rejection, one E press per transition, locked pocket, full-health rejection and exit', async({page})=>{
  const errors=await start(page);
  expect(await read(page)).toMatchObject({ inside:false, protected:false, bodyEnabled:true, roomVisible:false, entranceCount:1, roomCount:1, hudCount:1 });
  await page.keyboard.press('r');
  expect((await page.evaluate(()=>window.interactionSnapshot()!)).feedback).toContain('Rest only inside');
  await place(page,{x:1170,y:276});
  await page.keyboard.press('e');
  expect((await read(page)).inside).toBe(false);
  await page.keyboard.down('a');
  await page.evaluate(()=>window.advanceGameFrames(1000/60,19));
  await page.keyboard.up('a');
  await expect.poll(()=>page.evaluate(()=>window.interactionSnapshot()?.prompt)).toBe('[E] ENTER SAFEHOUSE');
  await page.keyboard.down('e');
  await page.keyboard.down('e'); // OS-style repeat
  expect(await read(page)).toMatchObject({ inside:true, protected:true, bodyEnabled:false, roomVisible:true, status:'SHELTER / PROTECTED' });
  await expect.poll(()=>page.evaluate(()=>window.interactionSnapshot()?.prompt)).toBe('[E] LEAVE SAFEHOUSE');
  await page.keyboard.down('d');
  await page.evaluate(()=>window.advanceGameFrames(1000/60,60));
  await page.keyboard.up('d');
  expect(await page.evaluate(()=>({x:window.playerSnapshot()!.x,y:window.playerSnapshot()!.y}))).toEqual(config.interior);
  await page.keyboard.up('e');
  await page.keyboard.press('r');
  expect((await page.evaluate(()=>window.interactionSnapshot()!)).feedback).toContain('full');
  expect((await read(page)).resting).toBe(false);
  await page.keyboard.press('e');
  expect(await read(page)).toMatchObject({inside:false,bodyEnabled:true,roomVisible:false});
  expect(await page.evaluate(()=>({x:window.playerSnapshot()!.x,y:window.playerSnapshot()!.y}))).toEqual(config.entrance);
  await expect.poll(()=>page.evaluate(()=>window.interactionSnapshot()?.prompt)).toBe('[E] ENTER SAFEHOUSE');
  expect(errors).toEqual([]);
});

test('multiple distinct DOM key taps in one render frame cannot replay an earlier E/F action', async({page})=>{
  const errors=await start(page);
  await place(page,config.entrance);
  // Phaser's native keyboard manager processes its queue synchronously on each
  // event and only clears it at POST_STEP. Dispatch distinct DOM taps in one
  // browser task to cover the real queue replay without waiting for RAF.
  const result=await page.evaluate(()=>{
    const tap=(key:string,keyCode:number)=>{
      for(const type of ['keydown','keyup']) window.dispatchEvent(new KeyboardEvent(type,{
        key,code:'Key'+key.toUpperCase(),keyCode,bubbles:true
      }));
    };
    tap('e',69);
    tap('f',70);
    tap('r',82);
    const inside={shelter:window.shelterSnapshot()!,flashlight:window.flashlightSnapshot()!,feedback:window.interactionSnapshot()!.feedback};
    tap('e',69);
    tap('f',70);
    return {inside,outside:{shelter:window.shelterSnapshot()!,flashlight:window.flashlightSnapshot()!}};
  });
  expect(result.inside.shelter).toMatchObject({protected:true,bodyEnabled:false});
  expect(result.inside.flashlight.on).toBe(true);
  expect(result.inside.feedback).toContain('full');
  expect(result.outside.shelter).toMatchObject({protected:false,bodyEnabled:true});
  expect(result.outside.flashlight.on).toBe(false);
  expect(errors).toEqual([]);
});

test('native enemy windup cancelled on shelter entry, real enemy searches without damage or entering solid garage, outside hits resume', async({page})=>{
  const errors=await start(page);
  const started=await page.evaluate(()=>{
    window.placePlayerForEnemyTest({x:1110,y:246});
    window.placeWandererForShelterTest({x:1138,y:259});
    for(let i=0;i<5;i++){
      window.advanceGameFrames(1000/60,1);
      if(window.attackSnapshot()!.phase==='windup')break;
    }
    return {attack:window.attackSnapshot()!,enemy:window.enemySnapshot()!};
  });
  expect(started.attack.phase).toBe('windup');
  expect(started.enemy.state).toBe('CHASE');
  await page.keyboard.press('e');
  expect(await read(page)).toMatchObject({protected:true,inside:true});
  const immediately=await page.evaluate(()=>window.attackSnapshot()!);
  expect(immediately.phase).toBe('cooldown');
  expect(immediately.readyAt).toBe(started.attack.readyAt);
  const state=await page.evaluate(()=>{
    window.advanceGameFrames(1000/60,70);
    return {enemy:window.enemySnapshot()!,attack:window.attackSnapshot()!,survival:window.survivalSnapshot()!};
  });
  expect(state.enemy.visible).toBe(false);
  expect(state.enemy.audible).toBe(false);
  expect(state.enemy.state).toBe('SEARCH');
  expect(state.survival.state.health).toBe(100);
  expect(state.attack.phase).not.toBe('windup');
  expect(state.enemy.body.top).toBeGreaterThanOrEqual(224-.01);
  await page.keyboard.press('e');
  expect((await read(page)).protected).toBe(false);
  expect(await page.evaluate(()=>({x:window.playerSnapshot()!.x,y:window.playerSnapshot()!.y}))).toEqual(config.entrance);
  // Arrange a clear road encounter using the real current enemy heading; no AI or attack mocks.
  const health=await page.evaluate(()=>{
    const face=window.enemySnapshot()!.facing;
    window.placeWandererForShelterTest({x:760,y:350});
    window.placePlayerForEnemyTest({x:760+28*Math.cos(face),y:350+28*Math.sin(face)});
    for(let i=0;i<180;i++){
      window.advanceGameFrames(1000/60,1);
      if(window.survivalSnapshot()!.state.health<100)break;
    }
    return window.survivalSnapshot()!.state.health;
  });
  expect(health).toBeLessThan(100);
  expect(health).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('real R rest progress, normal health restoration, consumption, clock and battery drain; leaving cancels unfinished rest', async({page})=>{
  const errors=await start(page);
  // One native enemy hit, then arrange the player at the clear safehouse threshold.
  await page.evaluate(()=>{
    window.placePlayerForEnemyTest({x:910,y:350});
    for(let i=0;i<60;i++){
      window.advanceGameFrames(1000/60,1);
      if(window.survivalSnapshot()!.state.health<100)break;
    }
  });
  expect((await page.evaluate(()=>window.survivalSnapshot()!)).state.health).toBe(85);
  await page.keyboard.press('f');
  await enter(page);
  const before=await page.evaluate(()=>({survival:window.survivalSnapshot()!.state,clock:window.timeSnapshot()!,light:window.flashlightSnapshot()!}));
  expect(before.light.on).toBe(true);
  await page.keyboard.down('r');
  const started = await read(page);
  expect(started, JSON.stringify(await page.evaluate(()=>({shelter:window.shelterSnapshot(),stats:window.survivalSnapshot(),feedback:window.interactionSnapshot()?.feedback})))).toMatchObject({resting:true,protected:true});
  await page.keyboard.down('r');
  const repeated = await read(page);
  expect(repeated.resting).toBe(true);
  expect(repeated.remainingMs).toBeLessThanOrEqual(started.remainingMs);
  const active=await page.evaluate(()=>{
    window.advanceGameFrames(2000,1);
    return window.shelterSnapshot()!;
  });
  expect(active, JSON.stringify(active)).toMatchObject({resting:true,protected:true});
  expect(active.progress).toBeGreaterThan(.39);
  expect(active.progress).toBeLessThan(.65);
  expect(active.barScale).toBeCloseTo(active.progress,6);
  expect(active.action).toContain('RESTING');
  await page.keyboard.up('r');
  await page.evaluate(()=>window.advanceGameFrames(window.shelterSnapshot()!.remainingMs+100,1));
  const done=await read(page);
  expect(done).toMatchObject({resting:false,restored:15,protected:true,message:'REST COMPLETE',progress:1});
  const after=await page.evaluate(()=>({survival:window.survivalSnapshot()!.state,clock:window.timeSnapshot()!,light:window.flashlightSnapshot()!}));
  const dt=(after.clock.cycleElapsedMs-before.clock.cycleElapsedMs)/1000;
  expect(dt).toBeGreaterThanOrEqual(5);
  expect(after.survival.health).toBe(100);
  expect(before.survival.hunger-after.survival.hunger).toBeCloseTo(dt*.15,5);
  expect(before.survival.thirst-after.survival.thirst).toBeCloseTo(dt*.25,5);
  expect(before.light.charge-after.light.charge).toBeCloseTo(dt*.35,5);
  expect(after.light.on).toBe(true);
  await page.keyboard.press('f');
  const off=await page.evaluate(()=>window.flashlightSnapshot()!.charge);
  // At full health R is rejected; simulate resource depletion without leaving the protection pocket.
  await page.evaluate(()=>window.advanceGameFrames(405000,1));
  expect((await page.evaluate(()=>window.survivalSnapshot()!)).state.health).toBeLessThan(100);
  await page.keyboard.press('r');
  expect((await read(page)).resting).toBe(true);
  await page.evaluate(()=>window.advanceGameFrames(1000,1));
  await page.keyboard.press('e');
  expect(await read(page)).toMatchObject({inside:false,resting:false,message:'REST CANCELLED'});
  expect((await page.evaluate(()=>window.flashlightSnapshot()!)).charge).toBe(off);
  expect(errors).toEqual([]);
});

test('death during rest cancels healing, freezes shared simulation and fresh run resets all shelter objects and listeners', async({page})=>{
  const errors=await start(page);
  await enter(page);
  await page.evaluate(()=>window.advanceGameFrames(430000,1));
  const low=await page.evaluate(()=>window.survivalSnapshot()!.state);
  expect(low.health).toBeGreaterThan(0);
  expect(low.health).toBeLessThan(15);
  expect(low.thirst).toBe(0);
  await page.keyboard.press('r');
  expect((await read(page)).resting).toBe(true);
  await page.evaluate(()=>window.advanceGameFrames(10000,1));
  const ended=await read(page);
  expect(ended).toMatchObject({ended:true,resting:false,protected:false,message:'REST CANCELLED',restored:0});
  const state=await page.evaluate(()=>({survival:window.survivalSnapshot()!,clock:window.timeSnapshot()!,light:window.flashlightSnapshot()!}));
  expect(state.survival.state.health).toBe(0);
  expect(state.survival.gameOverCount).toBe(1);
  await page.keyboard.press('r');await page.keyboard.press('e');
  await page.evaluate(()=>window.advanceGameFrames(10000,2));
  expect(await read(page)).toEqual(ended);
  expect(await page.evaluate(()=>({survival:window.survivalSnapshot()!,clock:window.timeSnapshot()!,light:window.flashlightSnapshot()!}))).toEqual(state);
  await page.keyboard.press('Enter');
  await expect.poll(()=>page.evaluate(()=>window.shelterSnapshot()?.ended)).toBe(false);
  expect(await read(page)).toMatchObject({inside:false,bodyEnabled:true,roomVisible:false,entranceCount:1,roomCount:1,hudCount:1});
  expect((await page.evaluate(()=>window.survivalSnapshot()!)).state.health).toBe(100);
  expect((await page.evaluate(()=>window.interactionSnapshot()!)).pickupIds).toEqual(STREET_PICKUPS.map(p=>p.id).sort());
  await enter(page);
  await page.keyboard.press('Escape');
  await expect.poll(()=>page.evaluate(()=>window.lifecycleSnapshot().activeScenes)).toEqual(['MenuScene']);
  await page.keyboard.press('Enter');
  await expect.poll(()=>page.evaluate(()=>window.shelterSnapshot()?.inside)).toBe(false);
  expect(await read(page)).toMatchObject({bodyEnabled:true,roomVisible:false,entranceCount:1,roomCount:1,hudCount:1});
  await page.getByRole('button',{name:'Unmount game',exact:true}).click();
  await expect(page.locator('canvas')).toHaveCount(0);
  await page.getByRole('button',{name:'Mount game',exact:true}).click();
  await expect.poll(()=>page.evaluate(()=>window.lifecycleSnapshot().activeScenes)).toEqual(['MenuScene']);
  await page.keyboard.press('Enter');
  await expect.poll(()=>page.evaluate(()=>window.shelterSnapshot()?.inside)).toBe(false);
  expect(await read(page)).toMatchObject({entranceCount:1,roomCount:1,hudCount:1});
  expect(await page.locator('canvas').count()).toBe(1);
  expect((await page.evaluate(()=>window.lifecycleSnapshot())).peakActive).toBe(1);
  expect(errors).toEqual([]);
});
