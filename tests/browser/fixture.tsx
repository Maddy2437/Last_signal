/**
 * Development-only browser fixture. Observe real engine lifecycle calls
 * without adding debug hooks or global state to the application.
 */
import * as Phaser from 'phaser';
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { GameCanvas } from '@/components/GameCanvas';
import { Player } from '@/game/entities/Player';
import { Wanderer, type WandererSnapshot } from '@/game/entities/Wanderer';
import { DayNightSystem, type DayNightSnapshot } from '@/game/systems/DayNightSystem';
import type { FlashlightSnapshot } from '@/game/systems/FlashlightSystem';
import type { AttackSnapshot } from '@/game/systems/EnemyAttackSystem';
import type { Point } from '@/game/config/enemyConfig';
import { SCENE_KEYS } from '@/game/config/sceneKeys';
import { IntroScene } from '@/game/scenes/IntroScene';
import { WorldScene } from '@/game/scenes/WorldScene';
import { ITEM_IDS } from '@/game/config/itemConfig';
import { SURVIVAL_STATS, type SurvivalState } from '@/game/config/survivalConfig';
import type { InventorySnapshot } from '@/game/systems/InventorySystem';
import '@/styles/index.css';

const games: Phaser.Game[] = [];
const sceneEntries: string[] = [];
const worldSteps = new WeakMap<Phaser.Scene, number>();
let captureNext = false;
let initialWorld: InitialWorld | null = null;
type InitialWorld = {
  enemy: ReturnType<WorldScene['getWandererSnapshot']>;
  survival: ReturnType<WorldScene['getSurvivalSnapshot']>;
  light: ReturnType<WorldScene['getFlashlightSnapshot']>;
  time: ReturnType<WorldScene['getTimeSnapshot']>;
  play: number;
  radio: ReturnType<WorldScene['getRadioSnapshot']>;
  shelter: ReturnType<WorldScene['getShelterSnapshot']>;
  player: PlayerSnapshot | null;
};
let created = 0;
let destroyed = 0;
let peakActive = 0;
let manualGame: Phaser.Game | undefined;

const gamePrototype = Phaser.Game.prototype as unknown as {
  boot(this: Phaser.Game): void;
};
const originalBoot = gamePrototype.boot;
gamePrototype.boot = function (this: Phaser.Game): void {
  games.push(this);
  created += 1;
  peakActive = Math.max(peakActive, created - destroyed);
  this.events.once(Phaser.Core.Events.DESTROY, () => {
    destroyed += 1;
  });
  originalBoot.call(this);
};

const systemsPrototype = Phaser.Scenes.Systems.prototype;
const originalStart = systemsPrototype.start;
systemsPrototype.start = function (this: Phaser.Scenes.Systems, data: object): void {
  this.events.once(Phaser.Scenes.Events.CREATE, () => {
    sceneEntries.push(this.settings.key);
    if (this.settings.key === SCENE_KEYS.world) {
      const scene = this.scene;
      if (captureNext && scene instanceof WorldScene) {
        captureNext = false;
        initialWorld = {
          enemy: scene.getWandererSnapshot(), survival: scene.getSurvivalSnapshot(), light: scene.getFlashlightSnapshot(),
          time: scene.getTimeSnapshot(), play: scene.getPlayTimeSeconds(), radio: scene.getRadioSnapshot(),
          shelter: scene.getShelterSnapshot(), player: readPlayer(),
        };
      }
      worldSteps.set(scene, 0);
      const count = (): void => {
        worldSteps.set(scene, (worldSteps.get(scene) ?? 0) + 1);
      };
      scene.physics.world.on(Phaser.Physics.Arcade.Events.WORLD_STEP, count);
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
        scene.physics.world?.off(Phaser.Physics.Arcade.Events.WORLD_STEP, count);
      });
    }
  });
  originalStart.call(this, data);
};

// Count matching adds/removes on the browser targets Phaser uses.
type Listener = EventListenerOrEventListenerObject;
type Entry = { target: EventTarget; type: string; callback: Listener; capture: boolean };
const listeners: Entry[] = [];
const originalAdd = EventTarget.prototype.addEventListener;
const originalRemove = EventTarget.prototype.removeEventListener;
const captureOf = (options?: boolean | EventListenerOptions): boolean =>
  typeof options === 'boolean' ? options : options?.capture ?? false;

