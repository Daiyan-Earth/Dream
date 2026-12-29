import * as T from 'three';
import type { PaintUniforms } from '../paint/shaders';
import type { Season } from '../types';

export const TAU = Math.PI * 2;
export const V = T.Vector3;
export type Point = T.Vector3;
export const bark = 0x543552,
  brass = 0xe6a550,
  sea = 0x247883,
  cream = 0xffe3ad,
  light = 0x8dfafa;
export const petal = 0xff94bd,
  moss = 0x499570;
// A small palette of shared brush shapes. Bake local transforms and pigment
// into one indexed buffer per patch so each part needn't be a scene node.
const shapes = {
  dab: new T.IcosahedronGeometry(1, 0),
  round: new T.IcosahedronGeometry(1, 1),
  box: new T.BoxGeometry(),
  stem: new T.CylinderGeometry(0.65, 1, 1, 7),
  pillar: new T.CylinderGeometry(1, 1, 1, 10),
  tip: new T.ConeGeometry(1, 1, 6),
  shard: new T.OctahedronGeometry(),
  roll: new T.TorusGeometry(1, 0.35, 5, 12),
  hoop: new T.TorusGeometry(1, 0.059, 5, 36),
  cap: new T.LatheGeometry(
    [
      [0, 0.97],
      [0.26, 0.88],
      [0.64, 0.56],
      [1, 0.14],
      [0.96, 0],
      [0.4, 0.06],
      [0, 0.16],
    ].map(([x, y]) => new T.Vector2(x, y)),
    10,
  ),
  roof: new T.LatheGeometry(
    [
      [0, 1],
      [0.09, 0.65],
      [0.24, 0.43],
      [0.61, 0.2],
      [1, 0.08],
      [1, 0],
      [0, 0],
    ].map(([x, y]) => new T.Vector2(x, y)),
    12,
  ),
};
export type Shape = keyof typeof shapes;
const m = new T.Matrix4(),
  n = new T.Matrix3(),
  q = new T.Quaternion(),
  e = new T.Euler(),
  v = new V(),
  sz = new V(),
  pigment = new T.Color(),
  up = new V(0, 1, 0);
export class Paint {
  positions: number[] = [];
  normals: number[] = [];
  colors: number[] = [];
  fx: number[] = [];
  indices: number[] = [];
  put(
    shape: Shape,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
    glow = 0,
    style = 0,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    q.setFromEuler(e.set(rx, ry, rz, 'YXZ'));
    this.stamp(shape, x, y, z, w, h, d, color, glow, style);
  }
  line(a: Point, b: Point, r: number, color: number, glow = 0, straight = false) {
    v.subVectors(b, a);
    const len = v.length();
    if (len < 0.0001) return;
    q.setFromUnitVectors(up, v.normalize());
    this.stamp(
      straight ? 'pillar' : 'stem',
      (a.x + b.x) / 2,
      (a.y + b.y) / 2,
      (a.z + b.z) / 2,
      r,
      len + r * 0.18,
      r,
      color,
      glow,
      0,
    );
  }
  private stamp(
    shape: Shape,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
    glow: number,
    style: number,
  ) {
    const g = shapes[shape],
      p = g.attributes.position,
      normal = g.attributes.normal,
      base = this.positions.length / 3;
    m.compose(v.set(x, y, z), q, sz.set(w, h, d));
    n.getNormalMatrix(m);
    pigment.setHex(color);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m);
      this.positions.push(v.x, v.y, v.z);
      v.fromBufferAttribute(normal, i).applyNormalMatrix(n);
      this.normals.push(v.x, v.y, v.z);
      this.colors.push(pigment.r, pigment.g, pigment.b);
      this.fx.push(glow, style);
    }
    if (g.index) for (const i of g.index.array) this.indices.push(base + i);
    else for (let i = 0; i < p.count; i++) this.indices.push(base + i);
  }
  finish() {
    const g = new T.BufferGeometry();
    for (const [key, arr, size] of [
      ['position', this.positions, 3],
      ['normal', this.normals, 3],
      ['color', this.colors, 3],
      ['effect', this.fx, 2],
    ] as const)
      g.setAttribute(key, new T.Float32BufferAttribute(arr, size));
    g.setIndex(this.indices);
    g.computeBoundingSphere();
    return g;
  }
}
export const seasons: Record<Season, number> = { spring: 0, summer: 1, autumn: 2, winter: 3 };
export function dreamMaterial(u: PaintUniforms, grain: T.Texture) {
  return new T.ShaderMaterial({
    uniforms: { ...u, grain: { value: grain }, season: { value: 0 } },
    vertexColors: true,
    side: T.DoubleSide,
    vertexShader: `
  uniform float uTime, uWindStrength,season;
  uniform vec3 uSunDir;
  uniform vec4 uContact;
  attribute vec2 effect;
  varying vec3 base,point;
  varying float glow;
  void main(){
   point=(modelMatrix*vec4(position,1.)).xyz;
   vec3 N=normalize(mat3(modelMatrix)*normal);
   vec3 paint=color;
   float response=0.;
   if(effect.y>4.5){point.y+=.24*sin(uTime*6.+point.z*.6);}
   else if(effect.y>3.5){
    response=.42*pow(max(0.,sin(point.y*1.47+point.x*.76+uTime*5.2)),3.);
   }else if(effect.y>2.5){
    response=1.-smoothstep(1.2,6.,length(point.xz-uContact.xy));
    point.y+=.17*sin(uTime*1.54)+.44*response;
   }else if(effect.y>0.5){
    float wave=sin(uTime*1.44+point.x*.56+point.z*.37);
    point.x+=wave*uWindStrength*.065;
    if(effect.y<1.5){
     vec3 hue=season<.5?vec3(1.,.33,.62):season<1.5?vec3(.08,.74,.61):season<2.5?vec3(1.,.32,.045):vec3(.38,.67,1.);
     paint=mix(hue,paint,.27)*(.84+color.g*.31);
    }
   }
   float halfLight=dot(N,uSunDir)*.5+.5;
   float wash=.21+.48*smoothstep(.22,.68,halfLight)+.34*smoothstep(.65,.95,halfLight);
   if(season>2.5 && effect.x<.38)paint=mix(paint,vec3(.77,.89,1.),smoothstep(.42,.83,N.y)*.86);
   base=paint*wash;
   glow=response*1.45+effect.x*(.87+.13*sin(uTime*1.72+point.y*1.3+point.x*.72));
   gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
  }`,
    fragmentShader: `
  uniform sampler2D grain;
  uniform vec3 uSunColor,uAmbientColor,uFogColor,uLanternPos;
  uniform float uFogDensity,uDaylight,uSunIntensity,uLanternLevel;
  varying vec3 base,point;
  varying float glow;
  void main(){
   vec2 uv=vec2(point.x+.54*point.z,point.y-.44*point.z);
   vec3 daub=texture2D(grain,uv*.27).rgb;
   float pool=1.-smoothstep(.0,7.,distance(point,uLanternPos));
   vec3 light=uAmbientColor*.46+uSunColor*(.18+.52*uSunIntensity)+vec3(.94,.54,.26)*pool*uLanternLevel;
   vec3 col=base*max(light,vec3(.13,.17,.3))*(.66+.67*daub.g)+sqrt(base)*glow*(2.25-1.67*uDaylight);
   float air=length(cameraPosition-point)*uFogDensity;
   gl_FragColor=vec4(mix(col,uFogColor,1.-exp(-pow(air,1.4))),1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
  }`,
  });
}
