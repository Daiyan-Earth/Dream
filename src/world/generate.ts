import {sculpt,bankSafe,crossing,portGround} from '../voyage/basin';
import { populate, profile, isles } from '../districts/atlas';
import { reserveBeds } from '../dream/courts';
import { layoutDream } from '../dream/layout';
import { createClearanceIndex } from './clearance';
import {
  BridgeSpec,
  Building,
  Collider,
  FenceSegment,
  GENERATOR_VERSION,
  Landmark,
  LandmarkId,
  RiverSample,
  RoadEdge,
  RoadPoint,
  RockRecord,
  Seat,
  Signpost,
  TerraceStep,
  TreeRecord,
  ValidationReport,
  Vec2,
  Vec3,
  WorldSpec,
} from '../types';
import { clamp, fbm2D, ridgeNoise2D, smoothstep } from './noise';
import { createStream, normalizeSeed, quantizeHash } from './rng';

const WORLD_SIZE = 1536;
const HALF_SIZE = WORLD_SIZE / 2;

function dist2D(ax: number, az: number, bx: number, bz: number): number {
  return Math.hypot(ax - bx, az - bz);
}

function catmullRom2D(p0: Vec2, p1: Vec2, p2: Vec2, p3: Vec2, t: number): Vec2 {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x:
      0.5 *
      (2 * p1.x +
        (-p0.x + p2.x) * t +
        (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
        (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    z:
      0.5 *
      (2 * p1.z +
        (-p0.z + p2.z) * t +
        (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * t2 +
        (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * t3),
  };
}

function sampleSpline(ctrl: Vec2[], spacing: number): Vec2[] {
  if (ctrl.length < 2) return ctrl.slice();
  const dense: Vec2[] = [];
  const segs = ctrl.length - 1;
  for (let i = 0; i < segs; i++) {
    const p0 = ctrl[Math.max(0, i - 1)];
    const p1 = ctrl[i];
    const p2 = ctrl[i + 1];
    const p3 = ctrl[Math.min(ctrl.length - 1, i + 2)];
    const steps = 16;
    for (let s = 0; s < steps; s++) {
      dense.push(catmullRom2D(p0, p1, p2, p3, s / steps));
    }
  }
  dense.push(ctrl[ctrl.length - 1]);

  const out: Vec2[] = [dense[0]];
  let accum = 0;
  for (let i = 1; i < dense.length; i++) {
    const prev = out[out.length - 1];
    const curr = dense[i];
    const d = dist2D(prev.x, prev.z, curr.x, curr.z);
    if (accum + d >= spacing || i === dense.length - 1) {
      out.push(curr);
      accum = 0;
    } else {
      accum += d;
    }
  }
  return out;
}

interface PolyBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

function computePolyBounds(pts: readonly { x: number; z: number }[], pad = 0): PolyBounds {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
  }
  return { minX: minX - pad, maxX: maxX + pad, minZ: minZ - pad, maxZ: maxZ + pad };
}

function inBounds(x: number, z: number, b: PolyBounds): boolean {
  return x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ;
}

function nearestOnPolyline(
  x: number,
  z: number,
  pts: readonly { x: number; z: number }[],
): { dist: number; segIndex: number; t: number; cx: number; cz: number; tx: number; tz: number } {
  let bestDistSq = Infinity;
  let bestSeg = 0;
  let bestT = 0;
  let bestX = 0;
  let bestZ = 0;
  let bestTX = 1;
  let bestTZ = 0;

  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const abx = b.x - a.x;
    const abz = b.z - a.z;
    const lenSq = abx * abx + abz * abz;
    const t = lenSq > 1e-6 ? clamp(((x - a.x) * abx + (z - a.z) * abz) / lenSq, 0, 1) : 0;
    const cx = a.x + abx * t;
    const cz = a.z + abz * t;
    const dx = x - cx;
    const dz = z - cz;
    const dSq = dx * dx + dz * dz;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestSeg = i;
      bestT = t;
      bestX = cx;
      bestZ = cz;
      const len = Math.sqrt(lenSq) || 1;
      bestTX = abx / len;
      bestTZ = abz / len;
    }
  }

  return {
    dist: Math.sqrt(bestDistSq),
    segIndex: bestSeg,
    t: bestT,
    cx: bestX,
    cz: bestZ,
    tx: bestTX,
    tz: bestTZ,
  };
}

interface FlattenPad {
  x: number;
  z: number;
  innerR: number;
  outerR: number;
  targetY: number;
}

export function generateWorld(rawSeed: number | string = 2718): WorldSpec {
  const seed = normalizeSeed(rawSeed);
  const landRng = createStream(GENERATOR_VERSION, seed, 'landmarks');
  const jitter = (amt: number) => (seed === 2718 ? 0 : landRng.range(-amt, amt));

  // Landmark centers — reference seed 2718 stays exact to plan.
  const lmDefs: Record<LandmarkId, { name: string; subtitle: string; x: number; z: number; radius: number }> = {
    lantern_oak: {
      name: 'Lantern Oak',
      subtitle: 'South ridge overlook',
      x: 0 + jitter(6),
      z: 150 + jitter(5),
      radius: 18,
    },
    stonebow_bridge: {
      name: 'Stonebow Bridge',
      subtitle: 'Old river crossing',
      x: 0 + jitter(5),
      z: 45 + jitter(4),
      radius: 16,
    },
    mill_green: {
      name: 'Mill Green',
      subtitle: 'Village square & windmill',
      x: 45 + jitter(16),
      z: -65 + jitter(14),
      radius: 34,
    },
    ribbon_fields: {
      name: 'Ribbon Fields',
      subtitle: 'Terraced orchards & crops',
      x: 195 + jitter(18),
      z: -105 + jitter(16),
      radius: 42,
    },
    northlight_ridge: {
      name: 'Northlight Ridge',
      subtitle: 'Spruce lookout above the valley',
      x: -95 + jitter(18),
      z: -235 + jitter(16),
      radius: 26,
    },
    reedwater: {
      name: 'Reedwater',
      subtitle: 'Quiet pond & fishing jetty',
      x: -220 + jitter(14),
      z: 20 + jitter(12),
      radius: 36,
    },
    copper_wood: {
      name: 'Copper Wood',
      subtitle: 'Tall trunks & leaf litter',
      x: -145 + jitter(18),
      z: 165 + jitter(16),
      radius: 34,
    },
  };

  // River centerline flowing East -> West from falls near (285, 20) through Stonebow to Reedwater pond.
  const riverRng = createStream(GENERATOR_VERSION, seed, 'river');
  const riverBend1 = seed === 2718 ? 26 : 26 + riverRng.range(-12, 12);
  const riverBend2 = seed === 2718 ? 52 : 52 + riverRng.range(-10, 10);
  const riverBend3 = seed === 2718 ? 34 : 34 + riverRng.range(-10, 10);

  const pondX = lmDefs.reedwater.x;
  const pondZ = lmDefs.reedwater.z;
  const pondRadiusX = 30;
  const pondRadiusZ = 22;
  const pondWaterY = 0.6;

  const riverCtrl: Vec2[] = [
    { x: 315, z: 22 },
    { x: 280, z: 20 },
    { x: 215, z: riverBend1 },
    { x: 135, z: 32 },
    { x: 65, z: riverBend2 },
    { x: lmDefs.stonebow_bridge.x + 14, z: lmDefs.stonebow_bridge.z },
    { x: lmDefs.stonebow_bridge.x - 14, z: lmDefs.stonebow_bridge.z },
    { x: -75, z: riverBend3 },
    { x: -155, z: 24 },
    { x: pondX + 18, z: pondZ },
  ];
  const riverRaw = sampleSpline(riverCtrl, 4.5);
  const river: RiverSample[] = [];
  for (let i = 0; i < riverRaw.length; i++) {
    const p = riverRaw[i];
    const prev = riverRaw[Math.max(0, i - 1)];
    const next = riverRaw[Math.min(riverRaw.length - 1, i + 1)];
    const dx = next.x - prev.x;
    const dz = next.z - prev.z;
    const len = Math.hypot(dx, dz) || 1;
    const t = i / (riverRaw.length - 1);
    const waterfallDrop = i < 7 ? (1 - smoothstep(0, 7, i)) * 9.5 : 0;
    const waterY = pondWaterY + (1 - t) * 1.65 + waterfallDrop;
    const halfWidth = 5.4 + Math.sin(t * Math.PI * 3) * 0.9 + (p.x < -175 ? 4.5 * smoothstep(-175, -205, p.x) : 0);
    river.push({
      x: p.x,
      z: p.z,
      waterY,
      halfWidth,
      dirX: dx / len,
      dirZ: dz / len,
      t,
    });
  }

  // Western outlet running south from pond under the western footbridge.
  const outletCtrl: Vec2[] = [
    { x: pondX, z: pondZ + 14 },
    { x: pondX - 2, z: pondZ + 38 },
    { x: pondX - 8, z: pondZ + 72 },
    { x: pondX - 22, z: pondZ + 115 },
    { x: pondX - 42, z: pondZ + 165 },
    { x: pondX - 65, z: pondZ + 225 },
  ];
  const outletRaw = sampleSpline(outletCtrl, 4.5);
  const outlet: RiverSample[] = outletRaw.map((p, i) => {
    const prev = outletRaw[Math.max(0, i - 1)];
    const next = outletRaw[Math.min(outletRaw.length - 1, i + 1)];
    const dx = next.x - prev.x;
    const dz = next.z - prev.z;
    const len = Math.hypot(dx, dz) || 1;
    const t = i / (outletRaw.length - 1);
    return {
      x: p.x,
      z: p.z,
      waterY: pondWaterY - t * 0.45,
      halfWidth: 3.4 + t * 0.8,
      dirX: dx / len,
      dirZ: dz / len,
      t,
    };
  });

  const riverBounds = computePolyBounds(river, 24);
  const outletBounds = computePolyBounds(outlet, 18);

  // Natural flatten pads collected before finalizing terrain sampler.
  const flattenPads: FlattenPad[] = [];

  const baseTerrainHeight = (x: number, z: number): number => {
    // Low-frequency valley basin + gentle hills.
    const r = Math.hypot(x, z);
    const n1 = fbm2D(x * 0.0048, z * 0.0048, seed ^ 0x1357, 4);
    const n2 = fbm2D(x * 0.013, z * 0.013, seed ^ 0x2468, 3);
    const ridge = ridgeNoise2D(x * 0.0055, z * 0.0055, seed ^ 0x9abc, 3);

    // Gentle valley floor around origin, rising to south ridge (oak) and higher north ridge (aurora lookout).
    let h = 4.2 + n1 * 7.5 + n2 * 2.2;

    // South gentle ridge for Lantern Oak (0, 150) — looking downhill toward bridge & mill!
    const oakDist = dist2D(x, z, lmDefs.lantern_oak.x, lmDefs.lantern_oak.z);
    h += (1 - smoothstep(10, 95, oakDist)) * 8.2;

    // Mill Green gentle knoll so the windmill stands clearly above the valley floor!
    const millDist = dist2D(x, z, lmDefs.mill_green.x, lmDefs.mill_green.z);
    h += (1 - smoothstep(16, 75, millDist)) * 6.5;

    // Ribbon Fields stepped sunny hillside east of village.
    const fieldsDist = dist2D(x, z, lmDefs.ribbon_fields.x, lmDefs.ribbon_fields.z);
    const terraceRise = (1 - smoothstep(18, 125, fieldsDist)) * (10.5 + smoothstep(-160, -40, z) * -2.5);
    // Subtle stair-stepping inside the orchard district!
    const terraceBlend = 1 - smoothstep(26, 62, fieldsDist);
    const stepped = Math.round((h + terraceRise) / 2.2) * 2.2;
    h = h + terraceRise * (1 - terraceBlend * 0.55) + (stepped - (h + terraceRise)) * terraceBlend * 0.48;

    // Northlight Ridge dramatic overlook in northwest-north.
    const ridgeDist = dist2D(x, z, lmDefs.northlight_ridge.x, lmDefs.northlight_ridge.z);
    h += (1 - smoothstep(12, 130, ridgeDist)) * 22.5;

    // Copper Wood softly undulating ground.
    const woodDist = dist2D(x, z, lmDefs.copper_wood.x, lmDefs.copper_wood.z);
    h += (1 - smoothstep(18, 95, woodDist)) * 5.2;

    // Eastern waterfall bluff near (285, 20).
    const eastBluff = smoothstep(245, 325, x) * (1 - smoothstep(0, 95, Math.abs(z - 22)));
    h += eastBluff * 13.5;

    // Perimeter mountains surrounding the 768x768 playable bowl — no cut-off world edge!
    const edgeFactor = smoothstep(255, 415, r);
    const northWall = smoothstep(-175, -365, z) * 28;
    h += edgeFactor * (26 + ridge * 38) + northWall * 0.55;

    // Flatten Reedwater basin softly around pond water level.
    const pNorm = Math.hypot((x - pondX) / (pondRadiusX + 18), (z - pondZ) / (pondRadiusZ + 18));
    if (pNorm < 1.25) {
      const pf = 1 - smoothstep(0.65, 1.25, pNorm);
      h = h * (1 - pf) + (pondWaterY + 1.4) * pf;
    }

    // Apply local building / square flatten pads smoothly.
    for (let i = 0; i < flattenPads.length; i++) {
      const pad = flattenPads[i];
      const d = dist2D(x, z, pad.x, pad.z);
      if (d < pad.outerR) {
        const f = 1 - smoothstep(pad.innerR, pad.outerR, d);
        h = h * (1 - f) + pad.targetY * f;
      }
    }

    // Carve main river bed (AABB-guarded).
    if (inBounds(x, z, riverBounds)) {
      const rn = nearestOnPolyline(x, z, river);
      const rs = river[rn.segIndex];
      const bankEnd = rs.halfWidth + 7.2;
      if (rn.dist < bankEnd) {
        const carve = 1 - smoothstep(rs.halfWidth - 1.2, bankEnd, rn.dist);
        const bed = rs.waterY - (rn.dist < rs.halfWidth ? 1.85 : 0.45);
        h = h * (1 - carve) + bed * carve;
      }
    }

    // Carve pond bowl.
    const pInner = Math.hypot((x - pondX) / pondRadiusX, (z - pondZ) / pondRadiusZ);
    if (pInner < 1.35) {
      const pCarve = 1 - smoothstep(0.75, 1.35, pInner);
      const pBed = pInner < 0.85 ? pondWaterY - 2.1 : pondWaterY + 0.5;
      h = h * (1 - pCarve) + pBed * pCarve;
    }

    // Carve western outlet channel (AABB-guarded).
    if (inBounds(x, z, outletBounds)) {
      const on = nearestOnPolyline(x, z, outlet);
      const os = outlet[on.segIndex];
      const oBankEnd = os.halfWidth + 8.5;
      if (on.dist < oBankEnd) {
        const oCarve = 1 - smoothstep(os.halfWidth - 0.8, oBankEnd, on.dist);
        const oBed = os.waterY - (on.dist < os.halfWidth ? 1.55 : 0.2);
        h = h * (1 - oCarve) + oBed * oCarve;
      }
    }

    return h;
  };

  // Pre-flatten Mill Green square and Lantern Oak spawn pad for crisp framing & seating.
  const millBaseY = Math.max(4.8, baseTerrainHeight(lmDefs.mill_green.x, lmDefs.mill_green.z));
  flattenPads.push({
    x: lmDefs.mill_green.x,
    z: lmDefs.mill_green.z,
    innerR: 22,
    outerR: 48,
    targetY: millBaseY,
  });

  const oakBaseY = Math.max(10.5, baseTerrainHeight(lmDefs.lantern_oak.x, lmDefs.lantern_oak.z));
  flattenPads.push({
    x: lmDefs.lantern_oak.x,
    z: lmDefs.lantern_oak.z,
    innerR: 9,
    outerR: 26,
    targetY: oakBaseY,
  });

  const ridgeBaseY = Math.max(24.0, baseTerrainHeight(lmDefs.northlight_ridge.x, lmDefs.northlight_ridge.z));
  flattenPads.push({
    x: lmDefs.northlight_ridge.x,
    z: lmDefs.northlight_ridge.z,
    innerR: 12,
    outerR: 28,
    targetY: ridgeBaseY,
  });

  // Final bridges computed after river heights are known.
  const mainBridgeRiver = nearestOnPolyline(lmDefs.stonebow_bridge.x, lmDefs.stonebow_bridge.z, river);
  const mainBridgeSample = river[mainBridgeRiver.segIndex];
  const stonebowDeckY = mainBridgeSample.waterY + 2.85;

  const westBridgeZ = pondZ + 36;
  const westBridgeX = pondX - 2;
  const westRiverN = nearestOnPolyline(westBridgeX, westBridgeZ, outlet);
  const westSample = outlet[westRiverN.segIndex];
  const westDeckY = westSample.waterY + 1.85;

  const bridges: BridgeSpec[] = [
    {
      id: 'stonebow',
      name: 'Stonebow Bridge',
      x: lmDefs.stonebow_bridge.x,
      z: mainBridgeRiver.cz,
      dirX: 0,
      dirZ: -1,
      length: 17.5,
      halfWidth: 2.35,
      deckY: stonebowDeckY,
      approachLength: 9.0,
      archRadius: 5.5,
      kind: 'stone',
      riverY: mainBridgeSample.waterY,
    },
    {
      id: 'reedwater_footbridge',
      name: 'West Footbridge',
      x: westRiverN.cx,
      z: westRiverN.cz,
      dirX: 1,
      dirZ: 0,
      length: 12.0,
      halfWidth: 1.75,
      deckY: westDeckY,
      approachLength: 6.5,
      archRadius: 3.8,
      kind: 'timber',
      riverY: westSample.waterY,
    },
  ];

  // One engineering profile for the causeway, both ramps and the first ride.
  // Using longitudinal distance along Z bounds grade even on the bends.
  const mainProfile = (z: number) => {
    const dz = z - bridges[0].z;
    const plateau = dz > 0 ? lmDefs.lantern_oak.z - 9 : lmDefs.mill_green.z + 17;
    const run = Math.abs(plateau - bridges[0].z) - bridges[0].length / 2;
    return stonebowDeckY + 0.089 * clamp(Math.abs(dz) - bridges[0].length / 2, 0, run);
  };
  flattenPads[0].targetY = mainProfile(lmDefs.mill_green.z);
  flattenPads[1].targetY = mainProfile(lmDefs.lantern_oak.z);

  const deckHeightAt = (x: number, z: number): number | null => {
    for (let i = 0; i < bridges.length; i++) {
      const b = bridges[i];
      const dx = x - b.x;
      const dz = z - b.z;
      const along = dx * b.dirX + dz * b.dirZ;
      const across = Math.abs(-dx * b.dirZ + dz * b.dirX);
      const halfSpan = b.length * 0.5;
      const totalHalf = halfSpan + b.approachLength;
      if (across <= b.halfWidth + 0.35 && Math.abs(along) <= totalHalf) {
        if (Math.abs(along) <= halfSpan) {
          // Gentle classic stone arch rise at center!
          const u = along / halfSpan;
          const archRise = (1 - u * u) * (b.kind === 'stone' ? 0.38 : 0.26);
          return b.deckY + archRise;
        }
        if (b.kind === 'stone') return mainProfile(z);
        // Smooth ramp blending into terrain outside bridge span.
        const sign = along >= 0 ? 1 : -1;
        const endX = b.x + b.dirX * sign * (halfSpan + b.approachLength);
        const endZ = b.z + b.dirZ * sign * (halfSpan + b.approachLength);
        const groundEnd = baseTerrainHeight(endX, endZ);
        const t = (Math.abs(along) - halfSpan) / b.approachLength;
        const s = smoothstep(0, 1, t);
        return b.deckY * (1 - s) + groundEnd * s;
      }
    }
    return null;
  };

  // Road definitions connecting all 7 landmarks.
  const roadRng = createStream(GENERATOR_VERSION, seed, 'roads');
  const wJitter = (amt: number) => (seed === 2718 ? 0 : roadRng.range(-amt, amt));

  const mainB = bridges[0];
  const westB = bridges[1];

  const roadDefs: Array<{
    id: string;
    from: LandmarkId;
    to: LandmarkId;
    kind: 'main' | 'cycle' | 'foot';
    width: number;
    ctrl: Vec2[];
  }> = [
    {
      id: 'oak_to_bridge',
      from: 'lantern_oak',
      to: 'stonebow_bridge',
      kind: 'main',
      width: 3.6,
      ctrl: [
        { x: lmDefs.lantern_oak.x, z: lmDefs.lantern_oak.z + 6 },
        { x: lmDefs.lantern_oak.x + 2 + wJitter(4), z: lmDefs.lantern_oak.z - 22 },
        { x: lmDefs.lantern_oak.x - 10 + wJitter(6), z: 98 },
        { x: mainB.x - 2 + wJitter(3), z: 72 },
        { x: mainB.x, z: mainB.z + mainB.length * 0.5 + 7 },
        { x: mainB.x, z: mainB.z },
      ],
    },
    {
      id: 'bridge_to_mill',
      from: 'stonebow_bridge',
      to: 'mill_green',
      kind: 'main',
      width: 3.6,
      ctrl: [
        { x: mainB.x, z: mainB.z },
        { x: mainB.x, z: mainB.z - mainB.length * 0.5 - 7 },
        { x: mainB.x + 12 + wJitter(6), z: 5 },
        { x: 26 + wJitter(8), z: -26 },
        { x: lmDefs.mill_green.x - 4, z: lmDefs.mill_green.z + 18 },
        { x: lmDefs.mill_green.x, z: lmDefs.mill_green.z + 5 },
      ],
    },
    {
      id: 'mill_to_fields',
      from: 'mill_green',
      to: 'ribbon_fields',
      kind: 'cycle',
      width: 2.6,
      ctrl: [
        { x: lmDefs.mill_green.x + 10, z: lmDefs.mill_green.z - 2 },
        { x: 96, z: -78 + wJitter(10) },
        { x: 145, z: -84 + wJitter(12) },
        { x: lmDefs.ribbon_fields.x, z: lmDefs.ribbon_fields.z },
      ],
    },
    {
      id: 'fields_to_bridge',
      from: 'ribbon_fields',
      to: 'stonebow_bridge',
      kind: 'cycle',
      width: 2.5,
      ctrl: [
        { x: lmDefs.ribbon_fields.x - 6, z: lmDefs.ribbon_fields.z + 18 },
        { x: 162, z: -42 + wJitter(8) },
        { x: 118, z: -8 + wJitter(8) },
        { x: 58, z: 4 + wJitter(6) },
        { x: mainB.x + 14, z: mainB.z - 24 },
        { x: mainB.x, z: mainB.z - mainB.length * 0.5 - 6 },
      ],
    },
    {
      id: 'mill_to_ridge',
      from: 'mill_green',
      to: 'northlight_ridge',
      kind: 'cycle',
      width: 2.5,
      ctrl: [
        { x: lmDefs.mill_green.x - 8, z: lmDefs.mill_green.z - 12 },
        { x: 18, z: -125 + wJitter(10) },
        { x: -32 + wJitter(12), z: -145 },
        { x: -12 + wJitter(10), z: -182 },
        { x: -58, z: -206 },
        { x: lmDefs.northlight_ridge.x, z: lmDefs.northlight_ridge.z + 8 },
      ],
    },
    {
      id: 'ridge_to_reedwater',
      from: 'northlight_ridge',
      to: 'reedwater',
      kind: 'cycle',
      width: 2.4,
      ctrl: [
        { x: lmDefs.northlight_ridge.x - 10, z: lmDefs.northlight_ridge.z + 8 },
        { x: -158 + wJitter(12), z: -185 },
        { x: -195 + wJitter(10), z: -122 },
        { x: -210 + wJitter(8), z: -60 },
        // The river enters from the east. Follow the west bank to the
        // outlet, then cross it once, west to east on the wooden deck.
        { x: pondX - 18, z: pondZ - 34 },
        { x: pondX - 36, z: pondZ - 12 },
        { x: pondX - 37, z: pondZ + 8 },
        { x: pondX - 31, z: pondZ + 23 },
      ],
    },
    {
      id: 'reedwater_to_wood',
      from: 'reedwater',
      to: 'copper_wood',
      kind: 'cycle',
      width: 2.4,
      ctrl: [
        { x: pondX - 31, z: pondZ + 23 },
        { x: westB.x - 19, z: westB.z },
        { x: westB.x - 12, z: westB.z },
        { x: westB.x + 12, z: westB.z },
        { x: westB.x + 19, z: westB.z },
        { x: westB.x + 28, z: westB.z + 25 },
        { x: westB.x + 34, z: 122 },
        { x: lmDefs.copper_wood.x, z: lmDefs.copper_wood.z },
      ],
    },
    {
      id: 'wood_to_oak',
      from: 'copper_wood',
      to: 'lantern_oak',
      kind: 'cycle',
      width: 2.5,
      ctrl: [
        { x: lmDefs.copper_wood.x + 8, z: lmDefs.copper_wood.z + 4 },
        { x: -95, z: 174 + wJitter(10) },
        { x: -46, z: 162 + wJitter(8) },
        { x: lmDefs.lantern_oak.x, z: lmDefs.lantern_oak.z },
      ],
    },
    {
      id: 'ridge_to_fields_foot',
      from: 'northlight_ridge',
      to: 'ribbon_fields',
      kind: 'foot',
      width: 1.5,
      ctrl: [
        { x: lmDefs.northlight_ridge.x + 12, z: lmDefs.northlight_ridge.z + 2 },
        { x: 12, z: -210 + wJitter(10) },
        { x: 112, z: -178 + wJitter(10) },
        { x: lmDefs.ribbon_fields.x - 12, z: lmDefs.ribbon_fields.z - 22 },
      ],
    },
    {
      id: 'bridge_to_reedwater_foot',
      from: 'stonebow_bridge',
      to: 'reedwater',
      kind: 'foot',
      width: 1.5,
      ctrl: [
        { x: mainB.x - 6, z: mainB.z + mainB.length * 0.5 + 10 },
        { x: -68, z: 62 + wJitter(6) },
        { x: -135, z: 54 + wJitter(6) },
        { x: westB.x + 18, z: westB.z },
      ],
    },
  ];

  // Raw road polylines with AABB bounds for blazingly fast lookups.
  const rawRoadLines = roadDefs.map((rd) => {
    const pts = sampleSpline(rd.ctrl, 3.2);
    return {
      ...rd,
      pts,
      bounds: computePolyBounds(pts, rd.kind === 'main' ? 25 : rd.width + 2.5),
    };
  });

  // Analytic terrain height (used to bake the O(1) bilinear height grid once).
  const analyticTerrainHeightAt = (x: number, z: number): number => {
    let h = baseTerrainHeight(x, z);
    for (let i = 0; i < rawRoadLines.length; i++) {
      const rl = rawRoadLines[i];
      if (rl.kind === 'foot' || !inBounds(x, z, rl.bounds)) continue;
      const n = nearestOnPolyline(x, z, rl.pts);
      if (rl.kind === 'main') {
        // Leave the channel under the deck open. Grade the banks with broad shoulders.
        const bank = smoothstep(6.5, 12, Math.abs(z - mainB.z));
        const weight = (1 - smoothstep(8, 24, n.dist)) * bank;
        h += (mainProfile(z) - h) * weight;
        if (weight === 1) return h;
        continue;
      }
      if (n.dist < rl.width * 0.85) {
        const rDist = inBounds(x, z, riverBounds) ? nearestOnPolyline(x, z, river).dist : 99;
        const oDist = inBounds(x, z, outletBounds) ? nearestOnPolyline(x, z, outlet).dist : 99;
        if (rDist > 9 && oDist > 7) {
          const avg =
            (baseTerrainHeight(n.cx - n.tz * 1.4, n.cz + n.tx * 1.4) +
              baseTerrainHeight(n.cx + n.tz * 1.4, n.cz - n.tx * 1.4)) *
            0.5;
          const f = (1 - smoothstep(rl.width * 0.35, rl.width * 0.85, n.dist)) * 0.55;
          h = h * (1 - f) + avg * f;
        }
      }
    }
    return h;
  };

  // Lazy memoized 192x192 height grid spanning [-450, 450]:
  // Zero startup bake overhead (instant world gen & tests) while guaranteeing O(1) bilinear runtime queries.
  const GRID_N = 192;
  const GRID_MIN = -450;
  const GRID_SPAN = 900;
  const GRID_STEP = GRID_SPAN / (GRID_N - 1);
  const INV_GRID_STEP = 1 / GRID_STEP;
  const heightGrid = new Float32Array(GRID_N * GRID_N);
  heightGrid.fill(Number.NaN);

  const sampleGridNode = (ix: number, iz: number): number => {
    const idx = iz * GRID_N + ix;
    let val = heightGrid[idx];
    if (Number.isNaN(val)) {
      val = analyticTerrainHeightAt(GRID_MIN + ix * GRID_STEP, GRID_MIN + iz * GRID_STEP);
      heightGrid[idx] = val;
    }
    return val;
  };

  const valleyHeight = (x: number, z: number): number => {
    const fx = (x - GRID_MIN) * INV_GRID_STEP;
    const fz = (z - GRID_MIN) * INV_GRID_STEP;
    if (fx < 0 || fz < 0 || fx >= GRID_N - 1 || fz >= GRID_N - 1) {
      return analyticTerrainHeightAt(x, z);
    }
    const ix = fx | 0;
    const iz = fz | 0;
    const tx = fx - ix;
    const tz = fz - iz;
    const h00 = sampleGridNode(ix, iz);
    const h10 = sampleGridNode(ix + 1, iz);
    const h01 = sampleGridNode(ix, iz + 1);
    const h11 = sampleGridNode(ix + 1, iz + 1);
    const hx0 = h00 + (h10 - h00) * tx;
    const hx1 = h01 + (h11 - h01) * tx;
    return hx0 + (hx1 - hx0) * tz;
  };

  // The central valley keeps its original samples. The outer districts follow
  // the same triangles as the visible ground so riders follow the terraces.
  const step = 880 / 216;
  const sampleVertex = (x:number,z:number) => {
    const r = Math.hypot(x,z);
    if (r >= 438) return sculpt(x,z,profile(x,z,seed),seed);
    if (r <= 331) return sculpt(x,z,valleyHeight(x,z),seed);
    const t = smoothstep(331,438,r);
    return sculpt(x,z,valleyHeight(x,z)*(1-t)+profile(x,z,seed)*t,seed);
  };
  // Multiple terrain probes (wheels, scenery, grass and the mesh) share
  // identical triangle vertices. Cache them only for this generated world.
  const heights = new Float64Array(433 * 433).fill(NaN);
  function vertex(x:number,z:number) {
    const i = Math.round(x / step), j = Math.round(z / step);
    if (Math.abs(i)>216 || Math.abs(j)>216) return sampleVertex(x,z);
    const index = (j + 216) * 433 + i + 216;
    if (Number.isNaN(heights[index])) heights[index] = sampleVertex(i * step,j * step);
    return heights[index];
  }
  const terrainHeightAt = (x:number,z:number) => {
    if (x*x+z*z <= 222*222) return valleyHeight(x,z);
    const a = Math.floor(x/step)*step, b = Math.floor(z/step)*step;
    const u = (x-a)/step, v = (z-b)/step;
    const east = vertex(a+step,b), south = vertex(a,b+step);
    return u+v<=1 ? vertex(a,b)*(1-u-v)+east*u+south*v
      : vertex(a+step,b+step)*(u+v-1)+east*(1-v)+south*(1-u);
  };

  const jettyHeightAt = (x: number, z: number): number | null => {
    if (x >= pondX + 15.8 && x <= pondX + 32.2 && Math.abs(z - (pondZ + 2)) <= 1.45) {
      return pondWaterY + 0.79;
    }
    return null;
  };

  const surfaceHeightAt = (x: number, z: number): number => {
    for (const island of isles) {
      if ((x-island.x)**2+(z-island.z)**2 < 27**2) return island.y;
    }
    const deck = crossing(x,z)??deckHeightAt(x, z);
    const ground = terrainHeightAt(x, z);
    if (deck !== null) return deck;
    const jetty = jettyHeightAt(x, z);
    if (jetty !== null && jetty >= ground) return jetty;
    return ground;
  };

  const terrainNormalAt = (x: number, z: number, out?: Vec3): Vec3 => {
    const eps = 0.6;
    const hL = terrainHeightAt(x - eps, z);
    const hR = terrainHeightAt(x + eps, z);
    const hD = terrainHeightAt(x, z - eps);
    const hU = terrainHeightAt(x, z + eps);
    const nx = hL - hR;
    const ny = 2 * eps;
    const nz = hD - hU;
    const len = Math.hypot(nx, ny, nz) || 1;
    const target = out ?? { x: 0, y: 1, z: 0 };
    target.x = nx / len;
    target.y = ny / len;
    target.z = nz / len;
    return target;
  };

  // Build finalized RoadEdges with heights, tangents, distances, and grades.
  const roads: RoadEdge[] = rawRoadLines.map((rl) => {
    let total = 0;
    let maxGrade = 0;
    const points: RoadPoint[] = [];
    for (let i = 0; i < rl.pts.length; i++) {
      const p = rl.pts[i];
      const prev = rl.pts[Math.max(0, i - 1)];
      const next = rl.pts[Math.min(rl.pts.length - 1, i + 1)];
      const dx = next.x - prev.x;
      const dz = next.z - prev.z;
      const len = Math.hypot(dx, dz) || 1;
      const y = surfaceHeightAt(p.x, p.z);
      if (i > 0) {
        const prevP = points[i - 1];
        const segLen = Math.hypot(p.x - prevP.x, p.z - prevP.z);
        total += segLen;
        if (segLen > 0.25) {
          const grade = Math.abs(y - prevP.y) / segLen;
          if (grade > maxGrade) maxGrade = grade;
        }
      }
      points.push({
        x: p.x,
        y,
        z: p.z,
        tx: dx / len,
        tz: dz / len,
        width: rl.width,
        dist: total,
      });
    }
    return {
      id: rl.id,
      from: rl.from,
      to: rl.to,
      kind: rl.kind,
      width: rl.width,
      points,
      length: total,
      maxGrade,
    };
  });

  const roadBounds = roads.map((r) => computePolyBounds(r.points, r.width * 0.5 + 1.6));

  // Spatial lookup helpers with AABB pre-checks (fast even across dense meadows & 60 Hz ticks).
  const roadInfoAt = (
    x: number,
    z: number,
  ): { factor: number; kind: 'main' | 'cycle' | 'foot' | 'none'; tx: number; tz: number; width: number } => {
    let bestFactor = 0;
    let bestKind: 'main' | 'cycle' | 'foot' | 'none' = 'none';
    let bestTX = 0;
    let bestTZ = -1;
    let bestW = 3.2;
    for (let i = 0; i < roads.length; i++) {
      if (!inBounds(x, z, roadBounds[i])) continue;
      const r = roads[i];
      const n = nearestOnPolyline(x, z, r.points);
      const half = r.width * 0.5;
      if (n.dist < half + 1.4) {
        const f = 1 - smoothstep(half * 0.58, half + 1.25, n.dist);
        if (f > bestFactor) {
          bestFactor = f;
          bestKind = r.kind;
          bestTX = n.tx;
          bestTZ = n.tz;
          bestW = r.width;
        }
      }
    }
    return { factor: bestFactor, kind: bestKind, tx: bestTX, tz: bestTZ, width: bestW };
  };

  const riverInfoAt = (
    x: number,
    z: number,
  ): { inWater: boolean; depth: number; waterY: number; distToEdge: number; dirX: number; dirZ: number; isPond: boolean } => {
    let bestDistEdge = 999;
    let bestWaterY = pondWaterY;
    let bestDX = -1;
    let bestDZ = 0;
    let isPond = false;

    const pNorm = Math.hypot((x - pondX) / pondRadiusX, (z - pondZ) / pondRadiusZ);
    const pEdge = (pNorm - 1.0) * Math.min(pondRadiusX, pondRadiusZ);
    if (pEdge < bestDistEdge) {
      bestDistEdge = pEdge;
      bestWaterY = pondWaterY;
      bestDX = -0.3;
      bestDZ = 0.95;
      isPond = true;
    }

    if (inBounds(x, z, riverBounds)) {
      const rn = nearestOnPolyline(x, z, river);
      const rs = river[rn.segIndex];
      const rEdge = rn.dist - rs.halfWidth;
      if (rEdge < bestDistEdge) {
        bestDistEdge = rEdge;
        bestWaterY = rs.waterY;
        bestDX = rs.dirX;
        bestDZ = rs.dirZ;
        isPond = false;
      }
    }

    if (inBounds(x, z, outletBounds)) {
      const on = nearestOnPolyline(x, z, outlet);
      const os = outlet[on.segIndex];
      const oEdge = on.dist - os.halfWidth;
      if (oEdge < bestDistEdge) {
        bestDistEdge = oEdge;
        bestWaterY = os.waterY;
        bestDX = os.dirX;
        bestDZ = os.dirZ;
        isPond = false;
      }
    }

    if (bestDistEdge >= 45) {
      return { inWater: false, depth: 0, waterY: bestWaterY, distToEdge: bestDistEdge, dirX: bestDX, dirZ: bestDZ, isPond };
    }
    const groundY = terrainHeightAt(x, z);
    const depth = Math.max(0, bestWaterY - groundY);
    const inWater = bestDistEdge < 0 && depth > 0.08;
    return { inWater, depth, waterY: bestWaterY, distToEdge: bestDistEdge, dirX: bestDX, dirZ: bestDZ, isPond };
  };

  const isWalkableWater = (x: number, z: number): boolean => {
    for (const island of isles) {
      const d2=(x-island.x)**2+(z-island.z)**2;
      if (d2 < 32**2) return d2 < 23**2;
    }
    if (!bankSafe(x,z))return false;
    if (deckHeightAt(x, z) !== null) return true;
    // Allow walking onto the Reedwater fishing jetty deck.
    if (jettyHeightAt(x, z) !== null) return true;
    const ri = riverInfoAt(x, z);
    return !ri.inWater || ri.depth < 0.65;
  };

  // Finalize landmarks with surface heights.
  const landmarks = {} as Record<LandmarkId, Landmark>;
  const landmarkList: Landmark[] = [];
  (Object.keys(lmDefs) as LandmarkId[]).forEach((id) => {
    const d = lmDefs[id];
    const lm: Landmark = {
      id,
      name: d.name,
      subtitle: d.subtitle,
      x: d.x,
      y: surfaceHeightAt(d.x, d.z),
      z: d.z,
      radius: d.radius,
    };
    landmarks[id] = lm;
    landmarkList.push(lm);
  });

  // Helper to check road/bridge/water clearance for props (AABB-guarded).
  const isClearOfRoads = (x: number, z: number, minPad = 1.6): boolean => {
    for (let i = 0; i < roads.length; i++) {
      const r = roads[i];
      if (nearestOnPolyline(x, z, r.points).dist < r.width * 0.5 + minPad) return false;
    }
    return true;
  };

  // Buildings — 10 village cottages/shops/bakery/windmill/fountain around Mill Green, 2 farmsteads, 1 lookout cabin, 1 jetty.
  const bRng = createStream(GENERATOR_VERSION, seed, 'buildings');
  const buildings: Building[] = [];
  const colliders: Collider[] = [];

  // Bridge parapet railing colliders so player & bike stay safely on deck!
  bridges.forEach((b) => {
    const yaw = Math.atan2(b.dirX, b.dirZ);
    const px = -b.dirZ;
    const pz = b.dirX;
    for (const side of [-1, 1]) {
      const off = side * (b.halfWidth + 0.12);
      colliders.push({
        kind: 'box',
        x: b.x + px * off,
        z: b.z + pz * off,
        halfW: 0.22,
        halfD: b.length * 0.5 + 1.8,
        yaw,
        label: `${b.id}_rail`,
      });
    }
  });

  const millX = lmDefs.mill_green.x + 12;
  const millZ = lmDefs.mill_green.z - 22;
  const millY = terrainHeightAt(millX, millZ);
  buildings.push({
    id: 'windmill_hero',
    kind: 'windmill',
    x: millX,
    y: millY,
    z: millZ,
    yaw: 0.25,
    width: 7.4,
    depth: 7.4,
    height: 15.5,
    roofHeight: 5.2,
    wallColor: 0xe6dcc8,
    roofColor: 0x3b4858,
    shutterColor: 0x8f5132,
    hasChimney: false,
    hasStall: false,
    hasWashLine: false,
    variant: 0,
  });
  colliders.push({ kind: 'circle', x: millX, z: millZ, radius: 4.3, label: 'windmill' });

  // Stone fountain at center of Mill Green square.
  const fountainY = terrainHeightAt(lmDefs.mill_green.x - 1, lmDefs.mill_green.z + 1);
  buildings.push({
    id: 'square_fountain',
    kind: 'fountain',
    x: lmDefs.mill_green.x - 1,
    y: fountainY,
    z: lmDefs.mill_green.z + 1,
    yaw: 0,
    width: 3.4,
    depth: 3.4,
    height: 1.5,
    roofHeight: 0,
    wallColor: 0xaba39a,
    roofColor: 0x628b94,
    shutterColor: 0x5c5852,
    hasChimney: false,
    hasStall: false,
    hasWashLine: false,
    variant: 0,
  });
  colliders.push({ kind: 'circle', x: lmDefs.mill_green.x - 1, z: lmDefs.mill_green.z + 1, radius: 2.0, label: 'fountain' });

  const shutterPalette = [0x4c7084, 0x7e4c36, 0x5b6e49, 0x9b7038];
  const wallPalette = [0xebe0cc, 0xe4d5bc, 0xded3c3, 0xeae4d6];
  const roofPalette = [0x3c4654, 0x4b4250, 0x364a4f, 0x53453c];

  // Arranged compactly facing Mill Green square (keeping opening sightline to windmill wide open!).
  const villageLayout: Array<{ dx: number; dz: number; kind: Building['kind']; w: number; d: number; h: number; rh: number; stall?: boolean; wash?: boolean }> = [
    { dx: -16, dz: -8, kind: 'bakery', w: 8.6, d: 6.4, h: 4.5, rh: 3.4, stall: true },
    { dx: -20, dz: 10, kind: 'shop', w: 6.8, d: 5.8, h: 4.2, rh: 3.1, stall: true },
    { dx: -14, dz: -22, kind: 'cottage', w: 6.4, d: 5.4, h: 3.9, rh: 3.0, wash: true },
    { dx: 18, dz: 4, kind: 'shop', w: 6.8, d: 5.6, h: 4.2, rh: 3.2, stall: true },
    { dx: 24, dz: -10, kind: 'cottage', w: 6.2, d: 5.2, h: 3.8, rh: 2.9, wash: true },
    { dx: 26, dz: -28, kind: 'cottage', w: 6.8, d: 5.6, h: 4.1, rh: 3.2 },
    { dx: -2, dz: -28, kind: 'cottage', w: 6.2, d: 5.2, h: 4.0, rh: 3.1 },
    { dx: -28, dz: -14, kind: 'cottage', w: 5.8, d: 5.0, h: 3.7, rh: 2.8, wash: true },
    { dx: 14, dz: 18, kind: 'cottage', w: 6.0, d: 5.0, h: 3.6, rh: 2.7 },
    { dx: -28, dz: 24, kind: 'cottage', w: 5.9, d: 4.9, h: 3.6, rh: 2.7 },
  ];

  villageLayout.forEach((vl, i) => {
    const jx = seed === 2718 ? 0 : bRng.range(-2.2, 2.2);
    const jz = seed === 2718 ? 0 : bRng.range(-2.2, 2.2);
    const bx = lmDefs.mill_green.x + vl.dx + jx;
    const bz = lmDefs.mill_green.z + vl.dz + jz;
    if (!isClearOfRoads(bx, bz, Math.hypot(vl.w, vl.d) / 2 + 0.5)) return;
    const by = terrainHeightAt(bx, bz);
    const yaw = Math.atan2(lmDefs.mill_green.x - bx, lmDefs.mill_green.z - bz);
    buildings.push({
      id: `village_${i}`,
      kind: vl.kind,
      x: bx,
      y: by,
      z: bz,
      yaw,
      width: vl.w,
      depth: vl.d,
      height: vl.h,
      roofHeight: vl.rh,
      wallColor: wallPalette[i % wallPalette.length],
      roofColor: roofPalette[(i + Math.floor(bRng.next() * 2)) % roofPalette.length],
      shutterColor: shutterPalette[i % shutterPalette.length],
      hasChimney: vl.kind === 'bakery' || i % 2 === 0,
      hasStall: Boolean(vl.stall),
      hasWashLine: Boolean(vl.wash),
      variant: i,
    });
    colliders.push({
      kind: 'box',
      x: bx,
      z: bz,
      halfW: vl.w * 0.54,
      halfD: vl.d * 0.54,
      yaw,
      label: vl.kind,
    });
  });

  // Counter boxes match the two trays, leaving a clear lane to each shop door.
  for (const b of buildings) {
    if (!b.hasStall) continue;
    for (const side of [-1, 1]) {
      const dx = side * b.width * .2, dz = b.depth * .5 + 1.47;
      colliders.push({
        kind: 'box', label: 'market counter', yaw: b.yaw, halfW: .70, halfD: .45,
        x: b.x + dx * Math.cos(b.yaw) + dz * Math.sin(b.yaw),
        z: b.z - dx * Math.sin(b.yaw) + dz * Math.cos(b.yaw),
      });
    }
  }

  // Two outlying farmsteads in Ribbon Fields.
  const farmCoords: Array<{ x: number; z: number; yaw: number }> = [
    { x: lmDefs.ribbon_fields.x + 14, z: lmDefs.ribbon_fields.z - 22, yaw: -0.6 },
    { x: lmDefs.ribbon_fields.x - 36, z: lmDefs.ribbon_fields.z + 24, yaw: 0.9 },
  ];
  farmCoords.forEach((fc, idx) => {
    // Shift the farm into the adjoining field if a seeded bend occupies its plot.
    for (let i = 0; i < 12 && !isClearOfRoads(fc.x, fc.z, 7); i++) fc.z += idx ? 3 : -3;
    const fy = terrainHeightAt(fc.x, fc.z);
    buildings.push({
      id: `farmstead_${idx}`,
      kind: 'farmstead',
      x: fc.x,
      y: fy,
      z: fc.z,
      yaw: fc.yaw,
      width: 9.2,
      depth: 6.4,
      height: 4.4,
      roofHeight: 3.5,
      wallColor: 0xe2d2b5,
      roofColor: 0x4d433b,
      shutterColor: 0x7b4c34,
      hasChimney: true,
      hasStall: false,
      hasWashLine: idx === 0,
      variant: idx,
    });
    colliders.push({
      kind: 'box',
      x: fc.x,
      z: fc.z,
      halfW: 5.0,
      halfD: 3.5,
      yaw: fc.yaw,
      label: 'farmstead',
    });
  });

  // Northlight Ridge lookout cabin.
  const cabinX = lmDefs.northlight_ridge.x - 10;
  const cabinZ = lmDefs.northlight_ridge.z - 12;
  const cabinY = terrainHeightAt(cabinX, cabinZ);
  buildings.push({
    id: 'ridge_cabin',
    kind: 'cabin',
    x: cabinX,
    y: cabinY,
    z: cabinZ,
    yaw: 0.55,
    width: 6.6,
    depth: 5.4,
    height: 3.6,
    roofHeight: 2.9,
    wallColor: 0x6e513b,
    roofColor: 0x2e3b46,
    shutterColor: 0xc2934b,
    hasChimney: true,
    hasStall: false,
    hasWashLine: false,
    variant: 0,
  });
  colliders.push({
    kind: 'box',
    x: cabinX,
    z: cabinZ,
    halfW: 3.6,
    halfD: 3.0,
    yaw: 0.55,
    label: 'cabin',
  });

  // Reedwater fishing jetty extending west into the pond.
  buildings.push({
    id: 'reedwater_jetty',
    kind: 'jetty',
    x: pondX + 24,
    y: pondWaterY + 0.55,
    z: pondZ + 2,
    yaw: -Math.PI / 2,
    width: 2.8,
    depth: 16.0,
    height: 0.35,
    roofHeight: 0,
    wallColor: 0x6b543f,
    roofColor: 0x523e2e,
    shutterColor: 0x3b6579,
    hasChimney: false,
    hasStall: false,
    hasWashLine: false,
    variant: 0,
  });

  // Terraced crop steps at Ribbon Fields (visual stone walls + crop bands).
  const terraces: TerraceStep[] = [];
  const cropKinds: TerraceStep['cropKind'][] = ['grain', 'blossom', 'lavender', 'orchard'];
  for (let i = 0; i < 6; i++) {
    const tx = lmDefs.ribbon_fields.x - 16 + i * 7.5;
    const tz = lmDefs.ribbon_fields.z - 6 + i * 11;
    const terrace = {
      x: tx,
      y: terrainHeightAt(tx, tz),
      z: tz,
      yaw: -0.35,
      length: 36 - Math.abs(i - 2.5) * 4,
      height: 1.5,
      cropKind: cropKinds[i % cropKinds.length],
    };
    // Split the actual rendered wall into road-safe runs. The distance to a
    // polyline is 1-Lipschitz, so padding by half a cell protects its entire length.
    const cells = Math.ceil(terrace.length / 0.5);
    const step = terrace.length / cells;
    const cos = Math.cos(terrace.yaw), sin = Math.sin(terrace.yaw);
    let start = -1;
    const emit = (end: number) => {
      if (start < 0 || (end - start) * step < 1) return;
      const offset = -terrace.length / 2 + (start + end) * step / 2;
      const x = tx + offset * cos, z = tz - offset * sin;
      const segment = { ...terrace, x, z, y: terrainHeightAt(x, z), length: (end - start) * step };
      terraces.push(segment);
      colliders.push({ kind: 'box', x, z, yaw: segment.yaw,
        halfW: segment.length / 2, halfD: 0.45, label: 'terrace_wall' });
    };
    for (let j = 0; j <= cells; j++) {
      const offset = -terrace.length / 2 + (j + 0.5) * step;
      const safe = j < cells && isClearOfRoads(tx + offset * cos, tz - offset * sin, 1.5 + step / 2);
      if (safe && start < 0) start = j;
      if (!safe && start >= 0) { emit(j); start = -1; }
    }
  }

  // Seats / resting spots (6+ across valley, each with clear exit and scenic framing!).
  const makeSeat = (
    id: string,
    label: string,
    kind: Seat['kind'],
    x: number,
    z: number,
    targetX: number,
    targetZ: number,
    targetYOffset = 2,
  ): Seat => {
    const y = surfaceHeightAt(x, z);
    const facingYaw = Math.atan2(targetX - x, targetZ - z);
    const fx = Math.sin(facingYaw);
    const fz = Math.cos(facingYaw);
    return {
      id,
      label,
      kind,
      x,
      y,
      z,
      facingYaw,
      approachX: x + fx * 1.4,
      approachZ: z + fz * 1.4,
      exitX: x + fx * 1.45,
      exitZ: z + fz * 1.45,
      viewTargetX: targetX,
      viewTargetY: surfaceHeightAt(targetX, targetZ) + targetYOffset,
      viewTargetZ: targetZ,
    };
  };

  const seats: Seat[] = [
    makeSeat('seat_oak', 'Oak Overlook Bench', 'overlook', lmDefs.lantern_oak.x - 3.8, lmDefs.lantern_oak.z - 1.5, millX, millZ, 9),
    makeSeat('seat_bridge', 'South Bank Bench', 'bench', mainB.x + 8.5, mainB.z + mainB.length * 0.5 + 8.5, mainB.x - 6, mainB.z, 2),
    makeSeat('seat_square', 'Fountain Bench', 'bench', lmDefs.mill_green.x - 6.8, lmDefs.mill_green.z + 5.2, millX, millZ, 8),
    makeSeat('seat_orchard', 'Orchard Terrace Bench', 'overlook', lmDefs.ribbon_fields.x - 24, lmDefs.ribbon_fields.z + 2, mainB.x, mainB.z, 3),
    makeSeat('seat_ridge', 'Northlight Crest Bench', 'overlook', lmDefs.northlight_ridge.x + 3.5, lmDefs.northlight_ridge.z + 5.5, lmDefs.mill_green.x, lmDefs.mill_green.z, 4),
    makeSeat('seat_pond', 'Reedwater Jetty Bench', 'bench', pondX + 26, pondZ - 4, pondX - 18, pondZ + 2, 1),
    makeSeat('seat_wood', 'Mossy Fallen Log', 'log', lmDefs.copper_wood.x + 6, lmDefs.copper_wood.z - 5, lmDefs.copper_wood.x - 18, lmDefs.copper_wood.z + 12, 3),
  ];
  // Seats and logs are solid where their footprint does not intrude into a traversable road corridor.
  const fences: FenceSegment[] = [];
  const addFenceRun = (pts: Vec2[], kind: FenceSegment['kind']) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const length = Math.hypot(dx, dz);
      const midX = (a.x + b.x) * 0.5;
      const midZ = (a.z + b.z) * 0.5;
      const yaw = Math.atan2(dx, dz);
      fences.push({
        x1: a.x,
        y1: terrainHeightAt(a.x, a.z),
        z1: a.z,
        x2: b.x,
        y2: terrainHeightAt(b.x, b.z),
        z2: b.z,
        kind,
      });
      // Keep collision aligned with the rendered fence's local +Z axis.
      const halfThickness = kind === 'stone_wall' ? 0.325 : kind === 'blue_gate' ? 0.11 : 0.09;
      colliders.push({
        kind: 'box',
        x: midX,
        z: midZ,
        halfW: halfThickness,
        halfD: length * 0.5 + (kind === 'stone_wall' ? 0 : halfThickness),
        yaw,
        label: `fence:${kind}`,
      });
    }
  };

  // Iconic rustic fence right next to Lantern Oak where the bicycle leans!
  addFenceRun(
    [
      { x: lmDefs.lantern_oak.x + 3.2, z: lmDefs.lantern_oak.z + 1.5 },
      { x: lmDefs.lantern_oak.x + 4.4, z: lmDefs.lantern_oak.z - 3.5 },
      { x: lmDefs.lantern_oak.x + 6.6, z: lmDefs.lantern_oak.z - 8.5 },
      { x: lmDefs.lantern_oak.x + 9.2, z: lmDefs.lantern_oak.z - 13.5 },
    ],
    'wood',
  );
  // Blue gate leading toward Reedwater west path!
  addFenceRun(
    [
      { x: -16, z: 62 },
      { x: -16, z: 57 },
    ],
    'blue_gate',
  );
  // Low stone wall by Stonebow approach & orchard terrace.
  addFenceRun(
    [
      { x: mainB.x - 12, z: mainB.z + 17 },
      { x: mainB.x - 5.5, z: mainB.z + 16 },
    ],
    'stone_wall',
  );
  addFenceRun(
    [
      { x: mainB.x + 5.5, z: mainB.z + 16 },
      { x: mainB.x + 13, z: mainB.z + 18 },
    ],
    'stone_wall',
  );

  // Signposts echoing shape motifs at forks.
  const signposts: Signpost[] = [
    {
      id: 'sign_oak',
      x: lmDefs.lantern_oak.x - 4.2,
      y: terrainHeightAt(lmDefs.lantern_oak.x - 4.2, lmDefs.lantern_oak.z - 8),
      z: lmDefs.lantern_oak.z - 8,
      yaw: 0.3,
      motif: 'pennant',
      label: 'Mill Green',
    },
    {
      id: 'sign_water_fork',
      x: mainB.x - 7.5,
      y: terrainHeightAt(mainB.x - 7.5, mainB.z + 18),
      z: mainB.z + 18,
      yaw: -1.1,
      motif: 'gate',
      label: 'Reedwater',
    },
    {
      id: 'sign_ridge_fork',
      x: lmDefs.mill_green.x - 10,
      y: terrainHeightAt(lmDefs.mill_green.x - 10, lmDefs.mill_green.z - 34),
      z: lmDefs.mill_green.z - 34,
      yaw: 0.55,
      motif: 'cairn',
      label: 'Northlight Ridge',
    },
    {
      id: 'sign_orchard_fork',
      x: lmDefs.mill_green.x + 28,
      y: terrainHeightAt(lmDefs.mill_green.x + 28, lmDefs.mill_green.z - 6),
      z: lmDefs.mill_green.z - 6,
      yaw: 1.5,
      motif: 'pennant',
      label: 'Ribbon Fields',
    },
  ];

  // Trees — hero leaning oak first, then clustered groves by biome while preserving opening sightline!
  const tRng = createStream(GENERATOR_VERSION, seed, 'trees');
  const trees: TreeRecord[] = [];

  // Hero Lantern Oak arching gently over the left side of the spawn view!
  const oakTreeX = lmDefs.lantern_oak.x - 5.2;
  const oakTreeZ = lmDefs.lantern_oak.z - 2.6;
  const oakTreeY = terrainHeightAt(oakTreeX, oakTreeZ);
  trees.push({
    id: 'hero_lantern_oak',
    kind: 'hero_oak',
    x: oakTreeX,
    y: oakTreeY,
    z: oakTreeZ,
    scale: 1.0,
    height: 11.2,
    trunkRadius: 0.85,
    crownRadius: 6.4,
    yaw: 0.15,
    leanX: 0.42,
    leanZ: -0.14,
    colorOffset: 0.62,
    seasonOffset: 0.18,
  });
  colliders.push({ kind: 'circle', x: oakTreeX, z: oakTreeZ, radius: 1.05, label: 'hero_oak' });

  // Framing right-side autumn tree near Lantern Oak (keeping center corridor open!).
  const flankX = lmDefs.lantern_oak.x + 9.5;
  const flankZ = lmDefs.lantern_oak.z - 10;
  trees.push({
    id: 'flank_oak_east',
    kind: 'autumn',
    x: flankX,
    y: terrainHeightAt(flankX, flankZ),
    z: flankZ,
    scale: 0.95,
    height: 9.8,
    trunkRadius: 0.56,
    crownRadius: 4.8,
    yaw: 1.2,
    leanX: -0.16,
    leanZ: 0.05,
    colorOffset: 0.28,
    seasonOffset: 0.32,
  });
  colliders.push({ kind: 'circle', x: flankX, z: flankZ, radius: 0.65, label: 'tree' });

  // Preserve scenic targets while finding a dry, unobstructed footprint and exit.
  const fixtureFree = createClearanceIndex(colliders);
  for (const [index, original] of seats.entries()) {
    const { id, label, kind, viewTargetX: tx, viewTargetZ: tz } = original;
    const lift = original.viewTargetY - surfaceHeightAt(tx, tz);
    for (let n = 0; n < 1024; n++) {
      const r = Math.sqrt(n) * 0.85;
      const x = original.x + r * Math.cos(n * 2.4);
      const z = original.z + r * Math.sin(n * 2.4);
      if (!isClearOfRoads(x, z, 1.4) || !fixtureFree(x, z, 1.4) || !isWalkableWater(x, z)) continue;
      const seat = makeSeat(id, label, kind, x, z, tx, tz, lift);
      const { exitX, exitZ, approachX, approachZ } = seat;
      if (!fixtureFree(exitX, exitZ, 0.6) || !isWalkableWater(exitX, exitZ) ||
          !fixtureFree(approachX, approachZ, 0.6) || !isWalkableWater(approachX, approachZ) ||
          Math.abs(seat.y - surfaceHeightAt(exitX, exitZ)) > 0.6) continue;
      seats[index] = seat;
      break;
    }
    const seat = seats[index];
    colliders.push({ kind: 'box', x: seat.x, z: seat.z, yaw: seat.facingYaw,
      halfW: kind === 'log' ? 1.2 : 1.08, halfD: 0.36, label: kind === 'log' ? 'fallen_log' : 'bench' });
  }

  const isInOpeningSightline = (x: number, z: number): boolean => {
    // Keep narrow corridor from oak (0,150) to windmill (57,-87) free of trunk blockers!
    const ax = lmDefs.lantern_oak.x;
    const az = lmDefs.lantern_oak.z;
    const bx = millX;
    const bz = millZ;
    const abx = bx - ax;
    const abz = bz - az;
    const lenSq = abx * abx + abz * abz;
    const t = clamp(((x - ax) * abx + (z - az) * abz) / lenSq, 0, 1);
    const cx = ax + abx * t;
    const cz = az + abz * t;
    const d = dist2D(x, z, cx, cz);
    // Wider clear window right near spawn & square.
    return t > 0.03 && t < 0.92 && d < 12.5;
  };

  const isClearOfBuildings = (x: number, z: number, minPad: number): boolean => {
    for (let i = 0; i < buildings.length; i++) {
      const b = buildings[i];
      const rad = Math.max(b.width, b.depth) * 0.55 + minPad;
      if (dist2D(x, z, b.x, b.z) < rad) return false;
    }
    return true;
  };

  const tryAddTree = (kind: TreeRecord['kind'], x: number, z: number, minSpacing: number, addCollider: boolean) => {
    if (portGround(x,z))return false;
    if (Math.abs(x) > HALF_SIZE - 26 || Math.abs(z) > HALF_SIZE - 26) return false;
    if (isInOpeningSightline(x, z)) return false;
    if (!isClearOfRoads(x, z, 2.5)) return false;
    if (!isClearOfBuildings(x, z, 2.8)) return false;
    if (riverInfoAt(x, z).distToEdge < 3.5) return false;
    for (let i = 0; i < seats.length; i++) {
      if (dist2D(x, z, seats[i].x, seats[i].z) < 4.5) return false;
    }
    for (let i = 0; i < trees.length; i++) {
      if (dist2D(x, z, trees[i].x, trees[i].z) < minSpacing) return false;
    }
    const scale = tRng.range(0.78, 1.28);
    const height =
      kind === 'spruce'
        ? tRng.range(11.5, 18.0) * scale
        : kind === 'orchard'
          ? tRng.range(4.4, 5.8) * scale
          : tRng.range(7.8, 13.0) * scale;
    const tr =
      kind === 'spruce'
        ? 0.38 * scale
        : kind === 'orchard'
          ? 0.24 * scale
          : 0.44 * scale;
    trees.push({
      id: `tree_${trees.length}`,
      kind,
      x,
      y: terrainHeightAt(x, z),
      z,
      scale,
      height,
      trunkRadius: tr,
      crownRadius: (kind === 'spruce' ? 2.9 : kind === 'orchard' ? 2.6 : 4.2) * scale,
      yaw: tRng.range(0, Math.PI * 2),
      leanX: tRng.range(-0.1, 0.1),
      leanZ: tRng.range(-0.1, 0.1),
      colorOffset: tRng.next(),
      seasonOffset: tRng.next(),
    });
    if (addCollider) {
      colliders.push({ kind: 'circle', x, z, radius: tr * 1.15, label: kind });
    }
    return true;
  };

  // Orchard rows in Ribbon Fields!
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 5; col++) {
      const ox = lmDefs.ribbon_fields.x - 18 + col * 9.5 + row * 1.8;
      const oz = lmDefs.ribbon_fields.z - 28 + row * 10.5;
      tryAddTree('orchard', ox, oz, 5.2, true);
    }
  }

  // Northlight Ridge spruce forest.
  for (let i = 0; i < 110; i++) {
    const a = tRng.range(0, Math.PI * 2);
    const rad = Math.sqrt(tRng.next()) * 115;
    tryAddTree(
      'spruce',
      lmDefs.northlight_ridge.x + Math.cos(a) * rad,
      lmDefs.northlight_ridge.z + Math.sin(a) * rad * 0.72,
      6.8,
      true,
    );
  }

  // Copper Wood tall autumn trunks.
  for (let i = 0; i < 95; i++) {
    const a = tRng.range(0, Math.PI * 2);
    const rad = Math.sqrt(tRng.next()) * 108;
    const kind: TreeRecord['kind'] = tRng.chance(0.7) ? 'autumn' : 'birch';
    tryAddTree(
      kind,
      lmDefs.copper_wood.x + Math.cos(a) * rad,
      lmDefs.copper_wood.z + Math.sin(a) * rad,
      6.5,
      true,
    );
  }

  // General valley clusters framing the meadow & distant hillsides.
  const clusterCenters: Array<{ x: number; z: number; kind: TreeRecord['kind']; count: number; rad: number }> = [
    { x: 95, z: 125, kind: 'autumn', count: 38, rad: 78 },
    { x: 185, z: 115, kind: 'oak', count: 34, rad: 82 },
    { x: -165, z: -78, kind: 'spruce', count: 40, rad: 75 },
    { x: 165, z: -205, kind: 'spruce', count: 38, rad: 80 },
    { x: -30, z: -30, kind: 'birch', count: 14, rad: 34 },
    { x: -245, z: 140, kind: 'autumn', count: 28, rad: 65 },
  ];
  for (const cl of clusterCenters) {
    for (let i = 0; i < cl.count; i++) {
      const a = tRng.range(0, Math.PI * 2);
      const rad = Math.sqrt(tRng.next()) * cl.rad;
      tryAddTree(cl.kind, cl.x + Math.cos(a) * rad, cl.z + Math.sin(a) * rad, 7.2, true);
    }
  }

  // Groups with openings frame the first descent, leaving the mill corridor clear.
  for (const [x,z,count] of [[-21,123,20],[30,108,16],[-35,69,20],[48,7,12],[-72,110,18]]) {
    for (let i=0; i<count; i++) {
      const a = i*2.4, r = 4.2*Math.sqrt(i);
      tryAddTree(i%5===0 ? 'birch' : i%3===0 ? 'oak' : 'autumn',
        x+Math.cos(a)*r,z+Math.sin(a)*r,6.1,true);
    }
  }

  // Scattered boulders & river stones.
  const rRng = createStream(GENERATOR_VERSION, seed, 'rocks');
  const rocks: RockRecord[] = [];
  for (let i = 0; i < 65; i++) {
    const rs = river[Math.floor(rRng.next() * river.length)];
    const side = rRng.sign();
    const distFromCenter = rs.halfWidth * rRng.range(0.84, 1.38);
    const rx = rs.x + -rs.dirZ * side * distFromCenter;
    const rz = rs.z + rs.dirX * side * distFromCenter;
    if (Math.hypot(rx - mainB.x, rz - mainB.z) < 12) continue;
    if (Math.hypot(rx - westB.x, rz - westB.z) < 10) continue;
    rocks.push({
      id: `rrock_${i}`,
      x: rx,
      y: Math.max(terrainHeightAt(rx, rz), rs.waterY - 0.3),
      z: rz,
      scaleX: rRng.range(0.65, 1.85),
      scaleY: rRng.range(0.38, 0.95),
      scaleZ: rRng.range(0.65, 1.65),
      yaw: rRng.range(0, Math.PI * 2),
      isRiver: true,
    });
  }
  for (let i = 0; i < 70; i++) {
    const rx = rRng.range(-285, 285);
    const rz = rRng.range(-285, 250);
    if (!isClearOfRoads(rx, rz, 3.0)) continue;
    if (seats.some(s => dist2D(rx, rz, s.x, s.z) < 4.5)) continue;
    if (!isClearOfBuildings(rx, rz, 3.5)) continue;
    if (riverInfoAt(rx, rz).distToEdge < 4.5) continue;
    rocks.push({
      id: `rock_${i}`,
      x: rx,
      y: terrainHeightAt(rx, rz),
      z: rz,
      scaleX: rRng.range(0.8, 2.6),
      scaleY: rRng.range(0.6, 1.9),
      scaleZ: rRng.range(0.8, 2.4),
      yaw: rRng.range(0, Math.PI * 2),
      isRiver: false,
    });
  }

  // Boulders and river stones are solid; use their horizontal footprint, not visual height.
  rocks.forEach((rock) => {
    // River stones are decorative and may sit inside the river/bridge approach.
    // Keep larger field boulders solid; their generator already enforces road clearance.
    if (rock.isRiver) return;
    colliders.push({
      kind: 'circle',
      x: rock.x,
      z: rock.z,
      radius: Math.max(rock.scaleX, rock.scaleZ) * 0.42,
      label: 'boulder',
    });
  });

  // Spawn & parked bicycle right beside the fence at Lantern Oak!
  const spawnX = lmDefs.lantern_oak.x;
  const spawnZ = lmDefs.lantern_oak.z;
  const spawnY = surfaceHeightAt(spawnX, spawnZ);
  // Facing north-northeast directly along the opening road toward bridge and windmill!
  const spawnYaw = Math.PI - 0.14; // Three.js model forward +Z rotated toward -Z/east

  const bikeX = lmDefs.lantern_oak.x + 1.85;
  const bikeZ = lmDefs.lantern_oak.z - 2.2;
  const bikeY = surfaceHeightAt(bikeX, bikeZ);

  // Iconic distant natural rock arch silhouette on high eastern ridge!
  const archX = 275;
  const archZ = -210;
  const archLandmark = {
    x: archX,
    y: terrainHeightAt(archX, archZ) - 2,
    z: archZ,
    yaw: -0.65,
    scale: 1.0,
  };

  // Quantized layout hash (invariant to season, time, quality, tile order).
  const hashInputs: number[] = [GENERATOR_VERSION, seed];
  landmarkList.forEach((l) => hashInputs.push(l.x, l.y, l.z));
  roads.forEach((r) => hashInputs.push(r.length, r.maxGrade));
  buildings.forEach((b) => hashInputs.push(b.x, b.y, b.z, b.yaw));
  const layoutHash = quantizeHash(hashInputs);

  const base = {
    generatorVersion: GENERATOR_VERSION,
    seed,
    size: WORLD_SIZE,
    halfSize: HALF_SIZE,
    landmarks,
    landmarkList,
    roads,
    river,
    pond: { x: pondX, z: pondZ, radiusX: pondRadiusX, radiusZ: pondRadiusZ, waterY: pondWaterY },
    outlet,
    waterfall: { x: 282, y: river[0].waterY - 1.5, z: 21, drop: 10.5 },
    bridges,
    buildings,
    trees,
    rocks,
    fences,
    seats,
    signposts,
    terraces,
    colliders,
    spawn: { x: spawnX, y: spawnY, z: spawnZ, yaw: spawnYaw },
    initialBike: { x: bikeX, y: bikeY, z: bikeZ, yaw: spawnYaw },
    archLandmark,
    terrainHeightAt,
    terrainNormalAt,
    deckHeightAt,
    surfaceHeightAt,
    roadInfoAt,
    riverInfoAt,
    isWalkableWater,
    layoutHash,
  };
  const dream = layoutDream(base);

  // Add a second age of trees after the original layout is settled. Protect
  // soft wildlife routes as well as physical objects and the two grove views.
  const grove = createStream(GENERATOR_VERSION, seed, 'woodland margins');
  const clear = createClearanceIndex(colliders);

  for (const [anchor, pockets] of [[lmDefs.copper_wood, 14], [lmDefs.northlight_ridge, 7]] as const) {
    for (let j = 0; j < pockets; j++) {
      const a = j * 2.4, distance = j < 4 ? 18 : grove.range(24, 82);
      const cx = anchor.x + Math.sin(a) * distance, cz = anchor.z + Math.cos(a) * distance;
      for (let n = 0; n < 9; n++) {
        const x = cx + grove.range(-12, 12), z = cz + grove.range(-11, 11);
        if (!clear(x, z, 1.45) || Math.hypot(x-anchor.x,z-anchor.z) < 9 ||
            dream.wild.some(h => Math.hypot(h.x-x,h.z-z) < 5.6) ||
            dream.sites.some(h => Math.hypot(h.x-x,h.z-z) < 10)) continue;
        const kind = anchor === lmDefs.northlight_ridge ? 'spruce' : grove.chance(.58) ? 'birch' : 'autumn';
        if (!tryAddTree(kind, x, z, 4.7, true)) continue;
        const sapling = trees[trees.length - 1];
        const ratio = grove.range(.60, .91);
        sapling.height *= ratio;
        sapling.crownRadius *= ratio;
        sapling.scale *= ratio;
        sapling.trunkRadius *= ratio;
        colliders[colliders.length - 1].radius = sapling.trunkRadius * 1.15;
      }

    }
  }
  const world = { ...base, dream };
  dream.beds = reserveBeds(world);
  const outer = populate(world);
  dream.districts = outer.sites;
  dream.scenery = outer.scenery;
  return world;

}