EventTarget.prototype.addEventListener = function (
  type: string, callback: Listener | null, options?: boolean | AddEventListenerOptions,
): void {
  originalAdd.call(this, type, callback, options);
  if (!callback || !(this === window || this === document || this instanceof HTMLCanvasElement)) return;
  const capture = captureOf(options);
  if (!listeners.some((entry) => entry.target === this && entry.type === type &&
    entry.callback === callback && entry.capture === capture)) {
    listeners.push({ target: this, type, callback, capture });
  }
};
EventTarget.prototype.removeEventListener = function (
  type: string, callback: Listener | null, options?: boolean | EventListenerOptions,
): void {
  originalRemove.call(this, type, callback, options);
  const index = listeners.findIndex((entry) => entry.target === this && entry.type === type &&
    entry.callback === callback && entry.capture === captureOf(options));
  if (index >= 0) listeners.splice(index, 1);
};

export type LifecycleSnapshot = {
  created: number;
  destroyed: number;
  peakActive: number;
  sceneEntries: string[];
  runningLoops: number;
  listeners: Record<string, number>;
  activeScenes: string[];
};

export type PlayerSnapshot = {
  x: number; y: number; vx: number; vy: number; rotation: number; steps: number;
  body: { left: number; right: number; top: number; bottom: number; width: number; height: number };
  camera: { x: number; y: number; width: number; height: number };
  world: { width: number; height: number };
  solids: { id: string; left: number; right: number; top: number; bottom: number }[];
  dynamicCount: number;
};

function activeWorld() {
  const game = manualGame ?? games.find(game => game.loop.running);
  const scene = game?.scene.getScenes(true).find(scene => scene.sys.settings.key === SCENE_KEYS.world);
  const player = scene?.children.getByName('player');
  if (!game || !scene || !(player instanceof Player)) return undefined;
  return { game, scene, player };
}

function readPlayer(): PlayerSnapshot | null {
  const current = activeWorld();
  if (!current) return null;
  const { scene, player } = current;
  const { body } = player;
  const camera = scene.cameras.main;
  const world = scene.physics.world.bounds;
  return {
    x: player.x, y: player.y, vx: body.velocity.x, vy: body.velocity.y,
    rotation: player.rotation,
    steps: worldSteps.get(scene) ?? 0,
    body: { left: body.left, right: body.right, top: body.top, bottom: body.bottom, width: body.width, height: body.height },
    camera: { x: camera.scrollX, y: camera.scrollY, width: camera.width, height: camera.height },
    world: { width: world.width, height: world.height },
    solids: scene.physics.world.staticBodies.entries.map(body => ({
      id: body.gameObject?.name ?? '',
      left: body.left, right: body.right, top: body.top, bottom: body.bottom,
    })).sort((a, b) => a.id.localeCompare(b.id)),
    dynamicCount: scene.physics.world.bodies.size,
  };
}

export type InteractionSnapshot = {
  inventory: InventorySnapshot;
  pickupIds: string[];
  prompt: string | null;
  feedback: string | null;
  summary: string | null;
  quantities: (string | null)[];
};

function readInteraction(): InteractionSnapshot | null {
  const current = activeWorld();
  if (!current || !(current.scene instanceof WorldScene)) return null;
  const inventory = current.scene.getInventorySnapshot();
  if (!inventory) return null;
  const text = (name: string) => {
    const object = current.scene.children.getByName(name);
    return object instanceof Phaser.GameObjects.Text && object.visible ? object.text : null;
  };
  return {
    inventory,
    pickupIds: current.scene.children.list
      .filter(object => object.active && object.name.startsWith('pickup:'))
      .map(object => object.name.slice(7)).sort(),
    prompt: text('interaction-prompt'),
    feedback: text('collection-feedback'),
    summary: text('inventory-summary'),
    quantities: ITEM_IDS.map(id => text('inventory-count:' + id)),
  };
}

