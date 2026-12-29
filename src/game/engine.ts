import {Cruise,ports,local,nearPort,dockAt,berth,distance,channel,type Port} from '../voyage/basin';
import {Skywalk} from '../voyage/sky';
import {Fleet} from '../voyage/vessel';
import {districtLight} from '../districts/light';
import { Journey } from '../districts/journey';
import { oilFinish } from '../paint/finish';
import { contactSegment } from '../paint/meadowLight';
import { createClearanceIndex } from '../world/clearance';
import * as THREE from 'three';
import {
  BikeState,
  CameraPreset,
  DEFAULT_SEED,
  EnvironmentState,
  GameSettings,
  GENERATOR_VERSION,
  Landmark,
  QualityPreset,
  SAVE_SCHEMA_VERSION,
  SaveGame,
  Season,
  Seat,
  TravelerState,
  Weather,
  WorldSpec,
} from '../types';
import { generateWorld, validateWorld } from '../world/generate';
import { clamp } from '../world/noise';
import { normalizeSeed } from '../world/rng';
import { createPaintTextures, PaintTextures } from '../paint/atlas';
import { computeLightingState, LightingState } from '../paint/palettes';
import { createSharedPaintUniforms, PaintUniforms } from '../paint/shaders';
import { buildWorldVisuals, WorldVisuals } from '../paint/worldRenderer';
import { createTravelerRig, TravelerRig } from '../actors/traveler';
import { BIKE_WHEEL_RADIUS, BIKE_WHEELBASE, BicycleRig, createBicycleRig } from '../actors/bicycle';
import { createLivingWorld, LivingWorld } from '../actors/livingWorld';
import { advanceClock, createDefaultEnvironment, defaultWeatherForSeason } from '../environment/clock';
import { ValleyAudio } from '../environment/audio';
import { DEFAULT_SETTINGS, loadSaveGame, loadSettings, writeSaveGame } from '../storage/save';

export interface HudSnapshot {
  entered: boolean;
  paused: boolean;
  uiHidden: boolean;
  mapOpen: boolean;
  isPreview: boolean;
  seed: number;
  season: Season;
  hour: number;
  day: number;
  weather: Weather;
  clockFrozen: boolean;
  auroraPreview: boolean;
  mode: TravelerState['mode'];
  speed: number;
  headingDeg: number;
  landmarkName: string | null;
  landmarkSubtitle: string | null;
  contextPrompt: string | null;
  harborAction?: string|null;
  canSit: boolean;
  canMount: boolean;
  canRingBell: boolean;
  storageWarning: string | null;
  activePreset: CameraPreset['id'] | null;
  fps: number;
  draws: number;
  triangles: number;
}

export interface InputState {
  forward: number; // -1..1
  right: number; // -1..1
  run: boolean;
  brake: boolean;
  orbitDX: number;
  orbitDY: number;
  zoomDelta: number;
}

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export function buildCameraPresets(world: WorldSpec): CameraPreset[] {
  const stalls = world.buildings.filter(b => b.hasStall);
  const mill = world.buildings.find((b) => b.kind === 'windmill');
  const mx = mill?.x ?? 57;
  const mz = mill?.z ?? -87;
  const my = mill?.y ?? 9;
  const br = world.bridges[0];
  const mg = world.landmarks.mill_green;
  const rf = world.landmarks.ribbon_fields;
  const cw = world.landmarks.copper_wood;
  const nr = world.landmarks.northlight_ridge;
  const stall = stalls.find(b => b.kind === 'bakery') ?? stalls[0] ?? world.buildings[0];
  const front = (dx: number, dz: number, dy: number) => ({
    x: stall.x + Math.cos(stall.yaw)*dx + Math.sin(stall.yaw)*dz,
    z: stall.z - Math.sin(stall.yaw)*dx + Math.cos(stall.yaw)*dz,
    y: stall.y + dy,
  });
  const { spring, sites } = world.dream;
  const tree = sites.find((s) => s.kind === 'willow') ?? cw;
  const gate = sites.find((s) => s.kind === 'gate') ?? cw;

  return [
    {
      id: 'OakOpening',
      label: 'Oak Opening',
      position: { x: world.spawn.x - 1.2, y: world.spawn.y + 2.5, z: world.spawn.z + 5.8 },
      target: { x: mx * 0.42, y: my + 5.5, z: mz * 0.35 + br.z * 0.5 },
      season: 'autumn',
      hour: 16.0,
    },
    {
      id: 'BridgeDeck',
      label: 'Bridge Deck',
      position: { x: br.x + 12, y: br.deckY + 3.2, z: br.z + 16 },
      target: { x: br.x - 2, y: br.deckY + 1.0, z: br.z - 2 },
      season: 'autumn',
      hour: 15.5,
    },
    {
      id: 'LanternCourt',
      label: 'Lantern Court',
      position: front(4.1, stall.depth/2 + 9.2, 2.1),
      target: front(0, stall.depth/2, 3.55),
      season: 'summer',
      hour: 18.9,
    },
    {
      id: 'MarketCorner',
      label: 'Market Corner',
      position: { x: mg.x - 12, y: mg.y + 3.4, z: mg.z + 18 },
      target: { x: mx, y: my + 8.5, z: mz },
      season: 'summer',
      hour: 14.5,
    },
    {
      id: 'OrchardSteps',
      label: 'Orchard Steps',
      position: { x: rf.x - 32, y: rf.y + 5.0, z: rf.z + 14 },
      target: { x: br.x + 15, y: br.deckY + 4, z: br.z - 12 },
      season: 'spring',
      hour: 10.5,
    },
    {
      id: 'ForestFloor',
      label: 'Forest Floor',
      position: { x: cw.x + 12, y: cw.y + 2.6, z: cw.z + 10 },
      target: { x: cw.x - 14, y: cw.y + 3.8, z: cw.z - 12 },
      season: 'autumn',
      hour: 16.8,
    },
    {
      id: 'Moonfall',
      label: 'Moonfall',
      position: { x: spring.x + 34, y: 24, z: spring.z + 47 },
      target: { x: spring.x, y: 21, z: spring.z - 5 },
      season: 'spring',
      hour: 17.25,
    },
    {
      id: 'StarGrove',
      label: 'Star Willow',
      position: { x: tree.x + 5, y: tree.y + 3.5, z: tree.z + 23 },
      target: { x: tree.x, y: tree.y + 7.4, z: tree.z },
      season: 'summer',
      hour: 19.1,
    },
    {
      id: 'DreamGate',
      label: 'Moon Gate',
      position: { x: gate.x, y: gate.y + 2.1, z: gate.z + 12 },
      target: { x: gate.x, y: gate.y + 3.2, z: gate.z },
      season: 'autumn',
      hour: 20.3,
    },
    {
      id: 'SkyVillage',
      label: 'Sky Village',
      position: { x: rf.x - 8, y: 49, z: rf.z + 63 },
      target: { x: rf.x - 34, y: 48, z: rf.z + 28 },
      season: 'winter',
      hour: 15,
    },
    {
      id: 'RidgeNight',
      label: 'Ridge Night',
      position: { x: nr.x + 6, y: nr.y + 3.5, z: nr.z + 12 },
      target: { x: mg.x - 15, y: mg.y + 18, z: mg.z - 80 },
      season: 'winter',
      hour: 22.5,
      aurora: true,
    },
  ];
}

