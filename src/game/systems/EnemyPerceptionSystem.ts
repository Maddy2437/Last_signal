import type { EnemyConfig, Point } from '@/game/config/enemyConfig';
import type { ObstacleGeometry } from '@/game/world/ObstacleGeometry';
import type { SoundEvent } from '@/game/systems/PlayerNoiseSystem';

export class EnemyPerceptionSystem {
  private readonly minimumDot: number;
  constructor(private readonly config: Pick<EnemyConfig, 'sightRadius' | 'fieldOfViewDegrees'> & Partial<Pick<EnemyConfig, 'nightSightRadius'>>,
    private readonly geometry: ObstacleGeometry) {
    this.minimumDot = Math.cos(config.fieldOfViewDegrees * Math.PI / 360);
  }

  sightRadius(nightFactor = 0): number {
    const factor = Number.isFinite(nightFactor) ? Math.min(1, Math.max(0, nightFactor)) : 0;
    return this.config.sightRadius+((this.config.nightSightRadius ?? this.config.sightRadius)-this.config.sightRadius)*factor;
  }

  sees(observer: Point, facing: number, target: Point, nightFactor = 0): boolean {
    const dx = target.x - observer.x, dy = target.y - observer.y;
    const distance = Math.hypot(dx, dy);
    if (distance > this.sightRadius(nightFactor)) return false;
    if (distance > 0 && (dx * Math.cos(facing) + dy * Math.sin(facing)) / distance < this.minimumDot - 1e-12) return false;
    return this.geometry.clear(observer, target);
  }

  hears(observer: Point, sound: SoundEvent | undefined, now: number): SoundEvent | undefined {
    if (!sound || now >= sound.expiresAt) return undefined;
    return Math.hypot(sound.position.x - observer.x, sound.position.y - observer.y) <= sound.radius ? sound : undefined;
  }
}