export type SurvivalBrowserSnapshot = {
  state: SurvivalState;
  values: (string | null)[];
  bars: number[];
  warning: string | null;
  gameOverCount: number;
  physicsPaused: boolean;
};

function readSurvival(): SurvivalBrowserSnapshot | null {
  const current = activeWorld();
  if (!current || !(current.scene instanceof WorldScene)) return null;
  const state = current.scene.getSurvivalSnapshot();
  if (!state) return null;
  const text = (name: string) => {
    const object = current.scene.children.getByName(name);
    return object instanceof Phaser.GameObjects.Text && object.visible ? object.text : null;
  };
  return {
    state,
    values: SURVIVAL_STATS.map(stat => text('survival-value:' + stat)),
    bars: SURVIVAL_STATS.map(stat => {
      const object = current.scene.children.getByName('survival-bar:' + stat);
      return object instanceof Phaser.GameObjects.Rectangle ? object.displayWidth : -1;
    }),
    warning: text('survival-warning'),
    gameOverCount: current.scene.children.list.filter(object => object.name === 'game-over-title' && object.active).length,
    physicsPaused: current.scene.physics.world.isPaused,
  };
}

export interface EnemyBrowserSnapshot extends WandererSnapshot {
  readonly count: number;
  readonly body: { left: number; right: number; top: number; bottom: number };
}

function readEnemy(): EnemyBrowserSnapshot | null {
  const current = activeWorld();
  if (!current || !(current.scene instanceof WorldScene)) return null;
  const enemy = current.scene.children.getByName('wanderer');
  const snapshot = current.scene.getWandererSnapshot();
  if (!(enemy instanceof Wanderer) || !snapshot) return null;
  const { body } = enemy;
  return { ...snapshot, count: current.scene.children.list.filter(object => object.name === 'wanderer' && object.active).length,
    body: { left: body.left, right: body.right, top: body.top, bottom: body.bottom } };
}

export interface TimeBrowserSnapshot extends DayNightSnapshot {
  readonly clockText: string;
  readonly phaseText: string;
  readonly alpha: number;
  readonly visible: boolean;
  readonly shadeX: number;
  readonly shadeY: number;
  readonly shadeCount: number;
  readonly clockCount: number;
  readonly objectCount: number;
}

function readTime(): TimeBrowserSnapshot | null {
  const current = activeWorld();
  if (!current || !(current.scene instanceof WorldScene)) return null;
  const time = current.scene.getTimeSnapshot();
  const { children } = current.scene;
  const shade = children.getByName('ambient-darkness');
  const clock = children.getByName('game-clock');
  const phase = children.getByName('game-time-phase');
  if (!time || !(shade instanceof Phaser.GameObjects.Image) ||
      !(clock instanceof Phaser.GameObjects.Text) || !(phase instanceof Phaser.GameObjects.Text)) return null;
  return { ...time, clockText: clock.text, phaseText: phase.text, alpha: shade.alpha,
    visible: shade.visible, shadeX: shade.x, shadeY: shade.y,
    shadeCount: children.list.filter(object => object.name === 'ambient-darkness').length,
    clockCount: children.list.filter(object => object.name === 'game-clock').length, objectCount: children.length };
}

function readFlashlight() {
  const current = activeWorld();
  if (!current || !(current.scene instanceof WorldScene)) return null;
  const state = current.scene.getFlashlightSnapshot();
  const { children } = current.scene;
  const beam = children.getByName('flashlight-beam');
  const shade = children.getByName('ambient-darkness');
  const bar = children.getByName('battery-bar');
  const text = (name: string) => {
    const object = children.getByName(name);
    return object instanceof Phaser.GameObjects.Text ? object.text : null;
  };
  if (!state || !(beam instanceof Phaser.GameObjects.Image) || !(shade instanceof Phaser.GameObjects.Image)
    || !(bar instanceof Phaser.GameObjects.Rectangle)) return null;
  return { ...state, beam: { x: beam.x, y: beam.y, rotation: beam.rotation, alpha: beam.alpha, visible: beam.visible,
    width: beam.displayWidth, height: beam.displayHeight }, shadeKey: shade.texture.key, shadeRotation: shade.rotation,
    beamCount: children.list.filter(object => object.name === 'flashlight-beam').length,
    status: text('flashlight-status'), level: text('battery-level'), warning: text('battery-warning'), barScale: bar.scaleX };
}
export type FlashlightBrowserSnapshot = FlashlightSnapshot & NonNullable<ReturnType<typeof readFlashlight>>;

