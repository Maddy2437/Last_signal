import { expect, test } from '@playwright/test';
import { SAVE_CONFIG } from '../../src/game/config/saveConfig';
import { SHELTER_CONFIG } from '../../src/game/config/shelterConfig';
import { migrateV1, streetPayload, validateCampaignSave } from '../../src/game/save/CampaignSave';
import { SaveSystem } from '../../src/game/systems/SaveSystem';
import type { GameSave } from '../../src/game/save/SaveState';

const legacy: GameSave={
  version:1,savedAt:1760000000000,playTimeSeconds:510,
  player:{position:SHELTER_CONFIG.interior,facing:0.25},
  survival:{health:70,hunger:20,thirst:15},
  inventory:{capacity:3,stacks:[{itemId:'water-bottle',quantity:1}]},
  world:{collectedPickupIds:['residence-food','residence-water','west-battery']},
  enemy:{position:{x:940,y:305},facing:1.2,previousState:'CHASE',patrolIndex:2},
  flashlight:{charge:35,on:true},dayNight:{cycleElapsedMs:510000},shelter:{inside:true},
  radio:{frequencyTick:967,discoveredTransmissionIds:['silence-emergency-001']},
};
const raw=JSON.stringify(legacy,null,2);
function migrated() {
  const result=migrateV1(legacy);
  if(!result.ok) throw new Error(result.message);
  return result.value;
}
class StorageProbe {
  readonly data=new Map<string,string>([[SAVE_CONFIG.key,raw],['unrelated','keep']]);
  failKey?:string;
  badReadKey?:string;
  getItem(key:string) { return key===this.badReadKey?'invalid':this.data.get(key)??null; }
  setItem(key:string,value:string) { if(key===this.failKey) throw new Error('Quota'); this.data.set(key,value); }
  removeItem(key:string) { this.data.delete(key); }
}
test('legacy migration round-trips every persistent field; inferred facts require actual evidence', () => {
  const result=migrated();
  expect(result.version).toBe(2);
  expect(result.checkpoint).toEqual({area:'street',id:'garage'});
  expect(streetPayload(result)).toEqual(legacy);
  expect(result.campaign).toEqual({area:'street',visited:['street'],status:'active',ending:null,
    facts:['food-collected','water-collected','emergency-signal']});
  expect(validateCampaignSave(JSON.parse(JSON.stringify(result)))).toEqual({ok:true,value:result});
  expect(result.areas.street.collectedPickupIds).not.toBe(legacy.world.collectedPickupIds);
  expect(migrateV1({...legacy,survival:{...legacy.survival,health:0}})).toMatchObject({ok:false,code:'corrupt'});
});

test('legacy read-only migration retains exact bytes, explicit V2 replacement verifies and preserves backup', () => {
  const storage=new StorageProbe();
  const saves=new SaveSystem(()=>storage);
  const value=migrated();
  expect(saves.loadCampaign()).toEqual({ok:true,value});
  expect(storage.data.get(SAVE_CONFIG.key)).toBe(raw);
  expect(storage.data.has(SAVE_CONFIG.legacyBackupKey)).toBe(false);
  expect(saves.save(value)).toEqual({ok:true,value});
  expect(storage.data.get(SAVE_CONFIG.legacyBackupKey)).toBe(raw);
  expect(saves.loadCampaign()).toEqual({ok:true,value});
  const next={...value,savedAt:value.savedAt+1000};
  expect(saves.save(next)).toEqual({ok:true,value:next});
  expect(storage.data.get(SAVE_CONFIG.legacyBackupKey)).toBe(raw);
  expect(saves.delete().ok).toBe(true);
  expect(storage.data).toEqual(new Map([['unrelated','keep']]));
});

test('quota and readback failures during migration never replace prior valid V1 bytes', () => {
  for(const failKey of [SAVE_CONFIG.stagingKey,SAVE_CONFIG.legacyBackupKey,SAVE_CONFIG.key]) {
    const storage=new StorageProbe();
    storage.failKey=failKey;
    const saves=new SaveSystem(()=>storage);
    expect(saves.save(migrated())).toMatchObject({ok:false,code:'storage'});
    expect(storage.data.get(SAVE_CONFIG.key)).toBe(raw);
    expect(storage.data.has(SAVE_CONFIG.stagingKey)).toBe(false);
    expect(saves.loadCampaign()).toEqual({ok:true,value:migrated()});
  }
  for(const badReadKey of [SAVE_CONFIG.stagingKey,SAVE_CONFIG.legacyBackupKey]) {
    const storage=new StorageProbe();
    storage.badReadKey=badReadKey;
    expect(new SaveSystem(()=>storage).save(migrated())).toMatchObject({ok:false,code:'storage'});
    expect(storage.data.get(SAVE_CONFIG.key)).toBe(raw);
    expect(storage.data.has(SAVE_CONFIG.stagingKey)).toBe(false);
  }
});

test('V2 rejects forged facts, unavailable area checkpoints, invalid geometry and inconsistent resource counts', () => {
  const value=migrated();
  const campaign=value.campaign, street=value.areas.street;
  const invalid=[
    {...value,checkpoint:{area:'dead-city',id:'garage'}},
    {...value,checkpoint:{area:'street',id:'unknown'}},
    {...value,areas:{...value.areas,'dead-city':street}},
    {...value,areas:{street:{...street,enemies:{...street.enemies,other:legacy.enemy}}}},
    {...value,campaign:{...campaign,facts:[...campaign.facts,'station-log']}},
    {...value,campaign:{...campaign,facts:['food-collected']}},
    {...value,campaign:{...campaign,facts:[...campaign.facts,'food-collected']}},
    {...value,player:{...value.player,position:{x:0,y:0}}},
    {...value,areas:{street:{...street,enemies:{wanderer:{...legacy.enemy,position:SHELTER_CONFIG.interior}}}}},
    {...value,inventory:{capacity:3,stacks:[{itemId:'water-bottle',quantity:3}]}},
    {...value,areas:{street:{...street,collectedPickupIds:['residence-water','residence-water']}}},
    {...value,dayNight:{cycleElapsedMs:1}},
    {...value,radio:{frequencyTick:967,discoveredTransmissionIds:[]}},
  ];
  const storage=new StorageProbe(),saves=new SaveSystem(()=>storage);
  for(const [i,candidate] of invalid.entries()) {
    expect(validateCampaignSave(candidate),'invalid case '+i).toMatchObject({ok:false,code:'corrupt'});
    expect(saves.save(candidate)).toMatchObject({ok:false,code:'corrupt'});
    expect(storage.data.get(SAVE_CONFIG.key)).toBe(raw);
  }
});
