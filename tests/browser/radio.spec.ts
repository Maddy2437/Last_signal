import { expect, test } from '@playwright/test';
import { RADIO_CONFIG, RADIO_POSITION } from '../../src/game/config/radioConfig';
import { SHELTER_CONFIG } from '../../src/game/config/shelterConfig';
import { RadioSystem } from '../../src/game/systems/RadioSystem';
import { InteractionSystem } from '../../src/game/systems/InteractionSystem';

const receiver = () => {
  const radio = new RadioSystem();
  radio.open(true, true);
  radio.togglePower();
  return radio;
};
const moveTo = (radio: RadioSystem, tick: number) => {
  const difference = tick - Math.round(radio.snapshot().frequencyMHz * 10);
  for (let i = 0; i < Math.abs(difference); i++) radio.tune(difference > 0 ? 1 : -1);
};
const transmission = RADIO_CONFIG.transmissions[0];
const total = transmission.chunks.reduce((sum, chunk) => sum + chunk.durationMs, 0);

test('initial receiver is closed/off, inside-and-alive gate, explicit power and clean close', () => {
  const radio = new RadioSystem();
  expect(radio.snapshot()).toMatchObject({ open: false, powered: false, frequencyMHz: 90,
    signalStrength: 0, canLock: false, playing: false, narrative: { discoveredTransmissionIds: [] } });
  expect(radio.open(false, true).status).toBe('blocked');
  expect(radio.open(true, false).status).toBe('blocked');
  radio.togglePower(); radio.tune(1);
  expect(radio.open(true, true).status).toBe('success');
  expect(radio.open(true, true).status).toBe('blocked');
  expect(radio.snapshot().powered).toBe(false);
  radio.togglePower();
  expect(radio.snapshot()).toMatchObject({powered:true,signalStrength:5});
  radio.tune(1);
  radio.close(); radio.close();
  expect(radio.snapshot()).toMatchObject({open:false,powered:false,frequencyMHz:90.1,signalStrength:0});
});

test('integer tenth MHz steps and both inclusive tuning limits never drift or wrap', () => {
  const radio = receiver();
  for (let i=0;i<400;i++) radio.tune(-1);
  expect(radio.snapshot().frequencyMHz).toBe(80);
  for (let i=0;i<280;i++) radio.tune(1);
  expect(radio.snapshot().frequencyMHz).toBe(108);
  radio.tune(1);
  expect(radio.snapshot().frequencyMHz).toBe(108);
  moveTo(radio,967);
  expect(radio.snapshot().frequencyMHz).toBe(96.7);
  radio.togglePower(); radio.tune(1);
  expect(radio.snapshot().frequencyMHz).toBe(96.7);
});

test('symmetric monotonic signal strength, floor, strong and inclusive lock ranges', () => {
  const radio = receiver();
  const strengths: number[] = [];
  for (const t of [900, 942, 952, 962, 965, 966, 967]) {
    moveTo(radio,t);
    strengths.push(radio.snapshot().signalStrength);
    expect(radio.snapshot().canLock).toBe(t>=966);
  }
  expect(strengths[0]).toBe(5);
  expect(strengths[1]).toBe(5);
  expect(strengths[3]).toBe(75);
  expect(strengths.at(-1)).toBe(100);
  expect(strengths).toEqual([...strengths].sort((a,b)=>a-b));
  moveTo(radio,968); expect(radio.snapshot()).toMatchObject({canLock:true,signalStrength:95});
  moveTo(radio,969); expect(radio.snapshot().canLock).toBe(false);
  moveTo(radio,972); expect(radio.snapshot().signalStrength).toBe(75);
});

test('incorrect lock cannot reveal narrative; explicit valid lock records one detached discovery', () => {
  const radio = receiver();
  expect(radio.lock()).toBe(false);
  expect(radio.snapshot()).toMatchObject({title:null,chunk:null,playing:false,message:'NO LOCK / ADJUST FREQUENCY'});
  moveTo(radio,967);
  expect(radio.snapshot()).toMatchObject({canLock:true,title:null,chunk:null,narrative:{discoveredTransmissionIds:[]}});
  expect(radio.lock()).toBe(true);
  expect(radio.snapshot()).toMatchObject({title:transmission.title,chunk:transmission.chunks[0].text,playing:true,
    narrative:{discoveredTransmissionIds:[transmission.id]}});
  expect(radio.lock()).toBe(false);
  const detached = radio.snapshot().narrative.discoveredTransmissionIds as string[];
  detached.push('fake');
  expect(radio.snapshot().narrative.discoveredTransmissionIds).toEqual([transmission.id]);
  expect(JSON.parse(JSON.stringify(radio.snapshot().narrative))).toEqual({discoveredTransmissionIds:[transmission.id]});
});

