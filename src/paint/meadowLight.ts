import type { Vector4 } from 'three';
import type { BikeState, TravelerState } from '../types';

// A segment from the leading wheel (or the feet) to the last bent stems.
// Its length grows with speed. No history textures or per-blade CPU updates.
export function contactSegment(out: Vector4, traveler: TravelerState, bike: BikeState) {
  const riding = traveler.mode === 'bike';
  const actor = riding ? bike : traveler;
  const front = riding ? 0.58 : 0;
  const back = front + Math.min(1.7, Math.abs(actor.speed) * 0.16);
  const x = Math.sin(actor.yaw), z = Math.cos(actor.yaw);
  return out.set(actor.x + front*x, actor.z + front*z, actor.x - back*x, actor.z - back*z);
}

export const bendGrass = /* glsl */ `
  uniform vec4 uContact;
  vec3 partStems(vec2 root, float height) {
    vec2 offset = root - uContact.xy;
    vec2 axis = uContact.zw - uContact.xy;
    float t = clamp(dot(offset,axis)/max(0.001,dot(axis,axis)),0.,1.);
    vec2 away = offset - t*axis;
    float d2 = dot(away,away);
    float weight = (1.0-smoothstep(0.015,0.38,d2)) * (1.0-0.63*t);
    vec2 push = away * inversesqrt(0.022+d2);
    return vec3(push.x*0.82,-0.64,push.y*0.82) * height * weight;
  }
`;

// Long patches of cool skylight travel over all the overlapping meadow layers.
export const meadowLight = /* glsl */ `
  vec3 fieldLight(vec2 xz, float time, float sunlight) {
    vec2 p = xz - vec2(0.62,0.24)*time;
    float light = sin(dot(p,vec2(0.097,0.051)) + 1.35*sin(p.y*0.12))
                + 0.57*sin(dot(p,vec2(0.18,-0.24))) + 0.22*cos(p.y*0.51);
    float cloud = smoothstep(-0.36,1.22,light)*smoothstep(0.3,1.3,sunlight);
    return mix(vec3(1.),vec3(0.48,0.68,0.93),cloud);
  }
`;