function readShelter() {
  const current = activeWorld();
  if (!current || !(current.scene instanceof WorldScene)) return null;
  const state = current.scene.getShelterSnapshot();
  if (!state) return null;
  const children = current.scene.children;
  const room = children.getByName('safehouse-room');
  const bar = children.getByName('rest-bar');
  const text = (name: string) => {
    const object = children.getByName(name);
    return object instanceof Phaser.GameObjects.Text ? object.text : null;
  };
  return { ...state, bodyEnabled: current.player.body.enable,
    roomVisible: room instanceof Phaser.GameObjects.Graphics && room.visible,
    entranceCount: children.list.filter(object => object.name === 'safehouse-entrance').length,
    roomCount: children.list.filter(object => object.name === 'safehouse-room').length,
    hudCount: children.list.filter(object => object.name === 'shelter-hud').length,
    status: text('shelter-status'), action: text('shelter-action'), detail: text('shelter-detail'),
    barScale: bar instanceof Phaser.GameObjects.Rectangle ? bar.scaleX : -1 };
}
export type ShelterBrowserSnapshot = NonNullable<ReturnType<typeof readShelter>>;

function readRadio() {
  const current = activeWorld();
  if (!current || !(current.scene instanceof WorldScene)) return null;
  const state = current.scene.getRadioSnapshot();
  const audio = current.scene.getRadioAudioSnapshot();
  if (!state || !audio) return null;
  const children = current.scene.children;
  const text = (name: string) => {
    const object = children.getByName(name);
    return object instanceof Phaser.GameObjects.Text && object.visible ? object.text : null;
  };
  const visible = (name: string): boolean => {
    const obj = children.getByName(name);
    return (obj instanceof Phaser.GameObjects.Graphics || obj instanceof Phaser.GameObjects.Rectangle) && obj.visible;
  };
  return { ...state, audio, hudVisible: visible('radio-hud'), objectVisible: visible('safehouse-radio'),
    objectCount: children.list.filter(obj => obj.name === 'safehouse-radio').length,
    hudCount: children.list.filter(obj => obj.name === 'radio-hud').length,
    totalObjects: children.length, prompt: text('radio-prompt'), clue: text('radio-clue'),
    powerText: text('radio-power'), frequencyText: text('radio-frequency'), signalText: text('radio-signal'),
    statusText: text('radio-status'), titleText: text('radio-title'), messageText: text('radio-message'),
    progressText: text('radio-progress') };
}
export type RadioBrowserSnapshot = NonNullable<ReturnType<typeof readRadio>>;

function readPolish() {
  const scene = games.find(game => game.loop.running)?.scene.getScenes(true)[0];
  const text = (name: string) => {
    const object = scene?.children.getAll().flatMap(child => child instanceof Phaser.GameObjects.Container ? child.getAll() : [child])
      .find(child => child.name === name);
    return object instanceof Phaser.GameObjects.Text ? object.text : null;
  };
  const actor = (name: string) => {
    const sprite = scene?.children.getByName(name);
    return sprite instanceof Phaser.Physics.Arcade.Sprite && sprite.body instanceof Phaser.Physics.Arcade.Body ?
      { key: sprite.texture.key, width: sprite.width, height: sprite.height, bodyWidth: sprite.body.width } : null;
  };
  return { volume: text('settings-volume'), mute: text('settings-mute'),
    credits: scene?.children.getAll().some(child => child instanceof Phaser.GameObjects.Container &&
      child.getAll().some(item => item instanceof Phaser.GameObjects.Text && item.text === 'CREDITS')) ?? false,
    player: actor('player'), enemy: actor('wanderer'),
    audio: scene instanceof WorldScene ? scene.getAudioSnapshot() : undefined };
}

