import {riverMesh} from '../voyage/ports';
import { realms } from '../districts/atlas';
import { dreamRealm } from '../dream/realm';
import { buildVegetation } from '../assets/vegetation';
import { buildGrass } from '../assets/grass';
import { villageKit } from '../assets/village';
import { woodlandSkeleton } from '../assets/woodland';
import { buildMeadow } from '../assets/meadow';
import { groundLayers, impasto } from '../assets/ground';
import * as THREE from 'three';
import {
  BridgeSpec,
  Building,
  QualityPreset,
  RiverSample,
  Season,
  Seat,
  Signpost,
  WorldSpec,
} from '../types';
import { createStream } from '../world/rng';
import { PaintTextures } from './atlas';
import { SEASON_PALETTES } from './palettes';
import {
  createAlpineMountainMaterial,
  createFernMaterial,
  createFoliageStrokeMaterial,
  createGrassStrokeMaterial,
  createLupineMaterial,
  createMossyStoneMaterial,
  createPaintedSolidMaterial,
  createPaintedTerrainMaterial,
  createPaintedWaterMaterial,
  createPineBoughMaterial,
  createSkyAuroraMaterial,
  createWaterfallMaterial,
  createWildflowerMaterial,
  PaintUniforms,
} from './shaders';

export interface AnimatedWorldRefs {
  windmillSails: THREE.Object3D | null;
  lanternLamp: THREE.PointLight | null;
  lanternGlassMats: THREE.ShaderMaterial[];
  windowGlassMats: THREE.ShaderMaterial[];
  pennants: THREE.Mesh[];
  washCloths: THREE.Mesh[];
  fountainJet: THREE.Mesh | null;
  smokeOrigins: THREE.Vector3[];
  hangingLanternPos: THREE.Vector3;
}

export interface FoliageInstanceRecord {
  kind: 0 | 1 | 2; // 0=deciduous, 1=spruce, 2=orchard
  colorSlot: 0 | 1 | 2 | 3; // shade variation
  treeColorOffset: number;
  seasonOffset: number;
}

export interface WorldVisuals {
  group: THREE.Group;
  skyMesh: THREE.Mesh;
  animated: AnimatedWorldRefs;
  updateSeasonColors: (season: Season) => void;
  updateView: (camera: THREE.Camera, hour?:number, bell?:number) => void;
  updateQuality: (quality: QualityPreset) => void;
  dispose: () => void;
}

function buildWaterRibbon(
  samples: RiverSample[],
  material: THREE.Material,
  extraWidth = 0.8,
): THREE.Mesh {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    const px = -s.dirZ;
    const pz = s.dirX;
    const hw = s.halfWidth + extraWidth;
    positions.push(s.x - px * hw, s.waterY, s.z - pz * hw);
    positions.push(s.x + px * hw, s.waterY, s.z + pz * hw);
    uvs.push(s.t, 0);
    uvs.push(s.t, 1);

    if (i < samples.length - 1) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      // Upward-facing (+Y) CCW winding so water surface is visible from above!
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  return mesh;
}

/**
 * Merges static non-animated child meshes sharing the same material into one Mesh per material.
 * Cuts hundreds of architectural draw calls down to ~20 while keeping animated objects untouched.
 */
function batchStaticMeshesByMaterial(
  source: THREE.Group,
  skipSet: Set<THREE.Object3D>,
  track: <T extends { dispose: () => void }>(item: T) => T,
): THREE.Group {
  source.updateMatrixWorld(true);
  const buckets = new Map<THREE.Material, { geos: THREE.BufferGeometry[]; totalVerts: number }>();
  const toRemove: THREE.Mesh[] = [];

  const isSkipped = (obj: THREE.Object3D): boolean => {
    let cur: THREE.Object3D | null = obj;
    while (cur && cur !== source) {
      if (skipSet.has(cur)) return true;
      cur = cur.parent;
    }
    return false;
  };

  source.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (isSkipped(obj)) return;
    const mat = obj.material;
    if (Array.isArray(mat)) return;

    const raw = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry.clone();
    raw.applyMatrix4(obj.matrixWorld);
    if (!raw.attributes.normal) {
      raw.computeVertexNormals();
    }
    const vertCount = raw.attributes.position.count;
    let bucket = buckets.get(mat);
    if (!bucket) {
      bucket = { geos: [], totalVerts: 0 };
      buckets.set(mat, bucket);
    }
    bucket.geos.push(raw);
    bucket.totalVerts += vertCount;
    toRemove.push(obj);
  });

  toRemove.forEach((m) => m.parent?.remove(m));

  const out = new THREE.Group();
  buckets.forEach((bucket, mat) => {
    if (bucket.totalVerts === 0) return;
    const positions = new Float32Array(bucket.totalVerts * 3);
    const normals = new Float32Array(bucket.totalVerts * 3);
    const hasAllUvs = bucket.geos.every((g) => Boolean(g.attributes.uv));
    const uvs = hasAllUvs ? new Float32Array(bucket.totalVerts * 2) : null;
    let offset = 0;
    let uvOffset = 0;
    for (const g of bucket.geos) {
      const p = g.attributes.position.array as Float32Array;
      const n = g.attributes.normal.array as Float32Array;
      positions.set(p, offset);
      normals.set(n, offset);
      offset += p.length;
      if (uvs) {
        const u = g.attributes.uv.array as Float32Array;
        uvs.set(u, uvOffset);
        uvOffset += u.length;
      }
      g.dispose();
    }
    const merged = new THREE.BufferGeometry();
    merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    if (uvs) {
      merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    }
    merged.computeBoundingSphere();
    track(merged);
    out.add(new THREE.Mesh(merged, mat));
  });
  return out;
}

/**
 * Builds a lush 3-plane crossed grass tuft (0°, 60°, 120°) merged into one tiny BufferGeometry
 * so grass looks rich and volumetric from every viewing angle in a single InstancedMesh draw call.
 */
function buildCrossedGrassTuft(): THREE.BufferGeometry {
  const planes: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 3; i++) {
    const p = new THREE.PlaneGeometry(1.38, 0.88, 1, 1);
    p.translate(0, 0.41, 0);
    p.rotateY((i * Math.PI) / 3);
    planes.push(p.toNonIndexed());
    p.dispose();
  }
  const totalVerts = planes.reduce((acc, g) => acc + g.attributes.position.count, 0);
  const pos = new Float32Array(totalVerts * 3);
  const nrm = new Float32Array(totalVerts * 3);
  const uv = new Float32Array(totalVerts * 2);
  let vo = 0;
  let uo = 0;
  for (const g of planes) {
    pos.set(g.attributes.position.array as Float32Array, vo);
    nrm.set(g.attributes.normal.array as Float32Array, vo);
    uv.set(g.attributes.uv.array as Float32Array, uo);
    vo += g.attributes.position.array.length;
    uo += g.attributes.uv.array.length;
    g.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Faceted angular granite boulder with slightly flattened top planes so thick emerald moss caps naturally.
 */
function buildFacetedBoulderGeo(seed: number): THREE.BufferGeometry {
  const rng = createStream(1, seed, 'faceted_boulder');
  const base = new THREE.DodecahedronGeometry(1.0, 1);
  const pos = base.attributes.position;
  // Deterministic ridge planes for chiseled alpine granite facets
  const dirs: THREE.Vector3[] = [];
  for (let i = 0; i < 4; i++) {
    dirs.push(new THREE.Vector3(rng.range(-1, 1), rng.range(-0.4, 0.8), rng.range(-1, 1)).normalize());
  }
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    let r = 1.0 + Math.sin(v.x * 2.8 + v.z * 2.1 + seed) * 0.14;
    for (const d of dirs) {
      const p = v.dot(d);
      if (p > 0.58) r *= 0.86;
    }
    v.multiplyScalar(r);
    // Gently flatten top plateau to catch mossy turf carpet
    if (v.y > 0.44) {
      v.y = 0.44 + (v.y - 0.44) * 0.36;
    }
    if (v.y < -0.58) {
      v.y = -0.58 + (v.y + 0.58) * 0.35;
    }
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  const nonIdx = base.index ? base.toNonIndexed() : base.clone();
  base.dispose();
  nonIdx.computeVertexNormals();
  nonIdx.computeBoundingSphere();
  return nonIdx;
}

/**
 * Seamless broad alpine massif mountain geometry built from a continuous displaced grid
 * with ridged granite arêtes and wide concave foothills (zero cone seams, zero torn tips, zero floating base).
 */
function buildAlpineRidgeGeo(
  seed: number,
  radiusX: number,
  radiusZ: number,
  height: number,
): THREE.BufferGeometry {
  const segsX = 48;
  const segsZ = 32;
  const geo = new THREE.PlaneGeometry(radiusX * 2, radiusZ * 2, segsX, segsZ);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const ph1 = (seed % 97) * 0.13;
  const ph2 = (seed % 61) * 0.21;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const nx = x / radiusX;
    const nz = z / radiusZ;
    // Broad shoulders and an asymmetric ridge instead of one radial summit.
    const flank = (1-Math.pow(Math.abs(nx),2.4))*(1-nz*nz);
    const spine = nz + 0.18*Math.sin(nx*5+ph1) + nx*0.16;
    const fold = (v:number) => 1 - Math.abs(Math.sin(v));
    const ridge = fold(nx*4.2+spine*2.7+ph1);
    const gullies = fold(nx*12-spine*5+ph2+ridge*1.5);
    const crags = fold(nx*24+spine*8+ph1);
    const h = height * Math.max(0,flank) *
      (0.41 + 0.18*ridge + 0.075*gullies + 0.033*crags + 0.18*Math.exp(-spine*spine*9));
    pos.setY(i, h);
  }
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Crossed two-plane upright lupine flower spike geometry (bottom pivot flush with ground).
 */
function buildLupineSpikeGeo(): THREE.BufferGeometry {
  const planes: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 2; i++) {
    const p = new THREE.PlaneGeometry(0.29, 1.16, 1, 3);
    p.translate(0, 0.58, 0);
    p.rotateY((i * Math.PI) / 2 + 0.35);
    planes.push(p.toNonIndexed());
    p.dispose();
  }
  return mergeSimpleGeos(planes);
}

/**
 * Arched 4-frond radiating alpine fern clump geometry (bottom pivot flush with ground).
 */
function buildFernClumpGeo(): THREE.BufferGeometry {
  const planes: THREE.BufferGeometry[] = [];
  const count = 4;
  for (let i = 0; i < count; i++) {
    const p = new THREE.PlaneGeometry(0.62, 1.28, 1, 2);
    // Curve frond gracefully outward into a natural drooping arch
    const pos = p.attributes.position;
    for (let v = 0; v < pos.count; v++) {
      const ly = pos.getY(v) + 0.64; // 0 base -> 1.28 tip
      const t = ly / 1.28;
      pos.setY(v, Math.sin(t * Math.PI * 0.52) * 0.72);
      pos.setZ(v, Math.pow(t, 1.2) * 0.95);
    }
    p.rotateY((i / count) * Math.PI * 2 + 0.25);
    p.computeVertexNormals();
    planes.push(p.toNonIndexed());
    p.dispose();
  }
  return mergeSimpleGeos(planes);
}

/**
 * Single full drooping pine/spruce needle bough plane pivoted at its trunk attachment stem.
 */
function buildPineBoughGeo(): THREE.BufferGeometry {
  const p = new THREE.PlaneGeometry(2.85, 3.25, 1, 2);
  p.translate(0, 1.5, 0);
  // Arch bough gently outward & downward like real alpine spruce branches
  const pos = p.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const ly = pos.getY(i);
    const t = Math.max(0, ly / 3.25);
    pos.setZ(i, -Math.pow(t, 1.45) * 0.85);
  }
  p.rotateX(Math.PI * 0.5 + 0.52); // fuller downward-angled skirt readable from side & eye level!
  p.computeVertexNormals();
  return p;
}

