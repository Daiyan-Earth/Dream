import {roadPoint} from '../districts/roads';
import * as T from 'three';
import type { QualityPreset, WorldSpec } from '../types';
import type { PaintUniforms } from '../paint/shaders';
import { createStream } from '../world/rng';
import { TAU } from './paint';

export function atmosphere(group: T.Group, w: WorldSpec, u: PaintUniforms) {
  const a = w.dream.spring,
    r = createStream(1, w.seed, 'sky spray');
  // Column tapers into falling strands of paint. The upper lip sits on the lake.
  const geo = new T.CylinderGeometry(2.42, 1.04, 29.72 - a.y, 22, 28, true);
  const material = new T.ShaderMaterial({
    uniforms: { ...u },
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    vertexShader: `
 uniform float uTime;
 varying vec2 flow;
 void main(){
  flow=uv;
  vec3 p=position;
  float k=1.-uv.y;
  p.z+=sin(3.14159*k)*1.6;
  p.x+=.3*sin(6.*k+uTime*1.3)*k;
  p.xz*=.82+.15*cos(uv.x*37.7+uv.y*5.+uTime*1.2)+.45*pow(k,9.);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
 }`,
    fragmentShader: `
 uniform float uTime,uDaylight;
 varying vec2 flow;
 void main(){
  float x=flow.x*6.283185;
  float t=flow.y*21.+uTime*5.;
  float streak=sin(x*23.+.7*sin(t*.42))+sin(x*49.+t*.34)*.61;
  float foam=smoothstep(.7,1.5,streak)+pow(1.-flow.y,6.)+smoothstep(.92,1.,flow.y);
  vec3 col=mix(vec3(.019,.56,.83),vec3(.61,1.51,1.65),clamp(.24+.5*sin(t+x*6.)+.24*streak,0.,1.));
  gl_FragColor=vec4(col*(.76+.37*uDaylight)+foam*vec3(.62,.79,1.),.62+.21*streak);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`,
  });
  material.forceSinglePass = true;
  const fall = new T.Mesh(geo, material);
  fall.name = 'Moonfall';
  fall.position.set(a.x, (29.72 + a.y) * 0.5, a.z);
  group.add(fall);
  const positions: number[] = [],
    data: number[] = [];
  function mote(x: number, y: number, z: number, k: number) {
    positions.push(x, y, z);
    data.push(k, r.next() * TAU, r.next());
  }
  for (let i = 0; i < 125; i++) {
    const t = r.next() * TAU,
      d = r.range(0.4, 3.7);
    mote(a.x + Math.cos(t) * d, a.y + 0.14, a.z + Math.sin(t) * d, 0);
  }
  const homes = [...w.dream.sites, w.spawn, ...w.dream.wild];
  // Interleave regions so Low retains a sample in every district.
  for(let j=0;j<620;j++){
    for(let id=1;id<=6;id++){
      const pt=roadPoint(id,r.range(445,616),r.range(-13,13));
      mote(pt.x,w.terrainHeightAt(pt.x,pt.z),pt.z,2+id);
    }
  }
  for (let j = 0; j < 65; j++)
    for (const site of homes) {
      const x = site.x + r.range(-8, 8),
        z = site.z + r.range(-8, 8);
      mote(x, w.terrainHeightAt(x, z) + r.range(0.45, 3.6), z, 1);
      if (j % 4 === 0) mote(x, site.y + r.range(0.9, 3.2), z, 2);
    }
  const dots = new T.BufferGeometry();
  dots.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  dots.setAttribute('params', new T.Float32BufferAttribute(data, 3));
  const fx = new T.ShaderMaterial({
    uniforms: { ...u },
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `
 attribute vec3 params;
 uniform float uTime,uDaylight,uSnowFactor,uRainAmount;
 varying vec4 tint;
 varying float kind;
 void main(){
  kind=params.x;
  float t=params.y+uTime*(.41+params.z*.29);
  vec3 p=position;
  float size;
  if(params.x<.5){
   float life=fract(t*1.6);
   p.y+=life*(1.-life)*6.*params.z;
   tint=vec4(.36,.96,1.,.63*(1.-life));
   size=.29;
  }else if(params.x<1.5){
   p+=vec3(sin(t),sin(t*2.)*.42,cos(t*.7));
   tint=vec4(mix(vec3(1.,.76,.22),vec3(.27,.95,1.),uSnowFactor),(.56+.42*sin(4.*t))*(1.-uDaylight*.91)*(1.-.7*uRainAmount));
   size=.176;
  }else if(params.x<2.5){
   p.x+=sin(t*.3)*4.;
   tint=vec4(.49,.54,1.,(.037+.016*sin(t))*(1.-.68*uDaylight));
   size=9.;
  }else{
   float a=fract(params.y+uTime*(.076+.075*params.z));
   float fade=sin(a*3.14159);
   p.xz+=vec2(sin(t),cos(t*.63))*(.6+params.z*1.4);
   if(params.x<3.5){
     p.y+=10.*(1.-a);
     tint=vec4(.73,.96,1.,fade); size=.123;
   }else if(params.x<4.5){
     p.x+=a*10.;p.y+=.32+fade*params.z*3.;
     tint=vec4(1.,.48,.053,.18*fade); size=.7;
   }else if(params.x<5.5){
     p.y+=10.*(1.-fract(a*3.));
     tint=vec4(.41,.92,1.,.58*fade); size=.15;
   }else if(params.x<6.5){
     p.y+=7.*(1.-a);p.z+=sin(t*.72)*2.;
     tint=vec4(1.,.23,.49,.96*fade); size=.29;
   }else if(params.x<7.5){
     p.y+=a*5.;
     tint=vec4(.13,1.,.85,fade*(.68+.32*sin(t*4.)));size=.29;
   }else{
     p.y+=a*9.;
     tint=vec4(1.,.17,.012,fade);size=.21;
   }
  }
  vec4 eye=modelViewMatrix*vec4(p,1.);
  tint.a*=smoothstep(1.,3.,-eye.z)*(1.-smoothstep(32.,91.,-eye.z));
  gl_Position=projectionMatrix*eye;
  gl_PointSize=clamp(size*680./max(.1,-eye.z),1.,156.);
 }`,
    fragmentShader: `
 varying vec4 tint;
 varying float kind;
 void main(){
  vec2 p=gl_PointCoord*2.-1.;
  if(kind==5.)p.x*=6.;
  if(kind==6.){
    p=mat2(.8,-.6,.6,.8)*p;
    p.x*=1.9;
  }
  float r=dot(p,p);
  if(r>1.)discard;
  gl_FragColor=vec4(tint.rgb,tint.a*pow(1.-r,(kind==6.||kind==3.)?.48:3.));
  #include <colorspace_fragment>
 }`,
  });
  const points = new T.Points(dots, fx);
  points.name = 'Moon mist and fireflies';
  group.add(points);
  return {
    quality(q: QualityPreset) {
      dots.setDrawRange(0, Math.floor((data.length / 3) * (q === 'low' ? 0.36 : q === 'balanced' ? 0.72 : 1)));
    },
    dispose() {
      for (const m of [points, fall]) {
        group.remove(m);
        m.geometry.dispose();
        m.material.dispose();
      }
    },
  };
}