export class PaintedValleyEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private finish = oilFinish();
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private uniforms: PaintUniforms;
  private textures: PaintTextures;
  private lighting: LightingState;
  private audio = new ValleyAudio();

  private world!: WorldSpec;
  journey!: Journey;
  private budgetTime = 0;
  private slowSeconds = 0;
  private fastSeconds = 0;
  private qualityScale = 1;
  mapActor() {
    return { x: this.traveler.x, z: this.traveler.z, bike: this.bike, bridge: this.walk };
  }
  toggleMap() {
    this.journey.open = !this.journey.open;
    this.uiHidden = false;
    this.setPaused(this.journey.open);
  }
  private fleet!: Fleet;
  private cruise?: Cruise;
  private walk?: Skywalk;
  private departure?: Port;
  private offGround() {
    return !!(this.cruise || this.walk);
  }
  private endTrip() {
    this.fleet?.bridge();
    this.walk = undefined;
    this.cruise = undefined;
    this.departure = undefined;
  }
  private harborAction() {
    if (this.cruise) return dockAt(this.cruise.angle) ? 'Land' : null;
    if (this.walk) return 'Descend';
    if (this.traveler.mode !== 'foot') return null;
    const p = nearPort(this.traveler),
      q = local(p, this.traveler.x, this.traveler.z);
    if (q.out <= 22 && q.out >= 8 && Math.abs(q.side) < 3.2) return 'Board';
    if (distance(p.lift, this.traveler) < 3.5) return 'Ascend';
    return null;
  }
  travelPort(id: number, sky = false) {
    const port = ports[id];
    if (!port) return false;
    const q = sky ? { ...port.lift, yaw: port.a * -1 } : berth(port);
    this.endTrip();
    this.placeTraveler(q, false, null);
    if (sky) this.startTrip(port, true);
    return true;
  }
  private startTrip(p: Port, sky: boolean) {
    this.departure = p;
    const t = this.traveler;
    t.vx = t.vz = t.speed = t.stridePhase = 0;
    this.journey.target = null;
    if (sky) {
      const walk = (this.walk = new Skywalk(this.world, p.id));
      this.fleet.bridge(walk);
      Object.assign(t, walk.at(0), { mode: 'sky', yaw: walk.yaw });
      this.audio.wonder();
    } else {
      this.cruise = new Cruise(p.a);
      Object.assign(t, this.cruise.step(0, 0, 0), { mode: 'boat' });
    }
    this.recenterCamera();
    this.camPitch = sky ? 0.04 : 0.11;
    this.camDist = sky ? 6 : 7;
    this.camCurTarget.set(t.x, t.y + 1.45, t.z);
    this.camCurPos.set(t.x - 5 * Math.sin(t.yaw), t.y + 3, t.z - 5 * Math.cos(t.yaw));
    this.camCurLook.copy(this.camCurTarget);
    this.journey.title = sky ? this.walk!.end.name : 'The Silver Current';
    this.journey.detail = sky ? 'Follow the floating bridge' : 'W/S sail · A/D steer · Space brake';
    this.journey.timer = 3.4;
    this.emitHud();
  }
  private stepTrip(dt: number, input: InputState) {
    const t = this.traveler;
    if (this.cruise) {
      const old = t.yaw;
      Object.assign(t, this.cruise.step(dt, input.forward, input.right, input.brake));
      this.camYaw += Math.atan2(Math.sin(t.yaw - old), Math.cos(t.yaw - old));
      t.stridePhase += dt * t.speed * 0.44;
      const port = dockAt(this.cruise.angle);
      if (port) this.departure = port;
    } else if (this.walk) {
      const length = Math.max(1, Math.hypot(input.right, input.forward)),
        s = (dt * (input.run ? 18 : 9)) / length;
      const dx = s * (Math.cos(this.camYaw) * input.right - Math.sin(this.camYaw) * input.forward);
      const dz = -s * (Math.sin(this.camYaw) * input.right + Math.cos(this.camYaw) * input.forward);
      const next = this.walk.move(t, dx, dz);
      t.speed = Math.min(5, distance(t, next) / dt);
      if (t.speed > 0.1) t.yaw = Math.atan2(dx, dz);
      t.stridePhase += t.speed * dt * 2.35;
      Object.assign(t, next);
    }
  }
  routeHint() {
    if (this.walk) {
      const remaining = Math.round(this.walk.length - this.walk.progress(this.traveler) - this.walk.end.r);
      return this.walk.end.name + (remaining > 0 ? ' · ' + remaining + ' m' : ' · Arrived');
    }
    if (this.cruise) {
      const a = this.cruise.angle,
        sign = this.cruise.speed < 0 ? -1 : 1;
      const gap = (p: Port) => ((p.a - a) * sign + Math.PI * 2) % (Math.PI * 2);
      const stop = dockAt(a);
      return stop ? stop.name : 'Next · ' + ports.reduce((l, r) => (gap(l) < gap(r) ? l : r)).name;
    }
    const p = nearPort(this.traveler);
    return distance(this.traveler, p.lift) < 42 ? p.name : null;
  }
  travel(id: number) {
    const destination = this.journey.destination(id);
    if (!destination) return false;
    const { x, z, yaw } = destination;
    if (!this.bikeClear(x, z, yaw)) return false;
    this.endTrip();
    this.placeTraveler(destination, this.traveler.mode === 'bike', id);
    return true;
  }
  private placeTraveler({ x, z, yaw }: { x: number; z: number; yaw: number }, riding: boolean, id: number | null) {
    const y = this.world.surfaceHeightAt(x, z);
    this.leaveScenicView();
    this.stoppingToPark = this.parkBlocked = false;
    this.traveler = {
      ...this.createEmptyTraveler(),
      x,
      y,
      z,
      yaw,
      lastSafeX: x,
      lastSafeY: y,
      lastSafeZ: z,
      lastSafeYaw: yaw,
      mode: riding ? 'bike' : 'foot',
    };
    const bx = riding ? x : x + 1.85 * Math.cos(yaw),
      bz = riding ? z : z - 1.85 * Math.sin(yaw);
    const parking =
      id === 0 && !riding ? this.world.initialBike : { x: bx, z: bz, y: this.world.surfaceHeightAt(bx, bz), yaw };
    this.bike = { ...this.createEmptyBike(), ...parking, mounted: riding };
    this.recenterCamera();
    if (id) this.camPitch = [0, -0.15, 0.025, -0.175, -0.095, -0.12, -0.09, -0.24, -0.24][id];
    this.camCurTarget.set(x, y + 1.45, z);
    this.camCurLook.copy(this.camCurTarget);
    this.camCurPos.set(x - 5 * Math.sin(yaw), y + 1.2, z - 5 * Math.cos(yaw));
    this.camera.position.copy(this.camCurPos);
    this.currentWonder = null;
    this.currentLandmarkId = null;
    this.landmarkBannerTimer = 0;
    this.journey.last = -1;
    this.journey.timer = 0;
    this.journey.target = id !== null && id < 7 ? id : null;
    this.journey.update(this.traveler, 0);
    this.setPaused(false);
    void this.saveNow();
    return true;
  }
  private worldVisuals: WorldVisuals | null = null;
  private travelerRig!: TravelerRig;
  private bikeRig!: BicycleRig;
  private livingWorld: LivingWorld | null = null;

  private traveler: TravelerState;
  private bike: BikeState;
  private env: EnvironmentState;
  private settings: GameSettings;

  private entered = false;
  private paused = false;
  private uiHidden = false;
  private isPreview = false;
  private backupSave: SaveGame | null = null;
  private storageWarning: string | null = null;
  private presets: CameraPreset[] = [];
  private activePreset: CameraPreset['id'] | null = null;

  // Camera state
  private static readonly CAM_PITCH_MIN = -1.48; // ~-85° looking straight up at zenith sky
  private static readonly CAM_PITCH_MAX = 1.42;  // ~+81° looking nearly straight down
  private camYaw = 0.08;
  private camPitch = 0.06;
  private camDist = 5.4;
  private camCurPos = new THREE.Vector3();
  private camCurTarget = new THREE.Vector3();
  private camCurLook = new THREE.Vector3();
  private manualOrbitTimer = 0;

  // Input state
  private keys = new Set<string>();
  private touchMove = { x: 0, y: 0 };
  private touchRun = false;
  private touchBrake = false;
  private presetReturn: EnvironmentState | null = null;
  private pointerOrbit = { active: false, lastX: 0, lastY: 0, pointerId: -1 };
  private pendingOrbitX = 0;
  private pendingOrbitY = 0;
  private pendingZoom = 0;

  // Loop & timing
  private frameId = 0;
  private disposed = false;
  private lastTime = 0;
  private cameraFree!: ReturnType<typeof createClearanceIndex>;
  private outlines?: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;

  private toggleOutlines() {
    if (this.outlines) {
      this.scene.remove(this.outlines);
      this.outlines.geometry.dispose();
      this.outlines.material.dispose();
      this.outlines = undefined;
      return;
    }
    const vertices: number[] = [];
    for (const c of this.world.colliders) {
      const cos = Math.cos(c.yaw ?? 0), sin = Math.sin(c.yaw ?? 0);
      const count = c.kind === 'circle' ? 20 : 4;
      const point = (i: number) => {
        const angle = i * Math.PI * 2 / count;
        const u = count === 4 ? (i % 4 < 2 ? -1 : 1) * (c.halfW ?? 2) : Math.cos(angle) * (c.radius ?? 0.5);
        const v = count === 4 ? (i % 4 === 0 || i % 4 === 3 ? -1 : 1) * (c.halfD ?? 2) : Math.sin(angle) * (c.radius ?? 0.5);
        const x = c.x + cos * u + sin * v, z = c.z - sin * u + cos * v;
        vertices.push(x, this.world.surfaceHeightAt(x, z) + 0.15, z);
      };
      for (let i = 0; i < count; i++) { point(i); point(i + 1); }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    this.outlines = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({
      color: 0x39ffff, depthTest: false, depthWrite: false, transparent: true, opacity: 0.8,
    }));
    this.outlines.renderOrder = 999;
    this.scene.add(this.outlines);
  }

  private obstacleFree!: ReturnType<typeof createClearanceIndex>;
  private stoppingToPark = false;
  private parkBlocked = false;
  private accumulator = 0;
  private saveTimer = 0;
  private hudTimer = 0;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private currentFps = 60;
  private currentLandmarkId: string | null = null;
  private landmarkBannerTimer = 0;
  private currentWonder: { name: string; subtitle: string } | null = null;
  private lastPromptKey = '';
  private lastBannerVisible = false;
  private onHudUpdate: (snap: HudSnapshot) => void;
  private onContextLost?: () => void;

  // Reusable math vectors (zero GC in loop)
  private readonly _v1 = new THREE.Vector3();
  private readonly _v2 = new THREE.Vector3();
  private readonly _v3 = new THREE.Vector3();

  constructor(
    container: HTMLElement,
    onHudUpdate: (snap: HudSnapshot) => void,
    options?: {
      sharePreview?: { seed: number; season: Season; hour: number } | null;
      onContextLost?: () => void;
    },
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.onContextLost = options?.onContextLost;

    this.isSoftwareGl = detectSoftwareGl();
    this.settings = loadSettings();
    this.env = createDefaultEnvironment();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    // Painterly lighting & soft shadows are computed in GLSL + contact decals; disable unused shadowMap pass.
    this.renderer.shadowMap.enabled = false;
    this.renderer.info.autoReset = false;
    this.applyQualityPixelRatio(this.settings.quality);

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(52, this.getAspect(), 0.2, 1400);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.uniforms = createSharedPaintUniforms();
    this.textures = createPaintTextures(DEFAULT_SEED, maxAniso);
    this.lighting = computeLightingState(this.env.season, this.env.hour, this.env.weather, false);

    // Reusable hero rigs
    this.fleet=new Fleet(this.scene,this.uniforms,this.textures.brushGrain);
    this.travelerRig = createTravelerRig(this.textures, this.uniforms);
    this.scene.add(this.travelerRig.group);
    this.bikeRig = createBicycleRig(this.textures, this.uniforms);
    this.scene.add(this.bikeRig.group);

    this.traveler = this.createEmptyTraveler();
    this.bike = this.createEmptyBike();

    // Load initial world synchronously so frame 1 is immediately rich and visible!
    const initialSeed = options?.sharePreview?.seed ?? DEFAULT_SEED;
    if (options?.sharePreview) {
      this.isPreview = true;
      this.env.season = options.sharePreview.season;
      this.env.weather = defaultWeatherForSeason(this.env.season);
      this.env.hour = options.sharePreview.hour;
    }
    this.loadWorld(initialSeed, true);

    // Async check saved state without blocking first rendered painting frame.
    void loadSaveGame().then(({ save, storageAvailable }) => {
      if (this.disposed) return;
      if (!storageAvailable) {
        this.storageWarning = 'Local storage is unavailable — playing in memory only.';
      }
      if (save) {
        if (this.isPreview) {
          this.backupSave = save;
        } else if (!this.entered) {
          this.applySaveGame(save);
        }
      }
      this.emitHud();
    });

    this.bindEvents();
    this.handleResize();
    this.snapCameraOpening();
    this.updateUniformsFromLighting();
    this.emitHud();

    this.lastTime = performance.now();
    this.scheduleNext();
  }

  private createEmptyTraveler(): TravelerState {
    return {
      x: 0,
      y: 12,
      z: 150,
      yaw: Math.PI - 0.14,
      vx: 0,
      vz: 0,
      speed: 0,
      mode: 'foot',
      seatId: null,
      running: false,
      grounded: true,
      stridePhase: 0,
      lastSafeX: 0,
      lastSafeY: 12,
      lastSafeZ: 150,
      lastSafeYaw: Math.PI - 0.14,
    };
  }

  private createEmptyBike(): BikeState {
    return {
      x: 2.35,
      y: 12,
      z: 147.8,
      yaw: -0.2,
      speed: 0,
      steerAngle: 0,
      leanAngle: 0,
      wheelAngle: 0,
      pedalAngle: 0,
      pitch: 0,
      mounted: false,
      pedaling: false,
      braking: false,
      bellTimer: 0,
    };
  }

  private loadWorld(seed: number, resetActors: boolean) {
    this.endTrip();
    const cleanSeed = normalizeSeed(seed);
    this.world = generateWorld(cleanSeed);
    this.journey = new Journey(this.world,this.isPreview);
    if (this.outlines) this.toggleOutlines();
    this.cameraFree = createClearanceIndex(this.world.colliders.filter(c =>
      !/^(bench|fallen_log|fence:)|_rail$/.test(c.label ?? '')));
    this.obstacleFree = createClearanceIndex(this.world.colliders);
    this.stoppingToPark = this.parkBlocked = false;
    this.presets = buildCameraPresets(this.world);
    this.currentWonder = null;

    if (this.worldVisuals) {
      this.scene.remove(this.worldVisuals.skyMesh);
      this.scene.remove(this.worldVisuals.group);
      this.worldVisuals.dispose();
    }
    if (this.livingWorld) {
      this.scene.remove(this.livingWorld.group);
      this.livingWorld.dispose();
    }

    this.worldVisuals = buildWorldVisuals(
      this.world,
      this.textures,
      this.uniforms,
      this.settings.quality,
      this.env.season,
    );
    this.scene.add(this.worldVisuals.skyMesh);
    this.scene.add(this.worldVisuals.group);

    this.livingWorld = createLivingWorld(
      this.world,
      this.textures,
      this.uniforms,
      this.worldVisuals.animated.smokeOrigins,
    );
    this.scene.add(this.livingWorld.group);

    if (resetActors) {
      this.traveler = {
        ...this.createEmptyTraveler(),
        x: this.world.spawn.x,
        y: this.world.spawn.y,
        z: this.world.spawn.z,
        yaw: this.world.spawn.yaw,
        lastSafeX: this.world.spawn.x,
        lastSafeY: this.world.spawn.y,
        lastSafeZ: this.world.spawn.z,
        lastSafeYaw: this.world.spawn.yaw,
      };
      this.bike = {
        ...this.createEmptyBike(),
        x: this.world.initialBike.x,
        y: this.world.initialBike.y,
        z: this.world.initialBike.z,
        yaw: this.world.initialBike.yaw,
      };
      this.leaveScenicView();
      this.snapCameraOpening();
    }

    // Validate silently in dev console for transparency
    const report = validateWorld(this.world);
    if (!report.valid) {
      console.warn('[Painted Valley] Layout validation issues:', report.issues);
    }
  }

  private applySaveGame(save: SaveGame) {
    this.endTrip();
    this.leaveScenicView();
    this.settings = { ...DEFAULT_SETTINGS, ...save.settings };
    this.applyQualityPixelRatio(this.settings.quality);
    this.env.season = save.environment.season;
    this.env.day = save.environment.day;
    this.env.hour = save.environment.hour;
    this.env.weather = save.environment.weather;
    this.env.clockFrozen = save.environment.clockFrozen;
    this.env.auroraPreview = save.environment.auroraPreview;

    if (save.seed !== this.world.seed) {
      this.loadWorld(save.seed, false);
    } else {
      this.worldVisuals?.updateSeasonColors(this.env.season);
    }

    const savedSafeOk = this.isPositionClear(save.traveler.lastSafeX, save.traveler.lastSafeZ);
    const safeX = savedSafeOk ? save.traveler.lastSafeX : this.world.spawn.x;
    const safeZ = savedSafeOk ? save.traveler.lastSafeZ : this.world.spawn.z;
    const safeY = savedSafeOk ? this.world.surfaceHeightAt(safeX, safeZ) : this.world.spawn.y;
    const safeYaw = savedSafeOk ? save.traveler.lastSafeYaw : this.world.spawn.yaw;

    const travelerPosOk = this.isPositionClear(save.traveler.x, save.traveler.z);
    const tx = travelerPosOk ? save.traveler.x : safeX;
    const tz = travelerPosOk ? save.traveler.z : safeZ;
    const ty = this.world.surfaceHeightAt(tx, tz);

    this.traveler = {
      ...this.createEmptyTraveler(),
      x: tx,
      y: ty,
      z: tz,
      yaw: travelerPosOk ? save.traveler.yaw : safeYaw,
      lastSafeX: safeX,
      lastSafeY: safeY,
      lastSafeZ: safeZ,
      lastSafeYaw: safeYaw,
      mode: save.traveler.mode,
      seatId: save.traveler.seatId,
    };

    // Safely validate seat existence on restore
    if (this.traveler.mode === 'sitting') {
      const seat = this.world.seats.find((s) => s.id === this.traveler.seatId);
      if (!seat) {
        this.traveler.mode = 'foot';
        this.traveler.seatId = null;
        this.returnToSafePath();
      } else {
        this.traveler.x = seat.x;
        this.traveler.y = seat.y;
        this.traveler.z = seat.z;
        this.traveler.yaw = seat.facingYaw;
      }
    }

    const bikePosOk = this.bikeClear(save.bike.x, save.bike.z, save.bike.yaw);
    const bx = bikePosOk ? save.bike.x : this.world.initialBike.x;
    const bz = bikePosOk ? save.bike.z : this.world.initialBike.z;
    const by = this.world.surfaceHeightAt(bx, bz);

    this.bike = {
      ...this.createEmptyBike(),
      x: bx,
      y: by,
      z: bz,
      yaw: bikePosOk ? save.bike.yaw : this.world.initialBike.yaw,
      mounted: this.traveler.mode === 'bike',
    };
    if (this.traveler.mode === 'bike') {
      this.traveler.x = bx;
      this.traveler.y = by;
      this.traveler.z = bz;
      this.traveler.yaw = this.bike.yaw;
    }
    this.updateUniformsFromLighting();
    this.snapCameraOpening();
  }

  private getAspect(): number {
    return Math.max(1, this.container.clientWidth) / Math.max(1, this.container.clientHeight);
  }

  private applyQualityPixelRatio(q: QualityPreset) {
    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
    } else {
      const cap = q === 'low' ? 1.0 : q === 'high' ? Math.min(window.devicePixelRatio, 2) : Math.min(window.devicePixelRatio, 1.5);
      this.renderer.setPixelRatio(cap * this.qualityScale);
    }
    this.worldVisuals?.updateQuality(q);
    this.renderer.setSize(
      Math.max(1, this.container.clientWidth),
      Math.max(1, this.container.clientHeight),
      false,
    );
  }

  private snapCameraOpening() {
    // Frame the opening painting: leaning Lantern Oak left, indigo traveler center,
    // bike leaning against fence right, road descending over Stonebow to Mill Green windmill!
    this.camYaw = 0.08;
    this.camPitch = 0.05;
    this.camDist = 5.4;
    this.camCurPos.set(this.traveler.x - 1.1, this.traveler.y + 2.45, this.traveler.z + 5.6);
    this.camCurTarget.set(this.traveler.x + 1.8, this.traveler.y + 1.55, this.traveler.z - 12);
    this.camCurLook.copy(this.camCurTarget);
    this.camera.position.copy(this.camCurPos);
    this.camera.lookAt(this.camCurLook);
  }

  private bindEvents() {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.clearInputs);
    document.addEventListener('visibilitychange', this.handleVisibility);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('pointercancel', this.handlePointerUp);
    dom.addEventListener('lostpointercapture', this.handlePointerUp);
    dom.addEventListener('contextmenu', this.handlePreventDefault);
    dom.addEventListener('dragstart', this.handlePreventDefault);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    dom.addEventListener('wheel', this.handleWheel, { passive: false });
  }

  private handlePreventDefault = (e: Event) => {
    e.preventDefault();
  };

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.onContextLost?.();
  };

  private handleContextRestored = () => {
    this.lastTime = performance.now();
    this.scheduleNext();
  };

  private handleResize = () => {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  };

  private handleVisibility = () => {
    if (document.hidden) {
      this.clearInputs();
      void this.saveNow();
    }
  };

  private clearInputs = () => {
    this.keys.clear();
    this.touchBrake = false;
    this.touchMove.x = 0;
    this.touchMove.y = 0;
    this.pointerOrbit.active = false;
    this.pointerOrbit.pointerId = -1;
    this.pendingOrbitX = 0;
    this.pendingOrbitY = 0;
    this.pendingZoom = 0;
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) {
      return;
    }
    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      e.preventDefault();
    }
    this.audio.unlock(this.settings);

    if (!this.entered) {
      if (!e.repeat && (code === 'Enter' || code === 'Space')) {
        this.enterValley();
      }
      return;
    }

    if (code === 'KeyM' && !e.repeat) { this.toggleMap(); return; }
    if (code === 'Escape' && !e.repeat) {
      this.setPaused(!this.paused);
      return;
    }
    if (code === 'KeyV' && !e.repeat) {
      this.toggleOutlines();
      return;
    }
    if (code === 'KeyH' && !e.repeat) {
      this.toggleUiHidden();
      return;
    }
    if (this.paused) return;
    if (this.activePreset && ['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowLeft','ArrowRight','ArrowDown'].includes(code)) this.recenterCamera();
    if (this.activePreset && ['KeyB','KeyE','KeyF'].includes(code)) return;

    if (!e.repeat && !this.keys.has(code)) {
      if (code === 'KeyE') this.triggerSitOrStand();
      if (code === 'KeyB') this.triggerMountOrDismount();
      if (code === 'KeyF') this.triggerBell();
      if (code === 'KeyC') this.recenterCamera();
      if (code === 'KeyR') this.returnToSafePath();
      if (code === 'ShiftLeft' || code === 'ShiftRight') {
        if (this.settings.runToggle) {
          this.touchRun = !this.touchRun;
        }
      }
    }
    this.keys.add(code);
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private handlePointerDown = (e: PointerEvent) => {
    if (!this.entered || this.paused) return;
    if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 1 && e.button !== 2) return;
    this.audio.unlock(this.settings);
    this.pointerOrbit.active = true;
    this.pointerOrbit.lastX = e.clientX;
    this.pointerOrbit.lastY = e.clientY;
    this.pointerOrbit.pointerId = e.pointerId;
    try {
      this.renderer.domElement.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unavailable in synthetic tests
    }
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (!this.pointerOrbit.active || e.pointerId !== this.pointerOrbit.pointerId) return;
    const dx = e.clientX - this.pointerOrbit.lastX;
    const dy = e.clientY - this.pointerOrbit.lastY;
    this.pointerOrbit.lastX = e.clientX;
    this.pointerOrbit.lastY = e.clientY;
    if (dx === 0 && dy === 0) return;
    this.pendingOrbitX += dx;
    this.pendingOrbitY += dy;
    this.releasePresetToOrbit();
    this.manualOrbitTimer = 3.5;
  };

  private handlePointerUp = (e: PointerEvent) => {
    if (e.pointerId === this.pointerOrbit.pointerId) {
      this.pointerOrbit.active = false;
      this.pointerOrbit.pointerId = -1;
      try {
        if (this.renderer.domElement.hasPointerCapture(e.pointerId)) {
          this.renderer.domElement.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore release errors
      }
    }
  };

  private handleWheel = (e: WheelEvent) => {
    if (!this.entered || this.paused) return;
    e.preventDefault();
    this.pendingZoom += clamp(e.deltaY * 0.0045, -1.8, 1.8);
    this.releasePresetToOrbit();
  };

  private leaveScenicView() {
    this.activePreset = null;
    const saved = this.presetReturn;
    if (!saved) return;
    this.presetReturn = null;
    // Keep animation time continuous while restoring the player's calendar.
    this.env = { ...saved, elapsed: this.env.elapsed };
    this.worldVisuals?.updateSeasonColors(this.env.season);
    this.updateUniformsFromLighting();
  }

  private releasePresetToOrbit() {
    if (!this.activePreset) return;
    const preset = this.presets.find((p) => p.id === this.activePreset);
    if (preset) {
      const dx = preset.position.x - preset.target.x;
      const dy = preset.position.y - preset.target.y;
      const dz = preset.position.z - preset.target.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > 0.5) {
        this.camYaw = Math.atan2(dx, dz);
        this.camPitch = clamp(
          Math.asin(clamp(dy / dist, -0.995, 0.995)),
          PaintedValleyEngine.CAM_PITCH_MIN,
          PaintedValleyEngine.CAM_PITCH_MAX,
        );
        this.camDist = clamp(dist, 2.8, 12.5);
      }
    }
    this.leaveScenicView();
  }

  // --- Public API for UI & Controls ---

  enterValley() {
    this.audio.unlock(this.settings);
    this.entered = true;
    this.paused = false;
    this.leaveScenicView();
    // Sync camera angles to opening frame so first mouse drag/WASD never snaps
    this.camCurTarget.set(this.traveler.x, this.traveler.y + 1.45, this.traveler.z);
    this.camCurLook.copy(this.camCurTarget);
    this.emitHud();
  }

  setPaused(next: boolean) {
    this.paused = next;
    if(!next)this.journey.open=false;
    if (next) this.clearInputs();
    this.emitHud();
  }

  toggleUiHidden() {
    this.clearInputs();
    this.uiHidden = !this.uiHidden;
    this.emitHud();
  }

  setTouchMove(x: number, y: number) {
    this.touchMove.x = clamp(x, -1, 1);
    this.touchMove.y = clamp(y, -1, 1);
    if (Math.hypot(x, y) > 0.1) this.audio.unlock(this.settings);
  }

  setTouchBrake(held: boolean) {
    this.touchBrake = held;
  }

  toggleTouchRun() {
    this.touchRun = !this.touchRun;
  }

  recenterCamera() {
    this.leaveScenicView();
    this.manualOrbitTimer = 0;
    // Align behind traveler facing direction
    this.camYaw = this.traveler.yaw + Math.PI;
    this.camPitch = this.traveler.mode === 'bike' ? 0.06 : 0.04;
    this.camDist = this.traveler.mode === 'bike' ? 6.0 : 4.8;
  }

  getPresets(): CameraPreset[] {
    return this.presets;
  }

  applyCameraPreset(id: CameraPreset['id'] | null) {
    this.clearInputs();
    if (!id) {
      this.recenterCamera();
      return;
    }
    const preset = this.presets.find((p) => p.id === id);
    if (!preset) return;
    this.presetReturn ??= { ...this.env };
    this.activePreset = id;
    if (preset.season && preset.season !== this.env.season) {
      this.setSeason(preset.season);
    }
    if (typeof preset.hour === 'number') {
      this.env.hour = preset.hour;
    }
    this.env.auroraPreview = preset.aurora ?? false;
    this.camCurPos.set(preset.position.x, preset.position.y, preset.position.z);
    this.camCurTarget.set(preset.target.x, preset.target.y, preset.target.z);
    this.camCurLook.copy(this.camCurTarget);
    this.camera.position.copy(this.camCurPos);
    this.camera.lookAt(this.camCurLook);
    this.updateUniformsFromLighting();
    this.emitHud();
  }

  setSeason(season: Season) {
    this.env.season = season;
    this.env.weather = defaultWeatherForSeason(season);
    this.worldVisuals?.updateSeasonColors(season);
    this.updateUniformsFromLighting();
    this.emitHud();
    void this.saveNow();
  }

  setHour(hour: number) {
    this.env.hour = ((hour % 24) + 24) % 24;
    this.updateUniformsFromLighting();
    this.emitHud();
  }

  setWeather(weather: Weather) {
    this.env.weather = weather;
    this.updateUniformsFromLighting();
    this.emitHud();
  }

  setClockFrozen(frozen: boolean) {
    this.env.clockFrozen = frozen;
    this.emitHud();
  }

  setAuroraPreview(enabled: boolean) {
    this.env.auroraPreview = enabled;
    this.updateUniformsFromLighting();
    this.emitHud();
  }

  getSettings(): GameSettings {
    return { ...this.settings };
  }

  updateSettings(partial: Partial<GameSettings>) {
    this.settings = { ...this.settings, ...partial };
    this.audio.applySettings(this.settings);
    if (partial.quality) {
      this.slowSeconds=this.fastSeconds=0;this.qualityScale=1;
      this.applyQualityPixelRatio(partial.quality);
    }
    this.emitHud();
    void this.saveNow();
  }

  getWorldSeed(): number {
    return this.world.seed;
  }

  startNewSeed(seedInput: number | string) {
    this.leaveScenicView();
    this.isPreview = false;
    this.currentLandmarkId = null;
    this.landmarkBannerTimer = 0;
    this.loadWorld(normalizeSeed(seedInput), true);
    this.emitHud();
    void this.saveNow();
  }

  keepPreviewValley() {
    this.leaveScenicView();
    this.isPreview = false;
    this.journey.keep();
    this.backupSave = null;
    this.emitHud();
    void this.saveNow();
  }

  returnToSavedValley() {
    this.leaveScenicView();
    this.isPreview = false;
    if (this.backupSave) {
      this.applySaveGame(this.backupSave);
      this.journey=new Journey(this.world);
      this.backupSave = null;
    } else {
      this.loadWorld(DEFAULT_SEED, true);
    }
    this.emitHud();
  }

  hasBackupSave(): boolean {
    return this.backupSave !== null;
  }

  returnToSafePath() {
    if(this.departure){this.travelPort(this.departure.id);return;}
    this.traveler.mode = 'foot';
    this.traveler.seatId = null;
    const safeOk = this.isPositionClear(this.traveler.lastSafeX, this.traveler.lastSafeZ);
    this.traveler.x = safeOk ? this.traveler.lastSafeX : this.world.spawn.x;
    this.traveler.z = safeOk ? this.traveler.lastSafeZ : this.world.spawn.z;
    this.traveler.y = this.world.surfaceHeightAt(this.traveler.x, this.traveler.z);
    this.traveler.yaw = safeOk ? this.traveler.lastSafeYaw : this.world.spawn.yaw;
    this.traveler.lastSafeX = this.traveler.x;
    this.traveler.lastSafeY = this.traveler.y;
    this.traveler.lastSafeZ = this.traveler.z;
    this.traveler.lastSafeYaw = this.traveler.yaw;
    this.traveler.vx = 0;
    this.traveler.vz = 0;
    this.traveler.speed = 0;
    this.stoppingToPark = this.parkBlocked = false;
    this.bike.mounted = false;
    this.bike.speed = 0;
    this.leaveScenicView();
    this.emitHud();
  }

  bringBikeToPath() {
    if(this.offGround())return;
    const rightX = Math.cos(this.traveler.yaw);
    const rightZ = -Math.sin(this.traveler.yaw);
    const fwdX = Math.sin(this.traveler.yaw);
    const fwdZ = Math.cos(this.traveler.yaw);
    const candidates: Array<[number, number]> = [
      [this.traveler.x + rightX * 1.9, this.traveler.z + rightZ * 1.9],
      [this.traveler.x - rightX * 1.9, this.traveler.z - rightZ * 1.9],
      [this.traveler.x + fwdX * 1.9, this.traveler.z + fwdZ * 1.9],
      [this.traveler.x - fwdX * 1.9, this.traveler.z - fwdZ * 1.9],
    ];
    const picked =
      candidates.find(([cx, cz]) => this.bikeClear(cx, cz, this.traveler.yaw));
    if (!picked) return;
    const [tx, tz] = picked;
    this.bike.x = tx;
    this.bike.z = tz;
    this.bike.y = this.world.surfaceHeightAt(tx, tz);
    this.bike.yaw = this.traveler.yaw;
    this.bike.speed = 0;
    this.stoppingToPark = this.parkBlocked = false;
    this.bike.mounted = false;
    if (this.traveler.mode === 'bike') {
      this.traveler.mode = 'foot';
    }
    this.emitHud();
  }

  triggerSitOrStand() {
    if(this.activePreset||this.paused)return;
    const action=this.harborAction();
    if(action==='Land')return this.travelPort(dockAt(this.cruise!.angle)!.id);
    if(action==='Descend')return this.travelPort(this.departure!.id);
    if(action)return this.startTrip(nearPort(this.traveler),action==='Ascend');
    if(this.offGround())return;
    this.audio.unlock(this.settings);
    if (this.traveler.mode === 'sitting') {
      const seat = this.world.seats.find((s) => s.id === this.traveler.seatId);
      this.traveler.mode = 'foot';
      this.traveler.seatId = null;
      if (seat) {
        this.traveler.x = seat.exitX;
        this.traveler.z = seat.exitZ;
        this.traveler.y = this.world.surfaceHeightAt(seat.exitX, seat.exitZ);
      }
      this.leaveScenicView();
      this.emitHud();
      void this.saveNow();
      return;
    }

    if (this.traveler.mode === 'bike') return;
    const seat = this.findNearestSeat(2.9);
    if (!seat) return;

    this.traveler.mode = 'sitting';
    this.traveler.seatId = seat.id;
    this.traveler.x = seat.x;
    this.traveler.y = seat.y + 0.02;
    this.traveler.z = seat.z;
    this.traveler.yaw = seat.facingYaw;
    this.traveler.speed = 0;
    this.traveler.vx = 0;
    this.traveler.vz = 0;
    this.leaveScenicView();

    // Frame the scenic view cleanly from behind the bench!
    const fx = Math.sin(seat.facingYaw);
    const fz = Math.cos(seat.facingYaw);
    this.camYaw = Math.atan2(-fx, -fz);
    this.camPitch = 0.04;
    this.camDist = 4.6;
    this.emitHud();
    void this.saveNow();
  }

  triggerMountOrDismount() {
    if(this.offGround())return;
    this.audio.unlock(this.settings);
    if (this.traveler.mode === 'bike') {
      if (Math.abs(this.bike.speed) > 0.25) {
        this.stoppingToPark = true;
        return;
      }
      this.finishParking();
      return;
    }

    if (this.traveler.mode === 'sitting') return;
    if (Math.hypot(this.traveler.x - this.bike.x, this.traveler.z - this.bike.z) <= 3.1) {
      this.traveler.mode = 'bike';
      this.bike.mounted = true;
      this.traveler.x = this.bike.x;
      this.traveler.y = this.bike.y;
      this.traveler.z = this.bike.z;
      this.traveler.yaw = this.bike.yaw;
      this.camDist = 6.0;
      this.emitHud();
      void this.saveNow();
    }
  }

  private finishParking() {
    this.stoppingToPark = false;
    const b = this.bike;
    b.speed = b.leanAngle = 0;
    b.pedaling = false;
    for (const side of [-0.95, 0.95]) {
      const x = b.x + Math.cos(b.yaw) * side;
      const z = b.z - Math.sin(b.yaw) * side;
      if (!this.isPositionClear(x,z)) continue;
      const y = this.world.surfaceHeightAt(x,z);
      if (Math.abs(y - b.y) > 0.45) continue;
      b.mounted = false;
      this.parkBlocked = false;
      Object.assign(this.traveler, { mode: 'foot', x, y, z, yaw: b.yaw, speed: 0, vx: 0, vz: 0 });
      this.emitHud();
      void this.saveNow();
      return;
    }
    this.parkBlocked = true;
    this.emitHud();
  }

  triggerBell() {
    this.audio.unlock(this.settings);
    if (this.traveler.mode === 'bike') {
      this.bike.bellTimer = 0.7;
      this.audio.playBell();
      this.livingWorld?.notifyBell(this.bike.x, this.bike.z);
    }
  }

  private findNearestSeat(maxDist: number): Seat | null {
    let best: Seat | null = null;
    let bestD = maxDist;
    for (const s of this.world.seats) {
      const d = Math.hypot(this.traveler.x - s.x, this.traveler.z - s.z);
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
    return best;
  }

  private isPositionClear(x: number, z: number, actorRadius = 0.45): boolean {
    if (Math.abs(x) > this.world.halfSize - 18 || Math.abs(z) > this.world.halfSize - 18) return false;
    if (!this.world.isWalkableWater(x, z)) return false;
    return this.obstacleFree(x, z, actorRadius);
  }

  private bikeClear(x: number, z: number, yaw: number) {
    const dx = Math.sin(yaw) * BIKE_WHEELBASE * 0.5;
    const dz = Math.cos(yaw) * BIKE_WHEELBASE * 0.5;
    return this.isPositionClear(x, z, 0.48) &&
      this.isPositionClear(x + dx, z + dz, 0.35) && this.isPositionClear(x - dx, z - dz, 0.35);
  }

  private resolveMove(
    curX: number,
    curZ: number,
    nextX: number,
    nextZ: number,
    actorRadius = 0.45,
    bikeYaw?: number,
  ): { x: number; z: number } {
    const dx = nextX - curX;
    const dz = nextZ - curZ;
    const distance = Math.hypot(dx, dz);
    const clear = (x: number, z: number) => bikeYaw === undefined
      ? this.isPositionClear(x, z, actorRadius) : this.bikeClear(x, z, bikeYaw);
    // Sweep the full movement vector to prevent tunnelling through thin rails at high speed.
    const steps = Math.max(1, Math.ceil(distance / 0.3));
    let x = curX;
    let z = curZ;

    for (let i = 1; i <= steps; i++) {

      const candidateX = x + dx / steps;
      const candidateZ = z + dz / steps;
      if (clear(candidateX, candidateZ)) {
        x = candidateX;
        z = candidateZ;
        continue;
      }

      // Try axis-separated movement from the last safe point to slide along the obstacle.
      const slideX = clear(candidateX, z);
      const slideZ = clear(x, candidateZ);
      if (slideX && slideZ) {
        if (Math.abs(dx) >= Math.abs(dz)) x = candidateX;
        else z = candidateZ;
      } else if (slideX) {
        x = candidateX;
      } else if (slideZ) {
        z = candidateZ;
      }
      if (!slideX && !slideZ) break;
    }
    return { x, z };
  }

  private readInput(): InputState {
    let forward = -this.touchMove.y;
    let right = this.touchMove.x;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) forward += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) forward -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) right += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) right -= 1;
    forward = clamp(forward, -1, 1);
    right = clamp(right, -1, 1);

    const runKey = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const orbitDX = this.pendingOrbitX;
    const orbitDY = this.pendingOrbitY;
    const zoomDelta = this.pendingZoom;
    this.pendingOrbitX = 0;
    this.pendingOrbitY = 0;
    this.pendingZoom = 0;

    return {
      forward,
      right,
      run: this.settings.runToggle ? this.touchRun : runKey || this.touchRun,
      brake: this.touchBrake || this.keys.has('Space'),
      orbitDX,
      orbitDY,
      zoomDelta,
    };
  }

  private applyPendingCameraInput(orbitDX: number, orbitDY: number, zoomDelta: number, dt: number) {
    const sens = 0.0056 * this.settings.sensitivity;
    if (orbitDX !== 0 || orbitDY !== 0) {
      this.camYaw -= orbitDX * sens;
      const ySign = this.settings.invertY ? -1 : 1;
      this.camPitch = clamp(
        this.camPitch + orbitDY * sens * ySign,
        PaintedValleyEngine.CAM_PITCH_MIN,
        PaintedValleyEngine.CAM_PITCH_MAX,
      );
    }
    if (zoomDelta !== 0) {
      this.camDist = clamp(this.camDist + zoomDelta, 2.8, 12.5);
    }
    if (this.manualOrbitTimer > 0) this.manualOrbitTimer = Math.max(0, this.manualOrbitTimer - dt);
  }

  private precipitation = 0;
  private squall = 0;
  private stepSimulation(dt: number, input: InputState) {
    if (this.paused) return;
    // 1. Advance environment clock & season colors
    const { seasonChanged } = advanceClock(this.env, dt);
    if (seasonChanged) {
      this.env.weather = defaultWeatherForSeason(this.env.season);
      this.worldVisuals?.updateSeasonColors(this.env.season);
    }

    // A brief tide of luminous rain passes along the river every few minutes.
    const bankHere = channel(this.traveler.x, this.traveler.z);
    const pulse = Math.max(0, 1 - Math.abs(this.env.elapsed % 210 - 161) / 16);
    const proximity = bankHere && !this.walk ? clamp((55 + bankHere.depth) / 30, 0, 1) : 0;
    const gust = this.activePreset ? 0 : pulse * proximity;
    this.squall += (gust - this.squall) * (1 - Math.exp(-dt));
    const wet = this.env.weather === 'shower' || this.env.weather === 'snow';
    this.precipitation += ((wet ? 1 : this.squall) - this.precipitation) * (1 - Math.exp(-dt * 1.4));

    // 3. Movement by active travel mode
    if (this.activePreset && (Math.abs(input.forward)+Math.abs(input.right)>0.1)) this.recenterCamera();
    if (this.entered && !this.activePreset) {
      if(this.offGround())this.stepTrip(dt,input);
      else if (this.traveler.mode === 'sitting') {
        // Movement input cleanly stands up!
        if (Math.abs(input.forward) > 0.35 || Math.abs(input.right) > 0.35) {
          this.triggerSitOrStand();
        }
      } else if (this.traveler.mode === 'bike') {
        this.stepBicycle(dt, input);
      } else {
        this.stepFoot(dt, input);
      }
    }

    // Update ambient safe point when standing safely on road or dry flat ground
    if (!this.offGround() && this.traveler.mode !== 'sitting') {
      const roadF = this.world.roadInfoAt(this.traveler.x, this.traveler.z).factor;
      const water = this.world.riverInfoAt(this.traveler.x, this.traveler.z);
      if ((roadF > 0.35 || !water.inWater) && this.isPositionClear(this.traveler.x, this.traveler.z)) {
        this.traveler.lastSafeX = this.traveler.x;
        this.traveler.lastSafeY = this.traveler.y;
        this.traveler.lastSafeZ = this.traveler.z;
        this.traveler.lastSafeYaw = this.traveler.yaw;
      }
    }

    // 4. Landmark proximity detection for subtle arrival title
    let foundLandmark: Landmark | null = null;
    for (const lm of this.world.landmarkList) {
      if (Math.hypot(this.traveler.x - lm.x, this.traveler.z - lm.z) < lm.radius) {
        foundLandmark = lm;
        break;
      }
    }
    if (foundLandmark && foundLandmark.id !== this.currentLandmarkId) {
      this.currentLandmarkId = foundLandmark.id;
      this.landmarkBannerTimer = 4.2;
    } else if (!foundLandmark) {
      this.currentLandmarkId = null;
    }
    const site = this.world.dream.sites.find(
      (s) => Math.hypot(s.x - this.traveler.x, s.z - this.traveler.z) < (s.kind === 'gate' ? 6 : 9),
    );
    const falls = this.world.dream.spring;
    const waterfallDistance = Math.hypot(this.traveler.x - falls.x, this.traveler.z - falls.z);
    const name =
      site?.kind === 'gate'
        ? ['Moon Gate', 'Briar Gate', 'Mirror Gate'][site.variant]
        : site
          ? 'Star Willow'
          : waterfallDistance < 13
            ? 'Moonfall'
            : '';
    if (name && name !== this.currentWonder?.name) {
      this.currentWonder = {
        name,
        subtitle:
          site?.kind === 'gate'
            ? 'The stones answer your footsteps'
            : site
              ? 'A garden of hanging stars'
              : 'Water from a floating garden',
      };
      this.landmarkBannerTimer = 4.2;
      this.audio.wonder();
    } else if (!name && this.currentWonder) {
      this.currentWonder = null;
      this.landmarkBannerTimer = 0;
    }
    if (this.landmarkBannerTimer > 0) this.landmarkBannerTimer -= dt;
    if(this.offGround())this.journey.timer=Math.max(0,this.journey.timer-dt);
    else if(this.entered && !this.activePreset && this.journey.update(this.traveler,dt))this.audio.wonder();

    // 5. Update ambient & living valley animations
    this.livingWorld?.update(
      dt,
      this.env.elapsed,
      this.env.hour,
      this.env.season,
      this.squall > 0.25 ? (this.env.season === 'winter' ? 'snow' : 'shower') : this.env.weather,
      this.activePreset ? this.camera.position.x : this.traveler.x,
      this.activePreset ? this.camera.position.y : this.traveler.y,
      this.activePreset ? this.camera.position.z : this.traveler.z,
    );

    if (this.worldVisuals) {
      const anim = this.worldVisuals.animated;
      if (anim.windmillSails) {
        anim.windmillSails.rotation.z -= dt * (0.28 + this.env.windStrength * 0.22);
      }
      anim.pennants.forEach((p) => {
        p.rotation.y = Math.sin(this.env.elapsed * 3.2 + (p.userData.phase ?? 0)) * 0.24;
      });
      anim.washCloths.forEach((c) => {
        c.rotation.x = Math.sin(this.env.elapsed * 2.4 + (c.userData.phase ?? 0)) * 0.22 * this.env.windStrength;
      });
      if (anim.fountainJet) {
        anim.fountainJet.scale.y = 0.9 + Math.sin(this.env.elapsed * 6.5) * 0.1;
      }
    }

    // 6. Spatial Web Audio
    const bank=bankHere;
    const riverDist = this.walk?Infinity:Math.min(bank?-bank.depth-16:Infinity,this.world.riverInfoAt(this.traveler.x, this.traveler.z).distToEdge);
    this.audio.updateSpatial(
      dt,
      riverDist,
      this.env.windStrength,
      this.traveler.mode === 'bike',
      this.traveler.speed,
      this.traveler.mode === 'foot' && this.traveler.speed > 0.35,
      waterfallDistance, this.env.daylight, this.env.season === 'winter',
      !!this.cruise, this.uniforms.uRainAmount.value,
    );

    // 7. Periodic autosave
    this.saveTimer += dt;
    if (this.entered && !this.isPreview && this.saveTimer > 12) {
      this.saveTimer = 0;
      void this.saveNow();
    }
  }

  private stepFoot(dt: number, input: InputState) {
    const camForwardX = -Math.sin(this.camYaw);
    const camForwardZ = -Math.cos(this.camYaw);
    const camRightX = Math.cos(this.camYaw);
    const camRightZ = -Math.sin(this.camYaw);

    let mx = camForwardX * input.forward + camRightX * input.right;
    let mz = camForwardZ * input.forward + camRightZ * input.right;
    const mLen = Math.hypot(mx, mz);
    const maxSpeed = input.run ? 4.8 : 2.1;
    let targetVX = 0;
    let targetVZ = 0;

    if (mLen > 0.05) {
      mx /= mLen;
      mz /= mLen;
      const strength = Math.min(1, mLen);
      targetVX = mx * maxSpeed * strength;
      targetVZ = mz * maxSpeed * strength;

      // Turn character mesh smoothly toward movement direction without delaying velocity response!
      const targetYaw = Math.atan2(mx, mz);
      let diff = targetYaw - this.traveler.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.traveler.yaw += diff * (1 - Math.exp(-14 * dt));
    }

    const accel = mLen > 0.05 ? 16.0 : 18.0;
    const blend = 1 - Math.exp(-accel * dt);
    this.traveler.vx += (targetVX - this.traveler.vx) * blend;
    this.traveler.vz += (targetVZ - this.traveler.vz) * blend;
    this.traveler.speed = Math.hypot(this.traveler.vx, this.traveler.vz);
    if (this.traveler.speed < 0.02 && mLen <= 0.05) {
      this.traveler.vx = 0;
      this.traveler.vz = 0;
      this.traveler.speed = 0;
    }

    const resolved = this.resolveMove(
      this.traveler.x,
      this.traveler.z,
      this.traveler.x + this.traveler.vx * dt,
      this.traveler.z + this.traveler.vz * dt,
      0.48,
    );
    this.traveler.x = resolved.x;
    this.traveler.z = resolved.z;
    this.traveler.y = this.world.surfaceHeightAt(this.traveler.x, this.traveler.z);
    this.traveler.running = input.run && this.traveler.speed > 2.6;
    this.traveler.stridePhase += this.traveler.speed * dt * 2.55;
  }

  private stepBicycle(dt: number, input: InputState) {
    const b = this.bike;
    if (this.stoppingToPark) input = { ...input, brake: true, forward: 0, right: 0 };
    if (input.forward) this.parkBlocked = false;
    b.pedaling = input.forward > 0.05 && !input.brake;
    b.braking = input.forward < -0.05 || input.brake;

    // Terrain slope grade along bicycle heading
    const fx = Math.sin(b.yaw);
    const fz = Math.cos(b.yaw);
    const hFront = this.world.surfaceHeightAt(b.x + fx * BIKE_WHEELBASE * 0.5, b.z + fz * BIKE_WHEELBASE * 0.5);
    const hRear = this.world.surfaceHeightAt(b.x - fx * BIKE_WHEELBASE * 0.5, b.z - fz * BIKE_WHEELBASE * 0.5);
    const slope = (hFront - hRear) / BIKE_WHEELBASE;
    b.pitch = -Math.atan(slope);

    // Pedal thrust, downhill coasting, uphill gravity & crisp Space/S braking!
    const gravityAccel = -slope * 5.2;
    let accel = gravityAccel - b.speed * 0.28; // rolling resistance
    if (b.pedaling) {
      const pushBoost = b.speed < 2.8 ? 1.35 : 1.0;
      accel += 4.8 * pushBoost * input.forward;
    }
    if (input.brake) {
      // Dedicated Space brake brings bike cleanly to a stop without reversing
      if (Math.abs(b.speed) > 0.25) {
        accel -= Math.sign(b.speed) * 11.5;
      } else {
        b.speed = 0;
        accel = 0;
      }
    } else if (input.forward < -0.05) {
      accel -= (b.speed > 0.2 ? 10.0 : 2.6) * Math.abs(input.forward);
    }

    b.speed = this.stoppingToPark
      ? Math.sign(b.speed) * Math.max(0, Math.abs(b.speed) - 9 * dt)
      : clamp(b.speed + accel * dt, -2.0, 11.2);
    if (this.stoppingToPark && !b.speed) return this.finishParking();
    if (!b.pedaling && !b.braking && Math.abs(b.speed) < 0.08 && Math.abs(slope) < 0.03) {
      b.speed = 0;
    }

    // Speed-sensitive steering angle & kinematic bicycle yaw rate
    const maxSteer = 0.52 / (1 + Math.abs(b.speed) * 0.16);
    const targetSteer = -input.right * maxSteer;
    b.steerAngle += (targetSteer - b.steerAngle) * (1 - Math.exp(-8.5 * dt));

    const yawRate = (b.speed * Math.tan(b.steerAngle)) / BIKE_WHEELBASE;
    const turn = yawRate * dt;
    const slices = Math.max(1, Math.ceil(Math.abs(turn) / 0.08));
    for (let i = 0; i < slices; i++) {
      if (!this.bikeClear(b.x, b.z, b.yaw + turn / slices)) break;
      b.yaw += turn / slices;
    }

    const targetLean = clamp(-yawRate * b.speed * 0.065, -0.26, 0.26);
    b.leanAngle += (targetLean - b.leanAngle) * (1 - Math.exp(-7 * dt));

    // Gently follow bicycle heading if player isn't actively orbiting
    if (this.manualOrbitTimer <= 0 && Math.abs(b.speed) > 1.2) {
      const targetCamYaw = b.yaw + Math.PI;
      let dYaw = targetCamYaw - this.camYaw;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      this.camYaw += dYaw * (1 - Math.exp(-1.9 * dt));
    }

    const nfx = Math.sin(b.yaw);
    const nfz = Math.cos(b.yaw);
    const resolved = this.resolveMove(b.x, b.z, b.x + nfx * b.speed * dt, b.z + nfz * b.speed * dt, 0.48, b.yaw);
    const moved = Math.hypot(resolved.x - b.x, resolved.z - b.z);
    if (moved < Math.abs(b.speed * dt) * 0.35 && Math.abs(b.speed) > 0.5) {
      b.speed *= 0.25;
    }
    b.x = resolved.x;
    b.z = resolved.z;
    const hCenter = this.world.surfaceHeightAt(b.x, b.z);
    const hF2 = this.world.surfaceHeightAt(b.x + nfx * BIKE_WHEELBASE * 0.5, b.z + nfz * BIKE_WHEELBASE * 0.5);
    const hR2 = this.world.surfaceHeightAt(b.x - nfx * BIKE_WHEELBASE * 0.5, b.z - nfz * BIKE_WHEELBASE * 0.5);
    // Keep wheels cleanly above terrain mesh chords across convex slopes & bridge approaches
    b.y = Math.max(hCenter, (hF2 + hR2) * 0.5) + 0.025;

    b.wheelAngle += (Math.sign(b.speed) * moved) / BIKE_WHEEL_RADIUS;
    if (b.pedaling) b.pedalAngle += moved / (BIKE_WHEEL_RADIUS * 2.65);
    if (b.bellTimer > 0) b.bellTimer -= dt;

    // Lock traveler to bike saddle
    this.traveler.x = b.x;
    this.traveler.y = b.y;
    this.traveler.z = b.z;
    this.traveler.yaw = b.yaw;
    this.traveler.speed = Math.abs(b.speed);
  }

  private updateUniformsFromLighting() {
    computeLightingState(
      this.env.season,
      this.env.hour,
      this.env.weather,
      this.env.auroraPreview,
      this.lighting,
    );
    this.env.daylight = this.lighting.daylight;
    this.env.lanternLevel = this.lighting.lanternLevel;
    this.env.auroraIntensity = this.lighting.auroraIntensity;

    const u = this.uniforms;
    u.uTime.value = this.env.elapsed;
    contactSegment(u.uContact.value, this.traveler, this.bike);
    u.uWindDir.value.set(this.env.windDirX, this.env.windDirZ);
    u.uWindStrength.value = this.env.windStrength;
    u.uSunDir.value.copy(this.lighting.sunDir);
    u.uSunColor.value.copy(this.lighting.sunColor);
    u.uSunIntensity.value = this.lighting.sunIntensity;
    u.uAmbientColor.value.copy(this.lighting.ambientColor);
    u.uShadowTint.value.copy(this.lighting.shadowTint);
    u.uFogColor.value.copy(this.lighting.fogColor);
    u.uFogDensity.value = this.lighting.fogDensity;
    u.uSkyZenith.value.copy(this.lighting.skyZenith);
    u.uSkyHorizon.value.copy(this.lighting.skyHorizon);
    u.uDaylight.value = this.lighting.daylight;
    u.uRainAmount.value = this.precipitation;
    u.uLanternLevel.value = this.lighting.lanternLevel;
    u.uAuroraIntensity.value = this.lighting.auroraIntensity;
    if(!this.activePreset)districtLight(u,this.traveler.x,this.traveler.z);
    if (this.squall > 0.001) {
      const tide = this.squall;
      u.uSunIntensity.value *= 1 - tide * 0.53;
      u.uFogDensity.value *= 1 + tide * 1.25;
      u.uSkyZenith.value.multiplyScalar(1 - tide * 0.65);
      u.uFogColor.value.g += tide * 0.1;
      u.uSkyHorizon.value.b += tide * 0.19;
      u.uWindStrength.value += tide * 0.7;
      u.uAuroraIntensity.value = Math.max(u.uAuroraIntensity.value, tide * 0.95);
    }
    const sinY = Math.sin(this.traveler.yaw);
    const cosY = Math.cos(this.traveler.yaw);
    const lanternX = this.traveler.x - cosY * 0.26 + sinY * 0.34;
    const lanternZ = this.traveler.z + sinY * 0.26 + cosY * 0.34;
    const lanternY = this.traveler.y + 0.98;
    if (this.traveler.mode === 'bike') {
      const aim = this.bike.yaw + this.bike.steerAngle;
      const x = this.bike.x + 3.6 * Math.sin(aim), z = this.bike.z + 3.6 * Math.cos(aim);
      u.uLanternPos.value.set(x, this.world.surfaceHeightAt(x,z) + 1.4, z);
    } else u.uLanternPos.value.set(lanternX, lanternY, lanternZ);
  }

  private updateCamera(dt: number) {
    if (this.activePreset) {
      const preset = this.presets.find((p) => p.id === this.activePreset);
      if (preset) {
        this.camera.position.set(preset.position.x, preset.position.y, preset.position.z);
        this.camera.lookAt(preset.target.x, preset.target.y, preset.target.z);
        return;
      }
    }

    if (!this.entered) {
      // Gentle living opening camera framing Lantern Oak, traveler, bike, bridge & windmill!
      const sway = this.settings.reducedMotion ? 0 : Math.sin(this.env.elapsed * 0.22) * 0.32;
      this._v1.set(this.traveler.x - 1.05 + sway, this.traveler.y + 2.45, this.traveler.z + 5.7);
      this._v2.set(this.traveler.x + 2.1, this.traveler.y + 1.35, this.traveler.z - 12.0);
      this.camCurPos.lerp(this._v1, 1 - Math.exp(-3.0 * dt));
      this.camCurTarget.lerp(this._v2, 1 - Math.exp(-3.0 * dt));
      this.camera.position.copy(this.camCurPos);
      this.camera.lookAt(this.camCurTarget);
      return;
    }

    // Third-person full 360° orbit camera (horizontal & vertical up to the sky zenith!)
    const dist = this.traveler.mode === 'bike' ? Math.max(this.camDist, 5.4) : this.camDist;
    const heightOffset = this.traveler.mode === 'sitting' ? 1.25 : 1.55;
    const liftFade = clamp((this.camPitch + 0.22) / 0.34, 0, 1);
    const ox = Math.sin(this.camYaw) * Math.cos(this.camPitch) * dist;
    const oy = Math.sin(this.camPitch) * dist + 1.05 * liftFade;
    const oz = Math.cos(this.camYaw) * Math.cos(this.camPitch) * dist;

    this._v2.set(this.traveler.x, this.traveler.y + (this.traveler.mode === 'sitting' ? 1.1 : 1.45), this.traveler.z);
    const targetDamp = this.settings.reducedMotion ? 24 : 14;
    this.camCurTarget.lerp(this._v2, 1 - Math.exp(-targetDamp * dt));

    const idealX = this.camCurTarget.x + ox;
    const idealY = this.camCurTarget.y + (heightOffset - 1.45) + oy;
    const idealZ = this.camCurTarget.z + oz;

    // Keep camera above terrain; when tilting upward past ground level, raise the look
    // point by the exact clamped offset so the true pitch angle sweeps smoothly all the
    // way to the sky zenith without stalling or clipping through the traveler at -85°.
    const groundAtCam = this.offGround()?this.traveler.y-.32:this.world.surfaceHeightAt(idealX, idealZ);
    const zenithClearBlend = clamp((-this.camPitch - 0.85) / 0.5, 0, 1);
    const minCamY = Math.max(groundAtCam + 0.65, this.traveler.y + 1.95 * zenithClearBlend);
    const clampedLift = Math.max(0, minCamY - idealY);

    this._v1.set(idealX, idealY + clampedLift, idealZ);
    this._v3.set(this.camCurTarget.x, this.camCurTarget.y + clampedLift, this.camCurTarget.z);

    // Apply manual orbit & zoom immediately with zero elastic rubber-band delay!
    if (this.pointerOrbit.active || this.manualOrbitTimer > 0) {
      this.camCurPos.copy(this._v1);
      this.camCurLook.copy(this._v3);
    } else {
      const followDamp = this.settings.reducedMotion ? 24 : 12;
      const blend = 1 - Math.exp(-followDamp * dt);
      this.camCurPos.lerp(this._v1, blend);
      this.camCurLook.lerp(this._v3, blend);
    }
    this.camera.position.copy(this.camCurPos);
    // Keep the damped orbit intact so it recovers after passing a trunk or wall.
    const length = this.camCurLook.distanceTo(this.camCurPos);
    for (let d = 0.35; !this.offGround() && d < length; d += 0.16) {
      const q = this._v3.lerpVectors(this.camCurLook, this.camCurPos, d / length);
      if (!this.cameraFree(q.x, q.z, 0.23) || q.y < this.world.surfaceHeightAt(q.x, q.z) + 0.25) {
        this.camera.position.lerpVectors(this.camCurLook, this.camCurPos, Math.max(0.25, d - 0.2) / length);
        break;
      }
    }
    this.camera.lookAt(this.camCurLook);

    // Subtle speed FOV widening when cycling
    const targetFov = this.traveler.mode === 'bike' ? 52 + Math.min(7, this.traveler.speed * 0.65) : 52;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * (1 - Math.exp(-4 * dt));
      this.camera.updateProjectionMatrix();
    }
  }

  private scheduleNext() {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 6);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 6);
  }

  private tick() {
    if (this.disposed) return;
    const now = performance.now();
    const frameTime = Math.max(0.001, (now - this.lastTime) / 1000);
    const rawDt = Math.min(0.1, frameTime);
    this.lastTime = now;

    // Require sustained GPU pressure and a longer recovery window. Avoid
    // reallocating targets on tab switches, software GL or single slow frames.
    if(!this.isSoftwareGl && this.entered && !this.paused && frameTime < .3){
      this.budgetTime+=frameTime;
      this.slowSeconds=frameTime>1/27?this.slowSeconds+frameTime:Math.max(0,this.slowSeconds-frameTime*.4);
      this.fastSeconds=frameTime<1/52?this.fastSeconds+frameTime:Math.max(0,this.fastSeconds-frameTime*2);
      if(this.budgetTime>5 && (this.slowSeconds>2.4||this.fastSeconds>9)){
        const next=clamp(this.qualityScale+(this.slowSeconds>2.4?-.125:.125),.625,1);
        if(next!==this.qualityScale){
          this.qualityScale=next;
          this.applyQualityPixelRatio(this.settings.quality);
        }
        this.budgetTime=this.fastSeconds=this.slowSeconds=0;
      }
    }

    // Read & apply camera orbit/zoom EVERY frame immediately (never trapped behind fixed 60 Hz accumulator!)
    const input = this.readInput();
    this.applyPendingCameraInput(input.orbitDX, input.orbitDY, input.zoomDelta, rawDt);

    // Fixed 60 Hz simulation step
    const fixedDt = 1 / 60;
    this.accumulator = Math.min(this.accumulator + rawDt, fixedDt * 5);
    let steps = 0;
    while (this.accumulator >= fixedDt && steps < 4) {
      this.stepSimulation(fixedDt, input);
      this.accumulator -= fixedDt;
      steps++;
    }

    this.updateUniformsFromLighting();
    this.travelerRig.updatePose(
      this.traveler,
      this.bike.pedalAngle,
      this.env.elapsed,
      this.lighting.lanternLevel,
      this.bike.steerAngle,
      this.bike.leanAngle,
      this.bike.pitch,
    );
    this.bikeRig.updateVisual(this.bike, this.lighting.lanternLevel);
    this.fleet.update(this.traveler,this.env.elapsed);
    this.updateCamera(rawDt);

    if (this.worldVisuals) {
      this.worldVisuals.updateView(this.camera,this.env.hour,this.bike.bellTimer);
      this.worldVisuals.skyMesh.position.copy(this.camera.position);
    }

    this.renderer.info.reset();
    this.renderer.render(this.scene, this.camera);
    this.finish.draw(this.renderer, this.settings.quality);

    // Immediate HUD push when prompt/banner state flips; throttled refresh for clock/compass/fps
    this.fpsAccum += frameTime;
    this.fpsFrames += 1;
    this.hudTimer += rawDt;
    const bannerVisible = this.landmarkBannerTimer > 0 && !!(this.currentLandmarkId || this.currentWonder);
    const nearSeat = this.traveler.mode === 'foot' && this.findNearestSeat(2.9) !== null;
    const nearBike =
      this.traveler.mode === 'foot' &&
      Math.hypot(this.traveler.x - this.bike.x, this.traveler.z - this.bike.z) <= 3.1;
    const promptKey = `${this.traveler.mode}|${nearSeat ? 1 : 0}|${nearBike ? 1 : 0}`;
    const stateChanged = promptKey !== this.lastPromptKey || bannerVisible !== this.lastBannerVisible;

    if (stateChanged || this.hudTimer >= 0.25) {
      this.lastPromptKey = promptKey;
      this.lastBannerVisible = bannerVisible;
      if (this.hudTimer >= 0.25) {
        if (this.fpsAccum > 0) {
          this.currentFps = Math.round(this.fpsFrames / this.fpsAccum);
        }
        this.fpsAccum = 0;
        this.fpsFrames = 0;
        this.hudTimer = 0;
      }
      this.emitHud();
    }

    this.scheduleNext();
  }

  private emitHud() {
    const nearSeat = this.traveler.mode === 'foot' ? this.findNearestSeat(2.9) : null;
    const nearBike =
      this.traveler.mode === 'foot' &&
      Math.hypot(this.traveler.x - this.bike.x, this.traveler.z - this.bike.z) <= 3.1;

    let contextPrompt: string | null = null;
    if (this.traveler.mode === 'sitting') {
      contextPrompt = 'E · Stand up';
    } else if (this.traveler.mode === 'bike') {
      contextPrompt = this.parkBlocked ? 'No room to park · Move to a clear spot' : this.stoppingToPark ? 'Braking…' : 'B · Dismount  ·  F · Ring bell';
    } else if (nearSeat) {
      contextPrompt = `E · Sit at ${nearSeat.label}`;
    } else if (nearBike) {
      contextPrompt = 'B · Ride bicycle';
    }

    const harborAction = this.harborAction();
    if (harborAction)
      contextPrompt =
        'E · ' +
        {
          Board: 'Board boat',
          Land: 'Land at ' + this.routeHint(),
          Ascend: 'Take sky lift',
          Descend: 'Return to harbor',
        }[harborAction];
    else if (this.cruise) contextPrompt = 'W/S · Sail   A/D · Steer   Space · Brake';
    const lm = this.journey.timer>0 ? {name:this.journey.title,subtitle:this.journey.detail} : this.currentWonder ?? (this.currentLandmarkId
      ? this.world.landmarkList.find((l) => l.id === this.currentLandmarkId) ?? null
      : null);

    // Compass heading (0=North/-Z, 90=East/+X)
    const camDirX = -Math.sin(this.camYaw);
    const camDirZ = -Math.cos(this.camYaw);
    const headingDeg = ((Math.atan2(camDirX, -camDirZ) * 180) / Math.PI + 360) % 360;

    this.onHudUpdate({
      entered: this.entered,
      paused: this.paused,
      uiHidden: this.uiHidden,
      mapOpen:this.journey.open,
      isPreview: this.isPreview,
      seed: this.world.seed,
      season: this.env.season,
      hour: this.env.hour,
      day: this.env.day,
      weather: this.env.weather,
      clockFrozen: this.env.clockFrozen,
      auroraPreview: this.env.auroraPreview,
      mode: this.traveler.mode,
      speed: this.traveler.speed,
      headingDeg,
      landmarkName: !this.activePreset && (this.landmarkBannerTimer > 0 || this.journey.timer>0) && lm ? lm.name : null,
      landmarkSubtitle: !this.activePreset && (this.landmarkBannerTimer > 0 || this.journey.timer>0) && lm ? lm.subtitle : null,
      contextPrompt: this.activePreset ? null : contextPrompt,
      harborAction,
      canSit: !this.activePreset && (!!harborAction||this.traveler.mode === 'sitting' || nearSeat !== null),
      canMount: !this.activePreset && (this.traveler.mode === 'bike' || nearBike),
      canRingBell: !this.activePreset && this.traveler.mode === 'bike',
      storageWarning: this.storageWarning,
      activePreset: this.activePreset,
      fps: this.currentFps,
      draws: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
    });
  }

  async saveNow(): Promise<boolean> {
    if (this.isPreview || this.activePreset) return false;
    // A transient layer resumes safely on the last visited quay.
    const dock=this.departure?berth(this.departure):null;
    const saved = dock
      ? {
          ...this.traveler,
          ...dock,
          y: this.world.surfaceHeightAt(dock.x, dock.z),
          mode: 'foot' as const,
          lastSafeX: dock.x,
          lastSafeZ: dock.z,
          lastSafeYaw: dock.yaw,
          lastSafeY: this.world.surfaceHeightAt(dock.x, dock.z),
        }
      : this.traveler;
    const parking = dock
      ? {
          x: dock.x + 1.85 * Math.cos(dock.yaw),
          z: dock.z - 1.85 * Math.sin(dock.yaw),
          yaw: dock.yaw,
        }
      : this.bike;
    const save: SaveGame = {
      schemaVersion: SAVE_SCHEMA_VERSION,
      generatorVersion: GENERATOR_VERSION,
      seed: this.world.seed,
      traveler: {
        x: saved.x,
        y: saved.y,
        z: saved.z,
        yaw: saved.yaw,
        mode: saved.mode,
        seatId: saved.seatId,
        lastSafeX: saved.lastSafeX,
        lastSafeY: saved.lastSafeY,
        lastSafeZ: saved.lastSafeZ,
        lastSafeYaw: saved.lastSafeYaw,
      },
      bike: {
        x: parking.x,
        y: dock ? this.world.surfaceHeightAt(parking.x, parking.z) : this.bike.y,
        z: parking.z,
        yaw: parking.yaw,
      },
      environment: {
        season: this.env.season,
        day: this.env.day,
        hour: this.env.hour,
        weather: this.env.weather,
        clockFrozen: this.env.clockFrozen,
        auroraPreview: this.env.auroraPreview,
      },
      settings: this.settings,
      updatedAt: Date.now(),
    };
    const ok = await writeSaveGame(save);
    if (!ok) {
      this.storageWarning = 'Could not persist save — playing in memory.';
    }
    return ok;
  }

  dispose() {
    if (this.outlines) this.toggleOutlines();
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.clearInputs);
    document.removeEventListener('visibilitychange', this.handleVisibility);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('pointercancel', this.handlePointerUp);
    dom.removeEventListener('lostpointercapture', this.handlePointerUp);
    dom.removeEventListener('contextmenu', this.handlePreventDefault);
    dom.removeEventListener('dragstart', this.handlePreventDefault);
    dom.removeEventListener('wheel', this.handleWheel);
    dom.removeEventListener('webglcontextlost', this.handleContextLost);
    dom.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.worldVisuals?.dispose();
    this.livingWorld?.dispose();
    this.fleet.dispose();
    this.travelerRig.dispose();
    this.bikeRig.dispose();
    this.textures.dispose();
    this.audio.dispose();
    this.finish.dispose();
    this.renderer.dispose();
    dom.remove();
  }
}
