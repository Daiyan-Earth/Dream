import {destinations} from "../voyage/sky";
import type { WorldSpec } from '../types';
import { createStream } from '../world/rng';
import { crystal, willow, type Patch } from './gardens';
import { Paint, V, TAU, bark, sea, cream, brass, light, moss } from './paint';

const tiles = [0x1a666f, 0x7a457a, 0x284482, 0xbe5857, 0x52747f];
function turret(p: Paint, x: number, y: number, z: number, s: number, k: number) {
  const col = tiles[k % 5];
  p.put('pillar', x, y + 1.18 * s, z, s, 2.5 * s, s, cream);
  for (let j = 0; j < 8; j++) {
    const a = (j * TAU) / 8;
    p.put(
      'box',
      x + Math.sin(a) * s,
      y + 1.42 * s,
      z + Math.cos(a) * s,
      0.35 * s,
      0.91 * s,
      0.11 * s,
      bark,
      0,
      0,
      0,
      a,
    );
    p.put(
      'box',
      x + Math.sin(a) * 1.06 * s,
      y + 1.43 * s,
      z + Math.cos(a) * 1.06 * s,
      0.22 * s,
      0.72 * s,
      0.09 * s,
      0xffb145,
      1.35,
      0,
      0,
      a,
    );
  }
  for (const h of [0.28, 2.3, 3.03]) {
    p.put('pillar', x, y + h * s, z, 1.13 * s, 0.12 * s, 1.13 * s, brass, 0.2);
  }
  p.put('roof', x, y + 2.37 * s, z, 1.76 * s, 2.1 * s, 1.76 * s, col);
  p.put('roof', x, y + 3.05 * s, z, 1.13 * s, 2.44 * s, 1.13 * s, col);
  p.put('shard', x, y + 5.52 * s, z, 0.19 * s, 0.45 * s, 0.19 * s, cream, 1);
  if (k % 2 === 0) p.put('hoop', x, y + 5.55 * s, z, 0.55 * s, 0.55 * s, s, brass, 0.66);
}
export function skylands(w: WorldSpec, add: Patch) {
  const r = createStream(1, w.seed, 'suspended gardens');
  const { spring: a } = w.dream,
    f = w.landmarks.ribbon_fields,
    c = w.landmarks.copper_wood;
  function island(x: number, y: number, z: number, s: number, k: number) {
    const p = new Paint();
    p.put('dab', x, y - s * 0.29, z, s * 1.12, s * 0.38, s, 0x454263);
    p.put('round', x, y - s * 0.07, z, s * 1.05, s * 0.17, s * 0.96, moss);
    for (let j = 0; j < 23; j++) {
      const t = j * 2.4,
        l = s * r.range(0.24, 0.76),
        d = s * r.range(0.42, 0.97),
        bx = x + d * Math.sin(t),
        bz = z + d * Math.cos(t) * 0.9;
      p.put(
        'shard',
        bx,
        y - l * 0.47,
        bz,
        s * 0.25,
        l * 0.79,
        s * 0.245,
        r.pick([0x544e75, 0x49516e, 0x355174, 0x6d577c]),
        0,
        0,
        0.14,
        t,
        0.14,
      );
      p.put(
        'dab',
        bx,
        y + s * 0.025,
        bz,
        s * 0.29,
        s * 0.13,
        s * 0.25,
        r.pick([0x71be81, 0x388985, 0x427f61]),
        0,
        2,
      );
      if (j % 3 === 1) {
        p.line(new V(bx, y - l * 0.52, bz), new V(bx + 0.42, y - l * 1.67, bz), 0.09, brass);
        p.put('shard', bx + 0.42, y - l * 1.67, bz, 0.31, 0.98, 0.31, light, 1.5);
      }
    }
    const top = y + s * 0.065;
    if (k === 0) {
      willow(p, x - s * 0.34, top, z, s * 0.103, 2, r);
      turret(p, x + s * 0.49, top, z - 0.7, s * 0.16, 0);
      turret(p, x + s * 0.22, top, z + 2.1, s * 0.104, 1);
      p.put('round', x, y + 0.92, z + 5.3, 3.35, 0.48, 6, light, 0.52);
    } else if (k === 1) {
      for (let j = 0; j < 3; j++)
        turret(p, x + (j - 1) * s * 0.41, top, z + (j % 2) * -2, s * (j === 1 ? 0.27 : 0.15), j + 1);
    } else if (k === 2) willow(p, x, top, z, s * 0.108, 1, r);
    else crystal(p, x, top, z, s * 0.98, k);
    add(p, 'island-' + k);
  }
  for (const [i, q] of destinations(w).entries()) {
    if (i === 2 || i === 5) continue;
    const deck = new Paint();
    deck.put('pillar', q.x, q.y - 0.29, q.z, q.r, 0.58, q.r, sea);
    deck.put('hoop', q.x, q.y + 0.02, q.z, q.r, q.r, 0.38, brass, 0.62, 0, Math.PI / 2);
    if (i === 3) {
      deck.put('tip', q.x, q.y - 6, q.z, 9, 12, 9, 0x434764, 0, 0, Math.PI);
      turret(deck, q.x, q.y, q.z, 1.2, 2);
    }
    add(deck, 'sky-floor/' + i);
  }
  island(a.x, 29, a.z - 10, 12, 0);
  island(a.x - 25, 39, a.z - 21, 4.3, 3);
  island(a.x + 23, 24, a.z - 13, 3, 4);
  island(f.x - 34, 43, f.z + 28, 13, 1);
  island(c.x - 24, 38, c.z - 40, 10, 2);
  island(w.pond.x, 30, w.pond.z, 10, 1);
  for (let i = 0; i < 14; i++) {
    const t = i * 2.4;
    island(
      Math.sin(t) * r.range(190, 280),
      r.range(49, 81),
      Math.cos(t) * r.range(190, 280),
      r.range(2.6, 6.8),
      3 + (i % 4),
    );
  }
  // Crown the existing occupied buildings. Keep the original footprints, doors and stalls.
  for (const b of w.buildings) {
    if (b.kind === 'windmill') {
      const p = new Paint();
      const top = b.y + b.height + b.roofHeight * 0.95;
      p.line(new V(b.x, top - 0.48, b.z), new V(b.x, top + 1, b.z), 0.13, brass);
      p.put('hoop', b.x, top + 1.94, b.z, 1.18, 1.18, 1.25, brass, 0.82, 0, 0, b.yaw);
      p.put('shard', b.x, top + 1.94, b.z, 0.48, 0.95, 0.48, light, 1.12, 3);
      for (let j = 0; j < 16; j++) {
        const t = (j * TAU) / 16;
        const x = b.x + 3.66 * Math.sin(t),
          z = b.z + 3.66 * Math.cos(t);
        p.put('shard', x, b.y + 5.04, z, 0.13, 0.39, 0.13, j % 2 ? cream : light, 0.95);
      }
      add(p, 'star-mill');
      continue;
    }
    if (['fountain', 'jetty'].includes(b.kind)) continue;
    const p = new Paint(),
      h = b.y + b.height + b.roofHeight + 0.32;
    const k = ['bakery', 'shop', 'cottage', 'farmstead', 'cabin'].indexOf(b.kind);
    const local = (dx: number, y: number, dz: number) =>
      new V(
        b.x + dx * Math.cos(b.yaw) + dz * Math.sin(b.yaw),
        y,
        b.z - dx * Math.sin(b.yaw) + dz * Math.cos(b.yaw),
      );
    const at = local(0, h, b.depth * 0.16);
    if (b.kind === 'cottage' && b.variant % 3 === 0) {
      // Low slate fleche with open sides on the smaller cottages.
      for (const side of [-1, 1]) {
        const post = local(0.39 * side, h + 0.06, 0);
        p.put('pillar', post.x, post.y, post.z, 0.084, 1.23, 0.084, bark);
      }
      p.put('roof', b.x, h + 0.62, b.z, 1.1, 1.95, 1.1, b.roofColor);
      p.put('shard', b.x, h + 0.26, b.z, 0.21, 0.36, 0.21, light, 1.46);
    } else if (b.kind === 'cottage' && b.variant % 3 === 1) {
      for (const side of [-1, 1]) {
        const peak = local(0, h - 0.7, side * b.depth * 0.31);
        turret(p, peak.x, peak.y, peak.z, 0.49, (k + b.variant) % 5);
      }
    } else {
      turret(p, at.x, h - 0.91, at.z, Math.min(1.28, b.width * 0.145), k);
    }
    for (const side of [-1, 1]) {
      const start = local(b.width * 0.49 * side, b.y + b.height - 0.65, b.depth * 0.5);
      const end = local(b.width * 0.49 * side, b.y + b.height - 0.42, b.depth * 0.5 + 1.15);
      p.line(start, end, 0.066, bark);
      p.put('hoop', end.x, end.y - 0.32, end.z, 0.31, 0.31, 0.7, brass, 0.48, 0, 0, b.yaw);
      p.put('shard', end.x, end.y - 0.53, end.z, 0.16, 0.35, 0.16, 0xffac4d, 1.6);
    }
    for (let j = 0; j <= 12; j++) {
      const v = local(
        (j - 6) * b.width * 0.075,
        b.y + b.height + 0.21 + (1 - Math.abs(j - 6) / 6) * b.roofHeight * 0.7,
        b.depth * 0.5 + 0.73,
      );
      p.put('shard', v.x, v.y, v.z, 0.084, 0.23, 0.084, j % 2 ? light : cream, 0.96);
    }
    add(p, 'moon-house/' + b.id, 145);
  }
  for (const b of w.bridges) {
    const p = new Paint();
    for (const side of [-1, 1])
      for (const e of [-1, 1]) {
        const d = b.length * 0.32 * e,
          u = (b.halfWidth + 0.34) * side;
        const x = b.x + d * b.dirX - u * b.dirZ,
          z = b.z + d * b.dirZ + u * b.dirX,
          y = w.surfaceHeightAt(b.x + d * b.dirX, b.z + d * b.dirZ);
        p.put('stem', x, y + 0.97, z, 0.14, 2.5, 0.14, sea);
        p.put('hoop', x, y + 2.52, z, 0.48, 0.48, 1, brass, 0.5, 0, 0, Math.atan2(b.dirX, b.dirZ));
        p.put('shard', x, y + 2.55, z, 0.19, 0.39, 0.19, cream, 1.8);
      }
    add(p, 'bridge-lights/' + b.id, 150);
  }
}
