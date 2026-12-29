import {portGround} from '../voyage/basin';
import { pathGLSL } from '../districts/trail';
import { bendGrass, meadowLight } from '../paint/meadowLight';
import * as THREE from 'three';
import type { QualityPreset, WorldSpec } from '../types';
import type { PaintUniforms } from '../paint/shaders';

// Use the rendered mesh, including the diagonal of each triangle. Sampling the
// analytic hills instead would bury the shorter blades between terrain vertices.
export function grassSurface(world: WorldSpec, terrain: THREE.PlaneGeometry) {
  const p = terrain.getAttribute('position');
  const n = terrain.parameters.widthSegments + 1;
  const data = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    let clearance = portGround(x,z)?0:Math.min(8, world.riverInfoAt(x, z).distToEdge);
    for (const b of world.buildings) {
      const dx = x - b.x, dz = z - b.z;
      if (Math.abs(dx) > 25 || Math.abs(dz) > 25) continue;
      const u = dx * Math.cos(b.yaw) - dz * Math.sin(b.yaw);
      const v = dx * Math.sin(b.yaw) + dz * Math.cos(b.yaw);
      clearance = Math.min(clearance, Math.max(Math.abs(u) - b.width / 2,
        -v - b.depth / 2, v - b.depth / 2 - (b.hasStall ? 2.3 : 0.6)));
    }
    data[4 * i] = p.getY(i);
    data[4 * i + 1] = clearance;
    data[4 * i + 2] = terrain.getAttribute('normal').getY(i);
    data[4 * i + 3] = 1;
  }
  const map = new THREE.DataTexture(data, n, n, THREE.RGBAFormat, THREE.FloatType);
  map.needsUpdate = true;
  return map;
}

