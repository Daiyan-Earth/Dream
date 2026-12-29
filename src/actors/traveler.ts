import { pedalTarget, reach } from './contact';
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
    bikePitch?: number,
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

  const makeMat = (
    color: number,
    opts?: { emissive?: number; emissiveNight?: number; scale?: number; doubleSide?: boolean },
  ) =>
    track(
      createPaintedSolidMaterial({
        color,
        brushTex: textures.brushGrain,
        uniforms,
        scale: opts?.scale ?? 1.9,
        useLocalSpace: true,
        snowCap: false,
        emissive: opts?.emissive,
        emissiveNightFactor: opts?.emissiveNight,
        doubleSide: opts?.doubleSide,
      }),
    );

  // Cohesive storybook traveler palette
  const coatMat = makeMat(0x253759);
  const coatTrimMat = makeMat(0x1b2842);
  const shirtMat = makeMat(0xe5dbc6);
  const trousersMat = makeMat(0x353139);
  const scarfMat = makeMat(0xd99234, { doubleSide: true });
  const skinMat = makeMat(0xe2b693, { scale: 1.2 });
  const cheekMat = makeMat(0xd68e7d, { scale: 1.0 });
  const eyeMat = makeMat(0x1e1a1a, { scale: 3.0 });
  const hairMat = makeMat(0x4c3021);
  const capMat = makeMat(0x3d3530);
  const leatherMat = makeMat(0x704326);
  const brassMat = makeMat(0xd4a44d);
  const bootMat = makeMat(0x2b1f1a);
  const lanternGlassMat = makeMat(0xffe09c, { emissive: 0xffc05e, emissiveNight: 0.95 });

  const group = new THREE.Group();

  // Hip pivot for natural breathing, walk bob, cycling saddle drop, and bench seating
  const pelvis = new THREE.Group();
  pelvis.position.y = 0.88;
  group.add(pelvis);

  // Softly rounded hip/pelvis bridge so torso and legs join seamlessly
  const pelvisMesh = new THREE.Mesh(track(new THREE.SphereGeometry(0.185, 12, 10)), coatTrimMat);
  pelvisMesh.scale.set(1.06, 0.72, 0.84);
  pelvisMesh.position.y = 0.04;
  pelvis.add(pelvisMesh);

  // Upper body pivot
  const torso = new THREE.Group();
  pelvis.add(torso);

  // Tailored flared wool coat via LatheGeometry (smooth silhouette, zero box edges!)
  const coatProfile = [
    new THREE.Vector2(0.245, -0.04),
    new THREE.Vector2(0.235, 0.08),
    new THREE.Vector2(0.19, 0.24),
    new THREE.Vector2(0.195, 0.38),
    new THREE.Vector2(0.215, 0.52),
    new THREE.Vector2(0.175, 0.62),
    new THREE.Vector2(0.095, 0.66),
    new THREE.Vector2(0.0, 0.66),
  ];
  const coatGeo = track(new THREE.LatheGeometry(coatProfile, 16));
  const coatBody = new THREE.Mesh(coatGeo, coatMat);
  coatBody.scale.set(1.08, 1.0, 0.8);
  torso.add(coatBody);

  // A rolled river chart sits in two leather loops across the back of the coat.
  const chart = new THREE.Group();
  chart.position.set(0, 0.32, -0.198);
  chart.rotation.z = -0.33;
  torso.add(chart);
  const roll = new THREE.Mesh(track(new THREE.CylinderGeometry(0.058, 0.058, 0.46, 12)), shirtMat);
  roll.rotation.z = Math.PI / 2;
  chart.add(roll);
  for (const side of [-1, 1]) {
    const strap = new THREE.Mesh(track(new THREE.CylinderGeometry(0.065, 0.065, 0.046, 12)), leatherMat);
    strap.position.x = side * 0.125;
    strap.rotation.z = Math.PI / 2;
    const stud = new THREE.Mesh(track(new THREE.SphereGeometry(0.018, 8, 6)), brassMat);
    stud.position.set(strap.position.x, 0, -0.063);
    chart.add(strap, stud);
  }

  // Soft rounded shoulder capelet / yoke draping naturally over the arms
  const yokeGeo = track(new THREE.SphereGeometry(0.24, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.48));
  const yoke = new THREE.Mesh(yokeGeo, coatTrimMat);
  yoke.scale.set(1.12, 0.62, 0.82);
  yoke.position.set(0, 0.49, 0);
  torso.add(yoke);

  // Front coat center placket & cream collar V-neck peek
  const creamV = new THREE.Mesh(track(new THREE.ConeGeometry(0.075, 0.16, 10)), shirtMat);
  creamV.rotation.x = Math.PI;
  creamV.position.set(0, 0.56, 0.165);
  creamV.scale.set(1.0, 1.0, 0.35);
  torso.add(creamV);

  const buttonGeo = track(new THREE.SphereGeometry(0.017, 7, 6));
  for (const by of [0.22, 0.34, 0.46]) {
    const btn = new THREE.Mesh(buttonGeo, brassMat);
    btn.position.set(0, by, 0.165 + (by - 0.34) * 0.08);
    torso.add(btn);
  }

  // Leather belt hugging the waist with brass buckle
  const belt = new THREE.Mesh(track(new THREE.TorusGeometry(0.188, 0.024, 7, 18)), leatherMat);
  belt.rotation.x = Math.PI / 2;
  belt.scale.set(1.06, 0.82, 1.0);
  belt.position.y = 0.24;
  torso.add(belt);

  const buckle = new THREE.Mesh(track(new THREE.BoxGeometry(0.058, 0.048, 0.025)), brassMat);
  buckle.position.set(0, 0.24, 0.165);
  torso.add(buckle);

  // Sculpted crossbody leather satchel strap
  const strapCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.14, 0.62, 0.02),
    new THREE.Vector3(-0.08, 0.54, 0.16),
    new THREE.Vector3(0.08, 0.32, 0.17),
    new THREE.Vector3(0.22, 0.14, 0.02),
    new THREE.Vector3(0.16, 0.34, -0.15),
    new THREE.Vector3(-0.08, 0.56, -0.14),
    new THREE.Vector3(-0.14, 0.62, 0.02),
  ]);
  torso.add(new THREE.Mesh(track(new THREE.TubeGeometry(strapCurve, 20, 0.018, 6, true)), leatherMat));

  // Rounded leather satchel with curved flap & brass clasp
  const satchelGroup = new THREE.Group();
  satchelGroup.position.set(0.23, 0.11, -0.02);
  satchelGroup.rotation.z = 0.16;
  satchelGroup.rotation.y = 0.12;
  const bagShape = new THREE.Shape();
  bagShape.moveTo(-0.09, -0.08);
  bagShape.quadraticCurveTo(-0.11, -0.1, -0.11, -0.04);
  bagShape.lineTo(-0.11, 0.07);
  bagShape.quadraticCurveTo(-0.11, 0.095, -0.07, 0.095);
  bagShape.lineTo(0.07, 0.095);
  bagShape.quadraticCurveTo(0.11, 0.095, 0.11, 0.07);
  bagShape.lineTo(0.11, -0.04);
  bagShape.quadraticCurveTo(0.11, -0.1, 0.09, -0.08);
  bagShape.closePath();
  const bagGeo = track(
    new THREE.ExtrudeGeometry(bagShape, {
      depth: 0.075,
      bevelEnabled: true,
      bevelThickness: 0.018,
      bevelSize: 0.018,
      bevelSegments: 2,
    }),
  );
  bagGeo.center();
  const bagMesh = new THREE.Mesh(bagGeo, leatherMat);
  bagMesh.rotation.y = Math.PI / 2;
  satchelGroup.add(bagMesh);
  const bagClasp = new THREE.Mesh(track(new THREE.CylinderGeometry(0.018, 0.018, 0.02, 8)), brassMat);
  bagClasp.rotation.z = Math.PI / 2;
  bagClasp.position.set(0.058, 0.01, 0);
  satchelGroup.add(bagClasp);
  torso.add(satchelGroup);

  // Cozy ochre knitted scarf wrap + 3-segment articulated waving cloth tail!
  const scarfRing = new THREE.Mesh(track(new THREE.TorusGeometry(0.145, 0.052, 9, 16)), scarfMat);
  scarfRing.rotation.x = Math.PI / 2;
  scarfRing.position.set(0, 0.64, 0.01);
  scarfRing.scale.set(1.06, 0.94, 1.0);
  torso.add(scarfRing);

  const scarfKnot = new THREE.Mesh(track(new THREE.SphereGeometry(0.056, 8, 7)), scarfMat);
  scarfKnot.position.set(0.05, 0.61, -0.13);
  scarfKnot.scale.set(1.25, 0.9, 0.9);
  torso.add(scarfKnot);

  // Continuous smooth tapered knitted cloth ribbon (zero rigid capsule stick segments!)
  const scarfSegs = 12;
  const scarfGeo = track(new THREE.PlaneGeometry(0.115, 0.78, 2, scarfSegs));
  const scarfBasePos = new Float32Array(scarfGeo.attributes.position.array);
  const scarfRibbon = new THREE.Mesh(scarfGeo, scarfMat);
  scarfRibbon.position.set(0.05, 0.61, -0.14);
  scarfRibbon.frustumCulled = false;
  torso.add(scarfRibbon);

  // Small sculpted neck
  const neck = new THREE.Mesh(track(new THREE.CylinderGeometry(0.056, 0.068, 0.12, 10)), skinMat);
  neck.position.set(0, 0.69, 0.01);
  torso.add(neck);

  // Sculpted stylized Head with expressive readable features & curved newsboy/traveler cap
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.82, 0.015);
  torso.add(headGroup);

  const head = new THREE.Mesh(track(new THREE.SphereGeometry(0.145, 16, 14)), skinMat);
  head.scale.set(0.95, 1.04, 1.0);
  headGroup.add(head);

  // Subtle nose bridge, ears, eyes, and rosy cheek hints
  const nose = new THREE.Mesh(track(new THREE.SphereGeometry(0.028, 8, 7)), skinMat);
  nose.scale.set(0.82, 0.9, 1.25);
  nose.position.set(0, -0.01, 0.145);
  headGroup.add(nose);

  const earGeo = track(new THREE.SphereGeometry(0.032, 7, 6));
  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(earGeo, skinMat);
    ear.position.set(sx * 0.136, -0.01, -0.01);
    ear.scale.set(0.5, 1.0, 0.85);
    headGroup.add(ear);

    const eye = new THREE.Mesh(track(new THREE.SphereGeometry(0.016, 7, 6)), eyeMat);
    eye.position.set(sx * 0.048, 0.025, 0.129);
    headGroup.add(eye);

    const cheek = new THREE.Mesh(track(new THREE.SphereGeometry(0.024, 6, 5)), cheekMat);
    cheek.scale.set(1.2, 0.7, 0.35);
    cheek.position.set(sx * 0.072, -0.025, 0.118);
    headGroup.add(cheek);
  }

  // Sculpted chestnut hair sweep hugging nape & sides
  const hairBack = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.156, 14, 11, 0, Math.PI * 2, 0, Math.PI * 0.62)),
    hairMat,
  );
  hairBack.position.set(0, 0.015, -0.025);
  hairBack.rotation.x = -0.32;
  headGroup.add(hairBack);

  const hairCurlGeo = track(new THREE.SphereGeometry(0.055, 8, 7));
  for (const sx of [-1, 1]) {
    const curl = new THREE.Mesh(hairCurlGeo, hairMat);
    curl.position.set(sx * 0.115, 0.02, 0.04);
    curl.scale.set(0.65, 1.0, 1.1);
    headGroup.add(curl);
  }

  // Soft curved traveler's flat cap / beret using LatheGeometry + curved brim
  const capProfile = [
    new THREE.Vector2(0.145, 0.0),
    new THREE.Vector2(0.168, 0.025),
    new THREE.Vector2(0.178, 0.068),
    new THREE.Vector2(0.155, 0.105),
    new THREE.Vector2(0.07, 0.128),
    new THREE.Vector2(0.0, 0.132),
  ];
  const capDome = new THREE.Mesh(track(new THREE.LatheGeometry(capProfile, 16)), capMat);
  capDome.position.set(0, 0.055, -0.015);
  capDome.rotation.x = -0.14;
  capDome.scale.set(1.0, 1.0, 1.08);
  headGroup.add(capDome);

  const capBand = new THREE.Mesh(track(new THREE.TorusGeometry(0.148, 0.014, 6, 16)), leatherMat);
  capBand.rotation.x = Math.PI / 2 - 0.14;
  capBand.position.set(0, 0.07, -0.005);
  headGroup.add(capBand);

  const brimShape = new THREE.Shape();
  brimShape.moveTo(-0.115, 0);
  brimShape.quadraticCurveTo(0, 0.11, 0.115, 0);
  brimShape.quadraticCurveTo(0, 0.025, -0.115, 0);
  const brimGeo = track(
    new THREE.ExtrudeGeometry(brimShape, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.005, bevelSegments: 1 }),
  );
  brimGeo.rotateX(Math.PI / 2 + 0.12);
  const brim = new THREE.Mesh(brimGeo, capMat);
  brim.position.set(0, 0.072, 0.115);
  headGroup.add(brim);

  // Sculpted brass traveler lantern on belt (hexagonal cage, domed hood, handle bail & glowing glass)
  const lanternGroup = new THREE.Group();
  lanternGroup.position.set(-0.22, 0.09, 0.15);
  const lBase = new THREE.Mesh(track(new THREE.CylinderGeometry(0.058, 0.068, 0.032, 6)), brassMat);
  lBase.position.y = -0.08;
  lanternGroup.add(lBase);
  const lanternGlow = new THREE.Mesh(track(new THREE.CylinderGeometry(0.044, 0.044, 0.125, 6)), lanternGlassMat);
  lanternGroup.add(lanternGlow);
  const lCap = new THREE.Mesh(track(new THREE.ConeGeometry(0.072, 0.065, 6)), brassMat);
  lCap.position.y = 0.095;
  lanternGroup.add(lCap);
  const lBail = new THREE.Mesh(track(new THREE.TorusGeometry(0.042, 0.007, 5, 10, Math.PI)), brassMat);
  lBail.position.y = 0.12;
  lanternGroup.add(lBail);
  // Subtle frame bars
  const barGeo = track(new THREE.CylinderGeometry(0.006, 0.006, 0.14, 4));
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    const bar = new THREE.Mesh(barGeo, brassMat);
    bar.position.set(Math.cos(a) * 0.052, 0, Math.sin(a) * 0.052);
    lanternGroup.add(bar);
  }
  torso.add(lanternGroup);

  // Smooth articulated Capsule arms with cuffs & sculpted mittens
  const upperArmGeo = track(new THREE.CapsuleGeometry(0.054, 0.2, 5, 10));
  const foreArmGeo = track(new THREE.CapsuleGeometry(0.046, 0.18, 5, 10));
  const cuffGeo = track(new THREE.TorusGeometry(0.048, 0.014, 6, 12));
  const handGeo = track(new THREE.SphereGeometry(0.046, 10, 8));

  const makeArm = (side: number) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.245, 0.54, 0);
    const upper = new THREE.Mesh(upperArmGeo, coatMat);
    upper.position.y = -0.14;
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.y = -0.275;
    const fore = new THREE.Mesh(foreArmGeo, coatMat);
    fore.position.y = -0.125;
    elbow.add(fore);

    const cuff = new THREE.Mesh(cuffGeo, coatTrimMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = -0.21;
    elbow.add(cuff);

    const hand = new THREE.Mesh(handGeo, skinMat);
    hand.scale.set(0.85, 1.05, 0.92);
    hand.position.y = -0.265;
    elbow.add(hand);

    shoulder.add(elbow);
    torso.add(shoulder);
    return { shoulder, elbow, side };
  };

  const armL = makeArm(-1);
  const armR = makeArm(1);

  // Smooth articulated Capsule legs with cuffed leather travel boots
  const thighGeo = track(new THREE.CapsuleGeometry(0.072, 0.28, 5, 10));
  const shinGeo = track(new THREE.CapsuleGeometry(0.056, 0.27, 5, 10));
  const bootShaftGeo = track(new THREE.CylinderGeometry(0.062, 0.056, 0.16, 10));
  const bootCuffGeo = track(new THREE.TorusGeometry(0.062, 0.014, 6, 12));
  const bootFootGeo = track(new THREE.CapsuleGeometry(0.052, 0.13, 5, 10));
  bootFootGeo.rotateX(Math.PI / 2);

  const makeLeg = (side: number) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.105, -0.02, 0);
    const thigh = new THREE.Mesh(thighGeo, trousersMat);
    thigh.position.y = -0.19;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.39;
    const shin = new THREE.Mesh(shinGeo, trousersMat);
    shin.position.y = -0.18;
    knee.add(shin);

    const bootShaft = new THREE.Mesh(bootShaftGeo, bootMat);
    bootShaft.position.y = -0.32;
    knee.add(bootShaft);

    const bootCuff = new THREE.Mesh(bootCuffGeo, leatherMat);
    bootCuff.rotation.x = Math.PI / 2;
    bootCuff.position.y = -0.245;
    knee.add(bootCuff);

    const bootFoot = new THREE.Mesh(bootFootGeo, bootMat);
    bootFoot.scale.set(1.04, 0.78, 1.0);
    bootFoot.position.set(0, -0.415, 0.055);
    knee.add(bootFoot);

    hip.add(knee);
    pelvis.add(hip);
    return { hip, knee, bootFoot, side };
  };

  const legL = makeLeg(-1);
  const legR = makeLeg(1);

  // Soft contact shadow decal directly beneath feet
  const shadowMat = track(
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.66,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    }),
  );
  const shadow = new THREE.Mesh(track(new THREE.PlaneGeometry(1.26, 1.26)), shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.04;
  shadow.renderOrder = 2;
  group.add(shadow);

  const animateScarf = (basePitch: number, waveAmp: number, waveFreq: number, time: number) => {
    const pos = scarfGeo.attributes.position as THREE.BufferAttribute;
    const lift = THREE.MathUtils.clamp((basePitch + 0.05) * 1.45, 0, 1); // 0 idle droop, 1 brisk riding stream
    for (let i = 0; i < pos.count; i++) {
      const bx = scarfBasePos[i * 3 + 0];
      const by = scarfBasePos[i * 3 + 1];
      // t = 0 at knot, 1 at flowing tail tip
      const t = THREE.MathUtils.clamp((0.39 - by) / 0.78, 0, 1);
      const taper = 1.0 - t * 0.28;
      // Smooth S-wave fluttering back and gently downward
      const reachBack = -0.086 * Math.sin(Math.PI * t) - t * (0.14 + lift * 0.56);
      const droopY = -t * (0.48 - lift * 0.34) + Math.sin(t * 4.8 - time * waveFreq) * waveAmp * t * 0.24;
      const swayX = Math.sin(t * 4.2 - time * waveFreq * 0.82) * waveAmp * t * 0.16;
      const edgeCurl = Math.abs(bx) * 0.28 * Math.sin(t * 5.0 - time * waveFreq * 1.1);
      pos.setXYZ(i, bx * taper + swayX, droopY + edgeCurl, reachBack);
    }
    pos.needsUpdate = true;
    scarfGeo.computeVertexNormals();
  };

  const legs = [legL,legR], arms = [armL,armR];
  const target = new THREE.Vector3(), pole = new THREE.Vector3();
  const pivot = new THREE.Vector3(0,0.92,0.33), up = new THREE.Vector3(0,1,0);
  const inverseTorso = new THREE.Quaternion();
  const updatePose = (
    state: TravelerState,
    pedalAngle: number,
    time: number,
    lanternLevel: number,
    bikeSteer: number,
    bikeLean: number,
    bikePitch = 0,
  ) => {
    group.position.set(state.x, state.y, state.z);
    group.rotation.order = 'YXZ';
    group.rotation.y = state.yaw;
    group.rotation.x = state.mode === 'bike' ? bikePitch : 0;
    if (state.mode !== 'bike') {
      for (const leg of legs) {
        leg.bootFoot.quaternion.identity();
        leg.bootFoot.position.set(0,-0.415,0.055);
      }
    }
    group.rotation.z = state.mode === 'bike' ? bikeLean : 0;

    lanternGlow.visible = true;
    lanternGroup.scale.setScalar(lanternLevel > 0.06 ? 1.0 : 0.92);
    const speed = state.speed;
    const ph = state.stridePhase;

    if (state.mode === "sitting" || state.mode==="boat") {
      pelvis.position.set(0, 0.56, 0);
      torso.rotation.set(0.06, 0, 0);
      headGroup.rotation.set(0.04, Math.sin(time * 0.45) * 0.16, 0);
      legL.hip.rotation.set(-1.46, 0, -0.06);
      legL.knee.rotation.set(1.48, 0, 0);
      legR.hip.rotation.set(-1.46, 0, 0.06);
      legR.knee.rotation.set(1.48, 0, 0);
      armL.shoulder.rotation.set(-0.58, 0, 0.12);
      armL.elbow.rotation.set(-0.68, 0, 0);
      armR.shoulder.rotation.set(-0.58, 0, -0.12);
      armR.elbow.rotation.set(-0.68, 0, 0);
      if (state.mode === 'boat') {
        const row = Math.sin(ph);
        torso.rotation.x = 0.15 + 0.16 * row;
        headGroup.rotation.x = -0.12 * row;
        armL.shoulder.rotation.x = armR.shoulder.rotation.x = -0.92 - 0.36 * row;
        armL.elbow.rotation.x = armR.elbow.rotation.x = -0.67 + 0.35 * row;
        pelvis.position.y += 0.057 * Math.sin(time * 2.2);
      }
      animateScarf(-0.18, 0.09, 2.0, time);
      shadow.visible = false;
      return;
    }

    shadow.visible = true;

    if (state.mode === 'bike') {
      pelvis.position.set(0,0.974,-0.225);
      torso.rotation.set(0.60+0.065*Math.min(1,speed/8),0,0);
      inverseTorso.copy(torso.quaternion).invert();
      headGroup.rotation.set(-0.47,bikeSteer*0.52,0);
      for(const {hip,knee,bootFoot,side} of legs) {
        pedalTarget(target,side,pedalAngle).sub(pelvis.position);
        target.y += 0.067;
        target.z -= 0.045;
        reach(hip,knee,target,pole.set(side*0.1,0,1),0.415);
        bootFoot.quaternion.copy(hip.quaternion).multiply(knee.quaternion).invert();
        bootFoot.position.set(0,0,0.045).applyQuaternion(bootFoot.quaternion);
        bootFoot.position.y -= 0.415;
      }
      for(const {shoulder,elbow,side} of arms) {
        target.set(side*0.275,0.122,-0.085).applyAxisAngle(up,bikeSteer)
          .add(pivot).sub(pelvis.position).applyQuaternion(inverseTorso);
        reach(shoulder,elbow,target,pole.set(side*0.58,-1,-0.3),0.265);
      }

      const stream = Math.min(1.0, speed / 7.5);
      animateScarf(0.18 + stream * 0.35, 0.1 + stream * 0.18, 3.2 + stream * 7.0, time);
      return;
    }

    // Foot (idle / walk / run)
    const moveBlend = Math.min(1, speed / 1.4);
    const runBlend = THREE.MathUtils.clamp((speed - 2.0) / 2.6, 0, 1);
    const amp = 0.52 * moveBlend + 0.38 * runBlend;
    const bob = Math.abs(Math.sin(ph)) * (0.042 * moveBlend + 0.056 * runBlend);
    const breathe = Math.sin(time * 2.1) * 0.012 * (1 - moveBlend);

    pelvis.position.set(0, 0.87 + bob + breathe, 0);
    torso.rotation.set(0.08 * moveBlend + 0.18 * runBlend, Math.sin(ph) * 0.07 * moveBlend, 0);
    headGroup.rotation.set(-0.04 * runBlend, Math.sin(time * 0.65) * 0.08 * (1 - moveBlend), 0);

    legL.hip.rotation.set(Math.sin(ph) * amp, 0, -0.02);
    legL.knee.rotation.set(Math.max(0, -Math.sin(ph + 0.45)) * (amp * 1.15), 0, 0);
    legR.hip.rotation.set(Math.sin(ph + Math.PI) * amp, 0, 0.02);
    legR.knee.rotation.set(Math.max(0, -Math.sin(ph + Math.PI + 0.45)) * (amp * 1.15), 0, 0);

    armL.shoulder.rotation.set(-Math.sin(ph) * amp * 0.72, 0, 0.09);
    armL.elbow.rotation.set(-0.22 - runBlend * 0.75, 0, 0);
    armR.shoulder.rotation.set(-Math.sin(ph + Math.PI) * amp * 0.72, 0, -0.09);
    armR.elbow.rotation.set(-0.22 - runBlend * 0.75, 0, 0);

    animateScarf(-0.22 + moveBlend * 0.35 + runBlend * 0.32, 0.1 + moveBlend * 0.12, 2.2 + speed * 1.1, time);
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
