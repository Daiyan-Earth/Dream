import { Paint, V, TAU, brass, cream, light, bark, moss, type Shape } from '../dream/paint';
import type { Patch } from '../dream/gardens';
import type { WorldSpec } from '../types';
import { createStream } from '../world/rng';
import { features, vaults } from './features';
import { roadPoint, bearing } from './roads';

// Local right / up / forward coordinates for scenery built along the winding trails.
export function landscapes(w: WorldSpec, id: number, add: Patch) {
  const p = new Paint(),
    rng = createStream(1, w.seed, 'vista ' + id);
  const range = (a: number, b: number) => rng.range(a, b);
  function frame(r: number, side: number) {
    const q = roadPoint(id, r, side),
      y = w.terrainHeightAt(q.x, q.z);
    const yaw = bearing(id, r),
      right = new V(Math.cos(yaw), 0, -Math.sin(yaw));
    // Right relative to a viewer looking out of the valley (forward is -Z at north).
    right.negate();
    const at = (x: number, h: number, z = 0) =>
      new V(q.x + right.x * x + right.z * z, y + h, q.z + right.z * x - right.x * z);
    function dab(
      k: Shape,
      x: number,
      h: number,
      z: number,
      a: number,
      b: number,
      c: number,
      col: number,
      glow = 0,
      style = 0,
      tilt = 0,
      turn = 0,
    ) {
      const pos = at(x, h, z);
      p.put(k, pos.x, pos.y, pos.z, a, b, c, col, glow, style, 0, yaw + Math.PI + turn, tilt);
    }
    return { at, dab, y };
  }
  for (const f of features(id)) {
    const { r, side, height: h, kind } = f;
    const { at, dab } = frame(r, side);
    const inward = -Math.sign(side);
    if (kind === 'ice') {
      const blues = [0x1d558c, 0x377ebe, 0x72d8f4, 0xd6ffff];
      for (let k = 0; k < 6; k++) {
        const top = h * range(0.5, 1.27);
        const pos = range(-2.3, 2.3);
        dab(
          'shard',
          pos,
          top * 0.28,
          range(-2, 2),
          range(1.8, 3.5),
          top * 0.78,
          3.6,
          blues[k % 3],
          0.13,
          0,
          range(-0.26, 0.26),
          k,
        );
        dab('shard', pos, top * 0.71, 0, 0.72, top * 0.35, 1.42, blues[3], 0.24, 0, 0.04);
      }
    } else if (kind === 'rib') {
      // Paired tapering ribs and cracks from the skeleton of a sand leviathan.
      let prev = at(0, -2);
      for (let k = 1; k <= 11; k++) {
        const a = k * 0.202;
        const next = at(inward * h * 0.36 * (0.56 - Math.cos(a - 0.96)), h * Math.sin(a * 0.69), -k * 0.21);
        p.line(prev, next, 1.06 - 0.077 * k, k < 4 ? 0xb1764e : 0xffdc98);
        prev = next;
      }
    } else if (kind === 'mesa') {
      for (let k = 0; k < 12; k++) {
        const width = 9 - (3 * k) / 12 + Math.cos(k * 1.5);
        dab(
          'pillar',
          Math.sin(k * 0.51),
          (h * (k - 2)) / 10,
          0,
          width,
          h * 0.146,
          width * 0.86,
          [0x8c3825, 0xb9512f, 0xe28946, 0xab4b32][k % 4],
          0,
          0,
          0.06,
          k * 0.07,
        );
      }
      dab('dab', 0, h, 0, 11, h * 0.127, 10, 0xf2aa59);
    } else if (kind === 'fall') {
      // Stepped sandstone garden, with curtains of water running down its face.
      for (let k = 0; k < 9; k++) {
        const z = (k - 4) * 2.5,
          top = h * (0.52 + 0.48 * Math.cos((k - 4) * 0.32));
        dab('pillar', 0, top * 0.38, z, 6, 1.25 * top, 3.3, 0x21555b);
        dab('dab', 0, top, z, 7, 1.8, 4, moss);
        for (let j = 0; j < 3; j++)
          dab('dab', range(-2, 2), top + range(1.2, 3), z, 3, 3.2, 3, j % 2 ? 0x19916d : 0x83bb46);
        if (k < 2 || k > 6) continue;
        for (let j = 0; j < 6; j++) {
          const x = inward * range(6, 6.65),
            depth = z + j * 0.39;
          dab('pillar', x, top * 0.48, depth, 0.42, 1.1 * top, 0.42, j % 3 ? 0x38bfc7 : 0xadffff, 0.34, 4);
          dab('round', x + inward, 0, depth, 2.7, range(0.74, 2), 1.56, 0xb7fff6, 0.32);
        }
      }
    } else if (kind === 'gate') {
      const red = 0xca3823,
        ink = 0x193836;
      dab('pillar', 0, h * 0.43, 0, 0.49, h, 0.49, red);
      for (const dy of [0.4, h * 0.75, h * 0.92]) dab('pillar', 0, dy, 0, 0.55, 0.42, 0.55, ink);
      if (side > 0) {
        const center = frame(r, 0);
        center.dab('box', 0, h - 0.4, 0, 12.6, 0.69, 0.8, red);
        center.dab('box', 0, h - 1.65, 0, 10, 0.33, 0.47, red);
        center.dab('box', 0, h - 0.9, 0, 1.2, 1.7, 0.56, ink);
        for (let j = -6; j <= 6; j++) {
          center.dab('box', j, h + 0.017 * j * j, 0, 1.16, 0.41, 1.14, ink, 0, 0, j * 0.034);
          if (j % 2 === 0 && j !== 0) {
            const x = j * 0.9;
            p.line(center.at(x, h - 0.57), center.at(x, h - 2), 0.046, brass);
            center.dab('round', x, h - 2.1, 0, 0.43, 0.65, 0.43, 0xff7125, 1.4);
            for (const dy of [1.52, 2.68]) center.dab('pillar', x, h - dy, 0, 0.28, 0.18, 0.28, ink);
          }
        }
      }
    } else if (kind === 'bamboo') {
      dab('pillar', 0, h * 0.46, 0, 0.17, h * 1.21, 0.17, 0x246340);
      for (let j = 1; j < 7; j++) {
        dab('pillar', 0, (h * j) / 6, 0, 0.19, 0.15, 0.19, 0x90b156);
        if (j > 3)
          for (let leaf = 0; leaf < 5; leaf++) {
            const v = (leaf - 2) * 0.45;
            dab(
              'dab',
              Math.sin(j) * 0.89,
              (h * j) / 6 + v * 0.39,
              v,
              1.31,
              0.135,
              0.22,
              j % 2 ? 0x21816a : 0x75b744,
              0,
              2,
              j * 0.44 + v,
              j + v,
            );
          }
      }
    } else if (kind === 'cherry') {
      const trunk = 0x492440;
      const fork = at(-inward * 0.55, h * 0.47);
      p.line(at(0, -1), fork, 0.86, trunk);
      for (let j = 0; j < 6; j++) {
        const x = inward * range(-4, 4.3),
          z = range(-3.2, 3.2),
          y = h + range(-1, 1.5);
        const branch = at(x * 0.77, y * 0.77, z);
        p.line(fork, branch, 0.4, trunk);
        p.line(branch, at(x, y, z), 0.27, trunk);
        for (let k = 0; k < 5; k++) {
          const a = range(1.2, 2.63);
          for (let m = 0; m < 4; m++) {
            const t = range(0, TAU),
              size = range(0.14, 0.65);
            dab(
              'dab',
              x + Math.cos(t) * a,
              y + range(-1.75, 1.05),
              z + Math.sin(t) * a,
              size * 1.25,
              size * 0.59,
              size,
              k % 2 ? 0xffebce : 0xea599a,
              0.18,
              2,
              0.28,
              t,
            );
          }
          dab(
            'round',
            x + range(-1, 1),
            y + range(-1, 1),
            z + range(-1, 1),
            a,
            a * 0.58,
            a * 0.91,
            [0xb73575, 0xf0739d, 0xffb7bd, 0xffdbce, 0xe64b84][k],
            0.11,
            2,
            range(-0.4, 0.4),
            k,
          );
        }
      }
      if (r % 3 === 0) {
        const anchor = at(inward * 2, h - 0.56);
        p.line(fork, anchor, 0.24, trunk);
        p.line(anchor, at(inward * 2, h - 3.8), 0.028, brass);
        dab('hoop', inward * 2, h - 3.8, 0, 0.69, 0.69, 0.69, brass, 0.81);
        dab('shard', inward * 2, h - 3.8, 0, 0.2, 0.48, 0.2, cream, 1.2, 3);
      }
    } else if (kind === 'cap') {
      // Saturated undersides and pendant spores light the causeway after dusk.
      const x = inward * h * 0.18,
        a = h * 0.39;
      p.line(at(0, -1), at(x, h), h * 0.108, 0x45668e, 0.14);
      dab('cap', x, h, 0, a, h * 0.29, a, side < 0 ? 0x5d2196 : 0x167285, 0.25);
      dab('dab', x, h - 0.18, 0, a, 0.54, a, side < 0 ? 0xeb58ff : 0x36ffd9, 1.3);
      for (let k = 0; k < 14; k++) {
        const u = x + Math.cos((k * TAU) / 14) * a * 0.83,
          v = Math.sin((k * TAU) / 14) * a * 0.83;
        const bottom = h * range(0.45, 0.95);
        p.line(at(u, h, v), at(u, bottom, v), 0.038, light, 0.48);
        dab('round', u, bottom, v, 0.14, 0.21, 0.14, light, 1.55, 3);
        dab('dab', x + (u - x) * 0.64, h + h * 0.213, v * 0.64, 0.28, 0.12, 0.28, cream, 1.1);
      }
    } else if (kind === 'post') {
      dab('pillar', 0, 0.18, 0, 0.19, 1.45, 0.19, bark);
      dab('round', 0, 1.04, 0, 0.17, 0.24, 0.17, light, 1.66);
    } else if (kind === 'vent') {
      for (let k = 0; k < 4; k++) {
        const y = h * range(0.63, 1.16),
          x = range(-1.7, 1.7),
          z = range(-1.8, 1.8);
        dab('pillar', x, y * 0.33, z, 1.62, y * 1.37, 1.62, k % 2 ? 0x453853 : 0x543854, 0.094, 0, 0, k);
        dab('pillar', x, y, z, 1.66, 0.23, 1.66, 0xff4106, 2, 0, 0, k);
        dab('pillar', x, y + 0.24, z, 1.68, 0.32, 1.68, 0x492442, 0, 0, 0, k);
      }
    }
  }
  // Low accents break up the edge where the trail meets the hillside.
  for (let j = 0; j < 176; j++) {
    const r = range(464, 585),
      side = (j % 2 ? 1 : -1) * range(3.48, 7.7);
    if (Math.abs(r - 536) < 5) continue;
    const { dab } = frame(r, side),
      t = range(0, TAU);
    for (let k = 0; k < 4; k++) {
      const x = range(-0.52, 0.52),
        z = range(-0.62, 0.62),
        a = range(0.12, 0.43);
      if (id === 3 || id === 4) {
        dab('dab', x, a * 0.77, z, 0.12, a * 1.48, 0.13, id === 4 ? 0x52743c : moss, 0, 2, range(-0.76, 0.76), t);
        dab(
          'dab',
          x,
          a * 1.81,
          z,
          0.16,
          0.12,
          0.15,
          id === 4 ? (j % 3 ? 0xff699e : cream) : 0xffac34,
          0.26,
          2,
          0,
          t,
        );
      } else if (id === 5) {
        dab('stem', x, a * 0.68, z, a * 0.18, a * 2.24, a * 0.18, 0x2a7b96, 0.45);
        dab('cap', x, a * 1.82, z, a * 0.97, a * 0.7, a * 0.97, j % 3 ? 0x58ffdc : 0xde67ff, 1.17);
      } else if (id === 2) {
        dab(
          'shard',
          x,
          a * 0.47,
          z,
          a * 0.26,
          a * 1.84,
          a * 0.23,
          k % 2 ? 0xd59639 : 0x885232,
          0,
          0,
          range(-1, 1),
          t,
        );
      } else {
        dab('dab', x, 0.03, z, a * 1.56, a, a, id === 1 ? 0xa3deff : 0x482d4e, 0.1, 0, 0, t);
        if (k === 2)
          dab('shard', x, a, z, a * 0.38, a * 1.69, a * 0.49, id === 1 ? 0x41beef : 0xff4615, 0.74, 0, 0.4, t);
      }
    }
  }
  if (id === 1) {
    for (const r of vaults) {
      const { at, dab } = frame(r, 0);
      let prev = at(-15, -2);
      for (let j = 0; j <= 32; j++) {
        const a = (TAU * j) / 64,
          x = -15 * Math.cos(a),
          y = 16 * Math.sin(a) + range(-0.68, 0.68);
        p.line(prev, at(x, y), 2.8, 0x3081a7, 0.18, true);
        dab('dab', x, y + 1.9, 0, 3, 1.6, 3.3, 0xd6ffff);
        if (y > 10) dab('tip', x, y - 3.4, range(-2, 2), 0.69, range(2, 6), 0.8, 0x78efff, 0.41, 0, Math.PI);
        prev = at(x, y);
      }
    }
  }
  add(p, 'approach/' + id, 216);
}
