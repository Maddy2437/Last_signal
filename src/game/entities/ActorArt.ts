import type { Scene, GameObjects } from 'phaser';

export type ActorPose = 'idle' | 'walk' | 'sprint' | 'attack';
type Actor = 'player' | 'wanderer';
const frames: Record<ActorPose, number> = { idle: 2, walk: 4, sprint: 4, attack: 3 };
const periods: Record<ActorPose, number> = { idle: 650, walk: 115, sprint: 72, attack: 135 };
const key = (actor: Actor, pose: ActorPose, frame: number) => `actor-${actor}-${pose}-${frame}`;

/** Original hand-placed 24px silhouettes. All animation frames retain the
 * same origin, dimensions and Arcade body; no sprite-sheet dependencies. */
export function ensureActorArt(scene: Scene, actor: Actor): string {
  if (scene.textures.exists(key(actor, 'idle', 0))) return key(actor, 'idle', 0);
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  const r = (color: number, x: number, y: number, w: number, h: number) => g.fillStyle(color).fillRect(x, y, w, h);
  const player = actor === 'player';
  for (const pose of Object.keys(frames) as ActorPose[]) {
    for (let f = 0; f < frames[pose]; f++) {
      g.clear();
      const stride = pose === 'walk' || pose === 'sprint' ? [0, 2, 0, -2][f] : 0;
      const reach = pose === 'attack' ? [0, 4, 2][f] : 0;
      const lift = pose === 'idle' ? f : 0;
      g.fillStyle(0x0b1112, 0.72).fillEllipse(12, 13, 20, 20);
      r(0x101819, 7, 15, 4, 5 + stride);
      r(0x111819, 13, 15, 4, 5 - stride);
      r(player ? 0x59625b : 0x493d37, 8, 16, 2, 3);
      r(player ? 0x59625b : 0x493d37, 14, 16, 2, 3);
      r(0x0c1314, 7, 19 + stride, 4, 2);
      r(0x0c1314, 13, 19 - stride, 4, 2);
      r(0x121c1d, 5, 8, 14, 9);
      r(player ? 0x537169 : 0x766051, 6, 8, 12, 8);
      r(player ? 0x36524f : 0x493934, 7, 14, 10, 3);
      r(player ? 0x82968a : 0x927665, 6, 8, 12, 1);
      r(player ? 0x38504b : 0x52443b, 3, 9 - stride - reach, 3, 7);
      r(player ? 0x38504b : 0x52443b, 18, 9 + stride - reach, 3, 7);
      r(player ? 0xaab39c : 0xb3ae96, 4, 8 - stride - reach, 2, 2);
      r(player ? 0xaab39c : 0xb3ae96, 18, 8 + stride - reach, 2, 2);
      r(player ? 0x262d29 : 0x302a27, 8, 11, 8, 6);
      r(player ? 0x777e60 : 0x665247, 9, 11, 6, 5);
      r(player ? 0x9b9974 : 0x7b6756, 10, 12, 4, 1);
      r(0x171e1e, 8, 4 + lift, 8, 7);
      r(player ? 0x71847a : 0x5c5c55, 9, 4 + lift, 6, 5);
      r(player ? 0xc4c2a7 : 0xc0b9a4, 10, 5 + lift, 4, 2);
      r(player ? 0xc6ae75 : 0x382f2b, 10, 2 + lift, 4, 2);
      g.generateTexture(key(actor, pose, f), 24, 24);
    }
  }
  g.destroy();
  return key(actor, 'idle', 0);
}

export class ActorAnimator {
  private pose: ActorPose = 'idle';
  private elapsed = 0;
  constructor(private readonly actor: Actor) {}
  update(sprite: GameObjects.Sprite, pose: ActorPose, delta: number): void {
    if (pose !== this.pose) { this.pose = pose; this.elapsed = 0; }
    else this.elapsed = (this.elapsed + Math.max(0, delta)) % (periods[pose] * frames[pose]);
    const next = key(this.actor, pose, Math.floor(this.elapsed / periods[pose]));
    if (sprite.texture.key !== next) sprite.setTexture(next);
  }
}
