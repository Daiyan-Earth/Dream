import { commute, onShift } from './commute';
import { createClearanceIndex } from '../world/clearance';
import * as THREE from 'three';
import { Season, Weather, WorldSpec } from '../types';
import { createStream } from '../world/rng';
import { PaintTextures } from '../paint/atlas';
import { createPaintedSolidMaterial, PaintUniforms } from '../paint/shaders';

interface Resident {
  group: THREE.Group;
  armL: THREE.Object3D;
  armR: THREE.Object3D;
  legL: THREE.Object3D;
  legR: THREE.Object3D;
  name: string;
  role: string;
  path: {x: number; z: number}[];
  along: number;
  speed: number;
  phase: number;
  curX: number;
  curZ: number;
  dodgeTimer: number;
  dodgeDir: number;
}

interface Sheep {
  group: THREE.Group;
  headPivot: THREE.Group;
  legs: THREE.Object3D[];
  homeX: number;
  homeZ: number;
  x: number;
  z: number;
  yaw: number;
  phase: number;
  grazeTimer: number;
}

interface Duck {
  group: THREE.Group;
  angle: number;
  radiusX: number;
  radiusZ: number;
  speed: number;
  phase: number;
}

interface Bird {
  group: THREE.Group;
  wingL: THREE.Group;
  wingR: THREE.Group;
  cx: number;
  cy: number;
  cz: number;
  rx: number;
  rz: number;
  speed: number;
  angle: number;
  phase: number;
}

interface SmokePuff {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  origin: THREE.Vector3;
  age: number;
  life: number;
  driftX: number;
  driftZ: number;
  baseScale: number;
}

interface MistBank {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  baseX: number;
  baseY: number;
  baseZ: number;
  driftSpeed: number;
  phase: number;
  baseScaleX: number;
  baseScaleY: number;
  maxOpacity: number;
}

export interface LivingWorld {
  group: THREE.Group;
  notifyBell: (bx: number, bz: number) => void;
  update: (
    dt: number,
    time: number,
    hour: number,
    season: Season,
    weather: Weather,
    playerX: number,
    playerY: number,
    playerZ: number,
  ) => void;
  dispose: () => void;
}

/** Build a crossed pair of vertical tapered quads so rain streaks read clearly from any camera angle. */
function buildCrossedStreakGeometry(): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const w = 0.045;
  const h = 1.45;
  const positions = new Float32Array([
    // Plane 1 (XY)
    -w, -h * 0.5, 0,  w, -h * 0.5, 0,  w, h * 0.5, 0,
    -w, -h * 0.5, 0,  w,  h * 0.5, 0, -w, h * 0.5, 0,
    // Plane 2 (ZY)
    0, -h * 0.5, -w,  0, -h * 0.5, w,  0, h * 0.5, w,
    0, -h * 0.5, -w,  0,  h * 0.5, w,  0, h * 0.5, -w,
  ]);
  const uvs = new Float32Array([
    0, 0, 1, 0, 1, 1,
    0, 0, 1, 1, 0, 1,
    0, 0, 1, 0, 1, 1,
    0, 0, 1, 1, 0, 1,
  ]);
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/** Build a swept curved swallow wing (origin at shoulder, extends along +X). */
function buildSweptWingGeometry(side: 1 | -1): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.quadraticCurveTo(0.28 * side, 0.14, 0.62 * side, 0.02);
  shape.quadraticCurveTo(0.42 * side, -0.1, 0.2 * side, -0.12);
  shape.quadraticCurveTo(0.08 * side, -0.1, 0, -0.06);
  shape.closePath();
  const geo = new THREE.ShapeGeometry(shape, 5);
  geo.rotateX(-Math.PI * 0.5);
  geo.computeVertexNormals();
  return geo;
}

