import { pathGLSL } from '../districts/trail';
import { bendGrass, meadowLight } from './meadowLight';
import * as THREE from 'three';

export interface PaintUniforms {
  uContact: { value: THREE.Vector4 };
  uTime: { value: number };
  uWindDir: { value: THREE.Vector2 };
  uWindStrength: { value: number };
  uSunDir: { value: THREE.Vector3 };
  uSunColor: { value: THREE.Color };
  uSunIntensity: { value: number };
  uAmbientColor: { value: THREE.Color };
  uShadowTint: { value: THREE.Color };
  uFogColor: { value: THREE.Color };
  uFogDensity: { value: number };
  uLanternPos: { value: THREE.Vector3 };
  uLanternLevel: { value: number };
  uSnowFactor: { value: number };
  uGrassDark: { value: THREE.Color };
  uGrassMid: { value: THREE.Color };
  uGrassLight: { value: THREE.Color };
  uRoadMid: { value: THREE.Color };
  uRoadTrack: { value: THREE.Color };
  uWaterDeep: { value: THREE.Color };
  uWaterShallow: { value: THREE.Color };
  uSkyZenith: { value: THREE.Color };
  uSkyHorizon: { value: THREE.Color };
  uAuroraIntensity: { value: number };
  uDaylight: { value: number };
  uLeafLoss: { value: number };
  uRainAmount: { value: number };
}

export function createSharedPaintUniforms(): PaintUniforms {
  return {
    uContact: { value: new THREE.Vector4() },
    uTime: { value: 0 },
    uWindDir: { value: new THREE.Vector2(0.8, 0.45) },
    uWindStrength: { value: 1.0 },
    uSunDir: { value: new THREE.Vector3(0.6, 0.42, 0.65).normalize() },
    uSunColor: { value: new THREE.Color('#ffd89a') },
    uSunIntensity: { value: 1.35 },
    uAmbientColor: { value: new THREE.Color('#7f8da6') },
    uShadowTint: { value: new THREE.Color('#493950') },
    uFogColor: { value: new THREE.Color('#cfb9a8') },
    uFogDensity: { value: 0.0018 },
    uLanternPos: { value: new THREE.Vector3(0, 12, 150) },
    uLanternLevel: { value: 0.15 },
    uSnowFactor: { value: 0.0 },
    uGrassDark: { value: new THREE.Color('#5d5e37') },
    uGrassMid: { value: new THREE.Color('#8a8c44') },
    uGrassLight: { value: new THREE.Color('#c7a44a') },
    uRoadMid: { value: new THREE.Color('#b9976f') },
    uRoadTrack: { value: new THREE.Color('#876447') },
    uWaterDeep: { value: new THREE.Color('#2c4f65') },
    uWaterShallow: { value: new THREE.Color('#638b96') },
    uSkyZenith: { value: new THREE.Color('#4f739a') },
    uSkyHorizon: { value: new THREE.Color('#e9cfad') },
    uAuroraIntensity: { value: 0.0 },
    uDaylight: { value: 0.9 },
    uLeafLoss: { value: 0.16 },
    uRainAmount: { value: 0.0 },
  };
}

/**
 * Shared painterly lighting helper chunk — warm/cool hemisphere fill, softened 3-band
 * oil-paint ramp with plum/blue/teal shadows, bristle relief highlights, traveler lantern pool,
 * and horizon-matched atmospheric fog applied last.
 */
const PAINTERLY_LIGHT_CHUNK = /* glsl */ `
vec3 applyPainterlyLight(
  vec3 albedo,
  vec3 N,
  vec3 worldPos,
  float strokeRelief,
  vec3 sunDir,
  vec3 sunColor,
  float sunIntensity,
  vec3 ambientColor,
  vec3 shadowTint,
  vec3 lanternPos,
  float lanternLevel,
  vec3 fogColor,
  float fogDensity
) {
  float ndl = dot(N, sunDir);
  float hemi = N.y * 0.5 + 0.5;
  // Softened oil-paint terminator ramp
  float midMask = smoothstep(-0.22, 0.28, ndl);
  float hiMask = smoothstep(0.32, 0.80, ndl + (strokeRelief - 0.5) * 0.22);

  // Respect true twilight/night shadow depth instead of forcing a bright daytime floor
  float nightDark = clamp(sunIntensity * 1.15, 0.16, 1.0);
  vec3 skyFill = mix(shadowTint * 0.65, ambientColor * 0.86, hemi);
  vec3 coolShadow = mix(albedo * skyFill * 1.08, albedo * (0.14 + 0.26 * nightDark), 0.36) + shadowTint * 0.03 * (1.0 - hemi);
  vec3 litMid = albedo * mix(ambientColor * 0.88, sunColor * (0.58 + sunIntensity * 0.42), 0.68);
  vec3 litHi = albedo * sunColor * (0.72 + sunIntensity * 0.62) + vec3(0.055, 0.04, 0.015) * (strokeRelief * hiMask * nightDark);

  vec3 col = mix(coolShadow, litMid, midMask);
  col = mix(col, litHi, hiMask * 0.68);

  // Subtle grazing rim light (golden sunset / gentle silver moonlight)
  vec3 viewDir = normalize(cameraPosition - worldPos);
  float rim = pow(clamp(1.0 - max(0.0, dot(viewDir, N)), 0.0, 1.0), 3.0);
  float sunRim = smoothstep(-0.2, 0.65, dot(sunDir, -viewDir) * 0.5 + 0.5);
  col += sunColor * rim * sunRim * (0.06 + 0.14 * nightDark);

  // Cozy localized traveler lantern pool at dusk & night (never blasts flat yellow over dark clothes!)
  if (lanternLevel > 0.01) {
    vec3 lVec = lanternPos - worldPos;
    float d = length(lVec);
    float falloff = clamp(1.0 - d / 8.5, 0.0, 1.0);
    falloff = falloff * falloff;
    float nDotL = max(0.0, dot(N, normalize(lVec + vec3(0.0, 0.001, 0.0))));
    float att = falloff * (0.12 + 0.88 * nDotL);
    vec3 lanternTint = mix(vec3(0.95, 0.5, 0.16), vec3(1.0, 0.78, 0.42), falloff);
    col += lanternTint * att * lanternLevel * (0.02 + albedo * 0.76);
  }

  // Distance fog applied AFTER shading
  float camDist = length(cameraPosition - worldPos);
  // Cool air pools lower in the valley. Keep the immediate foreground crisp.
  float air = smoothstep(18.0, 170.0, camDist) * (1.0 - smoothstep(8.0, 70.0, worldPos.y));
  // Backlit ridges pick up the sun through a thin bank of valley mist.
  float haze = smoothstep(28., 155., camDist) * max(0., dot(-viewDir,sunDir));
  float fogF = 1.0 - exp(-pow(camDist * fogDensity, 1.55) - 0.16 * air - 0.11*haze);
  vec3 valleyMist = fogColor * mix(vec3(1.0),vec3(0.72,0.88,1.04),air);
  valleyMist += sunColor * haze * haze * .15 * sunIntensity;
  col = mix(col, valleyMist, clamp(fogF, 0.0, 0.96));
  return col;
}
`;

