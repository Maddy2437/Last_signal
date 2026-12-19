import { expect, test, type Page } from '@playwright/test';
import { SHELTER_CONFIG } from '../../src/game/config/shelterConfig';
import { RADIO_CONFIG } from '../../src/game/config/radioConfig';

const transmission = RADIO_CONFIG.transmissions[0];
const read = (page: Page) => page.evaluate(() => window.radioSnapshot()!);
const press = async (page: Page, key: string, amount = 1) => {
  for (let i=0;i<amount;i++) await page.keyboard.press(key);
};
async function start(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type()==='error') errors.push(message.text()); });
  page.on('requestfailed', request => errors.push(request.url()));
  page.on('response', response => { if (response.status()>=400) errors.push(response.status()+': '+response.url()); });
  await page.goto('/tests/browser/fixture.html');
  await page.getByRole('button',{name:'Mount game',exact:true}).click();
  await expect.poll(()=>page.evaluate(()=>window.lifecycleSnapshot().activeScenes)).toEqual(['MenuScene']);
  await press(page,'Enter');
  await expect.poll(()=>page.evaluate(()=>window.radioSnapshot()?.open)).toBe(false);
  return errors;
}
async function enter(page:Page) {
  await page.evaluate(entrance=>{window.placePlayerForEnemyTest(entrance);window.advanceGameFrames(1000/60,1);},SHELTER_CONFIG.entrance);
  await press(page,'e');
  await expect.poll(()=>page.evaluate(()=>window.shelterSnapshot()?.protected)).toBe(true);
}
async function openPowered(page:Page) {
  await enter(page);
  await press(page,'q');
  await press(page,'f');
  await expect.poll(async()=> (await read(page)).powered).toBe(true);
}
async function tune(page:Page, tick:number) {
  const current=Math.round((await read(page)).frequencyMHz*10);
  await press(page,tick>=current?'ArrowRight':'ArrowLeft',Math.abs(tick-current));
  await expect.poll(async()=> (await read(page)).frequencyMHz).toBe(tick/10);
}

test('radio reachable only inside, native modal inputs, no flashlight conflict, close/exit restores real movement',async({page})=>{
  const errors=await start(page);
  await press(page,'q');
  expect(await read(page)).toMatchObject({open:false,objectVisible:false,prompt:null,objectCount:1,hudCount:1});
  await enter(page);
  expect(await read(page)).toMatchObject({open:false,objectVisible:true,prompt:'[Q] OPERATE RADIO'});
  await press(page,'f'); // regular flashlight while radio closed
  await press(page,'q');
  expect(await read(page)).toMatchObject({open:true,powered:false,hudVisible:true,powerText:'POWER OFF',frequencyText:'90.0 MHz'});
  const player=await page.evaluate(()=>window.playerSnapshot()!);
  const inventory=await page.evaluate(()=>window.interactionSnapshot()!.inventory);
  await press(page,'f');
  expect(await read(page)).toMatchObject({powered:true,frequencyText:'90.0 MHz',statusText:'STATIC / SEARCHING'});
  expect(await page.evaluate(()=>window.flashlightSnapshot()!.on)).toBe(true);
  await press(page,'e');await press(page,'r');await press(page,'1');await press(page,'q');
  await page.keyboard.down('d');await page.keyboard.down('ArrowRight');
  await page.evaluate(()=>window.advanceGameFrames(1000/60,8));
  await page.keyboard.up('ArrowRight');await page.keyboard.up('d');
  expect(await read(page)).toMatchObject({open:true,frequencyMHz:90.1});
  expect(await page.evaluate(()=>window.shelterSnapshot()!.protected)).toBe(true);
  expect(await page.evaluate(()=>window.playerSnapshot()!)).toMatchObject({x:player.x,y:player.y,vx:0,vy:0});
  expect(await page.evaluate(()=>window.interactionSnapshot()!.inventory)).toEqual(inventory);
  await press(page,'f');
  expect(await read(page)).toMatchObject({open:true,powered:false});
  expect(await page.evaluate(()=>window.flashlightSnapshot()!.on)).toBe(true);
  await press(page,'Escape');
  expect(await read(page)).toMatchObject({open:false,hudVisible:false,prompt:'[Q] OPERATE RADIO'});
  await expect.poll(()=>page.evaluate(()=>window.lifecycleSnapshot().activeScenes)).toEqual(['WorldScene']);
  await press(page,'e');
  await expect.poll(()=>page.evaluate(()=>window.shelterSnapshot()?.protected)).toBe(false);
  // East of the threshold is a solid lamp; head south along the clear approach.
  await page.keyboard.down('s');
  const movement=await page.evaluate(()=>window.advanceGameFrames(1000/60,20));
  await page.keyboard.up('s');
  expect(movement.dy).toBeGreaterThan(20);
  expect(await read(page)).toMatchObject({objectVisible:false,prompt:null});
  expect(errors).toEqual([]);
});

