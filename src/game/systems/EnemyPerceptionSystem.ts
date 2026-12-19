import type { EnemyConfig, Point } from '@/game/config/enemyConfig';
import type { ObstacleGeometry } from '@/game/world/ObstacleGeometry';
import type { SoundEvent } from '@/game/systems/PlayerNoiseSystem';

export class EnemyPerceptionSystem {
  private readonly minimumDot: number;
  constructor(private readonly config: Pick<EnemyConfig, 'sightRadius' | 'fieldOfViewDegrees'>,
    private readonly geometry: ObstacleGeometry) {
    this.minimumDot = Math.cos(config.fieldOfViewDegrees * Math.PI / 360);
  }

  sees(observer: Point, facing: number, target: Point): boolean {
    const dx = target.x - observer.x, dy = target.y - observer.y;
    const distance = Math.hypot(dx, dy);
    if (distance > this.config.sightRadius) return false;
    if (distance > 0 && (dx * Math.cos(facing) + dy * Math.sin(facing)) / distance < this.minimumDot - 1e-12) return false;
    return this.geometry.clear(observer, target);
  }

  hears(observer: Point, sound: SoundEvent | undefined, now: number): SoundEvent | undefined {
    if (!sound || now >= sound.expiresAt) return undefined;
    return Math.hypot(sound.position.x - observer.x, sound.position.y - observer.y) <= sound.radius ? sound : undefined;
  }
}
