import * as Phaser from 'phaser';
import { WORLD_CONFIG } from '@/game/config/worldConfig';
import type { MovementInput } from '@/game/input/MovementInput';
import type { MovementMode } from '@/game/systems/PlayerNoiseSystem';

import { ActorAnimator, ensureActorArt } from './ActorArt';

/** Owns the dynamic Arcade sprite, velocity, sprint and last facing direction. */
export class Player extends Phaser.Physics.Arcade.Sprite {
  // add.existing with a dynamic body guarantees this type after construction.
  private readonly animator = new ActorAnimator('player');
  animate(delta: number, mode: MovementMode): void { this.animator.update(this, mode === 'still' ? 'idle' : mode, delta); }
  declare body: Phaser.Physics.Arcade.Body;

  constructor(scene: Phaser.Scene, x: number, y: number, private readonly movement: MovementInput) {
    super(scene, x, y, ensureActorArt(scene, 'player'));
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
