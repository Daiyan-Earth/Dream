import * as T from 'three';
import type { QualityPreset, WorldSpec } from '../types';
import type { PaintUniforms } from '../paint/shaders';
import { createStream } from '../world/rng';
import { createClearanceIndex } from '../world/clearance';
import { bendGrass, meadowLight } from '../paint/meadowLight';

// Each seed describes the root, height, orientation, plant type and pigment.
// A clump has one dominant flower colour and scattered contrasting flowers.
type Root = [number, number, number, number, number, number, number];
const FLOWER = 0,
  FERN = 1,
  RUSH = 2;
export function drifts(w: WorldSpec) {
  const rng = createStream(1, w.seed, 'river rushes and wildflowers');
  const open = createClearanceIndex(w.colliders);
  const bins = new Map<string, Root[]>();
  function patch(cx: number, cz: number, rx: number, rz: number, angle: number, n: number, type: number) {
    const cos = Math.cos(angle),
      sin = Math.sin(angle),
      tone = rng.int(0, 4);
    for (let j = 0; j < n; j++) {
      const r = Math.sqrt(rng.next()),
        t = rng.range(0, 6.283);
      const dx = Math.cos(t) * r * rx,
        dz = Math.sin(t) * r * rz;
      const x = cx + dx * cos - dz * sin,
        z = cz + dx * sin + dz * cos;
      if (
        !open(x, z, 0.26) ||
        Math.hypot(x - w.landmarks.mill_green.x, z - w.landmarks.mill_green.z) < 12.4 ||
        w.roadInfoAt(x, z).factor > 0.028 ||
        w.seats.some((s) => Math.hypot(s.x - x, s.z - z) < 2.2) ||
        w.dream.sites.some((s) => s.kind === 'gate' && Math.abs(x - s.x) < 1.75 && Math.abs(z - s.z) < 2)
      )
        continue;
      const river = w.riverInfoAt(x, z);
      if (
        type === RUSH
          ? river.distToEdge > 2.75 || river.depth > 0.14 || w.deckHeightAt(x, z) !== null
          : river.distToEdge < 0.65
      )
        continue;
      const key = Math.floor(x / 36) + ',' + Math.floor(z / 36);
      if (!bins.has(key)) bins.set(key, []);
      const height =
        rng.range(0.68, 1.19) * (type === RUSH ? 1.35 : type === FERN ? 0.79 : 0.72) * (1.1 - 0.23 * r);
      bins
        .get(key)!
        .push([
          x,
          w.terrainHeightAt(x, z) - 0.035,
          z,
          height,
          rng.range(0, 6.283),
          type,
          rng.chance(0.86) ? tone : rng.int(0, 4),
        ]);
    }
  }
  for (const pt of w.river.concat(w.outlet)) {
    if (rng.chance(0.3)) continue;
    const d = rng.sign() * (pt.halfWidth + 0.64);
    patch(pt.x - pt.dirZ * d, pt.z + pt.dirX * d, 3.5, 1.26, Math.atan2(pt.dirZ, pt.dirX), 20, RUSH);
  }
  for (let j = 0; j < 26; j++) {
    const t = j * 2.4;
    patch(
      w.pond.x + Math.cos(t) * w.pond.radiusX,
      w.pond.z + Math.sin(t) * w.pond.radiusZ,
      3,
      1.3,
      t + Math.PI / 2,
      24,
      RUSH,
    );
  }
  for (const tree of w.trees) if (rng.chance(0.52)) patch(tree.x + 1.2, tree.z - 0.8, 3.2, 2.1, tree.yaw, 9, FERN);
  for (const road of w.roads)
    for (const p of road.points) {
      if (!rng.chance(0.27)) continue;
      const d = (p.width * 0.5 + rng.range(2.2, 4.8)) * rng.sign();
      patch(p.x - p.tz * d, p.z + p.tx * d, 4.6, 1.74, Math.atan2(p.tz, p.tx), 32, FLOWER);
    }
  const f = w.landmarks.ribbon_fields;
  for (const [cx, cz] of [
    [w.spawn.x, w.spawn.z - 13],
    [f.x, f.z],
    [w.bridges[0].x, w.bridges[0].z + 18],
  ]) {
    for (let j = 0; j < 11; j++) {
      const a = 2.4 * j,
        d = rng.range(6, 23);
      patch(cx + Math.sin(a) * d, cz + Math.cos(a) * d, 5.1, 1.92, rng.range(-0.55, 0.55), 58, FLOWER);
    }
  }
  // Every lower detail prefix still contains all habitats found in this tile.
  for (const roots of bins.values())
    for (let j = roots.length - 1; j > 0; j--) {
      const k = rng.int(0, j);
      [roots[j], roots[k]] = [roots[k], roots[j]];
    }
  return bins;
}

