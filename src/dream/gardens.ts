import type { WorldSpec } from '../types';
import { createStream } from '../world/rng';
import { Paint, V, TAU, bark, brass, sea, cream, light, petal, moss } from './paint';
type Random = ReturnType<typeof createStream>;
export type Patch = (p: Paint, name: string, range?: number) => void;
const mineral = [0x4fd7eb, 0x977cf5, 0xfeb455, 0xf679ac, 0x81e2ab];
const blooms = [light, petal, 0xffac43, 0xff7a56, 0xb893ff, cream, 0x83ffb5, 0x639aff];
const caps = [0xe74251, 0x6144ba, 0x1685a6, 0xe48834, 0xdd427e, 0x318874];
export function crystal(p: Paint, x: number, y: number, z: number, s: number, id: number) {
  const col = mineral[id % 5];
  for (let j = -1; j <= 1; j++) {
    const h = s * (j === 0 ? 1 : 0.56);
    p.put(
      'shard',
      x + j * s * 0.23,
      y + h * 0.35,
      z - Math.abs(j) * 0.11 * s,
      h * 0.23,
      h * 0.69,
      h * 0.21,
      col,
      0.54,
      0,
      0.1,
      j * 0.7,
      -j * 0.42,
    );
  }
}
export function willow(p: Paint, x: number, y: number, z: number, s: number, id: number, r: Random) {
  const root = new V(x, y - 0.55, z),
    fork = new V(x - s, y + s * 4, z),
    heart = new V(x + 0.42 * s, y + s * 7, z);
  p.line(root, fork, 1.18 * s, bark);
  p.line(fork, heart, 0.88 * s, 0x603853);
  const spread = [1, 0.72, 1.17, 0.85, 1.08][id % 5];
  for (let j = 0; j < 10; j++) {
    const a = j * 2.4,
      dx = Math.cos(a),
      dz = Math.sin(a);
    p.line(new V(x, y + s, z), new V(x + dx * 2.8 * s, y - 0.34, z + dz * 2.8 * s), s * 0.43, bark);
    const reach = (j === 9 ? 0 : r.range(3.3, 5.8)) * s * spread;
    const b = new V(x + dx * reach, y + s * (7 + j * 0.56), z + dz * reach);
    const elbow = new V(x + dx * reach * 0.77, b.y - 2 * s, z + dz * reach * 0.72);
    p.line(j < 4 ? fork : heart, elbow, 0.44 * s, bark);
    p.line(elbow, b, 0.3 * s, 0x753c58);
    for (let k = 0; k < 10; k++) {
      const t = k * 2.4,
        rad = k === 0 ? 0 : s * r.range(0.6, 2.45),
        bx = b.x + Math.cos(t) * rad,
        bz = b.z + Math.sin(t) * rad;
      p.put(
        k === 0 ? 'round' : 'dab',
        bx,
        b.y + r.range(-0.45, 0.5) * s,
        bz,
        (k === 0 ? 3 : 1.85) * s,
        (k === 0 ? 1.65 : 0.88) * s,
        1.73 * s,
        r.pick([0xf585aa, 0xffdfad, 0xc04689, 0xfb9ccf]),
        0.14,
        1,
        0.08,
        t,
        r.range(-0.37, 0.37),
      );
      if (k % 2 === 0) {
        const drop = r.range(1.3, 4.1) * s * (id === 1 ? 1.5 : 1);
        for (let l = 1; l <= 4; l++)
          p.put(
            'dab',
            bx + l * 0.08 * s,
            b.y - (drop * l) / 4,
            bz,
            (0.57 - 0.09 * l) * s,
            drop * 0.23,
            0.36 * s,
            petal,
            0.21,
            1,
            0.04,
            t,
            0.09,
          );
        p.put('shard', bx + 0.35 * s, b.y - drop * 1.16, bz, 0.105 * s, 0.32 * s, 0.105 * s, cream, 1.7);
      }
    }
  }
  for (let i = 0; i < 3; i++)
    p.put('hoop', x - 0.64 * s, y + s * (2.6 + i * 0.32), z, 1.16 * s, 1.16 * s, s, brass, 0.35, 0, 1.38, 0, 0.08);
}
function gate(p: Paint, x: number, y: number, z: number, id: number) {
  const stone = 0x737fa2;
  for (const sign of [-1, 1]) {
    for (let j = 0; j < 6; j++) {
      const radius = j === 0 ? 0.77 : j === 5 ? 0.69 : 0.53;
      p.put(
        'box',
        x + 2.4 * sign,
        y - 0.38 + j * 0.84,
        z,
        radius * 2,
        0.82,
        radius * 2,
        j === 4 ? sea : stone,
        0.09,
        0,
        0,
        0.04 * Math.sin(j),
        0,
      );
    }
    for (const h of [0.08, 2.53, 4.27]) {
      p.put('box', x + 2.4 * sign, y + h, z, 1.34, 0.09, 1.34, brass, 0.4);
    }
    p.put('shard', x + 2.4 * sign, y + 3.76, z + 0.71, 0.22, 0.41, 0.08, mineral[id], 1.65);
    crystal(p, x + sign * 3.13, y, z + 0.65, 1.03, id);
  }
  for (let i = 0; i <= 14; i++) {
    const a = (i * Math.PI) / 14;
    if (i === id + 2) continue;
    p.put(
      'box',
      x + Math.cos(a) * 2.4,
      y + 3.74 + Math.sin(a) * 2.4,
      z,
      1.08,
      0.52,
      1.14,
      i % 3 ? stone : sea,
      0.09,
      0,
      0,
      0,
      a,
    );
  }
  p.put('hoop', x, y + 3.76, z, 2.01, 2.01, 0.38, brass, 0.54);
  p.put('shard', x, y + 4.36, z, 0.49, 0.89, 0.49, mineral[id], 1.12, 3);
  for (let i = 0; i < 11; i++)
    p.put(
      'dab',
      x + Math.sin(i * 4) * 2.4,
      y + 6.55 - Math.abs(Math.sin(i * 4)) * 1.6,
      z,
      0.68,
      0.36,
      0.68,
      moss,
      0,
    );
}
function understory(p: Paint, x: number, y: number, z: number, id: number, k: number, s: number) {
  if (k === 0) {
    p.put('stem', x, y + 0.33 * s, z, 0.104 * s, 0.87 * s, 0.104 * s, cream, 0.17);
    p.put('round', x, y + 0.69 * s, z, 0.42 * s, 0.16 * s, 0.42 * s, 0xffdd96, 0.83);
    p.put(
      'cap',
      x,
      y + 0.69 * s,
      z,
      (0.48 + 0.035 * (id % 3)) * s,
      (id % 2 ? 0.46 : 0.78) * s,
      0.51 * s,
      caps[id % 6],
      0.18,
    );
    for (let j = 0; j < 5; j++)
      p.put(
        'dab',
        x + Math.sin(j * 1.26) * 0.36 * s,
        y + s * (id % 2 ? 0.92 : 1.09),
        z + Math.cos(j * 1.26) * 0.36 * s,
        0.065 * s,
        0.055 * s,
        0.065 * s,
        cream,
        1,
      );
  } else if (k === 1) {
    for (let i = 0; i < 3; i++) {
      const t = id + i * 2.09,
        bx = x + Math.sin(t) * s * 0.22,
        bz = z + Math.cos(t) * s * 0.22,
        h = (0.62 + i * 0.17) * s;
      p.line(new V(x, y, z), new V(bx, y + h, bz), 0.025 * s, moss);
      for (let j = 0; j < 4 + (id % 3); j++) {
        const a = (j * TAU) / (4 + (id % 3));
        p.put(
          'dab',
          bx + 0.117 * s * Math.sin(a),
          y + h,
          bz + 0.117 * s * Math.cos(a),
          0.078 * s,
          0.064 * s,
          (0.12 + 0.022 * (id % 4)) * s,
          blooms[id % 8],
          0.69,
          2,
          -0.61,
          a,
        );
      }
      p.put('shard', bx, y + h + 0.085 * s, bz, 0.075 * s, 0.15 * s, 0.075 * s, cream, 1.2);
    }
  } else if (k === 2) crystal(p, x, y, z, s, id);
  else
    for (let j = 0; j < 6; j++) {
      const b = j * 2.4,
        h = (k === 3 ? 0.18 : 0.66) * s * (0.72 + 0.08 * (id % 5));
      p.put(
        'dab',
        x + Math.sin(b) * s * 0.38,
        y + h * 0.55,
        z + Math.cos(b) * s * 0.38,
        s * 0.51,
        h,
        s * 0.43,
        k === 3 ? moss : [0x297985, 0x55549c, 0x297258, 0x5e8d76][id % 4],
        0.04,
        2,
      );
      if (k === 4)
        p.put(
          'dab',
          x + Math.sin(b) * s * 0.68,
          y + h,
          z + Math.cos(b) * s * 0.68,
          0.075,
          0.088,
          0.075,
          light,
          1.4,
        );
    }
}
export function gardens(w: WorldSpec, add: Patch) {
  const r = createStream(1, w.seed, 'lantern blooms');
  const patches = new Map<string, Paint>();
  function cluster(cx: number, cz: number, radius: number, count: number, wood: boolean) {
    for (let i = 0; i < count; i++) {
      const a = r.next() * TAU,
        d = radius * Math.sqrt(r.next()),
        x = cx + d * Math.sin(a),
        z = cz + d * Math.cos(a);
      if (
        w.roadInfoAt(x, z).factor > 0.035 ||
        Math.hypot(x - w.landmarks.mill_green.x, z - w.landmarks.mill_green.z) < 12.4 ||
        w.dream.sites.some(
          (site) => site.kind === 'gate' && Math.abs(x - site.x) < 1.6 && Math.abs(z - site.z) < 2.4,
        ) ||
        w.riverInfoAt(x, z).distToEdge < 0.75 ||
        w.buildings.some((b) => Math.hypot(b.x - x, b.z - z) < Math.hypot(b.width, b.depth) * 0.6 + 1)
      )
        continue;
      const key = Math.floor(x / 32) + ',' + Math.floor(z / 32);
      if (!patches.has(key)) patches.set(key, new Paint());
      const kind = r.pick(wood ? [0, 0, 0, 1, 2, 3, 4] : [1, 1, 1, 0, 3, 2, 4]);
      understory(
        patches.get(key)!,
        x,
        w.terrainHeightAt(x, z) - 0.06,
        z,
        Math.floor(r.next() * 120),
        kind,
        r.range(0.52, 1.13),
      );
    }
  }
  for (const { kind, x, y, z, variant } of w.dream.sites) {
    const p = new Paint();
    if (kind === 'gate') gate(p, x, y, z, variant);
    else willow(p, x, y, z, 1.15 + variant * 0.11, variant, r);
    add(p, kind + variant, kind === 'gate' ? 125 : 230);
    cluster(x, z, 10, 35, true);
  }
  for (const t of w.trees) if (t.kind !== 'spruce' && r.next() < 0.32) cluster(t.x, t.z, 5, 6, true);
  cluster(w.spawn.x, w.spawn.z, 19, 61, false);
  cluster(w.landmarks.copper_wood.x, w.landmarks.copper_wood.z, 34, 145, true);
  for (const rd of w.roads)
    for (const pt of rd.points)
      if (r.next() < 0.11) {
        const shift = r.sign() * (pt.width * 0.5 + 2.6);
        cluster(pt.x + pt.tz * shift, pt.z - pt.tx * shift, 1.92, 5, false);
      }
  for (const [key, p] of patches) add(p, 'understory/' + key, 42);
}
