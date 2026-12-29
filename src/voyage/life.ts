import * as T from 'three';
import { Paint, V, bark, cream, brass, sea } from '../dream/paint';
import { ports, riverPoint, waterY, distance } from './basin';
import { realms } from '../districts/atlas';
import type { PaintUniforms } from '../paint/shaders';

function merchant(id: number) {
  const p = new Paint(),
    col = realms[id].ground;
  p.put('stem', 0, 0.87, 0, 0.37, 1, 0.34, col);
  p.put('pillar', 0, 0.57, 0, 0.35, 0.08, 0.35, brass);
  p.put('round', 0, 1.53, 0, 0.27, 0.3, 0.26, id % 2 ? 0xa96341 : 0xe0a073);
  for (const k of [-1, 1]) {
    p.put('round', k * 0.1, 1.55, 0.245, 0.025, 0.045, 0.024, bark);
    p.put('pillar', k * 0.145, 0.27, 0, 0.097, 0.55, 0.097, bark);
    p.put('dab', k * 0.145, 0.13, 0.05, 0.14, 0.14, 0.23, 0x292134);
    p.line(new V(k * 0.22, 1.19, 0), new V(k * 0.31, 0.92, 0.34), 0.117, sea);
  }
  p.put(id % 2 ? 'cap' : 'roof', 0, 1.68, 0, 0.49, 0.25 + id * 0.05, 0.49, id === 6 ? brass : bark);
  p.put('shard', 0.15, 1.97, 0, 0.06, 0.27, 0.09, realms[id].gem, 0.8, 0, 0, 0, -0.62);
  p.put('box', 0, 0.91, 0.39, 0.68, 0.26, 0.45, 0x925a3b);
  for (let j = -1; j <= 1; j++)
    p.put('round', 0.19 * j, 1.04, 0.4, 0.11, 0.11, 0.11, id % 2 ? 0xff6734 : 0x72ac36);
  return p.finish();
}
function flock(fish: boolean, id: number) {
  const p = new Paint();
  for (let j = -3; j <= 3; j++) {
    const x = j * 1.57,
      z = -Math.abs(j) * 1.73;
    if (fish) {
      p.put('round', x, 0, z, 0.23, 0.24, 0.72, j % 2 ? realms[id].gem : 0xff7544, 0.6);
      p.put('dab', x, 0, z - 0.73, 0.12, 0.34, 0.33, cream, 0.44);
    } else {
      p.put('round', x, 0, z, 0.19, 0.22, 0.52, id === 6 ? bark : cream);
      p.line(new V(x, 0, z + 0.23), new V(x, 0.39, z + 0.71), 0.084, cream);
      p.put('dab', x, 0.38, z + 0.85, 0.082, 0.06, 0.24, brass);
      for (const k of [-1, 1]) p.put('dab', x + k * 0.43, 0.05, z, 0.56, 0.059, 0.29, realms[id].gem, 0.24, 5);
    }
  }
  return p.finish();
}
export function harborLife(group: T.Group, mat: T.Material, u: PaintUniforms) {
  const parts: T.Mesh[] = [];
  function mesh(g: T.BufferGeometry) {
    const m = new T.Mesh(g, mat);
    group.add(m);
    parts.push(m);
    return m;
  }
  const groups = ports.map((p) => {
    const g = merchant(p.id);
    return {
      p,
      vendors: [mesh(g), mesh(g), mesh(g)],
      shoal: mesh(flock(true, p.id)),
      birds: mesh(flock(false, p.id)),
    };
  });
  return {
    update(eye: T.Vector3, hour: number, season: number, factor: number) {
      const t = u.uTime.value;
      for (const { p, vendors, shoal, birds } of groups) {
        const near = distance(eye, p.entry) < 115 * factor;
        vendors.forEach((v, i) => {
          v.visible = near && (i === 0 || (hour >= 6 && hour < 20));
          if (!v.visible) return;
          const cycle = t * 0.41 + i * 2.12 + p.id;
          const station = i === 0 ? p.point(26, -3.8) : p.point(34 + 5 * Math.sin(cycle * 0.35), i === 1 ? 6 : -5);
          const dx = u.uContact.value.x - station.x,
            dz = u.uContact.value.y - station.z;
          const greeting = dx * dx + dz * dz < 25;
          v.position.set(station.x, 23 + (i ? Math.abs(Math.sin(cycle * 6)) * 0.075 : 0), station.z);
          v.rotation.y = greeting
            ? Math.atan2(dx, dz)
            : -p.a + (i === 0 ? Math.PI : Math.cos(cycle * 0.35) > 0 ? 0 : Math.PI);
          v.rotation.x = greeting ? 0.12 * Math.sin(t * 3) : 0;
        });
        for (const m of [birds, shoal]) {
          const fly = m === birds,
            phase = t * (fly ? 0.017 : 0.006) * (season === 2 ? -1 : 1) + p.a + season * 0.157;
          const q = riverPoint(phase),
            ahead = riverPoint(phase + 0.01);
          m.visible = distance(q, eye) < (fly ? 218 : 80) * factor;
          if (!m.visible) continue;
          const flee =
            1 - T.MathUtils.smoothstep(Math.hypot(q.x - u.uContact.value.x, q.z - u.uContact.value.y), 2, 16);
          m.position.set(
            q.x,
            fly
              ? 41 + season * 3 + 4 * Math.sin(t * 0.24 + p.id) + flee * 5
              : waterY - 0.17 + Math.max(0, Math.sin(t * 2.1)) ** 7 * 0.74 - flee * 2,
            q.z,
          );
          m.rotation.y = Math.atan2(ahead.x - q.x, ahead.z - q.z) + (season === 2 ? Math.PI : 0);
        }
      }
    },
    dispose() {
      for (const p of parts) group.remove(p);
      for (const g of new Set(parts.map((m) => m.geometry))) g.dispose();
    },
  };
}
