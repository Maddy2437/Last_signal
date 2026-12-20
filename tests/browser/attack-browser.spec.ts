import { expect, test, type Page } from '@playwright/test';

async function start(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('requestfailed', r => errors.push(r.url()));
  page.on('response', r => { if (r.status() >= 400) errors.push(r.status()+' '+r.url()); });
  await page.goto('/tests/browser/fixture.html');
  await page.getByRole('button',{name:'Mount game',exact:true}).click();
  await expect.poll(() => page.evaluate(() => window.lifecycleSnapshot().activeScenes)).toEqual(['MenuScene']);
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => window.enemySnapshot()?.count)).toBe(1);
  return errors;
}

test('native pursuit, stationary attack, exact hit and cooldown, then escape and resumed pursuit', async ({page}) => {
  const errors = await start(page);
  const windup = await page.evaluate(() => {
    window.placePlayerForEnemyTest({x:870,y:350});
    for(let i=0;i<90;i++) {
      window.advanceGameFrames(1000/60,1);
      const attack = window.attackSnapshot()!;
      if(attack.phase==='windup') return {attack, enemy:window.enemySnapshot()!, health:window.survivalSnapshot()!.state.health};
    }
    throw new Error('No attack');
  });
  expect(windup.enemy.state).toBe('CHASE');
  expect(windup.enemy.velocity).toEqual({x:0,y:0});
  expect(windup.health).toBe(100);
  const hit = await page.evaluate(() => {
    window.advanceGameFrames(1000/60,12);
    return {attack:window.attackSnapshot()!, health:window.survivalSnapshot()!, enemy:window.enemySnapshot()!};
  });
  expect(hit.health.state.health).toBe(85);
  expect(hit.attack.feedback).toBe('HIT -15 HP');
  expect(hit.attack.phase).toBe('recovery');
  expect(hit.enemy.velocity).toEqual({x:0,y:0});
  const cooldown = await page.evaluate(() => {
    window.advanceGameFrames(1000/60,36);
    return {attack:window.attackSnapshot()!, health:window.survivalSnapshot()!};
  });
  expect(cooldown.attack.phase).toBe('cooldown');
  expect(cooldown.attack.feedback).toBeNull();
  expect(cooldown.attack.playerTint).toBe(false);
  expect(cooldown.health.state.health).toBe(85);
  // Move away with real sprint input during cooldown. The live actor
  // must resume chasing rather than continuing to push against the player.
  await page.keyboard.down('Shift'); await page.keyboard.down('a');
  try {
    await page.evaluate(() => window.advanceGameFrames(1000/60,24));
  } finally {
    await page.keyboard.up('a'); await page.keyboard.up('Shift');
  }
  expect((await page.evaluate(() => window.enemySnapshot()))?.velocity.x).toBeLessThan(0);
  expect((await page.evaluate(() => window.attackSnapshot()))?.phase).not.toBe('recovery');
  expect(errors).toEqual([]);
});

test('enemy hits end the run once, freeze systems, and restart resets attacks, feedback and instance counts', async ({page}) => {
  const errors=await start(page);
  const dead=await page.evaluate(async () => {
    window.placePlayerForEnemyTest({x:910,y:350});
    await window.advanceGameUntil(1000/60,1000,()=>window.survivalSnapshot()!.state.health===0);
    return {survival:window.survivalSnapshot()!, enemy:window.enemySnapshot()!, attack:window.attackSnapshot()!, player:window.playerSnapshot()!, inventory:window.interactionSnapshot()!};
  });
  expect(dead.survival.state.health).toBe(0);
  expect(dead.survival.state.hunger).toBeGreaterThan(90);
  expect(dead.survival.state.thirst).toBeGreaterThan(90);
  expect(dead.survival.gameOverCount).toBe(1);
  expect(dead.survival.physicsPaused).toBe(true);
  expect(dead.enemy.velocity).toEqual({x:0,y:0});
  expect(dead.attack.phase).toBe('disabled');
  expect(dead.attack.feedback).toBeNull();
  await page.keyboard.press('e'); await page.keyboard.press('1');
  await page.keyboard.down('d');
  await page.evaluate(()=>window.advanceGameFrames(1000/60,120));
  await page.keyboard.up('d');
  expect(await page.evaluate(()=>window.survivalSnapshot())).toEqual(dead.survival);
  expect(await page.evaluate(()=>window.enemySnapshot())).toEqual(dead.enemy);
  expect(await page.evaluate(()=>window.interactionSnapshot())).toEqual(dead.inventory);
  expect((await page.evaluate(()=>window.playerSnapshot()))?.x).toBe(dead.player.x);
  await page.keyboard.press('Enter');
  await expect.poll(()=>page.evaluate(()=>window.survivalSnapshot()?.state.health)).toBe(100);
  expect((await page.evaluate(()=>window.attackSnapshot()))?.phase).toBe('ready');
  expect((await page.evaluate(()=>window.attackSnapshot()))?.feedback).toBeNull();
  expect((await page.evaluate(()=>window.enemySnapshot()))?.count).toBe(1);
  expect((await page.evaluate(()=>window.lifecycleSnapshot())).created).toBe(1);
  expect(await page.locator('canvas').count()).toBe(1);
  await page.keyboard.press('Escape');
  await expect.poll(()=>page.evaluate(()=>window.attackSnapshot())).toBeNull();
  await expect.poll(()=>page.evaluate(()=>window.lifecycleSnapshot().activeScenes)).toEqual(['MenuScene']);
  expect(await page.evaluate(()=>window.lifecycleSnapshot())).toMatchObject({created:1,peakActive:1,runningLoops:1});
  expect(await page.locator('[data-ui-layer="WorldScene"]').count()).toBe(0);
  // The compositor/native RAF actually recovered: a subsequent ordinary
  // Enter and Escape must each process a fresh Phaser scene transition.
  await page.keyboard.press('Enter');
  await expect.poll(()=>page.evaluate(()=>window.attackSnapshot()?.phase)).toBe('ready');
  await page.keyboard.press('Escape');
  await expect.poll(()=>page.evaluate(()=>window.lifecycleSnapshot().activeScenes)).toEqual(['MenuScene']);
  expect(await page.locator('canvas').count()).toBe(1);
  expect(errors).toEqual([]);
});

test('leaving attack range during a native windup cancels the hit and preserves cooldown', async ({page}) => {
  const errors = await start(page);
  const sample = await page.evaluate(() => {
    window.placePlayerForEnemyTest({x:910,y:350});
    for(let i=0;i<10;i++) {
      window.advanceGameFrames(1000/60,1);
      if(window.attackSnapshot()!.phase==='windup') break;
    }
    const started = window.attackSnapshot()!;
    // Scenario placement in clear road space only; the real attack system
    // must revalidate reach rather than use its old target eligibility.
    window.placePlayerForEnemyTest({x:850,y:350});
    window.advanceGameFrames(1000/60,12);
    return {started, after:window.attackSnapshot()!, health:window.survivalSnapshot()!.state.health, enemy:window.enemySnapshot()!};
  });
  expect(sample.started.phase).toBe('windup');
  expect(sample.after.phase).toBe('cooldown');
  expect(sample.after.readyAt).toBe(sample.started.readyAt);
  expect(sample.health).toBe(100);
  expect(sample.after.feedback).toBeNull();
  expect(sample.enemy.velocity.x).toBeLessThan(0);
  expect(errors).toEqual([]);
});