function mergeSimpleGeos(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const total = parts.reduce((sum, g) => sum + g.attributes.position.count, 0);
  const pos = new Float32Array(total * 3);
  const nrm = new Float32Array(total * 3);
  const uv = new Float32Array(total * 2);
  let po = 0;
  let uo = 0;
  for (const g of parts) {
    pos.set(g.attributes.position.array as Float32Array, po);
    nrm.set(g.attributes.normal.array as Float32Array, po);
    uv.set(g.attributes.uv.array as Float32Array, uo);
    po += g.attributes.position.array.length;
    uo += g.attributes.uv.array.length;
    g.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  merged.computeBoundingSphere();
  return merged;
}

function pushMatrix(buf: number[], m: THREE.Matrix4) {
  const e = m.elements;
  for (let i = 0; i < 16; i++) buf.push(e[i]);
}

function writeMatrices(im: THREE.InstancedMesh, buf: number[]) {
  (im.instanceMatrix.array as Float32Array).set(buf);
  im.instanceMatrix.needsUpdate = true;
}

export function buildWorldVisuals(
  world: WorldSpec,
  textures: PaintTextures,
  uniforms: PaintUniforms,
  quality: QualityPreset = 'balanced',
  initialSeason: Season = 'autumn',
): WorldVisuals {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const animated: AnimatedWorldRefs = {
    windmillSails: null,
    lanternLamp: null,
    lanternGlassMats: [],
    windowGlassMats: [],
    pennants: [],
    washCloths: [],
    fountainJet: null,
    smokeOrigins: [],
    hangingLanternPos: new THREE.Vector3(world.spawn.x - 1.5, world.spawn.y + 4.8, world.spawn.z - 2.2),
  };

  // Shared painted solid materials
  const matCache = new Map<string, THREE.ShaderMaterial>();
  const getSolidMat = (
    key: string,
    color: number,
    scale = 0.42,
    opts?: {
      snowCap?: boolean;
      emissive?: number;
      emissiveNightFactor?: number;
      doubleSide?: boolean;
      useLocalSpace?: boolean;
      relief?: number;
      map?: THREE.Texture;
    },
  ) => {
    let m = matCache.get(key);
    if (!m) {
      m = track(
        createPaintedSolidMaterial({
          color,
          brushTex: textures.brushGrain,
          uniforms,
          scale,
          snowCap: opts?.snowCap ?? true,
          emissive: opts?.emissive,
          emissiveNightFactor: opts?.emissiveNightFactor,
          doubleSide: opts?.doubleSide,
          useLocalSpace: opts?.useLocalSpace,
          relief: opts?.relief,
          map: opts?.map,
        }),
      );
      matCache.set(key, m);
    }
    return m;
  };

  // Architectural masonry stone (bridges/walls/foundations) vs moss-capped alpine granite (boulders/cliffs/arch)
  const stoneMat = getSolidMat('stone', 0x899199, 0.36, { relief: 1.25 });
  const darkStoneMat = getSolidMat('dark_stone', 0x5c6672, 0.4, { relief: 1.25 });
  const mossyRockMat = track(
    createMossyStoneMaterial(textures.brushGrain, uniforms, {
      tint: 0x808e9e,
      mossAmount: 1.0,
      scale: 0.28,
    }),
  );
  const mossyCliffMat = track(
    createMossyStoneMaterial(textures.brushGrain, uniforms, {
      tint: 0x627080,
      mossAmount: 0.85,
      scale: 0.14,
    }),
  );
  const woodMat = getSolidMat('wood', 0x7a573d, 0.58);
  const darkWoodMat = getSolidMat('dark_wood', 0x4f3828, 0.62);
  const barkMat = getSolidMat('bark', 0x472f22, 0.72, { relief: 1.3 });
  const birchBarkMat = getSolidMat('birch_bark', 0xfaf7f2, 0.5, { relief: 0.9, map: textures.birchBark });
  const blueGateMat = getSolidMat('blue_gate', 0x3b6c88, 0.5);
  const cairnMat = getSolidMat('cairn', 0xe6e1d5, 0.5);
  const pennantMat = getSolidMat('pennant', 0xe0a23f, 0.7, { doubleSide: true, snowCap: false });
  const ironMat = getSolidMat('iron', 0x2c3036, 0.8, { snowCap: false });
  const hayMat = getSolidMat('hay', 0xc9a04d, 0.65);

  const windowGlowMat = track(
    createPaintedSolidMaterial({
      color: 0x3b4858,
      brushTex: textures.brushGrain,
      uniforms,
      scale: 0.9,
      snowCap: false,
      emissive: 0xffc66e,
      emissiveNightFactor: 1.0,
    }),
  );
  animated.windowGlassMats.push(windowGlowMat);

  const lanternGlassMat = track(
    createPaintedSolidMaterial({
      color: 0xffd27a,
      brushTex: textures.brushGrain,
      uniforms,
      scale: 1.2,
      snowCap: false,
      emissive: 0xffbe5c,
      emissiveNightFactor: 0.85,
    }),
  );
  animated.lanternGlassMats.push(lanternGlassMat);

  // 1. SKY DOME + AURORA (wide enough to enclose distant alpine mountain massif cleanly)
  const skyGeo = track(new THREE.SphereGeometry(1050, 32, 20));
  const skyMat = track(createSkyAuroraMaterial(textures.brushGrain, uniforms));
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.frustumCulled = false;

  // Preserve the valley's exact vertex spacing across the enlarged map.
  const terrainSpan = 1760;
  const segs = 432;
  const terrainGeo = track(new THREE.PlaneGeometry(terrainSpan, terrainSpan, segs, segs));
  terrainGeo.rotateX(-Math.PI / 2);

  const posAttr = terrainGeo.attributes.position;
  const vertCount = posAttr.count;
  const paintMasks = new Float32Array(vertCount * 4);
  const flowDirs = new Float32Array(vertCount * 2);
  const pigments = new Float32Array(vertCount * 3);
  const groundColors = realms.map(d => new THREE.Color(d.ground));
  const districtColor = new THREE.Color();
  const shoreMasks = new Float32Array(vertCount);

  const cw = world.landmarks.copper_wood;
  const rf = world.landmarks.ribbon_fields;
  const nr = world.landmarks.northlight_ridge;

  for (let i = 0; i < vertCount; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const y = world.terrainHeightAt(x, z);
    posAttr.setY(i, y);
    const sector = Math.atan2(x, -z) * 3 / Math.PI + 6;
    const k = Math.floor(sector);
    districtColor.copy(groundColors[1 + k % 6])
      .lerp(groundColors[1 + (k + 1) % 6], THREE.MathUtils.smoothstep(sector - k, .44, .56))
      .toArray(pigments, i*3);
    if (x*x+z*z > 418*418) {
      // Village masks have no influence beyond the transition.
      flowDirs[i*2] = .82;
      flowDirs[i*2+1] = .56;
      continue;
    }

    const ri = world.roadInfoAt(x, z);
    const wi = world.riverInfoAt(x, z);
    // Estimate two worn wheel tracks using road perpendicular distance approximation
    const trackNoise = 0.48 + 0.52 * Math.sin(x * 0.22 + z * 0.18);
    const trackMask = ri.factor * (ri.kind === 'main' ? 0.85 : ri.kind === 'cycle' ? 0.65 : 0.35) * trackNoise;

    const woodDist = Math.hypot(x - cw.x, z - cw.z);
    const litter =
      Math.max(0, 1 - woodDist / 95) * 0.82 +
      Math.max(0, 1 - Math.hypot(x - world.spawn.x, z - world.spawn.z) / 28) * 0.38;

    const fieldsDist = Math.hypot(x - rf.x, z - rf.z);
    const cropHint = Math.max(0, 1 - fieldsDist / 65) * 0.25;
    const ridgeRock = Math.max(0, 1 - Math.hypot(x - nr.x, z - nr.z) / 145) * 0.2;

    // Tight accurate shoreline gravel/wetness only inside water edge + 2.4m bank rim
    shoreMasks[i] = wi.distToEdge < 2.6 ? Math.max(0, Math.min(1, 1 - wi.distToEdge / 2.6)) : 0;

    paintMasks[i * 4 + 0] = ri.factor;
    paintMasks[i * 4 + 1] = trackMask;
    paintMasks[i * 4 + 2] = Math.min(1, litter + cropHint * 0.25);
    paintMasks[i * 4 + 3] = ridgeRock;

    if (ri.factor > 0.05) {
      flowDirs[i * 2 + 0] = ri.tx;
      flowDirs[i * 2 + 1] = ri.tz;
    } else {
      flowDirs[i * 2 + 0] = 0.82;
      flowDirs[i * 2 + 1] = 0.56;
    }
  }

  terrainGeo.setAttribute('aDistrict', new THREE.BufferAttribute(pigments,3));
  terrainGeo.setAttribute('aPaintMask', new THREE.BufferAttribute(paintMasks, 4));
  terrainGeo.setAttribute('aFlowDir', new THREE.BufferAttribute(flowDirs, 2));
  terrainGeo.setAttribute('aShoreMask', new THREE.BufferAttribute(shoreMasks, 1));
  terrainGeo.computeVertexNormals();

  const pigment = track(impasto(world.seed));
  const layers = track(groundLayers(world));
  const terrainMat = track(createPaintedTerrainMaterial(textures.brushGrain, uniforms, layers, pigment));
  terrainMat.uniforms.uSquare.value.set(world.landmarks.mill_green.x,world.landmarks.mill_green.z);
  // Indexed patches share all attributes. A distant invisible quadrant costs
  // no vertex processing, and the original grid remains available to grass.
  for (let row=0;row<segs;row+=54) for (let col=0;col<segs;col+=54) {
    const patch=track(new THREE.BufferGeometry());
    for (const key of Object.keys(terrainGeo.attributes)) patch.setAttribute(key,terrainGeo.getAttribute(key));
    const indices:number[]=[];
    const bounds=new THREE.Box3(), point=new THREE.Vector3();
    for (let j=row;j<=row+54;j++) for (let k=col;k<=col+54;k++){
      const i=j*(segs+1)+k;
      bounds.expandByPoint(point.fromBufferAttribute(posAttr,i));
      if(j===row+54||k===col+54)continue;
      indices.push(i,i+segs+1,i+1,i+segs+1,i+segs+2,i+1);
    }
    patch.setIndex(indices);
    patch.boundingSphere=bounds.getBoundingSphere(new THREE.Sphere());
    group.add(new THREE.Mesh(patch,terrainMat));
  }

  // Static architecture container merged by material at the end for minimal draw calls
  const staticGroup = new THREE.Group();
  group.add(staticGroup);

  // 3. WATER: RIVER, POND, OUTLET, ANIMATED WATERFALL & LILY PADS
  const waterMat = track(createPaintedWaterMaterial(textures.brushGrain, uniforms));
  group.add(new THREE.Mesh(track(riverMesh()),waterMat));
  waterMat.uniforms.uBridgeX.value = world.bridges[0].x;
  waterMat.uniforms.uBridgeZ.value = world.bridges[0].z;
  waterMat.uniforms.uFallX.value = world.waterfall.x;
  waterMat.uniforms.uFallZ.value = world.waterfall.z;

  const pondMat = track(createPaintedWaterMaterial(textures.brushGrain, uniforms));
  pondMat.uniforms.uPond.value = 1;
  pondMat.uniforms.uPondScale.value.set(1+3/world.pond.radiusX,1+3/world.pond.radiusZ);
  for (const mat of [waterMat,pondMat]) {
    mat.uniforms.uPigment.value = pigment;
    mat.uniforms.uCanopy.value = layers;
    const west = world.bridges[1];
    mat.uniforms.uWest.value.set(west.x,west.z);
  }

  group.add(trackAndReturn(buildWaterRibbon(world.river, waterMat, 1.8), track));
  group.add(trackAndReturn(buildWaterRibbon(world.outlet, waterMat, 1.4), track));

  const pondGeo = track(new THREE.CircleGeometry(1, 44));
  pondGeo.rotateX(-Math.PI / 2);
  pondGeo.scale(world.pond.radiusX + 3.0, 1, world.pond.radiusZ + 3.0);
  const pondMesh = new THREE.Mesh(pondGeo, pondMat);
  pondMesh.position.set(world.pond.x, world.pond.waterY, world.pond.z);
  group.add(pondMesh);

  // Reedwater pond lily pads & blossoms!
  const lilyMat = getSolidMat('lily_pad', 0x3b6e44, 0.9, { snowCap: false });
  const lilyBloomMat = getSolidMat('lily_bloom', 0xf3d4d9, 1.2, { snowCap: false });
  const padGeo = track(new THREE.CircleGeometry(0.62, 10, 0.25, Math.PI * 1.82));
  padGeo.rotateX(-Math.PI / 2);
  const bloomGeo = track(new THREE.ConeGeometry(0.16, 0.14, 6));
  bloomGeo.rotateX(Math.PI);
  const lRng = createStream(1, world.seed, 'pond_lilies');
  for (let i = 0; i < 24; i++) {
    const a = lRng.range(0, Math.PI * 2);
    const rr = lRng.range(0.32, 0.84);
    const lx = world.pond.x + Math.cos(a) * world.pond.radiusX * rr;
    const lz = world.pond.z + Math.sin(a) * world.pond.radiusZ * rr;
    const pad = new THREE.Mesh(padGeo, lilyMat);
    const sc = lRng.range(0.7, 1.45);
    pad.scale.setScalar(sc);
    pad.position.set(lx, world.pond.waterY + 0.04, lz);
    pad.rotation.y = lRng.range(0, Math.PI * 2);
    staticGroup.add(pad);
    if (i % 3 === 0) {
      const bl = new THREE.Mesh(bloomGeo, lilyBloomMat);
      bl.position.set(lx, world.pond.waterY + 0.1, lz);
      staticGroup.add(bl);
    }
  }

  // Animated curved cascading Waterfall curtain + billowing base mist puffs
  const fallGeo = track(new THREE.PlaneGeometry(12.5, world.waterfall.drop * 1.05, 10, 12));
  const fPos = fallGeo.attributes.position;
  for (let i = 0; i < fPos.count; i++) {
    const v = (fPos.getY(i) / (world.waterfall.drop * 1.05)) + 0.5; // 0 bottom, 1 top
    fPos.setZ(i, Math.pow(1 - v, 1.8) * 3.2);
  }
  fallGeo.computeVertexNormals();
  const fallMat = track(createWaterfallMaterial(textures.brushGrain, uniforms));
  const fallMesh = new THREE.Mesh(fallGeo, fallMat);
  fallMesh.position.set(world.waterfall.x, world.waterfall.y - world.waterfall.drop * 0.28, world.waterfall.z);
  fallMesh.rotation.y = Math.PI * 0.5;
  group.add(fallMesh);

  // Moss-capped faceted granite cliff bluff wall & boulders framing waterfall lip and plunge pool
  const fBoulderGeo = track(buildFacetedBoulderGeo(world.seed + 77));
  const fBoulderSpots: Array<[number, number, number, number, number, number]> = [
    // Solid stratified dark granite backing cliff directly behind cascading water
    [4.4, -0.05, 0.0, 5.2, 10.2, 14.5],
    [3.8, 0.28, -9.2, 5.8, 9.6, 6.8],
    [3.8, 0.26, 9.4, 6.0, 9.4, 7.2],
    // Stepped angular side framing cliffs & lip ledge
    [-0.5, 0.42, -7.8, 4.8, 6.8, 4.6],
    [-0.5, 0.42, 7.8, 5.2, 6.4, 4.8],
    [-2.5, -0.58, -8.5, 5.6, 3.8, 4.8],
    [-2.8, -0.62, 8.6, 6.0, 4.1, 5.2],
    [1.8, 0.48, 0.0, 3.0, 2.1, 8.8],
  ];
  fBoulderSpots.forEach(([ox, hy, oz, sx, sy, sz], i) => {
    const bm = new THREE.Mesh(fBoulderGeo, mossyCliffMat);
    bm.position.set(
      world.waterfall.x + ox,
      world.waterfall.y + world.waterfall.drop * hy,
      world.waterfall.z + oz,
    );
    bm.scale.set(sx, sy, sz);
    bm.rotation.set(i * 0.14, i * 1.1, i * 0.08);
    staticGroup.add(bm);
  });

  const mistMat = track(
    new THREE.SpriteMaterial({
      map: textures.softParticle,
      color: 0xe6f2f6,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    }),
  );
  for (let i = 0; i < 8; i++) {
    const sp = new THREE.Sprite(mistMat);
    sp.position.set(
      world.waterfall.x - 1.8 - (i % 3) * 1.5,
      world.waterfall.y - world.waterfall.drop * 0.62 + (i % 2) * 1.9,
      world.waterfall.z + (i - 3.5) * 2.1,
    );
    sp.scale.set(7.5 + (i % 2) * 2.8, 5.0 + (i % 3) * 1.6, 1);
    group.add(sp);
  }

  // 4. RUGGED NATURAL MOSS-CAPPED GRANITE ARCH + TOWERING ALPINE MOUNTAIN RING
  const archGroup = new THREE.Group();
  const aRng = createStream(1, world.seed, 'rock_arch');
  const archSegs = 13;
  for (let i = 0; i < archSegs; i++) {
    const t = i / (archSegs - 1);
    const angle = Math.PI * (1 - t); // left base -> crown -> right base
    const ax = Math.cos(angle) * 26;
    const ay = Math.sin(angle) * 29 - 3;
    const az = aRng.range(-1.8, 1.8);
    const rock = new THREE.Mesh(fBoulderGeo, mossyCliffMat);
    const crownThin = 1 - Math.sin(angle) * 0.25;
    rock.position.set(ax, ay, az);
    rock.scale.set(
      aRng.range(7.2, 10.2) * crownThin,
      aRng.range(5.8, 9.2) * crownThin,
      aRng.range(5.2, 7.6),
    );
    rock.rotation.set(aRng.range(-0.25, 0.25), aRng.range(0, 6.28), (angle - Math.PI * 0.5) * 0.65);
    archGroup.add(rock);
  }
  // Grounded granite buttress footings anchoring both legs deeply into the hillside
  for (const side of [-1, 1]) {
    const foot = new THREE.Mesh(fBoulderGeo, mossyCliffMat);
    foot.position.set(side * 27, -6, 0);
    foot.scale.set(13, 12, 10);
    archGroup.add(foot);
  }
  archGroup.position.set(world.archLandmark.x, world.archLandmark.y, world.archLandmark.z);
  archGroup.rotation.y = world.archLandmark.yaw;
  staticGroup.add(archGroup);

  // Grand distant alpine mountain range ONLY across the northern horizon (~95° scenic backdrop),
  // leaving the rest of the 360° valley horizon wide open to sky, rolling hills & pine meadows!
  const mountainMat = track(createAlpineMountainMaterial(textures.brushGrain, uniforms));
  const mRng = createStream(1, world.seed, 'alpine_mountains');
  const massifDefs: Array<{ x: number; z: number; rx: number; rz: number; h: number; yaw: number; seed: number }> = [
    // Colossal central hero peak framed beyond Reedwater / Stonebow / Mill Green
    { x: -18, z: -495, rx: 165, rz: 120, h: 215, yaw: 0.12, seed: 11 },
    // Flanking majestic left & right sister summits
    { x: -185, z: -465, rx: 145, rz: 110, h: 175, yaw: -0.28, seed: 23 },
    { x: 165, z: -470, rx: 150, rz: 112, h: 185, yaw: 0.34, seed: 37 },
    // Sweeping low connecting shoulder ridges tapering gently down into open horizon
    { x: -335, z: -415, rx: 140, rz: 105, h: 118, yaw: -0.52, seed: 47 },
    { x: 315, z: -420, rx: 138, rz: 102, h: 122, yaw: 0.48, seed: 59 },
    // Soft secondary mid-ridge tucked behind the main massif for true layered depth
    { x: -98, z: -535, rx: 175, rz: 115, h: 190, yaw: -0.08, seed: 71 },
    { x: 92, z: -530, rx: 160, rz: 110, h: 170, yaw: 0.18, seed: 83 },
    // Two gentle, low faraway foothills off the eastern/western flanks (never blocking the sky!)
    { x: 465, z: -180, rx: 155, rz: 120, h: 72, yaw: 1.15, seed: 97 },
    { x: -475, z: -145, rx: 150, rz: 118, h: 66, yaw: -1.12, seed: 109 },
  ];
  massifDefs.forEach((def) => {
    const geo = track(buildAlpineRidgeGeo(world.seed + def.seed, def.rx, def.rz, def.h));
    const peak = new THREE.Mesh(geo, mountainMat);
    peak.position.set(def.x * 2.3 + mRng.range(-12, 12), 12, def.z * 2.3 + mRng.range(-10, 10));
    peak.rotation.y = def.yaw;
    staticGroup.add(peak);
  });

  // 5. BRIDGES (Stonebow Bridge & West Footbridge)
  const buildBridge = (b: BridgeSpec) => {
    const bg = new THREE.Group();
    const angle = Math.atan2(b.dirX, b.dirZ);
    bg.position.set(b.x, 0, b.z);
    bg.rotation.y = angle;

    const isStone = b.kind === 'stone';
    const deckMat = isStone ? stoneMat : woodMat;
    const railMat = isStone ? darkStoneMat : darkWoodMat;
    const totalHalf = b.length * 0.5 + b.approachLength;
    const steps = Math.ceil(totalHalf * 2 / 1.6);
    const segLen = totalHalf * 2 / steps;

    // Arched deck planks / cobbles matching exact physics deckHeightAt!
    const plankGeo = track(new THREE.BoxGeometry(b.halfWidth * 2 + 0.5, 0.48, segLen + 0.15));
    const postGeo = track(new THREE.BoxGeometry(0.32, 1.05, 0.32));

    for (let i = 0; i < steps; i++) {
      const localZ = -totalHalf + (i + 0.5) * segLen;
      const wx = b.x + b.dirX * localZ;
      const wz = b.z + b.dirZ * localZ;
      const h = world.deckHeightAt(wx, wz) ?? b.deckY;
      const nextH = world.deckHeightAt(wx + b.dirX * 1.0, wz + b.dirZ * 1.0) ?? h;
      const prevH = world.deckHeightAt(wx - b.dirX * 1.0, wz - b.dirZ * 1.0) ?? h;
      const pitch = Math.atan2(prevH - nextH, 2.0);

      const plank = new THREE.Mesh(plankGeo, deckMat);
      plank.position.set(0, h - 0.24, localZ);
      plank.rotation.x = pitch;
      bg.add(plank);

      // Parapet / railing along span
      if (Math.abs(localZ) <= b.length * 0.5 + 1.8) {
        for (const side of [-1, 1]) {
          if (isStone) {
            const wall = new THREE.Mesh(plankGeo, railMat);
            wall.scale.set(0.11, 1.9, 1.0);
            wall.position.set(side * (b.halfWidth + 0.12), h + 0.42, localZ);
            wall.rotation.x = pitch;
            bg.add(wall);
            const coping = new THREE.Mesh(plankGeo,stoneMat);
            coping.scale.set(0.13,0.31,0.9);
            coping.position.set(wall.position.x,h+0.91,localZ);
            coping.rotation.x=pitch;
            bg.add(coping);
          } else if (i % 2 === 0) {
            const post = new THREE.Mesh(postGeo, railMat);
            post.position.set(side * (b.halfWidth + 0.08), h + 0.52, localZ);
            bg.add(post);
          }
        }
      }
    }

    if (isStone) {
      // Classic arched underside ribs & deep river piers
      const pierGeo = track(new THREE.BoxGeometry(b.halfWidth * 2 + 1.6, 7.5, 2.4));
      for (const pz of [-b.length * 0.44, b.length * 0.44]) {
        const pier = new THREE.Mesh(pierGeo, darkStoneMat);
        pier.position.set(0, b.deckY - 4.1, pz);
        bg.add(pier);
      }

      // Segmental masonry arch. Fill from the intrados to the deck rather
      // than drawing a freestanding tube below it. Alternate projecting stones.
      const span = b.length*0.44;
      const underside = (z:number) => b.deckY-1.04-3.06*(z/span)**2;
      const wedge = (z0:number,z1:number,y0:number,y1:number,top0:number,top1:number,
                     width:number,x:number,mat:THREE.Material) => {
        const shape = new THREE.Shape();
        shape.moveTo(z0,y0);
        shape.lineTo(z1,y1);
        shape.lineTo(z1,top1);
        shape.lineTo(z0,top0);
        shape.closePath();
        const geo = track(new THREE.ExtrudeGeometry(shape,{depth:width,bevelEnabled:false}));
        geo.translate(0,0,-width/2);
        geo.rotateY(-Math.PI/2);
        const stone = new THREE.Mesh(geo,mat);
        stone.position.x=x;
        bg.add(stone);
      };
      for (let i=-10; i<=10; i++) {
        const a=span*(i-0.5)/10.5, c=span*(i+0.5)/10.5;
        const y0=underside(a), y1=underside(c);
        wedge(a,c,y0,y1,b.deckY-0.04,b.deckY-0.04,b.halfWidth*2+0.32,0,darkStoneMat);
        for(const side of [-1,1]){
          const cap = i===0 ? 0.89 : 0.61;
          wedge(a+0.018,c-0.018,y0-0.04,y1-0.04,y0+cap,y1+cap,0.36,side*(b.halfWidth+0.18),
            i%3===0 ? cairnMat : stoneMat);
        }
      }

      // Bridge end stone bollards with small warm lanterns!
      const bollardGeo = track(new THREE.BoxGeometry(0.68, 1.45, 0.68));
      const bulbGeo = track(new THREE.BoxGeometry(0.32, 0.38, 0.32));
      for (const ez of [-b.length * 0.5 - 1.6, b.length * 0.5 + 1.6]) {
        for (const side of [-1, 1]) {
          const bx = side * (b.halfWidth + 0.14);
          const wx = b.x + b.dirX * ez - b.dirZ * bx;
          const wz = b.z + b.dirZ * ez + b.dirX * bx;
          const by = world.deckHeightAt(wx, wz) ?? b.deckY;
          const bol = new THREE.Mesh(bollardGeo, stoneMat);
          bol.position.set(bx, by + 0.72, ez);
          bg.add(bol);
          const lantern = new THREE.Mesh(bulbGeo, lanternGlassMat);
          lantern.position.set(bx, by + 1.62, ez);
          bg.add(lantern);
          const hood = new THREE.Mesh(track(new THREE.ConeGeometry(0.36,0.34,4)),ironMat);
          hood.position.set(bx,by+1.97,ez);
          bg.add(hood);
        }
      }
    } else {
      // Weathered arched side stringers, pitched continuous timber handrails, stone end abutments & cozy cap lanterns!
      const stringerGeo = track(new THREE.BoxGeometry(0.24, 0.48, segLen + 0.18));
      const pitchedRailGeo = track(new THREE.BoxGeometry(0.16, 0.14, segLen + 0.22));
      const capGeo = track(new THREE.BoxGeometry(0.42, 0.1, 0.42));
      const bulbGeo = track(new THREE.BoxGeometry(0.2, 0.26, 0.2));
      for (let i = 0; i < steps; i++) {
        const localZ = -totalHalf + (i + 0.5) * segLen;
        const wx = b.x + b.dirX * localZ;
        const wz = b.z + b.dirZ * localZ;
        const h = world.deckHeightAt(wx, wz) ?? b.deckY;
        const nextH = world.deckHeightAt(wx + b.dirX * 1.0, wz + b.dirZ * 1.0) ?? h;
        const prevH = world.deckHeightAt(wx - b.dirX * 1.0, wz - b.dirZ * 1.0) ?? h;
        const pitch = Math.atan2(prevH - nextH, 2.0);
        for (const side of [-1, 1]) {
          const sx = side * (b.halfWidth + 0.12);
          const str = new THREE.Mesh(stringerGeo, railMat);
          str.position.set(sx, h - 0.18, localZ);
          str.rotation.x = pitch;
          bg.add(str);
          if (Math.abs(localZ) <= b.length * 0.5 + 1.8) {
            const topRail = new THREE.Mesh(pitchedRailGeo, woodMat);
            topRail.position.set(sx, h + 1.02, localZ);
            topRail.rotation.x = pitch;
            bg.add(topRail);
            const midRail = new THREE.Mesh(pitchedRailGeo, railMat);
            midRail.scale.set(0.65, 0.65, 1.0);
            midRail.position.set(sx, h + 0.56, localZ);
            midRail.rotation.x = pitch;
            bg.add(midRail);
          }
        }
      }
      // Stone abutment aprons & warm end post lanterns
      const abutGeo = track(new THREE.BoxGeometry(b.halfWidth * 2 + 1.3, 1.6, 2.2));
      for (const ez of [-b.length * 0.5 - 1.8, b.length * 0.5 + 1.8]) {
        const wx = b.x + b.dirX * ez;
        const wz = b.z + b.dirZ * ez;
        const eh = world.deckHeightAt(wx, wz) ?? b.deckY;
        const abut = new THREE.Mesh(abutGeo, stoneMat);
        abut.position.set(0, eh - 0.85, ez);
        bg.add(abut);
        for (const side of [-1, 1]) {
          const bx = side * (b.halfWidth + 0.12);
          const cap = new THREE.Mesh(capGeo, darkWoodMat);
          cap.position.set(bx, eh + 1.08, ez);
          bg.add(cap);
          const bulb = new THREE.Mesh(bulbGeo, lanternGlassMat);
          bulb.position.set(bx, eh + 1.26, ez);
          bg.add(bulb);
          const lid = new THREE.Mesh(capGeo, ironMat);
          lid.scale.set(0.76, 0.7, 0.76);
          lid.position.set(bx, eh + 1.42, ez);
          bg.add(lid);
        }
      }
    }

    staticGroup.add(bg);
  };

  world.bridges.forEach(buildBridge);

  // 6. BUILDINGS (Windmill, Bakery, Cottages, Shops, Fountain, Farmsteads, Lookout Cabin, Jetty)
  const detailBuilding = villageKit(track);
  const trim = {
    timber:darkWoodMat, wood:woodMat, glass:windowGlowMat, iron:ironMat,
    plaster:getSolidMat('limewash',0xffe2b4), gold:pennantMat,
    red:getSolidMat('apple',0xb4442c), green:getSolidMat('sage',0x3f6846),
  };
  const buildBuilding = (b: Building) => {
    const bg = new THREE.Group();
    bg.position.set(b.x, b.y, b.z);
    bg.rotation.y = b.yaw;

    if (b.kind === 'windmill') {
      detailBuilding(bg,b,{...trim,trim:blueGateMat});
      // Hero octagonal stone-and-plaster windmill tower rising cleanly above the ridge!
      const plinthGeo = track(new THREE.CylinderGeometry(4.0, 4.7, 3.6, 8));
      const plinth = new THREE.Mesh(plinthGeo, stoneMat);
      plinth.position.y = 0.8;
      bg.add(plinth);

      const towerGeo = track(new THREE.CylinderGeometry(2.65, 3.85, b.height - 2.0, 8));
      const tower = new THREE.Mesh(towerGeo, getSolidMat(`wall_${b.wallColor}`, b.wallColor, 0.34));
      tower.position.y = 2.0 + (b.height - 2.0) * 0.5;
      bg.add(tower);

      // Curved slate cap roof
      const capGeo = track(new THREE.ConeGeometry(3.45, b.roofHeight, 8));
      const cap = new THREE.Mesh(capGeo, getSolidMat(`roof_${b.roofColor}`, b.roofColor, 0.45));
      cap.position.y = b.height + b.roofHeight * 0.45;
      bg.add(cap);

      // Timber collar balcony
      const balGeo = track(new THREE.TorusGeometry(3.75, 0.22, 6, 8));
      balGeo.rotateX(Math.PI / 2);
      const bal = new THREE.Mesh(balGeo, darkWoodMat);
      bal.position.y = 5.4;
      bg.add(bal);

      // Door & lit windows
      const door = new THREE.Mesh(track(new THREE.BoxGeometry(1.5, 2.5, 0.4)), darkWoodMat);
      door.position.set(0, 1.35, 4.15);
      bg.add(door);

      // Set the panes on the octagonal faces, clear of the spinning sails.
      const frame = track(new THREE.BoxGeometry(1.12, 1.64, 0.17));
      const glass = track(new THREE.BoxGeometry(0.82, 1.29, 0.11));
      const sash = track(new THREE.BoxGeometry(0.88, 0.095, 0.08));
      for (const wy of [7.95, 11.6]) {
        const radius = (3.85 - 1.2 * (wy - 2) / (b.height - 2)) * Math.cos(Math.PI / 8);
        for (let i = 0; i < 8; i += 2) {
          const pane = new THREE.Group();
          pane.rotation.y = (i + 0.5) * Math.PI / 4;
          const border = new THREE.Mesh(frame, darkWoodMat);
          border.position.set(0, wy, radius + 0.04);
          const window = new THREE.Mesh(glass, windowGlowMat);
          window.position.set(0, wy, radius + 0.15);
          const bar = new THREE.Mesh(sash, woodMat);
          bar.position.set(0, wy, radius + 0.22);
          pane.add(border, window, bar);
          bg.add(pane);
        }
      }

      // Rotating sails hub facing slightly toward Lantern Oak opening view!
      const sailsPivot = new THREE.Group();
      sailsPivot.position.set(0, b.height - 1.5, 4.62);
      const hub = new THREE.Mesh(track(new THREE.CylinderGeometry(0.55, 0.55, 2.65, 8)), darkWoodMat);
      hub.rotation.x = Math.PI / 2;
      hub.position.z = -0.85;
      sailsPivot.add(hub);

      const sailClothMat = getSolidMat('sail_cloth', 0xebe0c8, 0.6, { doubleSide: true, snowCap: false });
      const sparGeo = track(new THREE.BoxGeometry(0.32, 9.6, 0.22));
      const clothGeo = track(new THREE.BoxGeometry(1.85, 7.6, 0.08));
      const frameBarGeo = track(new THREE.BoxGeometry(1.95, 0.14, 0.14));

      for (let i = 0; i < 4; i++) {
        const arm = new THREE.Group();
        arm.rotation.z = (i * Math.PI) / 2;
        const spar = new THREE.Mesh(sparGeo, darkWoodMat);
        spar.position.y = 4.6;
        arm.add(spar);
        const cloth = new THREE.Mesh(clothGeo, sailClothMat);
        cloth.position.set(0.95, 5.2, 0.08);
        arm.add(cloth);
        for (let r = 0; r < 5; r++) {
          const bar = new THREE.Mesh(frameBarGeo, woodMat);
          bar.position.set(0.95, 2.2 + r * 1.45, 0.12);
          arm.add(bar);
        }
        sailsPivot.add(arm);
      }
      bg.add(sailsPivot);
      animated.windmillSails = sailsPivot;
      staticGroup.add(bg);
      return;
    }

    if (b.kind === 'fountain') {
      const basin = new THREE.Mesh(track(new THREE.CylinderGeometry(1.9, 2.1, 0.9, 8)), stoneMat);
      basin.position.y = 0.35;
      bg.add(basin);
      const waterDisk = new THREE.Mesh(
        track(new THREE.CircleGeometry(1.6, 12)),
        getSolidMat('fountain_water', 0x6298a4, 0.6, { snowCap: false }),
      );
      waterDisk.rotation.x = -Math.PI / 2;
      waterDisk.position.y = 0.813;
      const rim = new THREE.Mesh(track(new THREE.TorusGeometry(1.76, 0.17, 6, 16)), darkStoneMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.82;
      bg.add(rim);
      const rimStone = track(new THREE.BoxGeometry(0.36, 0.2, 0.68));
      for (let j = 0; j < 16; j++) {
        const angle = j * Math.PI / 8;
        const block = new THREE.Mesh(rimStone, stoneMat);
        block.rotation.y = -angle;
        block.position.set(Math.cos(angle) * 1.8, 0.95, Math.sin(angle) * 1.8);
        bg.add(block);
      }
      bg.add(waterDisk);
      const ped = new THREE.Mesh(track(new THREE.CylinderGeometry(0.32, 0.45, 1.5, 8)), darkStoneMat);
      ped.position.y = 1.1;
      bg.add(ped);
      const bowl = new THREE.Mesh(track(new THREE.CylinderGeometry(0.75, 0.28, 0.32, 8)), stoneMat);
      bowl.position.y = 1.65;
      bg.add(bowl);
      const jet = new THREE.Mesh(
        track(new THREE.ConeGeometry(0.45, 1.1, 8, 1, true)),
        getSolidMat('jet', 0xd8eff5, 0.9, { doubleSide: true, snowCap: false }),
      );
      jet.position.y = 1.9;
      jet.rotation.x = Math.PI;
      bg.add(jet);
      animated.fountainJet = jet;
      staticGroup.add(bg);
      return;
    }

    if (b.kind === 'jetty') {
      const deck = new THREE.Mesh(track(new THREE.BoxGeometry(b.width, 0.24, b.depth)), woodMat);
      deck.position.y = 0.12;
      bg.add(deck);
      const pileGeo = track(new THREE.CylinderGeometry(0.18, 0.2, 3.2, 7));
      for (let z = -b.depth * 0.45; z <= b.depth * 0.45; z += 3.6) {
        for (const sx of [-b.width * 0.42, b.width * 0.42]) {
          const p = new THREE.Mesh(pileGeo, darkWoodMat);
          p.position.set(sx, -1.0, z);
          bg.add(p);
        }
      }
      staticGroup.add(bg);
      return;
    }

    // Standard composite village building (plinth, plaster body, pitched roof, door, shutters, glowing windows, chimney)
    const wallMat = getSolidMat(`wall_${b.wallColor}`, b.wallColor, 0.36);
    const roofMat = getSolidMat(`roof_${b.roofColor}`, b.roofColor, 0.45);
    const shutterMat = getSolidMat(`shutter_${b.shutterColor}`, b.shutterColor, 0.65);

    detailBuilding(bg,b,{...trim,trim:shutterMat});
    // Deep stone plinth so buildings sit firmly into hillside slopes
    const plinth = new THREE.Mesh(track(new THREE.BoxGeometry(b.width + 0.32, 2.0, b.depth + 0.32)), stoneMat);
    plinth.position.y = -0.35;
    bg.add(plinth);

    const body = new THREE.Mesh(track(new THREE.BoxGeometry(b.width, b.height, b.depth)), wallMat);
    body.position.y = b.height * 0.5 + 0.4;
    bg.add(body);

    // Timber corner beams
    const cornerGeo = track(new THREE.BoxGeometry(0.24, b.height + 0.2, 0.24));
    for (const cx of [-b.width * 0.5, b.width * 0.5]) {
      for (const cz of [-b.depth * 0.5, b.depth * 0.5]) {
        const beam = new THREE.Mesh(cornerGeo, darkWoodMat);
        beam.position.set(cx, b.height * 0.5 + 0.4, cz);
        bg.add(beam);
      }
    }

    // Gable pitched roof with generous overhang, fascia edge trim, and timber ridge cap
    const rShape = new THREE.Shape();
    const rw = b.width * 0.6;
    rShape.moveTo(-rw, 0);
    rShape.lineTo(0, b.roofHeight);
    rShape.lineTo(rw, 0);
    rShape.closePath();
    const roofGeo = track(
      new THREE.ExtrudeGeometry(rShape, {
        depth: b.depth + 1.3,
        bevelEnabled: true,
        bevelThickness: 0.08,
        bevelSize: 0.06,
        bevelSegments: 1,
      }),
    );
    roofGeo.translate(0, 0, -(b.depth + 1.3) * 0.5);
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.position.y = b.height + 0.25;
    bg.add(roof);

    const ridgeCap = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 0.22, b.depth + 1.48)), darkWoodMat);
    ridgeCap.position.y = b.height + b.roofHeight + 0.32;
    bg.add(ridgeCap);

    // Front wooden door with rounded cottage arch surround & stone step
    const door = new THREE.Mesh(track(new THREE.BoxGeometry(1.18, 2.15, 0.22)), darkWoodMat);
    door.position.set(0, 1.48, b.depth * 0.5 + 0.04);
    bg.add(door);
    const doorArch = new THREE.Mesh(track(new THREE.TorusGeometry(0.62, 0.11, 6, 12, Math.PI)), stoneMat);
    doorArch.position.set(0, 2.48, b.depth * 0.5 + 0.09);
    bg.add(doorArch);

    const step = new THREE.Mesh(track(new THREE.BoxGeometry(1.9, 0.42, 0.95)), darkStoneMat);
    step.position.set(0, 0.45, b.depth * 0.5 + 0.42);
    bg.add(step);

    // Shuttered windows with wooden cross mullions & painted flower boxes!
    const winGeo = track(new THREE.BoxGeometry(0.94, 1.08, 0.16));
    const shutGeo = track(new THREE.BoxGeometry(0.32, 1.1, 0.18));
    const mulVGeo = track(new THREE.BoxGeometry(0.06, 1.08, 0.2));
    const mulHGeo = track(new THREE.BoxGeometry(0.96, 0.06, 0.2));
    const boxGeo = track(new THREE.BoxGeometry(1.06, 0.24, 0.34));
    const leafBoxMat = getSolidMat('box_leaf', 0x4b7740, 0.9, { snowCap: true });
    const bloomBoxMat = getSolidMat('box_bloom_'+(b.variant%2), b.variant % 2 === 0 ? 0xd96846 : 0xe9b64c, 1.2, { snowCap: false });
    const bloomDotGeo = track(new THREE.SphereGeometry(0.11, 6, 5));

    for (const sx of [-b.width * 0.28, b.width * 0.28]) {
      const w = new THREE.Mesh(winGeo, windowGlowMat);
      w.position.set(sx, 2.25, b.depth * 0.5 + 0.05);
      bg.add(w);
      const mv = new THREE.Mesh(mulVGeo, darkWoodMat);
      mv.position.set(sx, 2.25, b.depth * 0.5 + 0.07);
      bg.add(mv);
      const mh = new THREE.Mesh(mulHGeo, darkWoodMat);
      mh.position.set(sx, 2.25, b.depth * 0.5 + 0.07);
      bg.add(mh);

      for (const sh of [-0.62, 0.62]) {
        const s = new THREE.Mesh(shutGeo, shutterMat);
        s.position.set(sx + sh, 2.25, b.depth * 0.5 + 0.07);
        bg.add(s);
      }

      // Cozy window flower box
      const fbox = new THREE.Mesh(boxGeo, woodMat);
      fbox.position.set(sx, 1.62, b.depth * 0.5 + 0.2);
      bg.add(fbox);
      const fleaf = new THREE.Mesh(track(new THREE.BoxGeometry(0.96, 0.16, 0.26)), leafBoxMat);
      fleaf.position.set(sx, 1.78, b.depth * 0.5 + 0.21);
      bg.add(fleaf);
      for (const fx of [-0.28, 0, 0.28]) {
        const dot = new THREE.Mesh(bloomDotGeo, bloomBoxMat);
        dot.position.set(sx + fx, 1.88, b.depth * 0.5 + 0.24);
        bg.add(dot);
      }

      // Back window with mullion
      const wb = new THREE.Mesh(winGeo, windowGlowMat);
      wb.position.set(sx, 2.25, -b.depth * 0.5 - 0.05);
      bg.add(wb);
      const mvb = new THREE.Mesh(mulVGeo, darkWoodMat);
      mvb.position.set(sx, 2.25, -b.depth * 0.5 - 0.07);
      bg.add(mvb);
    }

    // Beveled chimney + crown cap + smoke plume origin
    if (b.hasChimney) {
      const chim = new THREE.Mesh(track(new THREE.BoxGeometry(0.95, 2.4, 0.95)), darkStoneMat);
      chim.position.set(b.width * 0.26, b.height + b.roofHeight * 0.72, -b.depth * 0.16);
      bg.add(chim);
      const chimCap = new THREE.Mesh(track(new THREE.BoxGeometry(1.18, 0.24, 1.18)), stoneMat);
      chimCap.position.set(b.width * 0.26, b.height + b.roofHeight * 0.72 + 1.24, -b.depth * 0.16);
      bg.add(chimCap);
      const smokePos = new THREE.Vector3(b.width * 0.26, b.height + b.roofHeight * 0.72 + 1.48, -b.depth * 0.16);
      smokePos.applyAxisAngle(new THREE.Vector3(0, 1, 0), b.yaw);
      smokePos.add(new THREE.Vector3(b.x, b.y, b.z));
      animated.smokeOrigins.push(smokePos);
    }

    // Market stall awning for bakery & shops
    if (b.hasStall) {
      const awnColor = b.kind === 'bakery' ? 0xb55336 : b.variant % 2 === 0 ? 0xd99b3c : 0x3b6e78;
      const awnMat = getSolidMat(`awn_${awnColor}`, awnColor, 0.7, { doubleSide: true });
      // Follow the pitch with alternating strips and a hanging scalloped hem.
      const stripe = b.width * 0.96 / 11;
      const cloth = track(new THREE.BoxGeometry(stripe, 0.10, 2.2));
      const hem = track(new THREE.CylinderGeometry(stripe * 0.5, stripe * 0.5, 0.06, 10));
      for (let i = -5; i <= 5; i++) {
        const mat = i % 2 ? awnMat : trim.plaster;
        const panel = new THREE.Mesh(cloth, mat);
        panel.position.set(i * stripe, 2.95, b.depth * 0.5 + 1.15);
        panel.rotation.x = 0.26;
        const edge = new THREE.Mesh(hem, mat);
        edge.rotation.x = Math.PI / 2;
        edge.position.set(i * stripe, 2.67, b.depth * 0.5 + 2.21);
        edge.scale.z = 0.65;
        bg.add(panel, edge);
      }
      for (const px of [-b.width * 0.34, b.width * 0.34]) {
        const post = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 2.7, 0.14)), darkWoodMat);
        post.position.set(px, 1.4, b.depth * 0.5 + 2.05);
        bg.add(post);
      }
    }

    // Wash line swaying in breeze!
    if (b.hasWashLine) {
      const pole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.1, 2.8, 6)), darkWoodMat);
      pole.position.set(b.width * 0.5 + 3.2, 1.4, 1.4);
      bg.add(pole);
      const clothColors = [0xebe4d4, 0x7699a8, 0xc77d61];
      for (let c = 0; c < 3; c++) {
        const cloth = new THREE.Mesh(
          track(new THREE.PlaneGeometry(0.68, 0.85)),
          getSolidMat(`cloth_${clothColors[c]}`, clothColors[c], 0.8, { doubleSide: true, snowCap: false }),
        );
        cloth.position.set(b.width * 0.5 + 0.85 + c * 0.9, 2.15, 0.75 + c * 0.24);
        cloth.userData.baseRotX = 0;
        cloth.userData.phase = c * 1.4 + b.variant;
        bg.add(cloth);
        animated.washCloths.push(cloth);
      }
    }

    staticGroup.add(bg);
  };

  world.buildings.forEach(buildBuilding);

  // 7. TERRACED CROP WALLS & HAYSTACKS AT RIBBON FIELDS
  world.terraces.forEach((t) => {
    const tg = new THREE.Group();
    tg.position.set(t.x, t.y, t.z);
    tg.rotation.y = t.yaw;
    const wall = new THREE.Mesh(track(new THREE.BoxGeometry(t.length, t.height + 1.0, 0.9)), stoneMat);
    wall.position.y = (t.height - 1.0) * 0.5;
    tg.add(wall);
    staticGroup.add(tg);
  });

  // Softly domed golden haystacks via LatheGeometry near Ribbon Fields
  const hayGeo = track(
    new THREE.LatheGeometry([
      new THREE.Vector2(1.75, 0.0),
      new THREE.Vector2(1.88, 0.55),
      new THREE.Vector2(1.62, 1.3),
      new THREE.Vector2(1.05, 1.9),
      new THREE.Vector2(0.35, 2.28),
      new THREE.Vector2(0.0, 2.38),
    ], 14),
  );
  const rfLm = world.landmarks.ribbon_fields;
  for (let i = 0; i < 4; i++) {
    const hx = rfLm.x - 24 + i * 16;
    const hz = rfLm.z + 24 + (i % 2) * 8;
    const hay = new THREE.Mesh(hayGeo, hayMat);
    hay.position.set(hx, world.terrainHeightAt(hx, hz) - 0.1, hz);
    staticGroup.add(hay);
  }

  // 8. SEATS / BENCHES / FALLEN LOG
  const buildSeat = (s: Seat) => {
    const sg = new THREE.Group();
    sg.position.set(s.x, s.y, s.z);
    sg.rotation.y = s.facingYaw;
    if (s.kind === 'log') {
      const log = new THREE.Mesh(track(new THREE.CylinderGeometry(0.32, 0.36, 2.4, 9)), barkMat);
      log.rotation.z = Math.PI / 2;
      log.position.y = 0.32;
      sg.add(log);
    } else {
      const seatPlank = new THREE.Mesh(track(new THREE.BoxGeometry(2.0, 0.1, 0.56)), woodMat);
      seatPlank.position.y = 0.48;
      sg.add(seatPlank);
      const slat = track(new THREE.BoxGeometry(2, 0.135, 0.08));
      for (let i = 0; i < 3; i++) {
        const back = new THREE.Mesh(slat, i === 1 ? darkWoodMat : woodMat);
        back.position.set(0, 0.65 + i * 0.17, -0.22 - i * 0.025);
        back.rotation.x = -0.15;
        sg.add(back);
      }
      const legGeo = track(new THREE.BoxGeometry(0.1, 0.52, 0.52));
      for (const lx of [-0.78, 0.78]) {
        const leg = new THREE.Mesh(legGeo, ironMat);
        leg.position.set(lx, 0.25, 0);
        const upright = new THREE.Mesh(track(new THREE.BoxGeometry(0.075, 0.62, 0.06)), ironMat);
        upright.position.set(lx, 0.73, -0.31);
        sg.add(leg, upright);
      }
    }
    staticGroup.add(sg);
  };
  world.seats.forEach(buildSeat);

  // 9. FENCES, BLUE WATER GATE, STONE WALLS & SIGNPOSTS
  world.fences.forEach((f) => {
    const dx = f.x2 - f.x1;
    const dz = f.z2 - f.z1;
    const len = Math.hypot(dx, dz);
    const yaw = Math.atan2(dx, dz);
    const midX = (f.x1 + f.x2) * 0.5;
    const midZ = (f.z1 + f.z2) * 0.5;
    const midY = (f.y1 + f.y2) * 0.5;

    const fg = new THREE.Group();
    fg.position.set(midX, midY, midZ);
    fg.rotation.y = yaw;

    if (f.kind === 'stone_wall') {
      const wall = new THREE.Mesh(track(new THREE.BoxGeometry(0.65, 1.05, len)), stoneMat);
      wall.position.y = 0.45;
      fg.add(wall);
    } else if (f.kind === 'blue_gate') {
      const postGeo = track(new THREE.BoxGeometry(0.22, 1.65, 0.22));
      for (const pz of [-len * 0.5, len * 0.5]) {
        const post = new THREE.Mesh(postGeo, blueGateMat);
        post.position.set(0, 0.8, pz);
        fg.add(post);
      }
      const bar = new THREE.Mesh(track(new THREE.BoxGeometry(0.12, 0.14, len)), blueGateMat);
      bar.position.y = 1.15;
      fg.add(bar);
      const bar2 = new THREE.Mesh(track(new THREE.BoxGeometry(0.12, 0.14, len)), blueGateMat);
      bar2.position.y = 0.65;
      fg.add(bar2);
    } else {
      const postGeo = track(new THREE.BoxGeometry(0.18, 1.25, 0.18));
      for (const pz of [-len * 0.5, len * 0.5]) {
        const post = new THREE.Mesh(postGeo, darkWoodMat);
        post.position.set(0, 0.58, pz);
        fg.add(post);
      }
      for (const ry of [0.55, 0.96]) {
        const rail = new THREE.Mesh(track(new THREE.BoxGeometry(0.09, 0.11, len + 0.15)), woodMat);
        rail.position.y = ry;
        fg.add(rail);
      }
    }
    fg.updateMatrix();
    fg.matrix.multiply(new THREE.Matrix4().makeShear(0, 0, 0, 0, 0, (f.y2 - f.y1) / len));
    fg.matrixAutoUpdate = false;
    staticGroup.add(fg);
  });

  const buildSignpost = (sp: Signpost) => {
    const sg = new THREE.Group();
    sg.position.set(sp.x, sp.y, sp.z);
    sg.rotation.y = sp.yaw;

    if (sp.motif === 'cairn') {
      // Stacked white guide stones leading uphill toward Northlight Ridge!
      for (let i = 0; i < 4; i++) {
        const r = 0.52 - i * 0.1;
        const st = new THREE.Mesh(track(new THREE.DodecahedronGeometry(r, 0)), cairnMat);
        st.scale.set(1.1, 0.58, 1.0);
        st.position.y = 0.25 + i * 0.38;
        sg.add(st);
      }
    } else {
      const post = new THREE.Mesh(track(new THREE.CylinderGeometry(0.09, 0.12, 2.5, 6)), darkWoodMat);
      post.position.y = 1.25;
      sg.add(post);
      const blade = new THREE.Mesh(track(new THREE.BoxGeometry(1.15, 0.28, 0.08)), woodMat);
      blade.position.set(0.45, 2.15, 0);
      sg.add(blade);
      if (sp.motif === 'pennant') {
        const pen = new THREE.Mesh(track(new THREE.ConeGeometry(0.28, 0.95, 3)), pennantMat);
        pen.rotation.z = -Math.PI / 2;
        pen.position.set(0.45, 2.55, 0);
        pen.userData.phase = sp.x * 0.2;
        sg.add(pen);
        animated.pennants.push(pen);
      } else {
        const badge = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 0.32, 0.12)), blueGateMat);
        badge.position.set(0, 2.55, 0);
        sg.add(badge);
      }
    }
    staticGroup.add(sg);
  };
  world.signposts.forEach(buildSignpost);

  // 10. HERO LEANING LANTERN OAK + HANGING WARM LANTERN!
  const heroOak = world.trees.find((t) => t.kind === 'hero_oak');
  const heroLeafData: Array<{ x: number; y: number; z: number; scale: number; isEdge: boolean; offset: number }> = [];
  if (heroOak) {
    const hg = new THREE.Group();
    hg.position.set(heroOak.x, heroOak.y, heroOak.z);

    // Sinuous leaning trunk arching gracefully over the path!
    const trunkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.8, 0),
      new THREE.Vector3(0.4, 2.2, -0.2),
      new THREE.Vector3(1.5, 5.2, -0.7),
      new THREE.Vector3(3.1, 7.6, -1.2),
      new THREE.Vector3(4.9, 9.2, -1.8),
    ]);
    const trunk = track(new THREE.TubeGeometry(trunkCurve, 24, 1, 14, false));
    // Flute the trunk along its length and taper the upper end into the crown.
    const vertices = trunk.getAttribute('position');
    for (let row = 0; row <= 24; row++) {
      const u = row / 24;
      const center = trunkCurve.getPointAt(u);
      for (let j = 0; j <= 14; j++) {
        const index = row * 15 + j;
        const radius = (1.06 - 0.82 * u + 0.24 * Math.exp(-14 * u)) *
          (1 + 0.09 * Math.sin(10 * Math.PI * j / 14 + u * 3));
        const point = new THREE.Vector3().fromBufferAttribute(vertices, index).lerp(center, 1 - radius);
        vertices.setXYZ(index, point.x, point.y, point.z);
      }
    }
    trunk.computeVertexNormals();
    hg.add(new THREE.Mesh(trunk, barkMat));
    for (let i = 0; i < 9; i++) {
      const a = i * Math.PI * 2 / 9;
      const root = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.55 * Math.cos(a) + 0.16, 1.4, 0.55 * Math.sin(a)),
        new THREE.Vector3(0.93 * Math.cos(a), 0.35, 0.93 * Math.sin(a)),
        new THREE.Vector3(1.58 * Math.cos(a + 0.25), -0.27, 1.58 * Math.sin(a + 0.25)),
      ]);
      hg.add(new THREE.Mesh(track(new THREE.TubeGeometry(root, 6, 0.215, 6)), barkMat));
    }

    // Primary reaching limbs
    const limbs: THREE.Vector3[][] = [
      [new THREE.Vector3(1.5, 5.2, -0.7), new THREE.Vector3(4.2, 5.8, 1.4), new THREE.Vector3(6.6, 5.4, 2.2)],
      [new THREE.Vector3(2.4, 6.6, -0.9), new THREE.Vector3(0.2, 8.2, 1.8), new THREE.Vector3(-2.4, 9.4, 2.5)],
      [new THREE.Vector3(3.1, 7.6, -1.2), new THREE.Vector3(5.6, 9.0, -3.6), new THREE.Vector3(7.4, 9.6, -4.8)],
      [new THREE.Vector3(1.8, 5.8, -0.8), new THREE.Vector3(-1.4, 7.1, -2.8), new THREE.Vector3(-3.5, 8.2, -3.8)],
    ];
    limbs.forEach((pts) => {
      const lc = new THREE.CatmullRomCurve3(pts);
      const branch = track(new THREE.TubeGeometry(lc, 10, 0.32, 6, false));
      const points = branch.getAttribute('position');
      for (let i = 0; i < points.count; i++) {
        const t = Math.floor(i / 7) / 10;
        const point = new THREE.Vector3().fromBufferAttribute(points, i).lerp(lc.getPointAt(t), t * 0.88);
        points.setXYZ(i, point.x, point.y, point.z);
      }
      branch.computeVertexNormals();
      hg.add(new THREE.Mesh(branch, barkMat));
    });

    // Hanging lantern on the overhanging bough framing the path!
    const lX = 4.4;
    const lY = 4.65;
    const lZ = 1.4;
    const chain = new THREE.Mesh(track(new THREE.CylinderGeometry(0.03, 0.03, 1.1, 5)), ironMat);
    chain.position.set(lX, lY + 0.65, lZ);
    hg.add(chain);
    const lHousing = new THREE.Mesh(track(new THREE.BoxGeometry(0.42, 0.56, 0.42)), lanternGlassMat);
    lHousing.position.set(lX, lY, lZ);
    hg.add(lHousing);
    const lanternFrame = track(new THREE.BoxGeometry(0.04, 0.58, 0.04));
    for (const dx of [-0.21, 0.21]) for (const dz of [-0.21, 0.21]) {
      const stile = new THREE.Mesh(lanternFrame, ironMat);
      stile.position.set(lX + dx, lY, lZ + dz);
      hg.add(stile);
    }
    const base = new THREE.Mesh(track(new THREE.BoxGeometry(0.51, 0.075, 0.51)), ironMat);
    base.position.set(lX, lY - 0.28, lZ);
    hg.add(base);
    const lCap = new THREE.Mesh(track(new THREE.ConeGeometry(0.36, 0.24, 4)), ironMat);
    lCap.position.set(lX, lY + 0.36, lZ);
    lCap.rotation.y = Math.PI / 4;
    hg.add(lCap);

    animated.hangingLanternPos.set(heroOak.x + lX, heroOak.y + lY, heroOak.z + lZ);

    // Rich clustered leaf dab anchors around hero oak branches
    const hRng = createStream(1, world.seed, 'hero_oak_leaves');
    const crownCenters = [
      new THREE.Vector3(4.9, 9.6, -1.8),
      new THREE.Vector3(6.2, 6.4, 2.0),
      new THREE.Vector3(-1.8, 9.2, 2.1),
      new THREE.Vector3(6.6, 9.6, -4.1),
      new THREE.Vector3(-2.6, 8.2, -3.2),
      new THREE.Vector3(2.8, 10.6, -0.5),
      new THREE.Vector3(1.2, 9.4, 0.4),
    ];
    crownCenters.forEach((cc) => {
      for (let i = 0; i < 34; i++) {
        const th = hRng.range(0, Math.PI * 2);
        const ph = hRng.range(-0.6, 0.9);
        const r = hRng.range(0.25, 2.04);
        heroLeafData.push({
          x: heroOak.x + cc.x + Math.cos(th) * Math.cos(ph) * r,
          y: heroOak.y + cc.y + Math.sin(ph) * r * 0.72,
          z: heroOak.z + cc.z + Math.sin(th) * Math.cos(ph) * r,
          scale: hRng.range(1.15, 2.35),
          isEdge: ph > 0.33 || (r > 1.65 && ph > 0),
          offset: hRng.next(),
        });
      }
    });

    staticGroup.add(hg);
  }

  // Merge all non-animated architectural, bridge, fence, signpost, seat, terrace, and hero-oak meshes by material
  const skipAnimated = new Set<THREE.Object3D>([
    ...animated.pennants,
    ...animated.washCloths,
  ]);
  if (animated.windmillSails) skipAnimated.add(animated.windmillSails);
  if (animated.fountainJet) skipAnimated.add(animated.fountainJet);
  const batchedStatic = batchStaticMeshesByMaterial(staticGroup, skipAnimated, track);
  group.add(batchedStatic);

  // 11. INSTANCED SCULPTED BRANCHING TREE TRUNKS & ROCKS (zero naked straight cone sticks!)
  const otherTrees = world.trees.filter((t) => t.kind !== 'hero_oak');
  const orchardTrees = otherTrees.filter(t => t.kind === 'orchard');
  const orchardTrunks = woodlandSkeleton(orchardTrees, barkMat, track);
  group.add(orchardTrunks);
  const darkTrees = otherTrees.filter(t => t.kind !== 'birch' && t.kind !== 'orchard');
  const birchTrees = otherTrees.filter((t) => t.kind === 'birch');

  const dummy = new THREE.Object3D();
  // Separate groves share a bark material but have independent frustum bounds.
  // Only the orchard needs a single toggle for the GLB swap.
  function addGroves(trees: typeof otherTrees, bark: THREE.Material) {
    const chunks = new Map<string, typeof otherTrees>();
    for (const tree of trees) {
      const key = Math.floor(tree.x / 108) + ',' + Math.floor(tree.z / 108);
      if (!chunks.has(key)) chunks.set(key, []);
      chunks.get(key)!.push(tree);
    }
    for (const chunk of chunks.values()) group.add(woodlandSkeleton(chunk, bark, track));
  }
  addGroves(darkTrees, barkMat);
  addGroves(birchTrees, birchBarkMat);

  // Soft contact shadow discs under trees
  const shadowMat = track(
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.58,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );
  const shadowGeo = track(new THREE.PlaneGeometry(1, 1));
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowIm = track(new THREE.InstancedMesh(shadowGeo, shadowMat, world.trees.length));
  world.trees.forEach((t, idx) => {
    dummy.position.set(t.x, t.y + 0.08, t.z);
    dummy.rotation.set(0, t.yaw, 0);
    const s = t.crownRadius * 2.1;
    dummy.scale.set(s, 1, s);
    dummy.updateMatrix();
    shadowIm.setMatrixAt(idx, dummy.matrix);
  });
  shadowIm.instanceMatrix.needsUpdate = true;
  shadowIm.computeBoundingSphere();
  group.add(shadowIm);

  // Instanced moss-capped faceted alpine granite boulders & river stones!
  const rockGeo = track(buildFacetedBoulderGeo(world.seed + 303));
  const rockIm = track(new THREE.InstancedMesh(rockGeo, mossyRockMat, world.rocks.length));
  world.rocks.forEach((r, idx) => {
    dummy.position.set(r.x, r.y + r.scaleY * 0.16, r.z);
    dummy.rotation.set(0.06, r.yaw, 0.05);
    dummy.scale.set(r.scaleX * 1.18, r.scaleY * 0.92, r.scaleZ * 1.14);
    dummy.updateMatrix();
    rockIm.setMatrixAt(idx, dummy.matrix);
  });
  rockIm.instanceMatrix.needsUpdate = true;
  rockIm.computeBoundingSphere();
  group.add(rockIm);

  // 12. INSTANCED OIL-PAINT FOLIAGE DAB CANOPY (All trees including Hero Oak!)
  const fRng = createStream(1, world.seed, 'foliage_dabs');
  const foliageRecords: FoliageInstanceRecord[] = [];
  const foliageMatrixData: number[] = [];
  const crownNormals: number[] = [];

  const pushDab = (
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    kind: 0 | 1 | 2,
    colorSlot: 0 | 1 | 2 | 3,
    treeColorOffset: number,
    seasonOffset: number,
    nx = 0, ny = 1, nz = 0,
  ) => {
    crownNormals.push(nx, ny, nz);
    dummy.position.set(x, y, z);
    dummy.rotation.set(fRng.range(-0.55, 0.55), fRng.range(0, Math.PI * 2), fRng.range(-0.45, 0.45));
    dummy.scale.set(sx, sy, 1);
    dummy.updateMatrix();
    pushMatrix(foliageMatrixData, dummy.matrix);
    // Individual dabs turn and drop on different days on the same tree.
    const drop = (0.95 * fRng.next() + 0.05 * seasonOffset);
    foliageRecords.push({ kind, colorSlot, treeColorOffset, seasonOffset:drop });
  };

  heroLeafData.forEach((d) => {
    const slot: 0 | 1 | 2 = d.isEdge ? 2 : d.offset > 0.45 ? 1 : 0;
    pushDab(d.x, d.y, d.z, d.scale * 1.32, d.scale, 0, slot, 0.65, d.offset,
      d.x - heroOak!.x - 3, d.y - heroOak!.y - 7, d.z - heroOak!.z + 1);
  });

  // Tiered whorled alpine spruce/pine needle boughs (Pure Nature 2 iconic silhouettes!)
  const pineBoughGeo = track(buildPineBoughGeo());
  const pineBoughMat = track(createPineBoughMaterial(textures.pineBough, uniforms));
  const pineBoughMatrixData: number[] = [];
  const pineBoughMeta: Array<{ u: number; offset: number }> = [];

  const pushPineBough = (
    x: number,
    y: number,
    z: number,
    yaw: number,
    droop: number,
    scale: number,
    uHeight: number,
    colorOffset: number,
  ) => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(droop, yaw, 0, 'YXZ');
    dummy.scale.set(scale, scale * 1.05, scale);
    dummy.updateMatrix();
    pushMatrix(pineBoughMatrixData, dummy.matrix);
    pineBoughMeta.push({ u: uHeight, offset: colorOffset });
  };

  otherTrees.forEach((t) => {
    if (t.kind === 'spruce') {
      // Lush dense towering conifer whorls with full drooping evergreen needle boughs!
      const whorls = 11;
      for (let w = 0; w < whorls; w++) {
        const u = w / (whorls - 1); // 0 bottom -> 1 crown apex
        const y = t.y + t.height * (0.23 + u * 0.70);
        const branchCount = w === whorls - 1 ? 4 : w > whorls - 3 ? 5 : 6;
        const whorlScale = (1.43 - u * 0.96) * Math.max(0.8, t.scale);
        const droop = 0.08 + (1 - u) * 0.30;
        const baseYaw = w * 0.92 + t.yaw;
        for (let b = 0; b < branchCount; b++) {
          const ang = baseYaw + (b / branchCount) * Math.PI * 2 + fRng.range(-0.14, 0.14);
          pushPineBough(
            t.x + t.leanX * (y-t.y),
            y + fRng.range(-0.2, 0.2),
            t.z + t.leanZ * (y-t.y),
            ang,
            droop,
            whorlScale * fRng.range(0.92, 1.15),
            u,
            t.colorOffset,
          );
        }
      }
    } else {
      // Follow the same forks as woodlandSkeleton, with a higher central tuft.
      const orchard = t.kind === 'orchard';
      const forks = t.kind === 'birch' ? 4 : 5 + Math.floor(t.colorOffset * 3);
      const dabs = orchard ? 22 : 64;
      for (let i = 0; i < dabs; i++) {
        const fork = i % (forks + 2);
        const top = fork >= forks;
        const angle = t.yaw + fork * 2.4;
        const reach = top ? 0.16 : 0.62;
        const spread = fRng.range(0.06, 0.36);
        const theta = fRng.range(0, Math.PI * 2);
        const lift = fRng.range(-0.26, 0.31);
        const x = Math.cos(angle + 0.22) * reach + Math.cos(theta) * spread;
        const z = Math.sin(angle + 0.22) * reach + Math.sin(theta) * spread;
        const height = top ? 0.84 : 0.69 + 0.065 * Math.cos(2 * angle);
        const lit = lift + (top ? 0.15 : 0);
        const slot = orchard && i % 3 === 0 ? 3 : lit > 0.19 ? 2 : lit > -0.06 ? 1 : 0;
        pushDab(
          t.x + x * t.crownRadius + t.leanX * t.height * height,
          t.y + height * t.height + lift * t.crownRadius,
          t.z + z * t.crownRadius + t.leanZ * t.height * height,
          fRng.range(2.1, 3.8) * t.scale, fRng.range(1.45, 2.65) * t.scale,
          orchard ? 2 : 0, slot, t.colorOffset, t.seasonOffset,
          x, 0.32 + lit * 2.2, z,
        );
      }
    }
  });

  // Distant alpine foothill pine treeline marching up the lower mountain skirts!
  const treeRingCount = 125;
  const ringPineTrunkData: number[] = [];
  for (let i = 0; i < treeRingCount; i++) {
    const ang = (i / treeRingCount) * Math.PI * 2 + fRng.range(-0.04, 0.04);
    const rad = fRng.range(323, 346);
    const tx = Math.cos(ang) * rad;
    const tz = Math.sin(ang) * rad;
    // Distant proxies belong beyond the navigable trails.
    if (world.riverInfoAt(tx, tz).distToEdge < 14 || world.roadInfoAt(tx,tz).factor > 0) continue;
    const ty = world.terrainHeightAt(tx, tz);
    const th = fRng.range(13, 24);
    dummy.position.set(tx, ty - 0.5, tz);
    dummy.rotation.set(0, fRng.range(0, 6.28), 0);
    dummy.scale.set(0.75, th * 0.96, 0.75);
    dummy.updateMatrix();
    pushMatrix(ringPineTrunkData, dummy.matrix);

    const whorls = 7;
    for (let w = 0; w < whorls; w++) {
      const u = w / (whorls - 1);
      const y = ty + th * (0.24 + u * 0.68);
      const wScale = (2.6 - u * 1.55) * (th / 16);
      for (let b = 0; b < 3; b++) {
        pushPineBough(tx, y, tz, w * 1.1 + b * 2.094, 0.14 + (1 - u) * 0.25, wScale, u, fRng.next());
      }
    }
  }
  const ringPineTrunkCount = ringPineTrunkData.length / 16;
  if (ringPineTrunkCount > 0) {
    const trunkGeo = track(new THREE.CylinderGeometry(0.18, 0.85, 1, 6).translate(0,0.5,0));
    const ringTrunkIm = track(new THREE.InstancedMesh(trunkGeo, barkMat, ringPineTrunkCount));
    writeMatrices(ringTrunkIm, ringPineTrunkData);
    ringTrunkIm.computeBoundingSphere();
    group.add(ringTrunkIm);
  }

  let pineBoughIm: THREE.InstancedMesh | null = null;
  const pineBoughCount = pineBoughMatrixData.length / 16;
  if (pineBoughCount > 0) {
    pineBoughIm = track(new THREE.InstancedMesh(pineBoughGeo, pineBoughMat, pineBoughCount));
    writeMatrices(pineBoughIm, pineBoughMatrixData);
    pineBoughIm.computeBoundingSphere();
    group.add(pineBoughIm);
  }

  const foliageGeo = track(new THREE.PlaneGeometry(1, 1));
  const seasonOffsetArr = new Float32Array(foliageRecords.length);
  const kindArr = new Float32Array(foliageRecords.length);
  foliageRecords.forEach((rec, i) => {
    seasonOffsetArr[i] = rec.seasonOffset;
    kindArr[i] = rec.kind;
  });
  foliageGeo.setAttribute('aSeasonOffset', new THREE.InstancedBufferAttribute(seasonOffsetArr, 1));
  foliageGeo.setAttribute('aCrownNormal', new THREE.InstancedBufferAttribute(new Float32Array(crownNormals), 3));
  foliageGeo.setAttribute('aKind', new THREE.InstancedBufferAttribute(kindArr, 1));

  // CRITICAL: drawLeafDab is canvas top-right -> WebGL UV cell (2, 1) with flipY=true!
  const foliageMat = track(createFoliageStrokeMaterial(textures.atlas, uniforms, 2, 1));
  const foliageCount = foliageMatrixData.length / 16;
  const foliageIm = track(new THREE.InstancedMesh(foliageGeo, foliageMat, Math.max(1, foliageCount)));
  if (foliageCount > 0) {
    writeMatrices(foliageIm, foliageMatrixData);
  } else {
    foliageIm.count = 0;
  }
  foliageIm.computeBoundingSphere();
  group.add(foliageIm);

  // 13. LUSH 3D CROSSED GRASS TUFTS, REEDS, CROPS & MEADOW WILDFLOWERS
  const square = world.landmarks.mill_green;
  const inSquare = (x:number,z:number) => Math.hypot(x-square.x,z-square.z)<12;
  const gRng = createStream(1, world.seed, 'grass_strokes');
  const targetGrass = 44000;
  // Keep nearby vegetation readable around the traveler while retaining full distant meadow density.
  const openingGrassScale = (x: number, z: number) => {
    const distance = Math.hypot(x - world.spawn.x, z - world.spawn.z);
    return 0.72 + Math.min(1, Math.max(0, (distance - 8) / 28)) * 0.28;
  };
  interface GrassRec {
    isCrop: boolean;
    cropSlot: 0 | 1 | 2;
    isReed: boolean;
    tint: number;
  }
  const grassRecs: GrassRec[] = [];
  const grassMatrixData: number[] = [];
  const grassGeo = track(buildCrossedGrassTuft());

  const flowerMatrixData: number[] = [];
  const flowerColors: number[] = [];
  const flowerPalette = [0xf2cf5c, 0xdf7150, 0x6b93cf, 0xf6efe1, 0xe8a44d];

  const addGrassAround = (cx: number, cz: number, rad: number, count: number, isReed = false, flowers = 0.08) => {
    for (let i = 0; i < count; i++) {
      const a = gRng.range(0, Math.PI * 2);
      const r = Math.sqrt(gRng.next()) * rad;
      const x = cx + Math.cos(a) * r;
      const z = cz + Math.sin(a) * r;
      if (inSquare(x,z) || world.roadInfoAt(x, z).factor > 0.25) continue;
      if (!isReed && world.riverInfoAt(x, z).distToEdge < 0.8) continue;
      const y = world.terrainHeightAt(x, z);
      const proximityScale = openingGrassScale(x, z);
      const s = (isReed ? gRng.range(1.05, 1.65) : gRng.range(0.6, 1.38)) * proximityScale;
      const sy = isReed ? s * 1.35 : s * gRng.range(0.18, 0.4);
      dummy.position.set(x, y - 0.08, z);
      dummy.rotation.set(0, gRng.range(0, Math.PI * 2), gRng.range(-0.14, 0.14));
      dummy.scale.set(s, sy, s);
      dummy.updateMatrix();
      pushMatrix(grassMatrixData, dummy.matrix);
      grassRecs.push({ isCrop: false, cropSlot: 0, isReed, tint: gRng.next() });

      if (!isReed && gRng.next() < flowers) {
        dummy.position.set(x + gRng.range(-0.28, 0.28), y + sy * 0.56, z + gRng.range(-0.28, 0.28));
        dummy.rotation.set(gRng.range(-0.35, 0.35), gRng.range(0, Math.PI * 2), gRng.range(-0.35, 0.35));
        const fs = gRng.range(0.22, 0.38);
        dummy.scale.set(fs, fs, fs);
        dummy.updateMatrix();
        pushMatrix(flowerMatrixData, dummy.matrix);
        flowerColors.push(flowerPalette[Math.floor(gRng.next() * flowerPalette.length)]);
      }
    }
  };

  // Extra-lush meadows framing spawn, BOTH bridge approaches, Mill Green, Reedwater, Copper Wood & ridges
  addGrassAround(world.spawn.x, world.spawn.z, 54, 3400, false, 0.09);
  addGrassAround(world.bridges[0].x, world.bridges[0].z, 62, 2600, false, 0.08);
  if (world.bridges[1]) {
    addGrassAround(world.bridges[1].x, world.bridges[1].z, 64, 2800, false, 0.09);
  }
  addGrassAround(world.landmarks.mill_green.x, world.landmarks.mill_green.z, 68, 2600, false, 0.08);
  addGrassAround(world.landmarks.copper_wood.x, world.landmarks.copper_wood.z, 64, 2100, false, 0.06);
  addGrassAround(world.landmarks.lantern_oak.x, world.landmarks.lantern_oak.z, 56, 1800, false, 0.07);
  addGrassAround(world.landmarks.ribbon_fields.x, world.landmarks.ribbon_fields.z, 64, 1800, false, 0.08);
  addGrassAround(world.landmarks.northlight_ridge.x, world.landmarks.northlight_ridge.z, 62, 1600, false, 0.05);
  addGrassAround(world.pond.x, world.pond.z, 52, 1800, false, 0.08);

  // Bunched wildflowers along sunny field margins. Keep the center line clear.
  for (const road of world.roads) {
    if (road.kind === 'foot') continue;
    for (const p of road.points) {
      if (gRng.next() > 0.26) continue;
      const side = gRng.sign() * (p.width*0.5 + gRng.range(1.7,3.7));
      addGrassAround(p.x + p.tz*side,p.z-p.tx*side,2.2,14,false,0.36);
    }
  }

  // Lush riverbank tufts lining both banks of the river
  for (let i = 0; i < world.river.length; i++) {
    const rs = world.river[i];
    const px = -rs.dirZ;
    const pz = rs.dirX;
    for (const side of [-1, 1]) {
      const dist = rs.halfWidth + gRng.range(0.5, 5.2);
      const x = rs.x + px * side * dist;
      const z = rs.z + pz * side * dist;
      if (world.roadInfoAt(x, z).factor > 0.3) continue;
      const y = world.terrainHeightAt(x, z);
      const s = gRng.range(0.82, 1.38) * openingGrassScale(x, z);
      dummy.position.set(x, y - 0.08, z);
      dummy.rotation.set(0, gRng.range(0, Math.PI * 2), gRng.range(-0.1, 0.1));
      dummy.scale.set(s, s * gRng.range(1.05, 1.48), s);
      dummy.updateMatrix();
      pushMatrix(grassMatrixData, dummy.matrix);
      grassRecs.push({ isCrop: false, cropSlot: 0, isReed: true, tint: gRng.next() });
    }
  }

  // Cattail / reed rim around Reedwater pond!
  for (let i = 0; i < 240; i++) {
    const a = (i / 240) * Math.PI * 2 + gRng.range(-0.08, 0.08);
    const rx = world.pond.x + Math.cos(a) * (world.pond.radiusX + gRng.range(-1.2, 2.8));
    const rz = world.pond.z + Math.sin(a) * (world.pond.radiusZ + gRng.range(-1.2, 2.8));
    const ry = world.terrainHeightAt(rx, rz);
    dummy.position.set(rx, Math.max(ry, world.pond.waterY - 0.3), rz);
    dummy.rotation.set(0, gRng.range(0, Math.PI * 2), gRng.range(-0.1, 0.1));
    const reedScale = openingGrassScale(rx, rz);
    dummy.scale.set(1.0 * reedScale, gRng.range(1.35, 2.05) * reedScale, 1.0 * reedScale);
    dummy.updateMatrix();
    pushMatrix(grassMatrixData, dummy.matrix);
    grassRecs.push({ isCrop: false, cropSlot: 0, isReed: true, tint: gRng.next() });
  }

  // Ribbon Fields bright crop bands!
  world.terraces.forEach((t) => {
    const slot = t.cropKind === 'lavender' ? 2 : t.cropKind === 'blossom' ? 1 : 0;
    for (let i = 0; i < Math.ceil(t.length * 5.2); i++) {
      const localX = gRng.range(-t.length * 0.45, t.length * 0.45);
      const localZ = gRng.range(1.4, 7.2);
      const cosY = Math.cos(t.yaw);
      const sinY = Math.sin(t.yaw);
      const wx = t.x + localX * cosY + localZ * sinY;
      const wz = t.z - localX * sinY + localZ * cosY;
      if (world.roadInfoAt(wx, wz).factor > 0.35) continue;
      dummy.position.set(wx, world.terrainHeightAt(wx, wz) - 0.06, wz);
      dummy.rotation.set(0, gRng.range(0, Math.PI * 2), 0);
      dummy.scale.set(1.15, gRng.range(0.88, 1.38), 1.15);
      dummy.updateMatrix();
      pushMatrix(grassMatrixData, dummy.matrix);
      grassRecs.push({ isCrop: true, cropSlot: slot, isReed: false, tint: gRng.next() });
    }
  });

  // Scatter remaining lush valley meadow strokes across the whole basin & hills
  let scatterAttempts = 0;
  const maxScatterAttempts = targetGrass * 4;
  while (grassRecs.length < targetGrass && scatterAttempts < maxScatterAttempts) {
    scatterAttempts++;
    const x = gRng.range(-235, 245);
    const z = gRng.range(-235, 215);
    if (inSquare(x,z) || world.roadInfoAt(x, z).factor > 0.25) continue;
    if (world.riverInfoAt(x, z).distToEdge < 0.85) continue;
    const s = gRng.range(0.78, 1.42) * openingGrassScale(x, z);
    const sy = s * gRng.range(0.24, 0.5);
    const y = world.terrainHeightAt(x, z);
    dummy.position.set(x, y - 0.08, z);
    dummy.rotation.set(0, gRng.range(0, Math.PI * 2), gRng.range(-0.12, 0.12));
    dummy.scale.set(s, sy, s);
    dummy.updateMatrix();
    pushMatrix(grassMatrixData, dummy.matrix);
    grassRecs.push({ isCrop: false, cropSlot: 0, isReed: false, tint: gRng.next() });

    if (gRng.next() < 0.04) {
      dummy.position.set(x, y + sy * 0.56, z);
      dummy.rotation.set(gRng.range(-0.35, 0.35), gRng.range(0, Math.PI * 2), gRng.range(-0.35, 0.35));
      const fs = gRng.range(0.22, 0.38);
      dummy.scale.set(fs, fs, fs);
      dummy.updateMatrix();
      pushMatrix(flowerMatrixData, dummy.matrix);
      flowerColors.push(flowerPalette[Math.floor(gRng.next() * flowerPalette.length)]);
    }
  }

  const grassMat = track(createGrassStrokeMaterial(textures.atlas, uniforms, layers));
  const meadow = track(buildMeadow(group, grassGeo, grassMat, grassMatrixData));
  const vegetation = track(buildVegetation(group, world, uniforms, grassRecs, grassMatrixData, layers, visible => {
    orchardTrunks.visible = visible;
    const matrix = new THREE.Matrix4();
    foliageRecords.forEach((rec,i) => {
      if (rec.kind !== 2) return;
      matrix.fromArray(foliageMatrixData, i*16);
      if (!visible) matrix.makeScale(0,0,0);
      foliageIm.setMatrixAt(i,matrix);
    });
    foliageIm.instanceMatrix.needsUpdate = true;
  }));
  const blades = track(buildGrass(group, world, terrainGeo, layers, uniforms));

  let flowerIm: THREE.InstancedMesh | null = null;
  const flowerMaxCount = flowerColors.length;
  if (flowerMaxCount > 0) {
    const flowerGeo = track(new THREE.PlaneGeometry(1, 1));
    const flowerMat = track(createWildflowerMaterial(textures.softParticle, uniforms));
    flowerIm = track(new THREE.InstancedMesh(flowerGeo, flowerMat, flowerMaxCount));
    writeMatrices(flowerIm, flowerMatrixData);
    const fc = new THREE.Color();
    for (let i = 0; i < flowerMaxCount; i++) {
      fc.setHex(flowerColors[i]);
      flowerIm.setColorAt(i, fc);
    }
    if (flowerIm.instanceColor) flowerIm.instanceColor.needsUpdate = true;
    flowerIm.computeBoundingSphere();
    group.add(flowerIm);
  }

  // 14. TALL ALPINE LUPINE FLOWER SPIKES & ARCHED FOREST FERNS (Pure Nature 2 ground detail!)
  const lupineMatrixData: number[] = [];
  const lupineColors: number[] = [];
  const lupinePalette = [0xdd679d, 0xac6cd8, 0x8359ce, 0x536cc9, 0xe28bb8, 0xefe5cf];
  const lupineRng = createStream(1, world.seed, 'alpine_lupines');
  const addLupineDrift = (cx: number, cz: number, rad: number, clusters: number) => {
    for (let c = 0; c < clusters; c++) {
      const ca = lupineRng.range(0, Math.PI * 2);
      const cr = Math.sqrt(lupineRng.next()) * rad;
      const dx = cx + Math.cos(ca) * cr;
      const dz = cz + Math.sin(ca) * cr;
      if (world.roadInfoAt(dx, dz).factor > 0.25 || world.riverInfoAt(dx, dz).distToEdge < 0.7) continue;
      const driftCol = lupinePalette[Math.floor(lupineRng.next() * lupinePalette.length)];
      const stalks = 3 + Math.floor(lupineRng.next() * 4);
      for (let s = 0; s < stalks; s++) {
        const lx = dx + lupineRng.range(-1.4, 1.4);
        const lz = dz + lupineRng.range(-1.4, 1.4);
        if (inSquare(lx,lz) || world.roadInfoAt(lx, lz).factor > 0.25 || world.riverInfoAt(lx, lz).distToEdge < 0.6) continue;
        const ly = world.terrainHeightAt(lx, lz);
        const sc = lupineRng.range(0.65, 1.22);
        dummy.position.set(lx, ly - 0.08, lz);
        dummy.rotation.set(lupineRng.range(-0.1, 0.1), lupineRng.range(0, 6.28), lupineRng.range(-0.1, 0.1));
        dummy.scale.set(sc, sc * lupineRng.range(0.88, 1.25), sc);
        dummy.updateMatrix();
        pushMatrix(lupineMatrixData, dummy.matrix);
        lupineColors.push(driftCol);
      }
    }
  };
  addLupineDrift(world.spawn.x, world.spawn.z, 46, 36);
  addLupineDrift(world.bridges[0].x, world.bridges[0].z, 48, 38);
  if (world.bridges[1]) addLupineDrift(world.bridges[1].x, world.bridges[1].z, 48, 40);
  addLupineDrift(world.pond.x, world.pond.z, 42, 42);
  addLupineDrift(world.landmarks.mill_green.x, world.landmarks.mill_green.z, 54, 30);
  addLupineDrift(world.landmarks.ribbon_fields.x, world.landmarks.ribbon_fields.z, 54, 32);

  let lupineIm: THREE.InstancedMesh | null = null;
  const lupineMaxCount = lupineColors.length;
  if (lupineMaxCount > 0) {
    const lupineGeo = track(buildLupineSpikeGeo());
    const lupineMat = track(createLupineMaterial(textures.lupineSpike, uniforms));
    lupineIm = track(new THREE.InstancedMesh(lupineGeo, lupineMat, lupineMaxCount));
    writeMatrices(lupineIm, lupineMatrixData);
    const lc = new THREE.Color();
    for (let i = 0; i < lupineMaxCount; i++) {
      lc.setHex(lupineColors[i]);
      lupineIm.setColorAt(i, lc);
    }
    if (lupineIm.instanceColor) lupineIm.instanceColor.needsUpdate = true;
    lupineIm.computeBoundingSphere();
    group.add(lupineIm);
  }

  // Arched alpine ferns nestled beneath pine groves, boulders & riverbanks
  const fernMatrixData: number[] = [];
  const fernRecs: number[] = [];
  const fernRng = createStream(1, world.seed, 'alpine_ferns');
  otherTrees.forEach((t, idx) => {
    if (t.kind !== 'spruce' && idx % 3 !== 0) return;
    const count = t.kind === 'spruce' ? 3 : 2;
    for (let k = 0; k < count; k++) {
      const fa = fernRng.range(0, 6.28);
      const fr = fernRng.range(1.2, 4.4);
      const fx = t.x + Math.cos(fa) * fr;
      const fz = t.z + Math.sin(fa) * fr;
      if (world.roadInfoAt(fx, fz).factor > 0.25 || world.riverInfoAt(fx, fz).distToEdge < 0.7) continue;
      const sc = fernRng.range(0.75, 1.38);
      dummy.position.set(fx, world.terrainHeightAt(fx, fz) - 0.06, fz);
      dummy.rotation.set(0, fernRng.range(0, 6.28), 0);
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      pushMatrix(fernMatrixData, dummy.matrix);
      fernRecs.push(fernRng.next());
    }
  });
  world.rocks.forEach((r, idx) => {
    if (idx % 2 !== 0) return;
    const fa = fernRng.range(0, 6.28);
    const fx = r.x + Math.cos(fa) * (Math.max(r.scaleX, r.scaleZ) + 0.55);
    const fz = r.z + Math.sin(fa) * (Math.max(r.scaleX, r.scaleZ) + 0.55);
    if (world.roadInfoAt(fx, fz).factor > 0.25 || world.riverInfoAt(fx, fz).distToEdge < 0.6) return;
    const sc = fernRng.range(0.78, 1.25);
    dummy.position.set(fx, world.terrainHeightAt(fx, fz) - 0.06, fz);
    dummy.rotation.set(0, fernRng.range(0, 6.28), 0);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    pushMatrix(fernMatrixData, dummy.matrix);
    fernRecs.push(fernRng.next());
  });

  let fernIm: THREE.InstancedMesh | null = null;
  const fernMaxCount = fernRecs.length;
  if (fernMaxCount > 0) {
    const fernGeo = track(buildFernClumpGeo());
    const fernMat = track(createFernMaterial(textures.fernFrond, uniforms));
    fernIm = track(new THREE.InstancedMesh(fernGeo, fernMat, fernMaxCount));
    writeMatrices(fernIm, fernMatrixData);
    fernIm.computeBoundingSphere();
    group.add(fernIm);
  }

  // Reusable color updater so switching seasons NEVER recreates geometry!
  const tempColor = new THREE.Color();
  const reedDryColor = new THREE.Color('#7a6a44');
  const realm = track(dreamRealm(group, world, uniforms, textures.brushGrain));
  const updateSeasonColors = (season: Season) => {
    realm.season(season);
    vegetation.season(season);
    lilyMat.visible = season !== 'winter';
    lilyBloomMat.visible = season === 'spring' || season === 'summer';
    const pal = SEASON_PALETTES[season];
    uniforms.uGrassDark.value.copy(pal.grassDark);
    uniforms.uGrassMid.value.copy(pal.grassMid);
    uniforms.uGrassLight.value.copy(pal.grassLight);
    uniforms.uRoadMid.value.copy(pal.roadMid);
    uniforms.uRoadTrack.value.copy(pal.roadTrack);
    uniforms.uWaterDeep.value.copy(pal.waterDeep);
    uniforms.uWaterShallow.value.copy(pal.waterShallow);
    uniforms.uSnowFactor.value = pal.snowFactor;
    uniforms.uLeafLoss.value = pal.leafLoss;

    foliageRecords.forEach((rec, i) => {
      if (rec.kind === 1) {
        tempColor.copy(pal.spruceDark).lerp(pal.spruceLight, rec.colorSlot === 1 ? 0.85 : rec.treeColorOffset * 0.45);
      } else if (rec.kind === 2) {
        tempColor.copy(rec.colorSlot === 3 ? pal.blossom : pal.leafA).lerp(pal.leafB, rec.treeColorOffset * 0.36);
        if (season === 'spring' && rec.colorSlot !== 0) tempColor.lerp(pal.blossom, 0.78);
      } else {
        // Sculpted crown shading: cool deep interior (slot 0), midtone (slot 1), warm sunlit crown rim (slot 2)
        if (rec.colorSlot === 2) {
          tempColor.copy(pal.leafC).lerp(pal.leafB, season === 'spring' && rec.treeColorOffset < 0.68 ? 0.94 : 0.22);
        } else if (rec.colorSlot === 1) {
          tempColor.copy(pal.leafA).lerp(pal.leafB, 0.72 + rec.treeColorOffset * 0.25);
        } else {
          tempColor.copy(pal.leafA).multiplyScalar(0.76);
        }
      }
      // Subtle per-stroke hue variation
      if (season === 'autumn') tempColor.offsetHSL((rec.treeColorOffset - 0.56) * 0.095, 0.045, 0);
      tempColor.offsetHSL((rec.seasonOffset - 0.5) * 0.035, 0, (rec.treeColorOffset - 0.5) * 0.07);
      foliageIm.setColorAt(i, tempColor);
    });
    if (foliageIm.instanceColor) foliageIm.instanceColor.needsUpdate = true;

    if (pineBoughIm) {
      pineBoughMeta.forEach((meta, i) => {
        tempColor.copy(pal.spruceDark).lerp(pal.spruceLight, meta.u * 0.78 + meta.offset * 0.22);
        tempColor.offsetHSL((meta.offset - 0.5) * 0.03, 0, (meta.u - 0.5) * 0.08);
        pineBoughIm!.setColorAt(i, tempColor);
      });
      if (pineBoughIm.instanceColor) pineBoughIm.instanceColor.needsUpdate = true;
    }

    if (fernIm) {
      fernRecs.forEach((t, i) => {
        tempColor.copy(pal.spruceLight).lerp(pal.grassLight, 0.35 + t * 0.4);
        fernIm!.setColorAt(i, tempColor);
      });
      if (fernIm.instanceColor) fernIm.instanceColor.needsUpdate = true;
    }

    const reedDryBlend = season === 'autumn' || season === 'winter' ? 0.65 : 0.2;
    meadow.recolor((i) => {
      const rec = grassRecs[i];
      if (rec.isCrop) {
        tempColor.copy(rec.cropSlot === 0 ? pal.cropColorA : rec.cropSlot === 1 ? pal.cropColorB : pal.cropColorC);
      } else if (rec.isReed) {
        tempColor.copy(pal.grassDark).lerp(reedDryColor, reedDryBlend);
      } else {
        tempColor.copy(pal.grassMid).lerp(pal.grassLight, rec.tint * 0.38);
      }
      return tempColor;
    });
    if (flowerIm) flowerIm.visible = season !== 'winter';
    if (lupineIm) lupineIm.visible = season !== 'winter';
    if (fernIm) fernIm.visible = season !== 'winter';
  };

  updateSeasonColors(initialSeason);

  const updateQuality = (q: QualityPreset) => {
    meadow.quality(q);
    blades.quality(q);
    vegetation.quality(q);
    realm.quality(q);
    pigment.anisotropy = q === 'low' ? 1 : q === 'balanced' ? 2 : 4;
    pigment.needsUpdate = true;
  };
  updateQuality(quality);

  return {
    group,
    skyMesh,
    animated,
    updateView(camera,hour,bell) {
      meadow.update(camera.position);
      blades.update(camera);
      vegetation.update(camera);
      realm.update(camera.position,hour,bell);
    },
    updateSeasonColors,
    updateQuality,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}

function trackAndReturn<T extends { dispose: () => void } & THREE.Mesh>(
  mesh: T,
  track: <U extends { dispose: () => void }>(item: U) => U,
): T {
  track(mesh.geometry);
  return mesh;
}
