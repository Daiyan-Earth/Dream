import * as THREE from 'three';

export interface PaintUniforms {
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
    uTime: { value: 0 },
    uWindDir: { value: new THREE.Vector2(0.8, 0.45) },
    uWindStrength: { value: 1.0 },
    uSunDir: { value: new THREE.Vector3(0.6, 0.42, 0.65).normalize() },
    uSunColor: { value: new THREE.Color('#ffd89a') },
    uSunIntensity: { value: 1.35 },
    uAmbientColor: { value: new THREE.Color('#7f8da6') },
    uShadowTint: { value: new THREE.Color('#493950') },
    uFogColor: { value: new THREE.Color('#cfb9a8') },
    uFogDensity: { value: 0.0019 },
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
 * Shared painterly lighting helper chunk — softened 3-band ramp with plum/blue/teal shadows,
 * subtle bristle relief on sunlit edges, traveler lantern pool at night, and fog applied last.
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
  // Softened oil-paint terminator ramp (large masses first, warm light side, cool shadow side)
  float midMask = smoothstep(-0.22, 0.25, ndl);
  float hiMask = smoothstep(0.32, 0.78, ndl + (strokeRelief - 0.5) * 0.26);

  vec3 coolShadow = mix(albedo * 0.42, shadowTint * (0.45 + dot(albedo, vec3(0.3, 0.5, 0.2)) * 0.65), 0.58);
  vec3 litMid = albedo * mix(ambientColor * 0.95, sunColor * (0.72 + sunIntensity * 0.34), 0.62);
  vec3 litHi = albedo * sunColor * (0.92 + sunIntensity * 0.48) + vec3(0.06, 0.04, 0.01) * (strokeRelief * hiMask);

  vec3 col = mix(coolShadow, litMid, midMask);
  col = mix(col, litHi, hiMask * 0.62);

  // Warm rim / grazing light on edges
  vec3 viewDir = normalize(cameraPosition - worldPos);
  float rim = pow(clamp(1.0 - max(0.0, dot(viewDir, N)), 0.0, 1.0), 2.8);
  float sunRim = smoothstep(-0.2, 0.6, dot(sunDir, -viewDir) * 0.5 + 0.5);
  col += sunColor * rim * sunRim * 0.14 * sunIntensity;

  // Local warm traveler lantern pool at dusk & night
  if (lanternLevel > 0.01) {
    vec3 lVec = lanternPos - worldPos;
    float d = length(lVec);
    float att = clamp(1.0 - d / 16.0, 0.0, 1.0);
    att = att * att * (0.45 + 0.55 * max(0.0, dot(N, normalize(lVec + vec3(0.0, 0.001, 0.0)))));
    col += vec3(1.0, 0.71, 0.34) * att * lanternLevel * 1.15 * albedo;
  }

