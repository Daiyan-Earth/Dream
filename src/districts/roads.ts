export const ring = 536,
  seatRadius = 615;
// Each road winds within its sector. Keep its ends radial so it still meets
// the old valley and seal. Same coefficients drive the map, terrain and GLSL.
export const routes = [
  // lateral bend, reverse bend, arrival radius, elevation at the overlook
  [0, 0, 0, 0],
  [-18, 8, 490, -4],
  [39, 1, 476, 10],
  [-27, -12, 506, -6],
  [23, -9, 493, 5],
  [-13, 4, 513, 0],
  [31, 14, 482, 6],
] as const;

export function bend(id: number, r: number) {
  const t = Math.min(1, Math.max(0, (r - 380) / 206));
  const s = Math.sin(t * Math.PI);
  const [arc, reverse] = routes[id];
  return s * s * (arc + reverse * Math.sin(2 * t * Math.PI));
}
export function roadPoint(id: number, r: number, side = 0) {
  const a = ((id - 1) * Math.PI) / 3 + bend(id, r) / r;
  return { x: Math.sin(a) * r + Math.cos(a) * side, z: -Math.cos(a) * r + Math.sin(a) * side };
}
export function bearing(id: number, r: number) {
  const a = roadPoint(id, r),
    b = roadPoint(id, r + 13);
  return Math.atan2(b.x - a.x, b.z - a.z);
}
export function roadDistance(x: number, z: number) {
  const r = Math.hypot(x, z);
  if (r < 330) return Infinity;
  const a = Math.atan2(x, -z),
    i = Math.round((a * 3) / Math.PI);
  const side = r * Math.sin(a - (i * Math.PI) / 3 - bend(1 + ((i + 6) % 6), r) / r);
  return Math.min(Math.abs(r - ring), Math.hypot(Math.max(0, r - seatRadius), side));
}
