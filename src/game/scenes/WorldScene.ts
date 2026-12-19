import * as Phaser from 'phaser';
import { WORLD_CONFIG } from '@/game/config/worldConfig';
import { SCENE_KEYS } from '@/game/config/sceneKeys';
import { Player } from '@/game/entities/Player';
import { KeyboardMovementInput } from '@/game/input/KeyboardMovementInput';
import { createStreetEnvironment } from '@/game/world/createStreetEnvironment';
import { createStreetCollisions } from '@/game/world/createStreetCollisions';
import { createSceneButton } from '@/game/scenes/sceneButton';

export class WorldScene extends Phaser.Scene {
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

    let leaving = false;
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
    this.add.text(12, 20, 'WASD / ARROWS   MOVE     SHIFT   SPRINT', {
      color: '#9bada1', fontFamily: 'monospace', fontSize: '10px',
    }).setScrollFactor(0).setDepth(11);
    const button = createSceneButton(this, 548, 19, 'MENU / ESC', back);
    button.background.setScrollFactor(0).setDepth(11);
    button.text.setScrollFactor(0).setDepth(12);

    const detach = (): void => {
      this.events.off(Phaser.Scenes.Events.PRE_UPDATE, updatePlayer);
      keyboard.off('keydown-ESC', back);
      this.events.off(Phaser.Scenes.Events.SHUTDOWN, detach);
      this.events.off(Phaser.Scenes.Events.DESTROY, detach);
    };
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, detach);
    this.events.once(Phaser.Scenes.Events.DESTROY, detach);
  }
}
