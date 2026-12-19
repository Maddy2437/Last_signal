import { expect, test, type Page } from '@playwright/test';
import { SAVE_CONFIG } from '../../src/game/config/saveConfig';
import { SHELTER_CONFIG } from '../../src/game/config/shelterConfig';
import type { GameSave } from '../../src/game/save/SaveState';

const ui = (page: Page) => page.evaluate(()=>window.saveUiSnapshot());
const active = (page: Page) => page.evaluate(()=>window.lifecycleSnapshot().activeScenes);
const slot = (page: Page) => page.evaluate(key => localStorage.getItem(key), SAVE_CONFIG.key);
async function click(page: Page,x:number,y:number) {
  const box=await page.locator('canvas').boundingBox();
  if(!box) throw new Error('Missing canvas');
  await page.mouse.click(box.x+x/640*box.width, box.y+y/360*box.height);
}
async function mount(page:Page) {
  await page.goto('/tests/browser/fixture.html');
  await page.getByRole('button',{name:'Mount game',exact:true}).click();
  await expect.poll(()=>active(page)).toEqual(['MenuScene']);
}
async function start(page:Page){
  await page.keyboard.press('Enter');
  await expect.poll(()=>active(page)).toEqual(['WorldScene']);
}
async function place(page:Page,x:number,y:number) {
  await page.evaluate(pos=>{window.placePlayerForEnemyTest(pos);window.advanceGameFrames(1000/60,1);},{x,y});
}
async function enter(page:Page) {
  await place(page,SHELTER_CONFIG.entrance.x,SHELTER_CONFIG.entrance.y);
  await page.keyboard.press('e');
  await expect.poll(()=>page.evaluate(()=>window.shelterSnapshot()?.protected)).toBe(true);
}
function errors(page:Page) {
  const messages:string[]=[];
  page.on('pageerror',e=>messages.push(e.message));
  page.on('console',m=>{if(m.type()==='error')messages.push(m.text());});
  page.on('requestfailed',r=>messages.push(r.url()));
  page.on('response',r=>{if(r.status()>=400)messages.push(r.url());});
  return messages;
}
test('safehouse save, refresh, Continue restores complete checkpoint, game-over load and fresh restart',async({page})=>{
  const failures=errors(page);
  await mount(page);
  expect((await ui(page)).canContinue).toBe(false);
  await start(page);
  await page.keyboard.press('g');
  expect(await slot(page)).toBeNull();
  expect((await ui(page)).feedback).toContain('only inside');
  await place(page,640,268);await page.keyboard.press('e');
  await place(page,680,268);await page.keyboard.press('e');
  await page.evaluate(()=>window.advanceGameFrames(1000/60,180));
  await page.keyboard.press('1');
  await page.keyboard.press('f');
  // Enter after real lateral movement: rotated display art must not offset
  // the disabled Arcade body from the exact shelter coordinate.
  await page.keyboard.down('d');
  await page.evaluate(()=>window.advanceGameFrames(1000/60,4));
  await page.keyboard.up('d');
  await enter(page);
  // Real system elapsed time drives the clock, survival and light together.
  await page.evaluate(()=>window.advanceGameFrames(80000,1));
  await page.keyboard.press('q');await page.keyboard.press('f');
  for(let i=0;i<67;i++) await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  expect(await page.evaluate(()=>window.radioSnapshot()?.narrative.discoveredTransmissionIds)).toEqual(['silence-emergency-001']);
  await page.keyboard.press('g');expect(await slot(page)).toBeNull(); // radio modal
  await page.keyboard.press('Escape');
  await page.keyboard.press('g');
  await expect.poll(()=>slot(page)).not.toBeNull();
  expect((await ui(page)).feedback).toContain('GAME SAVED');
  const raw=(await slot(page))!;
  const saved=JSON.parse(raw) as GameSave;
  expect(saved.world.collectedPickupIds).toEqual(['residence-food','residence-water']);
  expect(saved.inventory.stacks).toEqual([{itemId:'water-bottle',quantity:1}]);
  expect(saved.flashlight.charge).toBeLessThan(100);
  expect(saved.playTimeSeconds).toBeGreaterThan(80);
  await page.keyboard.press('Escape');
  await expect.poll(()=>active(page)).toEqual(['MenuScene']);
  expect((await ui(page)).canContinue).toBe(true);
  await mount(page); // complete page reload, new engine instance
  expect((await ui(page)).canContinue).toBe(true);
  expect((await ui(page)).status).toContain('Saved');
  await click(page,516,242);
  await expect.poll(()=>page.evaluate(()=>window.shelterSnapshot()?.protected)).toBe(true);
  const restored=await page.evaluate(()=>({
    player:window.playerSnapshot()!,inventory:window.interactionSnapshot()!,survival:window.survivalSnapshot()!.state,
    enemy:window.enemySnapshot()!,clock:window.timeSnapshot()!,light:window.flashlightSnapshot()!,
    radio:window.radioSnapshot()!,shelter:window.shelterSnapshot()!,attack:window.attackSnapshot()!,
    play:window.saveUiSnapshot().playTimeSeconds!,
  }));
  expect(restored.player).toMatchObject({x:saved.player.position.x,y:saved.player.position.y,vx:0,vy:0});
  expect(Math.abs(Math.atan2(Math.sin(restored.player.rotation-Math.PI/2-saved.player.facing),Math.cos(restored.player.rotation-Math.PI/2-saved.player.facing)))).toBeLessThan(0.0001);
  expect(restored.player.camera.x).toBeCloseTo(640,0);
  expect(restored.inventory.inventory).toEqual(saved.inventory);
  for(const id of saved.world.collectedPickupIds) expect(restored.inventory.pickupIds).not.toContain(id);
  expect(restored.survival.health).toBe(saved.survival.health);
  expect(Math.abs(restored.survival.hunger-saved.survival.hunger)).toBeLessThan(0.5);
  expect(Math.abs(restored.survival.thirst-saved.survival.thirst)).toBeLessThan(0.5);
  expect(Math.hypot(restored.enemy.position.x-saved.enemy.position.x,restored.enemy.position.y-saved.enemy.position.y)).toBeLessThan(30);
  expect(restored.enemy.visible).toBe(false);
  expect(restored.clock.cycleElapsedMs-saved.dayNight.cycleElapsedMs).toBeLessThan(2000);
  expect(restored.light.on).toBe(saved.flashlight.on);
  expect(Math.abs(restored.light.charge-saved.flashlight.charge)).toBeLessThan(0.7);
  expect(restored.radio).toMatchObject({frequencyMHz:96.7,open:false,playing:false,narrative:{discoveredTransmissionIds:['silence-emergency-001']}});
  expect(restored.shelter.resting).toBe(false);
  expect(restored.attack.phase).toBe('ready');
  expect(restored.play).toBeGreaterThanOrEqual(saved.playTimeSeconds);
  expect(restored.play-saved.playTimeSeconds).toBeLessThan(2);
  expect((await ui(page)).feedback).toContain('CHECKPOINT LOADED');
  await page.keyboard.press('e');
  await expect.poll(()=>page.evaluate(()=>window.shelterSnapshot()?.protected)).toBe(false);
  await page.keyboard.down('s');
  expect((await page.evaluate(()=>window.advanceGameFrames(1000/60,20))).dy).toBeGreaterThan(20);
  await page.keyboard.up('s');
  await page.evaluate(()=>window.advanceGameFrames(1e6,1));
  await expect.poll(()=>ui(page).then(s=>s.canLoad)).toBe(true);
  await page.keyboard.press('g');
  expect(await slot(page)).toBe(raw);
  await click(page,320,260);
  await expect.poll(()=>page.evaluate(()=>window.shelterSnapshot()?.protected)).toBe(true);
  expect(await page.evaluate(()=>window.interactionSnapshot()!.inventory)).toEqual(saved.inventory);
  await page.keyboard.press('Escape');
  await expect.poll(()=>active(page)).toEqual(['MenuScene']);
  await start(page);
  expect(await page.evaluate(()=>window.interactionSnapshot()!.inventory.stacks)).toEqual([]);
  expect(await page.evaluate(()=>window.radioSnapshot()!.narrative.discoveredTransmissionIds)).toEqual([]);
  expect(await page.evaluate(()=>window.interactionSnapshot()!.pickupIds)).toContain('residence-food');
  expect(await slot(page)).toBe(raw);
  expect(await page.locator('canvas').count()).toBe(1);
  expect(await page.evaluate(()=>window.lifecycleSnapshot().peakActive)).toBe(1);
  expect(failures).toEqual([]);
});
test('corrupt and incompatible data disable Continue; delete requires confirmation and leaves unrelated storage',async({page})=>{
  const failures=errors(page);
  await mount(page);
  await page.evaluate(key=>{localStorage.setItem(key,'{broken');localStorage.setItem('other','keep');},SAVE_CONFIG.key);
  await mount(page);
  expect(await ui(page)).toMatchObject({canContinue:false,status:expect.stringContaining('Corrupted')});
  await page.keyboard.press('c');expect(await active(page)).toEqual(['MenuScene']);
  await click(page,124,242);expect((await ui(page)).notice).toContain('Confirm Delete');
  await page.keyboard.press('Escape');expect(await slot(page)).toBe('{broken');
  await click(page,124,242);await click(page,124,242);
  expect(await slot(page)).toBeNull();
  expect(await ui(page)).toMatchObject({canContinue:false,notice:'Checkpoint deleted.'});
  expect(await page.evaluate(()=>localStorage.getItem('other'))).toBe('keep');
  await page.evaluate(key=>localStorage.setItem(key,JSON.stringify({version:99})),SAVE_CONFIG.key);
  await mount(page);
  expect(await ui(page)).toMatchObject({canContinue:false,status:expect.stringContaining('Incompatible')});
  await start(page);
  expect(await slot(page)).toContain('99');
  expect(failures).toEqual([]);
});

