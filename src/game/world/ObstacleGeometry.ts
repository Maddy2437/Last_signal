import type { Point } from '@/game/config/enemyConfig';
import type { WorldRect } from '@/game/config/streetLayout';

/** Inclusive slab intersection. Returns the first segment parameter or Infinity. */
function intersection(from: Point, to: Point, rect: WorldRect, margin: number): number {
  let enter = 0;
  let exit = 1;
  for (const axis of ['x', 'y'] as const) {
    const low = rect[axis] - margin;
    const high = rect[axis] + (axis === 'x' ? rect.width : rect.height) + margin;
    const delta = to[axis] - from[axis];
    if (delta === 0) {
      if (from[axis] < low || from[axis] > high) return Infinity;
      continue;
    }
    const a = (low - from[axis]) / delta;
    const b = (high - from[axis]) / delta;
    enter = Math.max(enter, Math.min(a, b));
    exit = Math.min(exit, Math.max(a, b));
    if (enter > exit) return Infinity;
  }
  return enter;
}

export class ObstacleGeometry {
  constructor(private readonly rects: readonly WorldRect[], private readonly width: number, private readonly height: number) {}

  clampToBounds(point: Point, margin: number): Point {
    return { x: Math.max(margin, Math.min(this.width-margin, point.x)),
      y: Math.max(margin, Math.min(this.height-margin, point.y)) };
  }

  inBounds(point: Point, margin = 0): boolean {
    return point.x >= margin && point.y >= margin && point.x <= this.width - margin && point.y <= this.height - margin;
  }

  firstBlocker(from: Point, to: Point, margin = 0): WorldRect | undefined {
    let first: WorldRect | undefined;
    let distance = Infinity;
    for (const rect of this.rects) {
      const hit = intersection(from, to, rect, margin);
      if (hit < distance) { first = rect; distance = hit; }
    }
    return first;
  }

  clear(from: Point, to: Point, margin = 0): boolean {
    return this.inBounds(from, margin) && this.inBounds(to, margin) && !this.firstBlocker(from, to, margin);
  }
}

/** At most two adjacent corners of the first blocking rectangle. No global graph. */
export function localRoute(geometry: ObstacleGeometry, from: Point, goal: Point, clearance: number, physicalMargin = clearance): readonly Point[] {
  // Recover from contact with a physical face: take one safe, short step
  // back into the navigational margin, never teleport or cross a solid.
  if (!geometry.clear(from, from, clearance)) {
    const m = clearance + 4;
    const obstacle = geometry.firstBlocker(from, from, clearance);
    const candidates = obstacle ? [
      { x: obstacle.x-m, y: from.y }, { x: obstacle.x+obstacle.width+m, y: from.y },
      { x: from.x, y: obstacle.y-m }, { x: from.x, y: obstacle.y+obstacle.height+m },
    ] : [geometry.clampToBounds(from, m)];
    const safe = candidates.filter(p => geometry.clear(p, p, clearance) && geometry.clear(from, p, physicalMargin))
      .sort((a,b) => Math.hypot(a.x-from.x, a.y-from.y)-Math.hypot(b.x-from.x,b.y-from.y));
    return safe.length ? [safe[0]] : [];
  }
  if (!geometry.clear(goal, goal, clearance)) return [];
  if (geometry.clear(from, goal, clearance)) return [goal];
  const obstacle = geometry.firstBlocker(from, goal, clearance);
  if (!obstacle) return [];
  const m = clearance + 4;
  const left = obstacle.x - m, right = obstacle.x + obstacle.width + m;
  const top = obstacle.y - m, bottom = obstacle.y + obstacle.height + m;
  const corners = [{x:left,y:top}, {x:right,y:top}, {x:right,y:bottom}, {x:left,y:bottom}];
  let best: Point[] = [];
  let bestLength = Infinity;
  let partial: Point[] = [];
  let partialScore = Infinity;
  const originalDistance = Math.hypot(goal.x-from.x, goal.y-from.y);
  const consider = (route: Point[]) => {
    let last = from;
    let length = 0;
    for (const point of route) {
      if (!geometry.clear(last, point, clearance)) return;
      length += Math.hypot(point.x-last.x, point.y-last.y);
      last = point;
    }
    if (geometry.clear(last, goal, clearance)) {
      const total = length + Math.hypot(goal.x-last.x, goal.y-last.y);
      if (total < bestLength) { best = [...route, goal]; bestLength = total; }
    } else {
      // A second obstacle may prevent a complete local route. Advance only
      // to a clear corner sequence that makes measurable progress. The next
      // decision replans from there; no global graph or repeated zero-progress loop.
      const remaining = Math.hypot(goal.x-last.x, goal.y-last.y);
      const score = length + remaining;
      if (remaining < originalDistance-4 && score < partialScore) {
        partial = route;
        partialScore = score;
      }
    }
  };
  for (let i = 0; i < corners.length; i++) {
    consider([corners[i]]);
    consider([corners[i], corners[(i+1)%4]]);
    consider([corners[i], corners[(i+3)%4]]);
  }
  // When there is no bounded, progress-making route, the AI can pause or
  // abandon the target. Never drive directly into a known obstacle.
  return best.length ? best : partial;
}