// One blade fan with a stem and a folded rosette. Reeds stretch the rosette
// into a seed head and ferns collapse it into the crown.
function leaves() {
  const points: number[] = [],
    parts: number[] = [],
    indices: number[] = [];
  function ribbon(a: number[], b: number[], c: number[], d: number[], part: number) {
    const i = points.length / 3;
    points.push(...a, ...b, ...c, ...d);
    parts.push(part, part, part, part);
    indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  for (let i = 0; i < 6; i++) {
    const a = 2.4 * i,
      s = Math.sin(a),
      c = Math.cos(a),
      h = 0.33 + 0.066 * i;
    ribbon(
      [0, 0, 0],
      [s * 0.17 - c * 0.063, h * 0.68, c * 0.17 + s * 0.063],
      [s * 0.36, h, c * 0.36],
      [s * 0.17 + c * 0.063, h * 0.68, c * 0.17 - s * 0.063],
      0,
    );
  }
  ribbon([-0.022, 0, 0], [0.022, 0, 0], [0.012, 1, 0], [-0.012, 1, 0], 1);
  ribbon([0, 0, -0.019], [0, 0, 0.019], [0, 1, 0.014], [0, 1, -0.014], 1);
  for (let i = 0; i < 5; i++) {
    const a = i * 1.256637,
      s = Math.sin(a),
      c = Math.cos(a);
    ribbon(
      [0, 0.969, 0],
      [s * 0.085 + c * 0.074, 1.018, c * 0.085 - s * 0.074],
      [s * 0.17, 1.065, c * 0.17],
      [s * 0.085 - c * 0.074, 1.018, c * 0.085 + s * 0.074],
      2,
    );
  }
  return { points, parts, indices };
}
export function groundCover(group: T.Group, w: WorldSpec, u: PaintUniforms) {
  const mat = new T.ShaderMaterial({
    uniforms: { ...u, reach: { value: 67 } },
    side: T.DoubleSide,
    vertexShader: `
   attribute vec4 root;
   attribute vec3 variation;
   attribute float part;
   varying vec3 tint;
   uniform vec3 uGrassDark,uGrassLight,uGrassMid,uAmbientColor,uSunColor,uFogColor;
   uniform float uTime,uWindStrength,uSnowFactor,uSunIntensity,uFogDensity,reach,uLeafLoss;
   ${bendGrass}
   ${meadowLight}
   vec3 petal(float t) {
    if(t<.5)return vec3(1.,.68,.095);
    if(t<1.5)return vec3(1.,.95,.8);
    if(t<2.5)return vec3(.59,.32,.99);
    if(t<3.5)return vec3(1.,.19,.26);
    return vec3(.99,.53,.85);
   }
   void main(){
    vec3 p=position;
    float angle=variation.x;
    bool rush=variation.y>1.5;
    bool fern=variation.y>.5 && !rush;
    if(fern){
      p.xz*=1.78;
      if(part>.5)p*=0.;
    }else if(rush){
      p.xz*=.65;
      if(part>1.5){p.xz*=.46;p.y=1.+(p.y-.969)*2.65;}
    }
    float dist=length(root.xyz-cameraPosition);
    float fade=1.-smoothstep(.78*reach,reach,dist);
    float snow=uSnowFactor*(rush?.43:.97);
    p.xz=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*p.xz;
    float wave=sin(uTime*1.7+root.x*.54+root.z*.74);
    p.x+=.115*p.y*p.y*(wave*uWindStrength+.45);
    p*=root.w*fade*(1.-snow);
    p+=partStems(root.xz,p.y);
    vec3 base=mix(uGrassDark,uGrassLight,clamp(position.y*.86,0.,1.));
    if(fern)base=mix(base,uGrassMid,.43);
    if(part>1.5){
      base=rush?vec3(.38,.17,.046):petal(variation.z);
      base*=mix(.52,1.13,smoothstep(.96,1.04,position.y));
      if(!rush)base=mix(base,vec3(.59,.31,.08),smoothstep(.25,.85,uLeafLoss));
    }
    vec3 light=uAmbientColor*.52+uSunColor*(.17+.56*uSunIntensity);
    tint=base*light*fieldLight(root.xz,uTime,uSunIntensity);
    tint=mix(tint,uFogColor,1.-exp(-pow(dist*uFogDensity,1.55)));
    gl_Position=projectionMatrix*viewMatrix*vec4(root.xyz+p,1.);
   }`,
    fragmentShader: `
   varying vec3 tint;
   void main(){
    gl_FragColor=vec4(tint,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`,
  });
  const { points, parts, indices } = leaves();
  const tiles = Array.from(drifts(w), ([key, roots]) => {
    const geo = new T.InstancedBufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(points, 3));
    geo.setAttribute('part', new T.Float32BufferAttribute(parts, 1));
    geo.setIndex(indices);
    const origins: number[] = [],
      variations: number[] = [],
      box = new T.Box3(),
      point = new T.Vector3();
    for (const [x, y, z, h, a, kind, c] of roots) {
      origins.push(x, y, z, h);
      variations.push(a, kind, c);
      box.expandByPoint(point.set(x, y, z));
    }
    geo.setAttribute('root', new T.InstancedBufferAttribute(new Float32Array(origins), 4));
    geo.setAttribute('variation', new T.InstancedBufferAttribute(new Float32Array(variations), 3));
    geo.boundingSphere = box.expandByScalar(2.7).getBoundingSphere(new T.Sphere());
    geo.instanceCount = roots.length;
    const mesh = new T.Mesh(geo, mat);
    mesh.name = 'drifts/' + key;
    group.add(mesh);
    return { mesh, count: roots.length };
  });
  return {
    quality(q: QualityPreset) {
      mat.uniforms.reach.value = q === 'low' ? 42 : q === 'high' ? 91 : 67;
      for (const { mesh, count } of tiles)
        mesh.geometry.instanceCount = Math.ceil(count * (q === 'low' ? 0.38 : q === 'high' ? 1 : 0.76));
    },
    update(eye: T.Vector3) {
      for (const { mesh } of tiles) {
        const s = mesh.geometry.boundingSphere!;
        mesh.visible = eye.distanceToSquared(s.center) < (s.radius + mat.uniforms.reach.value) ** 2;
      }
    },
    dispose() {
      for (const { mesh } of tiles) {
        group.remove(mesh);
        mesh.geometry.dispose();
      }
      mat.dispose();
    },
  };
}