test('all eight chunks in order, invalid deltas ignored, exact completion and explicit replay', () => {
  const radio = receiver(); moveTo(radio,967); radio.lock();
  for (let i=0;i<transmission.chunks.length;i++) {
    const chunk = transmission.chunks[i];
    expect(radio.snapshot()).toMatchObject({playing:true,chunk:chunk.text,chunkIndex:i});
    for (const invalid of [0,-1,NaN,Infinity]) radio.advance(invalid);
    radio.advance(chunk.durationMs-1);
    expect(radio.snapshot().chunkIndex).toBe(i);
    radio.advance(1);
  }
  expect(radio.snapshot()).toMatchObject({playing:false,complete:true,chunk:'End transmission.'});
  radio.advance(1e7);
  expect(radio.snapshot().complete).toBe(true);
  expect(radio.lock()).toBe(true);
  expect(radio.snapshot()).toMatchObject({playing:true,complete:false,chunkIndex:0,
    message:'KNOWN SIGNAL / PLAYING',narrative:{discoveredTransmissionIds:[transmission.id]}});
});

test('playback has equal elapsed 30/60 Hz and large-step state including exact boundaries', () => {
  for (const elapsed of [3500, 9000, total-1000, total, total+5000]) {
    const run=(fps:number) => {
      const radio=receiver();moveTo(radio,967);radio.lock();
      const dt=1000/fps;
      const frames=Math.floor(elapsed/dt+1e-9);
      for(let i=0;i<frames;i++)radio.advance(dt);
      radio.advance(Math.max(0,elapsed-frames*dt));
      return radio.snapshot();
    };
    const single=receiver();moveTo(single,967);single.lock();single.advance(elapsed);
    expect(run(30)).toEqual(single.snapshot());
    expect(run(60)).toEqual(single.snapshot());
  }
});

test('retune, power off, close and death interrupt playback, reopening preserves clue but not playback', () => {
  const radio=receiver();moveTo(radio,967);radio.lock();radio.advance(6000);
  radio.tune(1);
  expect(radio.snapshot()).toMatchObject({playing:false,chunk:null,canLock:true});
  radio.lock(); radio.togglePower();
  expect(radio.snapshot()).toMatchObject({powered:false,playing:false,chunk:null});
  radio.togglePower();radio.lock();radio.close();radio.open(true,true);
  expect(radio.snapshot()).toMatchObject({open:true,powered:false,playing:false,frequencyMHz:96.8,
    narrative:{discoveredTransmissionIds:[transmission.id]}});
  radio.togglePower();expect(radio.snapshot().playing).toBe(false);radio.lock();
  radio.endRun();
  const ended=radio.snapshot();
  expect(ended).toMatchObject({ended:true,open:false,powered:false,playing:false});
  radio.open(true,true);radio.togglePower();radio.tune(1);radio.lock();radio.advance(100000);
  expect(radio.snapshot()).toEqual(ended);
  expect(new RadioSystem().snapshot().narrative.discoveredTransmissionIds).toEqual([]);
});

test('receiver config validation and explicit registry selector respect range and availability', () => {
  expect(()=>new RadioSystem({...RADIO_CONFIG,stepTicks:0})).toThrow();
  expect(()=>new RadioSystem({...RADIO_CONFIG,transmissions:[transmission,transmission]})).toThrow();
  expect(()=>new RadioSystem({...RADIO_CONFIG,transmissions:[{...transmission,chunks:[]}]})).toThrow();
  let available=true, uses=0;
  const registry=new InteractionSystem(44);
  const target={id:'radio',...RADIO_POSITION,get available(){return available;},prompt:'Radio',
    interact:()=>{uses++;return {status:'success' as const,message:'Open'};}};
  registry.register(target);
  registry.register({id:'shelter',...SHELTER_CONFIG.interior,available:true,prompt:'Exit',
    interact:()=>({status:'success',message:'Exit'})});
  const accepts=(obj:{id:string})=>obj.id==='radio';
  expect(registry.nearest(SHELTER_CONFIG.interior)?.id).toBe('shelter');
  expect(registry.interact(SHELTER_CONFIG.interior,accepts)?.message).toBe('Open');
  expect(registry.interact({x:0,y:0},accepts)).toBeUndefined();
  available=false;
  expect(registry.interact(SHELTER_CONFIG.interior,accepts)).toBeUndefined();
  expect(uses).toBe(1);
});
