import * as Phaser from 'phaser';
import { introTexture, type Shot } from './storyboard';

const W = 640, H = 360;
const FOG = 'cinematic-fog';
const SHADE = 'cinematic-shade';
const BLACKOUT = 'cinematic-blackout';
const silhouetteKey = (frame: number) => 'cinematic-wanderer-' + frame;
const clamp = (n: number) => Phaser.Math.Clamp(n, 0, 1);

/** Small cached procedural overlays, generated once, never per-frame. */
function prepareTextures(scene: Phaser.Scene): void {
  if (!scene.textures.exists(FOG)) {
    const texture = scene.textures.createCanvas(FOG, 240, 56)!;
    const ctx = texture.context;
    const g = ctx.createRadialGradient(120, 28, 0, 120, 28, 115);
    g.addColorStop(0, 'rgba(114,140,153,0.28)');
    g.addColorStop(0.45, 'rgba(114,140,153,0.13)');
    g.addColorStop(1, 'rgba(114,140,153,0)');
    ctx.scale(1, 0.24);
    ctx.translate(0, 88);
    ctx.fillStyle = g; ctx.fillRect(0, -88, 240, 232);
    texture.refresh();
  }
  if (!scene.textures.exists(SHADE)) {
    const texture = scene.textures.createCanvas(SHADE, 1, H)!;
    const g = texture.context.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(5,10,13,.28)');
    g.addColorStop(0.16, 'rgba(5,10,13,.02)');
    g.addColorStop(0.50, 'rgba(5,10,13,.03)');
    g.addColorStop(0.68, 'rgba(5,10,13,.38)');
    g.addColorStop(0.84, 'rgba(5,10,13,.88)');
    g.addColorStop(1, 'rgba(5,10,13,.99)');
    texture.context.fillStyle = g; texture.context.fillRect(0, 0, 1, H); texture.refresh();
  }
  // The blackout retains the exact same skyline. Suppress warm lit pixels
  // specifically, plus dim the rest of the image, creating true lamp extinction.
  const city = introTexture('city');
  if (!scene.textures.exists(BLACKOUT) && scene.textures.exists(city)) {
    const texture = scene.textures.createCanvas(BLACKOUT, W, H)!;
    const ctx = texture.context;
    ctx.drawImage(scene.textures.get(city).getSourceImage() as HTMLImageElement, 0, 0, W, H);
    const image = ctx.getImageData(0, 0, W, H);
    for (let i = 0; i < image.data.length; i += 4) {
      const r = image.data[i], g = image.data[i + 1], b = image.data[i + 2];
      const warm = clamp((r - b - 32) / 70) * clamp((r - 100) / 100);
      const neutral = (r + g + b) / 3;
      const dark = 1 - 0.91 * warm;
      image.data[i] = (r * 0.25 + neutral * 0.10) * dark;
      image.data[i + 1] = (g * 0.30 + neutral * 0.10) * dark;
      image.data[i + 2] = (b * 0.38 + neutral * 0.12) * dark;
    }
    ctx.putImageData(image, 0, 0); texture.refresh();
  }
  if (!scene.textures.exists(silhouetteKey(0))) {
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    for (let i = 0; i < 4; i++) {
      const stride = [0, 2, 0, -2][i];
      g.clear().fillStyle(0x11191b).fillRect(4, 1, 4, 5).fillRect(3, 6, 6, 7)
        .fillRect(2, 7, 2, 7 + stride).fillRect(8, 7, 2, 7 - stride)
        .fillRect(3, 13, 2, 7 - stride).fillRect(7, 13, 2, 7 + stride);
      g.generateTexture(silhouetteKey(i), 12, 22);
    }
    g.destroy();
  }
}

/** Reused image, actual four-frame silhouette, moving world/weather layers.
 * Logical positions are evaluated from the shot clock (no accumulating drift).
 */
export class IntroEffects {
  readonly backdrop: Phaser.GameObjects.Image;
  private readonly blackedOut: Phaser.GameObjects.Image;
  private readonly fog: Phaser.GameObjects.Image[];
  private readonly rain: Phaser.GameObjects.Rectangle[];
  private readonly traffic: Phaser.GameObjects.Rectangle[];
  private readonly wanderer: Phaser.GameObjects.Image;
  private readonly interference: Phaser.GameObjects.Rectangle[];
  private readonly lampGlow: Phaser.GameObjects.Image;
  private readonly shade: Phaser.GameObjects.Image;
  private readonly dark: Phaser.GameObjects.Rectangle;
  private readonly cut: Phaser.GameObjects.Rectangle;

  constructor(scene: Phaser.Scene) {
    prepareTextures(scene);
    const initial = scene.textures.exists(introTexture('city')) ? introTexture('city') : '__WHITE';
    this.backdrop = scene.add.image(320, 180, initial).setDisplaySize(W, H).setDepth(0).setName('intro-backdrop');
    this.blackedOut = scene.add.image(320, 180, scene.textures.exists(BLACKOUT) ? BLACKOUT : initial)
      .setDisplaySize(W, H).setDepth(1).setAlpha(0).setName('intro-blackout');
    this.traffic = Array.from({ length: 16 }, (_, i) => scene.add.rectangle(0, 0, i % 3 === 0 ? 2 : 3, 1, i % 4 ? 0xb6a16e : 0x9f5d41).setDepth(2).setName('intro-traffic:' + i));
    this.wanderer = scene.add.image(320, 180, silhouetteKey(0)).setDepth(3).setName('intro-wanderer');
    this.rain = Array.from({ length: 46 }, (_, i) =>
      scene.add.rectangle(0, 0, 1, 3 + i % 5, 0x8cabb8, 0.16 + (i % 3) * 0.065).setRotation(0.12).setDepth(5).setName('intro-rain:' + i));
    this.fog = Array.from({ length: 3 }, () => scene.add.image(0, 0, FOG).setDisplaySize(520, 100).setDepth(4));
    this.interference = Array.from({ length: 9 }, (_, i) =>
      scene.add.rectangle(0, 0, 18 + i * 23, 1, 0x9eaa96, 0.2).setOrigin(0, 0).setDepth(6));
    this.lampGlow = scene.add.image(0, 0, FOG).setDepth(4).setTint(0xcba16c).setDisplaySize(170, 95);
    this.shade = scene.add.image(320, 180, SHADE).setDisplaySize(W, H).setDepth(8);
    this.dark = scene.add.rectangle(320, 180, W, H, 0x070c10).setDepth(9).setAlpha(0);
    this.cut = scene.add.rectangle(320, 180, W, H, 0x05090b).setDepth(20).setAlpha(0);
  }