test('native dial strength, genuine Web Audio noise and click graph, eight chunks and persistent clue',async({page})=>{
  const errors=await start(page);
  await openPowered(page);
  await expect.poll(async()=> (await read(page)).audio.status).toBe('running');
  const weak=await read(page);
  expect(weak).toMatchObject({signalStrength:5,signalText:'5% SIG',audio:{contextState:'running',noiseActive:true,clickCount:1}});
  await press(page,'Enter');
  expect(await read(page)).toMatchObject({playing:false,message:'NO LOCK / ADJUST FREQUENCY',clue:null});
  await tune(page,952);
  const moderate=await read(page);
  expect(moderate.signalStrength).toBe(40);
  expect(moderate.audio.noiseGain).toBeLessThan(weak.audio.noiseGain);
  await tune(page,967);
  const strong=await read(page);
  expect(strong).toMatchObject({frequencyText:'96.7 MHz',signalText:'100% SIG',canLock:true,playing:false,clue:null});
  expect(strong.audio.noiseGain).toBeLessThan(moderate.audio.noiseGain);
  await press(page,'Enter');
  expect(await read(page)).toMatchObject({playing:true,titleText:transmission.title,
    messageText:transmission.chunks[0].text,progressText:'1 / 8',clue:'CLUE / SIGNAL LOGGED\nNORTHERN EVAC. ZONE'});
  // Drive real simulation frames to just past each chunk boundary, but leave
  // enough of the next chunk to reliably inspect the actual rendered text.
  for (let i=0;i<transmission.chunks.length-1;i++) {
    await page.evaluate(delta=>window.advanceGameFrames(delta,1),transmission.chunks[i].durationMs+30);
    expect(await read(page)).toMatchObject({playing:true,chunkIndex:i+1,messageText:transmission.chunks[i+1].text});
  }
  await page.evaluate(()=>window.advanceGameFrames(4000,1));
  expect(await read(page)).toMatchObject({complete:true,playing:false,messageText:'End transmission.',progressText:'COMPLETE'});
  await press(page,'Escape');
  expect(await read(page)).toMatchObject({open:false,powered:false,playing:false,audio:{noiseActive:false},
    narrative:{discoveredTransmissionIds:[transmission.id]}});
  await press(page,'q');
  expect(await read(page)).toMatchObject({open:true,powered:false,frequencyMHz:96.7,titleText:'KNOWN TRANSMISSION LOGGED',
    playing:false,narrative:{discoveredTransmissionIds:[transmission.id]}});
  await press(page,'f');await press(page,'Enter');
  expect(await read(page)).toMatchObject({playing:true,message:'KNOWN SIGNAL / PLAYING',chunkIndex:0});
  await press(page,'f');
  expect(await read(page)).toMatchObject({powered:false,playing:false,audio:{noiseActive:false,clickCount:3}});
  expect(errors).toEqual([]);
});

