import * as Phaser from 'phaser';
import { WORLD_CONFIG } from '@/game/config/worldConfig';
import { SCENE_KEYS } from '@/game/config/sceneKeys';
import { Player } from '@/game/entities/Player';
import { KeyboardMovementInput } from '@/game/input/KeyboardMovementInput';
import { createStreetEnvironment } from '@/game/world/createStreetEnvironment';
import { createStreetCollisions } from '@/game/world/createStreetCollisions';
import { createSceneButton } from '@/game/scenes/sceneButton';
import { INTERACTION_RADIUS, INVENTORY_CAPACITY, STREET_PICKUPS } from '@/game/config/itemConfig';
import { STREET_OBSTACLES } from '@/game/config/streetLayout';
import { InteractionSystem } from '@/game/systems/InteractionSystem';
import { InventorySystem, type InventorySnapshot } from '@/game/systems/InventorySystem';
import { ItemPickup } from '@/game/objects/ItemPickup';
import { InteractionHud } from '@/game/ui/InteractionHud';

export class WorldScene extends Phaser.Scene {
  private inventory?: InventorySystem;

  /** Read-only game-state boundary for future inventory consumers. */
  getInventorySnapshot(): InventorySnapshot | undefined {
    return this.inventory?.snapshot();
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
    createStreetCollisions(this, player);

    let leaving = false;
    const inventory = new InventorySystem(INVENTORY_CAPACITY);
    this.inventory = inventory;
    // Reject pickups behind solid footprints even if their centers are in range.
    const blockers = STREET_OBSTACLES.map(o => new Phaser.Geom.Rectangle(o.x, o.y, o.width, o.height));
    const sightLine = new Phaser.Geom.Line();
    const interactions = new InteractionSystem(INTERACTION_RADIUS, (from, to) => {
      sightLine.setTo(from.x, from.y, to.x, to.y);
      return !blockers.some(rect => Phaser.Geom.Intersects.LineToRectangle(sightLine, rect));
    });
    for (const placement of STREET_PICKUPS) {
      interactions.register(new ItemPickup(this, placement, inventory));
    }
    const interactKey = keyboard.addKey('E', false);
    const hud = new InteractionHud(this, inventory.snapshot());
    // Native Key down fires once per press, even for a short tap between
    // frames. Ignore OS repeats (including a repeat after a scene restart).
    const tryInteract = (_key: Phaser.Input.Keyboard.Key, event: KeyboardEvent): void => {
      if (leaving || event.repeat) return;
      const result = interactions.interact(player.body.center);
      if (result) {
        if (result.status === 'success') hud.updateInventory(inventory.snapshot());
        hud.showFeedback(result, this.time.now);
      }
    };
    interactKey.on('down', tryInteract);
    const updateInteractions = (): void => {
      if (leaving) return;
      hud.updateTarget(interactions.nearest(player.body.center));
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

    // PRE_UPDATE runs before Arcade Physics integrates velocity in UPDATE.
    const updatePlayer = (): void => player.updateMovement();
    this.events.on(Phaser.Scenes.Events.PRE_UPDATE, updatePlayer);

    const back = (): void => {
      if (leaving) return;
      leaving = true;
      player.setVelocity(0, 0);
      this.scene.start(SCENE_KEYS.menu);
    };
    keyboard.on('keydown-ESC', back);

    // A small camera-fixed control strip for the street blockout.
    this.add.rectangle(0, 0, 640, 38, 0x101513, 0.95)
      .setOrigin(0).setScrollFactor(0).setDepth(10);
    this.add.text(12, 7, 'ABANDONED STREET', {
      color: '#c0d2ba', fontFamily: 'monospace', fontSize: '10px', fontStyle: 'bold',
    }).setScrollFactor(0).setDepth(11);
    this.add.text(12, 20, 'WASD / ARROWS  MOVE   SHIFT  SPRINT   E  INTERACT', {
      color: '#9bada1', fontFamily: 'monospace', fontSize: '10px',
    }).setScrollFactor(0).setDepth(11);
    const button = createSceneButton(this, 548, 19, 'MENU / ESC', back);
    button.background.setScrollFactor(0).setDepth(11);
    button.text.setScrollFactor(0).setDepth(12);

    const detach = (): void => {
      this.events.off(Phaser.Scenes.Events.PRE_UPDATE, updatePlayer);
      this.events.off(Phaser.Scenes.Events.POST_UPDATE, updateInteractions);
      interactKey.off('down', tryInteract);
      interactions.clear();
      this.inventory = undefined;
      keyboard.off('keydown-ESC', back);
      this.events.off(Phaser.Scenes.Events.SHUTDOWN, detach);
      this.events.off(Phaser.Scenes.Events.DESTROY, detach);
    };
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, detach);
    this.events.once(Phaser.Scenes.Events.DESTROY, detach);
  }
}
