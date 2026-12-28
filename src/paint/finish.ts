import * as T from 'three';
import type { QualityPreset } from '../types';

// Work on the resolved sRGB frame, after the scene's own tone mapping and
// before the HTML HUD. A single reusable copy keeps the canvas MSAA path.
export function oilFinish() {
  const size = new T.Vector2();
  let frame: T.FramebufferTexture | undefined;
  const uniforms = {
    picture: { value: null as T.Texture | null },
    texel: { value: new T.Vector2() },
    spread: { value: 1 },
  };
  const material = new T.ShaderMaterial({
    uniforms,
    depthWrite: false,
    depthTest: false,
    toneMapped: false,
    vertexShader: `
      varying vec2 at;
      void main() {
        at = position.xy * .5 + .5;
        gl_Position = vec4(position.xy, 0., 1.);
      }`,
    fragmentShader: `
      varying vec2 at;
      uniform vec2 texel;
      uniform float spread;
      uniform sampler2D picture;
      float value(vec3 c) { return dot(c,vec3(.27,.62,.11)); }
      vec3 tap(vec2 delta) { return texture2D(picture, at + texel*delta).rgb; }
      // Stop paint bleeding from bright skies into branches and silhouettes.
      void stroke(inout vec4 sum, vec3 pigment, vec3 base, float weight) {
        vec3 d = pigment-base;
        float w = weight/(1.+dot(d,d)*23.);
        sum += vec4(pigment,1.)*w;
      }
      void main() {
        vec3 center = tap(vec2(0.));
        vec3 a = tap(vec2(-1.,0.)), b = tap(vec2(1.,0.));
        vec3 c = tap(vec2(0.,-1.)), d = tap(vec2(0.,1.));
        vec2 gradient = vec2(value(b-a),value(d-c));
        vec2 p = gl_FragCoord.xy/spread;
        float angle = .43 + .58*sin(p.x*.037+p.y*.053)+.22*cos(p.y*.083);
        vec2 brush = vec2(cos(angle),sin(angle));
        vec2 edge = vec2(-gradient.y, gradient.x);
        if(dot(edge,brush)<0.) edge=-edge;
        vec2 dir = normalize(brush*.073+edge);
        float ridges = sin(dot(p,vec2(-.69,1.91))+.68*sin(p.x*.15));
        vec2 stride = dir * spread * (1.36+.21*ridges);
        vec4 paint = vec4(center,1.);
        stroke(paint,tap(stride),center,.83);
        stroke(paint,tap(-stride),center,.83);
        stroke(paint,tap(stride*2.12),center,.49);
        stroke(paint,tap(-stride*2.12),center,.49);
        vec3 pigment = paint.rgb/paint.a;
        float relief = clamp(value(center-pigment),-.085,.085);
        vec3 softened = mix(pigment,.25*(a+b+c+d),.19);
        float bristle = .035*ridges * smoothstep(.013,.15,length(gradient));
        gl_FragColor = vec4(softened*(1.+bristle)+.25*relief,1.);
      }`,
  });
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const triangle = new T.Mesh(geo, material);
  triangle.frustumCulled = false;
  const camera = new T.Camera();
  function release() {
    frame?.dispose();
    frame = undefined;
    uniforms.picture.value = null;
  }
  return {
    draw(renderer: T.WebGLRenderer, quality: QualityPreset) {
      if (quality === 'low') {
        if (frame) release();
        return;
      }
      renderer.getDrawingBufferSize(size);
      if (size.x < 1 || size.y < 1) return;
      if (!frame || frame.image.width !== size.x || frame.image.height !== size.y) {
        release();
        frame = new T.FramebufferTexture(size.x, size.y);
        frame.minFilter = frame.magFilter = T.LinearFilter;
        uniforms.picture.value = frame;
        uniforms.texel.value.set(1 / size.x, 1 / size.y);
      }
      uniforms.spread.value = renderer.getPixelRatio() * (quality === 'high' ? 1.38 : 1);
      renderer.copyFramebufferToTexture(frame);
      renderer.render(triangle, camera);
    },
    dispose() {
      release();
      geo.dispose();
      material.dispose();
    },
  };
}
