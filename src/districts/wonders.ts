import * as T from 'three';
import { Paint, V, brass, cream, light, sea, TAU } from '../dream/paint';
import type { PaintUniforms } from '../paint/shaders';
import type { WorldSpec } from '../types';
import { createStream } from '../world/rng';

// One moving assembly per district. Each pivot follows the local landmark,
// independent of the static landscape batches.
function assembly(id: number, seed: number) {
  const p = new Paint(),
    rng = createStream(1, seed, 'mirage ' + id);
  switch (id) {
    case 0:
      for (let i = 0; i < 5; i++) {
        const a = (i * TAU) / 5,
          x = Math.cos(a) * 14,
          y = Math.sin(a) * 14;
        p.put('round', x, y, 0, 1.35, 1.35, 1.35, i % 2 ? sea : cream, 0.68);
        p.put('hoop', x, y, 0, 2.42, 2.42, 2.42, brass, 0.87, 0, 1.04, 0, a);
      }
      break;
    case 1:
      // A ray of blue ice follows the cathedral's thermal current.
      p.put('round', 0, 0, 0, 2.48, 1.08, 4.6, 0x377bac, 0.2);
      p.put('round', 0, -0.4, 0.45, 2.19, 0.81, 4.18, 0xdfffff, 0.57);
      for (const d of [-1, 1]) {
        for (let i = 0; i < 10; i++) {
          const s = i / 10;
          p.put(
            'dab',
            d * (1.54 + s * 8),
            s * s * 2.68,
            -s * s * 4,
            1.18,
            0.7 - 0.53 * s,
            4.2 - 3.56 * s,
            i % 3 ? 0x57b9dc : 0xcaffff,
            0.38,
            0,
            0,
            0,
            d * s * 0.81,
          );
        }
        p.put('round', d * 1.39, 0.14, 3.3, 0.26, 0.24, 0.36, cream, 1.45);
      }
      for (let j = 0; j < 20; j++)
        p.line(
          new V(0, -j * 0.24, -3 - j * 0.73),
          new V(0, -(j + 1) * 0.24, -3 - (j + 1) * 0.73),
          0.42 - j * 0.017,
          light,
          0.96,
        );
      break;
    case 2:
      // The shadow of an eclipse passes over the larger sun.
      p.put('round', 0, 0, 0, 6.3, 6.3, 2.35, 0x602340);
      p.put('hoop', 0, 0, 0, 6.6, 6.6, 6.6, brass, 1.6);
      for (let i = 0; i < 10; i++) p.put('dab', -i * 1.98, 0, 0, 1 - i * 0.08, 1 - i * 0.08, 0.74, brass, 0.96);
      break;
    case 3:
      for (let j = 0; j < 5; j++) {
        const a = (TAU * j) / 5,
          x = Math.cos(a) * 15,
          z = Math.sin(a) * 15,
          y = Math.sin(a) * 4;
        p.put('round', x, y, z, 1.37, 1.74, 3.83, j % 2 ? 0xfc6426 : cream, 0.49, 0, 0, -a);
        for (const d of [-1, 1]) {
          p.put(
            'dab',
            x - 4 * Math.sin(a),
            y + d * 1.04,
            z + 4 * Math.cos(a),
            0.33,
            0.85,
            2.45,
            brass,
            0.63,
            0,
            -d * 0.46,
            -a,
          );
          p.put(
            'round',
            x + d * Math.cos(a) + Math.sin(a) * 1.8,
            y + 0.47,
            z + d * Math.sin(a) - Math.cos(a) * 1.8,
            0.24,
            0.24,
            0.24,
            0x14283e,
          );
        }
      }
      break;
    case 4:
      for (let j = 0; j < 51; j++) {
        const x = rng.range(-26, 26),
          y = rng.range(1, 25),
          z = rng.range(-14, 25);
        p.put('stem', x, y, z, 0.68, 1.64, 0.68, j % 2 ? 0xff673a : 0xffba43, 1.37);
        p.put('pillar', x, y - 0.76, z, 0.73, 0.14, 0.73, brass);
        p.put('round', x, y - 0.81, z, 0.36, 0.31, 0.36, cream, 1.57);
      }
      break;
    case 5:
      // A descending chord of floating, luminous pearls.
      for (let i = -6; i <= 6; i++) {
        const y = 14 + 6 * Math.cos(i * 0.61);
        p.put('round', i * 2.22, y, 0, 0.88, 0.88, 0.88, i % 2 ? light : 0xf58bff, 1.5);
        p.put('hoop', i * 2.22, y, 0, 1.11, 1.11, 1.11, cream, 1.42);
      }
      break;
    case 6:
      for (let i = 0; i < 43; i++) {
        const a = (TAU * i) / 43,
          r = rng.range(26, 37),
          h = rng.range(1.7, 7);
        const x = Math.sin(a) * r,
          z = Math.cos(a) * r,
          y = rng.range(-6, 6);
        p.put('shard', x, y, z, h * 0.54, h, h * 0.62, 0x684464, 0.16, 0, 0.36, a, 0.27);
        p.put('dab', x, y - h * 0.58, z, h * 0.32, h * 0.22, h * 0.33, 0xff5729, 1.67);
      }
  }
  return p.finish();
}

