import type { Building, WorldSpec } from '../types';
import { createStream } from '../world/rng';
import { Paint, V, TAU, brass, light, cream, sea, petal, bark, moss } from './paint';
import type { Patch } from './gardens';

const flags = [0xd45842, cream, sea, 0xf8af36, 0x8c66ae];
const petals = [petal, 0xffbb39, 0xff6852, cream, 0xb399ef];

function flower(p: Paint, x: number, y: number, z: number, c: number, h: number) {
  const tip = new V(x + 0.11 * h, y + h, z);
  p.line(new V(x, y, z), tip, 0.024, moss);
  p.put('dab', x - 0.09, y + h * 0.49, z, 0.18, 0.066, 0.098, moss, 0, 2, 0, 0, -0.63);
  p.put('dab', x + 0.13, y + h * 0.57, z, 0.17, 0.07, 0.09, sea, 0, 2, 0, 0, 0.52);
  for (let k = 0; k < 5; k++) {
    const a = (TAU * k) / 5;
    p.put(
      'dab',
      tip.x + Math.sin(a) * 0.11,
      tip.y,
      z + Math.cos(a) * 0.11,
      0.085,
      0.088,
      0.15,
      c,
      0.18,
      2,
      -0.44,
      a,
    );
  }
  p.put('dab', tip.x, tip.y + 0.064, z, 0.09, 0.076, 0.09, brass, 0.32, 2);
}

function local(b: Building, dx: number, dy: number, dz: number) {
  const s = Math.sin(b.yaw),
    c = Math.cos(b.yaw);
  return new V(b.x + c * dx + s * dz, b.y + dy, b.z - s * dx + c * dz);
}

function front(b: Building) {
  const p = new Paint(),
    w = b.width / 2,
    d = b.depth / 2;
  const at = (x: number, y: number, z: number) => local(b, x, y, d + z);
  // A shallow porch with bracketed eaves or trays above the two market counters.
  if (!b.hasStall) {
    const width = b.variant % 2 ? 1.17 : 1.53;
    for (const side of [-1, 1]) {
      const e = at(side * width, 2.91, 1.43),
        peak = at(0, 3.56, 1.43);
      p.line(e, peak, 0.095, bark, 0, true);
      p.line(e, at(side * width, 2.24, 0), 0.1, bark);
      const v = at(side * width * 0.5, 3.24, 0.72);
      p.put(
        'box',
        v.x,
        v.y,
        v.z,
        Math.hypot(width + 0.14, 0.65),
        0.16,
        1.6,
        b.roofColor,
        0,
        0,
        0,
        b.yaw,
        -side * Math.atan2(0.65, width),
      );
      const lamp = at(side * width, 2.72, 1.42);
      p.put('shard', lamp.x, lamp.y, lamp.z, 0.11, 0.24, 0.11, brass, 1.05);
    }
  } else {
    for (const sign of [-1, 1]) {
      const sx = sign * w * 0.4;
      const shelf = at(sx, 1.65, 0.52);
      p.put('box', shelf.x, shelf.y, shelf.z, 1.38, 0.09, 0.55, bark, 0, 0, 0, b.yaw);
      for (let j = 0; j < 4; j++) {
        const v = at(sx + (j - 1.5) * 0.29, 1.85, 0.54);
        if (b.kind === 'bakery') {
          p.put('dab', v.x, v.y, v.z, 0.145, 0.16, 0.26, brass, 0, 0, 0, b.yaw);
          const ring = at(sx + (j - 1.5) * 0.3, 2.16, 2.1);
          p.put('roll', ring.x, ring.y, ring.z, 0.104, 0.113, 0.12, brass, 0.2, 0, 0, b.yaw);
          p.line(ring, at(sx + (j - 1.5) * 0.3, 2.55, 2.1), 0.014, bark);
        } else {
          const color = flags[(b.variant + j) % flags.length];
          p.put('pillar', v.x, v.y, v.z, 0.117, 0.32, 0.117, color, 0.09);
          p.put('pillar', v.x, v.y + 0.18, v.z, 0.125, 0.064, 0.125, brass);
          p.put('pillar', v.x, v.y, v.z, 0.119, 0.124, 0.119, cream);
        }
      }
    }
  }
  // Climbers twist around one timber corner, then follow the gable.
  const side = b.variant % 2 ? -1 : 1,
    top = b.height + 0.25;
  let prev = at(side * (w - 0.13), 0.2, 0.26);
  for (let i = 0; i < 25; i++) {
    const f = i / 24;
    const x = side * (w - 0.14 - Math.max(0, f - 0.77) * w * 2.6) + 0.14 * Math.sin(i * 0.92);
    const y = 0.27 + Math.min(0.77, f) * 1.27 * top + Math.max(0, f - 0.77) * b.roofHeight * 2.41;
    const v = at(x, y, f > 0.75 ? 0.94 : 0.27);
    p.line(prev, v, 0.043, moss);
    prev = v;
    p.put('dab', v.x, v.y, v.z, 0.31, 0.19, 0.24, i % 3 ? moss : sea, 0.015, 2, 0, b.yaw, Math.sin(i));
    if (i % 3 === 0) {
      const q = at(x, y, f > 0.75 ? 1.15 : 0.49);
      p.put('round', q.x, q.y, q.z, 0.125, 0.136, 0.12, petals[b.variant % 5], 0.22, 2);
    }
  }
  // Flower troughs under the side lights sit on the existing timber sills.
  for (const side of [-1, 1])
    for (const z of [-d * 0.53, d * 0.53]) {
      const v = local(b, side * (w + 0.27), 1.66, z);
      p.put('box', v.x, v.y, v.z, 0.41, 0.22, 1.36, b.shutterColor, 0, 0, 0, b.yaw);
      for (let j = -1; j <= 1; j++) {
        const q = local(b, side * (w + 0.32), 1.71, z + j * 0.4);
        flower(p, q.x, q.y, q.z, petals[(b.variant + j + 6) % 5], j === 0 ? 0.42 : 0.27);
      }
    }
  return p;
}