export function createLivingWorld(
  world: WorldSpec,
  textures: PaintTextures,
  uniforms: PaintUniforms,
  smokeOrigins: THREE.Vector3[],
): LivingWorld {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const rng = createStream(1, world.seed, 'living_world');

  const makeMat = (color: number, snowCap = false) =>
    track(
      createPaintedSolidMaterial({
        color,
        brushTex: textures.brushGrain,
        uniforms,
        scale: 1.6,
        useLocalSpace: true,
        snowCap,
      }),
    );

  const skinMat = makeMat(0xe2b794);
  const woolMat = makeMat(0xf0e9d8);
  const woolTintMat = makeMat(0xe5dac4);
  const sheepDarkMat = makeMat(0x413936);
  const chickenMat = makeMat(0xdca963);
  const chickenWhiteMat = makeMat(0xf1eadb);
  const combMat = makeMat(0xb84134);
  const beakMat = makeMat(0xdf9f3a);
  const duckBodyMat = makeMat(0x526b5c);
  const duckHeadMat = makeMat(0x2d6254);
  const duckBrownMat = makeMat(0x8b6c4f);
  const birdMat = makeMat(0x2b3242);
  const apronMat = makeMat(0xeee5d2);
  const bootMat = makeMat(0x4c3728);
  const hairDarkMat = makeMat(0x3e2d24);
  const hairWarmMat = makeMat(0x7c4f2c);
  const strawHatMat = makeMat(0xd3b679);
  const hatDarkMat = makeMat(0x3c342e);

  // 1. 8 SCULPTED VILLAGE RESIDENTS (flared coats, scarves, swinging limbs, varied hats)
  const mg = world.landmarks.mill_green;
  const rf = world.landmarks.ribbon_fields;
  const rw = world.landmarks.reedwater;
  const br = world.bridges[0];

  const free = createClearanceIndex(world.colliders);
  const walkable = (x: number, z: number) => free(x,z) && world.isWalkableWater(x,z);
  const residentDefs = [
    { name: 'Clara', role: 'Baker', coat: 0x9b4d37, scarf: 0xe6cfa8, hat: 'kerchief', hx: mg.x - 16, hz: mg.z - 5, wx: mg.x - 8, wz: mg.z + 2 },
    { name: 'Thomas', role: 'Miller', coat: 0x7b7568, scarf: 0x8d4a3a, hat: 'cap', hx: mg.x + 12, hz: mg.z - 16, wx: mg.x + 2, wz: mg.z - 4 },
    { name: 'Maren', role: 'Shepherd', coat: 0x4c6e58, scarf: 0xd9a85b, hat: 'brim', hx: mg.x + 20, hz: mg.z - 6, wx: mg.x - 14, wz: mg.z + 22 },
    { name: 'Elias', role: 'Gardener', coat: 0x5c7344, scarf: 0xd8d0be, hat: 'straw', hx: rf.x - 18, hz: rf.z + 10, wx: rf.x - 4, wz: rf.z - 4 },
    { name: 'Nora', role: 'Weaver', coat: 0x6b4f78, scarf: 0xe8c7b8, hat: 'kerchief', hx: mg.x - 18, hz: mg.z + 12, wx: mg.x - 4, wz: mg.z + 8 },
    { name: 'Bram', role: 'Angler', coat: 0x3b6578, scarf: 0xc96846, hat: 'cap', hx: rw.x + 32, hz: rw.z + 2, wx: rw.x + 17.5, wz: rw.z + 2 },
    { name: 'Soren', role: 'Walker', coat: 0x6e4f38, scarf: 0x6c8899, hat: 'brim', hx: mg.x + 10, hz: mg.z + 16, wx: br.x + 6, wz: br.z - 12 },
    { name: 'Lin', role: 'Shopkeeper', coat: 0xb57b3c, scarf: 0x4a6b59, hat: 'straw', hx: mg.x + 16, hz: mg.z + 4, wx: mg.x + 6, wz: mg.z + 6 },
  ];

  // Shared sculpted resident geometries
  const coatPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.28, 0.0),
    new THREE.Vector2(0.24, 0.24),
    new THREE.Vector2(0.18, 0.44), // waist cinch
    new THREE.Vector2(0.22, 0.68), // chest
    new THREE.Vector2(0.2, 0.8),   // rounded shoulder slope
    new THREE.Vector2(0.09, 0.84),
    new THREE.Vector2(0.0, 0.84),
  ];
  const resCoatGeo = track(new THREE.LatheGeometry(coatPts, 14));
  const resApronGeo = track(new THREE.CylinderGeometry(0.16, 0.24, 0.48, 10, 1, true, -Math.PI * 0.34, Math.PI * 0.68));
  const resScarfGeo = track(new THREE.TorusGeometry(0.13, 0.048, 8, 14));
  const resArmGeo = track(new THREE.CapsuleGeometry(0.055, 0.36, 5, 8));
  const resHandGeo = track(new THREE.SphereGeometry(0.048, 7, 6));
  const resLegGeo = track(new THREE.CapsuleGeometry(0.062, 0.32, 5, 8));
  const resBootGeo = track(new THREE.BoxGeometry(0.12, 0.08, 0.2));
  const resHeadGeo = track(new THREE.SphereGeometry(0.135, 12, 10));
  const resHairGeo = track(new THREE.SphereGeometry(0.138, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.58));
  const brimGeo = track(new THREE.CylinderGeometry(0.28, 0.3, 0.032, 14));
  const crownGeo = track(new THREE.CylinderGeometry(0.125, 0.145, 0.12, 12));
  const capTopGeo = track(new THREE.SphereGeometry(0.145, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55));
  const capVisorGeo = track(new THREE.CylinderGeometry(0.14, 0.14, 0.025, 10, 1, false, -0.75, 1.5));
  const kerchiefGeo = track(new THREE.SphereGeometry(0.15, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.62));

  const residents: Resident[] = residentDefs.map((rd, i) => {
    const g = new THREE.Group();
    const coatMat = makeMat(rd.coat);
    const scarfMat = makeMat(rd.scarf);
    const hairMat = i % 2 === 0 ? hairDarkMat : hairWarmMat;

    // Legs
    const legL = new THREE.Group();
    legL.position.set(-0.085, 0.42, 0);
    const legMeshL = new THREE.Mesh(resLegGeo, sheepDarkMat);
    legMeshL.position.y = -0.18;
    const bootMeshL = new THREE.Mesh(resBootGeo, bootMat);
    bootMeshL.position.set(0, -0.37, 0.04);
    legL.add(legMeshL, bootMeshL);

    const legR = new THREE.Group();
    legR.position.set(0.085, 0.42, 0);
    const legMeshR = new THREE.Mesh(resLegGeo, sheepDarkMat);
    legMeshR.position.y = -0.18;
    const bootMeshR = new THREE.Mesh(resBootGeo, bootMat);
    bootMeshR.position.set(0, -0.37, 0.04);
    legR.add(legMeshR, bootMeshR);
    g.add(legL, legR);

    // Flared wool coat + subtle apron
    const coat = new THREE.Mesh(resCoatGeo, coatMat);
    coat.position.y = 0.36;
    g.add(coat);

    if (rd.role === 'Baker' || rd.role === 'Weaver' || rd.role === 'Shopkeeper') {
      const apron = new THREE.Mesh(resApronGeo, apronMat);
      apron.position.set(0, 0.62, 0.04);
      g.add(apron);
    }

    // Arms
    const armL = new THREE.Group();
    armL.position.set(-0.22, 1.08, 0);
    const armMeshL = new THREE.Mesh(resArmGeo, coatMat);
    armMeshL.position.y = -0.18;
    armMeshL.rotation.z = 0.14;
    const handL = new THREE.Mesh(resHandGeo, skinMat);
    handL.position.set(-0.03, -0.38, 0.01);
    armL.add(armMeshL, handL);

    const armR = new THREE.Group();
    armR.position.set(0.22, 1.08, 0);
    const armMeshR = new THREE.Mesh(resArmGeo, coatMat);
    armMeshR.position.y = -0.18;
    armMeshR.rotation.z = -0.14;
    const handR = new THREE.Mesh(resHandGeo, skinMat);
    handR.position.set(0.03, -0.38, 0.01);
    armR.add(armMeshR, handR);
    g.add(armL, armR);

    // Cozy scarf
    const scarf = new THREE.Mesh(resScarfGeo, scarfMat);
    scarf.rotation.x = Math.PI * 0.5;
    scarf.position.y = 1.18;
    g.add(scarf);

    // Head + hair
    const head = new THREE.Mesh(resHeadGeo, skinMat);
    head.scale.set(0.95, 1.08, 1.0);
    head.position.y = 1.34;
    g.add(head);

    const hair = new THREE.Mesh(resHairGeo, hairMat);
    hair.position.set(0, 1.36, -0.018);
    hair.rotation.x = -0.25;
    g.add(hair);

    // Varied headwear
    if (rd.hat === 'straw' || rd.hat === 'brim') {
      const hMat = rd.hat === 'straw' ? strawHatMat : hatDarkMat;
      const brim = new THREE.Mesh(brimGeo, hMat);
      brim.position.y = 1.43;
      const crown = new THREE.Mesh(crownGeo, hMat);
      crown.position.y = 1.49;
      g.add(brim, crown);
    } else if (rd.hat === 'cap') {
      const top = new THREE.Mesh(capTopGeo, hatDarkMat);
      top.position.set(0, 1.4, -0.01);
      const visor = new THREE.Mesh(capVisorGeo, hatDarkMat);
      visor.position.set(0, 1.4, 0.06);
      visor.rotation.x = 0.14;
      g.add(top, visor);
    } else {
      const kerch = new THREE.Mesh(kerchiefGeo, scarfMat);
      kerch.position.set(0, 1.37, -0.015);
      kerch.rotation.x = -0.3;
      g.add(kerch);
    }

    group.add(g);

    return {
      group: g,
      armL,
      armR,
      legL,
      legR,
      name: rd.name,
      role: rd.role,
      path: commute({x:rd.wx,z:rd.wz}, {x:rd.hx,z:rd.hz}, walkable),
      along: -1,
      speed: rng.range(1.1, 1.55),
      phase: i * 1.13,
      curX: rd.wx,
      curZ: rd.wz,
      dodgeTimer: 0,
      dodgeDir: i % 2 === 0 ? 1 : -1,
    };
  });

  // 2. 8 FLUFFY CLOUD-LIKE SHEEP grazing on Mill Green slope
  const puffGeo = track(new THREE.SphereGeometry(0.32, 10, 8));
  const sheepHeadGeo = track(new THREE.CapsuleGeometry(0.11, 0.18, 5, 8));
  const sheepEarGeo = track(new THREE.SphereGeometry(0.065, 6, 5));
  const sheepLegGeo = track(new THREE.CylinderGeometry(0.048, 0.036, 0.36, 7));
  const sheepList: Sheep[] = [];
  for (let i = 0; i < 8; i++) {
    const g = new THREE.Group();
    const wMat = i % 3 === 0 ? woolTintMat : woolMat;

    // Multi-puff organic fleece body
    const pCenter = new THREE.Mesh(puffGeo, wMat);
    pCenter.scale.set(1.05, 0.96, 1.35);
    pCenter.position.set(0, 0.56, 0);
    const pFront = new THREE.Mesh(puffGeo, wMat);
    pFront.scale.set(0.92, 0.88, 0.92);
    pFront.position.set(0, 0.58, 0.28);
    const pBack = new THREE.Mesh(puffGeo, wMat);
    pBack.scale.set(0.96, 0.92, 0.94);
    pBack.position.set(0, 0.56, -0.28);
    const pSideL = new THREE.Mesh(puffGeo, wMat);
    pSideL.scale.set(0.68, 0.72, 1.0);
    pSideL.position.set(-0.2, 0.54, 0);
    const pSideR = new THREE.Mesh(puffGeo, wMat);
    pSideR.scale.set(0.68, 0.72, 1.0);
    pSideR.position.set(0.2, 0.54, 0);
    const pTail = new THREE.Mesh(puffGeo, wMat);
    pTail.scale.set(0.32, 0.28, 0.36);
    pTail.position.set(0, 0.54, -0.58);
    g.add(pCenter, pFront, pBack, pSideL, pSideR, pTail);

    // Sculpted pivoting head + droopy ears
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.62, 0.44);
    const head = new THREE.Mesh(sheepHeadGeo, sheepDarkMat);
    head.rotation.x = Math.PI * 0.38;
    head.position.set(0, -0.02, 0.14);
    const tuft = new THREE.Mesh(puffGeo, wMat);
    tuft.scale.set(0.36, 0.26, 0.34);
    tuft.position.set(0, 0.1, 0.06);
    const earL = new THREE.Mesh(sheepEarGeo, sheepDarkMat);
    earL.scale.set(1.3, 0.55, 0.75);
    earL.position.set(-0.14, 0.03, 0.05);
    earL.rotation.z = 0.45;
    const earR = new THREE.Mesh(sheepEarGeo, sheepDarkMat);
    earR.scale.set(1.3, 0.55, 0.75);
    earR.position.set(0.14, 0.03, 0.05);
    earR.rotation.z = -0.45;
    headPivot.add(head, tuft, earL, earR);
    g.add(headPivot);

    const legs: THREE.Object3D[] = [];
    for (const [lx, lz] of [[-0.18, 0.26], [0.18, 0.26], [-0.18, -0.26], [0.18, -0.26]]) {
      const leg = new THREE.Mesh(sheepLegGeo, sheepDarkMat);
      leg.position.set(lx, 0.18, lz);
      g.add(leg);
      legs.push(leg);
    }

    const sx = mg.x - 16 + rng.range(-12, 12);
    const sz = mg.z + 32 + rng.range(-10, 12);
    group.add(g);
    sheepList.push({
      group: g,
      headPivot,
      legs,
      homeX: sx,
      homeZ: sz,
      x: sx,
      z: sz,
      yaw: rng.range(0, Math.PI * 2),
      phase: rng.range(0, Math.PI * 2),
      grazeTimer: rng.range(0, 6),
    });
  }

  // 3. 5 SCULPTED CHICKENS pecking near the bakery
  const chickBodyGeo = track(new THREE.SphereGeometry(0.16, 10, 8));
  const chickTailGeo = track(new THREE.ConeGeometry(0.08, 0.18, 5));
  const chickHeadGeo = track(new THREE.SphereGeometry(0.082, 9, 7));
  const chickCombGeo = track(new THREE.SphereGeometry(0.036, 6, 5));
  const chickBeakGeo = track(new THREE.ConeGeometry(0.025, 0.075, 5));
  const chickens: Array<{ group: THREE.Group; bx: number; bz: number; phase: number }> = [];
  for (let i = 0; i < 5; i++) {
    const g = new THREE.Group();
    const bMat = i % 2 === 0 ? chickenMat : chickenWhiteMat;
    const b = new THREE.Mesh(chickBodyGeo, bMat);
    b.scale.set(0.84, 0.88, 1.25);
    b.position.y = 0.2;
    const tail = new THREE.Mesh(chickTailGeo, bMat);
    tail.position.set(0, 0.28, -0.19);
    tail.rotation.x = -0.65;
    const h = new THREE.Mesh(chickHeadGeo, bMat);
    h.position.set(0, 0.34, 0.16);
    const comb = new THREE.Mesh(chickCombGeo, combMat);
    comb.scale.set(0.55, 1.0, 1.4);
    comb.position.set(0, 0.42, 0.16);
    const beak = new THREE.Mesh(chickBeakGeo, beakMat);
    beak.rotation.x = Math.PI * 0.5;
    beak.position.set(0, 0.33, 0.25);
    g.add(b, tail, h, comb, beak);

    const bx = mg.x - 11 + rng.range(-4, 4);
    const bz = mg.z - 2 + rng.range(-4, 4);
    group.add(g);
    chickens.push({ group: g, bx, bz, phase: i * 1.9 });
  }

  // 4. 5 DUCKS gliding with subtle V-wake ripples on Reedwater pond
  const duckBodyGeo = track(new THREE.SphereGeometry(0.22, 10, 8));
  const duckNeckGeo = track(new THREE.CylinderGeometry(0.055, 0.08, 0.18, 8));
  const duckHeadGeo = track(new THREE.SphereGeometry(0.095, 9, 7));
  const duckBillGeo = track(new THREE.BoxGeometry(0.075, 0.032, 0.12));
  const wakeGeo = track(new THREE.PlaneGeometry(0.95, 1.55));
  wakeGeo.rotateX(-Math.PI * 0.5);
  const wakeMat = track(
    new THREE.MeshBasicMaterial({
      map: textures.softParticle,
      color: 0xe6f2f0,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    }),
  );
  const ducks: Duck[] = [];
  for (let i = 0; i < 5; i++) {
    const g = new THREE.Group();
    const isDrake = i % 2 === 0;
    const body = new THREE.Mesh(duckBodyGeo, isDrake ? duckBodyMat : duckBrownMat);
    body.scale.set(0.82, 0.62, 1.42);
    body.position.y = 0.08;
    const wingL = new THREE.Mesh(duckBodyGeo, isDrake ? duckBrownMat : duckBodyMat);
    wingL.scale.set(0.28, 0.42, 0.96);
    wingL.position.set(-0.15, 0.12, -0.02);
    const wingR = wingL.clone();
    wingR.position.x = 0.15;
    const tail = new THREE.Mesh(chickTailGeo, isDrake ? duckBodyMat : duckBrownMat);
    tail.position.set(0, 0.15, -0.32);
    tail.rotation.x = -0.95;
    const neck = new THREE.Mesh(duckNeckGeo, isDrake ? duckHeadMat : duckBrownMat);
    neck.position.set(0, 0.2, 0.22);
    neck.rotation.x = 0.2;
    const head = new THREE.Mesh(duckHeadGeo, isDrake ? duckHeadMat : duckBrownMat);
    head.position.set(0, 0.29, 0.25);
    const bill = new THREE.Mesh(duckBillGeo, beakMat);
    bill.position.set(0, 0.27, 0.36);
    const wake = new THREE.Mesh(wakeGeo, wakeMat);
    wake.position.set(0, 0.02, -0.58);
    g.add(body, wingL, wingR, tail, neck, head, bill, wake);
    group.add(g);
    ducks.push({
      group: g,
      angle: rng.range(0, Math.PI * 2),
      radiusX: rng.range(6, 18),
      radiusZ: rng.range(5, 13),
      speed: rng.range(0.08, 0.16),
      phase: i * 1.3,
    });
  }

  // 5. 14 SWEPT-WING BIRDS / SWALLOWS soaring above bridge, oak, and square
  const birds: Bird[] = [];
  const birdBodyGeo = track(new THREE.ConeGeometry(0.075, 0.42, 6));
  birdBodyGeo.rotateX(Math.PI * 0.5);
  const wingGeoL = track(buildSweptWingGeometry(-1));
  const wingGeoR = track(buildSweptWingGeometry(1));
  const wingDoubleMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x2a3140,
      side: THREE.DoubleSide,
    }),
  );
  const birdCenters = [
    { x: br.x, y: br.deckY + 12, z: br.z, rx: 24, rz: 18 },
    { x: mg.x, y: mg.y + 18, z: mg.z, rx: 32, rz: 28 },
    { x: world.spawn.x, y: world.spawn.y + 16, z: world.spawn.z - 22, rx: 28, rz: 22 },
  ];
  for (let i = 0; i < 14; i++) {
    const bc = birdCenters[i % birdCenters.length];
    const g = new THREE.Group();
    const bBody = new THREE.Mesh(birdBodyGeo, birdMat);
    const wingL = new THREE.Group();
    const wlMesh = new THREE.Mesh(wingGeoL, wingDoubleMat);
    wingL.add(wlMesh);
    const wingR = new THREE.Group();
    const wrMesh = new THREE.Mesh(wingGeoR, wingDoubleMat);
    wingR.add(wrMesh);
    g.add(bBody, wingL, wingR);
    group.add(g);
    birds.push({
      group: g,
      wingL,
      wingR,
      cx: bc.x + rng.range(-12, 12),
      cy: bc.y + rng.range(-3, 6),
      cz: bc.z + rng.range(-12, 12),
      rx: bc.rx + rng.range(-6, 8),
      rz: bc.rz + rng.range(-6, 8),
      speed: rng.range(0.28, 0.52) * rng.sign(),
      angle: rng.range(0, Math.PI * 2),
      phase: i * 0.9,
    });
  }

  // 6. SOFT BILLOWING CHIMNEY SMOKE (Sprite puffs with per-puff smooth fade!)
  const smokePuffs: SmokePuff[] = [];
  smokeOrigins.slice(0, 6).forEach((origin, oi) => {
    for (let k = 0; k < 6; k++) {
      const mat = track(
        new THREE.SpriteMaterial({
          map: textures.softParticle,
          color: 0xe8e1d7,
          transparent: true,
          opacity: 0,
          depthWrite: false,
        }),
      );
      const sp = new THREE.Sprite(mat);
      group.add(sp);
      smokePuffs.push({
        sprite: sp,
        mat,
        origin,
        age: (k / 6) * 7.5 + oi * 0.45,
        life: 7.5,
        driftX: rng.range(0.45, 0.85),
        driftZ: rng.range(-0.35, 0.25),
        baseScale: rng.range(0.95, 1.35),
      });
    }
  });

  // 7. DRIFTING LOW-LYING GROUND MIST BANKS (soft painterly sprites over river, pond & meadow!)
  const mistBanks: MistBank[] = [];
  const mistAnchors: Array<{ x: number; y: number; z: number; sx: number; sy: number; op: number }> = [
    { x: world.pond.x, y: world.pond.waterY + 1.8, z: world.pond.z, sx: 26, sy: 8.5, op: 0.34 },
    { x: world.pond.x + 14, y: world.pond.waterY + 2.2, z: world.pond.z - 10, sx: 22, sy: 7.5, op: 0.28 },
    { x: br.x, y: br.deckY - 1.5, z: br.z, sx: 28, sy: 9.0, op: 0.32 },
    { x: mg.x, y: mg.y + 3.2, z: mg.z + 18, sx: 30, sy: 9.5, op: 0.24 },
    { x: rf.x, y: rf.y + 2.8, z: rf.z, sx: 30, sy: 9.0, op: 0.26 },
  ];
  for (let i = 0; i < 18; i++) {
    const a = mistAnchors[i % mistAnchors.length];
    const ox = a.x + rng.range(-28, 28);
    const oz = a.z + rng.range(-28, 28);
    const oy = a.y + rng.range(-0.8, 2.8);
    const mat = track(
      new THREE.SpriteMaterial({
        map: textures.softParticle,
        color: 0xe6ecf0,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }),
    );
    const sp = new THREE.Sprite(mat);
    sp.position.set(ox, oy, oz);
    sp.scale.set(a.sx, a.sy, 1);
    group.add(sp);
    mistBanks.push({
      sprite: sp,
      mat,
      baseX: ox,
      baseY: oy,
      baseZ: oz,
      driftSpeed: rng.range(0.08, 0.22),
      phase: rng.range(0, Math.PI * 2),
      baseScaleX: a.sx * rng.range(0.8, 1.35),
      baseScaleY: a.sy * rng.range(0.85, 1.25),
      maxOpacity: a.op,
    });
  }

  // 8. DEDICATED NON-BLOCKY WEATHER LAYERS (zero raw square Points!)
  // 8a. Soft Painterly Snowflakes (Points with textures.softParticle!)
  const snowCount = 320;
  const snowGeo = track(new THREE.BufferGeometry());
  const snowPos = new Float32Array(snowCount * 3);
  const snowSeed = new Float32Array(snowCount);
  for (let i = 0; i < snowCount; i++) {
    snowPos[i * 3 + 0] = world.spawn.x + rng.range(-26, 26);
    snowPos[i * 3 + 1] = world.spawn.y + rng.range(0, 20);
    snowPos[i * 3 + 2] = world.spawn.z + rng.range(-26, 26);
    snowSeed[i] = rng.range(0, Math.PI * 2);
  }
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const snowMat = track(
    new THREE.PointsMaterial({
      map: textures.softParticle,
      color: 0xf4f8fb,
      size: 0.24,
      transparent: true,
      opacity: 0.78,
      alphaTest: 0.03,
      depthWrite: false,
    }),
  );
  const snowPoints = new THREE.Points(snowGeo, snowMat);
  snowPoints.frustumCulled = false;
  group.add(snowPoints);

  // 8b. Soft Tapered Rain Streaks (InstancedMesh crossed quads with textures.rainStreak!)
  const rainCount = 260;
  const rainGeo = track(buildCrossedStreakGeometry());
  const rainMat = track(
    new THREE.MeshBasicMaterial({
      map: textures.rainStreak,
      color: 0xd4e5f0,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const rainMesh = new THREE.InstancedMesh(rainGeo, rainMat, rainCount);
  rainMesh.frustumCulled = false;
  const rainPos: Array<{ x: number; y: number; z: number; speed: number }> = [];
  for (let i = 0; i < rainCount; i++) {
    rainPos.push({
      x: world.spawn.x + rng.range(-24, 24),
      y: world.spawn.y + rng.range(0, 22),
      z: world.spawn.z + rng.range(-24, 24),
      speed: rng.range(13.5, 18.5),
    });
  }
  group.add(rainMesh);

  // 8c. Tumbling Organic Leaves / Blossom Petals / Pollen (InstancedMesh with textures.leafPetal!)
  const leafCount = 160;
  const leafGeo = track(new THREE.PlaneGeometry(0.32, 0.2));
  const leafMat = track(
    new THREE.MeshBasicMaterial({
      map: textures.leafPetal,
      color: 0xffffff,
      transparent: true,
      opacity: 0.92,
      alphaTest: 0.08,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const leafMesh = new THREE.InstancedMesh(leafGeo, leafMat, leafCount);
  leafMesh.frustumCulled = false;
  const leafData: Array<{ x: number; y: number; z: number; speed: number; phase: number; scale: number; tint: number }> = [];
  for (let i = 0; i < leafCount; i++) {
    leafData.push({
      x: world.spawn.x + rng.range(-24, 24),
      y: world.spawn.y + rng.range(0, 18),
      z: world.spawn.z + rng.range(-24, 24),
      speed: rng.range(0.75, 1.55),
      phase: rng.range(0, Math.PI * 2),
      scale: rng.range(0.65, 1.25),
      tint: rng.next(),
    });
  }
  group.add(leafMesh);

  // Reusable transform helpers
  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();
  let lastLeafSeason: Season | null = null;

  const updateLeafPalette = (season: Season) => {
    if (season === lastLeafSeason) return;
    lastLeafSeason = season;
    const springColors = [0xf8c8d8, 0xfdf0f2, 0xf0a6be, 0xffe4ec];
    const summerColors = [0xe8d06c, 0xf2e49e, 0xd8c35c, 0xf7f0c8];
    const autumnColors = [0xdf7b2c, 0xc75126, 0xebb03d, 0xa83b22];
    const winterColors = [0xeef6fc, 0xd8e8f2, 0xc8d9e6, 0xf6f9fc];
    const palette =
      season === 'spring'
        ? springColors
        : season === 'summer'
          ? summerColors
          : season === 'winter'
            ? winterColors
            : autumnColors;
    for (let i = 0; i < leafCount; i++) {
      tmpColor.setHex(palette[Math.floor(leafData[i].tint * palette.length) % palette.length]);
      leafMesh.setColorAt(i, tmpColor);
    }
    if (leafMesh.instanceColor) leafMesh.instanceColor.needsUpdate = true;
  };

  const notifyBell = (bx: number, bz: number) => {
    residents.forEach((r) => {
      if (Math.hypot(r.curX - bx, r.curZ - bz) < 12) {
        r.dodgeTimer = 2.8;
      }
    });
  };

  const update = (
    dt: number,
    time: number,
    hour: number,
    season: Season,
    weather: Weather,
    playerX: number,
    playerY: number,
    playerZ: number,
  ) => {
    const nearby = (x: number, z: number) => (x-playerX)**2 + (z-playerZ)**2 < 135**2;
    residents.forEach((r) => {
      const last = r.path.length - 1;
      if (last < 0) { r.group.visible = false; return; }
      const working = onShift(r.role, hour, season, r.phase);
      if (r.along < 0) r.along = working ? 0 : last;
      const target = working ? 0 : last;
      const previous = r.along;
      r.dodgeTimer = Math.max(0, r.dodgeTimer - dt);
      if (!r.dodgeTimer) r.along += THREE.MathUtils.clamp(target-r.along, -r.speed*dt, r.speed*dt);
      const i = Math.floor(r.along);
      const a = r.path[i], b = r.path[Math.min(i+1,last)];
      const x = THREE.MathUtils.lerp(a.x,b.x,r.along-i);
      const z = THREE.MathUtils.lerp(a.z,b.z,r.along-i);
      const yielding = Math.sin(Math.PI*r.dodgeTimer/2.8)*r.dodgeDir*1.3;
      const dx = x - r.curX, dz = z - r.curZ;
      r.curX = x;
      r.curZ = z;
      r.group.visible = nearby(x,z);
      if (!r.group.visible) return;
      if (yielding && r.role !== 'Angler' && walkable(x+yielding,z) && walkable(x+yielding/2,z)) {
        r.curX += yielding;
      }
      if (previous !== r.along) {
        r.group.rotation.y = Math.atan2(dx, dz);
        const walkPhase = time * 6.4 + r.phase;
        const swing = Math.sin(walkPhase) * 0.42;
        r.legL.rotation.x = swing;
        r.legR.rotation.x = -swing;
        r.armL.rotation.x = -swing * 0.72;
        r.armR.rotation.x = swing * 0.72;
        r.group.position.y = world.surfaceHeightAt(r.curX, r.curZ) + Math.abs(Math.sin(walkPhase)) * 0.04;
      } else {
        r.legL.rotation.x *= 0.85;
        r.legR.rotation.x *= 0.85;
        r.armL.rotation.x = Math.sin(time * 1.4 + r.phase) * 0.06;
        const gesture = working ? Math.max(0,Math.sin(time*0.85 + r.phase)) : 0;
        r.armR.rotation.x = r.dodgeTimer ? -2.4 + 0.24*Math.sin(time*9)
          : -r.armL.rotation.x - gesture*(r.role === 'Angler' ? 1.1 : 0.65);
        r.group.rotation.y = r.role === 'Angler' ? -Math.PI/2 : Math.sin(time*0.34+r.phase)*0.55;
        r.group.position.y = world.surfaceHeightAt(r.curX, r.curZ);
      }
      r.group.position.x = r.curX;
      r.group.position.z = r.curZ;
    });

    // Sheep grazing & wandering softly
    sheepList.forEach((sh) => {
      const targetX = sh.homeX + Math.sin(time * 0.09 + sh.phase) * 5.2;
      const targetZ = sh.homeZ + Math.cos(time * 0.07 + sh.phase * 1.4) * 4.5;
      const dx = targetX - sh.x;
      const dz = targetZ - sh.z;
      const d = Math.hypot(dx, dz);
      sh.grazeTimer = (sh.grazeTimer + dt) % 8;
      const grazing = sh.grazeTimer < 3.2;
      const moving = !grazing && d > 0.18 && walkable(sh.x+dx/d*0.42*dt,sh.z+dz/d*0.42*dt);
      if (moving) {
        sh.x += (dx / d) * 0.42 * dt;
        sh.z += (dz / d) * 0.42 * dt;
        sh.yaw = Math.atan2(dx, dz);
      }
      sh.group.visible = nearby(sh.x,sh.z);
      if (!sh.group.visible) return;
      sh.group.position.set(sh.x, world.surfaceHeightAt(sh.x, sh.z), sh.z);
      sh.group.rotation.y = sh.yaw;


      const targetHeadPitch = grazing ? 0.55 + Math.sin(time * 4.2 + sh.phase) * 0.08 : 0.0;
      sh.headPivot.rotation.x += (targetHeadPitch - sh.headPivot.rotation.x) * Math.min(1, dt * 4);

      const legSwing = moving ? Math.sin(time * 4.6 + sh.phase) * 0.24 : 0;
      sh.legs[0].rotation.x = legSwing;
      sh.legs[1].rotation.x = -legSwing;
      sh.legs[2].rotation.x = -legSwing;
      sh.legs[3].rotation.x = legSwing;
    });

    // Chickens pecking
    chickens.forEach((ch) => {
      ch.group.visible = nearby(ch.bx,ch.bz) && hour > 5 && hour < 19.5;
      if (!ch.group.visible) return;
      const cx = ch.bx + Math.sin(time * 0.65 + ch.phase) * 1.8;
      const cz = ch.bz + Math.cos(time * 0.55 + ch.phase * 1.2) * 1.6;
      ch.group.position.set(cx, world.surfaceHeightAt(cx, cz), cz);
      ch.group.rotation.y = Math.atan2(Math.cos(time * 0.65 + ch.phase), -Math.sin(time * 0.55 + ch.phase * 1.2));
      const peckWave = Math.max(0, Math.abs(Math.sin(time * 5.0 + ch.phase)) - 0.72) / 0.28;
      ch.group.rotation.x = peckWave * peckWave * 0.42;
    });

    // Ducks gliding across Reedwater pond
    ducks.forEach((dk) => {
      dk.group.visible = season !== 'winter' && nearby(world.pond.x,world.pond.z);
      if (!dk.group.visible) return;
      dk.angle += dk.speed * dt;
      const dx = world.pond.x + Math.cos(dk.angle) * dk.radiusX;
      const dz = world.pond.z + Math.sin(dk.angle) * dk.radiusZ;
      dk.group.position.set(dx, world.pond.waterY + Math.sin(time * 2.5 + dk.phase) * 0.025, dz);
      dk.group.rotation.y = Math.atan2(-Math.sin(dk.angle) * dk.radiusX, Math.cos(dk.angle) * dk.radiusZ);
    });

    // Birds circling with smooth flapping wings
    birds.forEach((bd,i) => {
      bd.group.visible = hour > 5 && hour < 20 && (weather !== 'snow' || i%3===0);
      if (!bd.group.visible) return;
      bd.angle += bd.speed * dt;
      const bx = bd.cx + Math.cos(bd.angle) * bd.rx;
      const bz = bd.cz + Math.sin(bd.angle) * bd.rz;
      const by = bd.cy + Math.sin(time * 0.9 + bd.phase) * 1.6;
      bd.group.position.set(bx, by, bz);
      const dir = bd.speed >= 0 ? 1 : -1;
      bd.group.rotation.y = Math.atan2(-Math.sin(bd.angle) * bd.rx * dir, Math.cos(bd.angle) * bd.rz * dir);
      const glide = Math.sin(time * 1.25 + bd.phase) < -0.15;
      const flap = glide ? 0.13 : Math.sin(time * 7.2 + bd.phase) * 0.52;
      bd.wingL.rotation.z = flap;
      bd.wingR.rotation.z = -flap;
    });

    // Rising soft chimney smoke plumes
    smokePuffs.forEach((pf) => {
      pf.age += dt;
      if (pf.age > pf.life) pf.age -= pf.life;
      const u = pf.age / pf.life;
      pf.sprite.position.set(
        pf.origin.x + pf.driftX * u * 7.8 + Math.sin(time * 0.7 + u * 5) * 0.25,
        pf.origin.y + u * 8.8,
        pf.origin.z + pf.driftZ * u * 7.8,
      );
      const grow = pf.baseScale * (0.7 + u * 2.9);
      pf.sprite.scale.set(grow, grow, 1);
      const fade = u < 0.14 ? u / 0.14 : u > 0.65 ? Math.max(0, (1 - u) / 0.35) : 1.0;
      pf.mat.opacity = 0.42 * fade;
      pf.sprite.visible = fade > 0.02;
    });

    // Soft drifting ground mist banks (visible in Mist weather or gentle early dawn)
    const isDawnMist = hour >= 5.2 && hour <= 8.2;
    const mistStrength = weather === 'mist' ? 1.0 : isDawnMist ? 0.55 * Math.sin(((hour - 5.2) / 3.0) * Math.PI) : 0.0;
    mistBanks.forEach((mb) => {
      if (mistStrength <= 0.01) {
        mb.sprite.visible = false;
        return;
      }
      mb.sprite.visible = true;
      mb.sprite.position.set(
        mb.baseX + Math.sin(time * mb.driftSpeed + mb.phase) * 7.5,
        mb.baseY + Math.cos(time * 0.12 + mb.phase) * 0.45,
        mb.baseZ + Math.cos(time * mb.driftSpeed * 0.8 + mb.phase) * 5.2,
      );
      const pulse = 0.92 + 0.08 * Math.sin(time * 0.25 + mb.phase);
      mb.sprite.scale.set(mb.baseScaleX * pulse, mb.baseScaleY, 1);
      mb.mat.opacity = mb.maxOpacity * mistStrength;
    });

    // Weather layers (respect explicit weather choice instead of forcing snow over winter rain/clear)
    const isSnow = weather === 'snow';
    const isRain = weather === 'shower';
    const showLeaves = season !== 'winter' && !isRain && !isSnow;

    // 8a. Snowflakes
    snowPoints.visible = isSnow;
    if (isSnow) {
      const attr = snowGeo.attributes.position as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < snowCount; i++) {
        const idx = i * 3;
        const s = snowSeed[i];
        arr[idx + 0] += Math.sin(time * 0.85 + s) * 0.95 * dt + 0.35 * dt;
        arr[idx + 1] -= (1.35 + (i % 5) * 0.2) * dt;
        arr[idx + 2] += Math.cos(time * 0.65 + s * 1.3) * 0.7 * dt;
        if (arr[idx + 1] < playerY - 4 || Math.abs(arr[idx + 0] - playerX) > 28 || Math.abs(arr[idx + 2] - playerZ) > 28) {
          const hx = Math.sin(i * 12.9898 + time * 0.37) * 43758.5453;
          const hz = Math.sin(i * 78.233 + time * 0.29) * 43758.5453;
          arr[idx + 0] = playerX + (hx - Math.floor(hx) - 0.5) * 48;
          arr[idx + 1] = playerY + 13 + (i % 8) * 1.3;
          arr[idx + 2] = playerZ + (hz - Math.floor(hz) - 0.5) * 48;
        }
      }
      attr.needsUpdate = true;
    }

    // 8b. Rain streaks
    rainMesh.visible = isRain;
    if (isRain) {
      for (let i = 0; i < rainCount; i++) {
        const rp = rainPos[i];
        rp.x += 1.4 * dt;
        rp.y -= rp.speed * dt;
        rp.z += 0.35 * dt;
        if (rp.y < playerY - 3 || Math.abs(rp.x - playerX) > 25 || Math.abs(rp.z - playerZ) > 25) {
          const hx = Math.sin(i * 19.31 + time * 0.71) * 43758.5453;
          const hz = Math.sin(i * 53.17 + time * 0.43) * 43758.5453;
          rp.x = playerX + (hx - Math.floor(hx) - 0.5) * 42;
          rp.y = playerY + 14 + (i % 6) * 1.8;
          rp.z = playerZ + (hz - Math.floor(hz) - 0.5) * 42;
        }
        dummy.position.set(rp.x, rp.y, rp.z);
        dummy.rotation.set(0.02, 0, -0.09);
        dummy.scale.set(1, 0.85 + (i % 4) * 0.12, 1);
        dummy.updateMatrix();
        rainMesh.setMatrixAt(i, dummy.matrix);
      }
      rainMesh.instanceMatrix.needsUpdate = true;
    }

    // 8c. Tumbling autumn leaves / spring petals / summer pollen
    leafMesh.visible = showLeaves;
    if (showLeaves) {
      updateLeafPalette(season);
      leafMat.opacity = season === 'summer' ? 0.55 : 0.9;
      for (let i = 0; i < leafCount; i++) {
        const lf = leafData[i];
        const fallMult = season === 'autumn' ? 1.05 : season === 'spring' ? 0.72 : 0.35;
        lf.x += (0.55 + Math.sin(time * 0.95 + lf.phase) * 1.15) * dt;
        lf.y -= lf.speed * fallMult * dt;
        lf.z += Math.cos(time * 0.75 + lf.phase * 1.2) * 0.65 * dt;
        if (lf.y < playerY - 3 || Math.abs(lf.x - playerX) > 26 || Math.abs(lf.z - playerZ) > 26) {
          const hx = Math.sin(i * 12.9898 + time * 0.37) * 43758.5453;
          const hz = Math.sin(i * 78.233 + time * 0.29) * 43758.5453;
          lf.x = playerX + (hx - Math.floor(hx) - 0.5) * 44;
          lf.y = playerY + 11 + (i % 7) * 1.4;
          lf.z = playerZ + (hz - Math.floor(hz) - 0.5) * 44;
        }
        dummy.position.set(lf.x, lf.y, lf.z);
        dummy.rotation.set(
          Math.sin(time * 2.1 + lf.phase) * 1.1,
          time * 1.3 + lf.phase,
          Math.cos(time * 1.7 + lf.phase) * 0.9,
        );
        const s = lf.scale * (season === 'summer' ? 0.23 : season === 'spring' ? 0.42 : 0.78);
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        leafMesh.setMatrixAt(i, dummy.matrix);
      }
      leafMesh.instanceMatrix.needsUpdate = true;
    }
  };

  return {
    group,
    notifyBell,
    update,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
