import * as THREE from 'three';
import { Season, Weather } from '../types';

export interface SeasonPalette {
  grassDark: THREE.Color;
  grassMid: THREE.Color;
  grassLight: THREE.Color;
  roadMid: THREE.Color;
  roadTrack: THREE.Color;
  shadowTint: THREE.Color;
  leafA: THREE.Color;
  leafB: THREE.Color;
  leafC: THREE.Color;
  blossom: THREE.Color;
  spruceDark: THREE.Color;
  spruceLight: THREE.Color;
  waterDeep: THREE.Color;
  waterShallow: THREE.Color;
  snowFactor: number;
  leafLoss: number;
  cropColorA: THREE.Color;
  cropColorB: THREE.Color;
  cropColorC: THREE.Color;
  skyZenithDay: THREE.Color;
  skyHorizonDay: THREE.Color;
  fogDay: THREE.Color;
}

const hex = (h: string) => new THREE.Color(h);

export const SEASON_PALETTES: Record<Season, SeasonPalette> = {
  spring: {
    grassDark: hex('#56774c'),
    grassMid: hex('#82ac63'),
    grassLight: hex('#b5d47f'),
    roadMid: hex('#bfa885'),
    roadTrack: hex('#937b5a'),
    shadowTint: hex('#544970'),
    leafA: hex('#8dbb69'),
    leafB: hex('#a3c97d'),
    leafC: hex('#f4b7c5'),
    blossom: hex('#f8ced9'),
    spruceDark: hex('#2d524c'),
    spruceLight: hex('#4f7b61'),
    waterDeep: hex('#377286'),
    waterShallow: hex('#77bfc5'),
    snowFactor: 0.0,
    leafLoss: 0.08,
    cropColorA: hex('#8ab867'),
    cropColorB: hex('#f4b7c5'),
    cropColorC: hex('#c7b3db'),
    skyZenithDay: hex('#588ab5'),
    skyHorizonDay: hex('#e6e1d1'),
    fogDay: hex('#c7d5da'),
  },
  summer: {
    grassDark: hex('#33623a'),
    grassMid: hex('#589547'),
    grassLight: hex('#a5b952'),
    roadMid: hex('#c7ae83'),
    roadTrack: hex('#9a7d56'),
    shadowTint: hex('#24495c'),
    leafA: hex('#3f783b'),
    leafB: hex('#67a147'),
    leafC: hex('#c9c553'),
    blossom: hex('#e7bf54'),
    spruceDark: hex('#1e423e'),
    spruceLight: hex('#3a6d56'),
    waterDeep: hex('#225c6b'),
    waterShallow: hex('#338983'),
    snowFactor: 0.0,
    leafLoss: 0.0,
    cropColorA: hex('#e7bf54'),
    cropColorB: hex('#7da74f'),
    cropColorC: hex('#8b78b8'),
    skyZenithDay: hex('#3b73a8'),
    skyHorizonDay: hex('#dae5df'),
    fogDay: hex('#bdd3d4'),
  },
  autumn: {
    grassDark: hex('#5d5e37'),
    grassMid: hex('#8a8c44'),
    grassLight: hex('#c7a44a'),
    roadMid: hex('#b9976f'),
    roadTrack: hex('#876447'),
    shadowTint: hex('#493950'),
    leafA: hex('#a64d33'),
    leafB: hex('#d89036'),
    leafC: hex('#f7d675'),
    blossom: hex('#e8a346'),
    spruceDark: hex('#233e3d'),
    spruceLight: hex('#466351'),
    waterDeep: hex('#2c4f65'),
    waterShallow: hex('#638b96'),
    snowFactor: 0.0,
    leafLoss: 0.16,
    cropColorA: hex('#d89036'),
    cropColorB: hex('#c7663e'),
    cropColorC: hex('#d9c273'),
    skyZenithDay: hex('#4f739a'),
    skyHorizonDay: hex('#e9cfad'),
    fogDay: hex('#cfb9a8'),
  },
  winter: {
    grassDark: hex('#516678'),
    grassMid: hex('#9cb3be'),
    grassLight: hex('#d7e8ec'),
    roadMid: hex('#8f959a'),
    roadTrack: hex('#6d6966'),
    shadowTint: hex('#182e4d'),
    leafA: hex('#6c727a'),
    leafB: hex('#9fb3be'),
    leafC: hex('#d7e8ec'),
    blossom: hex('#e8f2f5'),
    spruceDark: hex('#1b333d'),
    spruceLight: hex('#6b95a6'),
    waterDeep: hex('#183850'),
    waterShallow: hex('#7eb8cb'),
    snowFactor: 1.0,
    leafLoss: 0.68,
    cropColorA: hex('#c9dbe3'),
    cropColorB: hex('#9cb8c7'),
    cropColorC: hex('#d7e8ec'),
    skyZenithDay: hex('#4e6e94'),
    skyHorizonDay: hex('#cedce4'),
    fogDay: hex('#b9cbd8'),
  },
};

export interface LightingState {
  sunDir: THREE.Vector3;
  sunColor: THREE.Color;
  sunIntensity: number;
  skyZenith: THREE.Color;
  skyHorizon: THREE.Color;
  fogColor: THREE.Color;
  fogDensity: number;
  shadowTint: THREE.Color;
  ambientColor: THREE.Color;
  ambientIntensity: number;
  daylight: number;
  lanternLevel: number;
  auroraIntensity: number;
}

