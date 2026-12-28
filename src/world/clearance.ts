import type { Collider } from '../types';

const CELL_SIZE = 16;
// The broad phase is padded for the bicycle footprint; callers may use smaller radii.
const MAX_ACTOR_RADIUS = 1.0;

// Index each obstacle in every cell touched by its bounds, including actor padding.
export function createClearanceIndex(obstacles: Collider[]) {
  const buckets = new Map<number, Collider[]>();
  const cell = (v: number) => Math.floor(v / CELL_SIZE);
  const key = (i: number, j: number) => i * 1024 + j;

  for (const obstacle of obstacles) {
    const extent = obstacle.kind === 'circle'
      ? (obstacle.radius ?? 0.5)
      : Math.hypot(obstacle.halfW ?? 2, obstacle.halfD ?? 2);
    const r = extent + MAX_ACTOR_RADIUS;
    for (let i = cell(obstacle.x - r); i <= cell(obstacle.x + r); i++) {
      for (let j = cell(obstacle.z - r); j <= cell(obstacle.z + r); j++) {
        const id = key(i, j);
        if (!buckets.has(id)) buckets.set(id, []);
        buckets.get(id)!.push(obstacle);
      }
    }
  }

  return (x: number, z: number, actorRadius = 0.45) => {
    const near = buckets.get(key(cell(x), cell(z)));
    if (!near) return true;

    for (const obstacle of near) {
      const dx = x - obstacle.x;
      const dz = z - obstacle.z;
      if (obstacle.kind === 'circle') {
        if (Math.hypot(dx, dz) < (obstacle.radius ?? 0.5) + actorRadius) return false;
        continue;
      }

      const cos = Math.cos(obstacle.yaw ?? 0);
      const sin = Math.sin(obstacle.yaw ?? 0);
      // Transform into the box's local frame, then use a circle-vs-AABB closest point.
      const localX = cos * dx - sin * dz;
      const localZ = sin * dx + cos * dz;
      const halfW = obstacle.halfW ?? 2;
      const halfD = obstacle.halfD ?? 2;
      const nearestX = Math.max(-halfW, Math.min(halfW, localX));
      const nearestZ = Math.max(-halfD, Math.min(halfD, localZ));
      if (Math.hypot(localX - nearestX, localZ - nearestZ) < actorRadius) return false;
    }
    return true;
  };
}