declare global {
  interface Window {
    polishSnapshot(): ReturnType<typeof readPolish>;
    captureNextWorldCreate(): void;
    initialRestoredWorld(): InitialWorld | null;
    campaignSnapshot(): ReturnType<WorldScene['getCampaignSnapshot']> | null;
    saveUiSnapshot(): { prompt: string | null; feedback: string | null; status: string | null; notice: string | null; canContinue: boolean; canLoad: boolean; playTimeSeconds: number | null };
    lifecycleSnapshot(): LifecycleSnapshot;
    playerSnapshot(): PlayerSnapshot | null;
    interactionSnapshot(): InteractionSnapshot | null;
    survivalSnapshot(): SurvivalBrowserSnapshot | null;
    enemySnapshot(): EnemyBrowserSnapshot | null;
    timeSnapshot(): TimeBrowserSnapshot | null;
    flashlightSnapshot(): FlashlightBrowserSnapshot | null;
    shelterSnapshot(): ShelterBrowserSnapshot | null;
    radioSnapshot(): RadioBrowserSnapshot | null;
    placeWandererForShelterTest(position: Point): void;
    flashlightTextureSamples(): { litFront: number; offFront: number; litBehind: number; offBehind: number;
      litBeyond: number; offBeyond: number; litOutsideAngle: number; offOutsideAngle: number };
    advanceClockForTest(deltaMs: number): void;
    attackSnapshot(): (AttackSnapshot & { feedback: string | null; playerTint: boolean }) | null;
    placePlayerForEnemyTest(position: Point): void;
    probeWandererPhysics(position: Point, velocity: Point, frames: number): EnemyBrowserSnapshot | null;
    advanceGameUntil(frameMs: number, maxFrames: number, until: () => boolean): Promise<boolean>;
    advanceGameFrames(frameMs: number, frames: number): { dx: number; dy: number; steps: number; beforeSurvival?: SurvivalState; afterSurvival?: SurvivalState };
  }
}

window.polishSnapshot = readPolish;
window.captureNextWorldCreate = () => { initialWorld = null; captureNext = true; };
window.initialRestoredWorld = () => initialWorld;
window.campaignSnapshot = () => {
  const world = activeWorld()?.scene;
  return world instanceof WorldScene ? world.getCampaignSnapshot() ?? null : null;
};
window.saveUiSnapshot = () => {
  const scene = games.find(game => game.loop.running)?.scene.getScenes(true)[0];
  const text = (name: string) => {
    const object = scene?.children.getByName(name);
    return object instanceof Phaser.GameObjects.Text && object.visible ? object.text : null;
  };
  const enabled = (name: string) => Boolean(scene?.children.getByName(name)?.input?.enabled);
  return { prompt: text('save-prompt'), feedback: text('save-feedback'), status: text('menu-save-status'),
    notice: text('menu-save-notice'), canContinue: enabled('menu-continue'), canLoad: enabled('game-over-load'),
    playTimeSeconds: scene instanceof WorldScene ? scene.getPlayTimeSeconds() : null };
};
window.playerSnapshot = readPlayer;
window.interactionSnapshot = readInteraction;
window.survivalSnapshot = readSurvival;
window.enemySnapshot = readEnemy;
window.timeSnapshot = readTime;
window.flashlightSnapshot = readFlashlight;
window.shelterSnapshot = readShelter;
window.radioSnapshot = readRadio;
window.placeWandererForShelterTest = position => {
  const current = activeWorld();
  const enemy = current?.scene.children.getByName('wanderer');
  if (!(enemy instanceof Wanderer)) throw new Error('No active Wanderer.');
  enemy.body.reset(position.x, position.y);
};
window.flashlightTextureSamples = () => {
  const current = activeWorld();
  if (!current) throw new Error('No active world');
  const sample = (key: string, x: number, y: number) => {
    const texture = current.scene.textures.get(key);
    if (!(texture instanceof Phaser.Textures.CanvasTexture)) throw new Error('Missing canvas lighting texture');
    return texture.getContext().getImageData(texture.width / 2 + x / 4, texture.height / 2 + y / 4, 1, 1).data[3];
  };
  const lit = 'day10-ambient-flashlight';
  const off = 'day9-ambient-darkness';
  return { litFront: sample(lit, 100, 0), offFront: sample(off, 100, 0),
    litBehind: sample(lit, -100, 0), offBehind: sample(off, -100, 0),
    litBeyond: sample(lit, 220, 0), offBeyond: sample(off, 220, 0),
    litOutsideAngle: sample(lit, 80, 80), offOutsideAngle: sample(off, 80, 80) };
};
// Test-only clock acceleration: the next REAL WorldScene simulation update
// drives its genuine DayNightSystem with a controlled delta. Everything else,
// including survival, physics and AI, receives the normal frame delta.
window.advanceClockForTest = deltaMs => {
  const original = DayNightSystem.prototype.advance;
  let applied = false;
  DayNightSystem.prototype.advance = function (this: DayNightSystem) {
    // Waking the loop can synchronously issue one extra frame; advance the
    // requested clock delta once, not twice.
    if (applied) return 0;
    applied = true;
    return original.call(this, deltaMs);
  };
  try {
    window.advanceGameFrames(1000/60, 1);
    if (!applied) throw new Error('The scene did not advance its clock.');
  }
  finally { DayNightSystem.prototype.advance = original; }
};
window.attackSnapshot = () => {
  const current = activeWorld();
  if (!current || !(current.scene instanceof WorldScene)) return null;
  const attack = current.scene.getAttackSnapshot();
  if (!attack) return null;
  const feedback = current.scene.children.getByName('damage-feedback');
  return { ...attack, feedback: feedback instanceof Phaser.GameObjects.Text && feedback.visible ? feedback.text : null,
    playerTint: current.player.isTinted };
};
// Setup only: position the actual player body at a clear scenario location.
// Input, perception, AI, collisions, timers and movement still use real engine steps.
// The regular application has no such hook.
window.placePlayerForEnemyTest = position => {
  const current = activeWorld();
  if (!current) throw new Error('No active player.');
  current.player.body.reset(position.x, position.y);
};

