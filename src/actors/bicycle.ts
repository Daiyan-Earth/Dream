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

  const frameMat = makeMat(0x2c5659); // vintage heritage teal
  const tireMat = makeMat(0x232224);
  const rimMat = makeMat(0xaba79f);
  const leatherMat = makeMat(0x734527);
  const brassMat = makeMat(0xcfa049);
  const lampMat = makeMat(0xffe09c, 0xffcc70, 0.9);

  const group = new THREE.Group();
  const bodyTilt = new THREE.Group();
  group.add(bodyTilt);

  const tube = (a: THREE.Vector3, b: THREE.Vector3, r = 0.024, mat = frameMat) => {
    const dir = b.clone().sub(a);
    const len = dir.length();
    const m = new THREE.Mesh(track(new THREE.CylinderGeometry(r, r, len, 7)), mat);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    bodyTilt.add(m);
    return m;
  };

  // Key frame points in bike local space (+Z forward, bottom-center ground y=0)
  const rearAxle = new THREE.Vector3(0, BIKE_WHEEL_RADIUS, -BIKE_WHEELBASE * 0.5);
  const frontAxle = new THREE.Vector3(0, BIKE_WHEEL_RADIUS, BIKE_WHEELBASE * 0.5);
  const bb = new THREE.Vector3(0, 0.3, -0.06);
  const seatCluster = new THREE.Vector3(0, 0.82, -0.22);
  const headBottom = new THREE.Vector3(0, 0.72, 0.38);
  const headTop = new THREE.Vector3(0, 0.92, 0.33);

  // Classic diamond touring frame
  tube(rearAxle.clone().add(new THREE.Vector3(-0.06, 0, 0)), bb, 0.018);
  tube(rearAxle.clone().add(new THREE.Vector3(0.06, 0, 0)), bb, 0.018);
  tube(rearAxle.clone().add(new THREE.Vector3(-0.06, 0, 0)), seatCluster, 0.016);
  tube(rearAxle.clone().add(new THREE.Vector3(0.06, 0, 0)), seatCluster, 0.016);
  tube(bb, seatCluster, 0.022);
  tube(bb, headBottom, 0.024);
  tube(seatCluster, headTop, 0.021);
  tube(headBottom, headTop, 0.026);

  // Rear curved mudguard/fender
  const fender = new THREE.Mesh(
    track(new THREE.TorusGeometry(BIKE_WHEEL_RADIUS + 0.035, 0.032, 6, 16, Math.PI * 0.85)),
    frameMat,
  );
  fender.rotation.y = Math.PI / 2;
  fender.rotation.z = Math.PI * 0.14;
  fender.position.copy(rearAxle);
  bodyTilt.add(fender);

  // Saddle
  const saddle = new THREE.Mesh(track(new THREE.BoxGeometry(0.16, 0.055, 0.25)), leatherMat);
  saddle.position.set(0, 0.9, -0.24);
  bodyTilt.add(saddle);

  // Crankset & opposing pedals
  const crankPivot = new THREE.Group();
  crankPivot.position.copy(bb);
  const chainring = new THREE.Mesh(track(new THREE.CylinderGeometry(0.095, 0.095, 0.02, 12)), rimMat);
  chainring.rotation.z = Math.PI / 2;
  chainring.position.x = 0.06;
  crankPivot.add(chainring);

  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(track(new THREE.BoxGeometry(0.02, 0.16, 0.025)), rimMat);
    arm.position.set(side * 0.085, side * 0.08, 0);
    crankPivot.add(arm);
    const pedal = new THREE.Mesh(track(new THREE.BoxGeometry(0.09, 0.025, 0.065)), tireMat);
    pedal.position.set(side * 0.135, side * 0.16, 0);
    crankPivot.add(pedal);
  }
  bodyTilt.add(crankPivot);

  // Reusable spoked wheel builder (continuous rim + simplified spokes for clean reading at distance!)
  const makeWheel = () => {
    const wg = new THREE.Group();
    const tire = new THREE.Mesh(track(new THREE.TorusGeometry(BIKE_WHEEL_RADIUS, 0.032, 8, 22)), tireMat);
    tire.rotation.y = Math.PI / 2;
    wg.add(tire);
    const rim = new THREE.Mesh(track(new THREE.TorusGeometry(BIKE_WHEEL_RADIUS - 0.025, 0.012, 6, 20)), rimMat);
    rim.rotation.y = Math.PI / 2;
    wg.add(rim);
    const hub = new THREE.Mesh(track(new THREE.CylinderGeometry(0.032, 0.032, 0.11, 8)), rimMat);
    hub.rotation.z = Math.PI / 2;
    wg.add(hub);
    const spokeGeo = track(new THREE.CylinderGeometry(0.005, 0.005, BIKE_WHEEL_RADIUS * 1.9, 4));
    for (let i = 0; i < 4; i++) {
      const sp = new THREE.Mesh(spokeGeo, rimMat);
      sp.rotation.x = (i * Math.PI) / 4;
      wg.add(sp);
    }
    return wg;
  };

  const rearWheel = makeWheel();
  rearWheel.position.copy(rearAxle);
  bodyTilt.add(rearWheel);

  // Steerable front fork assembly
  const forkPivot = new THREE.Group();
  forkPivot.position.copy(headTop);
  bodyTilt.add(forkPivot);

  const forkBladeGeo = track(new THREE.CylinderGeometry(0.018, 0.014, 0.58, 6));
  for (const sx of [-0.06, 0.06]) {
    const blade = new THREE.Mesh(forkBladeGeo, frameMat);
    blade.position.set(sx, -0.3, 0.11);
    blade.rotation.x = -0.34;
    forkPivot.add(blade);
  }

  // Handlebars with leather grips & brass bell
  const bar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.016, 0.016, 0.56, 8)), rimMat);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, 0.11, -0.02);
  forkPivot.add(bar);

  const stem = new THREE.Mesh(track(new THREE.CylinderGeometry(0.018, 0.018, 0.16, 6)), rimMat);
  stem.position.set(0, 0.04, 0);
  forkPivot.add(stem);

  for (const sx of [-0.26, 0.26]) {
    const grip = new THREE.Mesh(track(new THREE.CylinderGeometry(0.022, 0.022, 0.11, 7)), leatherMat);
    grip.rotation.z = Math.PI / 2;
    grip.position.set(sx, 0.11, -0.05);
    grip.rotation.y = sx > 0 ? -0.22 : 0.22;
    forkPivot.add(grip);
  }

  const bell = new THREE.Mesh(track(new THREE.SphereGeometry(0.032, 8, 6)), brassMat);
  bell.position.set(0.15, 0.145, -0.02);
  forkPivot.add(bell);

  // Brass front dynamo lamp
  const lampHousing = new THREE.Mesh(track(new THREE.CylinderGeometry(0.042, 0.035, 0.09, 8)), brassMat);
  lampHousing.rotation.x = Math.PI / 2;
  lampHousing.position.set(0, 0.03, 0.1);
  forkPivot.add(lampHousing);

  const lampLens = new THREE.Mesh(track(new THREE.CircleGeometry(0.036, 8)), lampMat);
  lampLens.position.set(0, 0.03, 0.148);
  forkPivot.add(lampLens);

  const frontWheel = makeWheel();
  frontWheel.position.set(0, -0.57, 0.21);
  forkPivot.add(frontWheel);

  // Soft contact shadow under parked/moving bike
  const shadowMat = track(
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.56,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
  );
  const shadow = new THREE.Mesh(track(new THREE.PlaneGeometry(0.85, 1.85)), shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.05;
  group.add(shadow);

  const updateVisual = (state: BikeState, lanternLevel: number) => {
    group.position.set(state.x, state.y, state.z);
    group.rotation.order = 'YXZ';
    group.rotation.y = state.yaw;
    group.rotation.x = state.pitch;
    bodyTilt.rotation.z = state.mounted ? state.leanAngle : 0.14; // slight rest tilt on kickstand

    forkPivot.rotation.y = state.steerAngle;
    rearWheel.rotation.x = state.wheelAngle;
    frontWheel.rotation.x = state.wheelAngle;
    crankPivot.rotation.x = state.pedalAngle;

    lampLens.visible = lanternLevel > 0.08;
    // Brief subtle bell ring wobble
    bell.position.y = 0.145 + (state.bellTimer > 0 ? Math.sin(state.bellTimer * 60) * 0.008 : 0);
  };

  return {
    group,
    updateVisual,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