// One tuft. Near ribbons have a bent middle joint and a fine tip. Broader
// distant blades keep the silhouette with one triangle apiece.
export function bladeTuft(near: boolean) {
  const geo = new THREE.InstancedBufferGeometry();
  const vertices: number[] = [], indices: number[] = [];
  for (let blade = 0; blade < (near ? 16 : 10); blade++) {
    const start = vertices.length / 3;
    vertices.push(-1, 0, blade, 1, 0, blade);
    if (near) {
      for (const [t,w] of [[0.36,0.85],[0.72,0.46]]) {
        const k = vertices.length / 3;
        vertices.push(-w,t,blade,w,t,blade);
        indices.push(k-2,k-1,k,k,k-1,k+1);
      }
    }
    const end = vertices.length / 3;
    vertices.push(0, 1, blade);
    indices.push(end-2, end-1, end);
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.setIndex(indices);
  return geo;
}

const vertexShader = /* glsl */ `
  ${bendGrass}
  ${meadowLight}
  attribute vec2 tile;
  uniform float intensity;
  uniform sampler2D surface, layers;
  ${pathGLSL}
  uniform float span, seed, side, spacing, nearBand, transition;
  uniform vec2 square, wind;
  uniform float time, strength, snow;
  uniform vec3 sun, darkGrass, midGrass, tips;
  varying vec3 tint, worldPoint;

  vec3 random3(vec2 p) {
    vec3 a = fract(vec3(p.xyx) * vec3(0.1031,0.1030,0.0973) + seed);
    a += dot(a, a.yzx + 33.33);
    return fract((a.xxy + a.yzz) * a.zyx);
  }

  void main() {
    // Recycle the grid at whole cell boundaries. Jitter, pigment and wind
    // are keyed to world coordinates, so the grass stays put during a ride.
    float id = mod(float(gl_InstanceID), 64.0);
    vec2 cell = tile + vec2(mod(id, 8.0), floor(id / 8.0));
    vec3 clump = random3(cell);
    vec3 blade = random3(cell + (position.z + 1.0) * vec2(13.41, 31.37));
    vec2 xz = (cell + 0.5 + (clump.xy - 0.5) * 0.65 + (blade.xy - 0.5) * 1.27) * spacing;
    float dist = length(xz - cameraPosition.xz);
    float limit = (side * 0.5 - 2.0) * spacing;
    float fade = 1.0 - smoothstep(limit * 0.69, limit, dist);
    if (nearBand < 0.5) fade *= smoothstep(transition * 0.53, transition * 0.91, dist);
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    if (fade < 0.02 || distance(square,xz) < 12.1 || max(abs(xz.x),abs(xz.y)) >= span*0.5) return;
    vec2 uv = xz / 768.0 + 0.5;
    float road = textureLod(layers, uv, 0.0).r;
    if(length(xz)>330.){
      road=max(road,1.-smoothstep(2.8,3.75,realmPath(xz)));
      float sector=mod(floor(atan(xz.x,-xz.y)*.95492966+.5)+6.,6.);
      if(sector==0.||sector==1.||sector==4.||sector==5.)fade*=1.-smoothstep(333.,391.,length(xz));
    }
    if (road > 0.32) return;

    vec2 grid = (xz / span + 0.5) * float(textureSize(surface,0).x - 1);
    ivec2 a = ivec2(floor(grid));
    vec2 f = fract(grid);
    bool upper = f.x + f.y > 1.0;
    if (upper) f = 1.0 - f;
    vec3 land = texelFetch(surface, a + (upper ? ivec2(1) : ivec2(0)), 0).xyz * (1.0-f.x-f.y)
              + texelFetch(surface, a + (upper ? ivec2(0,1) : ivec2(1,0)), 0).xyz * f.x
              + texelFetch(surface, a + (upper ? ivec2(1,0) : ivec2(0,1)), 0).xyz * f.y;
    fade *= smoothstep(0.25, 1.35, land.y) * smoothstep(0.68, 0.93, land.z);
    if (fade < 0.02) return;

    float swath = 0.5 + 0.28*sin(xz.x*0.65 + sin(xz.y*0.52)*2.2) + 0.21*cos(xz.y*1.2+xz.x*0.51);
    float height = (0.11 + 0.16*swath + 0.23*blade.z) * (0.74+0.43*clump.z)
                 * fade * (1.0-road) * (1.0-0.94*snow);
    float t = position.y;
    float wave = sin(dot(xz,vec2(0.65,0.38))-time*1.82) + 0.32*sin(time*3.1+xz.y*2.8);
    vec2 bend = (blade.xy - 0.5) * 1.25 + wind * (0.32+wave*0.28)*strength;
    float angle = blade.x * 6.2831853;
    vec2 right = mix(vec2(viewMatrix[0][0],viewMatrix[2][0]),vec2(cos(angle),sin(angle)),0.24);
    if (nearBand < 0.5) right = normalize(mix(right,vec2(viewMatrix[0][0],viewMatrix[2][0]),0.65)+vec2(0.0001));
    float width = spacing * mix(0.105,0.066,nearBand) * (0.65+0.7*blade.y);
    vec2 shift = right * position.x * width + bend * height * t * t * (0.7+0.3*t);
    worldPoint = vec3(xz.x+shift.x,land.x-0.035+height*t,xz.y+shift.y);
    worldPoint += partStems(xz,height*t*t);
    float shadow = textureLod(layers,uv + sun.xz * (0.005/max(0.50,sun.y)),0.0).g;
    vec3 base = mix(darkGrass,midGrass,0.26+swath*0.47+blade.x*0.25);
    base *= mix(vec3(0.82,0.94,1.05),vec3(1.10,1.02,0.78),blade.y);
    vec3 upperTint = mix(base,tips,0.16+0.36*blade.z);
    tint = mix(base*0.66,upperTint,smoothstep(0.0,0.92,t));
    tint *= fieldLight(xz,time,intensity);
    tint *= mix(vec3(1.0),vec3(0.28,0.41,0.62),shadow);
    gl_Position = projectionMatrix * viewMatrix * vec4(worldPoint,1.0);
  }
`;

const fragmentShader = /* glsl */ `
  varying vec3 tint, worldPoint;
  uniform vec3 sunlight, ambient, lamp, mist;
  uniform float intensity, glow, fog;
  void main() {
    float pool = max(0.0,1.0-distance(lamp,worldPoint)/8.5);
    float pigment = 0.96 + 0.04*sin(worldPoint.y*87.0 + sin(worldPoint.x*31.0+worldPoint.z*27.0));
    vec3 color = pigment * tint * (ambient*0.39 + sunlight*(0.34+intensity*0.52)
               + vec3(1.0,0.63,0.26)*glow*pool*pool);
    float air = distance(cameraPosition,worldPoint)*fog;
    gl_FragColor = vec4(mix(color,mist,1.0-exp(-pow(air,1.55))),1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function buildGrass(group: THREE.Group, world: WorldSpec, terrain: THREE.PlaneGeometry,
  layers: THREE.Texture, u: PaintUniforms) {
  const surface = grassSurface(world, terrain);
  const square = world.landmarks.mill_green;
  const transition = {value: 0};
  const meshes = [true,false].map(near => {
    const material = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, vertexShader, fragmentShader,
      uniforms: {
        uContact: u.uContact, surface: {value: surface}, layers: {value: layers}, span: {value: terrain.parameters.width},
        seed: {value: (world.seed % 65521) / 65521}, square: {value: new THREE.Vector2(square.x,square.z)},
        side: {value: 0}, spacing: {value: near ? 0.27 : 0.53}, nearBand: {value: Number(near)}, transition,
        wind: u.uWindDir, time: u.uTime, strength: u.uWindStrength, snow: u.uSnowFactor,
        sun: u.uSunDir, sunlight: u.uSunColor, ambient: u.uAmbientColor, intensity: u.uSunIntensity,
        lamp: u.uLanternPos, glow: u.uLanternLevel, mist: u.uFogColor, fog: u.uFogDensity,
        darkGrass: u.uGrassDark, midGrass: u.uGrassMid, tips: u.uGrassLight,
      },
    });
    const geometry = bladeTuft(near);
    // Each offset is reused by 64 consecutive tuft instances.
    const offsets = new THREE.InstancedBufferAttribute(new Float32Array(32 * 32 * 2), 2, false, 64);
    geometry.setAttribute('tile', offsets.setUsage(THREE.DynamicDrawUsage));
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = near ? 'grass/blades' : 'grass/field';
    mesh.frustumCulled = false;
    group.add(mesh);
    return mesh;
  });
  const bounds = new THREE.Box3();
  const frustum = new THREE.Frustum();
  const matrix = new THREE.Matrix4();
  const n = surface.image.width;
  const heights = surface.image.data!;
  const gridScale = (n - 1) / terrain.parameters.width;
  const grid = (v: number) => Math.min(n - 1, Math.max(0, Math.floor(v * gridScale + (n - 1) / 2)));
  return {
    update(camera: THREE.Camera) {
      camera.updateMatrixWorld();
      frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      const eye = camera.position;
      for (const mesh of meshes) {
        const {side, spacing, nearBand} = mesh.material.uniforms;
        const stride = 8 * spacing.value;
        const outer = (side.value * 0.5 - 2) * spacing.value;
        const inner = nearBand.value ? 0 : transition.value * 0.53;
        const tile = mesh.geometry.getAttribute('tile') as THREE.InstancedBufferAttribute;
        let count = 0;
        for (let i = Math.floor((eye.x - outer) / stride)-1; i <= Math.floor((eye.x + outer) / stride)+1; i++) {
          for (let j = Math.floor((eye.z - outer) / stride)-1; j <= Math.floor((eye.z + outer) / stride)+1; j++) {
            const x = i * stride, z = j * stride;
            const d = Math.hypot(x + stride/2 - eye.x, z + stride/2 - eye.z);
            if (d > outer + stride || d < inner - stride) continue;
            // Bound every terrain triangle touched by the tile, including jitter and wind.
            let low = Infinity, high = -Infinity;
            const x1 = Math.min(n-1, grid(x+stride+1)+1), z1 = Math.min(n-1, grid(z+stride+1)+1);
            for (let row = grid(z-1); row <= z1; row++) {
              for (let col = grid(x-1); col <= x1; col++) {
                const y = heights[4 * (row*n + col)];
                low = Math.min(low, y);
                high = Math.max(high, y);
              }
            }
            bounds.min.set(x-1, low-1, z-1);
            bounds.max.set(x+stride+1, high+1, z+stride+1);
            if (frustum.intersectsBox(bounds)) tile.setXY(count++, i*8, j*8);
          }
        }
        mesh.geometry.instanceCount = count * 64;
        if (count) {
          tile.clearUpdateRanges();
          tile.addUpdateRange(0, count * 2);
          tile.needsUpdate = true;
        }
      }
    },
    quality(preset: QualityPreset) {
      const sides = { low: [60,108], balanced: [88,174], high: [122,230] }[preset];
      transition.value = (sides[0]/2 - 2) * meshes[0].material.uniforms.spacing.value;
      meshes.forEach((mesh,i) => {
        mesh.geometry.instanceCount = 0;
        mesh.material.uniforms.side.value = sides[i];
      });
    },
    dispose() {
      surface.dispose();
      for (const mesh of meshes) {
        group.remove(mesh);
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    },
  };
}