  // Distance fog applied AFTER shading
  float camDist = length(cameraPosition - worldPos);
  float fogF = 1.0 - exp(-pow(camDist * fogDensity, 1.65));
  col = mix(col, fogColor, clamp(fogF, 0.0, 0.96));
  return col;
}
`;

export function createPaintedTerrainMaterial(
  brushTex: THREE.Texture,
  u: PaintUniforms,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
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
      // x = roadFactor, y = roadTrackOffset, z = litter/biome mask, w = rock/slope hint
      attribute vec4 aPaintMask;
      // xy = road tangent direction for world-anchored brush flow
      attribute vec2 aFlowDir;

      varying vec3 vWorldPos;
      varying vec3 vNormal;
      varying vec4 vMask;
      varying vec2 vFlowDir;

      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormal = normalize(mat3(modelMatrix) * normal);
        vMask = aPaintMask;
        vFlowDir = aFlowDir;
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

      ${PAINTERLY_LIGHT_CHUNK}

      void main() {
        vec3 N = normalize(vNormal);
        float slope = 1.0 - max(0.0, N.y);

        // World-anchored directional brush sampling (NEVER swims with camera!)
        vec2 fDir = normalize(length(vFlowDir) > 0.05 ? vFlowDir : vec2(0.86, 0.5));
        vec2 fPerp = vec2(-fDir.y, fDir.x);
        vec2 orientedUV = vec2(dot(vWorldPos.xz, fDir), dot(vWorldPos.xz, fPerp));

        vec3 bNear = texture2D(uBrushTex, orientedUV * 0.14).rgb;
        vec3 bFar = texture2D(uBrushTex, vWorldPos.xz * 0.036 + vec2(0.31, 0.17)).rgb;
        float camDist = length(cameraPosition - vWorldPos);
        float detailFade = smoothstep(22.0, 120.0, camDist);
        vec3 brush = mix(bNear, bFar, detailFade * 0.7);

        // Large-mass meadow color variation
        float patchVar = sin(vWorldPos.x * 0.029) * cos(vWorldPos.z * 0.024) * 0.5 + 0.5;
        vec3 grassCol = mix(uGrassDark, uGrassMid, smoothstep(0.18, 0.72, patchVar + (brush.g - 0.5) * 0.35));
        grassCol = mix(grassCol, uGrassLight, smoothstep(0.55, 0.92, bFar.r * 0.65 + patchVar * 0.4));

        // Leaf litter / orchard floor / forest moss tint
        vec3 litterCol = mix(vec3(0.45, 0.25, 0.15), vec3(0.68, 0.41, 0.18), brush.g);
        grassCol = mix(grassCol, litterCol, vMask.z * (1.0 - uSnowFactor * 0.75));

        // Cliff / steep rock faces with cool painterly stone hues
        float rockMask = smoothstep(0.24, 0.48, slope + vMask.w * 0.16);
        vec3 rockCol = mix(vec3(0.31, 0.30, 0.34), vec3(0.52, 0.49, 0.46), brush.b);
        vec3 ground = mix(grassCol, rockCol, rockMask);

        // Road with two visible worn dirt tracks sweeping along road tangent
        float roadF = clamp(vMask.x, 0.0, 1.0);
        float tracks = smoothstep(0.22, 0.72, vMask.y);
        vec3 roadCol = mix(uRoadMid, uRoadTrack, tracks * (0.65 + (brush.r - 0.5) * 0.35));
        roadCol *= 0.88 + brush.g * 0.24;
        ground = mix(ground, roadCol, roadF);

        // Riverbed gravel / sand edge
        float bankMask = smoothstep(0.05, 0.35, max(0.0, 2.5 - vWorldPos.y)) * (1.0 - roadF);
        ground = mix(ground, vec3(0.44, 0.39, 0.33) * (0.85 + brush.r * 0.3), bankMask * 0.55);

        // Seasonal snow accumulation on upward faces, thinned where people walk!
        float snowUp = smoothstep(0.48, 0.85, N.y);
        float snowPathThin = 1.0 - roadF * 0.58;
        float snowAmt = uSnowFactor * snowUp * snowPathThin * smoothstep(0.22, 0.78, bFar.r * 0.6 + 0.35);
        vec3 snowCol = mix(vec3(0.75, 0.84, 0.90), vec3(0.93, 0.96, 0.98), brush.b);
        ground = mix(ground, snowCol, clamp(snowAmt, 0.0, 0.94));

        // Add subtle bristle luminance breakup
        ground *= 0.9 + (brush.r - 0.5) * 0.24;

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

        gl_FragColor = vec4(finalCol, 1.0);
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
  alphaTest?: number;
}

export function createPaintedSolidMaterial(opts: SolidPaintOptions): THREE.ShaderMaterial {
  const baseColor = new THREE.Color(opts.color);
  const emColor = new THREE.Color(opts.emissive ?? 0x000000);
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: baseColor },
      uBrushTex: { value: opts.brushTex },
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

        // Triplanar world- or local-anchored brush strokes
        vec3 bx = texture2D(uBrushTex, sp.zy).rgb;
        vec3 by = texture2D(uBrushTex, sp.xz).rgb;
        vec3 bz = texture2D(uBrushTex, sp.xy).rgb;
        vec3 brush = bx * blend.x + by * blend.y + bz * blend.z;

        vec3 albedo = uColor;
        #ifdef USE_COLOR
          albedo *= vVColor;
        #endif
        #ifdef USE_INSTANCING_COLOR
          albedo *= vIColor;
        #endif

        // Subtle pigment & bristle variance per surface
        albedo *= 0.86 + brush.r * 0.28;
        albedo += (brush.g - 0.5) * 0.045;

        // Seasonal snow caps on upward-facing roofs, rocks, posts, limbs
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

        // Warm lit windows / lanterns at dusk & night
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
      attribute float aKind; // 0=deciduous, 1=spruce, 2=orchard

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
        vUv = uv;
        vKind = aKind;
        #ifdef USE_INSTANCING_COLOR
          vColor = instanceColor;
        #else
          vColor = vec3(0.85, 0.56, 0.22);
        #endif

        // Per-tree seasonal leaf thinning for deciduous & orchard crowns (spruce stays full!).
        float dropThreshold = aKind < 0.5 ? uLeafLoss * 0.78 : (aKind > 1.5 ? uLeafLoss * 0.6 : 0.0);
        vAlive = step(dropThreshold, aSeasonOffset);

        vec4 basePos = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        vec3 pos = position;

        // Gentle wind sway anchored near cluster center
        float phase = basePos.x * 0.14 + basePos.z * 0.11 + aSeasonOffset * 6.283;
        float gust = sin(uTime * 1.4 + phase) * 0.09 + sin(uTime * 2.9 + phase * 1.7) * 0.03;
        pos.x += uWindDir.x * gust * uWindStrength * (0.4 + uv.y * 0.6);
        pos.z += uWindDir.y * gust * uWindStrength * (0.4 + uv.y * 0.6);

        vec4 instPos = instanceMatrix * vec4(pos * vAlive, 1.0);
        vec4 wp = modelMatrix * instPos;
        vWorldPos = wp.xyz;
        vNormal = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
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
        // Sample padded cell in 3x2 brush atlas
        vec2 cellUV = (uCell + mix(vec2(0.08), vec2(0.92), vUv)) / vec2(3.0, 2.0);
        vec3 brush = texture2D(uAtlas, cellUV).rgb;
        if (brush.r < 0.36) discard;

        vec3 albedo = vColor * (0.85 + brush.g * 0.3);
        // Thick snow marks on spruce crowns in winter!
        if (vKind > 0.5 && vKind < 1.5 && uSnowFactor > 0.05) {
          float sMix = uSnowFactor * smoothstep(0.32, 0.85, vUv.y + brush.b * 0.25);
          albedo = mix(albedo, vec3(0.84, 0.91, 0.95), clamp(sMix * 0.88, 0.0, 0.9));
        }

        // Flip normal gently to face sun slightly for soft painterly foliage massing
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
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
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
      uniform float uTime;
      uniform vec2 uWindDir;
      uniform float uWindStrength;

      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vColor;
      varying float vFade;

      void main() {
        vUv = uv;
        #ifdef USE_INSTANCING_COLOR
          vColor = instanceColor;
        #else
          vColor = vec3(0.55, 0.62, 0.28);
        #endif

        vec4 origin = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float camDist = length(cameraPosition - origin.xyz);
        // Smooth distance thinning so distant grass stays quiet and calm.
        vFade = 1.0 - smoothstep(42.0, 92.0, camDist);

        vec3 pos = position;
        float phase = origin.x * 0.12 + origin.z * 0.12;
        float sway = sin(uTime * 1.65 + phase) * 0.16 + sin(uTime * 3.1 + phase * 1.4) * 0.05;
        float h = uv.y * uv.y;
        pos.x += uWindDir.x * sway * uWindStrength * h;
        pos.z += uWindDir.y * sway * uWindStrength * h;

        vec4 wp = modelMatrix * instanceMatrix * vec4(pos * vFade, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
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

      ${PAINTERLY_LIGHT_CHUNK}

      void main() {
        if (vFade < 0.05) discard;
        // Atlas cell (0, 1) is tapered grass blade cluster
        vec2 cellUV = (vec2(0.0, 1.0) + mix(vec2(0.05), vec2(0.95), vUv)) / vec2(3.0, 2.0);
        vec3 brush = texture2D(uAtlas, cellUV).rgb;
        if (brush.r < 0.42) discard;

        vec3 albedo = mix(vColor * 0.72, vColor * 1.18, vUv.y);
        if (uSnowFactor > 0.1) {
          albedo = mix(albedo, vec3(0.84, 0.90, 0.94), uSnowFactor * smoothstep(0.45, 0.95, vUv.y) * 0.85);
        }
        vec3 N = normalize(vec3(0.0, 0.92, 0.35));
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
      uSkyHorizon: u.uSkyHorizon,
      uSunDir: u.uSunDir,
      uSunColor: u.uSunColor,
      uSunIntensity: u.uSunIntensity,
      uFogColor: u.uFogColor,
      uFogDensity: u.uFogDensity,
      uDaylight: u.uDaylight,
      uBridgeX: { value: 0.0 },
      uBridgeZ: { value: 45.0 },
    },
    transparent: true,
    depthWrite: true,
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        wp.y += sin(wp.x * 0.4 + uTime * 1.4) * 0.03 + cos(wp.z * 0.55 - uTime * 1.1) * 0.025;
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uBrushTex;
      uniform float uTime;
      uniform vec3 uWaterDeep;
      uniform vec3 uWaterShallow;
      uniform vec3 uSkyHorizon;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uSunIntensity;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform float uDaylight;
      uniform float uBridgeX;
      uniform float uBridgeZ;

      varying vec3 vWorldPos;
      varying vec2 vUv;

      void main() {
        // Short horizontal brush strokes flowing downstream!
        vec2 uv1 = vUv * vec2(14.0, 2.2) - vec2(uTime * 0.24, 0.0);
        vec2 uv2 = vUv * vec2(9.0, 3.6) - vec2(uTime * 0.16, 0.12);
        vec3 b1 = texture2D(uBrushTex, uv1).rgb;
        vec3 b2 = texture2D(uBrushTex, uv2).rgb;
        float stroke = b1.r * 0.6 + b2.g * 0.4;

        float edgeDist = abs(vUv.y - 0.5) * 2.0;
        vec3 col = mix(uWaterDeep, uWaterShallow, smoothstep(0.35, 0.96, edgeDist));

        // Reflected sky & stretched painterly sun ribbons
        vec3 V = normalize(cameraPosition - vWorldPos);
        float fres = pow(1.0 - max(0.0, V.y), 2.5);
        col = mix(col, uSkyHorizon * (0.45 + uDaylight * 0.55), fres * 0.48 + stroke * 0.12);

        // Specular broken brush sparkles
        vec3 H = normalize(uSunDir + V);
        float glint = pow(max(0.0, H.y), 38.0) * smoothstep(0.45, 0.85, stroke);
        col += uSunColor * glint * (0.8 + uSunIntensity * 0.7);

        // Bank foam & pier disturbance near Stonebow Bridge
        float bankFoam = smoothstep(0.76, 0.98, edgeDist) * smoothstep(0.35, 0.75, b1.r);
        float bridgeDist = length(vWorldPos.xz - vec2(uBridgeX, uBridgeZ));
        float pierFoam = (1.0 - smoothstep(2.0, 7.5, bridgeDist)) * smoothstep(0.35, 0.8, sin(bridgeDist * 3.0 - uTime * 2.8) * 0.5 + 0.5);
        col = mix(col, vec3(0.92, 0.95, 0.97) * (0.35 + uDaylight * 0.65), clamp(bankFoam * 0.65 + pierFoam * 0.55, 0.0, 0.85));

        // Fog applied after shading
        float camDist = length(cameraPosition - vWorldPos);
        float fogF = 1.0 - exp(-pow(camDist * uFogDensity, 1.65));
        col = mix(col, uFogColor, clamp(fogF, 0.0, 0.96));

        gl_FragColor = vec4(col, 0.91);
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

      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, 0.0, 1.0);

        // Soft painterly gradient sky with broad brush strokes
        vec2 skyUV = vec2(atan(d.z, d.x) * 0.45 + uTime * 0.0025, h * 2.2);
        vec3 cloudTex = texture2D(uBrushTex, skyUV).rgb;
        vec3 sky = mix(uSkyHorizon, uSkyZenith, pow(h, 0.58));

        // Layered painted clouds
        float cloudMask = smoothstep(0.45, 0.84, cloudTex.r * 0.72 + cloudTex.g * 0.28) * smoothstep(0.02, 0.28, h) * (1.0 - smoothstep(0.58, 0.92, h));
        vec3 cloudColor = mix(uSkyHorizon * 1.12, uSunColor, 0.25 + 0.35 * max(0.0, dot(d, uSunDir)));
        sky = mix(sky, cloudColor, cloudMask * (0.28 + uDaylight * 0.32));

        // Sun glow disk
        float sunDot = max(0.0, dot(d, normalize(uSunDir)));
        float sunHalo = pow(sunDot, 10.0) * 0.38 + pow(sunDot, 180.0) * 1.4;
        sky += uSunColor * sunHalo * (0.22 + uDaylight * 0.95);

        // Crisp stars on clear dark nights
        float nightMask = smoothstep(0.32, 0.02, uDaylight);
        if (nightMask > 0.01 && h > 0.05) {
          vec2 sg = floor(d.xz / (h + 0.22) * 85.0);
          float star = smoothstep(0.992, 0.999, hash21(sg));
          float twinkle = 0.75 + 0.25 * sin(uTime * 2.5 + sg.x * 7.3 + sg.y * 5.1);
          sky += vec3(0.92, 0.95, 1.0) * star * twinkle * nightMask * smoothstep(0.05, 0.25, h);
        }

        // Winter vertical green/teal/violet aurora curtains over the northern ridge!
        if (uAuroraIntensity > 0.01 && h > 0.03) {
          float north = smoothstep(0.25, -0.55, d.z);
          float wave1 = sin(d.x * 6.0 + uTime * 0.22 + sin(d.z * 3.0 - uTime * 0.14) * 1.4);
          float curtain = smoothstep(-0.15, 0.85, wave1) * smoothstep(0.06, 0.28, h) * (1.0 - smoothstep(0.36, 0.88, h));
          float streaks = 0.55 + 0.45 * sin(d.x * 38.0 + uTime * 0.4 + h * 4.0);
          vec3 aGreen = vec3(0.22, 0.92, 0.62);
          vec3 aViolet = vec3(0.45, 0.36, 0.92);
          vec3 aCol = mix(aGreen, aViolet, smoothstep(0.18, 0.62, h));
          sky += aCol * curtain * streaks * (0.45 + 0.55 * north) * uAuroraIntensity * 0.85;
        }

        gl_FragColor = vec4(sky, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}
