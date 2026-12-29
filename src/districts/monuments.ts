import type { WorldSpec } from '../types';
import { Paint, V, TAU, brass, sea, cream, bark, light, moss } from '../dream/paint';
import type { Patch } from '../dream/gardens';
import { axis, waystones, isles, realms, type Scenery, type DistrictSite } from './atlas';
import { createStream } from '../world/rng';

// Landmarks have local right, up and forward coordinates. +Z always faces
// the ring. Keep that convention for future glTF replacements.
function monument(w: WorldSpec, s: DistrictSite) {
  const p = new Paint(),
    id = s.id,
    gem = realms[id].gem;
  const angle = id ? ((id - 1) * -Math.PI) / 3 : 0;
  const base = id ? 23 : 52,
    cos = Math.cos(angle),
    sin = Math.sin(angle);
  const at = (x: number, y: number, z = 0) =>
    new V(s.x + x * cos + z * sin, base + y, s.z + z * cos - x * sin - (id ? 0 : 10));
  const shape = (
    k: Parameters<Paint['put']>[0],
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    d: number,
    col: number,
    g = 0,
    tilt = 0,
    yaw = 0,
    roll = 0,
  ) => {
    const a = at(x, y, z);
    p.put(k, a.x, a.y, a.z, r, h, d, col, g, 0, tilt, angle + yaw, roll);
  };
  const ring = (x: number, y: number, z: number, r: number, col = brass, tilt = 0, yaw = 0) =>
    shape('hoop', x, y, z, r, r, r, col, 0.63, tilt, yaw);
  const stone = 0x455070;
  const shaft = (x: number, h: number, z: number, r: number, col: number) => {
    shape('pillar', x, h * 0.5 - 1, z, r, h + 2, r, col);
    for (const dy of [1, h * 0.22, h - 1]) shape('pillar', x, dy, z, r * 1.22, 1.15, r * 1.22, brass, 0.24);
  };
  if (id === 0) {
    // The astronomical clock hangs over the source of Moonfall.
    ring(0, 11, 0, 18, brass, 0.31);
    ring(0, 11, 0, 14, light, -0.43, 0.91);
    ring(0, 11, 0, 10, brass, 1.1);
    shape('round', 0, 11, 0, 5, 5, 5, gem, 1.42);
    for (let i = 0; i < 12; i++)
      shape(
        'shard',
        19 * Math.cos((i * TAU) / 12),
        11 + 18 * Math.sin((i * TAU) / 12),
        5 * Math.sin((i * TAU) / 12),
        0.95,
        2.45,
        0.95,
        cream,
        0.89,
      );
  } else if (id === 1) {
    for (let j = -2; j <= 2; j++) {
      const h = 68 - 14 * Math.abs(j),
        x = j * 7.7,
        z = -Math.abs(j) * 3;
      shaft(x, h, z, 3.65, 0x6ba3bb);
      shape('tip', x, h + 10, z, 5.3, 23, 5.3, 0xc2f5ff, 0.18);
      shape('shard', x, h * 0.6, z + 3.45, 1.65, h * 0.28, 0.91, light, 1.2);
      shape('shard', x, h + 23, z, 1.3, 4, 1.3, gem, 1.25);
      if (j) p.line(at(x, h - 6, z), at(x * 1.25, 0, z + 10), 1.5, 0x96c5f1);
    }
    ring(0, 43, 6, 11, cream);
  } else if (id === 2) {
    for (const i of [-1, 1]) {
      for (let k = 0; k < 8; k++)
        shape(
          'box',
          i * (14 - 0.56 * k),
          k * 6 + 2,
          0,
          10 - k * 0.52,
          6.2,
          11 - k * 0.41,
          k % 2 ? 0xd6854b : 0xe9ad64,
          0,
          0,
          0,
          i * 0.075,
        );
      shape('shard', i * 10, 54, 0, 3.5, 9, 3.5, brass, 0.5);
      for (let j = 0; j < 6; j++)
        shape('box', i * (14 - 0.56 * j), j * 6 + 3, 5.6 - j * 0.205, 1, 3.7, 0.2, cream, 1);
    }
    ring(0, 49, 0, 17);
    ring(0, 49, 0, 13, cream, 0.23);
    shape('round', 0, 52, 0, 7, 7, 7, gem, 1.65);
    shape('round', 0, 36, 0, 3.6, 3.6, 3.6, cream, 1.5);
    for (let j = 0; j < 16; j++) {
      const t = (j * TAU) / 16;
      p.line(
        at(17 * Math.cos(t), 49 + 17 * Math.sin(t)),
        at(22 * Math.cos(t), 49 + 22 * Math.sin(t)),
        0.85,
        brass,
        0.58,
      );
    }
  } else if (id === 3) {
    for (let j = 0; j < 6; j++) {
      const y = j * 10,
        r = 20 - j * 2.25;
      shape('pillar', 0, y + 3, 0, r * 0.54, 9, r * 0.54, j % 2 ? 0xb34939 : 0xf2cb9f);
      for (let k = 0; k < 10; k++) {
        const a = (k * TAU) / 10;
        shape('box', Math.sin(a) * r * 0.54, y + 3, Math.cos(a) * r * 0.54, 1.5, 4, 0.65, brass, 1.1, 0, a);
      }
      shape('roof', 0, y + 6, 0, r, 10, r, 0x186762);
      shape('pillar', 0, y + 6, 0, r, 0.5, r, brass, 0.42);
      for (let k = 0; k < 8; k++)
        shape(
          'shard',
          r * 0.94 * Math.sin((k * TAU) / 8),
          y + 5,
          r * 0.94 * Math.cos((k * TAU) / 8),
          0.55,
          1.8,
          0.55,
          0xff7149,
          1.15,
        );
    }
    shape('shard', 0, 67, 0, 1.4, 9, 1.4, gem, 1.3);
    ring(0, 67, 0, 5);
  } else if (id === 4) {
    const rng = createStream(1, w.seed, 'mother cherry');
    p.line(at(0, -4), at(-4, 25), 9, bark);
    p.line(at(-4, 24), at(2, 56), 6, bark);
    for (let i = 0; i < 16; i++) {
      const a = i * 2.4,
        h = 37 + 1.92 * i,
        d = i === 15 ? 0 : rng.range(12, 30);
      const x = Math.cos(a) * d,
        z = Math.sin(a) * d;
      p.line(at(-3, 17 + i * 1.7), at(x * 0.77, h - 9, z * 0.77), 3.1, bark);
      p.line(at(x * 0.77, h - 9, z * 0.77), at(x, h, z), 2, bark);
      for (let j = 0; j < 14; j++)
        shape(
          'round',
          x + rng.range(-9, 9),
          h + rng.range(-3, 4),
          z + rng.range(-9, 9),
          rng.range(4, 9),
          rng.range(2.5, 5),
          6,
          rng.pick([gem, 0xffc9be, 0xb84482, 0xff8899]),
          0.18,
        );
      p.line(at(x, h, z), at(x, h - 14, z), 0.12, brass, 0.57);
      shape('shard', x, h - 14, z, 0.82, 2.35, 0.82, cream, 1.55);
    }
    ring(0, 17, 0, 10, brass, 1.38);
  } else if (id === 5) {
    const arch = (t: number) => at(16 * Math.cos(t), 36 + 29 * Math.sin(t));
    for (let j = 0; j < 24; j++)
      p.line(arch((j * Math.PI) / 24), arch(((j + 1) * Math.PI) / 24), 2.35, brass, 0.44, true);
    for (const i of [-1, 1]) shaft(i * 16, 37, 0, 2.47, sea);
    for (let i = -6; i <= 6; i++) {
      const x = i * 2.22,
        y = 36 + Math.sqrt(1 - (x / 16) ** 2) * 29;
      p.line(at(x, 3), at(x, y), 0.21, gem, 1.5, true);
      shape('shard', x, 22 + 12 * Math.sin(i * 0.5), 0, 0.98, 2.3, 0.98, light, 1.3);
    }
    shape('pillar', 0, 1, 0, 20, 5, 12, stone);
  } else {
    for (let j = 0; j < 8; j++) {
      const a = (j * TAU) / 8;
      shaft(Math.sin(a) * 12, 34 + 7 * (j % 2), Math.cos(a) * 12, 3.4, 0x372d48);
    }
    shape('tip', 0, 45, 0, 21, 16, 21, stone, 0, Math.PI);
    shape('pillar', 0, 53, 0, 21, 2, 21, brass, 0.48);
    for (let i = 0; i < 9; i++)
      shape(
        'shard',
        Math.sin(i * 2.4) * 6,
        66,
        Math.cos(i * 2.4) * 6,
        5,
        14 + (i % 4) * 4,
        5,
        i % 2 ? gem : brass,
        1.45,
        0,
        -i * 2.4,
        0.22,
      );
    ring(0, 69, 0, 18, gem, 1.28);
  }
  return p;
}
function stoneColor(id: number) {
  return id === 2 ? 0xa1533b : id === 1 ? 0x58819b : 0x3c384a;
}
function grove(p: Paint, q: Scenery, y: number) {
  const { id, x, z, size: h, variant: v } = q;
  const g = realms[id].gem;
  if (v === 4) {
    for (let j = -1; j <= 1; j++)
      p.put(
        'shard',
        x + j * h * 0.49,
        y + 0.35 * h,
        z,
        h * 0.45,
        h * (j ? 1.1 : 1.8),
        h * 0.44,
        g,
        0.56,
        0,
        0,
        x,
        -j * 0.34,
      );
  } else if (id === 1) {
    p.put('stem', x, y + 3 * h, z, 0.51 * h, 8 * h, 0.51 * h, bark);
    for (let j = 0; j < 4; j++)
      p.put(
        'tip',
        x,
        y + (3 + j * 1.6) * h,
        z,
        (2.6 - j * 0.47) * h,
        4.7 * h,
        (2.6 - j * 0.47) * h,
        j % 2 ? 0xbae3ea : 0x37768c,
      );
  } else if (id === 2) {
    p.put('dab', x, y + 1.2 * h, z, 1.6 * h, 2.95 * h, 1.43 * h, 0xb2643b, 0, 0, 0.16, x, 0.19);
    p.put('dab', x, y + 3.47 * h, z, 2.15 * h, 0.74 * h, 1.84 * h, 0xf1b566);
  } else if (id === 3) {
    for (let j = -1; j <= 1; j++) {
      const t = h * (7 + Math.sin(x + j) * 3);
      p.put('pillar', x + j * 0.54, y + t * 0.47, z, 0.18 * h, t * 1.17, 0.18 * h, moss);
      p.put('dab', x + j * 0.73, y + t, z, 2 * h, 0.64 * h, h, 0x76bb6c, 0, 2, 0, z, j * 0.5);
    }
  } else if (id === 4) {
    p.put('stem', x, y + h * 2.3, z, 0.57 * h, 6 * h, 0.57 * h, bark);
    for (let j = 0; j < 5; j++)
      p.put(
        'dab',
        x + Math.sin(j * 2.4) * 1.5 * h,
        y + (5 + j * 0.32) * h,
        z + Math.cos(j * 2.4) * 1.5 * h,
        2.7 * h,
        1.55 * h,
        h * 2.2,
        j % 2 ? 0xffafbc : 0xe0729f,
        0.12,
        2,
        0.1,
        x,
        0.25,
      );
  } else if (id === 5) {
    p.put('stem', x, y + 1.81 * h, z, 0.65 * h, 4.65 * h, 0.65 * h, 0x8cb1b9, 0.13);
    p.put('cap', x, y + 3.96 * h, z, 2.67 * h, 1.97 * h, 2.67 * h, v % 2 ? 0x9356d5 : 0x4189a5, 0.34);
    p.put('dab', x, y + 3.9 * h, z, 2.4 * h, 0.37 * h, 2.4 * h, g, 0.93);
  } else {
    const l = (2 + v * 1.92) * h;
    p.put('pillar', x, y + l * 0.4, z, 1.65 * h, 1.25 * l, 1.65 * h, 0x3d344e);
    p.put('pillar', x, y + 1.025 * l, z, 1.64 * h, 0.14, 1.64 * h, g, 1.26);
  }
}
export function monuments(w: WorldSpec, add: Patch) {
  for (const s of w.dream.districts) {
    add(monument(w, s), 'monument/' + s.id);
    const p = new Paint(),
      { x, z } = s.seal,
      y = w.surfaceHeightAt(x, z),
      gem = realms[s.id].gem;
    if (s.id) {
      const verge = new Paint(),
        rng = createStream(1, w.seed, 'verge ' + s.id);
      for (const q of waystones(s.id)) {
        const h = w.terrainHeightAt(q.x, q.z);
        verge.put('stem', q.x, h + 0.61, q.z, 0.43, 1.48, 0.43, stoneColor(s.id));
        verge.put('pillar', q.x, h + 1.31, q.z, 0.37, 0.12, 0.37, brass);
        verge.put('shard', q.x, h + 1.83, q.z, 0.21, 0.42, 0.21, gem, 1.48, 3);
      }
      const unit = axis(s.id, 1);
      for (let j = 0; j < 85; j++) {
        const d = rng.range(479, 583);
        if (Math.abs(d - 536) < 6) continue;
        const side = (j % 2 ? 1 : -1) * rng.range(4, 7);
        for (let k = 0; k < 6; k++) {
          const bx = unit.x * d + unit.z * side + rng.range(-0.8, 0.8);
          const bz = unit.z * d - unit.x * side + rng.range(-0.8, 0.8);
          const by = w.terrainHeightAt(bx, bz),
            size = rng.range(0.11, 0.42);
          if (s.id === 3 || s.id === 4 || s.id === 5) {
            verge.put(
              'dab',
              bx,
              by + size * 0.47,
              bz,
              size,
              size * 0.8,
              size * 0.73,
              k % 2 ? moss : sea,
              0,
              2,
              0,
              d,
              0.4,
            );
            verge.put(
              'dab',
              bx,
              by + size,
              bz,
              size * 0.45,
              size * 0.39,
              size * 0.45,
              k % 3 ? gem : cream,
              0.48,
              1,
            );
          } else {
            verge.put(
              'dab',
              bx,
              by,
              bz,
              size * 1.28,
              size,
              size,
              k % 2 ? stoneColor(s.id) : realms[s.id].ground,
              0,
              0,
              0.4,
              d,
            );
            if (k % 3 === 0)
              verge.put(
                'shard',
                bx,
                by + size,
                bz,
                size * 0.39,
                size * 1.46,
                size * 0.44,
                gem,
                0.89,
                0,
                0,
                d,
                0.26,
              );
          }
        }
      }
      add(verge, 'verge/' + s.id, 125);
      const a = axis(s.id, 4.5);
      for (const k of [-1, 1]) {
        const u = x + a.z * k,
          v = z - a.x * k;
        p.put('stem', u, y + 2, v, 0.62, 5, 0.62, sea);
        p.put('shard', u, y + 5.2, v, 0.69, 1.43, 0.69, gem, 1.61, 3);
      }
      p.put('hoop', x, y + 4.62, z, 4.69, 4.69, 4.69, gem, 0.83, 0, 0, (-(s.id - 1) * Math.PI) / 3);
    }
    p.put('hoop', x, y + 0.14, z, 2.72, 2.72, 1.1, brass, 0.95, 0, Math.PI / 2);
    add(p, 'seal/' + s.id, 245);
  }
  const plots = new Map<string, Paint>();
  for (const site of w.dream.scenery) {
    const key = Math.floor(site.x / 88) + ',' + Math.floor(site.z / 88);
    if (!plots.has(key)) plots.set(key, new Paint());
    grove(plots.get(key)!, site, w.terrainHeightAt(site.x, site.z));
  }
  for (const [key, p] of plots) add(p, 'thicket/' + key, 253);
  for (const { x, y, z, key } of isles) {
    const p = new Paint();
    p.put('tip', x, y - 21, z, 31, 38, 31, 0x484267, 0, 0, Math.PI);
    p.put('pillar', x, y - 1.9, z, 28, 3.8, 28, key === 2 ? 0xd4ad64 : 0x738c7e);
    for (let j = 0; j < 20; j++) {
      const a = (j * TAU) / 20,
        b = x + Math.sin(a) * 24,
        d = z + Math.cos(a) * 24;
      p.put('pillar', b, y + 1, d, 0.66, 2.2, 0.66, cream);
      p.put('shard', b, y + 2.68, d, 0.32, 0.91, 0.32, realms[key].gem, 1.4);
      if (j % 2 === 0) grove(p, { id: key === 2 ? 1 : 4, x: b, z: d, size: 1.24, variant: j % 3 }, y);
    }
    for (let j = 0; j < 4; j++)
      p.put('hoop', x, y + 13, z, 7 + j, 7 + j, 7 + j, j % 2 ? brass : light, 0.8, 0, j * 0.74, j * 0.52);
    p.put('shard', x, y + 13, z, 2.6, 5, 2.6, realms[key].gem, 1.63, 3);
    add(p, 'sky-court/' + key);
  }
}
