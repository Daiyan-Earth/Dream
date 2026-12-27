import * as THREE from 'three';
import { TravelerState } from '../types';
import { PaintTextures } from '../paint/atlas';
import { createPaintedSolidMaterial, PaintUniforms } from '../paint/shaders';

export interface TravelerRig {
  group: THREE.Group;
  shadow: THREE.Mesh;
  lanternGlow: THREE.Mesh;
  updatePose: (
    state: TravelerState,
    pedalAngle: number,
    time: number,
    lanternLevel: number,
    bikeSteer: number,
    bikeLean: number,
  ) => void;
  dispose: () => void;
}

export function createTravelerRig(
  textures: PaintTextures,
  uniforms: PaintUniforms,
): TravelerRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const makeMat = (color: number, emissive?: number, emissiveNight?: number) =>
    track(
      createPaintedSolidMaterial({
        color,
        brushTex: textures.brushGrain,
        uniforms,
        scale: 1.8,
        useLocalSpace: true,
        snowCap: false,
        emissive,
        emissiveNightFactor: emissiveNight,
      }),
    );

  // Palette: deep indigo short coat clear of rear wheel, warm ochre scarf, leather satchel & boots
  const coatMat = makeMat(0x263558);
  const trousersMat = makeMat(0x2f2d34);
  const scarfMat = makeMat(0xdc993a);
  const skinMat = makeMat(0xdfb390);
  const hairMat = makeMat(0x4a3123);
  const capMat = makeMat(0x3b3532);
  const leatherMat = makeMat(0x6c4128);
  const bootMat = makeMat(0x2d211c);
  const lanternMat = makeMat(0xffd27a, 0xffbe5c, 0.9);

  const group = new THREE.Group();

  // Hip pivot (allows natural breathing, riding drop, and seating)
  const pelvis = new THREE.Group();
  pelvis.position.y = 0.88;
  group.add(pelvis);

  // Upper body pivot
  const torso = new THREE.Group();
  pelvis.add(torso);

  // Short tailored indigo coat (flared slightly, clear of bicycle rear wheel!)
  const coatBody = new THREE.Mesh(track(new THREE.CylinderGeometry(0.19, 0.25, 0.62, 10)), coatMat);
  coatBody.position.y = 0.34;
  coatBody.scale.set(1.08, 1.0, 0.82);
  coatBody.castShadow = true;
  torso.add(coatBody);

  // Shoulders
  const shoulders = new THREE.Mesh(track(new THREE.BoxGeometry(0.46, 0.14, 0.24)), coatMat);
  shoulders.position.y = 0.58;
  torso.add(shoulders);

  // Warm ochre scarf wrap + flowing animated tail!
  const scarfRing = new THREE.Mesh(track(new THREE.TorusGeometry(0.15, 0.055, 7, 12)), scarfMat);
  scarfRing.rotation.x = Math.PI / 2;
  scarfRing.position.y = 0.65;
  torso.add(scarfRing);

  const scarfTailPivot = new THREE.Group();
  scarfTailPivot.position.set(0.06, 0.62, -0.14);
  const scarfTail = new THREE.Mesh(track(new THREE.BoxGeometry(0.12, 0.04, 0.44)), scarfMat);
  scarfTail.position.set(0, -0.06, -0.2);
  scarfTail.rotation.x = 0.32;
  scarfTailPivot.add(scarfTail);
  torso.add(scarfTailPivot);

  // Small leather satchel slung across right hip
  const satchel = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 0.21, 0.09)), leatherMat);
  satchel.position.set(0.22, 0.14, -0.04);
  satchel.rotation.z = 0.12;
  torso.add(satchel);

  // Head with crisp uninterrupted silhouette, chestnut hair & cap
  const headGroup = new THREE.Group();
  headGroup.position.y = 0.82;
  torso.add(headGroup);

  const head = new THREE.Mesh(track(new THREE.SphereGeometry(0.145, 12, 10)), skinMat);
  headGroup.add(head);

  const hair = new THREE.Mesh(track(new THREE.SphereGeometry(0.152, 12, 9, 0, Math.PI * 2, 0, Math.PI * 0.58)), hairMat);
  hair.position.set(0, 0.02, -0.02);
  hair.rotation.x = -0.2;
  headGroup.add(hair);

  const cap = new THREE.Mesh(track(new THREE.CylinderGeometry(0.16, 0.168, 0.08, 12)), capMat);
  cap.position.set(0, 0.12, 0.0);
  headGroup.add(cap);

  const brim = new THREE.Mesh(track(new THREE.CylinderGeometry(0.14, 0.14, 0.025, 10, 1, false, -0.8, 1.6)), capMat);
  brim.position.set(0, 0.095, 0.11);
  headGroup.add(brim);

  // Small traveler lantern on belt/left hip (lights softly at dusk/night)
  const lanternGlow = new THREE.Mesh(track(new THREE.BoxGeometry(0.12, 0.18, 0.12)), lanternMat);
  lanternGlow.position.set(-0.22, 0.1, 0.14);
  torso.add(lanternGlow);

  // Articulated arms
  const makeArm = (side: number) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.25, 0.56, 0);
    const upper = new THREE.Mesh(track(new THREE.CylinderGeometry(0.055, 0.05, 0.3, 8)), coatMat);
    upper.position.y = -0.15;
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.y = -0.3;
    const fore = new THREE.Mesh(track(new THREE.CylinderGeometry(0.048, 0.042, 0.26, 8)), coatMat);
    fore.position.y = -0.13;
    elbow.add(fore);

    const hand = new THREE.Mesh(track(new THREE.SphereGeometry(0.045, 7, 7)), skinMat);
    hand.position.y = -0.27;
    elbow.add(hand);

    shoulder.add(elbow);
    torso.add(shoulder);
    return { shoulder, elbow };
  };

  const armL = makeArm(-1);
  const armR = makeArm(1);

  // Articulated legs with boots
  const makeLeg = (side: number) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.11, 0, 0);
    const thigh = new THREE.Mesh(track(new THREE.CylinderGeometry(0.072, 0.06, 0.42, 8)), trousersMat);
    thigh.position.y = -0.21;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.42;
    const shin = new THREE.Mesh(track(new THREE.CylinderGeometry(0.058, 0.048, 0.4, 8)), trousersMat);
    shin.position.y = -0.2;
    knee.add(shin);

    const boot = new THREE.Mesh(track(new THREE.BoxGeometry(0.11, 0.1, 0.23)), bootMat);
    boot.position.set(0, -0.42, 0.045);
    knee.add(boot);

    hip.add(knee);
    pelvis.add(hip);
    return { hip, knee };
  };

  const legL = makeLeg(-1);
  const legR = makeLeg(1);

  // Soft contact shadow decal directly beneath feet
  const shadowMat = track(
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.62,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
  );
  const shadow = new THREE.Mesh(track(new THREE.PlaneGeometry(1.15, 1.15)), shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.05;
  group.add(shadow);

  const updatePose = (
    state: TravelerState,
    pedalAngle: number,
    time: number,
    lanternLevel: number,
    bikeSteer: number,
    bikeLean: number,
  ) => {
    group.position.set(state.x, state.y, state.z);
    group.rotation.order = 'YXZ';
    group.rotation.y = state.yaw;
    group.rotation.z = state.mode === 'bike' ? bikeLean : 0;

    lanternGlow.visible = lanternLevel > 0.08;
    const speed = state.speed;
    const ph = state.stridePhase;

    if (state.mode === 'sitting') {
      pelvis.position.set(0, 0.56, 0);
      torso.rotation.set(0.06, 0, 0);
      headGroup.rotation.set(0.04, Math.sin(time * 0.45) * 0.16, 0);
      legL.hip.rotation.set(-1.48, 0, -0.05);
      legL.knee.rotation.set(1.52, 0, 0);
      legR.hip.rotation.set(-1.48, 0, 0.05);
      legR.knee.rotation.set(1.52, 0, 0);
      armL.shoulder.rotation.set(-0.62, 0, 0.12);
      armL.elbow.rotation.set(-0.68, 0, 0);
      armR.shoulder.rotation.set(-0.62, 0, -0.12);
      armR.elbow.rotation.set(-0.68, 0, 0);
      scarfTailPivot.rotation.set(0.15 + Math.sin(time * 1.9) * 0.08, Math.sin(time * 1.2) * 0.1, 0);
      shadow.visible = false;
      return;
    }

    shadow.visible = true;

    if (state.mode === 'bike') {
      // Positioned cleanly on saddle, leaning gently forward, hands to grips, feet synced to opposing pedals!
      pelvis.position.set(0, 0.96, -0.18);
      torso.rotation.set(0.42, 0, 0);
      headGroup.rotation.set(-0.32, bikeSteer * 0.5, 0);

      // Two-link cyclic crank leg motion locked to opposing pedals
      const aL = pedalAngle;
      const aR = pedalAngle + Math.PI;
      legL.hip.rotation.set(-0.78 + Math.sin(aL) * 0.44, 0, -0.08);
      legL.knee.rotation.set(0.85 - Math.sin(aL - 0.5) * 0.48, 0, 0);
      legR.hip.rotation.set(-0.78 + Math.sin(aR) * 0.44, 0, 0.08);
      legR.knee.rotation.set(0.85 - Math.sin(aR - 0.5) * 0.48, 0, 0);

      // Arms reaching comfortably to handlebars turning with steer angle
      armL.shoulder.rotation.set(-1.12, -bikeSteer * 0.28, 0.12);
      armL.elbow.rotation.set(-0.32, 0, 0);
      armR.shoulder.rotation.set(-1.12, -bikeSteer * 0.28, -0.12);
      armR.elbow.rotation.set(-0.32, 0, 0);

      // Ochre scarf streams visibly behind the rider proportional to cycling speed!
      const stream = Math.min(1.0, speed / 7.5);
      scarfTailPivot.rotation.set(
        0.55 + stream * 0.5 + Math.sin(time * (3 + stream * 8)) * (0.08 + stream * 0.14),
        Math.sin(time * (2.5 + stream * 6)) * (0.1 + stream * 0.16),
        0,
      );
      return;
    }

    // Foot (idle / walk / run)
    const moveBlend = Math.min(1, speed / 1.4);
    const runBlend = THREE.MathUtils.clamp((speed - 2.0) / 2.6, 0, 1);
    const amp = 0.52 * moveBlend + 0.36 * runBlend;
    const bob = Math.abs(Math.sin(ph)) * (0.045 * moveBlend + 0.055 * runBlend);
    const breathe = Math.sin(time * 2.1) * 0.014 * (1 - moveBlend);

    pelvis.position.set(0, 0.86 + bob + breathe, 0);
    torso.rotation.set(0.08 * moveBlend + 0.18 * runBlend, Math.sin(ph) * 0.06 * moveBlend, 0);
    headGroup.rotation.set(-0.04 * runBlend, Math.sin(time * 0.65) * 0.08 * (1 - moveBlend), 0);

    legL.hip.rotation.set(Math.sin(ph) * amp, 0, 0);
    legL.knee.rotation.set(Math.max(0, -Math.sin(ph + 0.45)) * (amp * 1.15), 0, 0);
    legR.hip.rotation.set(Math.sin(ph + Math.PI) * amp, 0, 0);
    legR.knee.rotation.set(Math.max(0, -Math.sin(ph + Math.PI + 0.45)) * (amp * 1.15), 0, 0);

    armL.shoulder.rotation.set(-Math.sin(ph) * amp * 0.72, 0, 0.08);
    armL.elbow.rotation.set(-0.22 - runBlend * 0.75, 0, 0);
    armR.shoulder.rotation.set(-Math.sin(ph + Math.PI) * amp * 0.72, 0, -0.08);
    armR.elbow.rotation.set(-0.22 - runBlend * 0.75, 0, 0);

    scarfTailPivot.rotation.set(
      0.16 + moveBlend * 0.35 + runBlend * 0.4 + Math.sin(time * (2.2 + speed)) * 0.12,
      Math.sin(time * (1.8 + speed * 0.8)) * 0.12,
      0,
    );
  };

  return {
    group,
    shadow,
    lanternGlow,
    updatePose,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
