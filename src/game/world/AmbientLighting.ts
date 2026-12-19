import type { GameObjects, Scene, Textures } from 'phaser';
import { AMBIENT_LIGHT_CONFIG as config } from '@/game/config/dayNightConfig';
import { FLASHLIGHT_CONFIG as flash } from '@/game/config/flashlightConfig';

const TEXTURE_KEY = 'day9-ambient-darkness';
const LIT_KEY = 'day10-ambient-flashlight';
const BEAM_KEY = 'day10-flashlight-beam';

function canvasTexture(scene: Scene, key: string, size: number): Textures.CanvasTexture {
  const texture = scene.textures.createCanvas(key, size, size);
  if (!texture) throw new Error('Could not create lighting texture: ' + key);
  return texture;
}

function smoothstep(start: number, end: number, value: number): number {
  const t = Math.max(0, Math.min(1, (value - start) / (end - start)));
  return t * t * (3 - 2 * t);
}

/** A cached right-facing soft-edged beam and matching darkness cutout. */
function ensureTextures(scene: Scene): void {
  if (scene.textures.exists(LIT_KEY)) return;
  const ambient = canvasTexture(scene, TEXTURE_KEY, config.textureSize);
  const context = ambient.getContext();
  const center = config.textureSize / 2;
  const ratio = config.textureSize / config.worldSize;
  const gradient = context.createRadialGradient(center, center, config.innerRadius * ratio,
    center, center, config.outerRadius * ratio);
  gradient.addColorStop(0, 'rgba(' + config.color + ', ' + config.nearOpacity + ')');
  gradient.addColorStop(1, 'rgba(' + config.color + ', ' + config.farOpacity + ')');
  context.fillStyle = gradient;
  context.fillRect(0, 0, config.textureSize, config.textureSize);
  ambient.refresh();

  const size = 2 * Math.ceil(flash.range);
  const beam = canvasTexture(scene, BEAM_KEY, size);
  const beamContext = beam.getContext();
  const pixels = beamContext.createImageData(size, size);
  const halfAngle = flash.coneDegrees * Math.PI / 360;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x + 0.5 - size / 2;
      const dy = y + 0.5 - size / 2;
      const distance = Math.hypot(dx, dy) / flash.range;
      const angle = Math.abs(Math.atan2(dy, dx));
      if (distance >= 1 || angle >= halfAngle) continue;
      const strength = (1 - smoothstep(0.72, 1, distance)) * (1 - smoothstep(halfAngle * 0.8, halfAngle, angle));
      const i = (y * size + x) * 4;
      pixels.data[i] = 247;
      pixels.data[i + 1] = 232;
      pixels.data[i + 2] = 177;
      pixels.data[i + 3] = Math.round(255 * strength);
    }
  }
  beamContext.putImageData(pixels, 0, 0);
  beam.refresh();

  const lit = canvasTexture(scene, LIT_KEY, config.textureSize);
  const litContext = lit.getContext();
  litContext.drawImage(ambient.canvas, 0, 0);
  litContext.globalCompositeOperation = 'destination-out';
  litContext.globalAlpha = 0.94;
  const scaledSize = size * ratio;
  litContext.drawImage(beam.canvas, center - scaledSize / 2, center - scaledSize / 2, scaledSize, scaledSize);
  litContext.globalCompositeOperation = 'source-over';
  litContext.globalAlpha = 1;
  lit.refresh();
}

/** Two scene-owned images; no per-frame texture generation or drawing. */
export class AmbientLighting {
  private readonly shade: GameObjects.Image;
  private readonly beam: GameObjects.Image;

  constructor(scene: Scene, x: number, y: number) {
    ensureTextures(scene);
    this.shade = scene.add.image(x, y, TEXTURE_KEY).setName('ambient-darkness')
      .setDisplaySize(config.worldSize, config.worldSize).setDepth(8).setAlpha(0).setVisible(false);
    this.beam = scene.add.image(x, y, BEAM_KEY).setName('flashlight-beam').setDepth(9).setVisible(false);
  }

  update(nightFactor: number, flashlightOn = false): void {
    const key = flashlightOn ? LIT_KEY : TEXTURE_KEY;
    if (this.shade.texture.key !== key) this.shade.setTexture(key);
    if (this.shade.alpha !== nightFactor) this.shade.setAlpha(nightFactor).setVisible(nightFactor > 0);
    this.beam.setAlpha(0.05 + nightFactor * 0.10).setVisible(flashlightOn);
  }

  follow(x: number, y: number, facingAngle: number): void {
    this.shade.setPosition(x, y).setRotation(this.beam.visible ? facingAngle : 0);
    this.beam.setPosition(x, y).setRotation(facingAngle);
  }
}
