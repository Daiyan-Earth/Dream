import { roadPoint } from './roads';
import * as T from 'three';
import type { WorldSpec } from '../types';
import type { PaintUniforms } from '../paint/shaders';
import { Paint, V, brass, bark, cream, sea } from '../dream/paint';
import { axis, realms } from './atlas';

// Masked wardens follow the verge by day and keep vigil beside the ring by night.
export function keepers(group: T.Group, w: WorldSpec, u: PaintUniforms, mat: T.Material) {
  const wardens = w.dream.districts.map(({ id, seal }) => {
    const a = axis(id || 1, 1),
      gem = realms[id].gem;
    const p = new Paint(),
      arm = new Paint();
    p.put('stem', 0, 0.59, 0, 0.36, 0.89, 0.36, sea);
    p.put('pillar', 0, 0.18, 0, 0.37, 0.06, 0.37, brass);
    p.put('round', 0, 0.99, 0, 0.36, 0.17, 0.32, gem);
    p.put('round', 0, 1.26, 0, 0.295, 0.32, 0.29, bark);
    p.put('round', 0, 1.24, 0.2, 0.249, 0.225, 0.15, cream);
    for (const k of [-1, 1]) {
      p.put('dab', k * 0.11, 1.27, 0.337, 0.034, 0.057, 0.024, bark);
      p.put('shard', k * 0.2, 1.24, 0.31, 0.021, 0.064, 0.014, gem, 0.5);
      p.put('shard', k * 0.43, 1.34, 0, 0.04, 0.14, 0.04, gem, 0.82);
    }
    p.put('roof', 0, 1.46, 0, 0.55, 0.44, 0.55, sea);
    p.put('pillar', 0, 1.46, 0, 0.54, 0.041, 0.54, brass);
    p.put('shard', 0, 1.93, 0, 0.058, 0.142, 0.058, gem, 0.8);
    arm.line(new V(), new V(0.31, -0.15, 0.18), 0.108, sea);
    arm.put('round', 0.31, -0.15, 0.18, 0.082, 0.082, 0.082, cream);
    arm.put('pillar', 0.35, -0.1, 0.18, 0.027, 1.35, 0.027, bark);
    arm.put('hoop', 0.35, 0.58, 0.18, 0.18, 0.18, 0.18, brass);
    arm.put('shard', 0.35, 0.58, 0.18, 0.105, 0.19, 0.105, gem, 1.7);
    const root = new T.Mesh(p.finish(), mat),
      hand = new T.Mesh(arm.finish(), mat);
    root.name = 'Keeper of ' + realms[id].name;
    hand.position.set(0.24, 0.92, 0);
    root.add(hand);
    group.add(root);
    return { root, hand, id, a, seal };
  });
  return {
    update(eye: T.Vector3, range: number, hour: number, bell: number) {
      const daylight = T.MathUtils.smoothstep(hour, 6, 8) * (1 - T.MathUtils.smoothstep(hour, 17, 19));
      for (const { root, hand, id, a, seal } of wardens) {
        root.visible = Math.hypot(eye.x - seal.x, eye.z - seal.z) < 90 * range;
        if (!root.visible) continue;
        const t = u.uTime.value + id * 3;
        const walk = daylight * (1 + Math.sin(t * 0.163)) * (id ? 6 : 1.2) + 3;
        const { x, z } = id ? roadPoint(id, 586 - walk, -2.79) : { x: seal.x - 3.1, z: seal.z + walk };
        root.position.set(x, w.surfaceHeightAt(x, z) + 0.18 + 0.08 * Math.sin(t * 2), z);
        const dx = u.uContact.value.x - x,
          dz = u.uContact.value.y - z;
        const d = Math.hypot(dx, dz),
          greet = d < 8 || (bell > 0 && d < 24);
        root.rotation.y = greet ? Math.atan2(dx, dz) : Math.atan2(-a.z, a.x) + 0.6 * Math.cos(0.163 * t);
        hand.rotation.z = greet ? 0.55 + 0.21 * Math.sin(t * 6) : 0.18 * (1 - daylight);
      }
    },
    dispose() {
      for (const { root, hand } of wardens) {
        group.remove(root);
        root.geometry.dispose();
        hand.geometry.dispose();
      }
    },
  };
}
