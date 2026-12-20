import { expect, test } from '@playwright/test';
import { SaveSystem } from '../../src/game/systems/SaveSystem';
import { validateSave } from '../../src/game/save/saveValidation';
import { captureGameSave } from '../../src/game/save/GameStateSerializer';
import { SAVE_CONFIG } from '../../src/game/config/saveConfig';
import { SHELTER_CONFIG } from '../../src/game/config/shelterConfig';
import { InventorySystem } from '../../src/game/systems/InventorySystem';
import { RadioSystem } from '../../src/game/systems/RadioSystem';
import { EnemyAISystem } from '../../src/game/systems/EnemyAISystem';
import { WANDERER_CONFIG } from '../../src/game/config/enemyConfig';
import type { GameSave } from '../../src/game/save/SaveState';

function checkpoint(): GameSave {
  return captureGameSave({
    playTimeMs: 510000, player: { position: SHELTER_CONFIG.interior, facing: -Math.PI/2 },
    survival: { health: 75, hunger: 23, thirst: 16 },
    inventory: { capacity: 3, stacks: [{ itemId: 'water-bottle', quantity: 1 }] },
    world: { collectedPickupIds: ['residence-food', 'residence-water', 'west-battery'] },
    enemy: { position: { x: 940, y: 310 }, facing: 9, state: 'CHASE', patrolIndex: 2 },
    flashlight: { charge: 24, on: true }, dayNight: { cycleElapsedMs: 510000 },
    shelter: { inside: true },
    radio: { frequencyMHz: 96.7, narrative: { discoveredTransmissionIds: ['silence-emergency-001'] } },
  }, 1760000000000);
}
class MemoryStorage {
  readonly values = new Map<string, string>();
  failKey?: string;
  badRead = false;
  getItem(key: string): string | null {
    return this.badRead && key === SAVE_CONFIG.stagingKey ? 'bad' : this.values.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    if (this.failKey === key) throw new Error('Quota exceeded');
    this.values.set(key, value);
  }
  removeItem(key: string): void { this.values.delete(key); }
}
test('versioned checkpoint round-trips every persistent field and contains only plain data', () => {
  const value = checkpoint();
  const memory = new MemoryStorage();
  const saves = new SaveSystem(() => memory);
  expect(saves.load()).toMatchObject({ok:false,code:'missing'});
  expect(saves.hasSave()).toBe(false);
  expect(saves.save(value)).toEqual({ok:true,value});
  expect(JSON.parse(memory.getItem(SAVE_CONFIG.key)!)).toEqual(value);
  expect(saves.load()).toEqual({ok:true,value});
  expect(saves.hasSave()).toBe(true);
  expect(memory.getItem(SAVE_CONFIG.stagingKey)).toBeNull();
  expect(value.enemy.facing).toBeCloseTo(Math.atan2(Math.sin(9), Math.cos(9)), 10);
  const read = saves.load();
  if (!read.ok) throw new Error(read.message);
  expect(read.value.inventory.stacks).not.toBe(value.inventory.stacks);
  expect(read.value.radio.discoveredTransmissionIds).toEqual(['silence-emergency-001']);
  expect(read.value.playTimeSeconds).toBe(510);
});

test('replacement and confirmed storage deletion preserve unrelated keys and ignore orphan staging', () => {
  const storage = new MemoryStorage();
  const saves = new SaveSystem(()=>storage);
  storage.setItem('unrelated','keep');
  storage.setItem(SAVE_CONFIG.stagingKey, JSON.stringify(checkpoint()));
  expect(saves.hasSave()).toBe(false);
  expect(saves.save(checkpoint()).ok).toBe(true);
  const next = {...checkpoint(), savedAt:1760000001000};
  expect(saves.save(next).ok).toBe(true);
  expect(saves.load()).toEqual({ok:true,value:next});
  expect(saves.delete().ok).toBe(true);
  expect(saves.hasSave()).toBe(false);
  expect(storage.values).toEqual(new Map([['unrelated','keep']]));
});

test('quota failure at staging or commit and failed readback retain exact previous checkpoint', () => {
  const storage = new MemoryStorage();
  const saves = new SaveSystem(()=>storage);
  expect(saves.save(checkpoint()).ok).toBe(true);
  const previous = storage.getItem(SAVE_CONFIG.key);
  for (const key of [SAVE_CONFIG.stagingKey,SAVE_CONFIG.key]) {
    storage.failKey=key;
    expect(saves.save({...checkpoint(),savedAt:1760000001000})).toMatchObject({ok:false,code:'storage'});
    expect(storage.getItem(SAVE_CONFIG.key)).toBe(previous);
    expect(storage.getItem(SAVE_CONFIG.stagingKey)).toBeNull();
  }
  storage.failKey=undefined; storage.badRead=true;
  expect(saves.save(checkpoint()).ok).toBe(false);
  expect(storage.getItem(SAVE_CONFIG.key)).toBe(previous);
  expect(storage.values.has(SAVE_CONFIG.stagingKey)).toBe(false);
  expect(saves.save({...checkpoint(), survival:{health:0,hunger:5,thirst:5}}).ok).toBe(false);
  expect(storage.getItem(SAVE_CONFIG.key)).toBe(previous);
});

