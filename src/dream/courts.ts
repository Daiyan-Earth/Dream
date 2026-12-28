import type { WorldSpec, Vec3 } from '../types';
import { createClearanceIndex } from '../world/clearance';

// Reserve the actual garden footprint, including its stone edging. Never
// decorate a shortcut, the center of the square, or the approach to a seat.
export function reserveBeds(w: WorldSpec) {
  const beds: Vec3[] = [];
  const free = createClearanceIndex(w.colliders);
  const square = w.landmarks.mill_green;
  function tryBed(x: number, z: number) {
    if (
      !free(x, z, 1.4) ||
      w.riverInfoAt(x, z).distToEdge < 3 ||
      w.seats.some((s) => Math.hypot(s.x - x, s.z - z) < 4) ||
      w.dream.wild.some((h) => Math.hypot(h.x - x, h.z - z) < 6) ||
      beds.some((b) => Math.hypot(b.x - x, b.z - z) < 3.5) ||
      w.roads.some((r) => r.points.some((p) => Math.hypot(p.x - x, p.z - z) < p.width / 2 + 3.5))
    )
      return;
    const y = w.terrainHeightAt(x, z);
    for (let i = 0; i < 8; i++) {
      const ax = x + Math.sin((i * Math.PI) / 4) * 1.45,
        az = z + Math.cos((i * Math.PI) / 4) * 1.45;
      if (w.roadInfoAt(ax, az).factor > 0.01 || Math.abs(y - w.terrainHeightAt(ax, az)) > 0.28) return;
    }
    beds.push({ x, y, z });
    w.colliders.push({ kind: 'circle', x, z, radius: 1.14, label: 'raised garden' });
  }
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8;
    tryBed(square.x + Math.sin(a) * 10.8, square.z + Math.cos(a) * 10.8);
  }
  for (const b of w.buildings) {
    if (!['farmstead', 'cottage', 'cabin'].includes(b.kind)) continue;
    const dx = (b.variant % 2 ? 1 : -1) * (b.width * 0.5 + 1.9),
      dz = -b.depth * 0.16;
    tryBed(b.x + dx * Math.cos(b.yaw) + dz * Math.sin(b.yaw), b.z - dx * Math.sin(b.yaw) + dz * Math.cos(b.yaw));
  }
  return beds;
}
