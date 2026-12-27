import * as THREE from 'three';
import { BikeState } from '../types';
import { PaintTextures } from '../paint/atlas';
import { createPaintedSolidMaterial, PaintUniforms } from '../paint/shaders';

export const BIKE_WHEELBASE = 1.08;
export const BIKE_WHEEL_RADIUS = 0.35;

export interface BicycleRig {
  group: THREE.Group;
  updateVisual: (state: BikeState, lanternLevel: number) => void;
  dispose: () => void;
}

export function createBicycleRig(
  textures: PaintTextures,
  uniforms: PaintUniforms,
): BicycleRig {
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
        scale: 2.2,
        useLocalSpace: true,
        snowCap: false,
        emissive,
        emissiveNightFactor: emissiveNight,
      }),
    );

  const frameMat = makeMat(0x285a5e); // vintage British racing teal
  const tireMat = makeMat(0x232224);
  const creamWallMat = makeMat(0xd6ccb6);
  const rimMat = makeMat(0xb6b1a8);
  const leatherMat = makeMat(0x744526);
  const wickerMat = makeMat(0xb68b52);
  const blanketMat = makeMat(0xb55539);
  const brassMat = makeMat(0xd4a44d);
  const lampMat = makeMat(0xffe09c, 0xffcc70, 0.95);

  const group = new THREE.Group();
  const bodyTilt = new THREE.Group();
  // Lift frame by tire tube radius (0.032) so outer tire rubber sits flush on the road surface!
  bodyTilt.position.y = 0.032;
  group.add(bodyTilt);

  const tube = (a: THREE.Vector3, b: THREE.Vector3, r = 0.024, mat = frameMat) => {
    const dir = b.clone().sub(a);
    const len = dir.length();
    const m = new THREE.Mesh(track(new THREE.CylinderGeometry(r, r, len, 8)), mat);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    bodyTilt.add(m);
    return m;
  };

  const rearAxle = new THREE.Vector3(0, BIKE_WHEEL_RADIUS, -BIKE_WHEELBASE * 0.5);
  const frontAxle = new THREE.Vector3(0, BIKE_WHEEL_RADIUS, BIKE_WHEELBASE * 0.5);
  const bb = new THREE.Vector3(0, 0.3, -0.06);
  const seatCluster = new THREE.Vector3(0, 0.82, -0.22);
  const headBottom = new THREE.Vector3(0, 0.72, 0.38);
  const headTop = new THREE.Vector3(0, 0.92, 0.33);

  // Classic lugged diamond touring frame
  tube(rearAxle.clone().add(new THREE.Vector3(-0.06, 0, 0)), bb, 0.018);
  tube(rearAxle.clone().add(new THREE.Vector3(0.06, 0, 0)), bb, 0.018);
  tube(rearAxle.clone().add(new THREE.Vector3(-0.06, 0, 0)), seatCluster, 0.016);
  tube(rearAxle.clone().add(new THREE.Vector3(0.06, 0, 0)), seatCluster, 0.016);
  tube(bb, seatCluster, 0.022);
  tube(bb, headBottom, 0.024);
  tube(seatCluster, headTop, 0.021);
  tube(headBottom, headTop, 0.027);
  // Subtle brass headbadge lug rings
  const lugGeo = track(new THREE.CylinderGeometry(0.029, 0.029, 0.032, 10));
  for (const p of [headBottom, headTop]) {
    const lug = new THREE.Mesh(lugGeo, brassMat);
    lug.position.copy(p);
    lug.rotation.x = 0.24;
    bodyTilt.add(lug);
  }

  // Curved rear & rear luggage rack
  const fenderGeo = track(new THREE.TorusGeometry(BIKE_WHEEL_RADIUS + 0.038, 0.028, 7, 20, Math.PI * 0.92));
  const rearFender = new THREE.Mesh(fenderGeo, frameMat);
  rearFender.rotation.y = Math.PI / 2;
  rearFender.rotation.z = Math.PI * 0.1;
  rearFender.position.copy(rearAxle);
  bodyTilt.add(rearFender);

  // Rear tubular pannier rack
  const rackTop = new THREE.Vector3(0, 0.78, -0.58);
  tube(seatCluster, rackTop.clone().add(new THREE.Vector3(0, 0, 0.14)), 0.01, rimMat);
  tube(rearAxle.clone().add(new THREE.Vector3(-0.065, 0, 0)), rackTop.clone().add(new THREE.Vector3(-0.065, 0, -0.02)), 0.01, rimMat);
  tube(rearAxle.clone().add(new THREE.Vector3(0.065, 0, 0)), rackTop.clone().add(new THREE.Vector3(0.065, 0, -0.02)), 0.01, rimMat);
  const rackPlatform = new THREE.Mesh(track(new THREE.BoxGeometry(0.15, 0.018, 0.34)), rimMat);
  rackPlatform.position.set(0, 0.78, -0.56);
  bodyTilt.add(rackPlatform);

  // Sculpted Brooks-style leather touring saddle via ExtrudeGeometry
  const saddleShape = new THREE.Shape();
  saddleShape.moveTo(-0.082, -0.11);
  saddleShape.quadraticCurveTo(-0.09, -0.02, -0.045, 0.06);
  saddleShape.quadraticCurveTo(0, 0.13, 0, 0.13);
  saddleShape.quadraticCurveTo(0, 0.13, 0.045, 0.06);
  saddleShape.quadraticCurveTo(0.09, -0.02, 0.082, -0.11);
  saddleShape.quadraticCurveTo(0, -0.135, -0.082, -0.11);
  const saddleGeo = track(
    new THREE.ExtrudeGeometry(saddleShape, {
      depth: 0.032,
      bevelEnabled: true,
      bevelThickness: 0.014,
      bevelSize: 0.012,
      bevelSegments: 2,
    }),
  );
  saddleGeo.rotateX(Math.PI / 2);
  saddleGeo.center();
  const saddle = new THREE.Mesh(saddleGeo, leatherMat);
  saddle.position.set(0, 0.9, -0.25);
  bodyTilt.add(saddle);

  // Seatpost & springs
  tube(seatCluster, new THREE.Vector3(0, 0.89, -0.24), 0.016, rimMat);

  // Crankset, chain guard & opposing pedals
  const chainGuard = new THREE.Mesh(track(new THREE.CylinderGeometry(0.115, 0.115, 0.025, 14, 1, false, 0, Math.PI * 1.4)), frameMat);
  chainGuard.rotation.z = Math.PI / 2;
  chainGuard.position.set(0.068, bb.y, bb.z - 0.02);
  bodyTilt.add(chainGuard);

  const crankPivot = new THREE.Group();
  crankPivot.position.copy(bb);
  const chainring = new THREE.Mesh(track(new THREE.CylinderGeometry(0.095, 0.095, 0.018, 16)), rimMat);
  chainring.rotation.z = Math.PI / 2;
  chainring.position.x = 0.06;
  crankPivot.add(chainring);

  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.012, 0.14, 4, 6)), rimMat);
    arm.position.set(side * 0.085, side * 0.08, 0);
    crankPivot.add(arm);
    const pedal = new THREE.Mesh(track(new THREE.BoxGeometry(0.09, 0.024, 0.068)), tireMat);
    pedal.position.set(side * 0.135, side * 0.16, 0);
    crankPivot.add(pedal);
  }
  bodyTilt.add(crankPivot);

  // Detailed spoked cream-wall vintage wheels
  const makeWheel = () => {
    const wg = new THREE.Group();
    const tire = new THREE.Mesh(track(new THREE.TorusGeometry(BIKE_WHEEL_RADIUS, 0.032, 10, 28)), tireMat);
    tire.rotation.y = Math.PI / 2;
    wg.add(tire);
    const creamWall = new THREE.Mesh(track(new THREE.TorusGeometry(BIKE_WHEEL_RADIUS - 0.016, 0.016, 7, 26)), creamWallMat);
    creamWall.rotation.y = Math.PI / 2;
    wg.add(creamWall);
    const rim = new THREE.Mesh(track(new THREE.TorusGeometry(BIKE_WHEEL_RADIUS - 0.032, 0.011, 7, 24)), rimMat);
    rim.rotation.y = Math.PI / 2;
    wg.add(rim);
    const hub = new THREE.Mesh(track(new THREE.CylinderGeometry(0.034, 0.034, 0.11, 10)), rimMat);
    hub.rotation.z = Math.PI / 2;
    wg.add(hub);
    const spokeGeo = track(new THREE.CylinderGeometry(0.0045, 0.0045, BIKE_WHEEL_RADIUS * 1.88, 4));
    for (let i = 0; i < 8; i++) {
      const sp = new THREE.Mesh(spokeGeo, rimMat);
      sp.rotation.x = (i * Math.PI) / 8;
      wg.add(sp);
    }
    return wg;
  };

  const rearWheel = makeWheel();
  rearWheel.position.copy(rearAxle);
  bodyTilt.add(rearWheel);

  // Steerable front fork assembly with curved moustache handlebars, wicker basket & brass torpedo lamp
  const forkPivot = new THREE.Group();
  forkPivot.position.copy(headTop);
  bodyTilt.add(forkPivot);

  const forkBladeGeo = track(new THREE.CylinderGeometry(0.019, 0.013, 0.59, 7));
  for (const sx of [-0.06, 0.06]) {
    const blade = new THREE.Mesh(forkBladeGeo, frameMat);
    blade.position.set(sx, -0.3, 0.11);
    blade.rotation.x = -0.34;
    forkPivot.add(blade);
  }

  // Front mudguard
  const frontFender = new THREE.Mesh(
    track(new THREE.TorusGeometry(BIKE_WHEEL_RADIUS + 0.036, 0.026, 7, 18, Math.PI * 0.7)),
    frameMat,
  );
  frontFender.rotation.y = Math.PI / 2;
  frontFender.rotation.z = Math.PI * 0.18;
  frontFender.position.set(0, -0.57, 0.21);
  forkPivot.add(frontFender);

  // Curved swept-back touring handlebars via TubeGeometry
  const barCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.3, 0.12, -0.11),
    new THREE.Vector3(-0.22, 0.13, -0.02),
    new THREE.Vector3(-0.08, 0.12, 0.01),
    new THREE.Vector3(0.0, 0.115, 0.015),
    new THREE.Vector3(0.08, 0.12, 0.01),
    new THREE.Vector3(0.22, 0.13, -0.02),
    new THREE.Vector3(0.3, 0.12, -0.11),
  ]);
  forkPivot.add(new THREE.Mesh(track(new THREE.TubeGeometry(barCurve, 20, 0.014, 7, false)), rimMat));

  const stem = new THREE.Mesh(track(new THREE.CylinderGeometry(0.018, 0.018, 0.15, 8)), rimMat);
  stem.position.set(0, 0.04, 0.005);
  forkPivot.add(stem);

  // Stitched leather grips
  for (const sx of [-1, 1]) {
    const grip = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.021, 0.085, 4, 8)), leatherMat);
    grip.rotation.x = Math.PI / 2;
    grip.rotation.z = sx * 0.65;
    grip.position.set(sx * 0.275, 0.122, -0.085);
    forkPivot.add(grip);
  }

  // Woven wicker front basket with rolled terracotta blanket inside!
  const basketGeo = track(new THREE.CylinderGeometry(0.175, 0.135, 0.22, 12));
  const basket = new THREE.Mesh(basketGeo, wickerMat);
  basket.scale.set(1.22, 1.0, 0.86);
  basket.position.set(0, -0.02, 0.22);
  forkPivot.add(basket);
  const basketRim = new THREE.Mesh(track(new THREE.TorusGeometry(0.175, 0.014, 6, 16)), leatherMat);
  basketRim.rotation.x = Math.PI / 2;
  basketRim.scale.set(1.22, 0.86, 1.0);
  basketRim.position.set(0, 0.09, 0.22);
  forkPivot.add(basketRim);

  const rolledBlanket = new THREE.Mesh(track(new THREE.CylinderGeometry(0.062, 0.062, 0.3, 10)), blanketMat);
  rolledBlanket.rotation.z = Math.PI / 2;
  rolledBlanket.rotation.y = 0.08;
  rolledBlanket.position.set(0, 0.095, 0.2);
  forkPivot.add(rolledBlanket);

  // Sculpted brass bell dome
  const bell = new THREE.Mesh(track(new THREE.SphereGeometry(0.032, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62)), brassMat);
  bell.position.set(0.16, 0.14, 0.005);
  forkPivot.add(bell);

  // Torpedo brass dynamo headlamp mounted beneath basket
  const lampHousing = new THREE.Mesh(track(new THREE.LatheGeometry([
    new THREE.Vector2(0.0, -0.048),
    new THREE.Vector2(0.025, -0.036),
    new THREE.Vector2(0.042, 0.0),
    new THREE.Vector2(0.046, 0.042),
    new THREE.Vector2(0.04, 0.046),
  ], 12)), brassMat);
  lampHousing.rotation.x = Math.PI / 2;
  lampHousing.position.set(0, -0.17, 0.26);
  forkPivot.add(lampHousing);

  const lampLens = new THREE.Mesh(track(new THREE.SphereGeometry(0.038, 10, 8)), lampMat);
  lampLens.scale.set(1, 1, 0.45);
  lampLens.position.set(0, -0.17, 0.304);
  forkPivot.add(lampLens);

  // Subtle warm forward light cone radiating from dynamo headlamp on dark evenings & nights
  const beamGeo = track(new THREE.ConeGeometry(1.15, 4.8, 16, 1, true));
  beamGeo.translate(0, -2.4, 0);
  beamGeo.rotateX(-Math.PI * 0.56);
  const beamMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xffd282,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    }),
  );
  const lampBeam = new THREE.Mesh(beamGeo, beamMat);
  lampBeam.position.set(0, -0.17, 0.32);
  lampBeam.renderOrder = 3;
  forkPivot.add(lampBeam);

  const frontWheel = makeWheel();
  frontWheel.position.set(0, -0.57, 0.21);
  forkPivot.add(frontWheel);

  // Soft contact shadow under parked/moving bike (polygonOffset keeps it crisp over road mesh)
  const shadowMat = track(
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.68,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    }),
  );
  const shadow = new THREE.Mesh(track(new THREE.PlaneGeometry(0.96, 1.98)), shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.04;
  shadow.renderOrder = 2;
  group.add(shadow);

  const updateVisual = (state: BikeState, lanternLevel: number) => {
    group.position.set(state.x, state.y, state.z);
    group.rotation.order = 'YXZ';
    group.rotation.y = state.yaw;
    group.rotation.x = state.pitch;
    bodyTilt.rotation.z = state.mounted ? state.leanAngle : 0.14;

    forkPivot.rotation.y = state.steerAngle;
    rearWheel.rotation.x = state.wheelAngle;
    frontWheel.rotation.x = state.wheelAngle;
    crankPivot.rotation.x = state.pedalAngle;

    lampLens.visible = true;
    lampMat.uniforms.uEmissiveNight.value = lanternLevel > 0.08 ? 0.95 : 0.05;
    lampBeam.visible = lanternLevel > 0.08;
    beamMat.opacity = lanternLevel * 0.13;
    bell.position.y = 0.14 + (state.bellTimer > 0 ? Math.sin(state.bellTimer * 60) * 0.008 : 0);
  };

  return {
    group,
    updateVisual,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
