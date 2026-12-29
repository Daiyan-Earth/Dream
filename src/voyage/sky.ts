import { isles } from '../districts/atlas';
import { distance, ports } from './basin';
import type { WorldSpec, Vec2 } from '../types';
import { Paint, V, cream, light, brass } from '../dream/paint';

// The ground beneath a skywalk remains independently traversable. Only the
// traveler who takes the lift uses this local deck coordinate system.
export function destinations(w: WorldSpec) {
  const a = w.dream.spring,
    f = w.landmarks.ribbon_fields,
    c = w.landmarks.copper_wood;
  return [
    { name: 'Moonfall', x: a.x, z: a.z - 10, y: 30.5, r: 10 },
    { name: 'Cloud Spires', x: w.pond.x, z: w.pond.z, y: 31.3, r: 8 },
    { ...isles[0], r: 21 },
    { name: 'Rain Pavilion', x: 259, z: 94, y: 87, r: 9 },
    { name: 'Sky Village', x: f.x - 34, z: f.z + 28, y: 44.6, r: 11 },
    { ...isles[1], r: 21 },
    { name: 'Star Willow', x: c.x - 24, z: c.z - 40, y: 39.4, r: 8 },
  ];
}
export class Skywalk {
  readonly end;
  readonly origin;
  readonly length;
  readonly yaw;
  private arch = 34;
  constructor(
    w: WorldSpec,
    readonly id: number,
  ) {
    this.origin = ports[id].lift;
    this.end = destinations(w)[id];
    this.length = distance(this.origin, this.end);
    this.yaw = Math.atan2(this.end.x - this.origin.x, this.end.z - this.origin.z);
    // Avoid peaks on generated seeds while keeping the village landings fixed.
    const edge = this.length - this.end.r;
    for (let d = 6; d < edge - 8; d += 3) {
      const q = this.at(d);
      const h = w.terrainHeightAt(q.x, q.z) + 5;
      if (h > q.y) this.arch += (h - q.y) / Math.sin((Math.PI * d) / edge);
    }
  }
  at(d: number, side = 0) {
    const t = Math.min(1, Math.max(0, d / (this.length - this.end.r)));
    const y = 66 + (this.end.y - 66) * t + this.arch * Math.sin(Math.PI * t);
    return {
      x: this.origin.x + Math.sin(this.yaw) * d + Math.cos(this.yaw) * side,
      z: this.origin.z + Math.cos(this.yaw) * d - Math.sin(this.yaw) * side,
      y,
    };
  }
  progress(q: Vec2) {
    return (q.x - this.origin.x) * Math.sin(this.yaw) + (q.z - this.origin.z) * Math.cos(this.yaw);
  }
  height(q: Vec2) {
    const d = this.progress(q);
    return this.at(d).y;
  }
  move(pos: Vec2, dx: number, dz: number) {
    const safe = (x: number, z: number) => {
      const q = { x, z },
        d = this.progress(q);
      if (distance(q, this.end) < this.end.r - 0.32) {
        const u = x - this.end.x,
          v = z - this.end.z;
        if (this.id === 4 || this.id === 1) {
          const s = this.id === 4 ? 13 : 10;
          for (const j of [-1, 0, 1])
            if (Math.hypot(u - j * s * 0.41, v + (j === 0 ? 2 : 0)) < (j === 0 ? 0.27 : 0.15) * s + 0.23)
              return false;
        }
        if ((this.id === 6 || this.id === 3) && distance(q, this.end) < 1.5) return false;
        if (
          this.id === 0 &&
          (Math.hypot(u - 5.88, v + 0.7) < 2.12 ||
            Math.hypot(u - 2.64, v - 2.1) < 1.5 ||
            Math.hypot(u + 4.08, v) < 1.4)
        )
          return false;
        return true;
      }
      return d >= -1 && d <= this.length - this.end.r + 2 && distance(q, this.at(d)) < 2.16;
    };
    const q = { ...pos };
    if (safe(q.x + dx, q.z + dz)) {
      q.x += dx;
      q.z += dz;
    } else if (safe(q.x + dx, q.z)) q.x += dx;
    else if (safe(q.x, q.z + dz)) q.z += dz;
    return { x: q.x, z: q.z, y: this.height(q) };
  }
  paint() {
    const p = new Paint(),
      n = Math.ceil(this.length - this.end.r + 2);
    for (let i = -2; i <= n; i++) {
      const q = this.at(i),
        y = this.height(q),
        rise = this.height(this.at(i + 0.5)) - this.height(this.at(i - 0.5));
      p.put(
        'box',
        q.x,
        y - 0.14,
        q.z,
        5,
        0.28,
        1.01 * Math.hypot(1, rise),
        i % 7 ? 0x51889d : brass,
        0.39,
        0,
        -Math.atan(rise),
        this.yaw,
      );
      if (i % 5 === 0)
        for (const s of [-2.39, 2.39]) {
          const a = this.at(i, s),
            b = this.at(i + 5, s);
          p.put('pillar', a.x, y + 0.36, a.z, 0.1, 1.61, 0.1, brass);
          p.put('shard', a.x, y + 1.38, a.z, 0.18, 0.42, 0.18, light, 1.46);
          if (i + 5 <= n)
            p.line(new V(a.x, y + 0.96, a.z), new V(b.x, this.height(b) + 0.96, b.z), 0.045, cream, 1.1, true);
        }
      if (i % 18 === 0) p.put('shard', q.x, y - 1.46, q.z, 1.52, 2.55, 1.52, light, 0.62);
    }
    return p;
  }
}