test('rapid distinct DOM taps and controlled held tuning cannot replay or leak into world actions',async({page})=>{
  const errors=await start(page);
  await enter(page);
  const state=await page.evaluate(()=>{
    const tap=(key:string,keyCode:number,code:string)=>{
      for(const type of ['keydown','keyup']) window.dispatchEvent(new KeyboardEvent(type,{key,keyCode,code,bubbles:true}));
    };
    tap('q',81,'KeyQ');tap('f',70,'KeyF');tap('ArrowRight',39,'ArrowRight');
    tap('ArrowRight',39,'ArrowRight');tap('e',69,'KeyE');tap('f',70,'KeyF');
    const poweredOff=window.radioSnapshot()!;
    tap('f',70,'KeyF');tap('Escape',27,'Escape');tap('f',70,'KeyF');
    return {poweredOff,closed:window.radioSnapshot()!,shelter:window.shelterSnapshot()!,light:window.flashlightSnapshot()!};
  });
  expect(state.poweredOff).toMatchObject({open:true,powered:false,frequencyMHz:90.2});
  expect(state.closed).toMatchObject({open:false,powered:false,frequencyMHz:90.2});
  expect(state.shelter.protected).toBe(true);
  expect(state.light.on).toBe(true);
  await press(page,'q');await press(page,'f');
  await page.keyboard.down('ArrowRight');
  await page.keyboard.down('ArrowRight'); // OS repeat ignored
  await page.evaluate(()=>window.advanceGameFrames(1000/60,12));
  expect((await read(page)).frequencyMHz).toBe(90.3);
  await page.evaluate(()=>window.advanceGameFrames(1000/60,40));
  // Observe the held value and release through the native DOM queue in
  // one task. A browser frame between separate evaluate/key-up RPCs can
  // legitimately advance one more step while the key is still held.
  const held=await page.evaluate(()=>{
    const value=window.radioSnapshot()!.frequencyMHz;
    window.dispatchEvent(new KeyboardEvent('keyup',{key:'ArrowRight',keyCode:39,code:'ArrowRight',bubbles:true}));
    return value;
  });
  expect(held).toBeGreaterThan(90.3);
  expect(held).toBeLessThan(91.4);
  await page.keyboard.up('ArrowRight');
  await page.evaluate(()=>window.advanceGameFrames(1000/60,40));
  expect((await read(page)).frequencyMHz).toBe(held);
  expect(errors).toEqual([]);
});

test('survival clock battery and protection advance during radio, death closes it and restart clears discovery',async({page})=>{
  const errors=await start(page);
  await enter(page);await press(page,'f');await press(page,'q');await press(page,'f');
  await tune(page,967);await press(page,'Enter');
  const before=await page.evaluate(()=>({survival:window.survivalSnapshot()!.state,
    clock:window.timeSnapshot()!,light:window.flashlightSnapshot()!}));
  await page.evaluate(()=>{window.placeWandererForShelterTest({x:1110,y:244});window.advanceGameFrames(1000/60,180);});
  const after=await page.evaluate(()=>({survival:window.survivalSnapshot()!.state,
    clock:window.timeSnapshot()!,light:window.flashlightSnapshot()!,enemy:window.enemySnapshot()!,shelter:window.shelterSnapshot()!}));
  const dt=(after.clock.cycleElapsedMs-before.clock.cycleElapsedMs)/1000;
  expect(dt).toBeGreaterThanOrEqual(3);
  expect(after.survival.health).toBe(before.survival.health);
  expect(before.survival.hunger-after.survival.hunger).toBeCloseTo(dt*.15,5);
  expect(before.survival.thirst-after.survival.thirst).toBeCloseTo(dt*.25,5);
  expect(before.light.charge-after.light.charge).toBeCloseTo(dt*.35,5);
  expect(after.shelter.protected).toBe(true);
  expect(after.enemy.visible).toBe(false);
  await page.evaluate(()=>window.advanceGameFrames(1e6,1));
  expect(await read(page)).toMatchObject({ended:true,open:false,powered:false,playing:false,hudVisible:false,audio:{contextState:null,noiseActive:false}});
  expect(await page.evaluate(()=>window.survivalSnapshot()!.gameOverCount)).toBe(1);
  await press(page,'q');await press(page,'f');await press(page,'ArrowRight');
  expect(await read(page)).toMatchObject({ended:true,open:false,powered:false,frequencyMHz:96.7});
  await press(page,'Enter');
  await expect.poll(async()=> (await read(page)).ended).toBe(false);
  expect(await read(page)).toMatchObject({open:false,powered:false,frequencyMHz:90,objectCount:1,hudCount:1,
    narrative:{discoveredTransmissionIds:[]},audio:{contextState:null,noiseActive:false}});
  expect(await page.locator('canvas').count()).toBe(1);
  expect(errors).toEqual([]);
});

