import type { Vec2, WorldSpec } from '../types';
import { createStream } from '../world/rng';
import { smoothstep } from '../world/noise';

export const realms = [
  {
    name: 'Painted Valley',
    place: 'Moonfall Orrery',
    land: 'River meadows',
    story: 'The millers once read the tides from the golden rings. Find the Moon Gate on the southern bank.',
    ink: '#538255',
    ground: 0x87b754,
    gem: 0xffcd74,
  },
  {
    name: 'Rimehold',
    place: 'Cathedral of Ice',
    land: 'Glacial cirques',
    story: 'Glaciers carved these fluted ridges. Five spires mark the night the northern lights froze.',
    ink: '#6295aa',
    ground: 0xb6dded,
    gem: 0x91f5ff,
  },
  {
    name: 'Saffron Reach',
    place: 'Gate of Two Suns',
    land: 'Windswept dunes',
    story: 'Caravans crossed the dunes by watching two suns slip between the sandstone pillars.',
    ink: '#c88b48',
    ground: 0xe6a35e,
    gem: 0xffb842,
  },
  {
    name: 'Jade Stair',
    place: 'Temple of Rain',
    land: 'Bamboo terraces',
    story: 'The first gardeners built the roofs to catch rain for every step of the green hills.',
    ink: '#3b8879',
    ground: 0x57a375,
    gem: 0x68ffcd,
  },
  {
    name: 'Rosewake',
    place: 'The First Bough',
    land: 'Blossoming hills',
    story: 'A single fallen star took root here. Its daughters bloom across the rolling downs.',
    ink: '#be7488',
    ground: 0xc48191,
    gem: 0xff87ce,
  },
  {
    name: 'Lumen Fen',
    place: 'Harp of Echoes',
    land: 'Bioluminescent hollows',
    story: 'The strings remember a lake that once filled the violet basin. Lantern caps trace its shore.',
    ink: '#8472af',
    ground: 0x706098,
    gem: 0xb3a4ff,
  },
  {
    name: 'Cinderfall',
    place: 'Beacon of Embers',
    land: 'Volcanic basalt',
    story: 'The keepers lit this beacon after the eruption. Black pillars guard the old caldera.',
    ink: '#ac5642',
    ground: 0x644957,
    gem: 0xff6933,
  },
] as const;
export const ring = 536,
  seatRadius = 615,
  border = 350;
export const isles = [
  { x: 652, z: -624, y: 142, name: 'Sun Observatory', key: 2 },
  { x: -652, z: 624, y: 133, name: 'Garden of Stars', key: 5 },
];
export const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.z - b.z);
export function axis(id: number, r: number) {
  const a = ((id - 1) * Math.PI) / 3;
  return { x: Math.sin(a) * r, z: -Math.cos(a) * r };
}
export function district(x: number, z: number) {
  if (Math.hypot(x, z) < border) return 0;
  return 1 + ((Math.round((Math.atan2(x, -z) * 3) / Math.PI) + 6) % 6);
}
export function pathDistance(x: number, z: number) {
  const r = Math.hypot(x, z);
  if (r < 330) return Infinity;
  const a = Math.atan2(x, -z);
  return Math.min(
    Math.abs(r - ring),
    Math.hypot(Math.max(0, r - 615), r * Math.sin(a - (Math.round((a * 3) / Math.PI) * Math.PI) / 3)),
  );
}
export function profile(x: number, z: number, seed: number) {
  const r = Math.hypot(x, z);
  const a = (Math.atan2(x, -z) * 3) / Math.PI + 6;
  const k = Math.floor(a),
    f = a - k;
  const phase = (seed % 719) * 0.04;
  const ripple = Math.sin(x * 0.044 + phase) * Math.cos(z * 0.037);
  const roll = Math.sin(x * 0.017 + phase) + Math.cos(z * 0.021);
  function hills(i: number) {
    switch (i % 6) {
      case 0:
        return 49 + 14 * roll + 24 * Math.abs(Math.sin(0.029 * x + 0.016 * z + phase)) + 7 * ripple;
      case 1:
        return 20 + 9 * Math.sin(z * 0.055 + x * 0.024 + 2 * Math.cos(x * 0.023 + phase)) + 3 * roll;
      case 2:
        return 26 + 4.5 * Math.floor(2.4 * roll + 0.95 * ripple) + 2 * ripple;
      case 3:
        return 24 + 7 * roll + 2.7 * ripple;
      case 4:
        return 10 + 4 * Math.cos(0.078 * r + phase) + 3 * ripple + 2.5 * roll;
      default:
        return 28 + 8 * roll + 14 * Math.abs(ripple) + 9 * Math.cos(0.043 * r);
    }
  }
  const v = smoothstep(0.4, 0.6, f);
  const hill = hills(k) * (1 - v) + hills(k + 1) * v;
  const s = axis(k + (f > 0.5 ? 2 : 1), seatRadius);
  const edge = Math.max(Math.abs(x), Math.abs(z));
  const rim = smoothstep(699, 853, edge) * (102 + 19 * roll);
  const approach = Math.min(
    smoothstep(5, 52, pathDistance(x, z)),
    smoothstep(34, 79, Math.hypot(x - s.x, z - s.z)),
  );
  return 23 + (hill - 23) * approach + rim;
}

