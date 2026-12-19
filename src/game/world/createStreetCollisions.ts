import type { Scene, Physics } from 'phaser';
import { STREET_OBSTACLES } from '@/game/config/streetLayout';

/** One static group shared by all dynamic street actors. No sprite needed
 * for hitboxes: the baked street texture uses the same rectangle definitions. */
export function createStreetCollisions(scene: Scene, ...actors: Physics.Arcade.Sprite[]): void {
  const solids = scene.physics.add.staticGroup();
  for (const { id, x, y, width, height } of STREET_OBSTACLES) {
    const zone = scene.add.zone(x + width / 2, y + height / 2, width, height).setName(id);
    solids.add(zone);
  }
  for (const actor of actors) scene.physics.add.collider(actor, solids);
  // Arcade Physics owns the bodies/collider; scene shutdown destroys them.
}
