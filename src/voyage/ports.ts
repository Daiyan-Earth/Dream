import { hull } from './vessel';
import * as T from 'three';
import type { WorldSpec } from '../types';
import { Paint, V, brass, cream, bark, light, moss, sea, TAU, type Shape } from '../dream/paint';
import { realms } from '../districts/atlas';
import { roadPoint } from '../districts/roads';
import { bluffs, ports, buildings, waterY, riverPoint, inlet, pierY, type Port } from './basin';
import type { Patch } from '../dream/gardens';
import { createStream } from '../world/rng';

export function riverMesh() {
  const g = new T.BufferGeometry(),
    pts: number[] = [],
    uv: number[] = [],
    index: number[] = [];
  for (let j = 0; j <= 1536; j++) {
    const angle = (j * TAU) / 1536;
    for (let k = 0; k <= 6; k++) {
      const v = k / 6,
        q = riverPoint(angle, 68 * (v - 0.5) - inlet(angle) * (1 - v));
      pts.push(q.x, waterY, q.z);
      uv.push(j / 1536, v);
      const i = j * 7 + k;
      if (j < 1536 && k < 6) index.push(i, i + 1, i + 7, i + 1, i + 8, i + 7);
    }
  }
  g.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}

const roofs = [0x276773, 0x4886ac, 0xad4131, 0x16554d, 0x953557, 0x692984, 0x343043];
export function piers(w: WorldSpec, add: Patch) {
  for (const port of ports) {
    add(town(port), 'quay/' + port.id, 265);
    const boat = hull();
    const c = Math.cos(port.a),
      s = Math.sin(port.a);
    for (let i = 0; i < boat.positions.length; i += 3) {
      const x = boat.positions[i],
        z = boat.positions[i + 2];
      boat.positions[i] = port.boat.x + x * s + z * c;
      boat.positions[i + 1] += waterY;
      boat.positions[i + 2] = port.boat.z - x * c + z * s;
      const nx = boat.normals[i],
        nz = boat.normals[i + 2];
      boat.normals[i] = nx * s + nz * c;
      boat.normals[i + 2] = -nx * c + nz * s;
    }
    add(boat, 'moored/' + port.id, 175);
    if (port.id) {
      const p = new Paint();
      for (let r = 366; r <= 448; r += 1) {
        const q = roadPoint(port.id, r),
          b = roadPoint(port.id, r + 1),
          yaw = Math.atan2(b.x - q.x, b.z - q.z);
        p.put('box', q.x, 22.87, q.z, 8.9, 0.66, 1.35, r % 3 ? 0x985832 : 0xae7344, 0, 0, 0, yaw);
        if (r % 4 === 0)
          for (const k of [-1, 1]) {
            const x = q.x + k * 4.1 * Math.cos(yaw),
              z = q.z - k * 4.1 * Math.sin(yaw);
            p.put('pillar', x, 23.63, z, 0.17, 1.44, 0.17, bark);
            p.put('round', x, 24.46, z, 0.21, 0.25, 0.21, light, 0.79);
            if (r < 446)
              p.line(new V(x, 24, z), new V(x + 4 * Math.sin(yaw), 24, z + 4 * Math.cos(yaw)), 0.103, bark);
          }
      }
      add(p, 'crossing/' + port.id, 285);
    }
  }
  const rng = createStream(1, w.seed, 'current');
  for (let sector = 0; sector < 24; sector++) {
    const ledge = new Paint();
    const stone = [0x516579, 0x759dc4, 0xb46532, 0x35565b, 0xa67088, 0x4c406c, 0x423340];
    for (const { x, z, a, size, height } of bluffs[sector]) {
      const id = Math.hypot(x, z) < 330 ? 0 : 1 + (Math.round((a * 3) / Math.PI) % 6);
      const ground = Math.min(22, w.terrainHeightAt(x, z));
      const top = ground + height;
      const rock = stone[id];
      if (id === 2) {
        for (let k = 0; k < 5; k++) {
          const r = size * (1 - 0.083 * k);
          ledge.put(
            'pillar',
            x,
            ground + height * k * 0.21,
            z,
            r,
            height * 0.41,
            r,
            k % 2 ? 0xcd8050 : rock,
            0,
            0,
            0.07,
            a,
          );
        }
      } else {
        for (let k = -1; k <= 1; k++) {
          const h = height * (k ? 0.67 : 1);
          ledge.put(
            id === 6 ? 'pillar' : 'dab',
            x + k * size * 0.47,
            ground + h * 0.34,
            z,
            size * 0.84,
            id === 6 ? h * 1.36 : h * 0.83,
            size,
            rock,
            0,
            0,
            0.13,
            a,
            0.12 * k,
          );
        }
      }
      if (id === 1 || id === 6 || id === 2) {
        for (let k = -1; k <= 1; k++)
          ledge.put(
            'shard',
            x + k * 0.51,
            top,
            z,
            0.66,
            1.8 + size * 0.4,
            0.55,
            realms[id].gem,
            0.73,
            0,
            0.1,
            a,
            k * 0.35,
          );
      } else {
        for (let k = -1; k <= 1; k++) {
          const tone =
            k === 0 && id === 4 ? 0xfd9bae : k === 0 && id === 5 ? 0x9271f4 : k === 0 ? 0x71a14a : 0x366d60;
          ledge.put(
            'round',
            x + k * size * 0.61,
            top + height * (0.09 - 0.22 * Math.abs(k)),
            z,
            size * 0.78,
            size * 0.49,
            size * 0.96,
            tone,
            0.04,
            2,
          );
          for (let j = 0; j < 4; j++)
            ledge.put(
              'stem',
              x + k * size * 0.67,
              top - height * 0.16,
              z + size * (j - 1.5) * 0.4,
              0.13,
              height * 0.82 * rng.next(),
              0.14,
              tone,
              0.1,
              2,
            );
        }
      }
    }
    if (ledge.positions.length) add(ledge, 'outcrop/' + sector, 226);
    const p = new Paint();
    for (let j = 0; j < 68; j++) {
      const a = ((sector + rng.next()) * TAU) / 24;
      const sign = j % 2 ? 1 : -1;
      const q = riverPoint(a, sign > 0 ? 13 : -13 - inlet(a));
      if (j % 3 === 1) {
        const b = riverPoint(a, sign > 0 ? 16 : -16 - inlet(a));
        if (
          Math.abs(w.terrainHeightAt(b.x, b.z) - waterY) < 2.2 &&
          ports.every((port) => Math.hypot(port.entry.x - b.x, port.entry.z - b.z) > 13)
        )
          for (let k = -3; k <= 3; k++) {
            const h = 1 + rng.next();
            p.put(
              'shard',
              b.x + k * 0.27,
              16.1,
              b.z + 0.2 * Math.sin(k),
              0.18,
              h,
              0.14,
              k % 2 ? 0x74943d : 0x427145,
              0,
              2,
              0.13,
              a,
              k * 0.145,
            );
            if (!k) p.put('dab', b.x, 16 + h, b.z, 0.12, 0.42, 0.12, brass, 0.15, 2);
          }
      }
      const y = w.terrainHeightAt(q.x, q.z);
      if (y > 16.8) continue;
      p.put('dab', q.x, 15.92, q.z, 0.54, 0.17, 0.47, moss);
      if (j % 3 === 0) p.put('cap', q.x, 16.07, q.z, 0.24, 0.2, 0.24, 0xffb995, 0.5);
      for (let k = 0; k < 4; k++)
        p.put('shard', q.x + k * 0.15, 14.8, q.z, 0.14, 1.05, 0.19, 0x21a78a, 0.25, 2, 0, a, k * 0.19);
    }
    if (p.positions.length) add(p, 'reeds/' + sector, 115);
  }
}
function town(port: Port) {
  const p = new Paint(),
    { id, a, point } = port,
    roof = roofs[id],
    gem = realms[id].gem;
  function stamp(
    kind: Shape,
    d: number,
    s: number,
    y: number,
    x: number,
    h: number,
    z: number,
    color: number,
    glow = 0,
    roll = 0,
    tilt = 0,
    style = 0,
  ) {
    const q = point(d, s);
    p.put(kind, q.x, y, q.z, x, h, z, color, glow, style, tilt, -a, roll);
  }
  for (let i = 0; i <= 46; i++) {
    const d = 9 + 0.5 * i,
      y = pierY(d);
    stamp(
      'box',
      d,
      0,
      y - 0.16,
      6.45,
      0.32,
      0.55,
      i % 3 ? 0x9d613c : 0x754932,
      0,
      0,
      port.sign * Math.atan((pierY(d + 0.25) - pierY(d - 0.25)) * 2),
    );
    if (i % 8 === 0)
      for (const k of [-3, 3]) {
        stamp('pillar', d, k, y - 3.62, 0.19, 9, 0.19, bark);
        stamp('cap', d, k, y + 1, 0.32, 0.42, 0.32, gem, 1);
      }
  }
  // Brass lift platform and silk streamers above the harbor entrance.
  stamp('pillar', 36, 0, 23, 3.2, 0.22, 3.2, sea);
  for (let j = 1; j <= 3; j++) stamp('hoop', 36, 0, 23.18, j, j, j, brass, 0.9, 0, Math.PI / 2);
  for (const k of [-1, 1]) {
    stamp('pillar', 36, k * 3.4, 26, 0.21, 7, 0.21, bark);
    stamp('box', 36, k * 4.35, 28, 1.7, 3.2, 0.12, roof);
    stamp('shard', 36, k * 4.35, 28, 0.54, 1, 0.2, gem, 0.86);
  }
  stamp('hoop', 36, 0, 28, 2, 2, 2, gem, 1.25);
  for (const [d, s] of buildings) {
    const side = port.sign;
    const h = id === 6 ? 8 : id === 1 ? 3 : 4.6;
    stamp('pillar', d, s, 22, 4, 2.4, 4, 0x5c5061);
    stamp(
      id === 5 ? 'stem' : 'box',
      d,
      s,
      23 + h / 2,
      6.2 * (id === 5 ? 0.48 : 1),
      h,
      id === 5 ? 3 : 5.6,
      id === 6 ? 0x533e55 : id === 1 ? 0x9fcdda : cream,
    );
    for (const k of [-2, 2]) {
      stamp('box', d - 3, k + s, 24.9, 1.32, 1.85, 0.26, bark);
      stamp('box', d - 3.16, k + s, 24.9, 0.92, 1.51, 0.14, 0xf79834, 1.02);
      stamp('pillar', d - 3, k * 1.48 + s, 23 + h / 2, 0.21, h, 0.21, bark);
    }
    stamp('box', d - 3, s, 24.28, 1.54, 2.61, 0.26, sea);
    const top = 23 + h;
    if (id === 1 || !id) {
      for (const k of [-1, 1]) {
        stamp('box', d, s + k * 1.85, top + 1.36, 5, 0.35, 7.1, roof, 0, -k * 0.68);
        if (id) stamp('box', d, s + k * 1.85, top + 1.65, 5, 0.33, 7.24, 0xe4f6ff, 0, -k * 0.68);
      }
    } else if (id === 6) {
      stamp('pillar', d, s, top, 4, 0.66, 4, roof);
      for (const k of [-1, 1]) {
        stamp('stem', d, s + k * 1.44, top + 2, 0.91, 5, 0.91, bark);
        stamp('pillar', d, s + k * 1.44, top + 4.5, 0.82, 0.28, 0.82, gem, 1.7);
      }
    } else {
      const tiers = id === 3 ? 3 : 1;
      for (let n = 0; n < tiers; n++)
        stamp(id === 5 || id === 2 ? 'cap' : 'roof', d, s, top + n * 2, 5 - n, 4, 5 - n, roof);
      stamp('shard', d, s, top + tiers * 2 + 2, 0.43, 1.2, 0.43, gem, 1.1);
    }
    if (id === 4 || id === 2)
      for (let j = -4; j <= 4; j++)
        stamp('box', d - 4, s + j * 0.69, 26, 0.7, 0.16, 2.6, j % 2 ? cream : roof, 0, 0, -side * 0.23);
  }
  // Produce stalls facing the quay and strips of planted crops.
  for (const k of [-1, 1]) {
    const s = k * 7;
    stamp('box', 26, s, 23.54, 4.2, 1.08, 1.8, bark);
    for (let j = -3; j <= 3; j++) {
      stamp('box', 26, s + j * 0.62, 26, 0.62, 0.16, 2.6, j % 2 ? roof : cream);
      for (let n = 0; n < 3; n++)
        stamp(
          'round',
          25.6 + n * 0.39,
          s + j * 0.51,
          24.19,
          0.23,
          0.23,
          0.23,
          n === 0 ? gem : n === 1 ? moss : 0xd64429,
        );
    }
    for (const v of [-2, 2]) stamp('pillar', 26, s + v, 24.5, 0.091, 3, 0.091, bark);
    for (let j = 0; j < 8; j++)
      for (let n = 0; n < 7; n++)
        stamp('shard', 44 + n, k * (20 + j * 0.6), 23.39, 0.25, 0.81, 0.29, j % 2 ? moss : brass, 0.1, 0, 0, 2);
  }
  // A broken vaulted passage leads to the engraved memory stone.
  for (let j = 0; j < 5; j++) {
    const d = 41 + j * 2;
    for (const side of [-1, 1]) stamp('dab', d, -27 + side * 3.6, 24, 1.93, 4, 2.9, 0x454961);
    stamp('dab', d, -27, 27.54, 5, 2.1, 3.1, 0x55566a);
    stamp('tip', d, -28.55, 26, 0.38, 1.63, 0.38, gem, 0.74, Math.PI);
  }
  stamp('pillar', 49, -27, 23.5, 0.83, 1, 0.83, bark);
  stamp('shard', 49, -27, 24.9, 0.63, 1, 0.63, gem, 1.56, 0, 0, 3);
  return p;
}
