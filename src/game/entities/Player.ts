import * as Phaser from 'phaser';
import { WORLD_CONFIG } from '@/game/config/worldConfig';
import type { MovementInput } from '@/game/input/MovementInput';
import type { MovementMode } from '@/game/systems/PlayerNoiseSystem';

const PLAYER_TEXTURE = 'day3-player-placeholder';

/** One original procedural top-down placeholder, generated once per game. */
function ensurePlayerTexture(scene: Phaser.Scene): string {
  if (scene.textures.exists(PLAYER_TEXTURE)) return PLAYER_TEXTURE;

  const size = WORLD_CONFIG.player.textureSize;
  const art = scene.make.graphics({ x: 0, y: 0 }, false);
  // Backpack, shoulders and hood. Everything fits within the circular
  // footprint so rotating the visual never extends beyond the physics body.
  art.fillStyle(0x07100e, 0.85).fillCircle(12, 12, 10);
  art.fillStyle(0x33443d).fillRect(8, 14, 8, 6);
  art.fillStyle(0x121b19).fillRect(5, 8, 14, 9);
  art.fillStyle(0x78968a).fillRect(6, 9, 12, 8);
  art.fillStyle(0x536d62).fillRect(6, 14, 12, 3);
  art.fillStyle(0xc0d2ba).fillRect(9, 5, 6, 7);
  art.fillStyle(0x253b35).fillRect(9, 5, 6, 2);
  art.fillStyle(0xe0bc78).fillRect(10, 2, 4, 2);
  art.generateTexture(PLAYER_TEXTURE, size, size);
  art.destroy();
  return PLAYER_TEXTURE;
}

/** Owns the dynamic Arcade sprite, velocity, sprint and last facing direction. */
export class Player extends Phaser.Physics.Arcade.Sprite {
  // add.existing with a dynamic body guarantees this type after construction.
  declare body: Phaser.Physics.Arcade.Body;

  constructor(scene: Phaser.Scene, x: number, y: number, private readonly movement: MovementInput) {
    super(scene, x, y, ensurePlayerTexture(scene));
    scene.add.existing(this);
    scene.physics.add.existing(this);

    this.setName('player');
    // Keep the player visible even at a world edge beneath the small test HUD.
    this.setDepth(20);
    this.setBodySize(WORLD_CONFIG.player.bodySize, WORLD_CONFIG.player.bodySize, true);
    this.body.setAllowGravity(false);
    this.setBounce(0);
    this.setCollideWorldBounds(true);
    this.setVelocity(0, 0);
  }

  /** World angle: the base sprite faces up, while the beam points right. */
  get facingAngle(): number { return this.rotation - Math.PI / 2; }

  /** Access-controlled fixed shelter spot within an otherwise solid building.
   * Body is disabled only inside; exit always resets to the clear threshold. */
  moveToShelter(x: number, y: number, inside: boolean): void {
    this.setVelocity(0, 0);
    this.body.enable = !inside;
    this.body.reset(x, y);
    // reset() uses the rotated display corner, not the axis-aligned Arcade
    // body offset. Recompute the actual body centre even while disabled.
    this.body.updateFromGameObject();
  }

  /** Run before the Arcade world step, not after physics integration. */
  updateMovement(): MovementMode {
    const { x, y, sprint } = this.movement.read();
    const length = Math.hypot(x, y);

    if (length === 0) {
      this.setVelocity(0, 0);
      return 'still';
    }

    const speed = sprint ? WORLD_CONFIG.player.sprintSpeed : WORLD_CONFIG.player.walkSpeed;
    this.setVelocity(x / length * speed, y / length * speed);
    // Base texture faces up. Maintain the last direction when idle.
    this.setRotation(Math.atan2(y, x) + Math.PI / 2);
    return sprint ? 'sprint' : 'walk';
  }
}
