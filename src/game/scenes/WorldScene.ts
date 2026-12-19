import * as Phaser from 'phaser';
import { WANDERER_CONFIG } from '@/game/config/enemyConfig';
import { EnemyAttackSystem, type AttackSnapshot } from '@/game/systems/EnemyAttackSystem';
import { DayNightSystem, type DayNightSnapshot } from '@/game/systems/DayNightSystem';
import { AmbientLighting } from '@/game/world/AmbientLighting';
import { FlashlightSystem, type FlashlightSnapshot } from '@/game/systems/FlashlightSystem';
import { FlashlightHud } from '@/game/ui/FlashlightHud';
import { TimeHud } from '@/game/ui/TimeHud';
import { WORLD_CONFIG } from '@/game/config/worldConfig';
import { SCENE_KEYS } from '@/game/config/sceneKeys';
import { Player } from '@/game/entities/Player';
import { Wanderer, type WandererSnapshot } from '@/game/entities/Wanderer';
import { PlayerNoiseSystem, type MovementMode } from '@/game/systems/PlayerNoiseSystem';
import { ObstacleGeometry } from '@/game/world/ObstacleGeometry';
import { KeyboardMovementInput } from '@/game/input/KeyboardMovementInput';
import { createStreetEnvironment } from '@/game/world/createStreetEnvironment';
import { createStreetCollisions } from '@/game/world/createStreetCollisions';
import { createSceneButton } from '@/game/scenes/sceneButton';
import { INTERACTION_RADIUS, INVENTORY_CAPACITY, STREET_PICKUPS, ITEM_IDS, ITEM_DEFINITIONS } from '@/game/config/itemConfig';
import { STREET_OBSTACLES } from '@/game/config/streetLayout';
import { InteractionSystem } from '@/game/systems/InteractionSystem';
import { InventorySystem, type InventorySnapshot } from '@/game/systems/InventorySystem';
import { ItemPickup } from '@/game/objects/ItemPickup';
import { InteractionHud } from '@/game/ui/InteractionHud';
import { SurvivalSystem } from '@/game/systems/SurvivalSystem';
import { consumeResource } from '@/game/systems/ResourceConsumption';
import { SurvivalHud } from '@/game/ui/SurvivalHud';
import type { SurvivalState } from '@/game/config/survivalConfig';

export class WorldScene extends Phaser.Scene {
  private inventory?: InventorySystem;
  private survival?: SurvivalSystem;
  private wanderer?: Wanderer;
  private attack?: EnemyAttackSystem;
  private dayNight?: DayNightSystem;
  private flashlight?: FlashlightSystem;

  /** Read-only game-state boundary for future inventory consumers. */
  getInventorySnapshot(): InventorySnapshot | undefined {
    return this.inventory?.snapshot();
  }

  getSurvivalSnapshot(): SurvivalState | undefined {
    return this.survival?.snapshot();
  }

  getWandererSnapshot(): WandererSnapshot | undefined {
    return this.wanderer?.snapshot();
  }

  getAttackSnapshot(): AttackSnapshot | undefined {
    return this.attack?.snapshot();
  }

  getTimeSnapshot(): DayNightSnapshot | undefined {
    return this.dayNight?.snapshot();
  }

  getFlashlightSnapshot(): FlashlightSnapshot | undefined {
    return this.flashlight?.snapshot();
  }

  constructor() {
    super(SCENE_KEYS.world);
  }