export function validateWorld(world: WorldSpec): ValidationReport {
  const issues: string[] = [];

  // Connectivity check via BFS over landmark edges.
  const adj = new Map<LandmarkId, LandmarkId[]>();
  world.landmarkList.forEach((l) => adj.set(l.id, []));
  world.roads.forEach((r) => {
    adj.get(r.from)?.push(r.to);
    adj.get(r.to)?.push(r.from);
  });
  const visited = new Set<LandmarkId>();
  const queue: LandmarkId[] = ['lantern_oak'];
  visited.add('lantern_oak');
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const nxt of adj.get(cur) ?? []) {
      if (!visited.has(nxt)) {
        visited.add(nxt);
        queue.push(nxt);
      }
    }
  }
  if (visited.size !== world.landmarkList.length) {
    issues.push(`Disconnected landmarks: reached ${visited.size}/${world.landmarkList.length}`);
  }

  if (world.bridges.length < 2) {
    issues.push(`Expected at least 2 bridges, found ${world.bridges.length}`);
  }
  if (world.seats.length < 5) {
    issues.push(`Expected at least 5 seats, found ${world.seats.length}`);
  }

  // Spawn clearance check.
  for (const c of world.colliders) {
    if (c.kind === 'circle' && dist2D(world.spawn.x, world.spawn.z, c.x, c.z) < (c.radius ?? 0) + 0.9) {
      issues.push(`Spawn collides with ${c.label ?? 'collider'}`);
    }
  }

  // Check bridge decks lie above water.
  for (const b of world.bridges) {
    if (b.deckY <= b.riverY + 0.5) {
      issues.push(`Bridge ${b.id} deck (${b.deckY.toFixed(2)}) too close to water (${b.riverY.toFixed(2)})`);
    }
  }

  const firstRideLength =
    (world.roads.find((r) => r.id === 'oak_to_bridge')?.length ?? 0) +
    (world.roads.find((r) => r.id === 'bridge_to_mill')?.length ?? 0);

  const longCircuitLength = ['bridge_to_mill', 'mill_to_ridge', 'ridge_to_reedwater', 'reedwater_to_wood', 'wood_to_oak', 'oak_to_bridge'].reduce(
    (sum, id) => sum + (world.roads.find((r) => r.id === id)?.length ?? 0),
    0,
  );

  const maxMainGrade = world.roads
    .filter((r) => r.kind === 'main')
    .reduce((m, r) => Math.max(m, r.maxGrade), 0);

  const free = createClearanceIndex(world.colliders);
  if (maxMainGrade > 0.10) issues.push('Main road grade exceeds 10%');
  for (const road of world.roads) {
    if (road.kind === 'foot') continue;
    // The graph can be connected while the track itself crosses deep water.
    for (let i = 1; i < road.points.length; i++) {
      const a = road.points[i - 1], b = road.points[i];
      const steps = Math.ceil(b.dist - a.dist);
      let blocked = false;
      for (let j = 0; j <= steps; j++) {
        const t = j / Math.max(1, steps);
        const x = a.x + (b.x-a.x)*t, z = a.z + (b.z-a.z)*t;
        if (!free(x,z, 0.89)) {
          const blocker = world.colliders.find((collider) => {
            const dx = x - collider.x, dz = z - collider.z;
            if (collider.kind === 'circle') return Math.hypot(dx, dz) < (collider.radius ?? 0.5) + 0.89;
            const cos = Math.cos(collider.yaw ?? 0), sin = Math.sin(collider.yaw ?? 0);
            const localX = cos * dx - sin * dz, localZ = sin * dx + cos * dz;
            const halfW = collider.halfW ?? 2, halfD = collider.halfD ?? 2;
            const closestX = Math.max(-halfW, Math.min(halfW, localX));
            const closestZ = Math.max(-halfD, Math.min(halfD, localZ));
            return Math.hypot(localX - closestX, localZ - closestZ) < 0.89;
          });
          issues.push(road.id + ' blocked by ' + (blocker?.label ?? 'an obstacle') + ' near ' + Math.round(a.dist) + ' m');
          blocked = true;
          break;
        }
        if (!world.isWalkableWater(x,z)) {
          issues.push(road.id + ' intersects deep water near ' + Math.round(a.dist) + ' m');
          blocked = true;
          break;
        }
      }
      if (blocked) break;
    }
  }

  // Simple mill visibility check from spawn eye height (1.6m).
  const mill = world.buildings.find((b) => b.kind === 'windmill');
  let millVisibleFromOak = false;
  if (mill) {
    millVisibleFromOak = true;
    const eyeY = world.spawn.y + 1.65;
    const topY = mill.y + mill.height + 2.5;
    for (let i = 1; i <= 16; i++) {
      const t = i / 17;
      const sx = world.spawn.x + (mill.x - world.spawn.x) * t;
      const sz = world.spawn.z + (mill.z - world.spawn.z) * t;
      const rayY = eyeY + (topY - eyeY) * t;
      if (world.surfaceHeightAt(sx, sz) > rayY) {
        millVisibleFromOak = false;
        break;
      }
    }
  }

  return {
    valid: issues.length === 0,
    seed: world.seed,
    layoutHash: world.layoutHash,
    issues,
    stats: {
      landmarkCount: world.landmarkList.length,
      roadCount: world.roads.length,
      bridgeCount: world.bridges.length,
      buildingCount: world.buildings.length,
      seatCount: world.seats.length,
      treeCount: world.trees.length,
      maxMainGrade,
      firstRideLength,
      longCircuitLength,
      millVisibleFromOak,
    },
  };
}
