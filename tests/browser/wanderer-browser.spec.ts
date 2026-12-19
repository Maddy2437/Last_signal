import { expect, test, type Page } from '@playwright/test';
import type { EnemyBrowserSnapshot } from './fixture';
import { WANDERER_CONFIG as config } from '../../src/game/config/enemyConfig';
import { STREET_OBSTACLES } from '../../src/game/config/streetLayout';
import { WORLD_CONFIG } from '../../src/game/config/worldConfig';

async function start(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', m => { if(m.type()==='error') errors.push(m.text()); });
  page.on('requestfailed', r => errors.push(r.url()));
  page.on('response', r => { if (r.status() >= 400) errors.push(r.status()+' '+r.url()); });
  await page.goto('/tests/browser/fixture.html');
  await page.getByRole('button',{name:'Mount game',exact:true}).click();
  await expect.poll(() => page.evaluate(() => window.lifecycleSnapshot().activeScenes)).toEqual(['MenuScene']);
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => window.enemySnapshot()?.count)).toBe(1);
  return errors;
}

async function enemy(page: Page) {
  const read = await page.evaluate(() => window.enemySnapshot());
  if (!read) throw new Error('Wanderer is not active.');
  return read;
}

async function frames(page: Page, count: number) {
  await page.evaluate(n => window.advanceGameFrames(1000/60,n),count);
  return enemy(page);
}
async function place(page: Page, x: number, y: number) {
  await page.evaluate(point => window.placePlayerForEnemyTest(point), {x,y});
}
function clearBody(snapshot: EnemyBrowserSnapshot) {
  const b = snapshot.body;
  expect(b.left).toBeGreaterThanOrEqual(-0.01);
  expect(b.top).toBeGreaterThanOrEqual(-0.01);
  expect(b.right).toBeLessThanOrEqual(WORLD_CONFIG.width+0.01);
  expect(b.bottom).toBeLessThanOrEqual(WORLD_CONFIG.height+0.01);
  for (const o of STREET_OBSTACLES) {
    expect(b.right<=o.x+0.01 || b.left>=o.x+o.width-0.01 || b.bottom<=o.y+0.01 || b.top>=o.y+o.height-0.01,
      'overlap with '+o.id).toBe(true);
  }
}

test('real Wanderer patrols to a waypoint, pauses, then resumes with one body and no overlap', async ({page}) => {
  const errors = await start(page);
  const initial = await enemy(page);
  expect(initial.position.x).toBeCloseTo(config.patrol[0].x, 0);
  expect(initial.position.y).toBeCloseTo(config.patrol[0].y, 0);
  expect(initial.state).toBe('IDLE');
  expect(initial.velocity).toEqual({x:0,y:0});
  expect((await page.evaluate(()=>window.playerSnapshot()))?.dynamicCount).toBe(2);
  let reached = false, resumed = false;
  for (let i=0;i<24;i++) {
    const sample = await frames(page,15);
    clearBody(sample);
    if(sample.state==='IDLE' && sample.patrolIndex===2) {
      reached = true;
      expect(sample.velocity).toEqual({x:0,y:0});
      expect(Math.hypot(sample.position.x-config.patrol[1].x,sample.position.y-config.patrol[1].y)).toBeLessThanOrEqual(config.arrivalRadius+1);
    }
    if (reached && sample.state==='PATROL' && sample.patrolIndex===2) {
      resumed = true;
      expect(sample.velocity.x).toBeGreaterThan(0);
      break;
    }
  }
  expect(reached).toBe(true);
  expect(resumed).toBe(true);
  expect(errors).toEqual([]);
});

test('confirmed sight chases, a car blocks the hidden player, and SEARCH uses only the last visible position', async ({page}) => {
  const errors = await start(page);
  // Position setup only; all subsequent decisions use the real physics scene.
  await place(page,870,350);
  await expect.poll(async()=> (await enemy(page)).state).toBe('CHASE');
  expect((await enemy(page)).visible).toBe(true);
  const first = await enemy(page);
  await page.keyboard.down('a');
  await frames(page,12);
  await page.keyboard.up('a');
  const chased = await enemy(page);
  expect(chased.position.x).toBeLessThan(first.position.x);
  expect(chased.lastKnown).toBeTruthy();
  // The actual solid east car separates the two clear actor positions.
  await place(page,870,450);
  const hidden = await frames(page,2);
  expect(hidden.visible).toBe(false);
  expect(hidden.lastKnown!.y).toBeCloseTo(350,0);
  const known = hidden.lastKnown;
  let searched=false, returned=false;
  for(let i=0;i<32;i++){
    const sample=await frames(page,15);
    clearBody(sample);
    if(sample.state==='SEARCH'){
      searched=true;
      expect(sample.lastKnown).toEqual(known);
      expect(sample.target===undefined || sample.target.y<400).toBe(true);
    }
    if(searched && sample.state==='PATROL'){returned=true;break;}
  }
  expect(searched).toBe(true);
  expect(returned).toBe(true);
  expect(errors).toEqual([]);
});