export interface DistrictSite extends Vec2 {
  id: number;
  arrival: Vec2;
  seal: Vec2;
}
export interface Scenery extends Vec2 {
  id: number;
  size: number;
  variant: number;
}
export function waystones(id: number) {
  const u = axis(id, 1);
  return [514, 556, 578].flatMap((r) =>
    [-4.6, 4.6].map((side) => ({ x: u.x * r + u.z * side, z: u.z * r - u.x * side })),
  );
}
export function populate(w: WorldSpec) {
  const sites: DistrictSite[] = realms.map((_, id) => {
    const center = id ? axis(id, seatRadius) : w.dream.spring;
    const seal = id ? axis(id, 586) : (w.dream.sites.find((s) => s.kind === 'gate') ?? w.spawn);
    return { id, x: center.x, z: center.z, arrival: id ? axis(id, 499) : w.spawn, seal };
  });
  const rng = createStream(1, w.seed, 'seven horizons');
  const scenery: Scenery[] = [];
  for (const s of sites.slice(1)) {
    w.colliders.push({ kind: 'circle', x: s.x, z: s.z, radius: s.id === 4 ? 10 : 22, label: realms[s.id].place });
    const u = axis(s.id, 1);
    for (const point of waystones(s.id))
      w.colliders.push({ ...point, kind: 'circle', radius: 0.42, label: 'waystone' });
    for (const k of [-4.5, 4.5])
      w.colliders.push({
        kind: 'circle',
        x: s.seal.x + u.z * k,
        z: s.seal.z - u.x * k,
        radius: 0.62,
        label: 'seal post',
      });
    for (const side of [-1, 1])
      for (const off of [-52, -24]) {
        w.dream.wild.push({
          x: u.x * (ring + off) + side * u.z * 19,
          z: u.z * (ring + off) - side * u.x * 19,
          y: 23,
        });
      }
    // Frame the approach without planting across the ring road.
    const verge = createStream(1, w.seed, 'approach ' + s.id);
    for (const side of [-1, 1])
      for (const r of [505, 518, 548, 566, 576]) {
        const offset = side * verge.range(7.5, 11.5),
          size = verge.range(0.76, 1.36);
        const x = u.x * r + u.z * offset,
          z = u.z * r - u.x * offset;
        scenery.push({ id: s.id, x, z, variant: verge.int(0, 3), size });
        w.colliders.push({
          x,
          z,
          kind: 'circle',
          radius: size * ([2, 6].includes(s.id) ? 1.65 : 0.64),
          label: 'grove',
        });
      }
    // Scatter families around shared roots, keeping the ring, runestones and sky landings free.
    for (let j = 0; j < 98; j++) {
      const theta = ((s.id - 1) * Math.PI) / 3 + rng.range(-0.52, 0.52),
        radius = rng.range(389, 855);
      for (let n = 0; n < 4; n++) {
        const x = Math.sin(theta) * radius + rng.range(-14, 14),
          z = -Math.cos(theta) * radius + rng.range(-14, 14);
        const size = rng.range(0.55, 1.6) * (n === 0 ? 1.35 : 0.87);
        if (
          Math.max(Math.abs(x), Math.abs(z)) > 791 ||
          pathDistance(x, z) < 9 ||
          dist(s, { x, z }) < 35 ||
          isles.some((q) => dist(q, { x, z }) < 37) ||
          w.dream.wild.some((q) => dist(q, { x, z }) < 6)
        )
          continue;
        const id = district(x, z);
        if (!id) continue;
        const variant = rng.int(0, 4);
        scenery.push({ id, x, z, size, variant });
        if (variant !== 4)
          w.colliders.push({
            kind: 'circle',
            x,
            z,
            radius: size * (id === 6 || id === 2 ? 1.62 : id === 1 ? 0.99 : 0.64),
            label: 'grove',
          });
      }
    }
  }
  for (const h of w.dream.wild) h.y = w.terrainHeightAt(h.x, h.z);
  return { sites, scenery };
}
