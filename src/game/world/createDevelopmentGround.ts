import type { Scene } from 'phaser';
import { WORLD_CONFIG } from '@/game/config/worldConfig';

/** Static procedural test surface; not a tilemap or final environment asset. */
export function createDevelopmentGround(scene: Scene): void {
  const { width, height, spawn } = WORLD_CONFIG;
  const ground = scene.add.graphics();
  ground.fillStyle(0x1b2522).fillRect(0, 0, width, height);

  // Large slab panels with fine seams create clear parallax-free motion cues.
  const panel = 64;
  for (let y = 0; y < height; y += panel) {
    for (let x = 0; x < width; x += panel) {
      const w = Math.min(panel, width - x);
      const h = Math.min(panel, height - y);
      const shade = ((x / panel + y / panel * 3) % 5 === 0) ? 0x202d28 : 0x1d2925;
      ground.fillStyle(shade).fillRect(x + 1, y + 1, w - 1, h - 1);
      if (w > 16 && h > 16) {
        ground.fillStyle(0x2b3933).fillRect(x + 5, y + 5, 2, 2);
      }
    }
  }

  // Main lane markings and a muted center spawn reference.
  ground.lineStyle(1, 0x3c5147, 0.75);
  for (let x = 0; x <= width; x += 128) ground.lineBetween(x, 0, x, height);
  for (let y = 0; y <= height; y += 128) ground.lineBetween(0, y, width, y);
  ground.lineStyle(1, 0x78968a, 0.55).strokeCircle(spawn.x, spawn.y, 34);
  ground.lineStyle(1, 0x78968a, 0.35).strokeRect(spawn.x - 48, spawn.y - 48, 96, 96);

  // A visible perimeter corresponds to the actual physics and camera bounds.
  ground.lineStyle(3, 0x829284, 0.85).strokeRect(2, 2, width - 4, height - 4);
  ground.lineStyle(1, 0x536d62, 0.9).strokeRect(8, 8, width - 16, height - 16);
  for (let x = 16; x < width - 16; x += 32) {
    ground.fillStyle(0x8b7951, 0.7).fillRect(x, 10, 12, 2).fillRect(x, height - 12, 12, 2);
  }
  for (let y = 16; y < height - 16; y += 32) {
    ground.fillStyle(0x8b7951, 0.7).fillRect(10, y, 2, 12).fillRect(width - 12, y, 2, 12);
  }
}