export function market(w: WorldSpec, add: Patch) {
  const r = createStream(1, w.seed, 'courtyards');
  for (const b of w.buildings) {
    if (['shop', 'bakery', 'cottage', 'farmstead', 'cabin'].includes(b.kind)) add(front(b), 'porch/' + b.id, 76);
  }
  w.dream.beds.forEach(({ x, y, z }, i) => {
    const bed = new Paint();
    bed.put('pillar', x, y + 0.04, z, 1.03, 0.77, 1.03, 0x77727e);
    bed.put('pillar', x, y + 0.48, z, 1.12, 0.18, 1.12, 0xc1a282);
    bed.put('pillar', x, y + 0.58, z, 0.95, 0.08, 0.95, 0x62434a);
    for (let j = 0; j < 15; j++) {
      const t = j * 2.4,
        d = 0.84 * Math.sqrt(j / 15);
      const u = x + Math.sin(t) * d,
        v = z + Math.cos(t) * d;
      bed.put('dab', u, y + 0.67, v, 0.34, 0.26, 0.32, j % 3 ? moss : sea, 0, 2);
      flower(bed, u, y + 0.75, v, petals[(i + (j % 2)) % 5], r.range(0.24, 0.54));
    }
    if (i % 2 === 0) {
      bed.put('pillar', x, y + 1.89, z, 0.081, 2.68, 0.081, bark);
      bed.put('pillar', x, y + 3.47, z, 0.24, 0.62, 0.24, cream, 1.38);
      bed.put('roof', x, y + 3.78, z, 0.47, 0.5, 0.47, sea);
      bed.put('shard', x, y + 4.3, z, 0.084, 0.16, 0.084, brass, 0.7);
    }
    add(bed, 'courtyard/' + i, 100);
  });
  const f = w.buildings.find((b) => b.kind === 'fountain');
  if (!f) return;
  const p = new Paint();
  // Brass petals on the fountain echo the eight-point inlay on the paving.
  for (let j = 0; j < 8; j++) {
    const a = ((j + 0.5) * TAU) / 8;
    const x = f.x + 1.96 * Math.sin(a),
      z = f.z + 1.96 * Math.cos(a);
    p.put('shard', x, f.y + 0.46, z, 0.22, 0.32, 0.17, brass, 0.45, 0, 0, a);
    p.put(
      'shard',
      x + 0.12 * Math.sin(a),
      f.y + 0.46,
      z + 0.12 * Math.cos(a),
      0.11,
      0.15,
      0.084,
      light,
      1,
      0,
      0,
      a,
    );
  }
  add(p, 'fountain-inlay', 98);
  // Hang lanterns between neighbours. Leave the southern entrance and the
  // windmill sightline open. No poles or invisible colliders across the plaza.
  const neighbours = w.buildings.filter((b) => b.id.startsWith('village_'));
  const bearing = (b: Building) => Math.atan2(b.x - f.x, b.z - f.z);
  neighbours.sort((a, b) => bearing(a) - bearing(b));
  for (let i = 1; i < neighbours.length; i++) {
    const from = neighbours[i - 1],
      to = neighbours[i];
    const start = local(from, 0, from.height + from.roofHeight * 0.65, from.depth * 0.5 + 1);
    const end = local(to, 0, to.height + to.roofHeight * 0.65, to.depth * 0.5 + 1);
    const length = start.distanceTo(end);
    if (length > 23 || length < 5) continue;
    const line = new Paint(),
      n = Math.ceil(length / 0.76),
      angle = Math.atan2(start.z - end.z, end.x - start.x);
    let prev = start;
    for (let j = 1; j <= n; j++) {
      const v = start.clone().lerp(end, j / n);
      v.y -= Math.min(length * 0.079, 1.24) * Math.sin((Math.PI * j) / n);
      line.line(prev, v, 0.025, bark, 0, true);
      if (j < n) {
        if (j % 4 === 0) {
          line.put('round', v.x, v.y - 0.28, v.z, 0.22, 0.32, 0.22, cream, 1.16);
          line.put('pillar', v.x, v.y - 0.58, v.z, 0.135, 0.08, 0.135, brass);
        } else {
          line.put('tip', v.x, v.y - 0.28, v.z, 0.31, 0.58, 0.045, flags[(i + j) % 5], 0.11, 2, Math.PI, angle);
        }
      }
      prev = v;
    }
    add(line, 'festoon/' + i, 111);
  }
}
