import { smoothstep as fade } from '../world/noise';
import { roadDistance } from '../districts/roads';
import type { Vec2 } from '../types';

export const waterY = 16;
const tau = Math.PI * 2;
export const hamlets = [
  'Willow Quay',
  'Frosthook',
  'Amber Caravan',
  'Rainmill',
  'Petal Fair',
  'Glowreed',
  'Kiln Wharf',
];
export const polar = (a: number, r: number) => ({ x: Math.sin(a) * r, z: -Math.cos(a) * r });
export function delta(a: number, b: number) {
  return ((a - b + tau * 2.5) % tau) - Math.PI;
}
export const mouth = 3.53;
export function course(a: number) {
  // A sharp meander enters the southern reaches of Painted Valley.
  return 402 + 8 * Math.sin(5 * a) + 5 * Math.cos(9 * a) - 79 * (1 - fade(0.083, 0.3, Math.abs(delta(a, mouth))));
}
export function riverPoint(a: number, offset = 0) {
  return polar(a, course(a) + offset);
}
const quayEntry = 20.5;
export const ports = hamlets.map((name, id) => {
  const a = id ? ((id - 1) * Math.PI) / 3 + (id === 4 ? -0.235 : 0.235) : mouth;
  const sign = id ? 1 : -1;
  const point = (out: number, side = 0) => {
    const q = riverPoint(a, sign * out);
    return { x: q.x + Math.cos(a) * side, z: q.z + Math.sin(a) * side };
  };
  return { name, id, a, sign, point, boat: point(9), entry: point(quayEntry), lift: point(36), ruin: point(49, -27) };
});
export type Port = (typeof ports)[number];
export const distance = (p: Vec2, q: Vec2) => Math.hypot(p.x - q.x, p.z - q.z);
export const nearPort = (pos: Vec2) =>
  ports.reduce((a, b) => (distance(pos, a.entry) < distance(pos, b.entry) ? a : b));