test('real sprint movement behind the car generates sound-only investigation and an obstacle bypass', async ({page}) => {
  const errors = await start(page);
  await place(page,870,450);
  const still = await frames(page,2);
  expect(still.state).not.toBe('CHASE');
  expect(still.visible).toBe(false);
  await page.keyboard.down('Shift');
  await page.keyboard.down('a');
  let heard=false;
  try {
    for(let i=0;i<6;i++){
      const sample=await frames(page,3);
      if(sample.state==='INVESTIGATE'){
        heard=true;
        expect(sample.visible).toBe(false);
        expect(sample.suspicious!.y).toBeGreaterThan(420);
        break;
      }
    }
  } finally {
    await page.keyboard.up('a');await page.keyboard.up('Shift');
  }
  expect(heard).toBe(true);
  let movedSouth = false;
  let passedCar = false;
  for(let i=0;i<36;i++){
    const sample=await frames(page,15);
    clearBody(sample);
    if(sample.position.y>still.position.y+15) movedSouth=true;
    if(sample.position.y>430){passedCar=true;break;}
  }
  expect(movedSouth).toBe(true);
  expect(passedCar).toBe(true);
  expect(errors).toEqual([]);
});

test('run end freezes the real enemy and restart creates one fresh Wanderer', async ({page}) => {
  const errors=await start(page);
  await frames(page,90);
  await page.evaluate(()=>window.advanceGameFrames(450_000,1));
  const dead=await enemy(page);
  expect(dead.velocity).toEqual({x:0,y:0});
  expect((await page.evaluate(()=>window.survivalSnapshot()))?.state.health).toBe(0);
  expect(await frames(page,180)).toEqual(dead);
  await page.keyboard.press('Enter');
  await expect.poll(()=>page.evaluate(()=>window.survivalSnapshot()?.state.health)).toBe(100);
  const fresh=await enemy(page);
  expect(fresh.count).toBe(1);
  expect(fresh.state).toBe('IDLE');
  expect(fresh.position.x).toBeCloseTo(config.patrol[0].x,0);
  expect(fresh.position.y).toBeCloseTo(config.patrol[0].y,0);
  expect((await page.evaluate(()=>window.playerSnapshot()))?.dynamicCount).toBe(2);
  await page.keyboard.press('Escape');
  await expect.poll(()=>page.evaluate(()=>window.enemySnapshot())).toBeNull();
  await page.keyboard.press('Enter');
  await expect.poll(()=>page.evaluate(()=>window.enemySnapshot()?.count)).toBe(1);
  expect((await page.evaluate(()=>window.lifecycleSnapshot())).created).toBe(1);
  expect(errors).toEqual([]);
});

test('real keyboard approach triggers detection; patrol displacement agrees at 30 and 60 Hz', async ({page}) => {
  const errors=await start(page);
  // Compare actual position changes while the actor is in the middle of
  // its straight first patrol leg, before reaching a waypoint.
  await expect.poll(async()=> (await enemy(page)).state).toBe('PATROL');
  const motion=await page.evaluate(()=>{
    const samples=[];
    for(const [dt,count] of [[1000/30,9],[1000/60,18]]){
      const before=window.enemySnapshot()!;
      const beforeSteps=window.playerSnapshot()!.steps;
      window.advanceGameFrames(dt,count);
      const after=window.enemySnapshot()!;
      samples.push({distance:Math.hypot(after.position.x-before.position.x,after.position.y-before.position.y),
        state:after.state,steps:window.playerSnapshot()!.steps-beforeSteps});
    }
    return samples;
  });
  for(const sample of motion){
    expect(sample.state).toBe('PATROL');
    // Arcade carries a fractional fixed-step remainder across render frames.
    // Compare the distance per actual native physics step, allowing one
    // extra or missing step at the boundary of a sampled window.
    expect(Math.abs(sample.steps-18)).toBeLessThanOrEqual(1);
    expect(sample.distance).toBeCloseTo(config.patrolSpeed*sample.steps/60,4);
  }
  expect(Math.abs(motion[0].distance-motion[1].distance)).toBeLessThanOrEqual(config.patrolSpeed/60+0.001);
  // No placement hook: move from the original player spawn toward the east
  // patrol through the clear center lane with actual keys.
  let chased=false;
  await page.keyboard.down('Shift');
  await page.keyboard.down('d');
  try {
    for(let i=0;i<16;i++){
      const sample=await frames(page,9);
      clearBody(sample);
      if(sample.state==='CHASE'&&sample.visible){chased=true;break;}
    }
  } finally {
    await page.keyboard.up('d');await page.keyboard.up('Shift');
  }
  expect(chased).toBe(true);
  expect(errors).toEqual([]);
});

test('native Arcade contacts block the Wanderer at a car and the world edge; patrol recovers from contact', async ({page}) => {
  const errors=await start(page);
  const contact=await page.evaluate(()=>window.probeWandererPhysics({x:870,y:366},{x:0,y:124},30));
  if(!contact) throw new Error('No collision sample');
  expect(contact.body.bottom).toBeCloseTo(388,1);
  clearBody(contact);
  let recovered=false;
  for(let i=0;i<20;i++){
    const sample=await frames(page,15);
    clearBody(sample);
    if(Math.hypot(sample.position.x-contact.position.x,sample.position.y-contact.position.y)>12){recovered=true;break;}
  }
  expect(recovered).toBe(true);
  const edge=await page.evaluate(()=>window.probeWandererPhysics({x:1253,y:360},{x:124,y:0},30));
  if(!edge) throw new Error('No boundary sample');
  expect(edge.body.right).toBeCloseTo(1280,1);
  clearBody(edge);
  expect(errors).toEqual([]);
});
