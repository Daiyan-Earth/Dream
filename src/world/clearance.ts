import type { Collider } from '../types';

// Include each obstacle in every intersected cell. This also covers long bridge rails.
export function createClearanceIndex(obstacles: Collider[]) {
  const buckets = new Map<number, Collider[]>();
  const cell = (v: number) => Math.floor(v / 16);
  const key = (i: number, j: number) => i * 1024 + j;
  for (const c of obstacles) {
    const r = 0.45 + (c.kind === 'circle' ? c.radius ?? 0.5 : Math.hypot(c.halfW ?? 2, c.halfD ?? 2));
    for (let i = cell(c.x-r); i <= cell(c.x+r); i++) {
      for (let j = cell(c.z-r); j <= cell(c.z+r); j++) {
        const id = key(i,j);
        if (!buckets.has(id)) buckets.set(id, []);
        buckets.get(id)!.push(c);
      }
    }
  }
  return (x: number, z: number) => {
    const near = buckets.get(key(cell(x), cell(z)));
    if (!near) return true;
    for (const c of near) {
      const dx = x-c.x, dz = z-c.z;
      if (c.kind === 'circle') {
        if (Math.hypot(dx,dz) < (c.radius ?? 0.5) + 0.45) return false;
      } else {
        const a = Math.cos(c.yaw ?? 0), b = Math.sin(c.yaw ?? 0);
        // Inverse of Three's rotation about Y.
        if (Math.abs(a*dx-b*dz) < (c.halfW ?? 2)+0.45 &&
            Math.abs(b*dx+a*dz) < (c.halfD ?? 2)+0.45) return false;
      }
    }
    return true;
  };
}
