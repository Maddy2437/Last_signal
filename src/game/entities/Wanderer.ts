import * as Phaser from 'phaser';
import { WANDERER_CONFIG, type EnemyConfig, type Point } from '@/game/config/enemyConfig';
import { EnemyAISystem, type EnemyAISnapshot, type EnemyDecision } from '@/game/systems/EnemyAISystem';
import { EnemyPerceptionSystem } from '@/game/systems/EnemyPerceptionSystem';
import type { SoundEvent } from '@/game/systems/PlayerNoiseSystem';
import { localRoute, type ObstacleGeometry } from '@/game/world/ObstacleGeometry';

const TEXTURE = 'day7-wanderer-placeholder';
const distance = (a: Point, b: Point) => Math.hypot(a.x-b.x, a.y-b.y);

function ensureTexture(scene: Phaser.Scene): string {
  if (scene.textures.exists(TEXTURE)) return TEXTURE;
  const art = scene.make.graphics({ x: 0, y: 0 }, false);
  // Original top-down silhouette, muted rust coat and pale head, facing up.
  art.fillStyle(0x0b100e, 0.9).fillCircle(12, 12, 11);
  art.fillStyle(0x332823).fillRect(5, 8, 14, 12);
  art.fillStyle(0x78604f).fillRect(5, 9, 14, 7);
  art.fillStyle(0x9b7b64).fillRect(3, 9, 4, 7).fillRect(17, 10, 4, 7);
  art.fillStyle(0x4e4038).fillRect(8, 16, 8, 4);
  art.fillStyle(0xb4b2a0).fillRect(9, 4, 6, 7);
  art.fillStyle(0x53534b).fillRect(9, 4, 6, 2);
  art.fillStyle(0xc79d66).fillRect(10, 2, 4, 2);
  art.generateTexture(TEXTURE, 24, 24);
  art.destroy();
  return TEXTURE;
}

export interface WandererSnapshot extends EnemyAISnapshot {
  readonly position: Point;
  readonly velocity: Point;
  readonly facing: number;
  readonly visible: boolean;
  readonly sightRadius: number;
  readonly audible: boolean;
  readonly target?: Point;
  readonly waypoint?: Point;
  readonly blocked: boolean;
}