test('blocked audio leaves text gameplay functional and repeated open/close does not allocate HUDs',async({page})=>{
  await page.addInitScript(()=>{
    // Deliberately simulate an unavailable Web Audio API only in this case.
    window.AudioContext=class { constructor(){throw new Error('Audio blocked');} } as unknown as typeof AudioContext;
  });
  const errors=await start(page);
  await openPowered(page);
  const initial=await read(page);
  expect(initial.audio.status).toBe('unavailable');
  await tune(page,967);await press(page,'Enter');
  expect(await read(page)).toMatchObject({playing:true,titleText:transmission.title});
  for(let i=0;i<4;i++) {
    await press(page,'Escape');await press(page,'q');await press(page,'f');
    expect(await read(page)).toMatchObject({objectCount:1,hudCount:1,totalObjects:initial.totalObjects,
      powered:true,playing:false,narrative:{discoveredTransmissionIds:[transmission.id]}});
  }
  expect(errors).toEqual([]);
});

test('real audio contexts close on menu transition and React remount, with no duplicate canvases',async({page})=>{
  await page.addInitScript(()=>{
    const Original=window.AudioContext;
    const contexts:AudioContext[]=[];
    window.AudioContext=class extends Original { constructor(){super();contexts.push(this);} };
    Object.defineProperty(window,'radioTestContexts',{get:()=>contexts.map(context=>context.state)});
  });
  const errors=await start(page);
  const states=()=>page.evaluate(()=>Reflect.get(window,'radioTestContexts') as string[]);
  await openPowered(page);
  await expect.poll(states).toEqual(['running']);
  const total=(await read(page)).totalObjects;
  for(let i=0;i<3;i++){
    await press(page,'Escape');await press(page,'q');await press(page,'f');
    expect((await read(page)).totalObjects).toBe(total);
  }
  expect(await states()).toEqual(['running']);
  await press(page,'Escape');await press(page,'Escape');
  await expect.poll(()=>page.evaluate(()=>window.lifecycleSnapshot().activeScenes)).toEqual(['MenuScene']);
  await expect.poll(states).toEqual(['closed']);
  await press(page,'Enter');await expect.poll(async()=> (await read(page))?.frequencyMHz).toBe(90);
  await openPowered(page);
  await expect.poll(states).toEqual(['closed','running']);
  await page.getByRole('button',{name:'Remount immediately'}).click();
  await expect.poll(()=>page.evaluate(()=>window.lifecycleSnapshot().activeScenes)).toEqual(['MenuScene']);
  await expect.poll(states).toEqual(['closed','closed']);
  await expect.poll(()=>page.evaluate(()=>window.lifecycleSnapshot().created)).toBe(2);
  // The clicked HTML remount button retains focus: Enter would activate it
  // again instead of exclusively exercising the canvas' menu input.
  await page.evaluate(()=>{ if(document.activeElement instanceof HTMLElement) document.activeElement.blur(); });
  await press(page,'Enter');
  await expect.poll(async()=> (await read(page))?.objectCount).toBe(1);
  expect((await read(page)).audio.contextState).toBeNull();
  expect((await page.evaluate(()=>window.lifecycleSnapshot())).peakActive).toBe(1);
  expect(await page.locator('canvas').count()).toBe(1);
  expect(errors).toEqual([]);
});