test('unavailable storage, corrupt JSON, unsupported schema and invalid deletion are recoverable', () => {
  const denied = new SaveSystem(()=>{throw new Error('Storage denied');});
  expect(denied.load()).toMatchObject({ok:false,code:'storage'});
  expect(denied.save(checkpoint())).toMatchObject({ok:false,code:'storage'});
  expect(denied.delete()).toMatchObject({ok:false,code:'storage'});
  const memory = new MemoryStorage();
  const saves = new SaveSystem(()=>memory);
  for (const data of ['', '{', 'null', '{}', 'x'.repeat(SAVE_CONFIG.maxChars+1)]) {
    memory.setItem(SAVE_CONFIG.key,data);
    expect(saves.load()).toMatchObject({ok:false,code:'corrupt'});
    expect(memory.getItem(SAVE_CONFIG.key)).toBe(data);
  }
  memory.setItem(SAVE_CONFIG.key,JSON.stringify({...checkpoint(),version:2}));
  expect(saves.load()).toMatchObject({ok:false,code:'corrupt'});
  memory.setItem(SAVE_CONFIG.key,JSON.stringify({...checkpoint(),version:3}));
  expect(saves.load()).toMatchObject({ok:false,code:'version'});
  expect(saves.hasSave()).toBe(false);
});

test('validation rejects invalid and inconsistent numeric, positional, inventory, enemy, lighting and narrative values',()=>{
  const valid=checkpoint();
  const invalid: unknown[]=[
    {...valid,savedAt:NaN}, {...valid,playTimeSeconds:-1}, {...valid,playTimeSeconds:Infinity},
    {...valid,player:{position:{x:0,y:0},facing:0}}, {...valid,player:{...valid.player,facing:99}},
    {...valid,shelter:{inside:false}}, {...valid,survival:{health:0,hunger:100,thirst:100}},
    {...valid,survival:{health:110,hunger:0,thirst:0}}, {...valid,survival:{health:1,hunger:-1,thirst:0}},
    {...valid,survival:{health:1,hunger:1,thirst:NaN}},
    {...valid,inventory:{capacity:3,stacks:[{itemId:'unknown',quantity:1}]}},
    {...valid,inventory:{capacity:3,stacks:[{itemId:'water-bottle',quantity:1.5}]}},
    {...valid,inventory:{capacity:3,stacks:[{itemId:'water-bottle',quantity:3}]}},
    {...valid,inventory:{capacity:4,stacks:[]}},
    {...valid,world:{collectedPickupIds:[]}},
    {...valid,world:{collectedPickupIds:['residence-water','residence-water']}},
    {...valid,world:{collectedPickupIds:['not-an-id']}},
    {...valid,enemy:{...valid.enemy,previousState:'ATTACK'}},
    {...valid,enemy:{...valid.enemy,patrolIndex:4}},
    {...valid,enemy:{...valid.enemy,position:SHELTER_CONFIG.interior}},
    {...valid,flashlight:{charge:101,on:false}}, {...valid,flashlight:{charge:0,on:true}},
    {...valid,dayNight:{cycleElapsedMs:720000}}, {...valid,dayNight:{cycleElapsedMs:500000}},
    {...valid,radio:{frequencyTick:967.1,discoveredTransmissionIds:[]}},
    {...valid,radio:{frequencyTick:967,discoveredTransmissionIds:['unknown']}},
  ];
  for(const [i,value] of invalid.entries()) expect(validateSave(value), 'invalid case '+i).toMatchObject({ok:false,code:'corrupt'});
});

test('restoration constructors preserve stack order and radio progress, normalize enemy to safe patrol',()=>{
  const inventory=new InventorySystem(3,[{itemId:'canned-food',quantity:1},{itemId:'water-bottle',quantity:2},{itemId:'canned-food',quantity:1}]);
  expect(inventory.snapshot().stacks.map(s=>s.quantity)).toEqual([1,2,1]);
  const radio=new RadioSystem(undefined,checkpoint().radio);
  expect(radio.snapshot()).toMatchObject({open:false,powered:false,playing:false,frequencyMHz:96.7,narrative:{discoveredTransmissionIds:['silence-emergency-001']}});
  const enemy=new EnemyAISystem(WANDERER_CONFIG);
  enemy.step(16,{position:{x:940,y:310},visiblePlayer:{x:900,y:310}});
  enemy.recoverPatrol(2);
  expect(enemy.snapshot()).toMatchObject({state:'PATROL',patrolIndex:2,waiting:false,lastKnown:undefined,suspicious:undefined});
});