// Native collision probe: for this controlled test only, override commanded
// velocity immediately before physics (after the scene's normal update).
// Arcade's actual collider and world bounds must stop the body.
window.probeWandererPhysics = (position, velocity, frames) => {
  const current = activeWorld();
  const enemy = current?.scene.children.getByName('wanderer');
  if (!current || !(enemy instanceof Wanderer)) throw new Error('No active Wanderer.');
  enemy.body.reset(position.x, position.y);
  const push = () => { enemy.setVelocity(velocity.x, velocity.y); };
  current.scene.events.on(Phaser.Scenes.Events.PRE_UPDATE, push);
  try { window.advanceGameFrames(1000/60, frames); return readEnemy(); }
  finally { current.scene.events.off(Phaser.Scenes.Events.PRE_UPDATE, push); }
};

// Test-only: drive the actual engine with deterministic frame deltas while
// the native loop sleeps, then resume it. Nothing is exposed in production.
window.advanceGameFrames = (frameMs, frames) => {
  const current = activeWorld();
  const before = readPlayer();
  if (!current || !before) throw new Error('No active player to advance.');
  const { game, player, scene } = current;
  const beforeSurvival = scene instanceof WorldScene ? scene.getSurvivalSnapshot() : undefined;
  game.loop.sleep();
  try {
    const now = performance.now();
    for (let i = 1; i <= frames; i++) game.step(now + i * frameMs, frameMs);
    return { dx: player.x - before.x, dy: player.y - before.y, steps: (worldSteps.get(scene) ?? 0) - before.steps,
      beforeSurvival, afterSurvival: scene instanceof WorldScene ? scene.getSurvivalSnapshot() : undefined };
  } finally {
    game.loop.wake();
  }
};

/**
 * Long accelerated scenarios must not sleep/wake the native RAF loop for
 * every simulation frame. TimeStep.wake() itself synchronously ticks and
 * renders, and a tight loop of hundreds of wakes can starve Chromium's
 * compositor. Pause once, execute real Phaser steps, and yield to an actual
 * browser animation frame every eight steps without advancing wall-clock simulation. Resume once, then
 * let real browser input and the native RAF process scene transitions.
 */
