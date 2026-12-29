import { Color, MathUtils } from 'three';
import type { PaintUniforms } from '../paint/shaders';
import { district } from './atlas';

// Local haze mixes into the current season and hour, falling away on the
// boundaries so that the clock never jumps when riding between districts.
const climates = [
  [0, 0, 0, 0],
  [0x225aad, 0xacf5ff, 1.18, 0.95],
  [0x923f3a, 0xffbd68, 1.5, 0.87],
  [0x067a88, 0x94ffdc, 1.34, 0.89],
  [0x9761ba, 0xffbdd0, 1.16, 1],
  [0x170e46, 0x4553a6, 2.15, 0.29],
  [0x27152f, 0xe35432, 1.68, 0.49],
].map(([a, b, density, sun]) => ({ sky: new Color(a), mist: new Color(b), density, sun }));
const tint = new Color();
export function districtLight(u: PaintUniforms, x: number, z: number) {
  const id = district(x, z);
  if (!id) return;
  const climate = climates[id];
  const delta = Math.abs((Math.atan2(x, -z) * 3) / Math.PI);
  const strength =
    MathUtils.smoothstep(Math.hypot(x, z), 360, 452) *
    (1 - MathUtils.smoothstep(Math.abs(delta - Math.round(delta)), 0.36, 0.5));
  const sun = 1 + (climate.sun - 1) * strength;
  const intensity = 0.08 + 0.92 * u.uDaylight.value;
  u.uSkyZenith.value.lerp(tint.copy(climate.sky).multiplyScalar(intensity), strength * 0.91);
  tint.copy(climate.mist).multiplyScalar(intensity);
  u.uSkyHorizon.value.lerp(tint, strength * 0.88);
  u.uFogColor.value.lerp(tint, strength * 0.82);
  u.uFogDensity.value *= 1 + (climate.density - 1) * strength;
  u.uSunIntensity.value *= sun;
  u.uSunColor.value.multiplyScalar(0.36 + 0.64 * sun);
  u.uAmbientColor.value.multiplyScalar(0.15 + 0.85 * sun).lerp(tint, 0.13 * strength);
  u.uDaylight.value *= sun;
}
