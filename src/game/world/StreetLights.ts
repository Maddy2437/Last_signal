import type { Scene, GameObjects } from 'phaser';
import { STREET_LAYOUT } from '@/game/config/streetLayout';
import { SHELTER_CONFIG } from '@/game/config/shelterConfig';

const KEY = 'street-lamp-warm-pool';
/** A handful of cached low-intensity pools, no particles or dynamic shaders. */
export class StreetLights {
  private readonly lamps: GameObjects.Image[];
  private readonly interior: GameObjects.Image;
  constructor(scene: Scene) {
    if (!scene.textures.exists(KEY)) {
      const size = 48;
      const texture = scene.textures.createCanvas(KEY, size, size);
      if (!texture) throw new Error('Could not create lamp texture');
      const ctx = texture.getContext(), gradient = ctx.createRadialGradient(24, 24, 2, 24, 24, 24);
      gradient.addColorStop(0, 'rgba(221,170,100,0.68)');
      gradient.addColorStop(0.4, 'rgba(192,141,77,0.27)');
      gradient.addColorStop(1, 'rgba(151,111,66,0)');
      ctx.fillStyle = gradient; ctx.fillRect(0, 0, size, size); texture.refresh();
    }
    this.lamps = STREET_LAYOUT.props.filter(p => p.id === 'north-lamp-1' || p.id === 'south-lamp-2' || p.id === 'north-lamp-3')
      .map(p => scene.add.image(p.x + 7, p.y + (p.y < 288 ? -12 : 17), KEY).setDisplaySize(100, 100).setDepth(9).setAlpha(0));
    this.interior = scene.add.image(SHELTER_CONFIG.room.x + 22, SHELTER_CONFIG.room.y + 21, KEY)
      .setDisplaySize(56, 56).setDepth(9).setVisible(false);
  }
  update(night: number, inside: boolean): void {
    for (const lamp of this.lamps) lamp.setAlpha(0.06 + night * 0.38);
    this.interior.setVisible(inside).setAlpha(0.36 + night * 0.3);
  }
}
