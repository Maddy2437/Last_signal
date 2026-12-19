import type { Interactable, InteractionResult, WorldPoint } from '@/game/objects/Interactable';

type Reachability = (from: WorldPoint, to: WorldPoint) => boolean;

/** Stateless selection per query over scene-owned registered objects. */
export class InteractionSystem {
  private readonly objects = new Map<string, Interactable>();
  private readonly radiusSquared: number;

  constructor(radius: number, private readonly canReach: Reachability = () => true) {
    if (!Number.isFinite(radius) || radius <= 0) throw new Error('Interaction radius must be positive.');
    this.radiusSquared = radius * radius;
  }

  register(object: Interactable): void {
    if (this.objects.has(object.id)) throw new Error('Duplicate interactable: ' + object.id);
    this.objects.set(object.id, object);
  }

  unregister(id: string): void {
    this.objects.delete(id);
  }

  nearest(from: WorldPoint, accepts: (object: Interactable) => boolean = () => true): Interactable | undefined {
    let closest: Interactable | undefined;
    let best = this.radiusSquared;
    for (const object of this.objects.values()) {
      if (!object.available || !accepts(object)) continue;
      const dx = from.x - object.x;
      const dy = from.y - object.y;
      const distance = dx * dx + dy * dy;
      // Inclusive radius and deterministic tie-breaking independent of registration order.
      if (distance > best || (distance === best && closest && object.id >= closest.id)) continue;
      if (!this.canReach(from, object)) continue;
      closest = object;
      best = distance;
    }
    return closest;
  }

  interact(from: WorldPoint, accepts?: (object: Interactable) => boolean): InteractionResult | undefined {
    // Re-query at activation rather than trusting a potentially stale UI target.
    const target = this.nearest(from, accepts);
    if (!target) return undefined;
    const result = target.interact();
    if (!target.available) this.unregister(target.id);
    return result;
  }

  clear(): void {
    this.objects.clear();
  }
}