/** Phaser sprite owns motion; pure systems own perception and decisions. */
export class Wanderer extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.Body;
  private readonly ai: EnemyAISystem;
  private readonly perception: EnemyPerceptionSystem;
  private facing = Math.PI;
  private decision: EnemyDecision = { state: 'IDLE', speed: 0, stopRadius: 5, scan: false };
  private visiblePlayer = false;
  private darkness = 0;
  private audibleSound = false;
  private route: Point[] = [];
  private routeGoal?: Point;
  private waypoint?: Point;
  private blocked = false;
  private lastPosition?: Point;
  private stuckMs = 0;
  private commandedMotion = false;
  private retryMs = 0;
  private readonly debugGraphics?: Phaser.GameObjects.Graphics;
  private readonly debugText?: Phaser.GameObjects.Text;

  constructor(scene: Phaser.Scene, private readonly geometry: ObstacleGeometry,
    private readonly config: EnemyConfig = WANDERER_CONFIG) {
    const spawn = config.patrol[0];
    super(scene, spawn.x, spawn.y, ensureTexture(scene));
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.ai = new EnemyAISystem(config);
    this.perception = new EnemyPerceptionSystem(config, geometry);
    // Below the ambient darkness layer; the player and HUD remain legible.
    this.setName('wanderer').setDepth(7);
    this.setBodySize(config.bodySize, config.bodySize, true);
    this.body.setAllowGravity(false);
    this.setBounce(0).setCollideWorldBounds(true).setVelocity(0, 0);
    this.setRotation(this.facing + Math.PI/2);
    if (config.debug) {
      this.debugGraphics = scene.add.graphics().setDepth(18);
      this.debugText = scene.add.text(0, 0, '', { fontFamily: 'monospace', fontSize: '9px', color: '#d6b68c' }).setDepth(21);
    }
  }

  snapshot(): WandererSnapshot {
    return { ...this.ai.snapshot(), position: { x: this.body.center.x, y: this.body.center.y },
      velocity: { x: this.body.velocity.x, y: this.body.velocity.y }, facing: this.facing,
      visible: this.visiblePlayer, sightRadius: this.perception.sightRadius(this.darkness), audible: this.audibleSound, target: this.decision.target && { ...this.decision.target },
      waypoint: this.waypoint && { ...this.waypoint }, blocked: this.blocked };
  }

  /** Called on a newly constructed entity, before the first physics step. */
  restorePatrol(position: Point, facing: number, patrolIndex: number): void {
    this.face(facing);
    this.body.reset(position.x, position.y);
    // Phaser's reset uses the rotated sprite corner and omits the centred
    // body offset (22 px body on 24 px art). Synchronize before CREATE.
    this.body.updateFromGameObject();
    this.ai.recoverPatrol(patrolIndex);
    this.decision = { state: 'PATROL', speed: 0, stopRadius: this.config.arrivalRadius, scan: false };
    this.stopMovement();
  }

  stopMovement(): void {
    this.commandedMotion = false;
    this.setVelocity(0, 0);
  }

  /** Temporary attack tint; normal state tint returns without a timer. */
  setAttackFeedback(active: boolean): void {
    if (active) this.setTint(0xffdfa3);
    else if (this.decision.state === 'CHASE') this.setTint(0xf2b5a0);
    else if (this.decision.state === 'INVESTIGATE' || this.decision.state === 'SEARCH') this.setTint(0xf4d8a6);
    else this.clearTint();
  }

  private resetRoute(): void {
    this.route = [];
    this.routeGoal = undefined;
    this.waypoint = undefined;
    this.retryMs = 0;
  }

  private face(angle: number): void {
    this.facing = angle;
    this.setRotation(angle + Math.PI/2);
  }

  private steer(position: Point, target: Point, delta: number): void {
    const { clearance } = this.config;
    const separation = distance(position, target);
    if (separation <= this.decision.stopRadius) {
      this.stopMovement();
      this.blocked = false;
      this.waypoint = undefined;
      if (separation > 0.01) this.face(Math.atan2(target.y-position.y, target.x-position.x));
      return;
    }
    let next: Point | undefined;
    if (this.geometry.clear(position, target, clearance)) {
      this.resetRoute();
      next = target;
    } else {
      // Keep the same corner until reached, rather than flip between equally
      // good bypasses each frame. Direct access always wins when it opens up.
      while (this.route.length > 0 && distance(position, this.route[0]) <= 1.5) this.route.shift();
      if (this.routeGoal && distance(this.routeGoal, target) <= 12 && this.route[0] &&
          this.geometry.clear(position, this.route[0], clearance)) {
        next = this.route[0];
      } else if (this.retryMs <= 0) {
        this.route = [...localRoute(this.geometry, position, target, clearance, this.config.bodySize/2-0.1)];
        this.routeGoal = { ...target };
        next = this.route[0];
        if (!next) this.retryMs = 300;
      }
    }
    this.waypoint = next;
    this.blocked = !next;
    if (!next) { this.stopMovement(); return; }
    const dx = next.x-position.x, dy = next.y-position.y;
    const length = Math.hypot(dx, dy);
    if (length <= 0.01) { this.stopMovement(); return; }
    // Velocity is world px/s; Arcade integrates it once. Limit the final
    // approach so even a large render delta cannot overshoot the waypoint.
    const remaining = next === target && this.decision.state === 'CHASE' ? Math.max(0, length-this.decision.stopRadius) : length;
    const speed = Math.min(this.decision.speed, remaining / Math.max(delta/1000, 1/60));
    this.face(Math.atan2(dy, dx));
    this.commandedMotion = speed > 1;
    this.setVelocity(dx/length*speed, dy/length*speed);
  }

  updateBehaviour(delta: number, player: Point, sound: SoundEvent | undefined, now: number, nightFactor = 0, playerProtected = false): void {
    if (!Number.isFinite(delta) || delta <= 0) return;
    const position = { x: this.body.center.x, y: this.body.center.y };
    // Native body progress watchdog: a blocked movement never pushes forever.
    if (this.lastPosition && this.commandedMotion && distance(position, this.lastPosition) < 0.15) {
      this.stuckMs += delta;
    } else this.stuckMs = 0;
    this.lastPosition = position;
    const stuck = this.stuckMs >= 450;
    if (stuck) { this.resetRoute(); this.stopMovement(); this.stuckMs = 0; }
    this.retryMs = Math.max(0, this.retryMs-delta);
    this.darkness = nightFactor;
    this.visiblePlayer = !playerProtected && this.perception.sees(position, this.facing, player, nightFactor);
    const heard = playerProtected ? undefined : this.perception.hears(position, sound, now);
    this.audibleSound = Boolean(heard);
    const previous = this.decision.state;
    const previousTarget = this.decision.target;
    this.decision = this.ai.step(delta, { position,
      visiblePlayer: this.visiblePlayer ? player : undefined, sound: heard, unreachable: this.blocked || stuck });
    if (this.blocked && previousTarget && this.decision.target && distance(previousTarget, this.decision.target) > 0.5) {
      this.resetRoute();
      this.blocked = false;
    }
    if (previous !== this.decision.state) {
      this.resetRoute();
      this.blocked = false;
      if (this.decision.state === 'CHASE') this.setTint(0xf2b5a0);
      else if (this.decision.state === 'INVESTIGATE' || this.decision.state === 'SEARCH') this.setTint(0xf4d8a6);
      else this.clearTint();
    }
    if (this.decision.target) this.steer(position, this.decision.target, delta);
    else {
      this.stopMovement();
      this.resetRoute();
      this.blocked = false;
      if (this.decision.scan) this.face(this.facing + this.config.scanRadiansPerSecond * Math.min(delta, 250)/1000);
    }
    if (this.debugGraphics && this.debugText) {
      const angle = this.config.fieldOfViewDegrees*Math.PI/360;
      const g = this.debugGraphics.clear();
      g.lineStyle(1, 0xc79d66, 0.55).beginPath().moveTo(position.x, position.y)
        .arc(position.x, position.y, this.perception.sightRadius(nightFactor), this.facing-angle, this.facing+angle, false)
        .lineTo(position.x, position.y).strokePath();
      if (this.visiblePlayer) g.lineStyle(1, 0xa5cb91).lineBetween(position.x, position.y, player.x, player.y);
      this.debugText.setPosition(position.x+14, position.y-18).setText(this.decision.state);
    }
  }
}