export function wonders(group: T.Group, w: WorldSpec, u: PaintUniforms, mat: T.Material) {
  const items = w.dream.districts.map((s) => {
    const m = new T.Mesh(assembly(s.id, w.seed), mat);
    m.name = 'dream/wonder/' + s.id;
    group.add(m);
    return { s, m };
  });
  return {
    update(eye: T.Vector3, bell: number) {
      const time = u.uTime.value;
      for (const { s, m } of items) {
        const { id, x, z } = s;
        m.visible = (x - eye.x) ** 2 + (z - eye.z) ** 2 < 350 ** 2;
        if (!m.visible) continue;
        const angle = id ? (-(id - 1) * Math.PI) / 3 : 0;
        const d = Math.hypot(s.seal.x - u.uContact.value.x, s.seal.z - u.uContact.value.y);
        const response = 1 - T.MathUtils.smoothstep(d, 2, 18);
        const t = time * 0.21;
        let a = 0,
          b = 0,
          h = 0;
        m.rotation.set(0, angle, 0, 'YXZ');
        switch (id) {
          case 0:
            h = 63;
            b = -10;
            m.rotation.z = t;
            m.rotation.x = 0.45;
            break;
          case 1:
            a = 35 * Math.sin(t * 0.48);
            b = 53 + 22 * Math.cos(t * 0.48);
            h = 55 + 6 * Math.sin(t) - 10 * response;
            m.rotation.y += Math.atan2(35 * Math.cos(t * 0.48), -22 * Math.sin(t * 0.48));
            m.rotation.z = 0.22 * Math.sin(t * 2);
            break;
          case 2:
            a = 13 * Math.sin(t * 0.4);
            b = 11;
            h = 75 + 2 * Math.sin(t);
            break;
          case 3:
            h = 40 + 3 * Math.sin(t) + response * 6;
            m.rotation.y -= t;
            break;
          case 4:
            h = 28 + 3 * Math.sin(t) + response * 7;
            b = 28;
            m.rotation.y += t * 0.19;
            break;
          case 5:
            h = 24 + 4 * Math.sin(t * 3) + response * 5;
            b = 1.6;
            m.rotation.z = 0.19 * Math.sin(t * 2);
            break;
          case 6:
            h = 70 + 5 * Math.sin(t);
            m.rotation.y += t * 0.39;
            m.rotation.x = 0.38;
            break;
        }
        const pulse = 1 + response * 0.08 + 0.17 * Math.sin(Math.PI * T.MathUtils.clamp(bell / 0.7, 0, 1));
        m.scale.setScalar(pulse);
        m.position.set(
          x + a * Math.cos(angle) + b * Math.sin(angle),
          h,
          z + b * Math.cos(angle) - a * Math.sin(angle),
        );
      }
    },
    dispose() {
      for (const { m } of items) {
        group.remove(m);
        m.geometry.dispose();
      }
    },
  };
}
