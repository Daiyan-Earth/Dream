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
  const mill = world.buildings.find((b) => b.kind === 'windmill');
  const mx = mill?.x ?? 57;
  const mz = mill?.z ?? -87;
  const my = mill?.y ?? 9;
  const br = world.bridges[0];
  const mg = world.landmarks.mill_green;
  const rf = world.landmarks.ribbon_fields;
  const cw = world.landmarks.copper_wood;
  const nr = world.landmarks.northlight_ridge;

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
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private uniforms: PaintUniforms;
  private textures: PaintTextures;
  private lighting: LightingState;
  private audio = new ValleyAudio();

  private world!: WorldSpec;
  private worldVisuals: WorldVisuals | null = null;
  private travelerRig!: TravelerRig;
  private bikeRig!: BicycleRig;
  private livingWorld: LivingWorld | null = null;
  private lanternLight: THREE.PointLight;
  private oakLanternLight: THREE.PointLight;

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
  private camYaw = 0.08;
  private camPitch = 0.16;
  private camDist = 5.4;
  private camCurPos = new THREE.Vector3();
  private camCurTarget = new THREE.Vector3();
  private manualOrbitTimer = 0;

  // Input state
  private keys = new Set<string>();
  private touchMove = { x: 0, y: 0 };
  private touchRun = false;
  private pointerOrbit = { active: false, lastX: 0, lastY: 0, pointerId: -1 };
  private pendingOrbitX = 0;
  private pendingOrbitY = 0;
  private pendingZoom = 0;

  // Loop & timing
  private frameId = 0;
  private disposed = false;
  private lastTime = 0;
  private accumulator = 0;
  private saveTimer = 0;
  private hudTimer = 0;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private currentFps = 60;
  private currentLandmarkId: string | null = null;
  private landmarkBannerTimer = 0;
  private onHudUpdate: (snap: HudSnapshot) => void;
  private onContextLost?: () => void;

  // Reusable math vectors (zero GC in loop)
  private readonly _v1 = new THREE.Vector3();
  private readonly _v2 = new THREE.Vector3();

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
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.applyQualityPixelRatio(this.settings.quality);

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(52, this.getAspect(), 0.2, 950);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.uniforms = createSharedPaintUniforms();
    this.textures = createPaintTextures(DEFAULT_SEED, maxAniso);
    this.lighting = computeLightingState(this.env.season, this.env.hour, this.env.weather, false);

    // Subtle warm local point light for traveler lantern & Lantern Oak at dusk/night
    this.lanternLight = new THREE.PointLight(0xffc36e, 0, 14, 1.6);
    this.scene.add(this.lanternLight);
    this.oakLanternLight = new THREE.PointLight(0xffbe5e, 0, 16, 1.5);
    this.scene.add(this.oakLanternLight);

    // Reusable hero rigs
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
    const cleanSeed = normalizeSeed(seed);
    this.world = generateWorld(cleanSeed);
    this.presets = buildCameraPresets(this.world);

    if (this.worldVisuals) {
      this.scene.remove(this.worldVisuals.skyMesh);
      this.scene.remove(this.worldVisuals.group);
      this.worldVisuals.dispose();
    }
    if (this.livingWorld) {
      this.scene.remove(this.livingWorld.group);
      this.livingWorld.dispose();
    }

    this.worldVisuals = buildWorldVisuals(this.world, this.textures, this.uniforms, this.settings.quality);
    this.scene.add(this.worldVisuals.skyMesh);
    this.scene.add(this.worldVisuals.group);
    this.worldVisuals.updateSeasonColors(this.env.season);

    this.oakLanternLight.position.copy(this.worldVisuals.animated.hangingLanternPos);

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
      this.activePreset = null;
      this.snapCameraOpening();
    }

    // Validate silently in dev console for transparency
    const report = validateWorld(this.world);
    if (!report.valid) {
      console.warn('[Painted Valley] Layout validation issues:', report.issues);
    }
  }

  private applySaveGame(save: SaveGame) {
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

    this.traveler = {
      ...this.createEmptyTraveler(),
      x: save.traveler.x,
      y: this.world.surfaceHeightAt(save.traveler.x, save.traveler.z),
      z: save.traveler.z,
      yaw: save.traveler.yaw,
      lastSafeX: save.traveler.lastSafeX,
      lastSafeY: save.traveler.lastSafeY,
      lastSafeZ: save.traveler.lastSafeZ,
      lastSafeYaw: save.traveler.lastSafeYaw,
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

    this.bike = {
      ...this.createEmptyBike(),
      x: save.bike.x,
      y: this.world.surfaceHeightAt(save.bike.x, save.bike.z),
      z: save.bike.z,
      yaw: save.bike.yaw,
      mounted: this.traveler.mode === 'bike',
    };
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
      this.renderer.setPixelRatio(cap);
    }
    this.worldVisuals?.updateQuality(q);
    this.renderer.setSize(this.container.clientWidth, this.container.clientHeight, false);
  }

  private snapCameraOpening() {
    // Frame the opening painting: leaning Lantern Oak left, indigo traveler center,
    // bike leaning against fence right, road descending over Stonebow to Mill Green windmill!
    this.camYaw = 0.08;
    this.camPitch = 0.14;
    this.camDist = 5.4;
    this.camCurPos.set(this.traveler.x - 1.1, this.traveler.y + 2.45, this.traveler.z + 5.6);
    this.camCurTarget.set(this.traveler.x + 1.8, this.traveler.y + 1.55, this.traveler.z - 12);
    this.camera.position.copy(this.camCurPos);
    this.camera.lookAt(this.camCurTarget);
  }

  private bindEvents() {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.clearInputs);
    document.addEventListener('visibilitychange', this.handleVisibility);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    dom.addEventListener('wheel', this.handleWheel, { passive: false });
  }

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
    this.touchMove.x = 0;
    this.touchMove.y = 0;
    this.pointerOrbit.active = false;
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

    if (code === 'Escape' && this.entered) {
      this.setPaused(!this.paused);
      return;
    }
    if (code === 'KeyH' && this.entered) {
      this.uiHidden = !this.uiHidden;
      this.emitHud();
      return;
    }
    if (!this.entered || this.paused) return;

    if (!this.keys.has(code)) {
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
    this.audio.unlock(this.settings);
    this.pointerOrbit.active = true;
    this.pointerOrbit.lastX = e.clientX;
    this.pointerOrbit.lastY = e.clientY;
    this.pointerOrbit.pointerId = e.pointerId;
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (!this.pointerOrbit.active || e.pointerId !== this.pointerOrbit.pointerId) return;
    const dx = e.clientX - this.pointerOrbit.lastX;
    const dy = e.clientY - this.pointerOrbit.lastY;
    this.pointerOrbit.lastX = e.clientX;
    this.pointerOrbit.lastY = e.clientY;
    this.pendingOrbitX += dx;
    this.pendingOrbitY += dy;
    this.activePreset = null;
    this.manualOrbitTimer = 2.8;
  };

  private handlePointerUp = (e: PointerEvent) => {
    if (e.pointerId === this.pointerOrbit.pointerId) {
      this.pointerOrbit.active = false;
    }
  };

  private handleWheel = (e: WheelEvent) => {
    if (!this.entered || this.paused) return;
    e.preventDefault();
    this.pendingZoom += e.deltaY * 0.004;
    this.activePreset = null;
  };

  // --- Public API for UI & Controls ---

  enterValley() {
    this.audio.unlock(this.settings);
    this.entered = true;
    this.paused = false;
    this.activePreset = null;
    this.emitHud();
  }

  setPaused(next: boolean) {
    this.paused = next;
    if (next) this.clearInputs();
    this.emitHud();
  }

  toggleUiHidden() {
    this.uiHidden = !this.uiHidden;
    this.emitHud();
  }

  setTouchMove(x: number, y: number) {
    this.touchMove.x = clamp(x, -1, 1);
    this.touchMove.y = clamp(y, -1, 1);
    if (Math.hypot(x, y) > 0.1) this.audio.unlock(this.settings);
  }

  toggleTouchRun() {
    this.touchRun = !this.touchRun;
  }

  recenterCamera() {
    this.activePreset = null;
    this.manualOrbitTimer = 0;
    // Align behind traveler facing direction
    this.camYaw = this.traveler.yaw + Math.PI;
    this.camPitch = this.traveler.mode === 'bike' ? 0.18 : 0.16;
    this.camDist = this.traveler.mode === 'bike' ? 6.0 : 4.8;
  }

  getPresets(): CameraPreset[] {
    return this.presets;
  }

  applyCameraPreset(id: CameraPreset['id'] | null) {
    this.activePreset = id;
    if (!id) {
      this.recenterCamera();
      return;
    }
    const preset = this.presets.find((p) => p.id === id);
    if (!preset) return;
    if (preset.season && preset.season !== this.env.season) {
      this.setSeason(preset.season);
    }
    if (typeof preset.hour === 'number') {
      this.env.hour = preset.hour;
    }
    if (typeof preset.aurora === 'boolean') {
      this.env.auroraPreview = preset.aurora;
    }
    this.camCurPos.set(preset.position.x, preset.position.y, preset.position.z);
    this.camCurTarget.set(preset.target.x, preset.target.y, preset.target.z);
    this.camera.position.copy(this.camCurPos);
    this.camera.lookAt(this.camCurTarget);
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
      this.applyQualityPixelRatio(partial.quality);
    }
    this.emitHud();
    void this.saveNow();
  }

  getWorldSeed(): number {
    return this.world.seed;
  }

  startNewSeed(seedInput: number | string) {
    this.isPreview = false;
    this.loadWorld(normalizeSeed(seedInput), true);
    this.worldVisuals?.updateSeasonColors(this.env.season);
    this.emitHud();
    void this.saveNow();
  }

  keepPreviewValley() {
    this.isPreview = false;
    this.backupSave = null;
    this.emitHud();
    void this.saveNow();
  }

  returnToSavedValley() {
    this.isPreview = false;
    if (this.backupSave) {
      this.applySaveGame(this.backupSave);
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
    this.traveler.mode = 'foot';
    this.traveler.seatId = null;
    this.traveler.x = this.traveler.lastSafeX;
    this.traveler.z = this.traveler.lastSafeZ;
    this.traveler.y = this.world.surfaceHeightAt(this.traveler.x, this.traveler.z);
    this.traveler.yaw = this.traveler.lastSafeYaw;
    this.traveler.speed = 0;
    this.bike.mounted = false;
    this.bike.speed = 0;
    this.activePreset = null;
    this.emitHud();
  }

  bringBikeToPath() {
    const rightX = Math.cos(this.traveler.yaw);
    const rightZ = -Math.sin(this.traveler.yaw);
    const tx = this.traveler.x + rightX * 1.9;
    const tz = this.traveler.z + rightZ * 1.9;
    this.bike.x = tx;
    this.bike.z = tz;
    this.bike.y = this.world.surfaceHeightAt(tx, tz);
    this.bike.yaw = this.traveler.yaw;
    this.bike.speed = 0;
    this.bike.mounted = false;
    if (this.traveler.mode === 'bike') {
      this.traveler.mode = 'foot';
    }
    this.emitHud();
  }

  triggerSitOrStand() {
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
      this.activePreset = null;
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
    this.activePreset = null;

    // Frame the scenic view cleanly from behind the bench!
    const fx = Math.sin(seat.facingYaw);
    const fz = Math.cos(seat.facingYaw);
    this.camYaw = Math.atan2(-fx, -fz);
    this.camPitch = 0.14;
    this.camDist = 4.6;
    this.emitHud();
    void this.saveNow();
  }

  triggerMountOrDismount() {
    this.audio.unlock(this.settings);
    if (this.traveler.mode === 'bike') {
      // Allow dismounting cleanly when slow; apply gentle brake stop if moving.
      if (Math.abs(this.bike.speed) > 2.6) {
        this.bike.speed *= 0.45;
      }
      this.bike.speed = 0;
      this.bike.mounted = false;
      this.traveler.mode = 'foot';
      const rightX = Math.cos(this.bike.yaw);
      const rightZ = -Math.sin(this.bike.yaw);
      const leftX = this.bike.x - rightX * 0.95;
      const leftZ = this.bike.z - rightZ * 0.95;
      this.traveler.x = this.isPositionClear(leftX, leftZ) ? leftX : this.bike.x + rightX * 0.95;
      this.traveler.z = this.isPositionClear(leftX, leftZ) ? leftZ : this.bike.z + rightZ * 0.95;
      this.traveler.y = this.world.surfaceHeightAt(this.traveler.x, this.traveler.z);
      this.traveler.yaw = this.bike.yaw;
      this.emitHud();
      void this.saveNow();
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

  private isPositionClear(x: number, z: number): boolean {
    if (Math.abs(x) > this.world.halfSize - 18 || Math.abs(z) > this.world.halfSize - 18) return false;
    if (!this.world.isWalkableWater(x, z)) return false;

    // Simple radius clearance against trees, buildings, fountain, cabin
    for (const c of this.world.colliders) {
      if (c.kind === 'circle') {
        if (Math.hypot(x - c.x, z - c.z) < (c.radius ?? 0.5) + 0.45) return false;
      } else {
        const dx = x - c.x;
        const dz = z - c.z;
        const cos = Math.cos(-(c.yaw ?? 0));
        const sin = Math.sin(-(c.yaw ?? 0));
        const lx = Math.abs(dx * cos - dz * sin);
        const lz = Math.abs(dx * sin + dz * cos);
        if (lx < (c.halfW ?? 2) + 0.45 && lz < (c.halfD ?? 2) + 0.45) return false;
      }
    }
    return true;
  }

  private resolveMove(curX: number, curZ: number, nextX: number, nextZ: number): { x: number; z: number } {
    if (this.isPositionClear(nextX, nextZ)) return { x: nextX, z: nextZ };
    // Slide along X or Z independently so player glides smoothly around walls & trunks!
    if (this.isPositionClear(nextX, curZ)) return { x: nextX, z: curZ };
    if (this.isPositionClear(curX, nextZ)) return { x: curX, z: nextZ };
    return { x: curX, z: curZ };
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
      orbitDX,
      orbitDY,
      zoomDelta,
    };
  }

  private stepSimulation(dt: number, input: InputState) {
    // 1. Advance environment clock & season colors
    const { seasonChanged } = advanceClock(this.env, dt);
    if (seasonChanged) {
      this.worldVisuals?.updateSeasonColors(this.env.season);
    }

    // 2. Apply manual orbit & zoom
    const sens = 0.0052 * this.settings.sensitivity;
    if (input.orbitDX !== 0 || input.orbitDY !== 0) {
      this.camYaw -= input.orbitDX * sens;
      const ySign = this.settings.invertY ? -1 : 1;
      this.camPitch = clamp(this.camPitch + input.orbitDY * sens * ySign, -0.05, 0.72);
    }
    if (input.zoomDelta !== 0) {
      this.camDist = clamp(this.camDist + input.zoomDelta, 2.8, 12.5);
    }
    if (this.manualOrbitTimer > 0) this.manualOrbitTimer -= dt;

    // 3. Movement by active travel mode
    if (this.entered && !this.paused) {
      if (this.traveler.mode === 'sitting') {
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
    if (this.traveler.mode !== 'sitting') {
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
    if (this.landmarkBannerTimer > 0) this.landmarkBannerTimer -= dt;

    // 5. Update ambient & living valley animations
    this.livingWorld?.update(
      dt,
      this.env.elapsed,
      this.env.hour,
      this.env.season,
      this.env.weather,
      this.traveler.x,
      this.traveler.y,
      this.traveler.z,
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
    const riverDist = this.world.riverInfoAt(this.traveler.x, this.traveler.z).distToEdge;
    this.audio.updateSpatial(
      dt,
      riverDist,
      this.env.windStrength,
      this.traveler.mode === 'bike',
      this.traveler.speed,
      this.traveler.mode === 'foot' && this.traveler.speed > 0.35,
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
    const targetSpeed = mLen > 0.05 ? (input.run ? 4.6 : 1.75) * Math.min(1, mLen) : 0;

    if (mLen > 0.05) {
      mx /= mLen;
      mz /= mLen;
      const targetYaw = Math.atan2(mx, mz);
      let diff = targetYaw - this.traveler.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.traveler.yaw += diff * (1 - Math.exp(-10 * dt));
    }

    const accel = targetSpeed > this.traveler.speed ? 9.5 : 11.5;
    this.traveler.speed += (targetSpeed - this.traveler.speed) * (1 - Math.exp(-accel * dt));

    const fx = Math.sin(this.traveler.yaw);
    const fz = Math.cos(this.traveler.yaw);
    const resolved = this.resolveMove(
      this.traveler.x,
      this.traveler.z,
      this.traveler.x + fx * this.traveler.speed * dt,
      this.traveler.z + fz * this.traveler.speed * dt,
    );
    this.traveler.x = resolved.x;
    this.traveler.z = resolved.z;
    this.traveler.y = this.world.surfaceHeightAt(this.traveler.x, this.traveler.z);
    this.traveler.running = input.run && this.traveler.speed > 2.4;
    this.traveler.stridePhase += this.traveler.speed * dt * 2.55;
  }

  private stepBicycle(dt: number, input: InputState) {
    const b = this.bike;
    b.pedaling = input.forward > 0.05;
    b.braking = input.forward < -0.05;

    // Terrain slope grade along bicycle heading
    const fx = Math.sin(b.yaw);
    const fz = Math.cos(b.yaw);
    const hFront = this.world.surfaceHeightAt(b.x + fx * BIKE_WHEELBASE * 0.5, b.z + fz * BIKE_WHEELBASE * 0.5);
    const hRear = this.world.surfaceHeightAt(b.x - fx * BIKE_WHEELBASE * 0.5, b.z - fz * BIKE_WHEELBASE * 0.5);
    const slope = (hFront - hRear) / BIKE_WHEELBASE;
    b.pitch = -Math.atan(slope);

    // Pedal thrust, downhill coasting, uphill gravity & crisp braking!
    const gravityAccel = -slope * 5.2;
    let accel = gravityAccel - b.speed * 0.28; // rolling resistance
    if (b.pedaling) accel += 4.6 * input.forward;
    if (b.braking) accel -= (b.speed > 0.2 ? 9.5 : 2.2) * Math.abs(input.forward);

    b.speed = clamp(b.speed + accel * dt, -1.8, 11.0);
    if (!b.pedaling && !b.braking && Math.abs(b.speed) < 0.08 && Math.abs(slope) < 0.03) {
      b.speed = 0;
    }

    // Speed-sensitive steering angle & kinematic bicycle yaw rate
    const maxSteer = 0.52 / (1 + Math.abs(b.speed) * 0.16);
    const targetSteer = -input.right * maxSteer;
    b.steerAngle += (targetSteer - b.steerAngle) * (1 - Math.exp(-8.5 * dt));

    const yawRate = (b.speed * Math.tan(b.steerAngle)) / BIKE_WHEELBASE;
    b.yaw += yawRate * dt;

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
    const resolved = this.resolveMove(b.x, b.z, b.x + nfx * b.speed * dt, b.z + nfz * b.speed * dt);
    const moved = Math.hypot(resolved.x - b.x, resolved.z - b.z);
    if (moved < Math.abs(b.speed * dt) * 0.35 && Math.abs(b.speed) > 0.5) {
      b.speed *= 0.25;
    }
    b.x = resolved.x;
    b.z = resolved.z;
    b.y = this.world.surfaceHeightAt(b.x, b.z);

    b.wheelAngle += (b.speed * dt) / BIKE_WHEEL_RADIUS;
    if (b.pedaling) b.pedalAngle += dt * (2.6 + b.speed * 0.72);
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
    u.uLanternLevel.value = this.lighting.lanternLevel;
    u.uAuroraIntensity.value = this.lighting.auroraIntensity;
    u.uLanternPos.value.set(this.traveler.x, this.traveler.y + 1.15, this.traveler.z);

    this.lanternLight.position.set(this.traveler.x, this.traveler.y + 1.25, this.traveler.z);
    this.lanternLight.intensity = this.lighting.lanternLevel * 1.4;
    this.oakLanternLight.intensity = this.lighting.lanternLevel * 2.2;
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

    // Third-person follow / orbit camera with terrain & bridge deck clearance guard
    const dist = this.traveler.mode === 'bike' ? Math.max(this.camDist, 5.4) : this.camDist;
    const heightOffset = this.traveler.mode === 'sitting' ? 1.25 : 1.55;
    const ox = Math.sin(this.camYaw) * Math.cos(this.camPitch) * dist;
    const oy = Math.sin(this.camPitch) * dist + 1.2;
    const oz = Math.cos(this.camYaw) * Math.cos(this.camPitch) * dist;

    this._v1.set(this.traveler.x + ox, this.traveler.y + heightOffset + oy, this.traveler.z + oz);
    const groundAtCam = this.world.surfaceHeightAt(this._v1.x, this._v1.z);
    if (this._v1.y < groundAtCam + 0.95) {
      this._v1.y = groundAtCam + 0.95;
    }

    this._v2.set(this.traveler.x, this.traveler.y + (this.traveler.mode === 'sitting' ? 1.1 : 1.45), this.traveler.z);

    const damp = this.settings.reducedMotion ? 16 : 6.5;
    this.camCurPos.lerp(this._v1, 1 - Math.exp(-damp * dt));
    this.camCurTarget.lerp(this._v2, 1 - Math.exp(-(damp + 2) * dt));
    this.camera.position.copy(this.camCurPos);
    this.camera.lookAt(this.camCurTarget);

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
    const rawDt = Math.min(0.1, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    // Fixed 60 Hz simulation step
    const fixedDt = 1 / 60;
    this.accumulator += rawDt;
    const input = this.readInput();
    let steps = 0;
    while (this.accumulator >= fixedDt && steps < 4) {
      this.stepSimulation(fixedDt, steps === 0 ? input : { ...input, orbitDX: 0, orbitDY: 0, zoomDelta: 0 });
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
    );
    this.bikeRig.updateVisual(this.bike, this.lighting.lanternLevel);
    this.updateCamera(rawDt);

    if (this.worldVisuals) {
      this.worldVisuals.skyMesh.position.copy(this.camera.position);
    }

    this.renderer.render(this.scene, this.camera);

    // Light HUD throttling
    this.fpsAccum += rawDt;
    this.fpsFrames += 1;
    this.hudTimer += rawDt;
    if (this.hudTimer >= 0.15) {
      if (this.fpsAccum > 0) {
        this.currentFps = Math.round(this.fpsFrames / this.fpsAccum);
      }
      this.fpsAccum = 0;
      this.fpsFrames = 0;
      this.hudTimer = 0;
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
      contextPrompt = 'B · Dismount  ·  F · Ring bell';
    } else if (nearSeat) {
      contextPrompt = `E · Sit at ${nearSeat.label}`;
    } else if (nearBike) {
      contextPrompt = 'B · Ride bicycle';
    }

    const lm = this.currentLandmarkId
      ? this.world.landmarkList.find((l) => l.id === this.currentLandmarkId) ?? null
      : null;

    // Compass heading (0=North/-Z, 90=East/+X)
    const camDirX = -Math.sin(this.camYaw);
    const camDirZ = -Math.cos(this.camYaw);
    const headingDeg = ((Math.atan2(camDirX, -camDirZ) * 180) / Math.PI + 360) % 360;

    this.onHudUpdate({
      entered: this.entered,
      paused: this.paused,
      uiHidden: this.uiHidden,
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
      landmarkName: this.landmarkBannerTimer > 0 && lm ? lm.name : null,
      landmarkSubtitle: this.landmarkBannerTimer > 0 && lm ? lm.subtitle : null,
      contextPrompt,
      canSit: this.traveler.mode === 'sitting' || nearSeat !== null,
      canMount: this.traveler.mode === 'bike' || nearBike,
      canRingBell: this.traveler.mode === 'bike',
      storageWarning: this.storageWarning,
      activePreset: this.activePreset,
      fps: this.currentFps,
      draws: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
    });
  }

  async saveNow(): Promise<boolean> {
    if (this.isPreview) return false;
    const save: SaveGame = {
      schemaVersion: SAVE_SCHEMA_VERSION,
      generatorVersion: GENERATOR_VERSION,
      seed: this.world.seed,
      traveler: {
        x: this.traveler.x,
        y: this.traveler.y,
        z: this.traveler.z,
        yaw: this.traveler.yaw,
        mode: this.traveler.mode,
        seatId: this.traveler.seatId,
        lastSafeX: this.traveler.lastSafeX,
        lastSafeY: this.traveler.lastSafeY,
        lastSafeZ: this.traveler.lastSafeZ,
        lastSafeYaw: this.traveler.lastSafeYaw,
      },
      bike: {
        x: this.bike.x,
        y: this.bike.y,
        z: this.bike.z,
        yaw: this.bike.yaw,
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
    dom.removeEventListener('wheel', this.handleWheel);
    dom.removeEventListener('webglcontextlost', this.handleContextLost);
    dom.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.worldVisuals?.dispose();
    this.livingWorld?.dispose();
    this.travelerRig.dispose();
    this.bikeRig.dispose();
    this.textures.dispose();
    this.audio.dispose();
    this.renderer.dispose();
    dom.remove();
  }
}
