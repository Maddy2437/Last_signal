import type { GameObjects, Scene } from 'phaser';
import { AMBIENT_LIGHT_CONFIG as config } from '@/game/config/dayNightConfig';

const TEXTURE_KEY = 'day9-ambient-darkness';

/** One game-cached canvas texture and one scene-owned image, never a per-frame draw. */
export class AmbientLighting {
  private readonly shade: GameObjects.Image;

  constructor(scene: Scene, x: number, y: number) {
    if (!scene.textures.exists(TEXTURE_KEY)) {
      const texture = scene.textures.createCanvas(TEXTURE_KEY, config.textureSize, config.textureSize);
      if (!texture) throw new Error('Could not create ambient lighting texture.');
      const context = texture.getContext();
      const center = config.textureSize/2;
      const ratio = config.textureSize/config.worldSize;
      const gradient = context.createRadialGradient(center, center, config.innerRadius*ratio,
        center, center, config.outerRadius*ratio);
      gradient.addColorStop(0, 'rgba('+config.color+', '+config.nearOpacity+')');
      gradient.addColorStop(1, 'rgba('+config.color+', '+config.farOpacity+')');
      context.fillStyle = gradient;
      context.fillRect(0, 0, config.textureSize, config.textureSize);
      texture.refresh();
    }
    // World-sized image covers the entire viewport even when the camera is
    // clamped at a map edge. HUD and player remain above the darkness.
    this.shade = scene.add.image(x, y, TEXTURE_KEY).setName('ambient-darkness')
      .setDisplaySize(config.worldSize, config.worldSize).setDepth(8).setAlpha(0).setVisible(false);
  }

  update(nightFactor: number): void {
    if (this.shade.alpha !== nightFactor) this.shade.setAlpha(nightFactor).setVisible(nightFactor > 0);
  }

  follow(x: number, y: number): void {
    this.shade.setPosition(x, y);
  }
}
