export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export type Weather = 'clear' | 'mist' | 'shower' | 'snow';
export type QualityPreset = 'low' | 'balanced' | 'high';
export type TravelMode = 'foot' | 'sitting' | 'bike' | 'boat' | 'sky';

export type LandmarkId =
  | 'lantern_oak'
  | 'stonebow_bridge'
  | 'mill_green'
  | 'ribbon_fields'
  | 'northlight_ridge'
  | 'reedwater'
  | 'copper_wood';

export interface Vec2 {
  x: number;
  z: number;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Landmark {
  id: LandmarkId;
  name: string;
  x: number;
  y: number;
  z: number;
  radius: number;
  subtitle: string;
}

export interface RoadNode {
  id: string;
  x: number;
  z: number;
}

export interface RoadPoint {
  x: number;
  y: number;
  z: number;
  tx: number;
  tz: number;
  width: number;
  dist: number;
}

export interface RoadEdge {
  id: string;
  from: LandmarkId;
  to: LandmarkId;
  kind: 'main' | 'cycle' | 'foot';
  width: number;
  points: RoadPoint[];
  length: number;
  maxGrade: number;
}

export interface BridgeSpec {
  id: string;
  name: string;
  x: number;
  z: number;
  /** Direction vector pointing along the bridge deck (unit length). */
  dirX: number;
  dirZ: number;
  length: number;
  halfWidth: number;
  deckY: number;
  approachLength: number;
  archRadius: number;
  kind: 'stone' | 'timber';
  riverY: number;
}

export interface Seat {
  id: string;
  label: string;
  kind: 'bench' | 'log' | 'overlook';
  x: number;
  y: number;
  z: number;
  facingYaw: number;
  approachX: number;
  approachZ: number;
  exitX: number;
  exitZ: number;
  viewTargetX: number;
  viewTargetY: number;
  viewTargetZ: number;
}

export interface Building {
  id: string;
  kind: 'windmill' | 'bakery' | 'cottage' | 'shop' | 'farmstead' | 'cabin' | 'fountain' | 'jetty';
  x: number;
  y: number;
  z: number;
  yaw: number;
  width: number;
  depth: number;
  height: number;
  roofHeight: number;
  wallColor: number;
  roofColor: number;
  shutterColor: number;
  hasChimney: boolean;
  hasStall: boolean;
  hasWashLine: boolean;
  variant: number;
}

export interface TreeRecord {
  id: string;
  kind: 'oak' | 'autumn' | 'birch' | 'spruce' | 'orchard' | 'hero_oak';
  x: number;
  y: number;
  z: number;
  scale: number;
  height: number;
  trunkRadius: number;
  crownRadius: number;
  yaw: number;
  leanX: number;
  leanZ: number;
  colorOffset: number;
  seasonOffset: number;
}

export interface RockRecord {
  id: string;
  x: number;
  y: number;
  z: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  yaw: number;
  isRiver: boolean;
}

export interface FenceSegment {
  x1: number;
  y1: number;
  z1: number;
  x2: number;
  y2: number;
  z2: number;
  kind: 'wood' | 'blue_gate' | 'stone_wall';
}

export interface Signpost {
  id: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  motif: 'pennant' | 'gate' | 'cairn';
  label: string;
}

export interface TerraceStep {
  x: number;
  y: number;
  z: number;
  yaw: number;
  length: number;
  height: number;
  cropKind: 'grain' | 'blossom' | 'lavender' | 'orchard';
}

export interface Collider {
  kind: 'circle' | 'box';
  x: number;
  z: number;
  radius?: number;
  halfW?: number;
  halfD?: number;
  yaw?: number;
  label?: string;
}

export interface RiverSample {
  x: number;
  z: number;
  waterY: number;
  halfWidth: number;
  dirX: number;
  dirZ: number;
  t: number;
}

export interface WorldSpec {
  dream: import('./dream/layout').DreamLayout;
  generatorVersion: number;
  seed: number;
  size: number;
  halfSize: number;
  landmarks: Record<LandmarkId, Landmark>;
  landmarkList: Landmark[];
  roads: RoadEdge[];
  river: RiverSample[];
  pond: { x: number; z: number; radiusX: number; radiusZ: number; waterY: number };
  outlet: RiverSample[];
  waterfall: { x: number; y: number; z: number; drop: number };
  bridges: BridgeSpec[];
  buildings: Building[];
  trees: TreeRecord[];
  rocks: RockRecord[];
  fences: FenceSegment[];
  seats: Seat[];
  signposts: Signpost[];
  terraces: TerraceStep[];
  colliders: Collider[];
  spawn: { x: number; y: number; z: number; yaw: number };
  initialBike: { x: number; y: number; z: number; yaw: number };
  archLandmark: { x: number; y: number; z: number; yaw: number; scale: number };
  terrainHeightAt: (x: number, z: number) => number;
  terrainNormalAt: (x: number, z: number, out?: Vec3) => Vec3;
  deckHeightAt: (x: number, z: number) => number | null;
  surfaceHeightAt: (x: number, z: number) => number;
  roadInfoAt: (x: number, z: number) => { factor: number; kind: 'main' | 'cycle' | 'foot' | 'none'; tx: number; tz: number; width: number };
  riverInfoAt: (x: number, z: number) => { inWater: boolean; depth: number; waterY: number; distToEdge: number; dirX: number; dirZ: number; isPond: boolean };
  isWalkableWater: (x: number, z: number) => boolean;
  layoutHash: string;
}

export interface ValidationReport {
  valid: boolean;
  seed: number;
  layoutHash: string;
  issues: string[];
  stats: {
    landmarkCount: number;
    roadCount: number;
    bridgeCount: number;
    buildingCount: number;
    seatCount: number;
    treeCount: number;
    maxMainGrade: number;
    firstRideLength: number;
    longCircuitLength: number;
    millVisibleFromOak: boolean;
  };
}

export interface TravelerState {
  x: number;
  y: number;
  z: number;
  yaw: number;
  vx: number;
  vz: number;
  speed: number;
  mode: TravelMode;
  seatId: string | null;
  running: boolean;
  grounded: boolean;
  stridePhase: number;
  lastSafeX: number;
  lastSafeY: number;
  lastSafeZ: number;
  lastSafeYaw: number;
}

export interface BikeState {
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  steerAngle: number;
  leanAngle: number;
  wheelAngle: number;
  pedalAngle: number;
  pitch: number;
  mounted: boolean;
  pedaling: boolean;
  braking: boolean;
  bellTimer: number;
}

export interface EnvironmentState {
  season: Season;
  day: number; // 0..2 within season
  hour: number; // 0..24
  weather: Weather;
  clockFrozen: boolean;
  auroraPreview: boolean;
  auroraIntensity: number;
  windStrength: number;
  windDirX: number;
  windDirZ: number;
  lanternLevel: number;
  daylight: number;
  elapsed: number;
}

export interface GameSettings {
  quality: QualityPreset;
  masterVolume: number;
  ambienceVolume: number;
  effectsVolume: number;
  muted: boolean;
  sensitivity: number;
  invertY: boolean;
  reducedMotion: boolean;
  showCompass: boolean;
  runToggle: boolean;
}

export interface SaveGame {
  schemaVersion: number;
  generatorVersion: number;
  seed: number;
  traveler: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    mode: TravelMode;
    seatId: string | null;
    lastSafeX: number;
    lastSafeY: number;
    lastSafeZ: number;
    lastSafeYaw: number;
  };
  bike: {
    x: number;
    y: number;
    z: number;
    yaw: number;
  };
  environment: {
    season: Season;
    day: number;
    hour: number;
    weather: Weather;
    clockFrozen: boolean;
    auroraPreview: boolean;
  };
  settings: GameSettings;
  updatedAt: number;
}

export interface ShareParams {
  version: number;
  seed: number;
  season: Season;
  hour: number;
}

export interface CameraPreset {
  id: 'OakOpening' | 'BridgeDeck' | 'MarketCorner' | 'OrchardSteps' | 'ForestFloor' | 'RidgeNight' | 'Moonfall' | 'StarGrove' | 'SkyVillage' | 'DreamGate' | 'LanternCourt';
  label: string;
  position: Vec3;
  target: Vec3;
  season?: Season;
  hour?: number;
  aurora?: boolean;
}

export const GENERATOR_VERSION = 1;
export const SAVE_SCHEMA_VERSION = 1;
export const DEFAULT_SEED = 2718;
export const REGRESSION_SEEDS = [2718, 0, 1, 73021, 4294967295] as const;
export const SEASONS: readonly Season[] = ['spring', 'summer', 'autumn', 'winter'] as const;
export const WEATHERS: readonly Weather[] = ['clear', 'mist', 'shower', 'snow'] as const;
