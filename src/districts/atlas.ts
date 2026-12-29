import {portGround,bluffs,ports,buildings} from '../voyage/basin';
import { features, vaults } from './features';
import { roadPoint, roadDistance, routes, ring, seatRadius, bearing } from './roads';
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
    story: 'Look between the icicles. A sky ray circles the five spires where the northern lights froze.',
    ink: '#6295aa',
    ground: 0xb6dded,
    gem: 0x91f5ff,
  },
  {
    name: 'Saffron Reach',
    place: 'Gate of Two Suns',
    land: 'Windswept dunes',
    story: 'Follow the ribs of the last sand leviathan. Watch the dark moon eclipse the upper sun.',
    ink: '#c88b48',
    ground: 0xe6a35e,
    gem: 0xffb842,
  },
  {
    name: 'Jade Stair',
    place: 'Temple of Rain',
    land: 'Bamboo terraces',
    story: 'Follow the lanterns between the falls. The temple koi swim through the air above the eaves.',
    ink: '#3b8879',
    ground: 0x57a375,
    gem: 0x68ffcd,
  },
  {
    name: 'Rosewake',
    place: 'The First Bough',
    land: 'Blossoming hills',
    story: 'A fallen star took root here. Every blossom carries a wish, and every lantern carries one home.',
    ink: '#be7488',
    ground: 0xc48191,
    gem: 0xff87ce,
  },
  {
    name: 'Lumen Fen',
    place: 'Harp of Echoes',
    land: 'Bioluminescent hollows',
    story: 'Follow the blue lights over the shallows. Pearls rise along the harp strings as you approach.',
    ink: '#8472af',
    ground: 0x706098,
    gem: 0xb3a4ff,
  },
  {
    name: 'Cinderfall',
    place: 'Beacon of Embers',
    land: 'Volcanic basalt',
    story: 'The last eruption never ended. Its stones are still circling the beacon over the caldera.',
    ink: '#ac5642',
    ground: 0x644957,
    gem: 0xff6933,
  },
] as const;
export { ring, seatRadius } from './roads';
export const border = 350;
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
export const pathDistance = roadDistance;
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
        return 67 + 21 * roll + 24 * Math.abs(Math.sin(0.029 * x + 0.016 * z + phase)) + 7 * ripple;
      case 1:
        return 25 + 17 * Math.sin(z * 0.055 + x * 0.024 + 2 * Math.cos(x * 0.023 + phase)) + 3 * roll;
      case 2:
        return 37 + 7.5 * Math.floor(3.2 * roll + 0.95 * ripple) + 2 * ripple;
      case 3:
        return 29 + 11 * roll + 2.7 * ripple;
      case 4:
        return 20.8 + Math.max(0, roll - 0.65) * 10 + 1.4 * ripple;
      default:
        return 43 + 14 * roll + 25 * Math.abs(ripple) + 9 * Math.cos(0.043 * r);
    }
  }
  const v = smoothstep(0.4, 0.6, f);
  const hill = hills(k) * (1 - v) + hills(k + 1) * v;
  const s = axis(k + (f > 0.5 ? 2 : 1), seatRadius);
  const edge = Math.max(Math.abs(x), Math.abs(z));
  const rim = smoothstep(699, 853, edge) * (102 + 19 * roll);
  const approach = Math.min(
    smoothstep(6, 52, pathDistance(x, z)),
    smoothstep(34, 79, Math.hypot(x - s.x, z - s.z)),
  );
  const id = district(x, z);
  // The ring stays level. The six approach roads climb or descend towards it.
  const lift = routes[id][3] * smoothstep(411, 478, r) * (1 - smoothstep(480, 528, r));
  const road = 23 + lift;
  const basin =
    id === 5
      ? 1.3 * smoothstep(0, 0.11, Math.abs(f - 0.5)) * smoothstep(6, 12, pathDistance(x, z)) * (1 - approach)
      : 0;
  return road + (hill - road) * approach + rim - basin;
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
export function populate(w: WorldSpec) {
  const sites: DistrictSite[] = realms.map((_, id) => {
    const center = id ? axis(id, seatRadius) : w.dream.spring;
    const seal = id ? axis(id, 586) : (w.dream.sites.find((s) => s.kind === 'gate') ?? w.spawn);
    return { id, x: center.x, z: center.z, arrival: id ? roadPoint(id, routes[id][2]) : w.spawn, seal };
  });
  const rng = createStream(1, w.seed, 'seven horizons');
  const scenery: Scenery[] = [];
  for (const s of sites.slice(1)) {
    w.colliders.push({ kind: 'circle', x: s.x, z: s.z, radius: s.id === 4 ? 10 : 22, label: realms[s.id].place });
    for (const side of [-1, 1])
      for (const off of [-52, -24]) {
        w.dream.wild.push({ ...roadPoint(s.id, ring + off, side * 19), y: 23 });
      }
    if (s.id === 1)
      for (const r of vaults) {
        const q = roadPoint(1, r),
          yaw = bearing(1, r);
        for (const side of [-15, 15])
          w.colliders.push({
            kind: 'circle',
            x: q.x - side * Math.cos(yaw),
            z: q.z + side * Math.sin(yaw),
            radius: 2.8,
            label: 'ice arch',
          });
      }
    // Reserve authored vistas before scattering the outer wilds.
    for (const f of features(s.id)) {
      if (!f.radius) continue;
      const point = roadPoint(s.id, f.r, f.side);
      w.colliders.push({ ...point, kind: 'circle', radius: f.radius, label: f.kind });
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
          portGround(x,z)||pathDistance(x, z) < 9 ||
          dist(s, { x, z }) < 35 ||
          isles.some((q) => dist(q, { x, z }) < 37) ||
          w.dream.wild.some((q) => dist(q, { x, z }) < 6)
        )
          continue;
        const id = district(x, z);
        if (!id) continue;
        if (Math.hypot(x, z) > 450 && Math.hypot(x, z) < 605 && pathDistance(x, z) < 22) continue;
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
  for (const sector of bluffs)
    for (const { x, z, size } of sector)
      w.colliders.push({ x, z, kind: 'circle', radius: size, label: 'river bluff' });
  for (const p of ports) {
    for (const [d, side] of buildings)
      w.colliders.push({ ...p.point(d, side), kind: 'circle', radius: 3.7, label: 'harbor house' });
    for (const k of [-1, 1])
      w.colliders.push({ ...p.point(26, 7 * k), kind: 'circle', radius: 2.1, label: 'stall' });
    for (const side of [-30.6, -23.4])
      for (let d = 41; d <= 49; d += 2)
        w.colliders.push({ ...p.point(d, side), kind: 'circle', radius: 1.73, label: 'ruin' });
  }
  return { sites, scenery };
}