  create(): void {
    const { width, height, spawn, camera: cameraConfig } = WORLD_CONFIG;
    const keyboard = this.input.keyboard;
    if (!keyboard) throw new Error('WorldScene requires the keyboard input plugin.');

    this.physics.world.setBounds(0, 0, width, height);
    createStreetEnvironment(this);

    const player = new Player(this, spawn.x, spawn.y, new KeyboardMovementInput(keyboard));
    const geometry = new ObstacleGeometry(STREET_OBSTACLES, width, height);
    const wanderer = new Wanderer(this, geometry);
    this.wanderer = wanderer;
    const dayNight = new DayNightSystem();
    this.dayNight = dayNight;
    const flashlight = new FlashlightSystem();
    this.flashlight = flashlight;
    const flashlightHud = new FlashlightHud(this);
    flashlightHud.update(flashlight);
    const lighting = new AmbientLighting(this, spawn.x, spawn.y);
    const timeHud = new TimeHud(this);
    timeHud.update(dayNight.minuteOfDay, dayNight.phase);
    createStreetCollisions(this, player, wanderer);
    const noise = new PlayerNoiseSystem();
    let simulationTime = 0;
    let movementMode: MovementMode = 'still';
    let beforeMovement = { x: player.body.center.x, y: player.body.center.y };

    let leaving = false;
    const inventory = new InventorySystem(INVENTORY_CAPACITY);
    this.inventory = inventory;
    const survival = new SurvivalSystem();
    this.survival = survival;
    const attack = new EnemyAttackSystem(WANDERER_CONFIG);
    this.attack = attack;
    let playerTintUntil = 0;
    // Reject pickups behind solid footprints even if their centers are in range.
    const interactions = new InteractionSystem(INTERACTION_RADIUS, (from, to) => geometry.clear(from, to));
    for (const placement of STREET_PICKUPS) {
      interactions.register(new ItemPickup(this, placement, inventory, flashlight));
    }
    const interactKey = keyboard.addKey('E', false);
    const hud = new InteractionHud(this, inventory.snapshot());
    const survivalHud = new SurvivalHud(this, survival);
    // Native Key down fires once per press, even for a short tap between
    // frames. Ignore OS repeats (including a repeat after a scene restart).
    const tryInteract = (_key: Phaser.Input.Keyboard.Key, event: KeyboardEvent): void => {
      if (leaving || !survival.alive || event.repeat) return;
      const result = interactions.interact(player.body.center);
      if (result) {
        if (result.status === 'success') {
          hud.updateInventory(inventory.snapshot());
          flashlightHud.update(flashlight);
        }
        hud.showFeedback(result, this.time.now);
      }
    };
    interactKey.on('down', tryInteract);
    const flashlightKey = keyboard.addKey('F', false);
    const toggleFlashlight = (_key: Phaser.Input.Keyboard.Key, event: KeyboardEvent): void => {
      if (leaving || !survival.alive || event.repeat) return;
      flashlight.toggle();
      lighting.update(dayNight.nightFactor, flashlight.on);
      lighting.follow(player.x, player.y, player.facingAngle);
      flashlightHud.update(flashlight);
    };
    flashlightKey.on('down', toggleFlashlight);
    const numberCodes = { 1: Phaser.Input.Keyboard.KeyCodes.ONE,
      2: Phaser.Input.Keyboard.KeyCodes.TWO, 3: Phaser.Input.Keyboard.KeyCodes.THREE } as const;
    const useBindings = ITEM_IDS.map(id => {
      const key = keyboard.addKey(numberCodes[ITEM_DEFINITIONS[id].useKey], false);
      const use = (_key: Phaser.Input.Keyboard.Key, event: KeyboardEvent): void => {
        if (leaving || !survival.alive || event.repeat) return;
        const result = consumeResource(inventory, survival, id);
        if (result.status === 'success') {
          hud.updateInventory(inventory.snapshot());
          survivalHud.update(survival);
        }
        hud.showFeedback(result, this.time.now);
      };
      key.on('down', use);
      return { key, use };
    });
    const updateInteractions = (): void => {
      if (leaving || !survival.alive) return;
      const position = player.body.center;
      lighting.follow(player.x, player.y, player.facingAngle);
      noise.observe(simulationTime, position, movementMode, Math.hypot(position.x-beforeMovement.x, position.y-beforeMovement.y));
      hud.updateTarget(interactions.nearest(position));
      hud.updateFeedback(this.time.now);
    };
    this.events.on(Phaser.Scenes.Events.POST_UPDATE, updateInteractions);
    const camera = this.cameras.main;
    camera.setBounds(0, 0, width, height);
    camera.centerOn(spawn.x, spawn.y);
    // Rounding scroll during lerp can stall several pixels short of the
    // target (Phaser floors each frame). Keep scroll fractional; textures
    // still use nearest-neighbor pixel-art sampling.
    camera.startFollow(player, false, cameraConfig.lerp, cameraConfig.lerp);

    const back = (): void => {
      if (leaving) return;
      leaving = true;
      player.setVelocity(0, 0);
      wanderer.stopMovement();
      attack.disable();
      dayNight.pause();
      flashlight.pause();
      this.scene.start(SCENE_KEYS.menu);
    };
    keyboard.on('keydown-ESC', back);
    const restart = (): void => {
      if (leaving || survival.alive) return;
      leaving = true;
      this.scene.restart();
    };
    const restartKey = keyboard.addKey('ENTER', false);
    const tryRestart = (_key: Phaser.Input.Keyboard.Key, event: KeyboardEvent): void => {
      if (!event.repeat) restart();
    };
    restartKey.on('down', tryRestart);

    // One run-end path, whether elapsed depletion or an enemy hit ends it.
    const endRun = (): void => {
      attack.disable();
      dayNight.pause();
      flashlight.pause();
      lighting.update(dayNight.nightFactor, false);
      flashlightHud.update(flashlight);
      player.setVelocity(0, 0).clearTint();
      wanderer.stopMovement();
      wanderer.setAttackFeedback(false);
      this.physics.world.pause();
      camera.stopFollow();
      hud.updateTarget(undefined);
      hud.clearFeedback();
      survivalHud.clearDamage();
      survivalHud.showGameOver(restart, back);
    };

    // All systems share the simulation clock; no independent damage timers.
    const updatePlayer = (_time: number, delta: number): void => {
      if (leaving || !survival.alive || !Number.isFinite(delta) || delta <= 0) return;
      const activeMs = survival.advance(delta);
      simulationTime += activeMs;
      dayNight.advance(activeMs);
      flashlight.advance(activeMs);
      flashlightHud.update(flashlight);
      const darkness = dayNight.nightFactor;
      lighting.update(darkness, flashlight.on);
      timeHud.update(dayNight.minuteOfDay, dayNight.phase);
      if (!survival.alive) {
        survivalHud.update(survival);
        endRun();
        return;
      }
      beforeMovement = { x: player.body.center.x, y: player.body.center.y };
      movementMode = player.updateMovement();
      wanderer.updateBehaviour(delta, beforeMovement, noise.recent(simulationTime), simulationTime, darkness);
      const enemy = wanderer.snapshot();
      const result = attack.step(simulationTime, { state: enemy.state, enemy: enemy.position,
        player: beforeMovement, visible: enemy.visible, clear: enemy.visible && geometry.clear(enemy.position, beforeMovement) }, survival);
      if (result.active) wanderer.stopMovement();
      wanderer.setAttackFeedback(result.active);
      if (result.hit > 0) {
        player.setTint(0xe4a79b);
        playerTintUntil = simulationTime + 200;
        survivalHud.showDamage(result.hit, simulationTime);
      }
      if (simulationTime >= playerTintUntil && playerTintUntil > 0) {
        player.clearTint();
        playerTintUntil = 0;
      }
      survivalHud.updateDamage(simulationTime);
      survivalHud.update(survival);
      if (!survival.alive) endRun();
    };
    this.events.on(Phaser.Scenes.Events.PRE_UPDATE, updatePlayer);

    // A small camera-fixed control strip for the street blockout.
    this.add.rectangle(0, 0, 640, 38, 0x101513, 0.95)
      .setOrigin(0).setScrollFactor(0).setDepth(10);
    this.add.text(12, 7, 'ABANDONED STREET', {
      color: '#c0d2ba', fontFamily: 'monospace', fontSize: '10px', fontStyle: 'bold',
    }).setScrollFactor(0).setDepth(11);
    this.add.text(12, 20, 'WASD / ARROWS  MOVE   SHIFT  SPRINT   E  INTERACT   F  LIGHT', {
      color: '#9bada1', fontFamily: 'monospace', fontSize: '10px',
    }).setScrollFactor(0).setDepth(11);
    const button = createSceneButton(this, 548, 19, 'MENU / ESC', back);
    button.background.setScrollFactor(0).setDepth(11);
    button.text.setScrollFactor(0).setDepth(12);

    const detach = (): void => {
      this.events.off(Phaser.Scenes.Events.PRE_UPDATE, updatePlayer);
      this.events.off(Phaser.Scenes.Events.POST_UPDATE, updateInteractions);
      interactKey.off('down', tryInteract);
      flashlightKey.off('down', toggleFlashlight);
      restartKey.off('down', tryRestart);
      for (const { key, use } of useBindings) key.off('down', use);
      interactions.clear();
      this.inventory = undefined;
      this.survival = undefined;
      attack.disable();
      this.attack = undefined;
      dayNight.pause();
      flashlight.pause();
      this.dayNight = undefined;
      this.flashlight = undefined;
      this.wanderer = undefined;
      keyboard.off('keydown-ESC', back);
      this.events.off(Phaser.Scenes.Events.SHUTDOWN, detach);
      this.events.off(Phaser.Scenes.Events.DESTROY, detach);
    };
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, detach);
    this.events.once(Phaser.Scenes.Events.DESTROY, detach);
  }
}