export function createPaintedTerrainMaterial(
  brushTex: THREE.Texture,
  u: PaintUniforms,
  layers: THREE.Texture,
  pigment: THREE.Texture,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uLeafLoss: u.uLeafLoss,
      uSquare: { value: new THREE.Vector2() },
      uLayers: { value: layers },
      uPigment: { value: pigment },
      uBrushTex: { value: brushTex },
      uTime: u.uTime,
      uSunDir: u.uSunDir,
      uSunColor: u.uSunColor,
      uSunIntensity: u.uSunIntensity,
      uAmbientColor: u.uAmbientColor,
      uShadowTint: u.uShadowTint,
      uFogColor: u.uFogColor,
      uFogDensity: u.uFogDensity,
      uLanternPos: u.uLanternPos,
      uLanternLevel: u.uLanternLevel,
      uSnowFactor: u.uSnowFactor,
      uGrassDark: u.uGrassDark,
      uGrassMid: u.uGrassMid,
      uGrassLight: u.uGrassLight,
      uRoadMid: u.uRoadMid,
      uRoadTrack: u.uRoadTrack,
    },
    vertexShader: /* glsl */ `
      attribute vec4 aPaintMask;
      attribute vec3 aDistrict;
      attribute vec2 aFlowDir;
      attribute float aShoreMask;

      varying vec3 vWorldPos;
      varying vec3 vNormal;
      varying vec4 vMask;
      varying vec2 vFlowDir;
      varying float vShore;
      varying vec3 vDistrict;

      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormal = normalize(mat3(modelMatrix) * normal);
        vMask = aPaintMask;
        vDistrict = aDistrict;
        vFlowDir = aFlowDir;
        vShore = aShoreMask;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uLeafLoss;
      uniform vec2 uSquare;
      ${pathGLSL}
      uniform sampler2D uLayers;
      uniform float uTime;
      ${meadowLight}
      uniform sampler2D uPigment;
      uniform sampler2D uBrushTex;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uSunIntensity;
      uniform vec3 uAmbientColor;
      uniform vec3 uShadowTint;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform vec3 uLanternPos;
      uniform float uLanternLevel;
      uniform float uSnowFactor;
      uniform vec3 uGrassDark;
      uniform vec3 uGrassMid;
      uniform vec3 uGrassLight;
      uniform vec3 uRoadMid;
      uniform vec3 uRoadTrack;

      varying vec3 vWorldPos;
      varying vec3 vNormal;
      varying vec4 vMask;
      varying vec2 vFlowDir;
      varying float vShore;
      varying vec3 vDistrict;

      ${PAINTERLY_LIGHT_CHUNK}

      void main() {
        vec3 N = normalize(vNormal);
        float slope = 1.0 - max(0.0, N.y);

        // Clean world-space multi-scale brush grain (zero rotating-vector concentric diamond rings!)
        mat2 rotUV = mat2(0.8, -0.6, 0.6, 0.8);
        vec3 bNear = texture2D(uBrushTex, vWorldPos.xz * 0.14).rgb;
        vec3 bMid = texture2D(uBrushTex, (rotUV * vWorldPos.xz) * 0.065 + vec2(0.41, 0.23)).rgb;
        vec3 bFar = texture2D(uBrushTex, vWorldPos.xz * 0.022 + vec2(0.17, 0.61)).rgb;
        float camDist = length(cameraPosition - vWorldPos);
        float detailFade = smoothstep(24.0, 120.0, camDist);
        vec3 brush = mix(bNear * 0.62 + bMid * 0.38, bFar * 0.6 + bMid * 0.4, detailFade * 0.72);

        // Rich meadow color patchiness so terrain reads like a lush oil painting everywhere
        float patchVar = sin(vWorldPos.x * 0.024) * cos(vWorldPos.z * 0.021) * 0.5 + 0.5;
        float patchFine = sin(vWorldPos.x * 0.085 + vWorldPos.z * 0.055 + bMid.g * 2.2) * 0.5 + 0.5;
        vec3 grassCol = mix(uGrassDark, uGrassMid, smoothstep(0.14, 0.72, patchVar + (brush.g - 0.5) * 0.38));
        grassCol = mix(grassCol, uGrassLight, smoothstep(0.54, 0.9, bFar.r * 0.5 + patchVar * 0.3 + patchFine * 0.22));

        // Leaf litter / orchard floor / forest moss tint
        vec3 litterCol = mix(vec3(0.40, 0.22, 0.12), vec3(0.64, 0.38, 0.16), brush.g);
        grassCol = mix(grassCol, litterCol, vMask.z * (1.0 - uSnowFactor * 0.75));

        // Cliff / steep rock faces with cool stratified alpine granite strokes
        float rockMask = smoothstep(0.18, 0.39, slope + vMask.w * 0.16);
        float strata = sin(vWorldPos.y * 0.85 + bMid.r * 2.4) * 0.5 + 0.5;
        vec3 rockDark = vec3(0.24, 0.29, 0.36);
        vec3 rockLight = vec3(0.50, 0.56, 0.63);
        vec3 rockCol = mix(rockDark, rockLight, smoothstep(0.2, 0.82, brush.b * 0.58 + strata * 0.32 + 0.08));
        vec3 ground = mix(grassCol, rockCol, rockMask);

        // Soft feathered road verge (subtle base tint; primary crisp ribbon sits flush above on road mesh!)
        float roadNoise = (bNear.r - 0.5) * 0.46 + (bMid.g - 0.5) * 0.30;
        vec2 mapUV = vWorldPos.xz / 768.0 + 0.5;
        vec3 layers = texture2D(uLayers, mapUV).rgb;
        float roadF = smoothstep(0.045,0.92,layers.r + roadNoise);
        // Keep the worn center continuous through the loose, painted edges.
        roadF = max(roadF,0.92*smoothstep(0.5,0.92,layers.r));
        vec2 p = vWorldPos.xz;
        vec3 fleck = texture2D(uPigment, mat2(0.86,0.51,-0.51,0.86)*p*0.105).rgb;
        vec3 wide = texture2D(uPigment, p*vec2(0.028,0.05)).rgb;
        vec3 stroke = mix(fleck,wide,0.36 + 0.46*detailFade);
        vec2 shadowUV = mapUV + uSunDir.xz * (0.005 / max(0.50, uSunDir.y));
        vec2 blur = vec2(.00088,.00046);
        vec2 perp = vec2(-blur.y,blur.x);
        float projectedShade = texture2D(uLayers,shadowUV).g*.36
            + .16*(texture2D(uLayers,shadowUV+blur).g+texture2D(uLayers,shadowUV-blur).g+
                   texture2D(uLayers,shadowUV+perp).g+texture2D(uLayers,shadowUV-perp).g);
        float shade = clamp(0.45*layers.g+projectedShade*(0.78+0.35*stroke.r),0.0,1.0);
        float tracks = layers.b;
        vec3 roadCol = mix(uRoadMid, uRoadTrack, tracks * (0.6 + (brush.r - 0.5) * 0.32));
        // Clay scuffs, tiny gravel flecks and broken wheel ruts.
        float grit = smoothstep(0.63, 0.8, fleck.g) * (1.0 - detailFade);
        roadCol *= 0.68 + brush.g * 0.39 + grit * 0.28;
        roadCol = mix(roadCol, uRoadTrack * 0.75, tracks * smoothstep(0.32, 0.68, wide.b) * 0.51);
        // Darken soft mossy grass shoulder right next to the path edge
        float verge = smoothstep(0.05, 0.35, roadF) * (1.0 - smoothstep(0.45, 0.85, roadF));
        ground = mix(ground, grassCol * 0.82, verge * 0.35);
        ground = mix(ground, roadCol, roadF * 0.92);

        // The pigment tile supplies broken strokes for drifts of fallen leaves.
        // Restrict the effect to deciduous litter, fading it over wheel tracks.
        float fall = smoothstep(0.07, 0.14, uLeafLoss) * (1.0 - uSnowFactor);
        float drift = fall * smoothstep(0.12, 0.52, vMask.z) * (1.0 - roadF * 0.72);
        float leaves = smoothstep(0.54, 0.76, fleck.r + (wide.b - 0.5) * 0.48);
        vec3 litter = mix(vec3(0.44, 0.066, 0.017), vec3(0.96, 0.59, 0.055), fleck.b);
        ground = mix(ground, litter, leaves * drift * (1.0 - detailFade));
        ground *= 1.0 - drift * (0.39 - wide.r * 0.26);

        // Tight moist riverbank gravel & dark mossy pebbles strictly along actual shoreline
        float bankMask = smoothstep(0.08, 0.85, vShore + (brush.r - 0.5) * 0.18) * (1.0 - roadF * 0.65);
        vec3 sandCol = mix(vec3(0.26, 0.24, 0.21), vec3(0.46, 0.41, 0.34), brush.r);
        float wet = smoothstep(0.62,0.98,vShore + (fleck.g-0.5)*0.21);
        vec3 pebbles = mix(sandCol,vec3(0.55,0.49,0.38),smoothstep(0.58,0.75,fleck.r));
        vec3 bank = mix(vec3(0.11,0.24,0.11),pebbles,smoothstep(0.12,0.63,bankMask));
        ground = mix(ground,bank*mix(vec3(1.),vec3(0.43,0.60,0.68),wet),bankMask*0.91);

        // Offset rows of warm stone around the village fountain.
        vec2 square = p - uSquare;
        if (length(square) < 13.0) {
          vec2 paving = square * vec2(1.14,1.82) + 0.06 * stroke.rb;
          paving.x += 0.5 * mod(floor(paving.y),2.0);
          vec2 joint = abs(fract(paving)-0.5);
          float mortar = smoothstep(0.405,0.49,max(joint.x,joint.y));
          vec3 stone = vec3(0.52,0.39,0.29) * (0.93 - 0.25*mortar + 0.24*wide.r);
          // The fountain sits one metre off the landmark center.
          vec2 court = square + vec2(1.,-1.);
          float radius = length(court);
          float petal = .5+.5*cos(8.*atan(court.y,court.x+.0001));
          float band = abs(radius-4.45);
          float outline = 1.-smoothstep(.06,.14,abs(band-.37));
          float mosaic = 1.-smoothstep(.28,.45,band);
          float ray = smoothstep(.72,.96,petal)*(1.-smoothstep(3.14,4.1,radius));
          vec3 enamel = mix(vec3(.064,.27,.29),vec3(.86,.64,.33),max(petal*.6,outline));
          stone = mix(stone,enamel*(.81+.39*wide.r-.18*mortar),max(ray,mosaic)*.88);
          ground = mix(ground,stone,1.0-smoothstep(10.7,12.8,length(square)+stroke.b));
        }

        float radiusWorld=length(p);
        vec3 luminous=vec3(0.);
        if(radiusWorld>330.){
          float margin=smoothstep(330.,407.,radiusWorld);
          float stripe=sin(vWorldPos.y*1.58+brush.g*4.5);
          vec3 land=mix(vDistrict,rockCol,smoothstep(.05,.47,slope)*.76);
          land*=.72+.43*bMid.g+.17*wide.b+.11*stripe;
          float track=realmPath(p);
          float lane=1.-smoothstep(2.45,3.45,track+fleck.r*.55);
          float rut=1.-smoothstep(.12,.36,abs(track-1.04));
          vec3 trail=mix(uRoadMid, uRoadTrack, rut*.7)*(.83+.29*brush.g);
          float sector=atan(p.x,-p.y)*.95492966;
          float zone=mod(floor(sector+.5)+6.,6.);
          float edge=1.-smoothstep(.39,.50,abs(fract(sector+.5)-.5));
          vec3 original=land,oldTrail=trail;
          if(zone<.5){
            // Wind-scoured blue ice and silver seams.
            float seam=1.-smoothstep(.008,.074,abs(sin(p.x*.61+p.y*.29+bFar.r*3.+bMid.r)));
            trail=mix(vec3(.056,.39,.58),vec3(.57,.88,1.),seam+brush.b*.42);
            land=mix(vec3(.05,.22,.47),land,smoothstep(-.2,.66,N.y-.35*brush.r));
          }else if(zone<1.5){
            float wind=sin(3.3*p.x+1.63*p.y+bFar.b*8.);
            land=mix(vec3(.57,.164,.058),vec3(1.,.575,.21),.35+.49*wide.b+.09*wind-.27*slope);
            trail=mix(vec3(.77,.37,.118),vec3(1.,.75,.39),.78-.61*rut);
          }else if(zone<2.5){
            vec2 tile=vec2(radiusWorld*.91,track*.86);
            float grout=min(abs(fract(tile.x)-.5),abs(fract(tile.y+floor(tile.x+.5)*.5)-.5));
            trail=mix(vec3(.07,.12,.08),vec3(.37,.46,.36),smoothstep(.0,.068,grout+fleck.g*.032));
            land*=vec3(.28,.75,.68);
          }else if(zone<3.5){
            float petals=smoothstep(.56,.72,stroke.r*.54+fleck.g*.63);
            trail=mix(vec3(.49,.20,.17),vec3(1.,.54,.65),petals+.35*wide.g);
            land=mix(land,vec3(.89,.28,.54),petals);
            trail*=.71+.37*smoothstep(.27,.61,bFar.g+.21*sin(radiusWorld*.64+bMid.r));
          }else if(zone<4.5){
            float wave=sin(2.71*p.y+2.5*sin(p.x*.42+uTime*.71)+uTime*1.5+brush.g*5.);
            vec3 pool=mix(vec3(.012,.057,.19),vec3(.02,.63,.61),.17+.24*bFar.b+.08*wave);
            float water=1.-smoothstep(22.,23.5,vWorldPos.y);
            land=mix(land,pool,water);
            float plank=mix(radiusWorld,atan(p.x,-p.y)*536.,step(abs(radiusWorld-536.),track+.01));
            float joint=abs(fract(plank*1.98)-.5);
            trail=mix(vec3(.067,.035,.09),vec3(.46,.21,.147),smoothstep(.01,.087,joint)*(.57+.37*brush.r));
            luminous=pool*water*max(0.,wave-.54)*(1.-lane);
          }else{
            float fault=abs(sin(p.x*.41+sin(p.y*.72)+bFar.b*6.+bMid.r*2.));
            float heat=(1.-smoothstep(.025,.19,fault))*(.8+.22*sin(uTime*2.+p.x));
            land=vec3(.091,.047,.103)*(.35+1.25*brush.b);
            trail=vec3(.221,.13,.196)*(.6+.46*wide.g-.34*rut);
            luminous=vec3(1.45,.144,.009)*heat*(1.-lane);
          }
          luminous*=edge*margin*(1.-smoothstep(55.,165.,camDist));
          ground=mix(ground,mix(mix(original,land,edge),mix(oldTrail,trail,edge),lane),margin);
          roadF=max(roadF,lane);
          shade*=1.-margin;
        }
        // Broken strata on exposed slopes, with narrow branching seams in dry soil.
        if (radiusWorld > 440.) {
          float scar = smoothstep(440.,485.,radiusWorld)*(1.-roadF);
          float layer = sin(vWorldPos.y*2.4 + bFar.g*3. + brush.r);
          float steep = 1. - smoothstep(.57,.91,N.y);
          vec3 shale = mix(ground, vec3(.176,.122,.151),.55) * (.89+.21*layer);
          ground = mix(ground, shale, steep*scar);
          vec2 fault = p*vec2(.56,.79)+vec2(brush.b,bFar.g)*2.;
          float seam = min(abs(sin(fault.x+sin(fault.y))),abs(sin(fault.y+sin(fault.x*1.3))));
          float earth = smoothstep(.49,.68,wide.g)*scar*(1.-smoothstep(31.,88.,camDist));
          ground *= 1.-earth*(1.-smoothstep(.019,.113,seam))*.51;
        }
        // Seasonal snow accumulation on upward faces, thinned along worn roads
        float snowUp = smoothstep(0.46, 0.84, N.y);
        float snowPathThin = 1.0 - roadF * 0.58;
        float snowAmt = uSnowFactor * snowUp * snowPathThin * smoothstep(0.22, 0.76, bFar.r * 0.58 + 0.36);
        vec3 snowCol = mix(vec3(0.76, 0.84, 0.91), vec3(0.94, 0.97, 0.99), brush.b);
        ground = mix(ground, snowCol, clamp(snowAmt, 0.0, 0.94));

        // Pigment and bristle edges stay on the same patch at any viewing angle.
        ground *= 0.91 + (stroke.r-0.5)*0.91 + (stroke.g-0.5)*0.30 + (brush.r-0.5)*0.37;
        ground *= mix(vec3(0.67,0.83,1.09), vec3(1.13,1.06,0.84), smoothstep(0.29,0.68,wide.b));
        ground *= mix(vec3(0.89,0.95,1.14), vec3(1.13,1.04,0.83),stroke.b);
        ground *= mix(vec3(1.0),vec3(0.22,0.35,0.62),shade);
        ground *= fieldLight(p,uTime,uSunIntensity);
        ground = mix(ground,ground * vec3(0.78,0.92,1.18),snowAmt);

        vec3 finalCol = applyPainterlyLight(
          ground,
          N,
          vWorldPos,
          brush.b,
          uSunDir,
          uSunColor,
          uSunIntensity,
          uAmbientColor,
          uShadowTint,
          uLanternPos,
          uLanternLevel,
          uFogColor,
          uFogDensity
        );

        // Sample a moving layer of broken clouds along the view ray.
        vec3 sight = vWorldPos-cameraPosition;
        float rays = 0.;
        for (int i=0; i<4; i++) {
          vec3 pointOnRay = cameraPosition+sight*(.12+.25*float(i));
          vec2 projection = pointOnRay.xz+uSunDir.xz*(90.-pointOnRay.y)/max(.25,uSunDir.y);
          float gap = sin(projection.x*.075+uTime*.18)+sin(projection.y*.049-uTime*.08);
          rays += smoothstep(1.16,1.8,gap)*.25;
        }
        float alignment = max(0.,dot(sight/max(camDist,.01),uSunDir));
        finalCol += uSunColor * rays * (.024+.15*alignment*alignment) * uSunIntensity *
           smoothstep(7.,54.,camDist)*(1.-smoothstep(122.,310.,camDist));
        gl_FragColor = vec4(finalCol + luminous*(1.-snowAmt), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

export interface SolidPaintOptions {
  color: THREE.ColorRepresentation;
  brushTex: THREE.Texture;
  uniforms: PaintUniforms;
  scale?: number;
  useLocalSpace?: boolean;
  snowCap?: boolean;
  emissive?: THREE.ColorRepresentation;
  emissiveNightFactor?: number;
  doubleSide?: boolean;
  vertexColors?: boolean;
  relief?: number;
  map?: THREE.Texture;
}

export function createPaintedSolidMaterial(opts: SolidPaintOptions): THREE.ShaderMaterial {
  const baseColor = new THREE.Color(opts.color);
  const emColor = new THREE.Color(opts.emissive ?? 0x000000);
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: baseColor },
      uBrushTex: { value: opts.brushTex },
      uAlbedoMap: { value: opts.map ?? opts.brushTex },
      uHasAlbedoMap: { value: opts.map ? 1.0 : 0.0 },
      uBrushScale: { value: opts.scale ?? 0.38 },
      uUseLocal: { value: opts.useLocalSpace ? 1.0 : 0.0 },
      uSnowCap: { value: opts.snowCap === false ? 0.0 : 1.0 },
      uRelief: { value: opts.relief ?? 1.0 },
      uEmissive: { value: emColor },
      uEmissiveNight: { value: opts.emissiveNightFactor ?? 0.0 },
      uSunDir: opts.uniforms.uSunDir,
      uSunColor: opts.uniforms.uSunColor,
      uSunIntensity: opts.uniforms.uSunIntensity,
      uAmbientColor: opts.uniforms.uAmbientColor,
      uShadowTint: opts.uniforms.uShadowTint,
      uFogColor: opts.uniforms.uFogColor,
      uFogDensity: opts.uniforms.uFogDensity,
      uLanternPos: opts.uniforms.uLanternPos,
      uLanternLevel: opts.uniforms.uLanternLevel,
      uSnowFactor: opts.uniforms.uSnowFactor,
    },
    side: opts.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
    vertexColors: Boolean(opts.vertexColors),
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vSamplePos;
      varying vec3 vNormal;
      varying vec3 vLocalNormal;
      varying vec2 vUv;
      #ifdef USE_COLOR
        varying vec3 vVColor;
      #endif
      #ifdef USE_INSTANCING_COLOR
        varying vec3 vIColor;
      #endif

      void main() {
        vec4 localPos = vec4(position, 1.0);
        vec3 n = normal;
        #ifdef USE_INSTANCING
          localPos = instanceMatrix * localPos;
          n = mat3(instanceMatrix) * n;
        #endif
        vec4 wp = modelMatrix * localPos;
        vWorldPos = wp.xyz;
        vSamplePos = position;
        vNormal = normalize(mat3(modelMatrix) * n);
        vLocalNormal = normalize(normal);
        vUv = uv;
        #ifdef USE_COLOR
          vVColor = color;
        #endif
        #ifdef USE_INSTANCING_COLOR
          vIColor = instanceColor;
        #endif
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform sampler2D uBrushTex;
      uniform sampler2D uAlbedoMap;
      uniform float uHasAlbedoMap;
      uniform float uBrushScale;
      uniform float uUseLocal;
      uniform float uSnowCap;
      uniform float uRelief;
      uniform vec3 uEmissive;
      uniform float uEmissiveNight;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uSunIntensity;
      uniform vec3 uAmbientColor;
      uniform vec3 uShadowTint;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform vec3 uLanternPos;
      uniform float uLanternLevel;
      uniform float uSnowFactor;

      varying vec3 vWorldPos;
      varying vec3 vSamplePos;
      varying vec3 vNormal;
      varying vec3 vLocalNormal;
      varying vec2 vUv;
      #ifdef USE_COLOR
        varying vec3 vVColor;
      #endif
      #ifdef USE_INSTANCING_COLOR
        varying vec3 vIColor;
      #endif

      ${PAINTERLY_LIGHT_CHUNK}

      void main() {
        vec3 N = normalize(vNormal);
        vec3 sp = mix(vWorldPos, vSamplePos, uUseLocal) * uBrushScale;
        vec3 an = abs(mix(N, normalize(vLocalNormal), uUseLocal));
        vec3 blend = an / max(0.0001, an.x + an.y + an.z);

        vec3 bx = texture2D(uBrushTex, sp.zy).rgb;
        vec3 by = texture2D(uBrushTex, sp.xz).rgb;
        vec3 bz = texture2D(uBrushTex, sp.xy).rgb;
        vec3 brush = bx * blend.x + by * blend.y + bz * blend.z;

        vec3 albedo = uColor;
        if (uHasAlbedoMap > 0.5) {
          albedo *= texture2D(uAlbedoMap, vUv).rgb;
        }
        #ifdef USE_COLOR
          albedo *= vVColor;
        #endif
        #ifdef USE_INSTANCING_COLOR
          albedo *= vIColor;
        #endif

        albedo *= 0.75 + brush.r * 0.47;
        albedo *= mix(vec3(0.89, 0.95, 1.12), vec3(1.15, 1.04, 0.90), brush.b);
        albedo += (brush.g - 0.5) * 0.04;

        if (uSnowCap > 0.5 && uSnowFactor > 0.01) {
          float sAmt = uSnowFactor * smoothstep(0.45, 0.85, N.y) * smoothstep(0.2, 0.72, brush.r);
          vec3 snowCol = mix(vec3(0.76, 0.85, 0.92), vec3(0.95, 0.97, 0.99), brush.b);
          albedo = mix(albedo, snowCol, clamp(sAmt * 0.92, 0.0, 0.94));
        }

        vec3 col = applyPainterlyLight(
          albedo,
          N,
          vWorldPos,
          mix(0.5, brush.b, uRelief),
          uSunDir,
          uSunColor,
          uSunIntensity,
          uAmbientColor,
          uShadowTint,
          uLanternPos,
          uLanternLevel,
          uFogColor,
          uFogDensity
        );

        col += uEmissive * (1.0 - uEmissiveNight + uEmissiveNight * uLanternLevel * 1.65);

        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

export function createFoliageStrokeMaterial(
  atlasTex: THREE.Texture,
  u: PaintUniforms,
  cellCol = 2,
  cellRow = 0,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uAtlas: { value: atlasTex },
      uCell: { value: new THREE.Vector2(cellCol, cellRow) },
      uTime: u.uTime,
      uWindDir: u.uWindDir,
      uWindStrength: u.uWindStrength,
      uSunDir: u.uSunDir,
      uSunColor: u.uSunColor,
      uSunIntensity: u.uSunIntensity,
      uAmbientColor: u.uAmbientColor,
      uShadowTint: u.uShadowTint,
      uFogColor: u.uFogColor,
      uFogDensity: u.uFogDensity,
      uLanternPos: u.uLanternPos,
      uLanternLevel: u.uLanternLevel,
      uSnowFactor: u.uSnowFactor,
      uLeafLoss: u.uLeafLoss,
    },
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute float aSeasonOffset;
      attribute float aKind;
      attribute vec3 aCrownNormal;

      uniform float uTime;
      uniform vec2 uWindDir;
      uniform float uWindStrength;
      uniform float uLeafLoss;

      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vNormal;
      varying vec3 vColor;
      varying float vKind;
      varying float vAlive;

      void main() {
        float dropThreshold = aKind < 0.5 ? uLeafLoss * 0.91 : (aKind > 1.5 ? uLeafLoss * 0.96 : 0.0);
        vAlive = step(dropThreshold, aSeasonOffset);
        if (vAlive < 0.5) {
          vUv = uv;
          vKind = aKind;
          vColor = vec3(0.0);
          vWorldPos = vec3(0.0);
          vNormal = vec3(0.0, 1.0, 0.0);
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }

        vUv = uv;
        vKind = aKind;
        #ifdef USE_INSTANCING_COLOR
          vColor = instanceColor;
        #else
          vColor = vec3(0.85, 0.56, 0.22);
        #endif

        vec4 basePos = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        vec3 pos = position;

        float phase = basePos.x * 0.14 + basePos.z * 0.11 + aSeasonOffset * 6.283;
        float gust = sin(uTime * 1.35 + phase) * 0.1 + sin(uTime * 2.7 + phase * 1.6) * 0.035;
        pos.x += uWindDir.x * gust * uWindStrength * (0.4 + uv.y * 0.6);
        pos.z += uWindDir.y * gust * uWindStrength * (0.4 + uv.y * 0.6);

        vec4 instPos = instanceMatrix * vec4(pos, 1.0);
        vec4 wp = modelMatrix * instPos;
        vWorldPos = wp.xyz;
        // Light the volume of the crown, independently of card orientation.
        vec3 relief = normalize(mat3(instanceMatrix) * normal);
        vNormal = normalize(normalize(aCrownNormal) + relief * 0.18 + vec3(0.0, uv.y - 0.4, 0.0));
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uAtlas;
      uniform vec2 uCell;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uSunIntensity;
      uniform vec3 uAmbientColor;
      uniform vec3 uShadowTint;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform vec3 uLanternPos;
      uniform float uLanternLevel;
      uniform float uSnowFactor;

      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vNormal;
      varying vec3 vColor;
      varying float vKind;
      varying float vAlive;

      ${PAINTERLY_LIGHT_CHUNK}

      void main() {
        if (vAlive < 0.5) discard;
        vec2 cellUV = (uCell + mix(vec2(0.012), vec2(0.988), vUv)) / vec2(3.0, 2.0);
        vec3 brush = texture2D(uAtlas, cellUV).rgb;
        if (brush.r < 0.39) discard;

        float flecks = smoothstep(0.59, 0.83, brush.g);
        vec3 albedo = vColor * mix(0.76, 1.09, vUv.y) * (0.61 + brush.g * 0.74);
        albedo *= mix(vec3(0.78, 0.91, 1.13), vec3(1.21, 1.09, 0.96), flecks);
        albedo += vColor * smoothstep(0.60, 0.87, brush.b) * 0.29;
        if (vKind > 0.5 && vKind < 1.5 && uSnowFactor > 0.05) {
          float sMix = uSnowFactor * smoothstep(0.32, 0.85, vUv.y + brush.b * 0.25);
          albedo = mix(albedo, vec3(0.84, 0.91, 0.96), clamp(sMix * 0.88, 0.0, 0.9));
        }

        vec3 N = normalize(vNormal);
        vec3 finalCol = applyPainterlyLight(
          albedo,
          N,
          vWorldPos,
          brush.b,
          uSunDir,
          uSunColor,
          uSunIntensity,
          uAmbientColor,
          uShadowTint,
          uLanternPos,
          uLanternLevel,
          uFogColor,
          uFogDensity
        );

        // Warm backlight leaf translucency when looking toward the sun
        vec3 V = normalize(cameraPosition - vWorldPos);
        float trans = pow(clamp(dot(-V, uSunDir), 0.0, 1.0), 3.0) * vUv.y;
        finalCol += albedo * uSunColor * trans * 0.28 * uSunIntensity;

        gl_FragColor = vec4(finalCol, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

export function createGrassStrokeMaterial(
  atlasTex: THREE.Texture,
  u: PaintUniforms,
  layers: THREE.Texture,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uContact: u.uContact,
      uLayers: { value: layers },
      uAtlas: { value: atlasTex },
      uTime: u.uTime,
      uWindDir: u.uWindDir,
      uWindStrength: u.uWindStrength,
      uSunDir: u.uSunDir,
      uSunColor: u.uSunColor,
      uSunIntensity: u.uSunIntensity,
      uAmbientColor: u.uAmbientColor,
      uShadowTint: u.uShadowTint,
      uFogColor: u.uFogColor,
      uFogDensity: u.uFogDensity,
      uLanternPos: u.uLanternPos,
      uLanternLevel: u.uLanternLevel,
      uSnowFactor: u.uSnowFactor,
    },
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      ${bendGrass}
      uniform float uSnowFactor;
      uniform float uTime;
      uniform vec2 uWindDir;
      uniform float uWindStrength;

      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vColor;
      varying float vFade;
      varying float vGust;

      void main() {
        vec4 origin = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float camDist = length(cameraPosition - origin.xyz);
        // Extended distance range so dense meadows sweep smoothly across the valley hills
        vFade = 1.0 - smoothstep(74.0, 152.0, camDist);
        if (vFade < 0.05) {
          vUv = uv;
          vColor = vec3(0.0);
          vWorldPos = vec3(0.0);
          vGust = 0.0;
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }

        vUv = uv;
        #ifdef USE_INSTANCING_COLOR
          vColor = instanceColor;
        #else
          vColor = vec3(0.55, 0.62, 0.28);
        #endif

        // Rolling wind wave sweeping across the meadow
        float wave = sin(origin.x * 0.085 + origin.z * 0.065 - uTime * 1.9) * 0.5 + 0.5;
        vGust = wave;
        vec3 pos = position;
        float phase = origin.x * 0.14 + origin.z * 0.13;
        float sway = sin(uTime * 1.7 + phase) * 0.14 + (wave - 0.3) * 0.22;
        float h = uv.y * uv.y;
        pos.x += uWindDir.x * sway * uWindStrength * h;
        pos.z += uWindDir.y * sway * uWindStrength * h;
        pos.y *= mix(0.85, 1.0, vFade) * (1.0-0.63*uSnowFactor);

        vec4 wp = modelMatrix * instanceMatrix * vec4(pos * vFade * mix(0.64, 1.0, smoothstep(2.0, 9.0, camDist)), 1.0);
        wp.xyz += partStems(origin.xz, max(0.,wp.y-origin.y)*uv.y);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uLayers;
      uniform float uTime;
      ${meadowLight}
      uniform sampler2D uAtlas;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uSunIntensity;
      uniform vec3 uAmbientColor;
      uniform vec3 uShadowTint;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform vec3 uLanternPos;
      uniform float uLanternLevel;
      uniform float uSnowFactor;

      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vColor;
      varying float vFade;
      varying float vGust;

      ${PAINTERLY_LIGHT_CHUNK}

      void main() {
        if (vFade < 0.05) discard;
        // CRITICAL: drawGrassCluster is canvas bottom-left -> WebGL UV cell (0, 0) with flipY=true!
        vec2 cellUV = (vec2(0.0, 0.0) + mix(vec2(0.03), vec2(0.97), vUv)) / vec2(3.0, 2.0);
        vec3 brush = texture2D(uAtlas, cellUV).rgb;
        if (brush.r < 0.3) discard;

        // Grounded dark roots transitioning into sunlit wind-swept tips
        vec3 albedo = mix(vColor * 0.48, vColor * (1.2 + vGust * 0.26), smoothstep(0.0, 0.92, vUv.y));
        vec2 shadeUV = vWorldPos.xz/768.0 + 0.5;
        float foliageShade = texture2D(uLayers,shadeUV + uSunDir.xz * (0.005 / max(0.50, uSunDir.y))).g;
        albedo *= mix(vec3(1.0),vec3(0.23,0.38,0.65),foliageShade);
        albedo *= (0.64+0.66*brush.g)*fieldLight(vWorldPos.xz,uTime,uSunIntensity);
        if (uSnowFactor > 0.1) {
          albedo = mix(albedo, vec3(0.86, 0.91, 0.96), uSnowFactor * smoothstep(0.42, 0.92, vUv.y) * 0.85);
        }
        vec3 N = normalize(vec3(0.0, 0.94, 0.28));
        vec3 finalCol = applyPainterlyLight(
          albedo,
          N,
          vWorldPos,
          brush.b,
          uSunDir,
          uSunColor,
          uSunIntensity,
          uAmbientColor,
          uShadowTint,
          uLanternPos,
          uLanternLevel,
          uFogColor,
          uFogDensity
        );

        gl_FragColor = vec4(finalCol, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

export function createWildflowerMaterial(
  softSpriteTex: THREE.Texture,
  u: PaintUniforms,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uSprite: { value: softSpriteTex },
      uTime: u.uTime,
      uWindDir: u.uWindDir,
      uWindStrength: u.uWindStrength,
      uSunDir: u.uSunDir,
      uSunColor: u.uSunColor,
      uSunIntensity: u.uSunIntensity,
      uAmbientColor: u.uAmbientColor,
      uShadowTint: u.uShadowTint,
      uFogColor: u.uFogColor,
      uFogDensity: u.uFogDensity,
      uLanternPos: u.uLanternPos,
      uLanternLevel: u.uLanternLevel,
      uSnowFactor: u.uSnowFactor,
    },
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform vec2 uWindDir;
      uniform float uWindStrength;
      uniform float uSnowFactor;

      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vColor;
      varying float vFade;

      void main() {
        vec4 origin = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float camDist = length(cameraPosition - origin.xyz);
        vFade = (1.0 - smoothstep(42.0, 96.0, camDist)) * (1.0 - smoothstep(0.25, 0.65, uSnowFactor));
        if (vFade < 0.05) {
          vUv = uv;
          vColor = vec3(0.0);
          vWorldPos = vec3(0.0);
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }
        vUv = uv;
        #ifdef USE_INSTANCING_COLOR
          vColor = instanceColor;
        #else
          vColor = vec3(0.95, 0.85, 0.45);
        #endif
        vec3 pos = position;
        float sway = sin(uTime * 1.9 + origin.x * 0.25 + origin.z * 0.19) * 0.1;
        pos.x += uWindDir.x * sway * uWindStrength * uv.y;
        pos.z += uWindDir.y * sway * uWindStrength * uv.y;
        vec4 wp = modelMatrix * instanceMatrix * vec4(pos * vFade * mix(0.64, 1.0, smoothstep(2.0, 9.0, camDist)), 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uSprite;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uSunIntensity;
      uniform vec3 uAmbientColor;
      uniform vec3 uShadowTint;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform vec3 uLanternPos;
      uniform float uLanternLevel;

      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vColor;
      varying float vFade;

      ${PAINTERLY_LIGHT_CHUNK}

      void main() {
        if (vFade < 0.05) discard;
        // Soft round blossom crown with warm golden eye in center
        float a = texture2D(uSprite, vUv).a;
        if (a < 0.35) discard;
        float centerD = length(vUv - vec2(0.5));
        vec3 albedo = mix(vec3(0.98, 0.86, 0.36), vColor, smoothstep(0.12, 0.24, centerD));
        vec3 finalCol = applyPainterlyLight(
          albedo,
          vec3(0.0, 1.0, 0.0),
          vWorldPos,
          0.6,
          uSunDir,
          uSunColor,
          uSunIntensity,
          uAmbientColor,
          uShadowTint,
          uLanternPos,
          uLanternLevel,
          uFogColor,
          uFogDensity
        );
        gl_FragColor = vec4(finalCol, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

export function createPaintedWaterMaterial(
  brushTex: THREE.Texture,
  u: PaintUniforms,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uBrushTex: { value: brushTex },
      uTime: u.uTime,
      uWaterDeep: u.uWaterDeep,
      uWaterShallow: u.uWaterShallow,
      uSkyZenith: u.uSkyZenith,
      uSkyHorizon: u.uSkyHorizon,
      uSunDir: u.uSunDir,
      uSunColor: u.uSunColor,
      uSunIntensity: u.uSunIntensity,
      uFogColor: u.uFogColor,
      uFogDensity: u.uFogDensity,
      uDaylight: u.uDaylight,
      uPond: { value: 0 },
      uPondScale: {value: new THREE.Vector2(1,1)},
      uWest: {value: new THREE.Vector2()},
      uPigment: {value: null},
      uCanopy: {value: null},
      uSnowFactor: u.uSnowFactor,
      uBridgeX: { value: 0.0 },
      uBridgeZ: { value: 45.0 },
      uFallX: { value: 180.0 },
      uFallZ: { value: -60.0 },
    },
    transparent: true,
    depthWrite: true,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float w1 = sin(wp.x * 0.45 + uTime * 1.55) * 0.038;
        float w2 = cos(wp.z * 0.58 - uTime * 1.25) * 0.03;
        float w3 = sin((wp.x + wp.z) * 0.9 - uTime * 2.1) * 0.015;
        wp.y += w1 + w2 + w3;
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uBrushTex;
      uniform float uTime;
      uniform vec3 uWaterDeep;
      uniform vec3 uWaterShallow;
      uniform vec3 uSkyZenith;
      uniform vec3 uSkyHorizon;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uSunIntensity;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform float uDaylight;
      uniform float uBridgeX;
      uniform float uPond;
      uniform vec2 uPondScale;
      uniform vec2 uWest;
      uniform float uSnowFactor;
      uniform sampler2D uPigment;
      uniform sampler2D uCanopy;
      uniform float uBridgeZ;
      uniform float uFallX;
      uniform float uFallZ;

      varying vec3 vWorldPos;
      varying vec2 vUv;

      void main() {
        // Multi-scale flowing water brush currents
        vec2 uv1 = vUv * vec2(18.0, 2.8) - vec2(uTime * 0.28, 0.0);
        vec2 uv2 = vUv * vec2(11.0, 4.4) - vec2(uTime * 0.17, 0.14);
        vec2 uv3 = vWorldPos.xz * 0.09 + vec2(-uTime * 0.04, uTime * 0.03);
        vec3 b1 = texture2D(uBrushTex, uv1).rgb;
        vec3 b2 = texture2D(uBrushTex, uv2).rgb;
        vec3 b3 = texture2D(uBrushTex, uv3).rgb;
        float stroke = b1.r * 0.45 + b2.g * 0.35 + b3.b * 0.2;

        float edgeDist = mix(abs(vUv.y-0.5)*2.0,length((vUv-0.5)*2.0*uPondScale),uPond);
        vec3 deepCol = uWaterDeep * (0.45 + uDaylight * 0.58);
        vec3 shallowCol = uWaterShallow * (0.48 + uDaylight * 0.58);
        vec3 col = mix(deepCol, shallowCol, smoothstep(0.24, 0.94, edgeDist));

        // Perturbed painterly surface normal for shimmering sky/moon/sun reflections
        vec3 N = normalize(vec3((b1.r - b2.r) * 0.42, 1.0, (b2.g - b3.g) * 0.42));
        vec3 V = normalize(cameraPosition - vWorldPos);
        float fres = pow(clamp(1.0 - max(0.0, dot(V, N)), 0.0, 1.0), 2.1);
        vec3 reflectSky = mix(uSkyHorizon, uSkyZenith, 0.22 + 0.42 * (1.0 - fres));
        col = mix(col, reflectSky, clamp(fres * 0.72 + stroke * 0.16, 0.0, 0.82));

        // Compress sky streaks across the ripples. Sample the bank canopy in
        // the reflected direction without rendering the scene a second time.
        vec2 reflected = vWorldPos.xz - V.xz*mix(4.0,16.0,fres) + (b1.rg-0.5)*4.0;
        float bank = texture2D(uCanopy,reflected/768.0+0.5).g;
        vec3 wetPaint = texture2D(uPigment,vWorldPos.xz*vec2(0.047,0.24)
          - vec2(uTime*0.013,0.0) + 0.03*b2.rb).rgb;
        col = mix(col,deepCol*0.54,bank*0.75);
        col *= 0.79 + 0.42*wetPaint.r;
        col += reflectSky * smoothstep(0.77,0.97,wetPaint.r)*0.55;
        vec2 crossing = abs(vWorldPos.xz-vec2(uBridgeX,uBridgeZ));
        vec2 western = abs(vWorldPos.xz-uWest);
        float shadow = max((1.0-smoothstep(1.5,4.2,crossing.x))*(1.0-smoothstep(7.5,10.0,crossing.y)),
                          (1.0-smoothstep(1.1,3.1,western.y))*(1.0-smoothstep(5.0,7.5,western.x)));
        col *= 1.0 - 0.47*shadow;

        // Crisp sun/moon-path sparkles broken into painted glints
        vec3 halfVec = normalize(uSunDir) + V;
        float halfLen = length(halfVec);
        vec3 H = halfLen > 0.001 ? halfVec / halfLen : N;
        float glint = pow(max(0.0, dot(N, H)), 64.0) * smoothstep(0.38, 0.84, stroke);
        float broadSheen = pow(max(0.0, dot(N, H)), 14.0) * 0.18;
        col += uSunColor * (glint * 1.65 + broadSheen) * (0.42 + uSunIntensity * 0.85);

        // Luminous shallow bank caustics & crisp shoreline foam
        float caustics = smoothstep(0.54, 0.86, sin(vWorldPos.x * 1.6 + b1.r * 4.0 + uTime * 1.3) * cos(vWorldPos.z * 1.6 + b2.g * 4.0 - uTime * 1.0) * 0.5 + 0.5);
        col += shallowCol * caustics * smoothstep(0.48, 0.92, edgeDist) * 0.34;

        float bankFoam = smoothstep(0.72, 0.98, edgeDist) * smoothstep(0.28, 0.68, b1.r + 0.18);
        // Thin downstream eddies at the actual stone piers, broken into dabs.
        vec2 fromPier = vec2(vWorldPos.x-uBridgeX,abs(vWorldPos.z-uBridgeZ)-7.7);
        float wake = abs(fromPier.y + 0.2*sin(2.3*fromPier.x+uTime*1.7));
        float pierFoam = (1.0-smoothstep(0.18,1.24,wake))
          * (1.0-smoothstep(2.0,10.0,abs(fromPier.x+2.0))) * smoothstep(0.38,0.82,wetPaint.r);
        float fallDist = length(vWorldPos.xz - vec2(uFallX, uFallZ));
        float plungeFoam = (1.0 - smoothstep(3.0, 15.0, fallDist)) * smoothstep(0.22, 0.78, b2.r + sin(fallDist * 2.5 - uTime * 4.5) * 0.32);
        vec3 foamColor = mix(vec3(0.58, 0.72, 0.86), vec3(0.96, 0.98, 1.0), 0.28 + uDaylight * 0.72);
        col = mix(col, foamColor, clamp(bankFoam * 0.76 + pierFoam * 0.6 + plungeFoam * 0.92, 0.0, 0.94));

        float camDist = length(cameraPosition - vWorldPos);
        float fogF = 1.0 - exp(-pow(camDist * uFogDensity, 1.6));
        col = mix(col, uFogColor, clamp(fogF, 0.0, 0.95));

        // Broken threads of light follow the flow, brightest near the banks.
        float filament = sin(vWorldPos.z*2.72 + vWorldPos.x*.37 + wetPaint.b*5. + uTime*.73);
        float lace = smoothstep(.54,.96,filament) * smoothstep(.35,.74,wetPaint.g);
        float edgeGlow = smoothstep(.34,.93,edgeDist);
        vec3 magic = mix(vec3(.028,.88,.85),vec3(.42,.36,1.),uSnowFactor);
        col += magic * (1.-uDaylight*.94) * (.052+edgeGlow*.21+lace*.69) * (1.-fogF);
        float frost = uPond*uSnowFactor*smoothstep(0.56,0.93,edgeDist+0.2*(wetPaint.b-0.5));
        col = mix(col,reflectSky*0.8+vec3(0.08,0.11,0.13),frost);
        float alpha = mix(0.92, 0.68, smoothstep(0.84, 1.0, edgeDist));
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

export function createWaterfallMaterial(
  brushTex: THREE.Texture,
  u: PaintUniforms,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uBrushTex: { value: brushTex },
      uTime: u.uTime,
      uWaterDeep: u.uWaterDeep,
      uWaterShallow: u.uWaterShallow,
      uSunColor: u.uSunColor,
      uFogColor: u.uFogColor,
      uFogDensity: u.uFogDensity,
      uDaylight: u.uDaylight,
    },
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec3 pos = position;
        pos.z += sin(uv.y * 8.0 + uTime * 5.2 + pos.x * 0.6) * 0.22 * (1.0 - uv.y * 0.6);
        vec4 wp = modelMatrix * vec4(pos, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uBrushTex;
      uniform float uTime;
      uniform vec3 uWaterDeep;
      uniform vec3 uWaterShallow;
      uniform vec3 uSunColor;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform float uDaylight;

      varying vec2 vUv;
      varying vec3 vWorldPos;

      void main() {
        vec2 f1 = vec2(vUv.x * 2.2, vUv.y * 1.1 + uTime * 0.95);
        vec2 f2 = vec2(vUv.x * 3.8 + 0.3, vUv.y * 1.8 + uTime * 1.45);
        float s1 = texture2D(uBrushTex, f1).r;
        float s2 = texture2D(uBrushTex, f2).g;
        float rush = s1 * 0.6 + s2 * 0.4;

        float edgeFade = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.84, vUv.x);
        float crestFoam = smoothstep(0.72, 0.98, vUv.y);
        float baseMist = smoothstep(0.36, 0.0, vUv.y);

        vec3 col = mix(uWaterDeep, uWaterShallow, 0.32 + rush * 0.62);
        vec3 foam = mix(vec3(0.68, 0.82, 0.96), mix(vec3(0.94, 0.98, 1.0), uSunColor * 1.05, 0.2), uDaylight);
        col = mix(col, foam, clamp(smoothstep(0.36, 0.78, rush) * 0.82 + crestFoam * 0.88 + baseMist * 0.9, 0.0, 0.98));
        col *= 0.44 + uDaylight * 0.64;

        float camDist = length(cameraPosition - vWorldPos);
        float fogF = 1.0 - exp(-pow(camDist * uFogDensity, 1.55));
        col = mix(col, uFogColor, clamp(fogF, 0.0, 0.95));

        float alpha = edgeFade * clamp(0.72 + rush * 0.26 + crestFoam * 0.28, 0.0, 0.96);
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

export function createSkyAuroraMaterial(
  brushTex: THREE.Texture,
  u: PaintUniforms,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uBrushTex: { value: brushTex },
      uTime: u.uTime,
      uSkyZenith: u.uSkyZenith,
      uSkyHorizon: u.uSkyHorizon,
      uSunDir: u.uSunDir,
      uSunColor: u.uSunColor,
      uDaylight: u.uDaylight,
      uAuroraIntensity: u.uAuroraIntensity,
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uBrushTex;
      uniform float uTime;
      uniform vec3 uSkyZenith;
      uniform vec3 uSkyHorizon;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uDaylight;
      uniform float uAuroraIntensity;

      varying vec3 vDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(234.34, 435.345));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      float cloudField(vec2 p) {
        vec2 cell = floor(p);
        vec2 u = fract(p);
        u = u * u * (3.0 - 2.0 * u);
        return mix(mix(hash21(cell), hash21(cell + vec2(1,0)), u.x),
                   mix(hash21(cell + vec2(0,1)), hash21(cell + vec2(1,1)), u.x), u.y);
      }

      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, 0.0, 1.0);

        // Seamless 360° sky gradient from horizon up to zenith (soft below-horizon mist fade)
        vec3 sky = mix(uSkyHorizon, uSkyZenith, pow(max(h, 0.0001), 0.56));
        float below = 1.0-smoothstep(-0.28,0.0,d.y);
        sky = mix(sky, mix(uSkyHorizon, uSkyZenith * 0.45, 0.35), below);

        // Seamless dome-planar painted cloud layers (zero atan seam, zero zenith pole pinch!)
        vec2 cUV1 = d.xz / (h + 0.54) * 0.48 + vec2(uTime * 0.0055, uTime * 0.0018);
        vec2 cUV2 = d.xz / (h + 0.38) * 0.92 - vec2(uTime * 0.0032, -uTime * 0.0041);
        vec3 cloud1 = texture2D(uBrushTex, cUV1).rgb;
        vec3 cloud2 = texture2D(uBrushTex, cUV2).rgb;
        // Three scales of billows, with broken pigment at the upper edges.
        vec2 q = d.xz / (h + 0.26) * 1.94 + vec2(0.013, 0.004) * uTime;
        float mass = cloudField(q) * 0.62 + cloudField(q * 2.29 + 1.81) * 0.26
                   + cloudField(q * 5.63) * 0.12;
        float paint = 0.12 * (cloud1.g - 0.5) + 0.09 * (cloud2.b - 0.5);
        float bank = smoothstep(0.432, 0.56, mass + paint) * smoothstep(0.0, 0.125, h);
        float crest = smoothstep(0.49, 0.77, mass + 0.19 * h + paint
                       + (cloud2.r - 0.5) * 0.25);
        sky = mix(sky, uSkyZenith, 0.68 * uDaylight * smoothstep(0.0, 0.28, h));
        vec3 cloudShadow = mix(uSkyHorizon * vec3(0.61,0.74,0.95), uSkyZenith, 0.16);
        vec3 bright = mix(uSkyHorizon, uSunColor, 0.62) * (1.08 + 0.22 * cloud2.r);
        vec3 cloudColor = mix(cloudShadow, bright, crest);
        sky = mix(sky, cloudColor, bank * (0.08 + uDaylight * 0.85));

        // Sun glow halo & crisp painted disk
        vec3 sunN = normalize(uSunDir);
        float sunDot = max(0.0, dot(d, sunN));
        float sunHalo = pow(sunDot, 10.0) * 0.38 + pow(sunDot, 180.0) * 1.4;
        sky += uSunColor * sunHalo * (0.22 + uDaylight * 0.95);

        // Night sky: soft painted moon, subtle Milky Way arch & crisp twinkling stars over full upper dome
        float nightMask = 1.0 - smoothstep(0.02, 0.36, uDaylight);
        if (nightMask > 0.01 && h > 0.02) {
          // Seven lights trace the outline of a little boat above the valley.
          float spin = uTime*.011;
          vec2 chart = mat2(cos(spin),sin(spin),-sin(spin),cos(spin))*d.xz/(h+.21);
          chart.y += 1.02;
          vec2 prev = vec2(-.49,.03);
          float glow = 0.;
          for (int i=0; i<7; i++) {
            vec2 point = i==0?vec2(-.27,-.14):i==1?vec2(.25,-.14):i==2?vec2(.49,.03):
                         i==3?vec2(.02,.03):i==4?vec2(.02,.46):i==5?vec2(-.25,.09):vec2(-.49,.03);
            vec2 ab=point-prev, rel=chart-prev;
            float line=length(rel-ab*clamp(dot(rel,ab)/dot(ab,ab),0.,1.));
            glow+=.18*(1.-smoothstep(.001,.006,line))+1.28*exp(-length(rel)*113.);
            prev=point;
          }
          float passTime=mod(uTime,73.);
          if(passTime<2.8) {
            vec2 streak=chart-vec2(passTime*1.6-2.25,1.03-passTime*.57);
            glow+=1.34*exp(-abs(streak.y+streak.x*.35625)*189.)*smoothstep(-.84,.0,streak.x)*(1.-step(.011,streak.x));
          }
          sky+=vec3(.65,.91,1.)*nightMask*glow;
          // Subtle diagonal Milky Way wash overhead
          float mwBand = exp(-pow((d.x * 0.68 + d.z * 0.52 - d.y * 0.14) * 2.8, 2.0));
          float mwDetail = 0.65 + 0.35 * texture2D(uBrushTex, d.xz / (h + 0.6) * 0.8).r;
          sky += vec3(0.14, 0.19, 0.34) * mwBand * mwDetail * nightMask * smoothstep(0.08, 0.45, h);

          // Luminous moon opposite the sun
          vec3 moonDir = normalize(-sunN * vec3(1.0, 0.72, 1.0) + vec3(0.0, 0.22, 0.0));
          float moonDot = max(0.0, dot(d, moonDir));
          float moonHalo = pow(moonDot, 16.0) * 0.22 + pow(moonDot, 90.0) * 0.32;
          float moonDisk = smoothstep(0.9986, 0.9993, moonDot);
          sky += vec3(0.76, 0.86, 1.0) * moonHalo * nightMask;
          sky = mix(sky, vec3(0.98, 0.96, 0.88), moonDisk * nightMask * 0.96);

          // Crisp varied-magnitude twinkling stars up to the zenith
          vec2 stCoord = d.xz / (h + 0.28) * 95.0;
          vec2 sg = floor(stCoord);
          vec2 sf = fract(stCoord) - 0.5;
          float rnd = hash21(sg);
          float star = smoothstep(0.991, 0.999, rnd) * (1.0 - smoothstep(0.04, 0.34, length(sf)));
          float twinkle = 0.7 + 0.3 * sin(uTime * 2.2 + sg.x * 7.3 + sg.y * 5.1);
          vec3 starCol = mix(vec3(0.82, 0.9, 1.0), vec3(1.0, 0.94, 0.8), fract(rnd * 17.3));
          sky += starCol * star * twinkle * nightMask * 1.8 * smoothstep(0.04, 0.22, h);
        }

        // Smooth curved aurora ribbons arching overhead (zero clipping edges)
        if (uAuroraIntensity > 0.01 && h > 0.04) {
          float north = 1.0-smoothstep(-0.45, 0.55, d.z);
          float wave1 = sin(d.x * 4.8 + uTime * 0.18 + sin(d.z * 2.6 - uTime * 0.12) * 1.3);
          float wave2 = sin(d.x * 7.2 - uTime * 0.14 + d.z * 2.0);
          float vFade = smoothstep(0.08, 0.28, h) * (1.0 - smoothstep(0.45, 0.92, h));
          float curtain = (smoothstep(-0.2, 0.82, wave1) * 0.7 + smoothstep(0.1, 0.9, wave2) * 0.35) * vFade;
          float streaks = 0.62 + 0.38 * sin(d.x * 32.0 + uTime * 0.32 + h * 5.0);
          vec3 aGreen = vec3(0.18, 0.88, 0.62);
          vec3 aViolet = vec3(0.42, 0.34, 0.88);
          vec3 aCol = mix(aGreen, aViolet, smoothstep(0.2, 0.68, h));
          float lower = 0.16 + 0.065*wave1 + 0.04*wave2;
          float pleat = 0.68+0.32*sin(d.x*132.0 + h*3.0 + uTime*0.43 + wave2*3.0);
          float ribbon = smoothstep(lower-0.035,lower,h)*(1.0-smoothstep(lower,lower+0.33,h));
          sky += vec3(0.04,0.78,0.53) * pleat * ribbon * (0.28+0.52*north) * uAuroraIntensity;
          sky += aCol * curtain * streaks * (0.35 + 0.65 * north) * uAuroraIntensity * 0.78;
        }

        // A ringed companion above the river, with the far arc behind the disc.
        vec3 axis = normalize(vec3(.36,.31,-1.));
        float alignment = dot(axis,d);
        if(alignment>.94){
          vec3 across=normalize(cross(axis,vec3(0.,1.,0.)));
          vec2 uv=vec2(dot(d,across),dot(d,cross(across,axis)));
          uv=mat2(.94,-.342,.342,.94)*uv;
          float radius=length(uv);
          float disc=1.-smoothstep(.078,.081,radius);
          float ring=length(uv*vec2(1.,4.4));
          float bands=(1.-smoothstep(.002,.006,abs(ring-.133)))+.58*(1.-smoothstep(.001,.003,abs(ring-.148)));
          vec3 planet=mix(vec3(.13,.12,.46),vec3(1.14,.63,.63),smoothstep(-.08,.06,uv.y+uv.x*.64));
          planet*=.94+.08*sin(uv.y*245.+cloud1.b*3.);
          float strength=1.-.56*uDaylight;
          sky+=vec3(.21,.12,.32)*strength*exp(-radius*12.);
          sky=mix(sky,planet,disc*strength);
          sky+=vec3(1.,.78,.49)*bands*strength*(uv.y>0.?1.-disc:1.);
        }
        gl_FragColor = vec4(sky, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

/**
 * Pure Nature 2-inspired cool faceted granite boulders & cliff walls
 * with thick velvety emerald moss capping upward-facing ledges (and snow in winter!).
 */
export function createMossyStoneMaterial(
  brushTex: THREE.Texture,
  u: PaintUniforms,
  opts?: { tint?: THREE.ColorRepresentation; mossAmount?: number; scale?: number },
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(opts?.tint ?? 0x7b8999) },
      uBrushTex: { value: brushTex },
      uBrushScale: { value: opts?.scale ?? 0.28 },
      uMossAmount: { value: opts?.mossAmount ?? 1.0 },
      uSunDir: u.uSunDir,
      uSunColor: u.uSunColor,
      uSunIntensity: u.uSunIntensity,
      uAmbientColor: u.uAmbientColor,
      uShadowTint: u.uShadowTint,
      uFogColor: u.uFogColor,
      uFogDensity: u.uFogDensity,
      uLanternPos: u.uLanternPos,
      uLanternLevel: u.uLanternLevel,
      uSnowFactor: u.uSnowFactor,
      uGrassMid: u.uGrassMid,
      uGrassDark: u.uGrassDark,
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vNormal;
      void main() {
        vec4 wp = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          wp = instanceMatrix * wp;
        #endif
        wp = modelMatrix * wp;
        vWorldPos = wp.xyz;
        vec3 n = normal;
        #ifdef USE_INSTANCING
          n = mat3(instanceMatrix) * n;
        #endif
        vNormal = normalize(mat3(modelMatrix) * n);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform sampler2D uBrushTex;
      uniform float uBrushScale;
      uniform float uMossAmount;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uSunIntensity;
      uniform vec3 uAmbientColor;
      uniform vec3 uShadowTint;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform vec3 uLanternPos;
      uniform float uLanternLevel;
      uniform float uSnowFactor;
      uniform vec3 uGrassMid;
      uniform vec3 uGrassDark;

      varying vec3 vWorldPos;
      varying vec3 vNormal;

      ${PAINTERLY_LIGHT_CHUNK}

      void main() {
        vec3 N = normalize(vNormal);
        vec3 sp = vWorldPos * uBrushScale;
        vec3 an = abs(N);
        vec3 bl = an / max(0.0001, an.x + an.y + an.z);
        vec3 bx = texture2D(uBrushTex, sp.zy).rgb;
        vec3 by = texture2D(uBrushTex, sp.xz).rgb;
        vec3 bz = texture2D(uBrushTex, sp.xy).rgb;
        vec3 brush = bx * bl.x + by * bl.y + bz * bl.z;

        // Crisp layered granite facets & horizontal rock strata
        float strata = sin(vWorldPos.y * 0.95 + brush.r * 2.2) * 0.5 + 0.5;
        vec3 darkGranite = uColor * 0.52 * vec3(0.9, 0.95, 1.06);
        vec3 lightGranite = uColor * 1.18 * vec3(0.98, 1.0, 1.03);
        vec3 albedo = mix(darkGranite, lightGranite, smoothstep(0.18, 0.85, brush.r * 0.55 + strata * 0.35 + brush.b * 0.2));

        // Subtle moisture darkening near shoreline/water
        float wetMask = smoothstep(2.4, 0.4, vWorldPos.y);
        albedo *= 1.0 - wetMask * 0.28;

        // Thick velvety emerald moss carpet capping upward-facing boulder ledges!
        float mossUp = smoothstep(0.46, 0.72, N.y + (brush.g - 0.5) * 0.22);
        float mossKeep = mossUp * uMossAmount * (1.0 - smoothstep(0.5, 0.95, uSnowFactor) * 0.8);
        vec3 mossCol = mix(uGrassDark * 0.92, uGrassMid * 1.06, brush.r * 0.7 + 0.2);
        albedo = mix(albedo, mossCol, mossKeep * 0.94);

        // Winter snow cap on upward ledges
        if (uSnowFactor > 0.02) {
          float sAmt = uSnowFactor * smoothstep(0.44, 0.78, N.y + (brush.b - 0.5) * 0.2);
          vec3 snowCol = mix(vec3(0.76, 0.85, 0.93), vec3(0.96, 0.98, 1.0), brush.b);
          albedo = mix(albedo, snowCol, clamp(sAmt * 0.95, 0.0, 0.96));
        }

        vec3 col = applyPainterlyLight(
          albedo, N, vWorldPos, brush.b,
          uSunDir, uSunColor, uSunIntensity, uAmbientColor, uShadowTint,
          uLanternPos, uLanternLevel, uFogColor, uFogDensity
        );
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

/**
 * Towering craggy snow-capped alpine mountain ring shader with bold facet contrast,
 * blue-grey slate shadows, sunlit snow ridges, and crisp cobalt aerial perspective.
 */
export function createAlpineMountainMaterial(
  brushTex: THREE.Texture,
  u: PaintUniforms,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uBrushTex: { value: brushTex },
      uSunDir: u.uSunDir,
      uSunColor: u.uSunColor,
      uSunIntensity: u.uSunIntensity,
      uAmbientColor: u.uAmbientColor,
      uShadowTint: u.uShadowTint,
      uFogColor: u.uFogColor,
      uSkyHorizon: u.uSkyHorizon,
      uDaylight: u.uDaylight,
      uSnowFactor: u.uSnowFactor,
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vNormal;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uBrushTex;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uSunIntensity;
      uniform vec3 uAmbientColor;
      uniform vec3 uShadowTint;
      uniform vec3 uFogColor;
      uniform vec3 uSkyHorizon;
      uniform float uDaylight;
      uniform float uSnowFactor;

      varying vec3 vWorldPos;
      varying vec3 vNormal;

      void main() {
        vec3 N = normalize(vNormal);
        float slope = 1.0 - max(0.0, N.y);
        float h = vWorldPos.y;
        vec3 br = texture2D(uBrushTex, vWorldPos.xz * 0.012 + vec2(h * 0.008)).rgb;

        // Cool alpine granite rock base with subtle vertical strata
        float strata = sin(h * 0.14 + br.r * 3.0) * 0.5 + 0.5;
        vec3 rockShadow = vec3(0.10, 0.20, 0.34);
        vec3 rockLight = vec3(0.58, 0.65, 0.74);
        vec3 albedo = mix(rockShadow, rockLight, strata * 0.45 + br.g * 0.45);

        // Deep evergreen alpine forest skirt around lower mountain slopes
        float forestLine = (1.0-smoothstep(14.0,52.0,h+(br.r-0.5)*16.0)) * (1.0-smoothstep(0.28,0.68,slope));
        albedo = mix(albedo, vec3(0.11, 0.25, 0.18), forestLine * (1.0 - uSnowFactor * 0.75) * 0.85);

        // Crisp luminous snow caps clinging to high elevations & gentler ridges/ledges
        float snowLineH = mix(107.0, 26.0, uSnowFactor);
        float snowAlt = smoothstep(snowLineH - 18.0, snowLineH + 34.0, h + (br.r - 0.5) * 26.0);
        float snowSlope = (1.0-smoothstep(0.24, 0.68, slope));
        float snowAmt = clamp(snowAlt * snowSlope * 1.18 + smoothstep(snowLineH + 40.0, snowLineH + 85.0, h) * 0.65, 0.0, 1.0);
        vec3 snowCol = mix(vec3(0.66, 0.78, 0.92), vec3(0.96, 0.98, 1.0), smoothstep(0.08, 0.68, max(0.0, dot(N, uSunDir))));
        albedo = mix(albedo, snowCol, snowAmt);

        // Crisp directional lighting emphasizing alpine ridges
        float ndl = dot(N, uSunDir);
        float nightDark = clamp(uSunIntensity * 1.15, 0.18, 1.0);
        vec3 shadowCol = albedo * mix(uShadowTint * 0.75, vec3(0.32, 0.44, 0.64), 0.52) * (0.42 + 0.58 * nightDark);
        vec3 litCol = albedo * mix(uAmbientColor, uSunColor * (0.72 + uSunIntensity * 0.58), 0.78);
        vec3 col = mix(shadowCol, litCol, smoothstep(-0.22, 0.42, ndl));

        // Soft aerial perspective haze melting distant peaks naturally into sky & aurora
        float dist = length(cameraPosition - vWorldPos);
        float haze = clamp(smoothstep(200.0, 800.0, dist) * mix(0.62, 0.46, smoothstep(35.0, 210.0, h)), 0.0, 0.72);
        vec3 hazeTint = mix(uFogColor, mix(uSkyHorizon, vec3(0.34, 0.54, 0.80), 0.36), uDaylight * 0.65);
        col = mix(col, hazeTint, haze);

        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

/**
 * Instanced whorled evergreen conifer needle bough material (drooping pine/spruce tiers).
 */
export function createPineBoughMaterial(
  boughTex: THREE.Texture,
  u: PaintUniforms,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTex: { value: boughTex },
      uTime: u.uTime,
      uWindDir: u.uWindDir,
      uWindStrength: u.uWindStrength,
      uSunDir: u.uSunDir,
      uSunColor: u.uSunColor,
      uSunIntensity: u.uSunIntensity,
      uAmbientColor: u.uAmbientColor,
      uShadowTint: u.uShadowTint,
      uFogColor: u.uFogColor,
      uFogDensity: u.uFogDensity,
      uLanternPos: u.uLanternPos,
      uLanternLevel: u.uLanternLevel,
      uSnowFactor: u.uSnowFactor,
    },
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform vec2 uWindDir;
      uniform float uWindStrength;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vNormal;
      varying vec3 vColor;
      void main() {
        vUv = uv;
        #ifdef USE_INSTANCING_COLOR
          vColor = instanceColor;
        #else
          vColor = vec3(0.11, 0.31, 0.22);
        #endif
        vec4 origin = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float sway = sin(uTime * 1.45 + origin.x * 0.16 + origin.z * 0.14) * 0.09 * uWindStrength * uv.y;
        vec3 pos = position;
        pos.x += uWindDir.x * sway;
        pos.z += uWindDir.y * sway;
        vec4 wp = modelMatrix * instanceMatrix * vec4(pos, 1.0);
        vWorldPos = wp.xyz;
        vec3 rawN = mat3(modelMatrix) * mat3(instanceMatrix) * normal;
        vNormal = normalize(vec3(rawN.x,abs(rawN.y)+0.7,rawN.z));
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uTex;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uSunIntensity;
      uniform vec3 uAmbientColor;
      uniform vec3 uShadowTint;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform vec3 uLanternPos;
      uniform float uLanternLevel;
      uniform float uSnowFactor;

      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vNormal;
      varying vec3 vColor;

      ${PAINTERLY_LIGHT_CHUNK}

      void main() {
        vec3 t = texture2D(uTex, vUv).rgb;
        if (t.r < 0.35) discard;

        // Deep cool inner shadow transitioning to vibrant sunlit evergreen tips!
        vec3 albedo = vColor * mix(0.55, 1.24, t.g * 0.72 + vUv.y * 0.28);
        if (uSnowFactor > 0.04) {
          float sAmt = uSnowFactor * smoothstep(0.32, 0.85, t.b * 0.75 + vUv.y * 0.35);
          albedo = mix(albedo, vec3(0.86, 0.92, 0.97), clamp(sAmt * 0.9, 0.0, 0.92));
        }

        vec3 col = applyPainterlyLight(
          albedo, normalize(vNormal), vWorldPos, t.b,
          uSunDir, uSunColor, uSunIntensity, uAmbientColor, uShadowTint,
          uLanternPos, uLanternLevel, uFogColor, uFogDensity
        );
        // Subtle sunlit needle backlight glow
        vec3 V = normalize(cameraPosition - vWorldPos);
        float trans = pow(clamp(dot(-V, uSunDir), 0.0, 1.0), 3.0) * vUv.y;
        col += albedo * uSunColor * trans * 0.24 * uSunIntensity;

        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

/**
 * Tall alpine lupine wildflower spike shader (pink/lavender/violet blossoms on emerald stems & leaves).
 */
export function createLupineMaterial(
  lupineTex: THREE.Texture,
  u: PaintUniforms,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uContact: u.uContact,
      uTex: { value: lupineTex },
      uTime: u.uTime,
      uWindDir: u.uWindDir,
      uWindStrength: u.uWindStrength,
      uSunDir: u.uSunDir,
      uSunColor: u.uSunColor,
      uSunIntensity: u.uSunIntensity,
      uAmbientColor: u.uAmbientColor,
      uShadowTint: u.uShadowTint,
      uFogColor: u.uFogColor,
      uFogDensity: u.uFogDensity,
      uLanternPos: u.uLanternPos,
      uLanternLevel: u.uLanternLevel,
      uSnowFactor: u.uSnowFactor,
    },
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      ${bendGrass}
      uniform float uTime;
      uniform vec2 uWindDir;
      uniform float uWindStrength;
      uniform float uSnowFactor;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vBloomColor;
      varying float vFade;
      void main() {
        vec4 origin = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float d = length(cameraPosition - origin.xyz);
        vFade = (1.0 - smoothstep(65.0, 128.0, d)) * (1.0 - smoothstep(0.28, 0.42, uSnowFactor));
        if (vFade < 0.05) {
          vUv = uv;
          vBloomColor = vec3(0.0);
          vWorldPos = vec3(0.0);
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }
        vUv = uv;
        #ifdef USE_INSTANCING_COLOR
          vBloomColor = instanceColor;
        #else
          vBloomColor = vec3(0.84, 0.62, 0.92);
        #endif
        float sway = sin(uTime * 1.9 + origin.x * 0.23 + origin.z * 0.19) * 0.12 * uWindStrength * (uv.y * uv.y);
        vec3 pos = position * vFade * mix(0.7, 1.0, smoothstep(2.0, 9.0, d));
        pos.x += uWindDir.x * sway;
        pos.z += uWindDir.y * sway;
        vec4 wp = modelMatrix * instanceMatrix * vec4(pos, 1.0);
        wp.xyz += partStems(origin.xz, max(0.,wp.y-origin.y)*uv.y);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uTex;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uSunIntensity;
      uniform vec3 uAmbientColor;
      uniform vec3 uShadowTint;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform vec3 uLanternPos;
      uniform float uLanternLevel;
      uniform float uSnowFactor;

      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vBloomColor;
      varying float vFade;

      ${PAINTERLY_LIGHT_CHUNK}

      void main() {
        if (vFade < 0.05) discard;
        vec4 t = texture2D(uTex, vUv);
        float alpha = t.a;
        if (alpha < 0.35) discard;

        // Emerald stem/base leaves vs bright pastel pink/lavender/violet blossom florets!
        vec3 leafCol = vec3(0.14, 0.42, 0.20) * (0.72 + t.b * 0.55);
        vec3 bloomCol = vBloomColor * (0.28 + t.b * 0.81);
        vec3 albedo = mix(leafCol, bloomCol, smoothstep(0.2, 0.7, t.r));

        vec3 col = applyPainterlyLight(
          albedo, vec3(0.0, 1.0, 0.0), vWorldPos, t.b,
          uSunDir, uSunColor, uSunIntensity, uAmbientColor, uShadowTint,
          uLanternPos, uLanternLevel, uFogColor, uFogDensity
        );
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

/**
 * Arched emerald alpine fern clump material (tucked under pine groves, boulders & cliffs).
 */
export function createFernMaterial(
  fernTex: THREE.Texture,
  u: PaintUniforms,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTex: { value: fernTex },
      uTime: u.uTime,
      uWindDir: u.uWindDir,
      uWindStrength: u.uWindStrength,
      uSunDir: u.uSunDir,
      uSunColor: u.uSunColor,
      uSunIntensity: u.uSunIntensity,
      uAmbientColor: u.uAmbientColor,
      uShadowTint: u.uShadowTint,
      uFogColor: u.uFogColor,
      uFogDensity: u.uFogDensity,
      uLanternPos: u.uLanternPos,
      uLanternLevel: u.uLanternLevel,
      uSnowFactor: u.uSnowFactor,
    },
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform vec2 uWindDir;
      uniform float uWindStrength;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vColor;
      varying float vFade;
      void main() {
        vec4 origin = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float d = length(cameraPosition - origin.xyz);
        vFade = 1.0 - smoothstep(68.0, 134.0, d);
        if (vFade < 0.05) {
          vUv = uv;
          vColor = vec3(0.0);
          vWorldPos = vec3(0.0);
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }
        vUv = uv;
        #ifdef USE_INSTANCING_COLOR
          vColor = instanceColor;
        #else
          vColor = vec3(0.16, 0.48, 0.22);
        #endif
        float sway = sin(uTime * 1.6 + origin.x * 0.18 + origin.z * 0.22) * 0.09 * uWindStrength * (uv.y * uv.y);
        vec3 pos = position * vFade * mix(0.7, 1.0, smoothstep(2.0, 9.0, d));
        pos.x += uWindDir.x * sway;
        pos.z += uWindDir.y * sway;
        vec4 wp = modelMatrix * instanceMatrix * vec4(pos, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uTex;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uSunIntensity;
      uniform vec3 uAmbientColor;
      uniform vec3 uShadowTint;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform vec3 uLanternPos;
      uniform float uLanternLevel;
      uniform float uSnowFactor;

      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vColor;
      varying float vFade;

      ${PAINTERLY_LIGHT_CHUNK}

      void main() {
        if (vFade < 0.05) discard;
        vec3 t = texture2D(uTex, vUv).rgb;
        if (t.r < 0.35) discard;
        vec3 albedo = vColor * mix(0.62, 1.24, t.g * 0.72 + vUv.y * 0.28);
        if (uSnowFactor > 0.08) {
          albedo = mix(albedo, vec3(0.84, 0.91, 0.96), clamp(uSnowFactor * 0.85, 0.0, 0.9));
        }
        vec3 col = applyPainterlyLight(
          albedo, vec3(0.0, 1.0, 0.0), vWorldPos, t.b,
          uSunDir, uSunColor, uSunIntensity, uAmbientColor, uShadowTint,
          uLanternPos, uLanternLevel, uFogColor, uFogDensity
        );
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}