window.advanceGameUntil = async (frameMs, maxFrames, until) => {
  const current = activeWorld();
  if (!current || manualGame) throw new Error('No active player or nested deterministic simulation.');
  if (!Number.isFinite(frameMs) || frameMs <= 0 || !Number.isSafeInteger(maxFrames) || maxFrames < 1) {
    throw new Error('Invalid deterministic simulation parameters.');
  }
  const { game } = current;
  game.loop.sleep();
  manualGame = game;
  try {
    const now = performance.now();
    for (let i = 1; i <= maxFrames; i++) {
      game.step(now + i * frameMs, frameMs);
      if (until()) return true;
      // Wait for a genuine compositor frame, not just a zero-delay timer:
      // timers alone did not prevent stalls under parallel browser load.
      // The Phaser loop stays asleep, so only these fixed steps advance.
      if (i % 8 === 0) await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    }
    return false;
  } finally {
    manualGame = undefined;
    game.loop.wake();
  }
};

window.lifecycleSnapshot = () => {
  const counts: Record<string, number> = {};
  for (const entry of listeners) {
    const target = entry.target === window ? 'window' : entry.target === document ? 'document' : 'canvas';
    const key = target + ':' + entry.type;
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return {
    created,
    destroyed,
    peakActive,
    sceneEntries: [...sceneEntries],
    runningLoops: games.filter((game) => game.loop.running).length,
    listeners: counts,
    activeScenes: games
      .filter((game) => game.loop.running)
      .flatMap((game) => game.scene.getScenes(true).map((scene) => scene.sys.settings.key)),
  };
};

declare global {
  interface Window {
    introSnapshot(): ReturnType<IntroScene['getIntroSnapshot']> | null;
    advanceIntroFrames(frameMs: number, frames: number): void;
    introVisualSnapshot(): ReturnType<typeof introVisualSnapshot>;
  }
}
function introVisualSnapshot() {
  const scene = games.find(game => game.loop.running)?.scene.getScenes(true).find(s => s instanceof IntroScene);
  const image = (name: string) => {
    const obj = scene?.children.getByName(name);
    if (obj instanceof Phaser.GameObjects.Image) return { x: obj.x, y: obj.y, width: obj.displayWidth, alpha: obj.alpha, visible: obj.visible, texture: obj.texture.key };
    return null;
  };
  const rect = (name: string) => {
    const obj = scene?.children.getByName(name);
    if (obj instanceof Phaser.GameObjects.Rectangle) return { x: obj.x, y: obj.y, alpha: obj.alpha, visible: obj.visible };
    return null;
  };
  return { backdrop: image('intro-backdrop'), blackout: image('intro-blackout'), wanderer: image('intro-wanderer'), rain: rect('intro-rain:0'), traffic: rect('intro-traffic:0') };
}
window.introVisualSnapshot = introVisualSnapshot;
window.introSnapshot = () => {
  const scene = games.find(game => game.loop.running)?.scene.getScenes(true).find(s => s instanceof IntroScene);
  return scene instanceof IntroScene ? scene.getIntroSnapshot() : null;
};
window.advanceIntroFrames = (frameMs, frames) => {
  const game = games.find(game => game.loop.running);
  if (!game || !game.scene.getScenes(true).some(s => s instanceof IntroScene)) throw new Error('No active intro.');
  game.loop.sleep();
  try {
    const now = performance.now();
    for (let i = 1; i <= frames; i++) game.step(now + i * frameMs, frameMs);
  } finally { game.loop.wake(); }
};

function Fixture() {
  const [mounted, setMounted] = useState(false);
  const [generation, setGeneration] = useState(0);
  return (
    <main className="flex h-dvh w-full flex-col">
      <div className="flex gap-4 p-2">
        <button onClick={() => setMounted(true)}>Mount game</button>
        <button onClick={() => setMounted(false)}>Unmount game</button>
        <button onClick={() => setGeneration(value => value + 1)}>Remount immediately</button>
      </div>
      <div className="min-h-0 flex-1">{mounted && <GameCanvas key={generation} />}</div>
    </main>
  );
}

const root = document.getElementById('root');
if (!root) throw new Error('Missing fixture root.');
createRoot(root).render(<StrictMode><Fixture /></StrictMode>);