  start(shot: Shot): void {
    const art = introTexture(shot.art);
    this.backdrop.setTexture(this.backdrop.scene.textures.exists(art) ? art : '__WHITE');
    this.backdrop.setTint(this.backdrop.texture.key === '__WHITE' ? 0x24323b : 0xffffff);
    this.traffic.forEach(light => light.setVisible(shot.id === 'before' || shot.id === 'silence'));
    this.rain.forEach(drop => drop.setVisible(shot.id === 'aftermath'));
    this.fog.forEach(cloud => cloud.setVisible(shot.id === 'before' || shot.id === 'aftermath'));
    this.wanderer.setVisible(false);
    this.interference.forEach(line => line.setVisible(shot.id === 'radio' || shot.id === 'silence'));
    this.lampGlow.setVisible(shot.id === 'survivor' || shot.id === 'radio');
    this.shade.setVisible(shot.id !== 'objective');
    this.blackedOut.setVisible(shot.id === 'silence' || shot.id === 'objective');
  }

  advance(shot: Shot, time: number, fade: number): void {
    const p = clamp(time / shot.duration);
    const push = shot.id === 'survivor' ? 0.08 : shot.id === 'radio' ? 0.045 : 0.035;
    const scale = shot.id === 'silence' ? 1.08 + p * 0.025 : 1.045 + p * push;
    const x = shot.id === 'silence' ? 313 - p * 5 : 320 - (shot.id === 'survivor' ? 17 : 7) * p;
    const y = shot.id === 'silence' ? 177 - p * 3 : 180 - 3 * p;
    this.backdrop.setPosition(x, y).setDisplaySize(W * scale, H * scale);
    this.blackedOut.setPosition(x, y).setDisplaySize(W * scale, H * scale);
    const failure = shot.id === 'silence' ? clamp((time - 280) / 1100) : shot.id === 'objective' ? 1 : 0;
    this.blackedOut.setAlpha(failure);
    // Traffic and aerial relay indicators move independently of the city pan.
    if (shot.id === 'before' || shot.id === 'silence') {
      this.traffic.forEach((light, i) => {
        const travel = (time * (0.008 + (i % 3) * 0.002) + i * 12) % 160;
        light.setPosition(305 + travel, 164 + travel * 0.31 + (i % 3) * 2)
          .setAlpha((1 - failure) * (0.23 + (i % 4) * 0.14));
      });
    }
    if (shot.id === 'aftermath') {
      this.rain.forEach((drop, i) => {
        const fall = (i * 79 + time * (0.09 + (i % 4) * 0.018)) % 300;
        drop.setPosition((i * 97 + fall * 0.12) % 650, fall - 20);
      });
      const visible = time > 1250 && time < 3800;
      this.wanderer.setVisible(visible);
      if (visible) {
        this.wanderer.setPosition(321 + (time - 1250) * 0.011, 222).setScale(0.68)
          .setAlpha(Math.min(clamp((time - 1250) / 550), clamp((3800 - time) / 650)) * 0.88);
        const texture = silhouetteKey(Math.floor(time / 215) % 4);
        if (this.wanderer.texture.key !== texture) this.wanderer.setTexture(texture);
      }
    }
    if (shot.id === 'before' || shot.id === 'aftermath') {
      this.fog.forEach((cloud, i) => cloud.setPosition(((i * 310 + time * 0.025) % 1050) - 205, 130 + i * 43)
        .setAlpha(shot.id === 'before' ? 0.22 : 0.55));
    }
    this.interference.forEach((line, i) => {
      const active = shot.id === 'silence' ? time > 260 && time < 950 : shot.id === 'radio' && time < 1600;
      const tick = Math.floor(time / 160);
      line.setAlpha(active ? 0.12 + (i % 3) * 0.07 : 0)
        .setPosition((i * 73 + tick * 19) % 580, 28 + (i * 31 + tick * 11) % 212);
    });
    if (this.lampGlow.visible) {
      const [lampX, lampY] = this.platePoint(shot.id === 'survivor' ? 500 : 381, shot.id === 'survivor' ? 108 : 151);
      this.lampGlow.setPosition(lampX, lampY).setAlpha(0.12 + 0.06 * Math.sin(time / 520));
    }
    this.dark.setAlpha(shot.id === 'objective' ? 0.57 : shot.id === 'silence' ? failure * 0.24 : 0);
    this.cut.setAlpha(1 - fade);
  }

  /** Convert a point painted on the receiver plate into its moving screen anchor. */
  platePoint(x: number, y: number): [number, number] {
    return [this.backdrop.x + (x - W / 2) * this.backdrop.displayWidth / W,
      this.backdrop.y + (y - H / 2) * this.backdrop.displayHeight / H];
  }

  fade(alpha: number): void { this.cut.setAlpha(alpha); }
}