const _dawnZenith = hex('#3d4c7a');
const _dawnHorizon = hex('#efaa7e');
const _sunsetZenith = hex('#3d3866');
const _sunsetHorizon = hex('#e88351');
const _nightZenith = hex('#0c172b');
const _nightHorizon = hex('#1d3252');
const _nightFog = hex('#16243b');
const _sunGold = hex('#ffd79a');
const _sunNoon = hex('#fff2d6');
const _sunLow = hex('#ff9e5b');
const _moonLight = hex('#92b5db');

export function computeLightingState(
  season: Season,
  hour: number,
  weather: Weather,
  auroraPreview: boolean,
  out?: LightingState,
): LightingState {
  const pal = SEASON_PALETTES[season];
  const state: LightingState = out ?? {
    sunDir: new THREE.Vector3(0.5, 0.5, 0.5),
    sunColor: new THREE.Color(),
    sunIntensity: 1,
    skyZenith: new THREE.Color(),
    skyHorizon: new THREE.Color(),
    fogColor: new THREE.Color(),
    fogDensity: 0.0022,
    shadowTint: new THREE.Color(),
    ambientColor: new THREE.Color(),
    ambientIntensity: 0.5,
    daylight: 1,
    lanternLevel: 0,
    auroraIntensity: 0,
  };

  // Sun angle across 24h: rises at 6:00, peaks at 12:30, sets at 19:30.
  const solarPhase = ((hour - 6.0) / 13.5) * Math.PI;
  const rawElev = Math.sin(solarPhase);
  const inDayWindow = hour >= 5.2 && hour <= 20.6;
  const elev = inDayWindow ? Math.max(-0.22, rawElev * 0.88) : -0.35;
  const azimuth = 0.55 + (hour / 24) * Math.PI * 1.45;

  // For default 16:00 autumn, make sure warm golden light breaks from west-southwest across the road toward the windmill!
  const sunX = Math.cos(azimuth) * Math.cos(Math.max(0.08, elev));
  const sunZ = Math.sin(azimuth) * Math.cos(Math.max(0.08, elev));
  const sunY = Math.max(0.14, elev);

  // Daylight blend 0..1
  const daylight = THREE.MathUtils.clamp((rawElev + 0.16) / 0.52, 0, 1);
  const goldenFactor = Math.exp(-Math.pow((hour - 16.4) / 2.2, 2)) + Math.exp(-Math.pow((hour - 6.8) / 1.8, 2));
  const sunsetFactor = Math.exp(-Math.pow((hour - 19.0) / 1.4, 2));
  const dawnFactor = Math.exp(-Math.pow((hour - 6.2) / 1.3, 2));

  if (daylight > 0.08) {
    state.sunDir.set(sunX, sunY, sunZ).normalize();
  } else {
    // High cool moonlight when sun is down
    state.sunDir.set(-0.35, 0.72, -0.58).normalize();
  }

  // Sky zenith & horizon
  state.skyZenith.copy(_nightZenith).lerp(pal.skyZenithDay, daylight);
  state.skyZenith.lerp(_dawnZenith, dawnFactor * 0.55);
  state.skyZenith.lerp(_sunsetZenith, sunsetFactor * 0.7);

  state.skyHorizon.copy(_nightHorizon).lerp(pal.skyHorizonDay, daylight);
  state.skyHorizon.lerp(_dawnHorizon, dawnFactor * 0.65);
  state.skyHorizon.lerp(_sunsetHorizon, sunsetFactor * 0.8);

  // Fog tracks horizon smoothly
  state.fogColor.copy(_nightFog).lerp(pal.fogDay, daylight);
  state.fogColor.lerp(state.skyHorizon, 0.35);

  const weatherFog = weather === 'mist' ? 0.0044 : weather === 'snow' ? 0.0036 : weather === 'shower' ? 0.0031 : 0.0019;
  state.fogDensity = weatherFog + (1 - daylight) * 0.00055;

  // Sun color & intensity
  state.sunColor.copy(_moonLight).lerp(_sunNoon, daylight);
  state.sunColor.lerp(_sunGold, Math.min(1, goldenFactor * 0.82));
  state.sunColor.lerp(_sunLow, Math.min(1, sunsetFactor * 0.65));

  const weatherDim = weather === 'shower' ? 0.68 : weather === 'mist' ? 0.78 : weather === 'snow' ? 0.82 : 1.0;
  state.sunIntensity = (0.36 + daylight * 1.18) * weatherDim;

  // Shadow tint shifts subtly plum/blue/teal
  state.shadowTint.copy(pal.shadowTint);
  if (daylight < 0.35) {
    state.shadowTint.lerp(hex('#13223b'), 1 - daylight / 0.35);
  }

  // Ambient fill (always warm/cool balanced, never flat black night)
  state.ambientColor.copy(_nightHorizon).lerp(pal.skyHorizonDay, daylight * 0.75 + 0.25);
  state.ambientIntensity = (0.42 + daylight * 0.32) * (season === 'winter' ? 1.1 : 1.0);

  state.daylight = daylight;
  state.lanternLevel = THREE.MathUtils.clamp((0.62 - daylight) / 0.52, 0, 1);

  const isClearNight = daylight < 0.22 && (weather === 'clear' || auroraPreview);
  state.auroraIntensity = auroraPreview
    ? Math.max(0.88, (1 - daylight) * 1.0)
    : season === 'winter' && isClearNight
      ? THREE.MathUtils.clamp((0.22 - daylight) / 0.2, 0, 0.92)
      : 0;

  return state;
}