test('night checkpoint restores exact initial actor and world state before simulation, repeated loads preserve one runtime',async({page})=>{
  const failures=errors(page);
  await mount(page);
  const saved:GameSave={
    version:1,savedAt:1760000000000,playTimeSeconds:510,
    player:{position:SHELTER_CONFIG.interior,facing:0.25},
    survival:{health:70,hunger:20,thirst:15},
    inventory:{capacity:3,stacks:[{itemId:'water-bottle',quantity:1}]},
    world:{collectedPickupIds:['residence-water','west-battery']},
    enemy:{position:{x:940,y:305},facing:1.2,previousState:'CHASE',patrolIndex:2},
    flashlight:{charge:35,on:true},dayNight:{cycleElapsedMs:510000},shelter:{inside:true},
    radio:{frequencyTick:967,discoveredTransmissionIds:['silence-emergency-001']},
  };
  await page.evaluate(({key,saved})=>localStorage.setItem(key,JSON.stringify(saved)),{key:SAVE_CONFIG.key,saved});
  await mount(page);
  for(let i=0;i<3;i++){
    // Capture the world synchronously at its CREATE event using the fixture's
    // ordinary scene lifecycle. Observe restored state before its first update.
    await page.evaluate(()=>window.captureNextWorldCreate());
    await page.keyboard.press('c');
    await expect.poll(()=>page.evaluate(()=>window.initialRestoredWorld())).not.toBeNull();
    const initial=await page.evaluate(()=>window.initialRestoredWorld()!);
    expect(initial.enemy).toMatchObject({position:saved.enemy.position,facing:saved.enemy.facing,state:'PATROL',patrolIndex:2,velocity:{x:0,y:0}});
    expect(initial.survival).toEqual(saved.survival);
    expect(initial.light).toMatchObject({charge:35,on:true});
    expect(initial.time).toMatchObject({cycleElapsedMs:510000,phase:'NIGHT'});
    expect(initial.play).toEqual(510);
    expect(initial.radio).toMatchObject({open:false,playing:false,powered:false,frequencyMHz:96.7});
    expect(initial.shelter).toMatchObject({protected:true,resting:false});
    expect(initial.player).toMatchObject({x:1110,y:185,vx:0,vy:0});
    expect(await page.locator('canvas').count()).toBe(1);
    await page.keyboard.press('Escape');
    await expect.poll(()=>active(page)).toEqual(['MenuScene']);
  }
  expect(await page.evaluate(()=>window.lifecycleSnapshot().created)).toBe(1);
  expect(failures).toEqual([]);
});
