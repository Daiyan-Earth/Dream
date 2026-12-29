import * as T from 'three';
import type { WorldSpec } from '../types';
import type { PaintUniforms } from '../paint/shaders';
import { Paint, V, brass, light, cream, TAU } from './paint';

function animal(id: number) {
  const body = new Paint(),
    limb = new Paint(),
    head = new Paint();
  if (id < 2) {
    const stag = id === 0,
      coat = stag ? 0x83537f : 0xdd5128;
    body.put('round', 0, 0, 0, 0.29, 0.35, 0.69, coat);
    body.put('dab', 0, -0.14, 0.09, 0.285, 0.24, 0.56, cream);
    for (const side of [-1, 1]) {
      for (let j = 0; j < 5; j++)
        body.put('dab', side * 0.26, 0.1 + Math.sin(j) * 0.06, (j - 2) * 0.15, 0.032, 0.044, 0.047, light, 0.86);
      head.put('tip', side * 0.155, 0.26, 0.01, 0.11, 0.36, 0.102, coat, 0, 0, 0, 0, -side * 0.46);
      head.put('dab', side * 0.162, 0.035, 0.154, 0.047, 0.05, 0.066, 0x201638);
      if (stag) {
        const a = new V(0.08 * side, 0.17, 0),
          b = new V(0.34 * side, 0.61, -0.16),
          c = new V(0.38 * side, 0.94, -0.13);
        head.line(a, b, 0.045, brass, 0.66);
        head.line(b, c, 0.033, light, 1.15);
        head.line(b, new V(side * 0.59, 0.83, -0.19), 0.032, light, 1);
        head.line(a.clone().lerp(b, 0.63), new V(0.19 * side, 0.79, -0.09), 0.03, brass, 1);
      }
    }
    const tail = new V(0, 0.18, stag ? -0.77 : -1.27);
    body.line(new V(0, 0, -0.48), tail, stag ? 0.09 : 0.21, coat);
    body.put('dab', 0, 0.19, tail.z, 0.11, 0.14, stag ? 0.12 : 0.24, cream, 0.27);
    head.put('round', 0, 0, 0, 0.21, 0.22, 0.26, coat);
    head.put('dab', 0, -0.064, 0.22, 0.141, 0.14, 0.24, cream);
    head.put('dab', 0, -0.04, 0.414, 0.09, 0.06, 0.056, 0x351d37);
    const l = stag ? 0.91 : 0.53;
    limb.line(new V(), new V(0, -l * 0.53, -0.055), 0.083, coat);
    limb.line(new V(0, -l * 0.53, -0.055), new V(0, -l, 0), 0.061, 0x4d3455);
  } else if (id === 2) {
    body.put('round', 0, 0, 0, 0.37, 0.41, 1.15, 0x39b2cf, 0.42);
    body.put('dab', 0, -0.16, 0.17, 0.34, 0.29, 0.86, cream, 0.42);
    for (const sign of [-1, 1]) {
      body.put('dab', sign * 0.26, 0.11, 0.61, 0.075, 0.08, 0.082, 0x243253);
      body.put('dab', sign * 0.31, 0.135, 0.65, 0.021, 0.02, 0.028, cream, 1.25);
      limb.put('dab', sign * 0.22, 0, -0.32, 0.24, 0.052, 0.58, light, 0.82, 0, 0.14, -sign * 0.47);
    }
    head.put('dab', 0.48, 0, -0.12, 0.66, 0.08, 0.27, 0x718cf3, 0.75, 0, 0, 0.43);
  } else {
    body.put('cap', 0, 0, 0, 0.52, 0.52, 0.52, 0xb175e4, 0.66);
    body.put('round', 0, 0, 0, 0.48, 0.17, 0.48, light, 1.3);
    for (let j = 0; j < 7; j++) {
      const t = (j * TAU) / 7;
      limb.line(
        new V(0.31 * Math.cos(t), 0, 0.31 * Math.sin(t)),
        new V(0.21 * Math.cos(t), -0.91 - 0.24 * Math.sin(t * 3), 0.21 * Math.sin(t)),
        0.019,
        light,
        0.95,
      );
    }
  }
  return [body, limb, head].map((p) => p.finish());
}
export function fauna(group: T.Group, w: WorldSpec, u: PaintUniforms, mat: T.ShaderMaterial) {
  const species = [0, 1, 2, 3].map(animal);
  const a = w.dream.spring;
  const homes = [
    ...w.dream.wild.map((p, i) => ({ ...p, id: i % 2 })),
    ...[a, w.pond, ...w.dream.sites].map((p, i) => ({
      x: p.x,
      y: 'waterY' in p ? p.waterY : p.y,
      z: p.z,
      id: i < 2 ? 2 : 3,
    })),
  ];
  const creatures = homes.map((p, i) => {
    const root = new T.Group(),
      [body, limb, head] = species[p.id];
    root.name = ['star stag', 'ember fox', 'sky koi', 'lantern jelly'][p.id];
    const part = (g: T.BufferGeometry, x = 0, y = 0, z = 0) => {
      const m = new T.Mesh(g, mat);
      m.position.set(x, y, z);
      root.add(m);
      return m;
    };
    part(body);
    const legs: T.Mesh[] = [];
    if (p.id < 2) {
      root.scale.setScalar(p.id === 0 ? 1.21 : 0.81);
      for (const side of [-1, 1])
        for (const end of [-1, 1]) legs.push(part(limb, side * 0.154, -0.08, end * 0.38));
      const neck = part(head, 0, 0.07, 0.44);
      const chest = new Paint();
      const h = p.id === 0 ? 0.52 : 0.21;
      chest.line(new V(), new V(0, h, 0.26), 0.212, p.id === 0 ? 0x83537f : 0xdd5128);
      const pivot = part(chest.finish(), 0, 0.08, 0.44);
      root.remove(neck);
      pivot.add(neck);
      neck.position.set(0, h, 0.26);
      legs.push(pivot);
    } else {
      legs.push(part(limb, 0, 0, p.id === 2 ? -0.88 : 0));
      if (p.id === 2) {
        legs.push(part(head), part(head));
        legs[2].scale.x = -1;
        root.scale.setScalar(i % 2 ? 2.7 : 2.2);
      }
    }
    group.add(root);
    return { p, root, legs, phase: i * 2.4, angle: i * 2.4 };
  });
  let last = u.uTime.value;
  return {
    update(eye: T.Vector3, range: number, bell=0) {
      const time = u.uTime.value,
        dt = T.MathUtils.clamp(time - last, 0, 0.12);
      last = time;
      for (const c of creatures) {
        const { p, root, legs, phase } = c,
          fly = p.id >= 2;
        root.visible = Math.hypot(eye.x - p.x, eye.z - p.z) < (fly ? 130 : 59) * range;
        if (!root.visible) continue;
        const t = time + phase;
        if (!fly) {
          const near = Math.hypot(root.position.x - u.uContact.value.x, root.position.z - u.uContact.value.y) < (bell > 0 ? 21 : 6);
          const pace = near ? 1.1 : 0.32 * T.MathUtils.smoothstep(Math.sin(t * 0.47), -0.61, 0.26);
          c.angle += dt * pace;
          const x = p.x + Math.sin(c.angle) * 3,
            z = p.z + Math.cos(c.angle) * 3;
          root.position.set(x, w.terrainHeightAt(x, z) + (p.id === 0 ? 1.19 : 0.5), z);
          root.rotation.y = c.angle + Math.PI / 2;
          for (let j = 0; j < 4; j++)
            legs[j].rotation.x =
              Math.sin(c.angle * 15 + (j === 0 || j === 3 ? 0 : Math.PI)) * Math.min(0.76, pace * 1.5);
          legs[4].rotation.x = near
            ? -0.07
            : 1.37 * (1 - T.MathUtils.smoothstep(pace, 0.015, 0.21)) + 0.08 * Math.sin(t * 2);
        } else {
          const koi = p.id === 2,
            r = koi ? 10 : 2.6,
            s = koi ? 0.21 : 0.56;
          root.position.set(
            p.x + Math.sin(t * s) * r,
            p.y + (koi ? 11 : 3) + Math.sin(t * 0.81) * (koi ? 2 : 0.58),
            p.z + Math.cos(t * s) * r,
          );
          root.rotation.y = t * s + Math.PI / 2;
          legs[0].rotation[koi ? 'y' : 'x'] = Math.sin(t * 2.48) * (koi ? 0.69 : 0.32);
          if (koi) {
            legs[1].rotation.z = 0.48 * Math.sin(t * 2);
            legs[2].rotation.z = -legs[1].rotation.z;
          } else root.scale.y = 0.94 + 0.12 * Math.sin(t * 2.48);
        }
      }
    },
    dispose() {
      for (const { root, legs, p } of creatures) {
        group.remove(root);
        if (p.id < 2) legs[4].geometry.dispose();
      }
      for (const g of species.flat()) g.dispose();
    },
  };
}
