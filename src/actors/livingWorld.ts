import * as THREE from 'three';
import { Season, Weather, WorldSpec } from '../types';
import { createStream } from '../world/rng';
import { PaintTextures } from '../paint/atlas';
import { createPaintedSolidMaterial, PaintUniforms } from '../paint/shaders';

interface Resident {
  group: THREE.Group;
  name: string;
  role: string;
  homeX: number;
  homeZ: number;
  workX: number;
  workZ: number;
  speed: number;
  phase: number;
  curX: number;
  curZ: number;
  dodgeTimer: number;
  dodgeDir: number;
}

interface Sheep {
  group: THREE.Group;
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
  wingL: THREE.Mesh;
  wingR: THREE.Mesh;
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
  mesh: THREE.Mesh;
  origin: THREE.Vector3;
  age: number;
  life: number;
  driftX: number;
  driftZ: number;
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

  const skinMat = makeMat(0xddb18e);
  const woolMat = makeMat(0xebe4d4);
  const sheepDarkMat = makeMat(0x433b38);
  const chickenMat = makeMat(0xd6a662);
  const duckMat = makeMat(0x486e60);
  const birdMat = makeMat(0x2a2f3d);
  const smokeMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xe6dfd6,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
    }),
  );

  // 1. 8 VILLAGE RESIDENTS (daily morning departures & evening returns home!)
  const mg = world.landmarks.mill_green;
  const rf = world.landmarks.ribbon_fields;
  const rw = world.landmarks.reedwater;
  const br = world.bridges[0];

  const residentDefs = [
    { name: 'Clara', role: 'Baker', color: 0x9b4d37, hx: mg.x - 16, hz: mg.z - 5, wx: mg.x - 8, wz: mg.z + 2 },
    { name: 'Thomas', role: 'Miller', color: 0x7b7568, hx: mg.x + 12, hz: mg.z - 16, wx: mg.x + 2, wz: mg.z - 4 },
    { name: 'Maren', role: 'Shepherd', color: 0x4c6e58, hx: mg.x + 20, hz: mg.z - 6, wx: mg.x - 14, wz: mg.z + 22 },
    { name: 'Elias', role: 'Gardener', color: 0x5c7344, hx: rf.x - 18, hz: rf.z + 10, wx: rf.x - 4, wz: rf.z - 4 },
    { name: 'Nora', role: 'Weaver', color: 0x6b4f78, hx: mg.x - 18, hz: mg.z + 12, wx: mg.x - 4, wz: mg.z + 8 },
    { name: 'Bram', role: 'Angler', color: 0x3b6578, hx: rw.x + 28, hz: rw.z + 8, wx: rw.x + 16, wz: rw.z + 2 },
    { name: 'Soren', role: 'Walker', color: 0x6e4f38, hx: mg.x + 10, hz: mg.z + 16, wx: br.x + 6, wz: br.z - 12 },
    { name: 'Lin', role: 'Shopkeeper', color: 0xb57b3c, hx: mg.x + 16, hz: mg.z + 4, wx: mg.x + 6, wz: mg.z + 6 },
  ];

  const residents: Resident[] = residentDefs.map((rd, i) => {
    const g = new THREE.Group();
    const body = new THREE.Mesh(track(new THREE.CylinderGeometry(0.18, 0.24, 0.92, 8)), makeMat(rd.color));
    body.position.y = 0.72;
    g.add(body);
    const legs = new THREE.Mesh(track(new THREE.CylinderGeometry(0.14, 0.13, 0.48, 8)), sheepDarkMat);
    legs.position.y = 0.24;
    g.add(legs);
    const head = new THREE.Mesh(track(new THREE.SphereGeometry(0.14, 9, 8)), skinMat);
    head.position.y = 1.32;
    g.add(head);
    const hat = new THREE.Mesh(track(new THREE.CylinderGeometry(0.18, 0.19, 0.08, 8)), makeMat(0x3a322d));
    hat.position.y = 1.44;
    g.add(hat);
    group.add(g);

    return {
      group: g,
      name: rd.name,
      role: rd.role,
      homeX: rd.hx,
      homeZ: rd.hz,
      workX: rd.wx,
      workZ: rd.wz,
      speed: rng.range(1.1, 1.55),
      phase: i * 1.13,
      curX: rd.wx,
      curZ: rd.wz,
      dodgeTimer: 0,
      dodgeDir: i % 2 === 0 ? 1 : -1,
    };
  });

  // 2. 8 SHEEP grazing on Mill Green slope!
  const sheepList: Sheep[] = [];
  for (let i = 0; i < 8; i++) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(track(new THREE.BoxGeometry(0.62, 0.52, 0.96)), woolMat);
    body.position.y = 0.56;
    g.add(body);
    const head = new THREE.Mesh(track(new THREE.BoxGeometry(0.26, 0.26, 0.34)), sheepDarkMat);
    head.position.set(0, 0.62, 0.56);
    g.add(head);
    const legGeo = track(new THREE.BoxGeometry(0.1, 0.36, 0.1));
    for (const lx of [-0.2, 0.2]) {
      for (const lz of [-0.32, 0.32]) {
        const leg = new THREE.Mesh(legGeo, sheepDarkMat);
        leg.position.set(lx, 0.18, lz);
        g.add(leg);
      }
    }
    const sx = mg.x - 16 + rng.range(-12, 12);
    const sz = mg.z + 32 + rng.range(-10, 12);
    group.add(g);
    sheepList.push({
      group: g,
      homeX: sx,
      homeZ: sz,
      x: sx,
      z: sz,
      yaw: rng.range(0, Math.PI * 2),
      phase: rng.range(0, Math.PI * 2),
      grazeTimer: rng.range(0, 6),
    });
  }

  // 3. 5 CHICKENS pecking near the bakery!
  const chickens: Array<{ group: THREE.Group; bx: number; bz: number; phase: number }> = [];
  for (let i = 0; i < 5; i++) {
    const g = new THREE.Group();
    const b = new THREE.Mesh(track(new THREE.SphereGeometry(0.17, 7, 6)), chickenMat);
    b.scale.set(0.85, 0.9, 1.25);
    b.position.y = 0.2;
    g.add(b);
    const h = new THREE.Mesh(track(new THREE.SphereGeometry(0.085, 6, 5)), woolMat);
    h.position.set(0, 0.34, 0.17);
    g.add(h);
    const bx = mg.x - 11 + rng.range(-4, 4);
    const bz = mg.z - 2 + rng.range(-4, 4);
    group.add(g);
    chickens.push({ group: g, bx, bz, phase: i * 1.9 });
  }

  // 4. 5 DUCKS gliding on Reedwater pond!
  const ducks: Duck[] = [];
  for (let i = 0; i < 5; i++) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(track(new THREE.SphereGeometry(0.22, 8, 6)), duckMat);
    body.scale.set(0.8, 0.65, 1.4);
    body.position.y = 0.1;
    g.add(body);
    const head = new THREE.Mesh(track(new THREE.SphereGeometry(0.11, 7, 6)), woolMat);
    head.position.set(0, 0.26, 0.22);
    g.add(head);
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

  // 5. 14 BIRDS / SWALLOWS soaring above bridge, oak, and square!
  const birds: Bird[] = [];
  const wingGeo = track(new THREE.BoxGeometry(0.65, 0.04, 0.22));
  const birdCenters = [
    { x: br.x, y: br.deckY + 12, z: br.z, rx: 24, rz: 18 },
    { x: mg.x, y: mg.y + 18, z: mg.z, rx: 32, rz: 28 },
    { x: world.spawn.x, y: world.spawn.y + 16, z: world.spawn.z - 22, rx: 28, rz: 22 },
  ];
  for (let i = 0; i < 14; i++) {
    const bc = birdCenters[i % birdCenters.length];
    const g = new THREE.Group();
    const wingL = new THREE.Mesh(wingGeo, birdMat);
    wingL.position.x = -0.32;
    const wingR = new THREE.Mesh(wingGeo, birdMat);
    wingR.position.x = 0.32;
    g.add(wingL, wingR);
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

  // 6. CHIMNEY SMOKE PUFFS (pooled!)
  const smokeGeo = track(new THREE.SphereGeometry(0.45, 7, 6));
  const smokePuffs: SmokePuff[] = [];
  smokeOrigins.slice(0, 6).forEach((origin, oi) => {
    for (let k = 0; k < 5; k++) {
      const m = new THREE.Mesh(smokeGeo, smokeMat);
      group.add(m);
      smokePuffs.push({
        mesh: m,
        origin,
        age: (k / 5) * 6.5 + oi * 0.4,
        life: 6.5,
        driftX: rng.range(0.45, 0.8),
        driftZ: rng.range(-0.35, 0.25),
      });
    }
  });

  // 7. SEASONAL WEATHER & DRIFTING PARTICLES (blossom petals, falling leaves, winter snow, rain streaks!)
  const pCount = 280;
  const pGeo = track(new THREE.BufferGeometry());
  const pPos = new Float32Array(pCount * 3);
  const pVel = new Float32Array(pCount * 3);
  for (let i = 0; i < pCount; i++) {
    pPos[i * 3 + 0] = rng.range(-26, 26);
    pPos[i * 3 + 1] = rng.range(0, 18);
    pPos[i * 3 + 2] = rng.range(-26, 26);
    pVel[i * 3 + 0] = rng.range(-0.8, 1.4);
    pVel[i * 3 + 1] = rng.range(0.8, 2.2);
    pVel[i * 3 + 2] = rng.range(-0.8, 0.8);
  }
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  const pMat = track(
    new THREE.PointsMaterial({
      color: 0xe69f3b,
      size: 0.26,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    }),
  );
  const particles = new THREE.Points(pGeo, pMat);
  particles.frustumCulled = false;
  group.add(particles);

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
    // Evening return: villagers stroll home after dusk (18:30–06:30)!
    const goHome = hour >= 18.5 || hour < 6.5;

    residents.forEach((r) => {
      let tx = goHome ? r.homeX : r.workX + Math.sin(time * 0.14 + r.phase) * 3.5;
      let tz = goHome ? r.homeZ : r.workZ + Math.cos(time * 0.12 + r.phase) * 3.5;

      if (r.dodgeTimer > 0) {
        r.dodgeTimer -= dt;
        tx += r.dodgeDir * 2.2;
      }

      const dx = tx - r.curX;
      const dz = tz - r.curZ;
      const d = Math.hypot(dx, dz);
      if (d > 0.35) {
        const step = Math.min(d, r.speed * dt);
        r.curX += (dx / d) * step;
        r.curZ += (dz / d) * step;
        r.group.rotation.y = Math.atan2(dx, dz);
        r.group.position.y = world.surfaceHeightAt(r.curX, r.curZ) + Math.abs(Math.sin(time * 6 + r.phase)) * 0.06;
      } else {
        r.group.position.y = world.surfaceHeightAt(r.curX, r.curZ);
      }
      r.group.position.x = r.curX;
      r.group.position.z = r.curZ;
    });

    // Sheep grazing & wandering slowly
    sheepList.forEach((sh) => {
      const targetX = sh.homeX + Math.sin(time * 0.09 + sh.phase) * 5.2;
      const targetZ = sh.homeZ + Math.cos(time * 0.07 + sh.phase * 1.4) * 4.5;
      const dx = targetX - sh.x;
      const dz = targetZ - sh.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.15) {
        sh.x += (dx / d) * 0.42 * dt;
        sh.z += (dz / d) * 0.42 * dt;
        sh.yaw = Math.atan2(dx, dz);
      }
      sh.group.position.set(sh.x, world.surfaceHeightAt(sh.x, sh.z), sh.z);
      sh.group.rotation.y = sh.yaw;
      sh.group.rotation.x = Math.sin(time * 1.4 + sh.phase) > 0.65 ? 0.12 : 0; // grazing bob!
    });

    // Chickens pecking
    chickens.forEach((ch) => {
      const cx = ch.bx + Math.sin(time * 0.65 + ch.phase) * 1.8;
      const cz = ch.bz + Math.cos(time * 0.55 + ch.phase * 1.2) * 1.6;
      ch.group.position.set(cx, world.surfaceHeightAt(cx, cz), cz);
      ch.group.rotation.y = Math.atan2(Math.cos(time * 0.65 + ch.phase), -Math.sin(time * 0.55 + ch.phase * 1.2));
      ch.group.rotation.x = Math.abs(Math.sin(time * 5.0 + ch.phase)) > 0.85 ? 0.35 : 0;
    });

    // Ducks gliding across Reedwater pond
    ducks.forEach((dk) => {
      dk.angle += dk.speed * dt;
      const dx = world.pond.x + Math.cos(dk.angle) * dk.radiusX;
      const dz = world.pond.z + Math.sin(dk.angle) * dk.radiusZ;
      dk.group.position.set(dx, world.pond.waterY + Math.sin(time * 2.5 + dk.phase) * 0.03, dz);
      dk.group.rotation.y = Math.atan2(-Math.sin(dk.angle) * dk.radiusX, Math.cos(dk.angle) * dk.radiusZ);
    });

    // Birds circling through tree gaps
    birds.forEach((bd) => {
      bd.angle += bd.speed * dt;
      const bx = bd.cx + Math.cos(bd.angle) * bd.rx;
      const bz = bd.cz + Math.sin(bd.angle) * bd.rz;
      const by = bd.cy + Math.sin(time * 0.9 + bd.phase) * 1.6;
      bd.group.position.set(bx, by, bz);
      const dir = bd.speed >= 0 ? 1 : -1;
      bd.group.rotation.y = Math.atan2(-Math.sin(bd.angle) * bd.rx * dir, Math.cos(bd.angle) * bd.rz * dir);
      const flap = Math.sin(time * 7.2 + bd.phase) * 0.48;
      bd.wingL.rotation.z = flap;
      bd.wingR.rotation.z = -flap;
    });

    // Rising chimney smoke plumes
    smokePuffs.forEach((pf) => {
      pf.age += dt;
      if (pf.age > pf.life) pf.age -= pf.life;
      const u = pf.age / pf.life;
      pf.mesh.position.set(
        pf.origin.x + pf.driftX * u * 7.5,
        pf.origin.y + u * 8.2,
        pf.origin.z + pf.driftZ * u * 7.5,
      );
      const s = 0.65 + u * 2.4;
      pf.mesh.scale.setScalar(s);
      pf.mesh.visible = u < 0.96;
    });

    // Seasonal floating leaves / spring blossoms / winter snow / rain!
    const fallSpeed =
      weather === 'shower' ? 8.5 : weather === 'snow' || season === 'winter' ? 1.85 : season === 'autumn' ? 1.35 : 0.9;
    const isSnow = weather === 'snow' || season === 'winter';
    const isRain = weather === 'shower';
    pMat.color.setHex(
      isRain ? 0xa5c3d4 : isSnow ? 0xecf4f7 : season === 'spring' ? 0xf7bfd0 : season === 'summer' ? 0xe7c863 : 0xe39434,
    );
    pMat.size = isRain ? 0.16 : isSnow ? 0.24 : 0.28;
    pMat.opacity = season === 'summer' && !isRain && !isSnow ? 0.35 : isRain ? 0.62 : 0.86;

    const attr = pGeo.attributes.position as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    for (let i = 0; i < pCount; i++) {
      const idx = i * 3;
      arr[idx + 0] += (pVel[idx + 0] + Math.sin(time * 0.9 + i) * (isRain ? 0.1 : 0.8)) * dt;
      arr[idx + 1] -= fallSpeed * (0.7 + (i % 5) * 0.14) * dt;
      arr[idx + 2] += pVel[idx + 2] * dt;

      if (arr[idx + 1] < playerY - 4 || Math.abs(arr[idx + 0] - playerX) > 30 || Math.abs(arr[idx + 2] - playerZ) > 30) {
        arr[idx + 0] = playerX + ((Math.sin(i * 12.9898 + time * 0.01) * 43758.5453) % 1) * 44 - 22;
        arr[idx + 1] = playerY + 12 + (i % 7) * 1.4;
        arr[idx + 2] = playerZ + ((Math.sin(i * 78.233 + time * 0.01) * 43758.5453) % 1) * 44 - 22;
      }
    }
    attr.needsUpdate = true;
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
