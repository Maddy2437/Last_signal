import type { EnemyConfig, Point } from '@/game/config/enemyConfig';
import type { SoundEvent } from '@/game/systems/PlayerNoiseSystem';

export type EnemyState = 'IDLE' | 'PATROL' | 'INVESTIGATE' | 'CHASE' | 'SEARCH';
export interface EnemyObservation {
  readonly position: Point;
  /** Only supplied when perception confirms line of sight. */
  readonly visiblePlayer?: Point;
  readonly sound?: SoundEvent;
  readonly unreachable?: boolean;
}
export interface EnemyDecision {
  readonly state: EnemyState;
  readonly target?: Point;
  readonly speed: number;
  readonly stopRadius: number;
  readonly scan: boolean;
}
export interface EnemyAISnapshot {
  readonly state: EnemyState;
  readonly patrolIndex: number;
  readonly lastKnown?: Point;
  readonly suspicious?: Point;
  readonly waiting: boolean;
}

const distance = (a: Point, b: Point) => Math.hypot(a.x-b.x, a.y-b.y);

/** Engine-independent decision rules. Never receives a hidden player's position. */
export class EnemyAISystem {
  private state: EnemyState = 'IDLE';
  private patrolIndex = 1;
  private elapsed = 0;
  private lost = 0;
  private waiting = false;
  private lastKnown?: Point;
  private suspicious?: Point;
  private heardId = 0;

  constructor(private readonly config: EnemyConfig) {
    if (config.patrol.length < 2) throw new Error('Wanderer needs at least two patrol points.');
  }

  snapshot(): EnemyAISnapshot {
    return { state: this.state, patrolIndex: this.patrolIndex, waiting: this.waiting,
      lastKnown: this.lastKnown && { ...this.lastKnown }, suspicious: this.suspicious && { ...this.suspicious } };
  }

  /** Restore patrol progress without replaying a previous pursuit. */
  recoverPatrol(index: number): void {
    if (!Number.isInteger(index) || index < 0 || index >= this.config.patrol.length) throw new Error('Invalid patrol index.');
    this.patrolIndex = index;
    this.lost = 0;
    this.heardId = 0;
    this.transition('PATROL');
  }

  private transition(state: EnemyState): void {
    this.state = state;
    this.elapsed = 0;
    this.waiting = false;
    if (state === 'PATROL') { this.lastKnown = undefined; this.suspicious = undefined; }
  }

  private move(target: Point, speed: number, stopRadius = this.config.arrivalRadius): EnemyDecision {
    return { state: this.state, target: { ...target }, speed, stopRadius, scan: false };
  }

  private pause(scan = true): EnemyDecision {
    return { state: this.state, speed: 0, stopRadius: this.config.arrivalRadius, scan };
  }

  step(deltaMs: number, observation: EnemyObservation): EnemyDecision {
    const dt = Number.isFinite(deltaMs) && deltaMs > 0 ? deltaMs : 0;
    this.elapsed += dt;
    const freshSound = observation.sound && observation.sound.id > this.heardId ? observation.sound : undefined;
    if (freshSound) this.heardId = freshSound.id;

    if (observation.visiblePlayer) {
      if (this.state !== 'CHASE') this.transition('CHASE');
      this.lastKnown = { ...observation.visiblePlayer };
      this.lost = 0;
      return this.move(this.lastKnown, this.config.chaseSpeed, this.config.chaseStopRadius);
    }

    if (this.state === 'CHASE') {
      this.lost += dt;
      if (this.lost < this.config.lostSightMs && this.lastKnown) {
        return this.move(this.lastKnown, this.config.chaseSpeed, this.config.arrivalRadius);
      }
      this.transition('SEARCH');
    }

    let unreachable = observation.unreachable;
    if (freshSound && (this.state === 'PATROL' || this.state === 'IDLE' || this.state === 'INVESTIGATE')) {
      this.transition('INVESTIGATE');
      this.suspicious = { ...freshSound.position };
      // A blocked previous destination says nothing about this new sound.
      unreachable = false;
    }

    if (this.state === 'IDLE') {
      if (this.elapsed < this.config.patrolPauseMs) return this.pause(false);
      this.transition('PATROL');
    }

    if (this.state === 'INVESTIGATE' || this.state === 'SEARCH') {
      const target = this.state === 'INVESTIGATE' ? this.suspicious : this.lastKnown;
      const waitMs = this.state === 'INVESTIGATE' ? this.config.investigateWaitMs : this.config.searchWaitMs;
      const speed = this.state === 'INVESTIGATE' ? this.config.investigateSpeed : this.config.searchSpeed;
      if (!this.waiting && (!target || distance(observation.position, target) <= this.config.arrivalRadius ||
          unreachable || this.elapsed >= this.config.maxTravelMs)) {
        this.waiting = true;
        this.elapsed = 0;
      }
      if (this.waiting) {
        if (this.elapsed < waitMs) return this.pause();
        this.transition('PATROL');
      } else if (target) {
        return this.move(target, speed);
      }
    }

    const point = this.config.patrol[this.patrolIndex];
    if (distance(observation.position, point) <= this.config.arrivalRadius ||
        unreachable || this.elapsed >= this.config.maxTravelMs) {
      this.patrolIndex = (this.patrolIndex + 1) % this.config.patrol.length;
      this.transition('IDLE');
      return this.pause(false);
    }
    return this.move(point, this.config.patrolSpeed);
  }
}