export function local(p: Port, x: number, z: number) {
  const dx = x - p.entry.x,
    dz = z - p.entry.z;
  return {
    side: dx * Math.cos(p.a) + dz * Math.sin(p.a),
    out: quayEntry + p.sign * (dx * Math.sin(p.a) - dz * Math.cos(p.a)),
  };
}
// Narrow side canals cut into the inside bank, away from the road crossings.
export function inlet(a: number) {
  const t = ((a * 3) / Math.PI + 6) % 1;
  return (
    42 * (1 - fade(0.036, 0.15, Math.abs(delta(a, 1.72)))) +
    31 * (1 - fade(0.014, 0.048, Math.abs(t - 0.69))) * fade(0.32, 0.49, Math.abs(delta(a, mouth)))
  );
}
export function channel(x: number, z: number) {
  const r = Math.hypot(x, z);
  if (r < 222 || r > 508) return null;
  const a = Math.atan2(x, -z),
    d = r - course(a);
  const port = ports.find((p) => Math.abs(delta(a, p.a)) < 0.16);
  const q = port && local(port, x, z);
  const town = q ? fade(-60, -15, q.out) * (1 - fade(31, 44, Math.abs(q.side))) * (1 - fade(53, 68, q.out)) : 0;
  // Quays have straight edges even on moving bends.
  const bank = q ? d + (port!.sign * q.out - d) * town * (1 - fade(4, 14, Math.abs(q.side))) : d;
  return { d: bank, depth: Math.min(bank + inlet(a), -bank), town, side: q?.side ?? 999, out: q?.out ?? 999 };
}
export function sculpt(x: number, z: number, h: number, seed: number) {
  const r = Math.hypot(x, z);
  if (r < 222) return h;
  if (r > 448) {
    // Fracture lines and stepped shelves follow a warped, seed-specific contour.
    const k = (seed % 977) * 0.29;
    const crack = Math.sin(x * 0.033 + k + Math.sin(z * 0.031) * 1.8) + 0.62 * Math.cos(0.061 * z + k);
    const cut = fade(10, 44, roadDistance(x, z)) * fade(448, 500, r) * (1 - fade(733, 790, r));
    const cliff = fade(0.39, 0.52, crack) * (12 + 7 * Math.sin(0.065 * x + k));
    const split = 1 - fade(0.03, 0.28, Math.abs(crack + 0.38));
    h += cut * (cliff - split * 13 + Math.floor(Math.sin(z * 0.037 + k + x * 0.022) * 3) * 1.24);
  }
  const q = channel(x, z);
  if (!q) return h;
  const edge = -q.depth;
  const approach = 1 - fade(26, 47, edge);
  const ramp = fade(339, 362, r) * (1 - fade(453, 474, r)) * (1 - fade(6, 18, roadDistance(x, z)));
  const dry = h + (23 - h) * Math.max(approach, q.town, ramp);
  return dry + (10.5 - dry) * (1 - fade(10, 23, edge));
}
export function crossing(x: number, z: number) {
  const q = channel(x, z);
  if (!q) return null;
  if (q.out >= 9 && q.out <= 32 && Math.abs(q.side) < 3.1) return pierY(q.out);
  const r = Math.hypot(x, z);
  if (r >= 366 && r <= 448 && roadDistance(x, z) < 3.64) return 23.2;
  return null;
}
export function bankSafe(x: number, z: number) {
  const q = channel(x, z);
  return !q || q.depth < -21 || crossing(x, z) !== null;
}
export function portGround(x: number, z: number) {
  const q = channel(x, z);
  return !!q && (q.depth > -26 || q.town > 0);
}
export function berth(p: Port) {
  return { ...p.entry, yaw: Math.atan2(p.lift.x - p.entry.x, p.lift.z - p.entry.z) };
}
export function dockAt(a: number) {
  return ports.find((p) => Math.abs(delta(a, p.a)) * course(a) < 18);
}
export class Cruise {
  speed = 0;
  offset = 0;
  constructor(public angle: number) {}
  step(dt: number, forward: number, right: number, brake = false) {
    const target = brake ? 0 : forward * 16;
    this.speed += (target - this.speed) * (1 - Math.exp(-dt * (brake ? 7 : 2.6)));
    this.offset = Math.max(-6, Math.min(6, this.offset - right * dt * 5));
    const a = this.angle;
    const metres = distance(riverPoint(a - 0.002), riverPoint(a + 0.002)) / 0.004;
    this.angle = (a + (this.speed * dt) / metres + tau) % tau;
    const p = riverPoint(this.angle, this.offset),
      q = riverPoint(this.angle + 0.012, this.offset);
    return { ...p, y: waterY + 0.32, yaw: Math.atan2(q.x - p.x, q.z - p.z), speed: Math.abs(this.speed) };
  }
}
export const buildings = [
  [31, -21],
  [31, 21],
  [44, 14],
  [47, -11],
  [34, -10],
];
export const pierY = (out: number) => 17.3 + 5.9 * fade(11, 24, out);

// Each outcrop is shared by the render and collision passes. Keep the boat
// lane, approaches to bridges and the forecourts free of rock.
export const bluffs = Array.from({ length: 24 }, (_, sector) => {
  const rocks = [];
  for (let i = 0; i < 5; i++) {
    const a = ((sector + 0.08 + 0.19 * i + 0.035 * Math.sin(sector * 39 + i)) * tau) / 24;
    const side = Math.sin(16 * a + Math.sin(a * 5)) > 0 ? 1 : -1;
    const p = riverPoint(a, side * (21 + Math.sin(a * 43) * 3) - (side < 0 ? inlet(a) : 0));
    if (roadDistance(p.x, p.z) < 14 || distance(p, nearPort(p).entry) < 56) continue;
    const size = 1.7 + 1.4 * (1 + Math.sin(a * 19));
    rocks.push({ ...p, a, size, height: 3 + size * (1.4 + Math.cos(a * 12)) });
  }
  return rocks;
});
