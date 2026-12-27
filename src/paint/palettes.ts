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
    grassDark: hex('#2c6334'),
    grassMid: hex('#56a14a'),
    grassLight: hex('#92cc63'),
    roadMid: hex('#c2ab89'),
    roadTrack: hex('#8f7858'),
    shadowTint: hex('#36476d'),
    leafA: hex('#4f9948'),
    leafB: hex('#84c05c'),
    leafC: hex('#f2b6c8'),
    blossom: hex('#f6ccd8'),
    spruceDark: hex('#164035'),
    spruceLight: hex('#2c7054'),
    waterDeep: hex('#1c5f7d'),
    waterShallow: hex('#4cb1bf'),
    snowFactor: 0.0,
    leafLoss: 0.06,
    cropColorA: hex('#7eb55e'),
    cropColorB: hex('#f2b6c8'),
    cropColorC: hex('#b59ce0'),
    skyZenithDay: hex('#2269b5'),
    skyHorizonDay: hex('#cfe5f2'),
    fogDay: hex('#b5d0e0'),
  },
  summer: {
    grassDark: hex('#1e592d'),
    grassMid: hex('#3e8f42'),
    grassLight: hex('#7bc255'),
    roadMid: hex('#c4ad88'),
    roadTrack: hex('#937b56'),
    shadowTint: hex('#1e4463'),
    leafA: hex('#286936'),
    leafB: hex('#4e9944'),
    leafC: hex('#b5c94f'),
    blossom: hex('#e7bf54'),
    spruceDark: hex('#10382e'),
    spruceLight: hex('#26694a'),
    waterDeep: hex('#145670'),
    waterShallow: hex('#2da19e'),
    snowFactor: 0.0,
    leafLoss: 0.0,
    cropColorA: hex('#e7bf54'),
    cropColorB: hex('#61a146'),
    cropColorC: hex('#8b78c7'),
    skyZenithDay: hex('#185fae'),
    skyHorizonDay: hex('#bedff2'),
    fogDay: hex('#9fc8de'),
  },
  autumn: {
    grassDark: hex('#2c5833'),
    grassMid: hex('#4f8242'),
    grassLight: hex('#8aa649'),
    roadMid: hex('#b99a74'),
    roadTrack: hex('#856549'),
    shadowTint: hex('#32405e'),
    leafA: hex('#a84d32'),
    leafB: hex('#d98f34'),
    leafC: hex('#f2cf68'),
    blossom: hex('#e8a346'),
    spruceDark: hex('#153930'),
    spruceLight: hex('#2e6347'),
    waterDeep: hex('#184c6b'),
    waterShallow: hex('#3d8d9e'),
    snowFactor: 0.0,
    leafLoss: 0.14,
    cropColorA: hex('#d89036'),
    cropColorB: hex('#c7663e'),
    cropColorC: hex('#d9c273'),
    skyZenithDay: hex('#2463a6'),
    skyHorizonDay: hex('#d6e0e8'),
    fogDay: hex('#a8c2d6'),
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
    leafLoss: 0.98,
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

const _dawnZenith = hex('#303d69');
const _dawnHorizon = hex('#f2a673');
const _sunsetZenith = hex('#2d2754');
const _sunsetHorizon = hex('#e87544');
const _nightZenith = hex('#071022');
const _nightHorizon = hex('#122442');
const _nightFog = hex('#0d1a30');
const _sunGold = hex('#ffd185');
const _sunNoon = hex('#fff2d6');
const _sunLow = hex('#ff8d4a');
const _moonLight = hex('#7ba6db');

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

  const sunX = Math.cos(azimuth) * Math.cos(Math.max(0.08, elev));
  const sunZ = Math.sin(azimuth) * Math.cos(Math.max(0.08, elev));
  const sunY = Math.max(0.14, elev);

  // Daylight blend 0..1
  const daylight = THREE.MathUtils.clamp((rawElev + 0.16) / 0.52, 0, 1);
  const goldenFactor = Math.exp(-Math.pow((hour - 16.5) / 2.0, 2)) + Math.exp(-Math.pow((hour - 6.8) / 1.7, 2));
  const sunsetFactor = Math.exp(-Math.pow((hour - 19.1) / 1.4, 2));
  const dawnFactor = Math.exp(-Math.pow((hour - 6.1) / 1.3, 2));

  if (daylight > 0.08) {
    state.sunDir.set(sunX, sunY, sunZ).normalize();
  } else {
    // High cool silver-blue moonlight slicing cleanly across the valley
    state.sunDir.set(-0.42, 0.68, -0.6).normalize();
  }

  // Sky zenith & horizon
  state.skyZenith.copy(_nightZenith).lerp(pal.skyZenithDay, daylight);
  state.skyZenith.lerp(_dawnZenith, dawnFactor * 0.6);
  state.skyZenith.lerp(_sunsetZenith, sunsetFactor * 0.78);

  state.skyHorizon.copy(_nightHorizon).lerp(pal.skyHorizonDay, daylight);
  state.skyHorizon.lerp(_dawnHorizon, dawnFactor * 0.72);
  state.skyHorizon.lerp(_sunsetHorizon, sunsetFactor * 0.86);

  // Fog tracks horizon smoothly
  state.fogColor.copy(_nightFog).lerp(pal.fogDay, daylight);
  state.fogColor.lerp(state.skyHorizon, 0.35);

  const weatherFog = weather === 'mist' ? 0.0033 : weather === 'snow' ? 0.0027 : weather === 'shower' ? 0.0029 : 0.00115;
  state.fogDensity = weatherFog + (1 - daylight) * 0.00075;

  // Sun/moon color & dramatic intensity curve
  state.sunColor.copy(_moonLight).lerp(_sunNoon, daylight);
  state.sunColor.lerp(_sunGold, Math.min(1, goldenFactor * 0.88));
  state.sunColor.lerp(_sunLow, Math.min(1, sunsetFactor * 0.72));

  const weatherDim = weather === 'shower' ? 0.68 : weather === 'mist' ? 0.78 : weather === 'snow' ? 0.82 : 1.0;
  state.sunIntensity = (0.24 + daylight * 1.32) * weatherDim;

  // Shadow tint shifts deeply indigo-plum at night for true storybook moonlight
  state.shadowTint.copy(pal.shadowTint);
  if (daylight < 0.42) {
    state.shadowTint.lerp(hex('#0a152e'), 1 - daylight / 0.42);
  }

  // Moody ambient fill — crisp cool dark indigo at night so lanterns truly glow!
  state.ambientColor.copy(_nightHorizon).lerp(pal.skyHorizonDay, daylight * 0.88 + 0.06);
  state.ambientIntensity = (0.16 + daylight * 0.56) * (season === 'winter' ? 1.18 : 1.0);

  state.daylight = daylight;
  state.lanternLevel = THREE.MathUtils.clamp((0.72 - daylight) / 0.52, 0, 1);

  const isClearNight = daylight < 0.22 && (weather === 'clear' || auroraPreview);
  state.auroraIntensity = auroraPreview
    ? Math.max(0.85, (1 - daylight) * 1.0)
    : season === 'winter' && isClearNight
      ? THREE.MathUtils.clamp((0.22 - daylight) / 0.2, 0, 0.92)
      : 0;

  return state;
}
