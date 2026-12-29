import type { DistrictSite, Scenery } from '../districts/atlas';
import type { WorldSpec, Vec3, Collider } from '../types';
import { createClearanceIndex } from '../world/clearance';
import { createStream } from '../world/rng';

export interface DreamSite extends Vec3 {
  kind: 'willow' | 'gate';
  variant: number;
}
export interface DreamLayout {
  sites: DreamSite[];
  spring: Vec3;
  wild: Vec3[];
  beds: Vec3[];
  districts: DistrictSite[];
  scenery: Scenery[];
}
export function layoutDream(w: Omit<WorldSpec, 'dream'>): DreamLayout {
  const rng = createStream(1, w.seed, 'moon gardens');
  const impact = w.river.reduce((a, b) => (Math.abs(a.x + 34) < Math.abs(b.x + 34) ? a : b));
  const spring = { x: impact.x, y: impact.waterY, z: impact.z };
  const free = createClearanceIndex(w.colliders);
  const sites: DreamSite[] = [],
    wild: Vec3[] = [];
  const blocks: Collider[] = [];
  const valid = (x: number, z: number, r: number) => {
    if (
      !free(x, z, Math.min(1.5, r)) ||
      w.riverInfoAt(x, z).distToEdge < r + 1 ||
      w.roadInfoAt(x, z).factor > 0.01
    )
      return false;
    if (
      w.seats.some((s) => Math.hypot(x - s.x, z - s.z) < r + 6) ||
      Math.hypot(x - w.spawn.x, z - w.spawn.z) < 10 ||
      Math.hypot(x - w.initialBike.x, z - w.initialBike.z) < 8
    )
      return false;
    if (
      w.trees.some((s) => Math.hypot(x - s.x, z - s.z) < r + 1.3) ||
      w.buildings.some((s) => Math.hypot(x - s.x, z - s.z) < r + Math.hypot(s.width, s.depth) * 0.6 + 2)
    )
      return false;
    if (sites.some((s) => Math.hypot(x - s.x, z - s.z) < r + 7)) return false;
    return !w.roads.some((road) => road.points.some((p) => Math.hypot(x - p.x, z - p.z) < p.width / 2 + r + 3));
  };
  const { copper_wood: c, northlight_ridge: n, ribbon_fields: f } = w.landmarks;
  const anchors = [
    [spring.x, spring.z + 15],
    [c.x, c.z],
    [w.pond.x + 41, w.pond.z],
    [w.spawn.x + 17, w.spawn.z - 24],
    [c.x + 26, c.z - 28],
    [f.x + 30, f.z],
    [n.x, n.z + 38],
    [w.pond.x - 40, w.pond.z - 15],
  ];
  anchors.forEach(([cx, cz], i) => {
    const gate = i < 3;
    for (let j = 0; j < 100; j++) {
      const a = rng.next() * 6.283,
        r = j * 0.36,
        x = cx + Math.sin(a) * r,
        z = cz + Math.cos(a) * r;
      if (!valid(x, z, gate ? 4 : 3.5)) continue;
      const y = w.terrainHeightAt(x, z);
      const offsets = gate ? [-2.4, 2.4] : [0];
      if (offsets.some((dx) => !free(x + dx, z, 1.5) || Math.abs(w.terrainHeightAt(x + dx, z) - y) > 0.65))
        continue;
      sites.push({ x, y, z, kind: gate ? 'gate' : 'willow', variant: gate ? i : i - 3 });
      for (const dx of offsets)
        blocks.push({
          x: x + dx,
          z,
          kind: 'circle',
          radius: gate ? 0.82 : 1.32,
          label: gate ? 'moon gate' : 'star willow',
        });
      break;
    }
  });
  // Reserve small meadows with a clear circular route for ground wildlife.
  for (const [cx, cz] of anchors.concat([
    [w.spawn.x - 13, w.spawn.z - 21],
    [c.x - 20, c.z + 21],
  ])) {
    for (let j = 0; j < 60; j++) {
      const x = cx + rng.range(-23, 23),
        z = cz + rng.range(-23, 23);
      if (!valid(x, z, 4) || wild.some((p) => Math.hypot(p.x - x, p.z - z) < 9)) continue;
      let ok = true;
      for (let k = 0; k < 16; k++) {
        const u = x + 3 * Math.sin((k * Math.PI) / 8),
          v = z + 3 * Math.cos((k * Math.PI) / 8);
        if (!free(u, v, 1.5) || w.riverInfoAt(u, v).distToEdge < 1 || w.roadInfoAt(u, v).factor > 0.1) {
          ok = false;
          break;
        }
      }
      if (ok) {
        wild.push({ x, y: w.terrainHeightAt(x, z), z });
        break;
      }
    }
  }
  w.colliders.push(...blocks);
  return { sites, spring, wild, beds: [], districts: [], scenery: [] };
}
